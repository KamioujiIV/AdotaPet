// Catálogo de referência de ONGs (public/dados/ongs-animais.json). Copiado do snapshot verificado
// de 2026-11-23 (md5 cb566b97…). Se o arquivo mudar, o dataset precisa ser revalidado antes.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ARQUIVO = path.join(__dirname, '..', '..', 'public', 'dados', 'ongs-animais.json');
const MD5_VERIFICADO = 'cb566b970dee890bbc26a4e7230f7d73';

test('catálogo de ONGs tem o md5 do snapshot verificado', () => {
  const md5 = crypto.createHash('md5').update(fs.readFileSync(ARQUIVO)).digest('hex');
  assert.equal(md5, MD5_VERIFICADO, 'o dataset mudou: revalide antes de trocar o md5');
});

test('catálogo: total declarado bate com a quantidade de registros', () => {
  const d = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
  assert.equal(d.ongs.length, d.total);
  assert.equal(d.total, 88);
});

test('catálogo: cada registro tem nome, estado e cidade preenchidos', () => {
  const d = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
  for (const o of d.ongs) {
    assert.ok(typeof o.nome === 'string' && o.nome.trim(), `sem nome: ${JSON.stringify(o).slice(0, 80)}`);
    assert.match(o.estado, /^[A-Z]{2}$/, `UF inválida em ${o.nome}`);
    assert.ok(typeof o.cidade === 'string' && o.cidade.trim(), `sem cidade em ${o.nome}`);
  }
});
