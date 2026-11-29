// Testes unitários de lib/credentials.js em modo arquivo (sem Supabase, portanto sem rede e sem e-mail).
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
require('./support');
const store = require('../../lib/store');
const cred = require('../../lib/credentials');

const email = () => `c-${crypto.randomUUID()}@teste.local`;

describe('modo arquivo', () => {
  test('remote é false quando não há Supabase configurado', () => {
    assert.equal(cred.remote, false);
  });

  test('AuthEmailTaken monta mensagem com o e-mail', () => {
    const e = new cred.AuthEmailTaken('a@b.com');
    assert.ok(e instanceof Error);
    assert.match(e.message, /a@b\.com/);
  });
});

describe('newCredentials', () => {
  test('gera hash local e não cria identidade remota', async () => {
    const r = await cred.newCredentials(email(), 'senha-123');
    assert.match(r.passwordHash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
    assert.equal(r.authUserId, undefined);
  });

  test('o hash gerado confere a senha original', async () => {
    const r = await cred.newCredentials(email(), 'senha-123');
    assert.equal(store.checkPassword('senha-123', r.passwordHash), true);
    assert.equal(store.checkPassword('senha-124', r.passwordHash), false);
  });
});

describe('checkLogin', () => {
  test('sem conta (row nulo) devolve "bad"', async () => {
    assert.equal(await cred.checkLogin('users', null, 'x'), 'bad');
  });

  test('senha certa devolve "ok", errada devolve "bad"', async () => {
    const u = await store.table('users').insert({ email: email(), passwordHash: store.hashPassword('certa-1') });
    assert.equal(await cred.checkLogin('users', u, 'certa-1'), 'ok');
    assert.equal(await cred.checkLogin('users', u, 'errada-1'), 'bad');
  });

  test('conta sem hash de senha nenhum devolve "bad"', async () => {
    const u = await store.table('users').insert({ email: email(), passwordHash: null });
    assert.equal(await cred.checkLogin('users', u, 'qualquer'), 'bad');
  });
});

describe('setPassword', () => {
  test('grava o novo hash e a senha antiga deixa de valer', async () => {
    const u = await store.table('users').insert({ email: email(), passwordHash: store.hashPassword('antiga-1') });
    await cred.setPassword('users', u, 'nova-123');
    const [atual] = await store.table('users').select({ id: u.id });
    assert.equal(await cred.checkLogin('users', atual, 'nova-123'), 'ok');
    assert.equal(await cred.checkLogin('users', atual, 'antiga-1'), 'bad');
  });
});

describe('setEmail e sendReset (modo arquivo)', () => {
  test('setEmail não faz nada sem Auth remoto', async () => {
    assert.equal(await cred.setEmail({ email: 'a@a.com' }, 'b@b.com'), undefined);
  });
});
