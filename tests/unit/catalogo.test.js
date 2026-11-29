// Catálogo de ONGs como lugares próximos (lib/catalogo.js) e cobertura de lib/dados/cidades-coords.json.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { nearbyCatalog, sanitizaRedes } = require('../../lib/catalogo');
const { distanceKm } = require('../../lib/geo');

const RAIZ = path.join(__dirname, '..', '..');
const ongs = JSON.parse(fs.readFileSync(path.join(RAIZ, 'public', 'dados', 'ongs-animais.json'), 'utf8')).ongs;
const coords = JSON.parse(fs.readFileSync(path.join(RAIZ, 'lib', 'dados', 'cidades-coords.json'), 'utf8'));
const BRASILIA = { lat: -15.7939869, lng: -47.8828 };

test('(a) nearbyCatalog devolve só lugares dentro do raio', () => {
  const lugares = nearbyCatalog(BRASILIA.lat, BRASILIA.lng, 50);
  assert.ok(lugares.length > 0, 'deveria haver ONG do catálogo em Brasília');
  for (const p of lugares) {
    assert.ok(distanceKm(BRASILIA, p) <= 50, `${p.id} fora do raio: ${distanceKm(BRASILIA, p).toFixed(1)} km`);
  }
  const ids = lugares.map((p) => p.id);
  assert.ok(!ids.includes('cat/' + ongs.findIndex((o) => o.cidade === 'Manaus')), 'Manaus não cabe em 50 km');
  assert.ok(nearbyCatalog(BRASILIA.lat, BRASILIA.lng, 5000).length > lugares.length, 'raio maior deve trazer mais lugares');
});

test('(b) registro sem coordenada é ignorado sem erro', () => {
  const semCidade = ongs.findIndex((o) => !(o.cidade || '').trim());
  assert.notEqual(semCidade, -1, 'o catálogo atual tem um registro sem cidade');
  const todos = nearbyCatalog(0, -40, 20000);
  assert.ok(!todos.some((p) => p.id === 'cat/' + semCidade), 'registro sem cidade não pode aparecer');
  const comCoords = ongs.filter((o) => coords.cidades[`${(o.cidade || '').trim()}|${(o.estado || '').trim()}`]).length;
  assert.equal(todos.length, comCoords, 'só entram os registros com coordenada');
});

test('(c) contrato do lugar do catálogo é exato', () => {
  const [p] = nearbyCatalog(BRASILIA.lat, BRASILIA.lng, 50).filter((x) => x.id === 'cat/0');
  assert.ok(p, 'cat/0 (ProAnima, Brasília) deve estar no raio');
  assert.deepEqual(Object.keys(p).sort(), ['address', 'aproximada', 'email', 'id', 'lat', 'lng', 'name', 'ngoId', 'origem', 'phone', 'redes', 'site']);
  assert.equal(p.id, 'cat/0');
  assert.equal(p.ngoId, null);
  assert.equal(p.name, ongs[0].nome);
  assert.equal(p.address, 'Brasília — DF (localização aproximada, centro da cidade)');
  assert.equal(p.origem, 'catalogo');
  assert.equal(p.aproximada, true);
  assert.equal(p.phone, '');
  assert.equal(p.email, '');
  assert.equal(p.site, ongs[0].site);
  assert.equal(typeof p.lat, 'number');
  assert.equal(typeof p.lng, 'number');
});

test('(d) cidades-coords.json cobre todas as cidades do catálogo', () => {
  assert.equal(typeof coords.gerado_em, 'string');
  assert.equal(coords.fonte, 'Nominatim/OpenStreetMap');
  const pares = new Set(ongs.map((o) => `${(o.cidade || '').trim()}|${(o.estado || '').trim()}`).filter((c) => !c.startsWith('|')));
  for (const par of pares) {
    const c = coords.cidades[par];
    assert.ok(c, `sem coordenadas para ${par}`);
    assert.ok(Number.isFinite(c.lat) && Number.isFinite(c.lng), `coordenadas inválidas para ${par}`);
  }
});

test('(e) redes com tipo inválido ou url não https são removidas', () => {
  const entrada = [
    { tipo: 'instagram', url: 'https://www.instagram.com/ong/' },
    { tipo: 'twitter', url: 'https://twitter.com/ong' },
    { tipo: 'facebook', url: 'http://www.facebook.com/ong' },
    { tipo: 'youtube', url: 'javascript:alert(1)' },
    { tipo: 'tiktok', url: 'não é url' },
    { tipo: 'whatsapp', url: 42 },
    { tipo: 'whatsapp' },
    null,
    'texto',
  ];
  assert.deepEqual(sanitizaRedes(entrada), [{ tipo: 'instagram', url: 'https://www.instagram.com/ong/' }]);
  assert.deepEqual(sanitizaRedes(undefined), []);
  assert.deepEqual(sanitizaRedes('instagram'), []);
});

test('(f) lugar sem redes devolve redes vazia', () => {
  const [p] = nearbyCatalog(BRASILIA.lat, BRASILIA.lng, 50).filter((x) => x.id === 'cat/0');
  assert.ok(p, 'cat/0 deve estar no raio');
  assert.ok(!ongs[0].redes, 'ProAnima não tem redes no catálogo');
  assert.deepEqual(p.redes, []);
});
