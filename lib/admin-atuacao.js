// Atuação do administrador na área da pessoa: auditoria e sessão de pessoa com o e-mail do admin.
// Usado pelo painel (POST /api/admin/atuar/pessoa) e pelo login padrão (POST /api/conta/login).
const fs = require('fs');
const path = require('path');
const store = require('./store');
const { startSession } = require('./auth');
const { clean } = require('./util');

// Auditoria: uma linha JSON por ação bem-sucedida. Sem e-mails de terceiros e sem segredos.
const AUDIT_FILE = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'admin-atuacao.log');
async function registrarAtuacao(admin, acao, ngoId = null) {
  const entrada = { data: new Date().toISOString(), adminId: admin.id, acao, ...(ngoId ? { ngoId } : {}) };
  console.warn('[admin-atuacao]', entrada);
  try {
    await fs.promises.mkdir(path.dirname(AUDIT_FILE), { recursive: true });
    await fs.promises.appendFile(AUDIT_FILE, `${JSON.stringify(entrada)}\n`);
  } catch (err) {
    console.error('[admin-atuacao] não foi possível gravar o log:', err.message);
  }
}

// Conta de pessoa com o e-mail do admin: criada na primeira vez, sem senha (só o login do admin abre a sessão).
// Registra a ação e abre a sessão de pessoa. Devolve a linha de users.
async function abrirAreaPessoa(req, res, admin, acao) {
  const email = clean(admin.email, 160).toLowerCase();
  let [user] = await store.table('users').select({ email });
  if (!user) {
    const nome = clean(admin.name, 120);
    try {
      user = await store.table('users').insert({ name: nome.length >= 2 ? nome : 'Administrador', email, phone: '', city: '', passwordHash: null });
    } catch (err) {
      if (!(err instanceof store.DuplicateError)) throw err;
      [user] = await store.table('users').select({ email });
    }
  }
  await registrarAtuacao(admin, acao);
  await startSession('user', req, res, user.id);
  return user;
}

module.exports = { registrarAtuacao, abrirAreaPessoa };
