// Seção 3: entrada. Upload de fotos (tipo, tamanho, nome e traversal), limite de JSON (3mb),
// valores fora das listas (espécie, porte, sexo, tipo de denúncia) e exposição de arquivos estáticos.
// Uso: node --test tests/security/entrada.test.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const f = h.criarFixture();
const dataUrl = (tipo, bytes) => `data:${tipo};base64,${Buffer.from(bytes).toString('base64')}`;
const MB = 1024 * 1024;
const fotoPequena = dataUrl('image/png', Buffer.from('89504e470d0a1a0a0000000d494844520000000049454e44ae426082', 'hex'));
const petValido = (extra = {}) => ({ name: 'Mimi', species: 'Gato', sex: 'Fêmea', size: 'Pequeno', ageMonths: 6, description: 'Teste', photo: fotoPequena, ...extra });
const ONG = () => h.cookieDe('ong', f.tokens.ongA);

describe('3a. upload de fotos', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  it('[média] foto JPEG de tamanho dentro do limite é aceita e gravada com nome gerado pelo servidor', async () => {
    const foto = dataUrl('image/jpeg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(1.9 * MB - 5, 0x61), Buffer.from([0xff, 0xd9])]));
    const r = await h.pedir(s, 'POST', '/api/ongs/painel/pets', { corpo: petValido({ photo: foto }), cookie: ONG() });
    assert.equal(r.status, 201, r.texto.slice(0, 200));
    const url = r.json.pet.photoUrl;
    assert.match(url, /^\/uploads\/[0-9a-f-]{36}\.jpg$/, 'nome do arquivo precisa ser UUID gerado pelo servidor');
    assert.ok(fs.existsSync(path.join(s.dataDir, 'uploads', path.basename(url))), 'arquivo não foi gravado em data/uploads');
  });

  it('[média] foto acima de 2 MB é recusada com mensagem clara (400)', async () => {
    const r = await h.pedir(s, 'POST', '/api/ongs/painel/pets', { corpo: petValido({ photo: dataUrl('image/jpeg', Buffer.alloc(2.1 * MB, 0x61)) }), cookie: ONG() });
    assert.equal(r.status, 400);
    assert.match(r.json.error, /2 MB/);
  });

  it('[média] tipos fora de JPG, PNG e WEBP são recusados (GIF, SVG, HTML, PDF, tipo inventado)', async () => {
    const tipos = ['image/gif', 'image/svg+xml', 'text/html', 'application/pdf', 'image/jpg', 'image/x-icon'];
    const falhas = [];
    for (const tipo of tipos) {
      const r = await h.pedir(s, 'POST', '/api/ongs/painel/pets', { corpo: petValido({ photo: dataUrl(tipo, 'conteudo') }), cookie: ONG() });
      if (r.status !== 400) falhas.push(`${tipo} -> ${r.status}`);
    }
    assert.deepEqual(falhas, []);
  });

  it('[média] data URL malformada (caracteres fora de base64) é recusada', async () => {
    const r = await h.pedir(s, 'POST', '/api/ongs/painel/pets', { corpo: petValido({ photo: 'data:image/png;base64,@@@<script>' }), cookie: ONG() });
    assert.equal(r.status, 400);
  });

  it('[baixa] o conteúdo do arquivo precisa ser imagem real (assinatura do formato), não só o tipo declarado', async () => {
    const html = dataUrl('image/png', '<html><script>alert(document.cookie)</script></html>');
    const r = await h.pedir(s, 'POST', '/api/ongs/painel/pets', { corpo: petValido({ photo: html }), cookie: ONG() });
    assert.equal(r.status, 400, `arquivo que não é PNG foi aceito como foto (${r.status})`);
  });

  it('[média] corpo JSON acima de 3 MB responde 413 com mensagem genérica, sem stack', async () => {
    const r = await h.pedir(s, 'POST', '/api/conta/login', { corpo: { email: 'a@b.c', password: 'x'.repeat(3.2 * MB) } });
    assert.equal(r.status, 413);
    assert.equal(r.json.error, 'Arquivo grande demais. Envie uma foto de até 2 MB.');
    assert.ok(!/at \w|\.js:\d+/.test(r.texto));
  });

  it('[alta] arquivo gravado é servido com nosniff, e nomes com ../ não saem da pasta de uploads', async () => {
    const r = await h.pedir(s, 'POST', '/api/ongs/painel/pets', { corpo: petValido(), cookie: ONG() });
    const get = await h.pedirCru(s, r.json.pet.photoUrl);
    assert.equal(get.status, 200);
    assert.equal(get.headers['x-content-type-options'], 'nosniff');
    for (const alvo of ['/uploads/..%2fdb.json', '/uploads/%2e%2e%2fdb.json', '/uploads/..%5cdb.json', '/uploads/%2e%2e%2f%2e%2e%2fserver.js', '/uploads/..%252fdb.json']) {
      const t = await h.pedirCru(s, alvo);
      assert.notEqual(t.status, 200, `${alvo} respondeu 200`);
      assert.ok(!t.texto.includes('passwordHash') && !t.texto.includes('require('), `${alvo} vazou conteúdo`);
    }
  });

  it('[alta] pet com photoUrl que aponta para fora de uploads não apaga arquivo arbitrário ao ser excluído', async () => {
    const r = await h.pedir(s, 'DELETE', `/api/ongs/painel/pets/${f.ids.petLivreA}`, { cookie: ONG() });
    assert.equal(r.status, 200, r.texto);
    assert.ok(fs.existsSync(path.join(s.dataDir, 'db.json')), 'db.json foi apagado pela remoção da foto');
  });
});

