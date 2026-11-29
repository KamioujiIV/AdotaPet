// Contas de quem adota, doa e denuncia: cadastro, login, perfil, troca de senha e histórico.
const express = require('express');
const store = require('../store');
const credentials = require('../credentials');
const { startSession, endSession, currentUser, requireUser } = require('../auth');
const { sendTemplate } = require('../mail');
const { EMAIL_RE, clean, formatPhone, listProblems, wrap, rateLimiter, loginFailures, avisoEmailExistente, siteUrl } = require('../util');
const { abrirAreaPessoa } = require('../admin-atuacao');

const router = express.Router();
// Cadastro: conta toda tentativa, antes de responder (inclusive e-mail já usado), para não virar teste de e-mails.
const signups = rateLimiter(10, 60 * 60 * 1000);
const resends = rateLimiter(5, 15 * 60 * 1000);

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
    password.length < 8 && 'uma senha com 8 caracteres ou mais',
    b.phone && !phone && 'um telefone no formato (XX)XXXXX-XXXX',
  ].filter(Boolean);
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });

  // E-mail já usado (conta pessoal ou ONG): mesma resposta do cadastro novo, sem criar conta. O dono é avisado
  // em segundo plano (sem await, para o tempo não revelar a conta) e no máximo 1 vez por dia.
  const avisarExistente = (nome) => {
    if (!avisoEmailExistente.blocked(email)) {
      avisoEmailExistente.hit(email);
      (async () => { await sendTemplate('cadastroComEmailExistente', email, { nome }, siteUrl(req)); })()
        .catch((err) => console.error('[cadastro] aviso de e-mail existente falhou:', err.message));
    }
    return res.status(201).json({ pending: true, email });
  };
  const [dupNgo] = await store.table('ngo_requests').select({ email, status: { neq: 'rejected' } }, { columns: ['name'] });
  if (dupNgo) return avisarExistente(dupNgo.name);
  const [dup] = await store.table('users').select({ email }, { columns: ['name'] });
  if (dup) return avisarExistente(dup.name);

  let user;
  try {
    const cred = await credentials.newCredentials(email, password);
    user = await store.table('users').insert({ name, email, phone, city: clean(b.city, 80), ...cred });
  } catch (err) {
    if (err instanceof credentials.AuthEmailTaken) return avisarExistente(name);
    if (err instanceof store.DuplicateError) return res.status(201).json({ pending: true, email });
    throw err;
  }
  // Modo arquivo (dev/teste): a conta entra direto, com sessão e cookie. Com Supabase, o Supabase envia o e-mail
  // de confirmação e a resposta é { pending: true } até a pessoa clicar no link.
  if (!credentials.remote) {
    (async () => { await sendTemplate('boasVindas', email, { nome: name }, siteUrl(req)); })()
      .catch((err) => console.error('[cadastro] e-mail de boas-vindas falhou:', err.message));
    await startSession('user', req, res, user.id);
    return res.status(201).json({ user: publicUser(user) });
  }
  res.status(201).json({ pending: true, email });
}));

router.post('/login', wrap(async (req, res) => {
  if (loginFailures.blocked(req)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  const email = clean(req.body?.email, 160).toLowerCase();
  const password = String(req.body?.password || '');
  const [user] = await store.table('users').select({ email });
  const result = await credentials.checkLogin('users', user, password);
  if (result === 'ok') {
    await startSession('user', req, res, user.id);
    return res.json({ user: publicUser(user) });
  }
  // Sem conta de pessoa válida, a mesma senha pode ser a do admin: entra como admin e abre a área da pessoa.
  const [admin] = await store.table('admins').select({ email });
  if (await credentials.checkLogin('admins', admin, password) === 'ok') {
    const pessoa = await abrirAreaPessoa(req, res, admin, 'login-padrao');
    await startSession('admin', req, res, admin.id);
    return res.json({ user: publicUser(pessoa), admin: true });
  }
  if (result === 'unconfirmed') return res.status(403).json({ unconfirmed: true, error: 'Confirme seu e-mail pelo link que enviamos antes de entrar.' });
  loginFailures.hit(req);
  res.status(401).json({ error: 'E-mail ou senha incorretos.' });
}));

// Reenvia o e-mail de confirmação de cadastro (contas pessoais e de ONG). Resposta igual exista ou não a conta.
router.post('/reenviar-confirmacao', wrap(async (req, res) => {
  const email = clean(req.body?.email, 160).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Informe um e-mail válido.' });
  if (resends.blocked(req)) return res.status(429).json({ error: 'Muitos pedidos seguidos. Aguarde alguns minutos.' });
  resends.hit(req);
  if (credentials.remote) await credentials.resendConfirmation(email);
  res.json({ ok: true });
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
    // O e-mail de login (Supabase Auth) muda junto; se o Auth recusar, o banco volta ao e-mail antigo.
    try { await credentials.setEmail(req.user, email); } catch (err) {
      await store.table('users').update({ id: req.user.id }, { email: req.user.email });
      throw err;
    }
    res.json({ user: publicUser(user) });
  } catch (err) {
    if (err instanceof store.DuplicateError || err instanceof credentials.AuthEmailTaken) return res.status(409).json({ error: 'Já existe uma conta com este e-mail.' });
    throw err;
  }
}));

router.put('/senha', requireUser, wrap(async (req, res) => {
  const current = String(req.body?.current || ''), next = String(req.body?.next || '');
  if (next.length < 8) return res.status(400).json({ error: 'A nova senha precisa ter 8 caracteres ou mais.' });
  if (await credentials.checkLogin('users', req.user, current) !== 'ok') {
    loginFailures.hit(req);
    return res.status(400).json({ error: 'A senha atual está incorreta.' });
  }
  // checkLogin pode ter acabado de migrar a conta para o Auth: relê a linha antes de trocar a senha.
  const [fresh] = await store.table('users').select({ id: req.user.id });
  await credentials.setPassword('users', fresh, next);
  // Derruba as sessões abertas em outros aparelhos e reemite a desta pessoa, que segue logada aqui.
  await store.table('user_sessions').remove({ userId: req.user.id });
  await startSession('user', req, res, req.user.id);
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
