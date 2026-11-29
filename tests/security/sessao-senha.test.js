// Seção 2: sessão e senha. Cookies, logout, limites de tentativas, enumeração de contas,
// hash de senha no modo arquivo e fluxo de redefinição (uso único, expiração, Host forjado).
// Uso: node --test tests/security/sessao-senha.test.js
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const f = h.criarFixture();
const LOGIN = {
  admin: ['/api/admin/login', { email: 'admin@seguranca.local', password: h.SENHAS.admin }],
  ong: ['/api/ongs/login', { email: 'ong.a@seguranca.local', password: h.SENHAS.ongA }],
  user: ['/api/conta/login', { email: 'ana@seguranca.local', password: h.SENHAS.ana }],
};

describe('2a. cookies de sessão', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  for (const papel of Object.keys(LOGIN)) {
    const [url, corpo] = LOGIN[papel];

    it(`[média] cookie de ${papel}: HttpOnly, SameSite=Strict, Path=/ e sem Secure em HTTP`, async () => {
      const r = await h.pedir(s, 'POST', url, { corpo });
      assert.equal(r.status, 200, r.texto);
      const linha = r.cookies.find((c) => c.startsWith(`${h.NOMES_COOKIE[papel]}=`));
      assert.ok(linha, 'cookie de sessão não foi definido');
      const attrs = linha.toLowerCase();
      assert.ok(attrs.includes('httponly'), 'falta HttpOnly: o token fica acessível ao JavaScript');
      assert.ok(attrs.includes('samesite=strict'), 'falta SameSite=Strict');
      assert.ok(attrs.includes('path=/'), 'falta Path=/');
      assert.ok(!attrs.includes('secure'), 'Secure em HTTP faz o navegador descartar o cookie');
    });

    it(`[média] cookie de ${papel} recebe Secure quando a requisição chega por HTTPS (proxy confiável)`, async () => {
      const r = await h.pedir(s, 'POST', url, { corpo, cabecalhos: { 'X-Forwarded-Proto': 'https' } });
      assert.equal(r.status, 200, r.texto);
      const linha = r.cookies.find((c) => c.startsWith(`${h.NOMES_COOKIE[papel]}=`));
      assert.ok(linha.toLowerCase().includes('secure'), 'em HTTPS o cookie precisa de Secure');
    });
  }

  it('[alta] o banco guarda só o SHA-256 do token; o token em claro não aparece no arquivo', async () => {
    const r = await h.pedir(s, 'POST', '/api/conta/login', { corpo: LOGIN.user[1] });
    const tok = h.cookieDaResposta(r, 'user').split('=')[1];
    assert.match(tok, /^[0-9a-f]{64}$/, 'token precisa ter 256 bits aleatórios em hex');
    const texto = h.lerDbTexto(s);
    assert.ok(!texto.includes(tok), 'token em texto puro no banco');
    assert.ok(texto.includes(h.sha256(tok)), 'hash do token deveria estar no banco');
  });

  it('[alta] logout revoga a sessão no servidor: o cookie antigo deixa de valer', async () => {
    const login = await h.pedir(s, 'POST', '/api/conta/login', { corpo: LOGIN.user[1] });
    const cookie = `adotapet_user=${h.cookieDaResposta(login, 'user').split('=')[1]}`;
    const antes = await h.pedir(s, 'GET', '/api/conta/me', { cookie });
    assert.ok(antes.json.user, 'a sessão deveria estar ativa antes do logout');
    await h.pedir(s, 'POST', '/api/conta/logout', { cookie });
    const depois = await h.pedir(s, 'GET', '/api/conta/historico', { cookie });
    assert.equal(depois.status, 401, 'cookie continuou válido depois do logout');
  });
});

