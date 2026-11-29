// GET /api/abrigos: itens do catálogo vêm marcados como 'catalogo' e sem campos de doação.
const test = require('node:test');
const assert = require('node:assert/strict');
const { iniciarServidor, pedir } = require('./helpers');

const CAMPOS_DOACAO = /pix|doac|cart[aã]o|boleto|chave|pagamento|donat/i;

test('GET /api/abrigos inclui ONG do catálogo como origem catalogo, sem campos de doação', async () => {
  const servidor = await iniciarServidor();
  try {
    const res = await pedir(servidor, 'GET', '/api/abrigos?lat=-15.7939869&lng=-47.8828&raio=50000');
    assert.equal(res.status, 200, res.texto);
    const doCatalogo = res.json.places.filter((p) => p.origem === 'catalogo');
    assert.ok(doCatalogo.length > 0, 'deveria haver ONG do catálogo perto de Brasília');
    const item = doCatalogo.find((p) => p.id === 'cat/0');
    assert.ok(item, 'cat/0 (ProAnima) deveria estar na resposta');
    assert.equal(item.aproximada, true);
    assert.equal(item.ngoId, null);
    assert.equal(item.phone, '');
    assert.equal(item.email, '');
    for (const p of doCatalogo) {
      for (const chave of Object.keys(p)) {
        assert.doesNotMatch(chave, CAMPOS_DOACAO, `campo de doação em item do catálogo: ${chave}`);
      }
    }
  } finally {
    await servidor.parar();
  }
});

test('GET /api/abrigos devolve redes https no item do catálogo (Quero Adotar, Criciúma)', async () => {
  const servidor = await iniciarServidor();
  try {
    const res = await pedir(servidor, 'GET', '/api/abrigos?lat=-28.6789941&lng=-49.3695627&raio=50000');
    assert.equal(res.status, 200, res.texto);
    const item = res.json.places.find((p) => p.origem === 'catalogo' && p.name === 'Quero Adotar');
    assert.ok(item, 'Quero Adotar deveria estar perto de Criciúma');
    const insta = item.redes.find((r) => r.tipo === 'instagram');
    assert.ok(insta, 'deveria haver rede instagram');
    assert.equal(new URL(insta.url).protocol, 'https:');
  } finally {
    await servidor.parar();
  }
});
