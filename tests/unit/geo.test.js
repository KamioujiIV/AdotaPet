// Testes unitários de lib/geo.js. O fetch é substituído por um falso: nenhuma chamada de rede real.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
require('./support');
const geo = require('../../lib/geo');

const TOL = 1e-6;
const resposta = (status, corpo) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => corpo,
});

// Substitui fetch por uma fila de respostas (ou erros, se o item for Error). Registra as URLs chamadas.
function mockFetch(t, fila) {
  const chamadas = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    chamadas.push({ url: String(url), headers: opts?.headers });
    const item = fila.shift();
    if (item === undefined) throw new Error('fetch inesperado');
    if (item instanceof Error) throw item;
    return item;
  });
  return chamadas;
}

// Pausas de retry não devem atrasar os testes.
function semEspera(t) {
  t.mock.method(globalThis, 'setTimeout', (fn) => { setImmediate(fn); return 0; });
  t.mock.method(console, 'warn', () => {});
}

describe('boundingBox', () => {
  test('o retângulo contém o ponto e é simétrico', () => {
    const b = geo.boundingBox(-23.55, -46.63, 10);
    assert.ok(b.minLat < -23.55 && -23.55 < b.maxLat);
    assert.ok(b.minLng < -46.63 && -46.63 < b.maxLng);
    assert.ok(Math.abs((-23.55 - b.minLat) - (b.maxLat + 23.55)) < TOL);
  });

  test('meio grau de latitude vale radius/111.32', () => {
    const b = geo.boundingBox(0, 0, 111.32);
    assert.ok(Math.abs(b.maxLat - 1) < TOL);
  });

  test('raio zero devolve retângulo degenerado no ponto', () => {
    const b = geo.boundingBox(-10, -40, 0);
    assert.equal(b.minLat, -10);
    assert.equal(b.maxLat, -10);
    assert.equal(b.minLng, -40);
    assert.equal(b.maxLng, -40);
  });

  test('longitude ocupa mais graus que latitude em latitudes do Brasil', () => {
    const b = geo.boundingBox(-23, -46, 20);
    assert.ok((b.maxLng - b.minLng) > (b.maxLat - b.minLat));
  });
});

describe('distanceKm', () => {
  test('mesmo ponto dá zero', () => {
    assert.equal(geo.distanceKm({ lat: -23.5, lng: -46.6 }, { lat: -23.5, lng: -46.6 }), 0);
  });

  test('um grau de latitude vale cerca de 111,19 km', () => {
    const d = geo.distanceKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    assert.ok(Math.abs(d - 111.195) < 0.01, `obtido ${d}`);
  });

  test('São Paulo a Rio de Janeiro fica entre 350 e 365 km', () => {
    const d = geo.distanceKm({ lat: -23.5505, lng: -46.6333 }, { lat: -22.9068, lng: -43.1729 });
    assert.ok(d > 350 && d < 365, `obtido ${d}`);
  });

  test('é simétrica', () => {
    const a = { lat: -3.1, lng: -60.0 }, b = { lat: -30.0, lng: -51.2 };
    assert.ok(Math.abs(geo.distanceKm(a, b) - geo.distanceKm(b, a)) < TOL);
  });

  test('pontos antípodas dão meia circunferência (sem NaN)', () => {
    const d = geo.distanceKm({ lat: 0, lng: 0 }, { lat: 0, lng: 180 });
    assert.ok(Math.abs(d - Math.PI * 6371) < 0.01, `obtido ${d}`);
    assert.ok(!Number.isNaN(geo.distanceKm({ lat: 90, lng: 0 }, { lat: -90, lng: 0 })));
  });

  test('varredura de pares antípodas não produz NaN', () => {
    for (let lat = -90; lat <= 90; lat += 5) {
      for (let lng = -180; lng <= 180; lng += 5) {
        const d = geo.distanceKm({ lat, lng }, { lat: -lat, lng: lng > 0 ? lng - 180 : lng + 180 });
        if (Number.isNaN(d)) assert.fail(`NaN em lat=${lat} lng=${lng}`);
      }
    }
  });
});

