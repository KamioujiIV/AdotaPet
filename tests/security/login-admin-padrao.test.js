// Seção: admin entra pelo login padrão (POST /api/conta/login) com o próprio e-mail e senha.
// Uso: node --test tests/security/login-admin-padrao.test.js
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers');

const f = h.criarFixture();
const EMAIL_ADMIN = 'admin@seguranca.local';
const EMAIL_ANA = 'ana@seguranca.local';
const LOGIN = '/api/conta/login';

describe('login padrão aceita a conta do admin', () => {
  let s;
  let cookieAdmin;
  let cookiePessoaDoAdmin;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  it('e-mail e senha do admin: 200, body com user, cookie de admin e cookie de pessoa', async () => {
    const r = await h.pedir(s, 'POST', LOGIN, { corpo: { email: EMAIL_ADMIN, password: h.SENHAS.admin } });
    assert.equal(r.status, 200, r.texto);
    assert.equal(r.json.admin, true);
    assert.equal(r.json.user.email, EMAIL_ADMIN);
    assert.ok(!('passwordHash' in r.json.user), 'a resposta não pode trazer hash de senha');
    cookieAdmin = h.cookieDaResposta(r, 'admin');
    cookiePessoaDoAdmin = h.cookieDaResposta(r, 'user');
    assert.ok(cookieAdmin, 'cookie adotapet_admin não foi devolvido');
    assert.ok(cookiePessoaDoAdmin, 'cookie adotapet_user não foi devolvido');
  });

  it('e-mail do admin com senha errada: 401, sem cookie de admin nem de pessoa', async () => {
    const r = await h.pedir(s, 'POST', LOGIN, { corpo: { email: EMAIL_ADMIN, password: 'SenhaErrada#2026' } });
    assert.equal(r.status, 401, r.texto);
    assert.deepEqual(r.json, { error: 'E-mail ou senha incorretos.' });
    assert.equal(h.cookieDaResposta(r, 'admin'), null);
    assert.equal(h.cookieDaResposta(r, 'user'), null);
  });

  it('conta de pessoa comum com senha certa: 200 e sem cookie de admin', async () => {
    const r = await h.pedir(s, 'POST', LOGIN, { corpo: { email: EMAIL_ANA, password: h.SENHAS.ana } });
    assert.equal(r.status, 200, r.texto);
    assert.equal(r.json.admin, undefined);
    assert.equal(r.json.user.email, EMAIL_ANA);
    assert.ok(h.cookieDaResposta(r, 'user'), 'cookie de pessoa não foi devolvido');
    assert.equal(h.cookieDaResposta(r, 'admin'), null);
  });

  it('conta de pessoa com senha errada e e-mail que não é de admin: 401', async () => {
    const r = await h.pedir(s, 'POST', LOGIN, { corpo: { email: EMAIL_ANA, password: 'SenhaErrada#2026' } });
    assert.equal(r.status, 401, r.texto);
    assert.equal(h.cookieDaResposta(r, 'admin'), null);
    assert.equal(h.cookieDaResposta(r, 'user'), null);
  });

  it('e-mail do admin chamado duas vezes não duplica a linha em users', async () => {
    const r = await h.pedir(s, 'POST', LOGIN, { corpo: { email: EMAIL_ADMIN, password: h.SENHAS.admin } });
    assert.equal(r.status, 200, r.texto);
    const contas = h.lerDb(s).users.filter((u) => u.email === EMAIL_ADMIN);
    assert.equal(contas.length, 1);
    assert.equal(contas[0].passwordHash, null, 'conta do admin não pode ter senha própria');
  });

  it('depois do login pelo padrão, a sessão de admin vale: GET /api/admin/ongs-aprovadas responde 200', async () => {
    const r = await h.pedir(s, 'GET', '/api/admin/ongs-aprovadas', { cookie: cookieAdmin });
    assert.equal(r.status, 200, r.texto);
    assert.ok(r.json.ongs.some((o) => o.id === f.ids.ongA));
  });

  it('a sessão de pessoa aberta pelo login do admin também vale', async () => {
    const r = await h.pedir(s, 'GET', '/api/conta/historico', { cookie: cookiePessoaDoAdmin });
    assert.equal(r.status, 200, r.texto);
  });

  it('o login pelo padrão gera registro "login-padrao" no log de atuação, sem e-mail nem senha', () => {
    const arquivo = path.join(s.dataDir, 'admin-atuacao.log');
    assert.ok(fs.existsSync(arquivo), 'log de auditoria não foi criado');
    const conteudo = fs.readFileSync(arquivo, 'utf8');
    const linhas = conteudo.trim().split('\n').map((l) => JSON.parse(l));
    const padrao = linhas.filter((l) => l.acao === 'login-padrao');
    assert.ok(padrao.length >= 1, 'nenhum registro login-padrao');
    for (const l of padrao) assert.equal(l.adminId, f.ids.admin);
    assert.ok(!conteudo.includes('@'), 'o log não pode trazer e-mails');
    assert.ok(!conteudo.includes(h.SENHAS.admin), 'o log não pode trazer senhas');
  });
});

describe('falhas repetidas no login padrão contam no limite', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  it('10 senhas erradas do admin dão 401 cada uma (contadas uma vez), a 11ª dá 429', async () => {
    for (let i = 1; i <= 10; i++) {
      const r = await h.pedir(s, 'POST', LOGIN, { corpo: { email: EMAIL_ADMIN, password: `Errada${i}#2026` } });
      assert.equal(r.status, 401, `tentativa ${i}: ${r.texto}`);
    }
    const bloqueada = await h.pedir(s, 'POST', LOGIN, { corpo: { email: EMAIL_ADMIN, password: h.SENHAS.admin } });
    assert.equal(bloqueada.status, 429, bloqueada.texto);
    assert.equal(h.cookieDaResposta(bloqueada, 'admin'), null);
  });
});
