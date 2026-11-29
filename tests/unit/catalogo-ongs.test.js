// Catálogo de referência de ONGs (public/dados/ongs-animais.json). Snapshot verificado de 2026-11-23 (md5 cb566b97…).
// Revalidado manualmente após a inclusão de ONG com redes sociais e sem CNPJ ("Quero Adotar", SC: redes conferidas;
// CNPJ e site não verificados). Se o arquivo mudar de novo, revalide antes de trocar o md5.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ARQUIVO = path.join(__dirname, '..', '..', 'public', 'dados', 'ongs-animais.json');
const MD5_VERIFICADO = 'b85d676d7cf01825c9493ecd8843b8c4';

test('catálogo de ONGs tem o md5 do snapshot verificado', () => {
  const md5 = crypto.createHash('md5').update(fs.readFileSync(ARQUIVO)).digest('hex');
  assert.equal(md5, MD5_VERIFICADO, 'o dataset mudou: revalide antes de trocar o md5');
});

test('catálogo: total declarado bate com a quantidade de registros', () => {
  const d = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
  assert.equal(d.ongs.length, d.total);
  assert.equal(d.total, 89);
});

// Exceções conhecidas: cidade ainda não encontrada em fonte verificada (site oficial sem endereço, busca sem resultado).
// Só cabe registrar aqui depois de confirmar que não há fonte; qualquer outro registro sem cidade deve reprovar.
const SEM_CIDADE_CONHECIDA = ['Instituto Luísa Mell'];

test('catálogo: cada registro tem nome, estado e cidade preenchidos (exceções documentadas)', () => {
  const d = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
  for (const o of d.ongs) {
    assert.ok(typeof o.nome === 'string' && o.nome.trim(), `sem nome: ${JSON.stringify(o).slice(0, 80)}`);
    assert.match(o.estado, /^[A-Z]{2}$/, `UF inválida em ${o.nome}`);
    if (SEM_CIDADE_CONHECIDA.includes(o.nome)) continue;
    assert.ok(typeof o.cidade === 'string' && o.cidade.trim(), `sem cidade em ${o.nome}`);
  }
});

test('catálogo: a lista de exceções sem cidade continua mínima e real', () => {
  const d = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
  for (const nome of SEM_CIDADE_CONHECIDA) {
    const o = d.ongs.find((x) => x.nome === nome);
    assert.ok(o, `exceção "${nome}" não existe mais no catálogo: remova da lista`);
    assert.ok(!String(o.cidade || '').trim(), 'exceção já tem cidade: remova da lista');
  }
});
