// "Esqueci minha senha" para contas pessoais, ONGs e administradores.
// 1) POST /esqueci  → envia por e-mail um link com um código de uso único (vale 1 hora).
// 2) GET  /token/:t → a página /redefinir-senha.html confere se o link ainda vale.
// 3) POST /redefinir → grava a senha nova, invalida o link e encerra as sessões abertas.
const crypto = require('crypto');
const express = require('express');
const store = require('../store');
const credentials = require('../credentials');
const { sendTemplate } = require('../mail');
const { EMAIL_RE, clean, formatPhone, listProblems, wrap, rateLimiter, siteUrl } = require('../util');

const router = express.Router();
const TOKEN_MINUTES = 60;
const TOKEN_RE = /^[0-9a-f]{64}$/;
// Pedidos de link: no máximo 5 por IP a cada 15 minutos (evita usar o site para mandar spam).
const requests = rateLimiter(5, 15 * 60 * 1000);
// "Não lembro o e-mail": no máximo 3 pedidos por IP por hora (cada um vira e-mail para os admins).
const helpRequests = rateLimiter(3, 60 * 60 * 1000);

const KINDS = {
  ngo: { table: 'ngo_requests', sessions: 'ngo_sessions', owner: 'ngoId', minLength: 8, login: '/ong.html', label: 'da sua ONG' },
  admin: { table: 'admins', sessions: 'admin_sessions', owner: 'adminId', minLength: 8, login: '/admin.html', label: 'de administrador' },
  user: { table: 'users', sessions: 'user_sessions', owner: 'userId', minLength: 8, login: '/', label: 'da sua conta' },
};

// Mostra o e-mail parcialmente na página de redefinição: ma***@gmail.com
const maskEmail = (email) => email.replace(/^(.{1,2})[^@]*(@.*)$/, (_, a, b) => `${a}***${b}`);

async function findAccount(kind, email) {
  if (kind === 'admin' || kind === 'user') return (await store.table(KINDS[kind].table).select({ email }))[0] || null;
  // ONG: a conta aprovada; se ainda não foi aprovada, a pendente (recusadas fazem um novo cadastro).
  const list = await store.table('ngo_requests').select({ email, status: { in: ['approved', 'pending'] } });
  return list.find((r) => r.status === 'approved') || list[0] || null;
}

async function validToken(token) {
  if (!TOKEN_RE.test(token)) return null;
  const [reset] = await store.table('password_resets').select({ tokenHash: store.sha256(token), usedAt: null, expiresAt: { gt: new Date().toISOString() } });
  return reset || null;
}

router.post('/esqueci', wrap(async (req, res) => {
  const email = clean(req.body?.email, 160).toLowerCase();
  const kind = ['admin', 'user'].includes(req.body?.tipo) ? req.body.tipo : 'ngo';
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Informe um e-mail válido.' });
  if (requests.blocked(req)) return res.status(429).json({ error: 'Muitos pedidos seguidos. Aguarde alguns minutos.' });
  requests.hit(req);

  // A resposta é sempre a mesma, exista ou não a conta, para ninguém descobrir quais e-mails estão cadastrados.
  const reply = { ok: true, message: `Se houver uma conta com ${email}, enviamos um link para criar uma senha nova. Confira também a caixa de spam.` };
  // Responde antes de procurar a conta: o tempo de resposta também não pode dizer se ela existe.
  res.json(reply);
  (async () => {
    const account = await findAccount(kind, email);
    if (!account) return;
    // Conta já no Supabase Auth: o e-mail com o link é enviado pelo Supabase (volta em /redefinir-senha.html#access_token=...).
    // Conta antiga segue no link próprio abaixo, para a senha antiga valer até a nova ser criada.
    if (credentials.remote && account.authUserId) return credentials.sendReset(account);
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = store.sha256(token);
    // Grava o novo antes de apagar os antigos: se a gravação falhar, o link anterior continua valendo.
    await store.table('password_resets').insert({
      tokenHash, kind, userId: account.id,
      expiresAt: new Date(Date.now() + TOKEN_MINUTES * 60 * 1000).toISOString(),
    });
    await store.table('password_resets').remove({ userId: account.id, kind, tokenHash: { neq: tokenHash } });
    const link = `${siteUrl(req)}/redefinir-senha.html?token=${token}`;
    await sendTemplate('redefinirSenha', account.email, { nome: account.name, minutos: TOKEN_MINUTES }, link);
  })().catch((err) => console.error('[esqueci] falhou ao gerar o link de redefinição:', err.message));
}));

