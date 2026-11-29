// Painel do administrador: login, aprovação/recusa do cadastro de ONGs e cadastro de outros administradores.
const fs = require('fs');
const path = require('path');
const express = require('express');
const store = require('../store');
const credentials = require('../credentials');
const { startSession, endSession, currentUser, requireAdmin } = require('../auth');
const { sendTemplate } = require('../mail');
const { EMAIL_RE, UUID_RE, clean, wrap, rateLimiter, siteUrl } = require('../util');
const { geocode } = require('../geo');

const router = express.Router();
const loginFailures = rateLimiter(10, 15 * 60 * 1000);

const publicAdmin = (a) => ({ id: a.id, name: a.name, email: a.email, createdAt: a.createdAt });
const publicRequest = ({ passwordHash, authUserId, ...r }) => r;

router.param('id', (req, res, next, id) => (UUID_RE.test(id) ? next() : res.status(404).json({ error: 'Solicitação não encontrada.' })));

router.post('/login', wrap(async (req, res) => {
  if (loginFailures.blocked(req)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  const email = clean(req.body?.email, 160).toLowerCase();
  const [admin] = await store.table('admins').select({ email });
  // Admin é criado já confirmado (POST /admins), então aqui só existe certo ou errado.
  if (await credentials.checkLogin('admins', admin, String(req.body?.password || '')) !== 'ok') {
    loginFailures.hit(req);
    return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  }
  await startSession('admin', req, res, admin.id);
  res.json({ admin: publicAdmin(admin) });
}));

router.post('/logout', wrap(async (req, res) => {
  await endSession('admin', req, res);
  res.json({ ok: true });
}));

// Sem sessão responde 200 com admin null (a tela de login não gera erro no console).
router.get('/me', wrap(async (req, res) => {
  const admin = await currentUser('admin', req);
  res.json({ admin: admin ? publicAdmin(admin) : null });
}));

router.get('/solicitacoes', requireAdmin, wrap(async (req, res) => {
  const [list, admins] = await Promise.all([
    store.table('ngo_requests').select({}, { order: 'createdAt.desc' }),
    store.table('admins').select({}, { columns: ['name', 'email'] }),
  ]);
  const adminByEmail = Object.fromEntries(admins.map((a) => [a.email.toLowerCase(), a.name]));
  const requests = list.map((r) => {
    const pub = publicRequest(r);
    if (pub.reviewedBy && adminByEmail[pub.reviewedBy.toLowerCase()]) {
      pub.reviewedBy = adminByEmail[pub.reviewedBy.toLowerCase()];
    }
    return pub;
  });
  res.json({ requests });
}));

// Muda o status só se ainda estiver no status esperado (se outro admin já mexeu, responde 409).
async function review(req, res, patch, expectedStatus = 'pending') {
  const [updated] = await store.table('ngo_requests').update(
    { id: req.params.id, status: expectedStatus },
    { ...patch, reviewedAt: new Date().toISOString(), reviewedBy: req.admin.name },
  );
  if (updated) return updated;
  const [exists] = await store.table('ngo_requests').select({ id: req.params.id }, { columns: ['id'] });
  res.status(exists ? 409 : 404).json({ error: exists ? 'Esta solicitação já foi analisada ou alterada.' : 'Solicitação não encontrada.' });
  return null;
}

router.post('/solicitacoes/:id/aprovar', requireAdmin, wrap(async (req, res) => {
  const r = await review(req, res, { status: 'approved', reason: null }, 'pending');
  if (!r) return;
  // Localiza o endereço em segundo plano para a ONG aparecer em "ONGs perto de você".
  geocode(r.address, r.city)
    .then((coords) => coords && store.table('ngo_requests').update({ id: r.id }, coords))
    .catch((err) => console.error('[geocode]', err.message));

  const link = `${siteUrl(req)}/`;
  const mail = await sendTemplate('ongAprovada', r.email, { nome: r.name, email: r.email, admin: req.admin.name }, `${siteUrl(req)}/ong.html`);
  res.json({ request: publicRequest(r), email: mail });
}));

router.post('/solicitacoes/:id/recusar', requireAdmin, wrap(async (req, res) => {
  const reason = clean(req.body?.reason, 400);
  const r = await review(req, res, { status: 'rejected', reason }, 'pending');
  if (!r) return;
  const mail = await sendTemplate('ongRecusada', r.email, { nome: r.name, motivo: reason ? `Motivo: ${reason}` : '' });
  res.json({ request: publicRequest(r), email: mail });
}));

// Remove a aprovação de uma ONG que já estava aprovada
router.post('/solicitacoes/:id/remover-aprovacao', requireAdmin, wrap(async (req, res) => {
  const reason = clean(req.body?.reason, 400);
  const r = await review(req, res, { status: 'rejected', reason: reason || 'Aprovação revogada pelo administrador.' }, 'approved');
  if (!r) return;

  // Encerra qualquer sessão ativa da ONG
  await store.table('ngo_sessions').remove({ ngoId: r.id });
  // Oculta os pets da ONG no site para não ficarem expostos
  await store.table('pets').update({ ngoId: r.id, status: 'available' }, { status: 'hidden', updatedAt: new Date().toISOString() });

  const mail = await sendTemplate('ongAprovacaoRevogada', r.email, { nome: r.name, admin: req.admin.name, motivo: reason ? `Motivo: ${reason}` : '' });
  res.json({ request: publicRequest(r), email: mail });
}));

router.get('/admins', requireAdmin, wrap(async (req, res) => {
  res.json({ admins: (await store.table('admins').select({}, { order: 'createdAt.asc' })).map(publicAdmin) });
}));

// Cadastro de um novo administrador: só quem já é administrador pode fazer.
router.post('/admins', requireAdmin, wrap(async (req, res) => {
  const name = clean(req.body?.name, 120), email = clean(req.body?.email, 160).toLowerCase(), password = String(req.body?.password || '');
  if (name.length < 3 || !EMAIL_RE.test(email) || password.length < 8) {
    return res.status(400).json({ error: 'Informe nome, um e-mail válido e uma senha com 8 caracteres ou mais.' });
  }
  const [dup] = await store.table('admins').select({ email }, { columns: ['id'] });
  if (dup) return res.status(409).json({ error: 'Já existe um administrador com este e-mail.' });
  try {
    const cred = await credentials.newCredentials(email, password, { confirm: false });
    const admin = await store.table('admins').insert({ name, email, ...cred });
    res.status(201).json({ admin: publicAdmin(admin) });
  } catch (err) {
    if (err instanceof store.DuplicateError || err instanceof credentials.AuthEmailTaken) return res.status(409).json({ error: 'Já existe um administrador com este e-mail.' });
    throw err;
  }
}));

// ---------- contas: senha trocada pelo admin e pedidos "não lembro o e-mail" ----------

const ACCOUNT_KINDS = {
  user: { table: 'users', sessions: 'user_sessions', owner: 'userId', label: 'conta pessoal' },
  ngo: { table: 'ngo_requests', sessions: 'ngo_sessions', owner: 'ngoId', label: 'ONG' },
};
const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Busca por nome, e-mail, cidade ou telefone (contas pessoais e ONGs; administradores ficam de fora).
// shortcut: filtra na memória até 1000 contas de cada tipo; trocar por busca no banco (ilike) se o site crescer.
router.get('/contas', requireAdmin, wrap(async (req, res) => {
  const q = norm(clean(req.query.q, 80));
  if (q.length < 2) return res.status(400).json({ error: 'Digite pelo menos 2 letras do nome, e-mail, cidade ou telefone.' });
  const digits = q.replace(/\D/g, '');
  const [users, ngos] = await Promise.all([
    store.table('users').select({}, { columns: ['id', 'name', 'email', 'phone', 'city', 'createdAt'], order: 'createdAt.desc', limit: 1000 }),
    store.table('ngo_requests').select({}, { columns: ['id', 'name', 'email', 'phone', 'city', 'status', 'createdAt'], order: 'createdAt.desc', limit: 1000 }),
  ]);
  const hit = (a) => [a.name, a.email, a.city].some((x) => norm(x).includes(q))
    || (digits.length >= 4 && String(a.phone || '').replace(/\D/g, '').includes(digits));
  const accounts = [...users.map((u) => ({ ...u, kind: 'user' })), ...ngos.map((n) => ({ ...n, kind: 'ngo' }))].filter(hit).slice(0, 30);
  res.json({ accounts });
}));

// O admin define uma senha nova sem precisar de autorização da pessoa. Ela é avisada por e-mail
// e as sessões abertas são encerradas. Também confirma o e-mail, para quem nunca confirmou conseguir entrar.
router.post('/contas/senha', requireAdmin, wrap(async (req, res) => {
  const kind = req.body?.kind;
  const k = typeof kind === 'string' && Object.hasOwn(ACCOUNT_KINDS, kind) ? ACCOUNT_KINDS[kind] : null;
  const id = clean(req.body?.id, 40), password = String(req.body?.password || '');
  if (!k || !UUID_RE.test(id)) return res.status(400).json({ error: 'Escolha a conta na busca.' });
  if (password.length < 8) return res.status(400).json({ error: 'A senha precisa ter pelo menos 8 caracteres.' });
  const [account] = await store.table(k.table).select({ id });
  if (!account) return res.status(404).json({ error: 'Conta não encontrada.' });
  await credentials.setPassword(k.table, account, password, { confirmEmail: true });
  // ONG pode ter várias linhas com o mesmo usuário do Auth (cadastros antigos): encerra as sessões de todas.
  const rows = account.authUserId ? await store.table(k.table).select({ authUserId: account.authUserId }, { columns: ['id'] }) : [account];
  for (const x of rows) await store.table(k.sessions).remove({ [k.owner]: x.id });
  console.log(`[admin] ${req.admin.email} trocou a senha da ${k.label} ${account.email}`);
  const mail = await sendTemplate('senhaAlteradaPeloAdmin', account.email, { nome: account.name, admin: req.admin.name }, siteUrl(req));
  res.json({ ok: true, email: { sent: mail.sent, error: mail.error } });
}));

// ---------- atuação: o admin entra na área da pessoa ou de uma ONG aprovada ----------
// Auditoria: uma linha JSON por ação bem-sucedida. Sem e-mails de terceiros e sem segredos.
const AUDIT_FILE = path.join(process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data'), 'admin-atuacao.log');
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
router.post('/atuar/pessoa', requireAdmin, wrap(async (req, res) => {
  const email = clean(req.admin.email, 160).toLowerCase();
  let [user] = await store.table('users').select({ email }, { columns: ['id'] });
  if (!user) {
    const nome = clean(req.admin.name, 120);
    try {
      user = await store.table('users').insert({ name: nome.length >= 2 ? nome : 'Administrador', email, phone: '', city: '', passwordHash: null });
    } catch (err) {
      if (!(err instanceof store.DuplicateError)) throw err;
      [user] = await store.table('users').select({ email }, { columns: ['id'] });
    }
  }
  await registrarAtuacao(req.admin, 'pessoa');
  await startSession('user', req, res, user.id);
  res.json({ ok: true, redirect: '/' });
}));

router.get('/ongs-aprovadas', requireAdmin, wrap(async (req, res) => {
  const ngos = await store.table('ngo_requests').select({ status: 'approved' }, { columns: ['id', 'name', 'city'], order: 'name.asc' });
  res.json({ ongs: ngos.map(({ id, name, city }) => ({ id, name, city })) });
}));

router.post('/atuar/ong', requireAdmin, wrap(async (req, res) => {
  const ngoId = clean(req.body?.ngoId, 40);
  const [ngo] = UUID_RE.test(ngoId) ? await store.table('ngo_requests').select({ id: ngoId, status: 'approved' }, { columns: ['id'] }) : [];
  if (!ngo) return res.status(404).json({ error: 'ONG não encontrada ou não aprovada.' });
  await registrarAtuacao(req.admin, 'ong', ngo.id);
  await startSession('ngo', req, res, ngo.id);
  res.json({ ok: true, redirect: '/ong.html' });
}));

router.get('/ajuda', requireAdmin, wrap(async (req, res) => {
  res.json({ requests: await store.table('account_help_requests').select({}, { order: 'createdAt.desc', limit: 200 }) });
}));

router.post('/ajuda/:id/resolver', requireAdmin, wrap(async (req, res) => {
  const [r] = await store.table('account_help_requests').update(
    { id: req.params.id, status: 'pending' },
    { status: 'resolved', resolvedAt: new Date().toISOString(), resolvedBy: req.admin.name },
  );
  if (!r) return res.status(409).json({ error: 'Este pedido já foi resolvido ou não existe.' });
  res.json({ request: r });
}));

module.exports = router;