describe('2b. limites de tentativas (rate limit por IP)', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  it('[alta] login de pessoa: após 10 senhas erradas bloqueia até com a senha certa (429)', async () => {
    for (let i = 0; i < 10; i++) {
      const r = await h.pedir(s, 'POST', '/api/conta/login', { corpo: { email: 'ana@seguranca.local', password: `errada-${i}` } });
      assert.equal(r.status, 401);
    }
    const r = await h.pedir(s, 'POST', '/api/conta/login', { corpo: LOGIN.user[1] });
    assert.equal(r.status, 429, `esperado 429, veio ${r.status}`);
  });

  it('[alta] login de administrador tem limite próprio: 10 erros e a 11ª tentativa é bloqueada', async () => {
    for (let i = 0; i < 10; i++) {
      const r = await h.pedir(s, 'POST', '/api/admin/login', { corpo: { email: 'admin@seguranca.local', password: `errada-${i}` } });
      assert.equal(r.status, 401);
    }
    const r = await h.pedir(s, 'POST', '/api/admin/login', { corpo: LOGIN.admin[1] });
    assert.equal(r.status, 429);
  });

  it('[média] "esqueci minha senha": no máximo 5 pedidos por IP a cada 15 minutos', async () => {
    for (let i = 0; i < 5; i++) {
      const r = await h.pedir(s, 'POST', '/api/senha/esqueci', { corpo: { email: `ninguem${i}@seguranca.local`, tipo: 'user' } });
      assert.equal(r.status, 200);
    }
    const r = await h.pedir(s, 'POST', '/api/senha/esqueci', { corpo: { email: 'ninguem9@seguranca.local', tipo: 'user' } });
    assert.equal(r.status, 429);
  });

  it('[média] "não lembro o e-mail": no máximo 3 pedidos por IP por hora', async () => {
    const corpo = { name: 'Pessoa Teste', phone: '(48)99999-0003', city: 'Criciúma', details: 'Usei um e-mail antigo no cadastro.' };
    for (let i = 0; i < 3; i++) {
      const r = await h.pedir(s, 'POST', '/api/senha/ajuda', { corpo });
      assert.equal(r.status, 201);
    }
    const r = await h.pedir(s, 'POST', '/api/senha/ajuda', { corpo });
    assert.equal(r.status, 429);
  });

  it('[média] cadastro de pessoa: no máximo 10 por IP por hora', async () => {
    for (let i = 0; i < 10; i++) {
      await h.pedir(s, 'POST', '/api/conta/cadastro', { corpo: { name: `Pessoa ${i}`, email: `limite${i}@seguranca.local`, password: 'SenhaLimite#1' } });
    }
    const r = await h.pedir(s, 'POST', '/api/conta/cadastro', { corpo: { name: 'Pessoa 11', email: 'limite11@seguranca.local', password: 'SenhaLimite#1' } });
    assert.equal(r.status, 429);
  });
});

describe('2c. enumeração de contas pelas mensagens', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  it('[média] login de pessoa: e-mail inexistente e e-mail existente com senha errada respondem igual', async () => {
    const a = await h.pedir(s, 'POST', '/api/conta/login', { corpo: { email: 'ninguem@seguranca.local', password: 'SenhaErrada#1' } });
    const b = await h.pedir(s, 'POST', '/api/conta/login', { corpo: { email: 'ana@seguranca.local', password: 'SenhaErrada#1' } });
    assert.equal(a.status, b.status);
    assert.equal(a.texto, b.texto);
  });

  it('[média] login de ONG: e-mail inexistente e e-mail de ONG com senha errada respondem igual', async () => {
    const a = await h.pedir(s, 'POST', '/api/ongs/login', { corpo: { email: 'ninguem@seguranca.local', password: 'SenhaErrada#1' } });
    const b = await h.pedir(s, 'POST', '/api/ongs/login', { corpo: { email: 'ong.a@seguranca.local', password: 'SenhaErrada#1' } });
    assert.equal(a.status, b.status);
    assert.equal(a.texto, b.texto);
  });

  it('[média] "esqueci minha senha" responde igual para conta existente e inexistente (a mensagem só troca o e-mail digitado)', async () => {
    const a = await h.pedir(s, 'POST', '/api/senha/esqueci', { corpo: { email: 'ninguem@seguranca.local', tipo: 'user' } });
    const b = await h.pedir(s, 'POST', '/api/senha/esqueci', { corpo: { email: 'ana@seguranca.local', tipo: 'user' } });
    assert.equal(a.status, b.status);
    assert.equal(a.texto.replace('ninguem@seguranca.local', 'X'), b.texto.replace('ana@seguranca.local', 'X'));
  });

  it('[média] "reenviar confirmação" responde igual para e-mail existente e inexistente', async () => {
    const a = await h.pedir(s, 'POST', '/api/conta/reenviar-confirmacao', { corpo: { email: 'ninguem@seguranca.local' } });
    const b = await h.pedir(s, 'POST', '/api/conta/reenviar-confirmacao', { corpo: { email: 'ana@seguranca.local' } });
    assert.equal(a.texto, b.texto);
  });

  it('[média] cadastro de pessoa com e-mail já usado não confirma que a conta existe (mesmo status de cadastro novo)', async () => {
    const duplicado = await h.pedir(s, 'POST', '/api/conta/cadastro', { corpo: { name: 'Outra Ana', email: 'ana@seguranca.local', password: 'SenhaNova#1' } });
    const novo = await h.pedir(s, 'POST', '/api/conta/cadastro', { corpo: { name: 'Pessoa Nova', email: 'pessoa.nova@seguranca.local', password: 'SenhaNova#1' } });
    assert.equal(duplicado.status, novo.status, `e-mail existente respondeu ${duplicado.status}: "${duplicado.json?.error}"`);
  });

  it('[média] cadastro de ONG com e-mail de ONG aprovada não revela o status da solicitação', async () => {
    const corpo = (email) => ({ name: 'ONG Teste', email, phone: '(48)99999-0009', city: 'Criciúma', address: 'Rua X, 1', password: 'SenhaOng#2026' });
    const duplicado = await h.pedir(s, 'POST', '/api/ongs/cadastro', { corpo: corpo('ong.a@seguranca.local') });
    const novo = await h.pedir(s, 'POST', '/api/ongs/cadastro', { corpo: corpo('ong.novo@seguranca.local') });
    assert.equal(duplicado.status, novo.status, `e-mail de ONG aprovada respondeu ${duplicado.status}: "${duplicado.json?.error}"`);
  });
});