// "Não lembro o e-mail": o pedido vai para o painel do administrador, que acha a conta e troca a senha.
router.post('/ajuda', wrap(async (req, res) => {
  const b = req.body || {};
  const data = { name: clean(b.name, 120), phone: formatPhone(b.phone), city: clean(b.city, 80), contact: clean(b.contact, 160), details: clean(b.details, 1000) };
  const problems = [
    data.name.length < 3 && 'seu nome completo',
    !data.phone && 'um telefone no formato (XX)XXXXX-XXXX',
    data.details.length < 10 && 'o que você lembra da conta (pelo menos 10 caracteres)',
  ].filter(Boolean);
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });
  // Limite próprio: quem tentou vários e-mails no "Esqueci minha senha" ainda consegue pedir ajuda.
  if (helpRequests.blocked(req)) return res.status(429).json({ error: 'Você já enviou pedidos de ajuda. Aguarde a equipe entrar em contato.' });
  helpRequests.hit(req);

  await store.table('account_help_requests').insert({ ...data, status: 'pending' });
  const admins = (await store.table('admins').select({}, { columns: ['email'] })).map((a) => a.email);
  await sendTemplate('adminPedidoAjuda', admins.join(', '), {
    nome: data.name, telefone: data.phone, cidade: data.city || 'cidade não informada', contato: data.contact || 'não informado', detalhes: data.details,
  }, `${siteUrl(req)}/admin.html`);
  res.status(201).json({ ok: true, message: 'Recebemos seu pedido. Um administrador vai procurar sua conta e falar com você pelo telefone informado.' });
}));

router.get('/token/:token', wrap(async (req, res) => {
  const reset = await validToken(req.params.token);
  if (!reset) return res.status(410).json({ error: 'Este link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".' });
  const [account] = await store.table(KINDS[reset.kind].table).select({ id: reset.userId }, { columns: ['email'] });
  if (!account) return res.status(410).json({ error: 'Conta não encontrada.' });
  res.json({ kind: reset.kind, email: maskEmail(account.email), minLength: KINDS[reset.kind].minLength });
}));

// Link do Supabase Auth: o token prova de qual conta é o link; a senha é trocada no Auth.
// shortcut: o token do link continua valendo até expirar (1 h); para uso único, revogar com /auth/v1/logout.
async function resetWithSupabase(req, res, accessToken, password) {
  const authUserId = await credentials.authIdFromToken(accessToken);
  if (!authUserId) return res.status(410).json({ error: 'Este link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".' });
  for (const kind of ['user', 'ngo', 'admin']) {
    const k = KINDS[kind];
    const rows = await store.table(k.table).select({ authUserId });
    // ONG pode ter linhas antigas com o mesmo id: vale a aprovada, depois a pendente.
    const account = rows.find((x) => x.status === 'approved') || rows.find((x) => x.status === 'pending') || rows[0];
    if (!account) continue;
    if (password.length < k.minLength) return res.status(400).json({ error: `A senha precisa ter pelo menos ${k.minLength} caracteres.` });
    await credentials.setPassword(k.table, account, password);
    for (const x of rows) await store.table(k.sessions).remove({ [k.owner]: x.id });
    await sendTemplate('senhaAlterada', account.email, { nome: account.name });
    return res.json({ ok: true, login: k.login });
  }
  res.status(410).json({ error: 'Conta não encontrada.' });
}

router.post('/redefinir', wrap(async (req, res) => {
  const token = String(req.body?.token || '');
  const password = String(req.body?.password || '');
  if (credentials.remote && req.body?.accessToken) return resetWithSupabase(req, res, String(req.body.accessToken), password);
  const reset = await validToken(token);
  if (!reset) return res.status(410).json({ error: 'Este link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".' });
  const k = KINDS[reset.kind];
  if (password.length < k.minLength) return res.status(400).json({ error: `A senha precisa ter pelo menos ${k.minLength} caracteres.` });

  // Marca o link como usado antes de trocar a senha: se dois envios chegarem juntos, só um passa.
  const [claimed] = await store.table('password_resets').update({ tokenHash: reset.tokenHash, usedAt: null }, { usedAt: new Date().toISOString() });
  if (!claimed) return res.status(410).json({ error: 'Este link já foi usado.' });

  const [account] = await store.table(k.table).select({ id: reset.userId });
  if (!account) return res.status(410).json({ error: 'Conta não encontrada.' });
  await credentials.setPassword(k.table, account, password);
  // Quem estava logado com a senha antiga é desconectado.
  await store.table(k.sessions).remove({ [k.owner]: account.id });
  await store.table('password_resets').remove({ userId: account.id, kind: reset.kind, usedAt: null });

  await sendTemplate('senhaAlterada', account.email, { nome: account.name });
  res.json({ ok: true, login: k.login });
}));

module.exports = router;
