// Seção 1: autorização e IDOR. Sem sessão, com sessão de outro papel, expirada ou inválida devem dar 401.
// Um usuário nunca enxerga nem altera adoções, doações ou denúncias de outro.
// Uso: node --test tests/security/autorizacao.test.js
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const ROTAS_ADMIN = (ids) => [
  ['GET', '/api/admin/solicitacoes'],
  ['GET', '/api/admin/admins'],
  ['GET', '/api/admin/contas?q=ana'],
  ['POST', '/api/admin/contas/senha', { kind: 'user', id: ids.ana, password: 'NovaSenha#1' }],
  ['GET', '/api/admin/ajuda'],
  ['POST', `/api/admin/solicitacoes/${ids.ongP}/aprovar`],
  ['POST', '/api/admin/admins', { name: 'Intruso', email: 'intruso@seguranca.local', password: 'SenhaIntruso1' }],
];
const ROTAS_ONG = (ids) => [
  ['GET', '/api/ongs/painel/resumo'],
  ['GET', '/api/ongs/painel/pets'],
  ['POST', '/api/ongs/painel/pets', { name: 'Intruso' }],
  ['PUT', `/api/ongs/painel/pets/${ids.petA}`, { name: 'Hack' }],
  ['DELETE', `/api/ongs/painel/pets/${ids.petA}`],
  ['GET', '/api/ongs/painel/denuncias'],
  ['POST', `/api/ongs/painel/denuncias/${ids.denunciaAna}/aceitar`],
  ['GET', '/api/ongs/painel/pedidos'],
  ['POST', `/api/ongs/painel/pedidos/${ids.pedidoAna}/aprovar`],
  ['GET', '/api/ongs/painel/doacoes'],
];
const ROTAS_PESSOA = (ids) => [
  ['GET', '/api/conta/historico'],
  ['PUT', '/api/conta/perfil', { name: 'Hack', email: 'hack@seguranca.local', phone: '' }],
  ['PUT', '/api/conta/senha', { current: 'x', next: 'NovaSenha#1' }],
  ['POST', '/api/adocoes', { petId: ids.petB }],
  ['POST', `/api/adocoes/${ids.pedidoAna}/desistir`, {}],
  ['POST', '/api/doacoes', { ngoId: ids.ongA, amount: 10, method: 'pix' }],
];

const f = h.criarFixture();