describe('2d. senha: armazenamento, política e troca', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  it('[alta] modo arquivo: a senha é guardada com scrypt (sal:hash) e nunca em texto puro', async () => {
    const senha = 'SenhaSecreta#99';
    const r = await h.pedir(s, 'POST', '/api/conta/cadastro', { corpo: { name: 'Hash Teste', email: 'hash@seguranca.local', password: senha } });
    assert.equal(r.status, 201, r.texto);
    const usuario = h.lerDb(s).users.find((u) => u.email === 'hash@seguranca.local');
    assert.match(usuario.passwordHash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
    assert.ok(!h.lerDbTexto(s).includes(senha), 'senha em texto puro no db.json');
    assert.ok(!h.todosEmails(s).includes(senha), 'senha em texto puro em e-mail');
  });

  it('[baixa] política: senha de 6 caracteres deve ser recusada no cadastro de pessoa (mínimo 8, OWASP ASVS 2.1.1)', async () => {
    const r = await h.pedir(s, 'POST', '/api/conta/cadastro', { corpo: { name: 'Senha Curta', email: 'curta@seguranca.local', password: 'abc123' } });
    assert.equal(r.status, 400, `senha de 6 caracteres foi aceita (${r.status})`);
  });

  it('[média] trocar a senha pela própria conta derruba as outras sessões abertas', async () => {
    const sessao1 = `adotapet_user=${h.cookieDaResposta(await h.pedir(s, 'POST', '/api/conta/login', { corpo: LOGIN.user[1] }), 'user').split('=')[1]}`;
    const sessao2 = `adotapet_user=${h.cookieDaResposta(await h.pedir(s, 'POST', '/api/conta/login', { corpo: LOGIN.user[1] }), 'user').split('=')[1]}`;
    const troca = await h.pedir(s, 'PUT', '/api/conta/senha', { corpo: { current: h.SENHAS.ana, next: 'NovaAna#2026' }, cookie: sessao1 });
    assert.equal(troca.status, 200, troca.texto);
    const outra = await h.pedir(s, 'GET', '/api/conta/historico', { cookie: sessao2 });
    assert.equal(outra.status, 401, 'a sessão aberta em outro aparelho continuou válida após trocar a senha');
  });
});

