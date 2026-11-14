// Sessões por cookie para administradores e ONGs. O banco guarda só o hash SHA-256 do token.
const crypto = require('crypto');
const store = require('./store');
const { wrap } = require('./util');

const SESSION_DAYS = 7;
const KINDS = {
  admin: { cookie: 'adotapet_admin', sessions: 'admin_sessions', owner: 'adminId', table: 'admins', error: 'Faça login como administrador.' },
  ngo: { cookie: 'adotapet_ong', sessions: 'ngo_sessions', owner: 'ngoId', table: 'ngo_requests', error: 'Entre com a conta da ONG.' },
  user: { cookie: 'adotapet_user', sessions: 'user_sessions', owner: 'userId', table: 'users', error: 'Entre na sua conta.' },
};

function readCookie(req, name) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  // Cookie que não decodifica vale como cookie ausente.
  try { return m ? decodeURIComponent(m[1]) : ''; } catch { return ''; }
}

async function startSession(kind, req, res, ownerId) {
  const k = KINDS[kind];
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date().toISOString();
  await store.table(k.sessions).remove({ expiresAt: { lt: now } });
  await store.table(k.sessions).insert({ tokenHash: store.sha256(token), [k.owner]: ownerId, expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5).toISOString() });
  res.cookie(k.cookie, token, { httpOnly: true, sameSite: 'strict', secure: req.secure, maxAge: SESSION_DAYS * 864e5, path: '/' });
}

async function endSession(kind, req, res) {
  const k = KINDS[kind];
  const token = readCookie(req, k.cookie);
  if (token) await store.table(k.sessions).remove({ tokenHash: store.sha256(token) });
  res.clearCookie(k.cookie, { path: '/' });
}

async function currentUser(kind, req) {
  const k = KINDS[kind];
  const token = readCookie(req, k.cookie);
  if (!token) return null;
  const [session] = await store.table(k.sessions).select({ tokenHash: store.sha256(token), expiresAt: { gt: new Date().toISOString() } });
  if (!session) return null;
  const [user] = await store.table(k.table).select({ id: session[k.owner] });
  return user || null;
}

const requireAdmin = wrap(async (req, res, next) => {
  const admin = await currentUser('admin', req);
  if (!admin) return res.status(401).json({ error: KINDS.admin.error });
  req.admin = admin;
  next();
});

// A ONG precisa estar aprovada. Se o admin recusar depois, o acesso acaba na hora.
const requireNgo = wrap(async (req, res, next) => {
  const ngo = await currentUser('ngo', req);
  if (!ngo || ngo.status !== 'approved') return res.status(401).json({ error: KINDS.ngo.error });
  req.ngo = ngo;
  next();
});

const requireUser = wrap(async (req, res, next) => {
  const user = await currentUser('user', req);
  if (!user) return res.status(401).json({ error: KINDS.user.error });
  req.user = user;
  next();
});

module.exports = { startSession, endSession, currentUser, requireAdmin, requireNgo, requireUser };
