// Seção 4: cabeçalhos HTTP de segurança, CORS e ausência de stack trace nas respostas de erro.
// Uso: node --test tests/security/cabecalhos.test.js
'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const f = h.criarFixture();
// Qualquer trecho típico de stack trace ou caminho interno do servidor.
const PARECE_STACK = /\n\s+at\s|\bat \S+ \(|\.js:\d+|node_modules|Error: |Users[\\/]|Documents[\\/]|adotapet-seguranca-/;

describe('4a. cabeçalhos de segurança', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  for (const caminho of ['/', '/api/saude', '/api/conta/me']) {
    it(`[média] ${caminho}: X-Content-Type-Options, X-Frame-Options, Referrer-Policy e Permissions-Policy presentes`, async () => {
      const r = await h.pedir(s, 'GET', caminho);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(r.headers.get('x-frame-options'), 'DENY');
      assert.ok(r.headers.get('referrer-policy'), 'falta Referrer-Policy');
      assert.ok(r.headers.get('permissions-policy'), 'falta Permissions-Policy');
    });
  }

  it('[média] CSP: default-src self, object-src none, frame-ancestors none, base-uri self, form-action self', async () => {
    const csp = (await h.pedir(s, 'GET', '/')).headers.get('content-security-policy');
    assert.ok(csp, 'falta Content-Security-Policy');
    for (const diretiva of ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'"]) {
      assert.ok(csp.includes(diretiva), `CSP sem ${diretiva}`);
    }
  });

  it("[média] CSP: script-src sem 'unsafe-inline' e 'unsafe-eval' (hoje liberados para o dc-runtime; anula a proteção contra XSS)", async () => {
    const csp = (await h.pedir(s, 'GET', '/')).headers.get('content-security-policy');
    const scriptSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src')) || '';
    assert.ok(!scriptSrc.includes("'unsafe-inline'"), "script-src liberou 'unsafe-inline'");
    assert.ok(!scriptSrc.includes("'unsafe-eval'"), "script-src liberou 'unsafe-eval'");
  });

  it('[baixa] HSTS presente quando a requisição chega por HTTPS', async () => {
    const r = await h.pedir(s, 'GET', '/', { cabecalhos: { 'X-Forwarded-Proto': 'https' } });
    assert.ok(r.headers.get('strict-transport-security'), 'falta Strict-Transport-Security em HTTPS');
  });

  it('[baixa] X-Powered-By ausente (não revela Express)', async () => {
    const r = await h.pedir(s, 'GET', '/api/saude');
    assert.equal(r.headers.get('x-powered-by'), null);
  });

  it('[média] respostas de /api têm Cache-Control: no-store (dados de conta não ficam em cache)', async () => {
    const r = await h.pedir(s, 'GET', '/api/conta/me');
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });

  it('[alta] CORS: origem estranha não recebe Access-Control-Allow-Origin, nem em preflight', async () => {
    const get = await h.pedir(s, 'GET', '/api/conta/me', { cabecalhos: { Origin: 'https://evil.example' } });
    const pre = await h.pedir(s, 'OPTIONS', '/api/conta/login', {
      cabecalhos: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
    });
    assert.notEqual(get.headers.get('access-control-allow-origin'), 'https://evil.example');
    assert.notEqual(get.headers.get('access-control-allow-origin'), '*');
    assert.notEqual(pre.headers.get('access-control-allow-origin'), 'https://evil.example');
    assert.notEqual(pre.headers.get('access-control-allow-origin'), '*');
  });
});

describe('4b. erros sem stack trace', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  it('[média] rota de API inexistente responde JSON genérico', async () => {
    const r = await h.pedir(s, 'GET', '/api/nao-existe');
    assert.equal(r.status, 404);
    assert.equal(r.json.error, 'Rota não encontrada.');
  });

  it('[média] JSON malformado responde 400 sem stack', async () => {
    const r = await h.pedir(s, 'POST', '/api/conta/login', { corpo: '{ quebrado' });
    assert.equal(r.status, 400);
    assert.ok(!PARECE_STACK.test(r.texto), r.texto);
  });

  it('[média] caminho malformado (percent-encoding inválido) não gera 500', async () => {
    const r = await h.pedirCru(s, '/%E0%A4%A');
    assert.ok(r.status < 500, `veio ${r.status}`);
    assert.ok(!PARECE_STACK.test(r.texto));
  });

  it('[média] 404 de arquivo em /uploads não mostra caminho interno', async () => {
    const r = await h.pedirCru(s, '/uploads/nao-existe.jpg');
    assert.equal(r.status, 404);
    assert.ok(!PARECE_STACK.test(r.texto), r.texto);
  });
});

describe('4c. erro 500 não vaza stack nem caminho', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ bancoCorrompido: true }); });
  after(async () => s.parar());

  it('[alta] banco ilegível: rota de conta responde 500 genérico, sem stack nem caminho do arquivo', async () => {
    const r = await h.pedir(s, 'GET', '/api/conta/me', { cookie: h.cookieDe('user', 'qualquer') });
    assert.equal(r.status, 500, `veio ${r.status}`);
    assert.deepEqual(r.json, { error: 'Erro interno do servidor.' });
    assert.ok(!PARECE_STACK.test(r.texto), 'resposta 500 vazou detalhes internos');
  });

  it('[alta] banco ilegível: rota de admin também responde 500 genérico', async () => {
    const r = await h.pedir(s, 'GET', '/api/admin/solicitacoes', { cookie: h.cookieDe('admin', 'qualquer') });
    assert.equal(r.status, 500);
    assert.ok(!PARECE_STACK.test(r.texto), 'resposta 500 vazou detalhes internos');
  });

  it('[média] /api/saude com banco ilegível responde 503 sem detalhe', async () => {
    const r = await h.pedir(s, 'GET', '/api/saude');
    assert.equal(r.status, 503);
    assert.deepEqual(r.json, { ok: false, banco: 'file' });
  });
});
