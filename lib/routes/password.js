// "Esqueci minha senha" para ONGs e administradores.
// 1) POST /esqueci  → envia por e-mail um link com um código de uso único (vale 1 hora).
// 2) GET  /token/:t → a página /redefinir-senha.html confere se o link ainda vale.
// 3) POST /redefinir → grava a senha nova, invalida o link e encerra as sessões abertas.
const crypto = require('crypto');
const express = require('express');
const store = require('../store');
const { sendTemplate } = require('../mail');
const { EMAIL_RE, clean, wrap, rateLimiter, siteUrl } = require('../util');

const router = express.Router();
const TOKEN_MINUTES = 60;
const TOKEN_RE = /^[0-9a-f]{64}$/;
// Pedidos de link: no máximo 5 por IP a cada 15 minutos (evita usar o site para mandar spam).
const requests = rateLimiter(5, 15 * 60 * 1000);

const KINDS = {
  ngo: { table: 'ngo_requests', sessions: 'ngo_sessions', owner: 'ngoId', minLength: 6, login: '/ong.html', label: 'da sua ONG' },
  admin: { table: 'admins', sessions: 'admin_sessions', owner: 'adminId', minLength: 8, login: '/admin.html', label: 'de administrador' },
  user: { table: 'users', sessions: 'user_sessions', owner: 'userId', minLength: 6, login: '/', label: 'da sua conta' },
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

router.get('/token/:token', wrap(async (req, res) => {
  const reset = await validToken(req.params.token);
  if (!reset) return res.status(410).json({ error: 'Este link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".' });
  const [account] = await store.table(KINDS[reset.kind].table).select({ id: reset.userId }, { columns: ['email'] });
  if (!account) return res.status(410).json({ error: 'Conta não encontrada.' });
  res.json({ kind: reset.kind, email: maskEmail(account.email), minLength: KINDS[reset.kind].minLength });
}));

router.post('/redefinir', wrap(async (req, res) => {
  const token = String(req.body?.token || '');
  const password = String(req.body?.password || '');
  const reset = await validToken(token);
  if (!reset) return res.status(410).json({ error: 'Este link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".' });
  const k = KINDS[reset.kind];
  if (password.length < k.minLength) return res.status(400).json({ error: `A senha precisa ter pelo menos ${k.minLength} caracteres.` });

  // Marca o link como usado antes de trocar a senha: se dois envios chegarem juntos, só um passa.
  const [claimed] = await store.table('password_resets').update({ tokenHash: reset.tokenHash, usedAt: null }, { usedAt: new Date().toISOString() });
  if (!claimed) return res.status(410).json({ error: 'Este link já foi usado.' });

  const [account] = await store.table(k.table).update({ id: reset.userId }, { passwordHash: store.hashPassword(password) });
  if (!account) return res.status(410).json({ error: 'Conta não encontrada.' });
  // Quem estava logado com a senha antiga é desconectado.
  await store.table(k.sessions).remove({ [k.owner]: account.id });
  await store.table('password_resets').remove({ userId: account.id, kind: reset.kind, usedAt: null });

  await sendTemplate('senhaAlterada', account.email, { nome: account.name });
  res.json({ ok: true, login: k.login });
}));

module.exports = router;
