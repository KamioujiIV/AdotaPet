// Seção: atuação do administrador (área da pessoa e painel da ONG). Sem sessão de admin: 401.
// Sessão de pessoa ou de ONG não acessa essas rotas. Com admin: só ONG aprovada, e tudo fica auditado.
// Uso: node --test tests/security/admin-atuacao.test.js
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const h = require('./helpers');

const f = h.criarFixture();
const EMAIL_ADMIN = 'admin@seguranca.local';

describe('atuação do administrador', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  const ROTAS = (ids) => [
    ['POST', '/api/admin/atuar/pessoa'],
    ['GET', '/api/admin/ongs-aprovadas'],
    ['POST', '/api/admin/atuar/ong', { ngoId: ids.ongA }],
  ];

  describe('sem sessão de admin responde 401', () => {
    for (const [metodo, caminho, corpo] of ROTAS(f.ids)) {
      it(`${metodo} ${caminho}`, async () => {
        const r = await h.pedir(s, metodo, caminho, { corpo });
        assert.equal(r.status, 401, r.texto.slice(0, 200));
      });
    }
  });

  describe('sessão de pessoa ou de ONG comum não acessa', () => {
    const cookies = () => [h.cookieDe('user', f.tokens.ana), h.cookieDe('ong', f.tokens.ongA)];
    for (const [metodo, caminho, corpo] of ROTAS(f.ids)) {
      it(`${metodo} ${caminho}`, async () => {
        for (const cookie of cookies()) {
          const r = await h.pedir(s, metodo, caminho, { corpo, cookie });
          assert.ok([401, 403].includes(r.status), `esperado 401/403, veio ${r.status}`);
        }
      });
    }
  });

  describe('com sessão de admin', () => {
    const adminCookie = () => h.cookieDe('admin', f.tokens.admin);
    let idPessoa;
    let cookiePessoa;

    it('abre a área da pessoa: cria a conta e devolve o cookie de pessoa', async () => {
      const r = await h.pedir(s, 'POST', '/api/admin/atuar/pessoa', { cookie: adminCookie() });
      assert.equal(r.status, 200, r.texto);
      assert.deepEqual(r.json, { ok: true, redirect: '/' });
      cookiePessoa = h.cookieDaResposta(r, 'user');
      assert.ok(cookiePessoa, 'cookie adotapet_user não foi devolvido');
      const historico = await h.pedir(s, 'GET', '/api/conta/historico', { cookie: cookiePessoa });
      assert.equal(historico.status, 200, historico.texto);
      const db = h.lerDb(s);
      const contas = db.users.filter((u) => u.email === EMAIL_ADMIN);
      assert.equal(contas.length, 1);
      idPessoa = contas[0].id;
      assert.equal(contas[0].passwordHash, null, 'conta do admin não pode ter senha');
    });

    it('chamar de novo não duplica a conta', async () => {
      const r = await h.pedir(s, 'POST', '/api/admin/atuar/pessoa', { cookie: adminCookie() });
      assert.equal(r.status, 200, r.texto);
      const contas = h.lerDb(s).users.filter((u) => u.email === EMAIL_ADMIN);
      assert.equal(contas.length, 1);
      assert.equal(contas[0].id, idPessoa);
    });

    it('não altera a sessão de admin', async () => {
      const r = await h.pedir(s, 'GET', '/api/admin/solicitacoes', { cookie: adminCookie() });
      assert.equal(r.status, 200, r.texto);
    });

    it('lista só as ONGs aprovadas, com somente id, nome e cidade', async () => {
      const r = await h.pedir(s, 'GET', '/api/admin/ongs-aprovadas', { cookie: adminCookie() });
      assert.equal(r.status, 200, r.texto);
      const ids = r.json.ongs.map((o) => o.id);
      assert.ok(ids.includes(f.ids.ongA));
      assert.ok(ids.includes(f.ids.ongB));
      assert.ok(!ids.includes(f.ids.ongP), 'ONG pendente não pode aparecer');
      for (const o of r.json.ongs) assert.deepEqual(Object.keys(o).sort(), ['city', 'id', 'name']);
      assert.ok(!r.texto.includes('passwordHash') && !r.texto.includes('ong.a@seguranca.local'));
    });

    it('ONG aprovada: abre a sessão e o painel responde 200', async () => {
      const r = await h.pedir(s, 'POST', '/api/admin/atuar/ong', { corpo: { ngoId: f.ids.ongA }, cookie: adminCookie() });
      assert.equal(r.status, 200, r.texto);
      assert.deepEqual(r.json, { ok: true, redirect: '/ong.html' });
      const cookieOng = h.cookieDaResposta(r, 'ong');
      assert.ok(cookieOng, 'cookie adotapet_ong não foi devolvido');
      const painel = await h.pedir(s, 'GET', '/api/ongs/painel/resumo', { cookie: cookieOng });
      assert.equal(painel.status, 200, painel.texto);
    });

    it('ONG pendente responde 404', async () => {
      const r = await h.pedir(s, 'POST', '/api/admin/atuar/ong', { corpo: { ngoId: f.ids.ongP }, cookie: adminCookie() });
      assert.equal(r.status, 404);
      assert.deepEqual(r.json, { error: 'ONG não encontrada ou não aprovada.' });
    });

    it('id inválido ou ausente responde 404', async () => {
      for (const corpo of [{ ngoId: 'nao-e-uuid' }, { ngoId: "' or 1=1 --" }, {}]) {
        const r = await h.pedir(s, 'POST', '/api/admin/atuar/ong', { corpo, cookie: adminCookie() });
        assert.equal(r.status, 404, JSON.stringify(corpo));
        assert.deepEqual(r.json, { error: 'ONG não encontrada ou não aprovada.' });
      }
    });

    it('cada ação bem-sucedida gera registro de auditoria, sem e-mails', () => {
      const arquivo = path.join(s.dataDir, 'admin-atuacao.log');
      assert.ok(fs.existsSync(arquivo), 'log de auditoria não foi criado');
      const linhas = fs.readFileSync(arquivo, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      const pessoa = linhas.filter((l) => l.acao === 'pessoa');
      const ong = linhas.filter((l) => l.acao === 'ong');
      assert.equal(pessoa.length, 2, 'uma linha por chamada bem-sucedida (a segunda também conta)');
      assert.equal(ong.length, 1, 'as chamadas com 404 não entram no log');
      assert.equal(ong[0].ngoId, f.ids.ongA);
      for (const l of linhas) {
        assert.equal(l.adminId, f.ids.admin);
        assert.equal(new Date(l.data).toISOString(), l.data);
      }
      assert.ok(!fs.readFileSync(arquivo, 'utf8').includes('@'), 'o log não pode trazer e-mails');
    });
  });
});
