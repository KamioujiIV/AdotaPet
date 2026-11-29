// Cadastro (e-mail existente sem sessão; novo entra só no modo arquivo), limite de avisos por endereço e TRUST_PROXY.
// Uso: node --test tests/security/cadastro-e-proxy.test.js
'use strict';
const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const f = h.criarFixture();
const cadastro = (s, name, email) => h.pedir(s, 'POST', '/api/conta/cadastro', { corpo: { name, email, password: 'SenhaNova#1' } });

describe('A. cadastro: a diferença entre e-mail novo e já usado é aceita só no modo arquivo (dev)', () => {
  let s;
  after(async () => s && s.parar());

  it('modo arquivo: cadastro novo entra com cookie (201 { user }); e-mail existente responde { pending: true } sem cookie', async () => {
    s = await h.iniciarServidor({ db: f.db });
    const novo = await cadastro(s, 'Nova Pessoa', 'nova.pessoa@seguranca.local');
    const existente = await cadastro(s, 'Outra Ana', 'ana@seguranca.local');
    assert.equal(novo.status, 201, novo.texto);
    assert.equal(JSON.parse(novo.texto).user.email, 'nova.pessoa@seguranca.local');
    assert.ok(novo.cookies.some((c) => c.startsWith('adotapet_user=')), 'cadastro novo no modo arquivo deve abrir sessão');
    assert.equal(existente.status, 201, existente.texto);
    assert.deepEqual(JSON.parse(existente.texto), { pending: true, email: 'ana@seguranca.local' });
    assert.deepEqual(existente.cookies, [], 'e-mail existente não pode abrir sessão');
  });
});

describe('C. aviso de "e-mail já cadastrado": no máximo 1 por endereço a cada 24 h', () => {
  let s;
  after(async () => s && s.parar());

  it('segundo cadastro com o mesmo e-mail no mesmo dia não envia outro aviso', async () => {
    s = await h.iniciarServidor({ db: f.db });
    const avisos = () => [...h.nomesEmails(s)].filter((n) => n.endsWith('.html') && n.includes('ana@seguranca.local')).length;

    const primeiro = await cadastro(s, 'Outra Ana', 'ana@seguranca.local');
    assert.equal(primeiro.status, 201);
    for (let i = 0; i < 50 && avisos() < 1; i++) await new Promise((r) => setTimeout(r, 100));
    assert.equal(avisos(), 1, 'o primeiro aviso deveria ser enviado');

    const segundo = await cadastro(s, 'Outra Ana de novo', 'ana@seguranca.local');
    assert.equal(segundo.status, 201);
    assert.equal(segundo.texto, primeiro.texto, 'a resposta continua igual');
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(avisos(), 1, 'o segundo aviso no mesmo dia não pode ser enviado');
  });
});

describe('D. TRUST_PROXY define quais proxies têm o X-Forwarded-Proto respeitado', () => {
  const secureDoLogin = async (valor) => {
    const s = await h.iniciarServidor({ db: f.db, env: { TRUST_PROXY: valor } });
    try {
      const r = await h.pedir(s, 'POST', '/api/conta/login', {
        corpo: { email: 'ana@seguranca.local', password: h.SENHAS.ana }, cabecalhos: { 'X-Forwarded-Proto': 'https' },
      });
      assert.equal(r.status, 200, r.texto);
      const linha = r.cookies.find((c) => c.startsWith('adotapet_user='));
      assert.ok(linha, 'cookie de sessão não foi definido');
      return linha.toLowerCase().includes('secure');
    } finally {
      await s.parar();
    }
  };

  it('IP que não é o cliente: o X-Forwarded-Proto é ignorado (sem Secure)', async () => {
    assert.equal(await secureDoLogin('10.0.0.5'), false);
  });

  it('número de saltos (1): o X-Forwarded-Proto é respeitado (com Secure)', async () => {
    assert.equal(await secureDoLogin('1'), true);
  });

  it('IP do próprio cliente (127.0.0.1): respeitado (com Secure)', async () => {
    assert.equal(await secureDoLogin('127.0.0.1'), true);
  });
});
