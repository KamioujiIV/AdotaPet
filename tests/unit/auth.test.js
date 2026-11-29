// Testes unitários de lib/auth.js: sessões em cookie, middlewares e tratamento de erro. Usa DATA_DIR temporário.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
require('./support');
const store = require('../../lib/store');
const auth = require('../../lib/auth');

const DIA = 864e5;

function criarReq(cookie = '', secure = false) {
  return { headers: cookie ? { cookie } : {}, secure };
}

function criarRes() {
  const res = {
    cookies: {}, limpos: [], statusCode: 200, corpo: undefined,
    cookie(nome, valor, opts) { this.cookies[nome] = { valor, opts }; },
    clearCookie(nome, opts) { this.limpos.push({ nome, opts }); },
    status(c) { this.statusCode = c; return this; },
    json(c) { this.corpo = c; return this; },
  };
  return res;
}

const tokenDe = (res, nome) => res.cookies[nome].valor;

async function usuario(nome = 'Ana') {
  return store.table('users').insert({ nome, email: `${nome.toLowerCase()}-${crypto.randomUUID()}@x.com` });
}

describe('startSession', () => {
  test('cria cookie httpOnly, SameSite strict, path / e validade de 7 dias', async () => {
    const u = await usuario();
    const res = criarRes();
    await auth.startSession('user', criarReq(), res, u.id);
    const c = res.cookies.adotapet_user;
    assert.ok(c, 'cookie adotapet_user não foi definido');
    assert.match(c.valor, /^[0-9a-f]{64}$/);
    assert.equal(c.opts.httpOnly, true);
    assert.equal(c.opts.sameSite, 'strict');
    assert.equal(c.opts.path, '/');
    assert.equal(c.opts.maxAge, 7 * DIA);
    assert.equal(c.opts.secure, false);
  });

  test('marca secure quando a requisição é HTTPS', async () => {
    const u = await usuario();
    const res = criarRes();
    await auth.startSession('user', criarReq('', true), res, u.id);
    assert.equal(res.cookies.adotapet_user.opts.secure, true);
  });

  test('grava só o hash SHA-256 do token, nunca o token', async () => {
    const u = await usuario();
    const res = criarRes();
    await auth.startSession('user', criarReq(), res, u.id);
    const token = tokenDe(res, 'adotapet_user');
    const linhas = await store.table('user_sessions').select({ userId: u.id });
    assert.equal(linhas.length, 1);
    assert.equal(linhas[0].tokenHash, store.sha256(token));
    assert.ok(!JSON.stringify(linhas).includes(token));
  });

  test('validade gravada fica em torno de 7 dias a partir de agora', async () => {
    const u = await usuario();
    const antes = Date.now();
    await auth.startSession('user', criarReq(), criarRes(), u.id);
    const [linha] = await store.table('user_sessions').select({ userId: u.id });
    const validade = Date.parse(linha.expiresAt);
    assert.ok(validade >= antes + 7 * DIA - 1000 && validade <= Date.now() + 7 * DIA + 1000);
  });

  test('remove sessões expiradas ao criar uma nova', async () => {
    const velho = await usuario('Velho');
    await store.table('user_sessions').insert({ tokenHash: 'expirado', userId: velho.id, expiresAt: new Date(Date.now() - DIA).toISOString() });
    await auth.startSession('user', criarReq(), criarRes(), (await usuario()).id);
    const expirados = await store.table('user_sessions').select({ tokenHash: 'expirado' });
    assert.equal(expirados.length, 0);
  });
});

