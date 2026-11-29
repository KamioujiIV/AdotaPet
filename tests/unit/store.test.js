// Testes unitários de lib/store.js em modo arquivo (DATA_DIR temporário): senhas, hash e operações da tabela.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { tmp } = require('./support');
const store = require('../../lib/store');

describe('hashPassword e checkPassword', () => {
  test('hashPassword gera "salt:hash" com 32 e 128 caracteres hexadecimais', () => {
    const [salt, hash] = store.hashPassword('senha-boa').split(':');
    assert.match(salt, /^[0-9a-f]{32}$/);
    assert.match(hash, /^[0-9a-f]{128}$/);
  });

  test('o mesmo texto gera hashes diferentes (salt aleatório)', () => {
    assert.notEqual(store.hashPassword('abc'), store.hashPassword('abc'));
  });

  test('confere a senha certa e recusa a errada', () => {
    const h = store.hashPassword('senha-boa');
    assert.equal(store.checkPassword('senha-boa', h), true);
    assert.equal(store.checkPassword('senha-ruim', h), false);
    assert.equal(store.checkPassword('Senha-boa', h), false);
  });

  test('armazenado vazio, nulo ou mal formado devolve false', () => {
    for (const armazenado of [null, undefined, '', 'semdoispontos', 'salt:', ':hash', 'aa:bb', 'zz:zz']) {
      assert.equal(store.checkPassword('qualquer', armazenado), false, `armazenado ${JSON.stringify(armazenado)}`);
    }
  });

  test('senha vazia é tratada como qualquer outra', () => {
    const h = store.hashPassword('');
    assert.equal(store.checkPassword('', h), true);
    assert.equal(store.checkPassword('x', h), false);
  });

  test('senha ausente com hash válido devolve false', () => {
    assert.equal(store.checkPassword(undefined, store.hashPassword('x')), false);
  });
});

