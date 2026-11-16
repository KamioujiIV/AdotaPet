// Contas de quem adota, doa e denuncia: cadastro, login, perfil, troca de senha e histórico.
const express = require('express');
const store = require('../store');
const { startSession, endSession, currentUser, requireUser } = require('../auth');
const { sendTemplate } = require('../mail');
const { EMAIL_RE, clean, formatPhone, listProblems, wrap, rateLimiter, loginFailures, siteUrl } = require('../util');

const router = express.Router();
// Cadastro: conta toda tentativa, antes de responder (inclusive e-mail já usado), para não virar teste de e-mails.
const signups = rateLimiter(10, 60 * 60 * 1000);

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone || '', city: u.city || '', createdAt: u.createdAt });

router.post('/cadastro', wrap(async (req, res) => {
  if (signups.blocked(req)) return res.status(429).json({ error: 'Muitos cadastros seguidos. Aguarde e tente de novo.' });
  signups.hit(req);
  const b = req.body || {};
  const name = clean(b.name, 120), email = clean(b.email, 160).toLowerCase(), password = String(b.password || '');
  const phone = b.phone ? formatPhone(b.phone) : '';
  const problems = [
    name.length < 2 && 'seu nome',
    !EMAIL_RE.test(email) && 'um e-mail válido',
    password.length < 6 && 'uma senha com 6 caracteres ou mais',
    b.phone && !phone && 'um telefone no formato (XX)XXXXX-XXXX',
  ].filter(Boolean);
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });

  const [dupNgo] = await store.table('ngo_requests').select({ email, status: { neq: 'rejected' } }, { columns: ['id'] });
  if (dupNgo) return res.status(409).json({ error: 'Este e-mail já é de uma ONG. Use outro e-mail para a conta pessoal.' });
  const [dup] = await store.table('users').select({ email }, { columns: ['id'] });
  if (dup) return res.status(409).json({ error: 'Já existe uma conta com este e-mail. Use a aba Entrar.' });

  let user;
  try {
    user = await store.table('users').insert({ name, email, phone, city: clean(b.city, 80), passwordHash: store.hashPassword(password) });
  } catch (err) {
    if (err instanceof store.DuplicateError) return res.status(409).json({ error: 'Já existe uma conta com este e-mail. Use a aba Entrar.' });
    throw err;
  }
  await startSession('user', req, res, user.id);
  await sendTemplate('boasVindas', email, { nome: name }, siteUrl(req));
  res.status(201).json({ user: publicUser(user) });
}));

router.post('/login', wrap(async (req, res) => {
  if (loginFailures.blocked(req)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  const email = clean(req.body?.email, 160).toLowerCase();
  const [user] = await store.table('users').select({ email });
  if (!user || !store.checkPassword(String(req.body?.password || ''), user.passwordHash)) {
    loginFailures.hit(req);
    return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  }
  await startSession('user', req, res, user.id);
  res.json({ user: publicUser(user) });
}));

router.post('/logout', wrap(async (req, res) => {
  await endSession('user', req, res);
  res.json({ ok: true });
}));

router.get('/me', wrap(async (req, res) => {
  const user = await currentUser('user', req);
  res.json({ user: user ? publicUser(user) : null });
}));

router.put('/perfil', requireUser, wrap(async (req, res) => {
  const b = req.body || {};
  const name = clean(b.name, 120), email = clean(b.email, 160).toLowerCase();
  const phone = b.phone ? formatPhone(b.phone) : '';
  const problems = [
    name.length < 2 && 'seu nome',
    !EMAIL_RE.test(email) && 'um e-mail válido',
    b.phone && !phone && 'um telefone no formato (XX)XXXXX-XXXX',
  ].filter(Boolean);
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });
  if (email !== req.user.email) {
    const [dupNgo] = await store.table('ngo_requests').select({ email, status: { neq: 'rejected' } }, { columns: ['id'] });
    if (dupNgo) return res.status(409).json({ error: 'Este e-mail já é de uma ONG. Use outro e-mail para a conta pessoal.' });
    const [dup] = await store.table('users').select({ email }, { columns: ['id'] });
    if (dup) return res.status(409).json({ error: 'Já existe uma conta com este e-mail.' });
  }
  try {
    const [user] = await store.table('users').update({ id: req.user.id }, { name, email, phone, city: clean(b.city, 80), updatedAt: new Date().toISOString() });
    res.json({ user: publicUser(user) });
  } catch (err) {
    if (err instanceof store.DuplicateError) return res.status(409).json({ error: 'Já existe uma conta com este e-mail.' });
    throw err;
  }
}));

