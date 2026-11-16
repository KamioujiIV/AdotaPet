// Painel do administrador: login, aprovação/recusa do cadastro de ONGs e cadastro de outros administradores.
const express = require('express');
const store = require('../store');
const { startSession, endSession, currentUser, requireAdmin } = require('../auth');
const { sendTemplate } = require('../mail');
const { EMAIL_RE, UUID_RE, clean, wrap, rateLimiter, siteUrl } = require('../util');
const { geocode } = require('../geo');

const router = express.Router();
const loginFailures = rateLimiter(10, 15 * 60 * 1000);

const publicAdmin = (a) => ({ id: a.id, name: a.name, email: a.email, createdAt: a.createdAt });
const publicRequest = ({ passwordHash, ...r }) => r;

router.param('id', (req, res, next, id) => (UUID_RE.test(id) ? next() : res.status(404).json({ error: 'Solicitação não encontrada.' })));

router.post('/login', wrap(async (req, res) => {
  if (loginFailures.blocked(req)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  const email = clean(req.body?.email, 160).toLowerCase();
  const [admin] = await store.table('admins').select({ email });
  if (!admin || !store.checkPassword(String(req.body?.password || ''), admin.passwordHash)) {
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
    const admin = await store.table('admins').insert({ name, email, passwordHash: store.hashPassword(password) });
    res.status(201).json({ admin: publicAdmin(admin) });
  } catch (err) {
    if (err instanceof store.DuplicateError) return res.status(409).json({ error: 'Já existe um administrador com este e-mail.' });
    throw err;
  }
}));

module.exports = router;