describe('sha256', () => {
  test('vetor conhecido: "abc"', () => {
    assert.equal(store.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  test('texto vazio tem o hash do vazio', () => {
    assert.equal(store.sha256(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });
});

describe('DuplicateError', () => {
  test('é um Error e pode ser identificado com instanceof', () => {
    const e = new store.DuplicateError('dup');
    assert.ok(e instanceof Error);
    assert.ok(e instanceof store.DuplicateError);
    assert.equal(e.message, 'dup');
  });
});

describe('tabela em arquivo', () => {
  test('insert cria id UUID e createdAt, e grava em DATA_DIR/db.json', async () => {
    const linha = await store.table('t_insert').insert({ nomeCompleto: 'Ana' });
    assert.match(linha.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    assert.ok(!Number.isNaN(Date.parse(linha.createdAt)));
    const disco = JSON.parse(fs.readFileSync(path.join(tmp, 'db.json'), 'utf8'));
    assert.equal(disco.t_insert[0].nomeCompleto, 'Ana');
  });

  test('insert não gera id para tabelas sem chave (sessões)', async () => {
    const linha = await store.table('user_sessions').insert({ tokenHash: 'h' });
    assert.equal(linha.id, undefined);
  });

  test('select devolve cópias: alterar o resultado não muda o banco', async () => {
    const t = store.table('t_copia');
    await t.insert({ valor: 1 });
    const [primeira] = await t.select({});
    primeira.valor = 999;
    const [depois] = await t.select({});
    assert.equal(depois.valor, 1);
  });

  test('filtro simples, null e operadores gt/gte/lt/lte/in/neq', async () => {
    const t = store.table('t_filtros');
    await t.insert({ nome: 'a', idade: 1, cidade: null });
    await t.insert({ nome: 'b', idade: 5, cidade: 'Campinas' });
    await t.insert({ nome: 'c', idade: 10, cidade: 'Santos' });
    const nomes = async (f) => (await t.select(f)).map((r) => r.nome).sort().join('');
    assert.equal(await nomes({ nome: 'b' }), 'b');
    assert.equal(await nomes({ cidade: null }), 'a');
    assert.equal(await nomes({ idade: { gt: 1 } }), 'bc');
    assert.equal(await nomes({ idade: { gte: 5 } }), 'bc');
    assert.equal(await nomes({ idade: { lt: 10 } }), 'ab');
    assert.equal(await nomes({ idade: { lte: 5 } }), 'ab');
    assert.equal(await nomes({ nome: { in: ['a', 'c'] } }), 'ac');
    assert.equal(await nomes({ cidade: { neq: null } }), 'bc');
  });

  test('comparação de gt/lt ignora valores nulos (não conta como zero)', async () => {
    const t = store.table('t_nulos');
    await t.insert({ nota: null });
    await t.insert({ nota: 3 });
    assert.equal((await t.select({ nota: { lt: 10 } })).length, 1);
  });

  test('order com desc e limit', async () => {
    const t = store.table('t_ordem');
    for (const n of [2, 3, 1]) await t.insert({ n });
    const r = await t.select({}, { order: 'n.desc', limit: 2 });
    assert.deepEqual(r.map((x) => x.n), [3, 2]);
  });

  test('columns devolve só as colunas pedidas (ausentes viram null)', async () => {
    const t = store.table('t_colunas');
    await t.insert({ nome: 'x', extra: 'y' });
    const [r] = await t.select({}, { columns: ['nome', 'naoExiste'] });
    assert.deepEqual(r, { nome: 'x', naoExiste: null });
  });

  test('update altera só as linhas que casam e devolve as alteradas', async () => {
    const t = store.table('t_update');
    const a = await t.insert({ grupo: 'g1', v: 0 });
    await t.insert({ grupo: 'g2', v: 0 });
    const alteradas = await t.update({ id: a.id }, { v: 7 });
    assert.equal(alteradas.length, 1);
    assert.equal((await t.select({ grupo: 'g2' }))[0].v, 0);
    assert.equal((await t.select({ id: a.id }))[0].v, 7);
  });

  test('update sem nenhuma linha que case não grava nem falha', async () => {
    assert.deepEqual(await store.table('t_update').update({ id: 'nao-existe' }, { v: 1 }), []);
  });

  test('update e remove sem filtro são recusados', async () => {
    await assert.rejects(store.table('t_sem_filtro').update({}, { v: 1 }), /update sem filtro/);
    await assert.rejects(store.table('t_sem_filtro').remove({}), /remove sem filtro/);
    await assert.rejects(store.table('t_sem_filtro').remove(undefined), /remove sem filtro/);
  });

  test('remove apaga só as linhas que casam e devolve as apagadas', async () => {
    const t = store.table('t_remove');
    await t.insert({ tipo: 'x' });
    await t.insert({ tipo: 'x' });
    await t.insert({ tipo: 'y' });
    const apagadas = await t.remove({ tipo: 'x' });
    assert.equal(apagadas.length, 2);
    assert.deepEqual((await t.select({})).map((r) => r.tipo), ['y']);
  });

  test('operador desconhecido em filtro falha com mensagem clara', async () => {
    await assert.rejects(store.table('t_filtros').select({ idade: { regex: 'x' } }), /operador desconhecido: regex/);
  });
});

describe('arquivo db.json corrompido', () => {
  test('erro de leitura informa o arquivo e não sobrescreve o conteúdo', async () => {
    const dir = fs.mkdtempSync(path.join(tmp, 'corrompido-'));
    fs.writeFileSync(path.join(dir, 'db.json'), '{ isto não é json');
    const anterior = process.env.DATA_DIR;
    process.env.DATA_DIR = dir;
    const caminho = require.resolve('../../lib/store');
    delete require.cache[caminho];
    try {
      const isolado = require(caminho);
      await assert.rejects(isolado.table('qualquer').select({}), /Não foi possível ler .*db\.json/);
      assert.equal(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'), '{ isto não é json');
    } finally {
      process.env.DATA_DIR = anterior;
      delete require.cache[caminho];
    }
  });
});