describe('2e. redefinição de senha por e-mail', () => {
  let s;
  const TOKEN_EXPIRADO = 'a'.repeat(64);
  before(async () => {
    const db = {
      ...f.db,
      password_resets: [{ tokenHash: h.sha256(TOKEN_EXPIRADO), kind: 'user', userId: f.ids.ana, expiresAt: h.passado(), usedAt: null }],
    };
    s = await h.iniciarServidor({ db });
  });
  after(async () => s.parar());

  it('[alta] fluxo completo: link de uso único, troca a senha, derruba sessões e não reaproveita o token', async () => {
    const cookieAntigo = `adotapet_user=${h.cookieDaResposta(await h.pedir(s, 'POST', '/api/conta/login', { corpo: LOGIN.user[1] }), 'user').split('=')[1]}`;
    const antes = h.nomesEmails(s);
    await h.pedir(s, 'POST', '/api/senha/esqueci', { corpo: { email: 'ana@seguranca.local', tipo: 'user' } });
    const html = await h.esperarEmailNovo(s, 'redefinir-senha.html?token=', antes);
    assert.ok(html, 'e-mail com o link de redefinição não foi gerado');
    const token = html.match(/redefinir-senha\.html\?token=([0-9a-f]{64})/)[1];

    const ver = await h.pedir(s, 'GET', `/api/senha/token/${token}`);
    assert.equal(ver.status, 200);
    assert.ok(!ver.texto.includes('ana@seguranca.local'), 'página de redefinição mostra e-mail completo');

    const troca = await h.pedir(s, 'POST', '/api/senha/redefinir', { corpo: { token, password: 'NovaAna#2026' } });
    assert.equal(troca.status, 200, troca.texto);
    const reuso = await h.pedir(s, 'POST', '/api/senha/redefinir', { corpo: { token, password: 'OutraAna#2026' } });
    assert.equal(reuso.status, 410, 'token de redefinição foi reaproveitado');

    const novo = await h.pedir(s, 'POST', '/api/conta/login', { corpo: { email: 'ana@seguranca.local', password: 'NovaAna#2026' } });
    assert.equal(novo.status, 200);
    const antigo = await h.pedir(s, 'POST', '/api/conta/login', { corpo: LOGIN.user[1] });
    assert.equal(antigo.status, 401, 'senha antiga ainda entra');
    const sessaoRevogada = await h.pedir(s, 'GET', '/api/conta/historico', { cookie: cookieAntigo });
    assert.equal(sessaoRevogada.status, 401, 'sessão aberta antes da redefinição continuou válida');
  });

  it('[média] o token de redefinição não fica em texto puro no banco', async () => {
    const antes = h.nomesEmails(s);
    await h.pedir(s, 'POST', '/api/senha/esqueci', { corpo: { email: 'bruno@seguranca.local', tipo: 'user' } });
    const achado = await h.esperarEmailNovo(s, 'Bruno Teste', antes);
    assert.ok(achado, 'e-mail de redefinição do Bruno não foi gerado');
    const token = achado.match(/token=([0-9a-f]{64})/)[1];
    const texto = h.lerDbTexto(s);
    assert.ok(!texto.includes(token), 'token em texto puro no banco');
    assert.ok(texto.includes(h.sha256(token)));
  });

  it('[alta] token expirado não redefine a senha', async () => {
    const tokenExp = TOKEN_EXPIRADO;
    const ver = await h.pedir(s, 'GET', `/api/senha/token/${tokenExp}`);
    assert.equal(ver.status, 410);
    const troca = await h.pedir(s, 'POST', '/api/senha/redefinir', { corpo: { token: tokenExp, password: 'Expirada#2026' } });
    assert.equal(troca.status, 410);
    const entra = await h.pedir(s, 'POST', '/api/conta/login', { corpo: { email: 'ana@seguranca.local', password: 'Expirada#2026' } });
    assert.equal(entra.status, 401);
  });

  it('[média] token aleatório e token malformado recebem a mesma resposta do expirado (sem oráculo)', async () => {
    const aleatorio = await h.pedir(s, 'GET', `/api/senha/token/${h.sha256('nada').padEnd(64, '0')}`);
    const malformado = await h.pedir(s, 'GET', '/api/senha/token/abc');
    const expirado = await h.pedir(s, 'GET', `/api/senha/token/${TOKEN_EXPIRADO}`);
    assert.equal(aleatorio.status, expirado.status);
    assert.equal(malformado.status, expirado.status);
    assert.equal(aleatorio.texto, expirado.texto);
  });

  it('[média] Host forjado no pedido não vira o domínio do link no e-mail', async () => {
    const corpo = JSON.stringify({ email: 'bruno@seguranca.local', tipo: 'user' });
    const r = await h.pedirCru(s, '/api/senha/esqueci', {
      metodo: 'POST', corpo, cabecalhos: { Host: 'evil.example', 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(corpo) },
    });
    assert.equal(r.status, 200);
    await new Promise((res) => setTimeout(res, 1500));
    assert.ok(!h.todosEmails(s).includes('evil.example'), 'link de redefinição aponta para o host forjado');
  });
});