describe('currentUser', () => {
  test('devolve o usuário dono do cookie válido, mesmo com outros cookies na frente', async () => {
    const u = await usuario();
    const res = criarRes();
    await auth.startSession('user', criarReq(), res, u.id);
    const req = criarReq(`tema=escuro; adotapet_user=${tokenDe(res, 'adotapet_user')}; x=1`);
    assert.equal((await auth.currentUser('user', req)).id, u.id);
  });

  test('sem cookie, cookie errado ou sessão inexistente devolve null', async () => {
    assert.equal(await auth.currentUser('user', criarReq()), null);
    assert.equal(await auth.currentUser('user', criarReq('adotapet_user=' + 'f'.repeat(64))), null);
  });

  test('cookie com porcentagem inválida é tratado como ausente (não lança)', async () => {
    assert.equal(await auth.currentUser('user', criarReq('adotapet_user=%E0%A4%A')), null);
  });

  test('sessão expirada não autentica', async () => {
    const u = await usuario();
    const token = crypto.randomBytes(32).toString('hex');
    await store.table('user_sessions').insert({ tokenHash: store.sha256(token), userId: u.id, expiresAt: new Date(Date.now() - 1000).toISOString() });
    assert.equal(await auth.currentUser('user', criarReq(`adotapet_user=${token}`)), null);
  });

  test('sessão cujo usuário foi apagado devolve null', async () => {
    const u = await usuario();
    const res = criarRes();
    await auth.startSession('user', criarReq(), res, u.id);
    await store.table('users').remove({ id: u.id });
    assert.equal(await auth.currentUser('user', criarReq(`adotapet_user=${tokenDe(res, 'adotapet_user')}`)), null);
  });

  test('cookie de usuário não serve como sessão de admin (tipos separados)', async () => {
    const u = await usuario();
    const res = criarRes();
    await auth.startSession('user', criarReq(), res, u.id);
    const req = criarReq(`adotapet_admin=${tokenDe(res, 'adotapet_user')}`);
    assert.equal(await auth.currentUser('admin', req), null);
  });
});

describe('endSession', () => {
  test('apaga a sessão no banco e limpa o cookie', async () => {
    const u = await usuario();
    const res = criarRes();
    await auth.startSession('user', criarReq(), res, u.id);
    const req = criarReq(`adotapet_user=${tokenDe(res, 'adotapet_user')}`);
    const saida = criarRes();
    await auth.endSession('user', req, saida);
    assert.deepEqual(saida.limpos, [{ nome: 'adotapet_user', opts: { path: '/' } }]);
    assert.equal(await auth.currentUser('user', req), null);
  });

  test('sem cookie apenas limpa, sem erro', async () => {
    const saida = criarRes();
    await auth.endSession('ngo', criarReq(), saida);
    assert.equal(saida.limpos[0].nome, 'adotapet_ong');
  });
});

describe('middlewares', () => {
  test('requireUser sem sessão responde 401 com mensagem e não chama next', async () => {
    const res = criarRes();
    let chamadoNext = false;
    await auth.requireUser(criarReq(), res, () => { chamadoNext = true; });
    assert.equal(res.statusCode, 401);
    assert.equal(res.corpo.error, 'Entre na sua conta.');
    assert.equal(chamadoNext, false);
  });

  test('requireUser com sessão válida define req.user e chama next', async () => {
    const u = await usuario();
    const res = criarRes();
    await auth.startSession('user', criarReq(), res, u.id);
    const req = criarReq(`adotapet_user=${tokenDe(res, 'adotapet_user')}`);
    let chamadoNext = false;
    await auth.requireUser(req, criarRes(), () => { chamadoNext = true; });
    assert.equal(chamadoNext, true);
    assert.equal(req.user.id, u.id);
  });

  test('requireAdmin sem sessão responde com a mensagem de administrador', async () => {
    const res = criarRes();
    await auth.requireAdmin(criarReq(), res, () => {});
    assert.equal(res.statusCode, 401);
    assert.equal(res.corpo.error, 'Faça login como administrador.');
  });

  test('requireNgo só libera ONG aprovada', async () => {
    const ong = async (status) => {
      const linha = await store.table('ngo_requests').insert({ nome: 'ONG', status, email: `${status}-${crypto.randomUUID()}@ong.org` });
      const res = criarRes();
      await auth.startSession('ngo', criarReq(), res, linha.id);
      return criarReq(`adotapet_ong=${tokenDe(res, 'adotapet_ong')}`);
    };
    for (const status of ['pending', 'rejected']) {
      const res = criarRes();
      let chamado = false;
      await auth.requireNgo(await ong(status), res, () => { chamado = true; });
      assert.equal(res.statusCode, 401, `status ${status}`);
      assert.equal(res.corpo.error, 'Entre com a conta da ONG.');
      assert.equal(chamado, false);
    }
    const req = await ong('approved');
    let chamado = false;
    await auth.requireNgo(req, criarRes(), () => { chamado = true; });
    assert.equal(chamado, true);
    assert.equal(req.ngo.status, 'approved');
  });

  test('falha no banco é repassada ao next(err), não vira exceção solta', async (t) => {
    t.mock.method(store, 'table', () => { throw new Error('banco fora do ar'); });
    let erro = null;
    await auth.requireUser(criarReq('adotapet_user=abc'), criarRes(), (e) => { erro = e; });
    assert.ok(erro instanceof Error);
    assert.equal(erro.message, 'banco fora do ar');
  });
});
