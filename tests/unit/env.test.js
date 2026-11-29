// Testes unitários de lib/env.js. Cada caso copia env.js para uma pasta temporária com um .env próprio,
// assim o .env real do projeto nunca é lido nem alterado.
const { describe, test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ORIGEM = path.join(__dirname, '..', '..', 'lib', 'env.js');
const CHAVES = [
  'SUPABASE_URL', 'VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'TESTE_CHAVE_UNIT', 'TESTE_OUTRA_UNIT',
];
const raizes = [];

// Cria uma árvore temporária com lib/env.js e (opcionalmente) .env, e carrega o módulo a partir dela.
function carregar(conteudoEnv, ambiente = {}) {
  for (const k of CHAVES) delete process.env[k];
  Object.assign(process.env, ambiente);
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'adotapet-env-'));
  raizes.push(raiz);
  fs.mkdirSync(path.join(raiz, 'lib'));
  fs.copyFileSync(ORIGEM, path.join(raiz, 'lib', 'env.js'));
  if (conteudoEnv !== null) fs.writeFileSync(path.join(raiz, '.env'), conteudoEnv);
  const arquivo = path.join(raiz, 'lib', 'env.js');
  delete require.cache[arquivo];
  return require(arquivo);
}

after(() => {
  for (const k of CHAVES) delete process.env[k];
  for (const r of raizes) fs.rmSync(r, { recursive: true, force: true });
});

describe('carregamento do .env', () => {
  test('lê valores do .env e remove barras finais da URL', () => {
    const env = carregar('SUPABASE_URL=https://abc.supabase.co///\nSUPABASE_SECRET_KEY=sb_secret_1\n');
    assert.equal(env.SUPABASE_URL, 'https://abc.supabase.co');
    assert.equal(env.SUPABASE_SECRET_KEY, 'sb_secret_1');
  });

  test('variável já definida no ambiente tem prioridade sobre o .env', () => {
    const env = carregar('SUPABASE_URL=https://do-arquivo.co\n', { SUPABASE_URL: 'https://do-ambiente.co' });
    assert.equal(env.SUPABASE_URL, 'https://do-ambiente.co');
  });

  test('aceita espaços ao redor do = e remove aspas simples e duplas', () => {
    const env = carregar("SUPABASE_PUBLISHABLE_KEY = 'pk_1'  \nSUPABASE_SECRET_KEY=\"sk_2\"\n");
    assert.equal(env.SUPABASE_PUBLIC_KEY, 'pk_1');
    assert.equal(env.SUPABASE_SECRET_KEY, 'sk_2');
  });

  test('ignora comentários e linhas vazias, e aceita fim de linha CRLF', () => {
    const env = carregar('# comentário\r\n\r\nSUPABASE_URL=https://crlf.co\r\n# outro\r\n');
    assert.equal(env.SUPABASE_URL, 'https://crlf.co');
  });

  test('valor com = dentro é mantido inteiro', () => {
    const env = carregar('SUPABASE_SECRET_KEY=eyJa=b==\n');
    assert.equal(env.SUPABASE_SECRET_KEY, 'eyJa=b==');
  });

  test('sem arquivo .env não lança erro e deixa valores vazios', () => {
    const env = carregar(null);
    assert.equal(env.SUPABASE_URL, '');
    assert.equal(env.SUPABASE_SECRET_KEY, '');
  });
});

describe('pickEnv e chaves de compatibilidade', () => {
  test('usa a primeira variável definida na ordem informada', () => {
    const env = carregar('', { TESTE_OUTRA_UNIT: 'segunda', TESTE_CHAVE_UNIT: 'primeira' });
    assert.equal(env.pickEnv('TESTE_CHAVE_UNIT', 'TESTE_OUTRA_UNIT'), 'primeira');
    assert.equal(env.pickEnv('TESTE_OUTRA_UNIT', 'TESTE_CHAVE_UNIT'), 'segunda');
  });

  test('pula variável vazia e usa a próxima', () => {
    const env = carregar('', { TESTE_CHAVE_UNIT: '', TESTE_OUTRA_UNIT: 'valor' });
    assert.equal(env.pickEnv('TESTE_CHAVE_UNIT', 'TESTE_OUTRA_UNIT'), 'valor');
  });

  test('sem nenhuma variável devolve string vazia', () => {
    const env = carregar('');
    assert.equal(env.pickEnv('NAO_EXISTE_UNIT_1', 'NAO_EXISTE_UNIT_2'), '');
  });

  test('URL usa VITE_SUPABASE_URL quando SUPABASE_URL não existe', () => {
    const env = carregar('', { VITE_SUPABASE_URL: 'https://vite.co/' });
    assert.equal(env.SUPABASE_URL, 'https://vite.co');
  });

  test('chave pública cai para SUPABASE_ANON_KEY', () => {
    const env = carregar('', { SUPABASE_ANON_KEY: 'anon_1' });
    assert.equal(env.SUPABASE_PUBLIC_KEY, 'anon_1');
  });

  test('chave secreta cai para SUPABASE_SERVICE_ROLE_KEY', () => {
    const env = carregar('', { SUPABASE_SERVICE_ROLE_KEY: 'role_1' });
    assert.equal(env.SUPABASE_SECRET_KEY, 'role_1');
  });

  test('valor só com espaços não conta como configurado', () => {
    const env = carregar('', { TESTE_CHAVE_UNIT: '   ' });
    assert.equal(env.pickEnv('TESTE_CHAVE_UNIT'), '');
  });
});
