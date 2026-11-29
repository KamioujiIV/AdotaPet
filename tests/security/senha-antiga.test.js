// Conta criada antes da regra de 8 caracteres: a senha curta continua valendo no login (modo arquivo).
// Uso: node --test tests/security/senha-antiga.test.js
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const h = require('./helpers');

const SENHA_CURTA = 'abc1234';
const f = h.criarFixture();
const sal = crypto.randomBytes(16).toString('hex');
f.db.users.push({
  id: crypto.randomUUID(), name: 'Conta Antiga', email: 'antiga@seguranca.local', phone: '(48)99999-0003',
  city: 'Criciúma', passwordHash: `${sal}:${crypto.scryptSync(SENHA_CURTA, sal, 64).toString('hex')}`,
  createdAt: new Date().toISOString(),
});

describe('conta antiga com senha de 7 caracteres', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  it('entra com a senha curta gravada antes da regra de 8 caracteres', async () => {
    const r = await h.pedir(s, 'POST', '/api/conta/login', { corpo: { email: 'antiga@seguranca.local', password: SENHA_CURTA } });
    assert.equal(r.status, 200, r.texto);
    assert.equal(r.json.user.email, 'antiga@seguranca.local');
    assert.ok(r.cookies.some((c) => c.startsWith('adotapet_user=')), 'sessão não foi aberta');
  });
});
