// Teste do caminho Supabase Auth de lib/credentials.js com um fetch falso (não fala com o Supabase de verdade).
const assert = require('assert');
process.env.SUPABASE_URL = 'http://supabase.falso';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_falso';
process.env.SITE_URL = 'http://site.falso';

let replies = [], calls = [];
global.fetch = async (url, opts = {}) => {
  calls.push(`${opts.method || 'GET'} ${new URL(url).pathname}`);
  const [status, body] = replies.shift() || [200, []];
  return { ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) };
};
const run = async (r, fn) => { replies = r; calls = []; return fn(); };

const store = require('../lib/store');
const c = require('../lib/credentials');
assert.equal(c.remote, true);

(async () => {
  const novo = { id: 'u1', email: 'a@teste.local', authUserId: 'auth-1' };
  assert.equal(await run([[400, { error_code: 'email_not_confirmed' }]], () => c.checkLogin('users', novo, 'x')), 'unconfirmed');
  assert.equal(await run([[400, { error_code: 'invalid_credentials' }]], () => c.checkLogin('users', novo, 'x')), 'bad');
  assert.equal(await run([[200, { access_token: 't' }]], () => c.checkLogin('users', novo, 'x')), 'ok');

  // Conta antiga: senha certa entra mesmo se o Auth recusar a cópia (weak_password); senha errada nem chama o Auth.
  const antiga = { id: 'u2', email: 'b@teste.local', passwordHash: store.hashPassword('senha-antiga') };
  assert.equal(await run([[422, { error_code: 'weak_password' }]], () => c.checkLogin('users', antiga, 'senha-antiga')), 'ok');
  assert.equal(await run([], () => c.checkLogin('users', antiga, 'errada')), 'bad');
  assert.deepEqual(calls, []);
  // Cópia que funciona: cria no Auth e grava o vínculo apagando o hash.
  await run([[200, { id: 'auth-2' }], [200, [{}]]], () => c.checkLogin('users', antiga, 'senha-antiga'));
  assert.deepEqual(calls, ['POST /auth/v1/admin/users', 'PATCH /rest/v1/users']);

  // Troca de senha de conta antiga com o Auth recusando: grava a senha nova no hash local em vez de dar erro.
  await run([[422, { error_code: 'weak_password' }], [200, [{}]]], () => c.setPassword('users', { ...antiga, id: 'u3' }, 'nova'));
  assert.deepEqual(calls, ['POST /auth/v1/admin/users', 'PATCH /rest/v1/users']);

  // Cadastro com e-mail que já existe (Supabase responde 200 sem identidades).
  await assert.rejects(run([[200, { id: 'x', identities: [] }]], () => c.newCredentials('c@teste.local', 'segredo1')), c.AuthEmailTaken);
  // ONG recusada que se recadastra: apaga o usuário antigo e passa pelo cadastro com confirmação.
  const cred = await run([[200, {}], [200, { id: 'auth-3', identities: [{}] }]], () => c.newCredentials('d@teste.local', 'segredo1', { replaceAuthId: 'auth-velho' }));
  assert.deepEqual(calls, ['DELETE /auth/v1/admin/users/auth-velho', 'POST /auth/v1/signup']);
  assert.equal(cred.authUserId, 'auth-3');

  console.log('OK: credenciais (Supabase Auth simulado)');
})().catch((err) => { console.error('FALHOU:', err.message); process.exitCode = 1; });