describe('geocode', () => {
  test('devolve coordenadas numéricas e envia país, idioma e User-Agent', async (t) => {
    const chamadas = mockFetch(t, [resposta(200, [{ lat: '-23.5505', lon: '-46.6333' }])]);
    const r = await geo.geocode('Av. Paulista, 1000', 'São Paulo');
    assert.deepEqual(r, { latitude: -23.5505, longitude: -46.6333 });
    assert.equal(chamadas.length, 1);
    assert.match(chamadas[0].url, /countrycodes=br/);
    assert.match(chamadas[0].url, /q=Av\.\+Paulista%2C\+1000%2C\+S%C3%A3o\+Paulo/);
    assert.match(chamadas[0].headers['Accept-Language'], /pt-BR/);
    assert.ok(chamadas[0].headers['User-Agent']);
  });

  test('sem resultado para o endereço completo, tenta só a cidade', async (t) => {
    semEspera(t);
    const chamadas = mockFetch(t, [resposta(200, []), resposta(200, [{ lat: '-22.9', lon: '-47.0' }])]);
    const r = await geo.geocode('Rua Inexistente, 9', 'Campinas');
    assert.deepEqual(r, { latitude: -22.9, longitude: -47.0 });
    assert.equal(chamadas.length, 2);
    assert.match(chamadas[1].url, /q=Campinas(&|$)/);
  });

  test('sem endereço, a cidade é consultada uma única vez', async (t) => {
    semEspera(t);
    const chamadas = mockFetch(t, [resposta(200, [])]);
    assert.equal(await geo.geocode('', 'Campinas'), null);
    assert.equal(chamadas.length, 1);
    assert.match(chamadas[0].url, /q=Campinas(&|$)/);
  });

  test('sem endereço e sem cidade não consulta nada', async (t) => {
    semEspera(t);
    const chamadas = mockFetch(t, []);
    assert.equal(await geo.geocode('', ''), null);
    assert.equal(await geo.geocode(undefined, undefined), null);
    assert.equal(chamadas.length, 0);
  });

  test('429 e 5xx são repetidos até três vezes e depois cai para a cidade', async (t) => {
    semEspera(t);
    const chamadas = mockFetch(t, [
      resposta(429, {}), resposta(503, {}), resposta(500, {}),
      resposta(200, [{ lat: '-22.9', lon: '-47.0' }]),
    ]);
    const r = await geo.geocode('Rua X', 'Campinas');
    assert.deepEqual(r, { latitude: -22.9, longitude: -47.0 });
    assert.equal(chamadas.length, 4);
  });

  test('429 seguido de sucesso devolve o resultado do retry', async (t) => {
    semEspera(t);
    const chamadas = mockFetch(t, [resposta(429, {}), resposta(200, [{ lat: '1', lon: '2' }])]);
    assert.deepEqual(await geo.geocode('Rua X', 'Campinas'), { latitude: 1, longitude: 2 });
    assert.equal(chamadas.length, 2);
  });

  test('erro de rede em todas as tentativas devolve null', async (t) => {
    semEspera(t);
    const chamadas = mockFetch(t, [
      new Error('ECONNRESET'), new Error('ECONNRESET'), new Error('ECONNRESET'),
      new Error('ECONNRESET'), new Error('ECONNRESET'), new Error('ECONNRESET'),
    ]);
    assert.equal(await geo.geocode('Rua X', 'Campinas'), null);
    assert.equal(chamadas.length, 6);
  });

  test('erro 4xx (ex.: 404) não é repetido e segue para a cidade', async (t) => {
    semEspera(t);
    const chamadas = mockFetch(t, [resposta(404, {}), resposta(200, [])]);
    assert.equal(await geo.geocode('Rua X', 'Campinas'), null);
    assert.equal(chamadas.length, 2);
  });

  test('resposta que não é JSON conta como erro e é repetida', async (t) => {
    semEspera(t);
    const ruim = { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } };
    const chamadas = mockFetch(t, [ruim, ruim, resposta(200, [{ lat: '3', lon: '4' }])]);
    assert.deepEqual(await geo.geocode('Rua X', null), { latitude: 3, longitude: 4 });
    assert.equal(chamadas.length, 3);
  });

  test('rede lenta: o prazo total encerra a geocodificação antes do prazo, sem coordenadas', async (t) => {
    // Fetch que só termina quando o sinal é abortado, como uma rede parada.
    const chamadas = [];
    t.mock.method(globalThis, 'fetch', (url, opts) => {
      chamadas.push(String(url));
      return new Promise((_, rejeita) => opts.signal.addEventListener('abort', () => rejeita(opts.signal.reason), { once: true }));
    });
    t.mock.method(console, 'warn', () => {});
    const orcamento = 300;
    const inicio = Date.now();
    assert.equal(await geo.geocode('Rua X', 'Campinas', orcamento), null);
    const gasto = Date.now() - inicio;
    assert.ok(gasto < orcamento + 200, `levou ${gasto} ms com prazo de ${orcamento} ms`);
    assert.ok(chamadas.length >= 1);
  });

  test('o prazo padrão da geocodificação é de 10 s', () => {
    assert.equal(geo.GEO_ORCAMENTO_MS, 10000);
  });
});