describe('3b. valores fora das listas e tipos inesperados', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  const invalidos = [
    ['espécie fora da lista', { species: 'Dragão' }, 'a espécie'],
    ['sexo fora da lista', { sex: 'Indefinido' }, 'o sexo'],
    ['porte fora da lista', { size: 'Gigante' }, 'o porte'],
    ['idade acima de 360 meses', { ageMonths: 361 }, 'a idade'],
    ['idade negativa', { ageMonths: -1 }, 'a idade'],
  ];
  for (const [nome, extra, trecho] of invalidos) {
    it(`[média] pet com ${nome} é recusado (400)`, async () => {
      const r = await h.pedir(s, 'POST', '/api/ongs/painel/pets', { corpo: petValido(extra), cookie: ONG() });
      assert.equal(r.status, 400, r.texto.slice(0, 200));
      assert.ok(r.json.error.includes(trecho), r.json.error);
    });
  }

  it('[média] status de pet fora de available/adopted/hidden é recusado na edição', async () => {
    const r = await h.pedir(s, 'PUT', `/api/ongs/painel/pets/${f.ids.petA}`, { corpo: petValido({ status: 'deletado' }), cookie: ONG() });
    assert.equal(r.status, 400);
  });

  const tiposDenuncia = [
    ['tipo inventado', { type: ['maus', 'inventado'] }],
    ['lista vazia', { type: [] }],
    ['objeto no lugar do tipo', { type: { $ne: '' } }],
    ['"outro" sem o motivo', { type: ['outro'] }],
  ];
  for (const [nome, extra] of tiposDenuncia) {
    it(`[média] denúncia com ${nome} é recusada (400)`, async () => {
      const r = await h.pedir(s, 'POST', '/api/denuncias', {
        corpo: { place: 'Rua Teste, 1', description: 'Descrição de teste com mais de vinte caracteres.', ngoId: f.ids.ongA, ...extra },
      });
      assert.equal(r.status, 400, r.texto.slice(0, 200));
    });
  }

  it('[média] pedido de adoção com petId que não é UUID é recusado (400)', async () => {
    const r = await h.pedir(s, 'POST', '/api/adocoes', { corpo: { petId: "' OR 1=1 --" }, cookie: h.cookieDe('user', f.tokens.bruno) });
    assert.equal(r.status, 400);
  });

  it('[média] login com objeto no lugar de e-mail/senha não gera erro 500 nem entra', async () => {
    const r = await h.pedir(s, 'POST', '/api/conta/login', { corpo: { email: { $ne: '' }, password: { $ne: '' } } });
    assert.equal(r.status, 401);
  });

  it('[baixa] cadastro com corpo JSON de array é recusado com 400 (sem 500)', async () => {
    const r = await h.pedir(s, 'POST', '/api/conta/cadastro', { corpo: [1, 2, 3] });
    assert.equal(r.status, 400);
  });

  it('[baixa] JSON malformado responde 400 com mensagem genérica', async () => {
    const r = await h.pedir(s, 'POST', '/api/conta/login', { corpo: '{"email": ' });
    assert.equal(r.status, 400);
    assert.equal(r.json.error, 'Dados inválidos.');
  });

  it('[baixa] kind de conta vindo como nome de propriedade do Object (constructor) é recusado com 400', async () => {
    const r = await h.pedir(s, 'POST', '/api/admin/contas/senha', {
      corpo: { kind: 'constructor', id: f.ids.ana, password: 'NovaSenha#1' },
      cookie: h.cookieDe('admin', f.tokens.admin),
    });
    assert.equal(r.status, 400, `esperado 400, veio ${r.status}`);
  });
});

describe('3c. arquivos que não podem ser servidos', () => {
  let s;
  before(async () => { s = await h.iniciarServidor({ db: f.db }); });
  after(async () => s.parar());

  const sensiveis = [
    '/db.json', '/data/db.json', '/data/uploads/x.jpg', '/server.js', '/lib/store.js', '/lib/credentials.js',
    '/package.json', '/.mcp.json', '/CLAUDE.md', '/docs/README-AGENTES.md', '/AdotaPet.html',
    '/scripts/testar-rotas.js', '/.env', '/.env.example', '/.git/config', '/node_modules/express/package.json',
    '/%2e%2e/server.js', '/..%2fserver.js',
  ];
  for (const caminho of sensiveis) {
    it(`[alta] ${caminho} não é servido (404 ou erro, nunca 200)`, async () => {
      const r = await h.pedirCru(s, caminho);
      assert.notEqual(r.status, 200, `${caminho} foi servido`);
      assert.ok(!r.texto.includes('passwordHash') && !r.texto.includes('require('), 'conteúdo sensível vazou');
    });
  }
});