router.put('/senha', requireUser, wrap(async (req, res) => {
  const current = String(req.body?.current || ''), next = String(req.body?.next || '');
  if (!store.checkPassword(current, req.user.passwordHash)) return res.status(400).json({ error: 'A senha atual está incorreta.' });
  if (next.length < 6) return res.status(400).json({ error: 'A nova senha precisa ter 6 caracteres ou mais.' });
  await store.table('users').update({ id: req.user.id }, { passwordHash: store.hashPassword(next), updatedAt: new Date().toISOString() });
  await sendTemplate('senhaAlterada', req.user.email, { nome: req.user.name });
  res.json({ ok: true });
}));

// Histórico: pedidos de adoção, doações e denúncias da conta.
router.get('/historico', requireUser, wrap(async (req, res) => {
  const id = req.user.id;
  const [requests, donations, reports] = await Promise.all([
    store.table('adoption_requests').select({ userId: id }, { order: 'createdAt.desc', limit: 100 }),
    store.table('donations').select({ userId: id }, { order: 'createdAt.desc', limit: 100 }),
    store.table('reports').select({ userId: id }, { order: 'createdAt.desc', limit: 100 }),
  ]);
  const petIds = [...new Set(requests.map((r) => r.petId))];
  const ngoIds = [...new Set([...requests, ...donations, ...reports].map((x) => x.ngoId).filter(Boolean))];
  const [pets, ngos] = await Promise.all([
    petIds.length ? store.table('pets').select({ id: { in: petIds } }, { columns: ['id', 'name', 'photoUrl', 'species', 'breed', 'ageMonths', 'sex', 'size', 'description', 'vaccinated', 'neutered', 'dewormed', 'status'] }) : [],
    ngoIds.length ? store.table('ngo_requests').select({ id: { in: ngoIds } }, { columns: ['id', 'name', 'phone', 'email'] }) : [],
  ]);
  const petBy = Object.fromEntries(pets.map((p) => [p.id, p]));
  const ngoBy = Object.fromEntries(ngos.map((n) => [n.id, n]));
  res.json({
    requests: requests.map((r) => ({
      id: r.id, status: r.status, note: r.note, createdAt: r.createdAt, reviewedAt: r.reviewedAt,
      withdrawnAt: r.withdrawnAt || null, withdrawStage: r.withdrawStage || null,
      pet: petBy[r.petId] || null, ngoName: ngoBy[r.ngoId]?.name || '',
      ngoContact: r.status === 'approved' && ngoBy[r.ngoId] ? { phone: ngoBy[r.ngoId].phone, email: ngoBy[r.ngoId].email } : null,
    })),
    donations: donations.map((d) => ({ id: d.id, amountCents: d.amountCents, method: d.method, status: d.status, createdAt: d.createdAt, ngoName: ngoBy[d.ngoId]?.name || 'ONG' })),
    reports: reports.map((r) => ({ protocol: r.protocol, type: r.type, species: r.species, place: r.place, status: r.status, note: r.note, anonymous: r.anonymous, createdAt: r.createdAt, ngoName: ngoBy[r.ngoId]?.name || '' })),
  });
}));

module.exports = router;