describe('1. autorização: rotas protegidas', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  const grupos = () => [
    ['admin', ROTAS_ADMIN(f.ids)],
    ['ong', ROTAS_ONG(f.ids)],
    ['user', ROTAS_PESSOA(f.ids)],
  ];

  describe('sem nenhuma sessão responde 401', () => {
    for (const [papel, rotas] of grupos()) {
      for (const [metodo, caminho, corpo] of rotas) {
        it(`[alta] ${metodo} ${caminho} (${papel})`, async () => {
          const r = await h.pedir(s, metodo, caminho, { corpo });
          assert.equal(r.status, 401, `esperado 401, veio ${r.status}: ${r.texto.slice(0, 200)}`);
        });
      }
    }
  });

  describe('sessão de outro papel, expirada, revogada ou inválida responde 401', () => {
    const invalidos = (f) => [
      ['token aleatório', h.sha256('nunca-existiu')],
      ['token expirado do mesmo papel', null],
      ['malformado (cookie não decodifica)', '%E0%A4%A'],
    ];
    const cookiesErrados = (papel) => {
      const lista = [];
      // Só tokens que não são válidos para o papel em teste (ONG pendente conta como "sem permissão").
      const outros = { admin: ['ongA', 'ana', 'bruno'], ong: ['admin', 'ana', 'ongP'], user: ['admin', 'ongA', 'ongP'] }[papel];
      for (const nome of outros) lista.push([`token de ${nome} usado como ${papel}`, f.tokens[nome]]);
      return lista;
    };
    for (const [papel, rotas] of grupos()) {
      it(`[alta] ${papel}: tokens de outros papéis, expirados e inválidos em todas as rotas`, async () => {
        const expirado = papel === 'admin' ? f.tokens.expAdmin : papel === 'ong' ? f.tokens.expOngA : f.tokens.expAna;
        const casos = [...cookiesErrados(papel), ['expirado', expirado], ...invalidos(f).filter((c) => c[1] !== null)];
        const falhas = [];
        for (const [metodo, caminho, corpo] of rotas) {
          for (const [descricao, tok] of casos) {
            const cookie = tok.includes('%') ? `${h.NOMES_COOKIE[papel]}=${tok}` : h.cookieDe(papel, tok);
            const r = await h.pedir(s, metodo, caminho, { corpo, cookie });
            if (r.status !== 401) falhas.push(`${metodo} ${caminho} com ${descricao}: ${r.status}`);
          }
        }
        assert.deepEqual(falhas, [], 'sessões erradas não podem passar');
      });
    }

    it('[alta] token de ONG aprovada não funciona como cookie de pessoa (e vice-versa)', async () => {
      const r1 = await h.pedir(s, 'GET', '/api/conta/historico', { cookie: h.cookieDe('user', f.tokens.ongA) });
      const r2 = await h.pedir(s, 'GET', '/api/ongs/painel/resumo', { cookie: h.cookieDe('ong', f.tokens.ana) });
      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
    });

    it('[alta] ONG com cadastro pendente e sessão válida não acessa o painel', async () => {
      const r = await h.pedir(s, 'GET', '/api/ongs/painel/pets', { cookie: h.cookieDe('ong', f.tokens.ongP) });
      assert.equal(r.status, 401);
    });

    it('[alta] sessão de admin não vira sessão de ONG pelo nome do cookie', async () => {
      const r = await h.pedir(s, 'GET', '/api/ongs/painel/resumo', { cookie: h.cookieDe('ong', f.tokens.admin) });
      assert.equal(r.status, 401);
    });

    it('[alta] /api/admin/me e /api/ongs/me não revelam dados sem sessão', async () => {
      const a = await h.pedir(s, 'GET', '/api/admin/me');
      const o = await h.pedir(s, 'GET', '/api/ongs/me');
      assert.equal(a.json?.admin ?? null, null);
      assert.equal(o.json?.ngo ?? null, null);
    });
  });

  describe('um usuário não acessa dados de outro', () => {
    it('[alta] pessoa B não consegue desistir do pedido de adoção da pessoa A (404) e o pedido continua pendente', async () => {
      const r = await h.pedir(s, 'POST', `/api/adocoes/${f.ids.pedidoAna}/desistir`, { corpo: { reason: 'outro' }, cookie: h.cookieDe('user', f.tokens.bruno) });
      assert.equal(r.status, 404, `veio ${r.status}`);
      const pedido = h.lerDb(s).adoption_requests.find((p) => p.id === f.ids.pedidoAna);
      assert.equal(pedido.status, 'pending');
      assert.equal(pedido.withdrawnAt, undefined);
    });

    it('[alta] histórico da pessoa B não traz pedidos, doações nem denúncias da pessoa A', async () => {
      const r = await h.pedir(s, 'GET', '/api/conta/historico', { cookie: h.cookieDe('user', f.tokens.bruno) });
      assert.equal(r.status, 200);
      assert.deepEqual(r.json.requests, []);
      assert.deepEqual(r.json.donations, []);
      assert.deepEqual(r.json.reports, []);
    });

    it('controle: histórico da pessoa A traz o que é dela', async () => {
      const r = await h.pedir(s, 'GET', '/api/conta/historico', { cookie: h.cookieDe('user', f.tokens.ana) });
      assert.equal(r.json.requests.length, 1);
      assert.equal(r.json.donations.length, 1);
      assert.equal(r.json.reports.length, 1);
    });

    it('[alta] ONG B não altera nem apaga pet da ONG A', async () => {
      const cookie = h.cookieDe('ong', f.tokens.ongB);
      const put = await h.pedir(s, 'PUT', `/api/ongs/painel/pets/${f.ids.petA}`, { corpo: { name: 'Hack', species: 'Gato', sex: 'Macho', size: 'Pequeno', ageMonths: 3 }, cookie });
      const del = await h.pedir(s, 'DELETE', `/api/ongs/painel/pets/${f.ids.petLivreA}`, { cookie });
      assert.equal(put.status, 404, `PUT veio ${put.status}`);
      assert.equal(del.status, 404, `DELETE veio ${del.status}`);
      const pet = h.lerDb(s).pets.find((p) => p.id === f.ids.petA);
      assert.equal(pet.name, 'Luna');
      assert.ok(h.lerDb(s).pets.some((p) => p.id === f.ids.petLivreA), 'pet de outra ONG não pode ser removido');
    });

    it('[alta] ONG B não aprova o pedido de adoção nem aceita a denúncia da ONG A', async () => {
      const cookie = h.cookieDe('ong', f.tokens.ongB);
      const pedido = await h.pedir(s, 'POST', `/api/ongs/painel/pedidos/${f.ids.pedidoAna}/aprovar`, { cookie });
      const denuncia = await h.pedir(s, 'POST', `/api/ongs/painel/denuncias/${f.ids.denunciaAna}/aceitar`, { cookie, corpo: {} });
      assert.equal(pedido.status, 404);
      assert.equal(denuncia.status, 404);
      assert.equal(h.lerDb(s).adoption_requests.find((p) => p.id === f.ids.pedidoAna).status, 'pending');
      assert.equal(h.lerDb(s).reports.find((d) => d.id === f.ids.denunciaAna).status, 'pending');
    });

    it('[alta] painéis da ONG B não listam pedidos, denúncias nem doações da ONG A', async () => {
      const cookie = h.cookieDe('ong', f.tokens.ongB);
      const pedidos = await h.pedir(s, 'GET', '/api/ongs/painel/pedidos', { cookie });
      const denuncias = await h.pedir(s, 'GET', '/api/ongs/painel/denuncias', { cookie });
      const doacoes = await h.pedir(s, 'GET', '/api/ongs/painel/doacoes', { cookie });
      assert.ok(!pedidos.texto.includes(f.ids.pedidoAna));
      assert.ok(!denuncias.texto.includes(f.ids.denunciaAna));
      assert.equal(doacoes.json.count, 0);
      assert.equal(doacoes.json.totalCents, 0);
    });

    it('[alta] o perfil usa só a conta da sessão: id enviado no corpo é ignorado', async () => {
      const r = await h.pedir(s, 'PUT', '/api/conta/perfil', {
        corpo: { id: f.ids.ana, name: 'Bruno Renomeado', email: 'bruno@seguranca.local', phone: '(48)99999-0002', city: 'Criciúma' },
        cookie: h.cookieDe('user', f.tokens.bruno),
      });
      assert.equal(r.status, 200);
      const users = h.lerDb(s).users;
      assert.equal(users.find((u) => u.id === f.ids.ana).name, 'Ana Teste');
      assert.equal(users.find((u) => u.id === f.ids.bruno).name, 'Bruno Renomeado');
    });

    it('[alta] doação grava o doador da sessão, não userId/donorEmail do corpo', async () => {
      const r = await h.pedir(s, 'POST', '/api/doacoes', {
        corpo: { ngoId: f.ids.ongB, amount: 25, method: 'pix', userId: f.ids.ana, donorEmail: 'ana@seguranca.local' },
        cookie: h.cookieDe('user', f.tokens.bruno),
      });
      assert.equal(r.status, 201);
      const ultima = h.lerDb(s).donations.at(-1);
      assert.equal(ultima.userId, f.ids.bruno);
      assert.equal(ultima.donorEmail, 'bruno@seguranca.local');
    });

    it('[alta] pedido de adoção usa a conta da sessão, não userId/adopterEmail do corpo', async () => {
      const r = await h.pedir(s, 'POST', '/api/adocoes', {
        corpo: { petId: f.ids.petB, userId: f.ids.ana, adopterEmail: 'ana@seguranca.local' },
        cookie: h.cookieDe('user', f.tokens.bruno),
      });
      assert.equal(r.status, 201);
      const ultimo = h.lerDb(s).adoption_requests.at(-1);
      assert.equal(ultimo.userId, f.ids.bruno);
      assert.equal(ultimo.adopterEmail, 'bruno@seguranca.local');
    });

    it('[média] denúncia anônima feita com a sessão da pessoa A não aparece no histórico dela', async () => {
      const r = await h.pedir(s, 'POST', '/api/denuncias', {
        corpo: { type: 'fome', place: 'Rua Anônima, 5', description: 'Descrição anônima com mais de vinte caracteres.', ngoId: f.ids.ongA, anonymous: true },
        cookie: h.cookieDe('user', f.tokens.ana),
      });
      assert.equal(r.status, 201);
      const historico = await h.pedir(s, 'GET', '/api/conta/historico', { cookie: h.cookieDe('user', f.tokens.ana) });
      assert.equal(historico.json.reports.length, 1, 'denúncia anônima não pode ficar ligada à conta');
    });
  });
});
