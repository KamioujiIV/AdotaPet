// Senhas das contas (pessoas, ONGs, admins).
// Com Supabase: a senha fica no Supabase Auth, que também envia o e-mail de confirmação de cadastro e o de
// troca de senha. As sessões continuam sendo as do site (lib/auth.js).
// Em modo arquivo (testes, sem Supabase): hash scrypt local e nenhum e-mail de confirmação.
// Contas antigas (só com password_hash) vão para o Supabase Auth no primeiro login, com a mesma senha.
const crypto = require('crypto');
const store = require('./store');
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = require('./env');
const { siteUrl } = require('./util');

const remote = store.kind === 'supabase';
// Hash fictício para conta inexistente: o login gasta o mesmo scrypt de uma conta real e não revela o e-mail.
const DUMMY_HASH = store.hashPassword(crypto.randomBytes(16).toString('hex'));

class AuthEmailTaken extends Error { constructor(email) { super(`O e-mail ${email} já tem conta no Supabase Auth.`); } }

async function gotrue(method, path, body, userToken) {
  const headers = { apikey: SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' };
  if (userToken) headers.Authorization = `Bearer ${userToken}`;
  else if (SUPABASE_SECRET_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_SECRET_KEY}`;
  const res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data, code: data.error_code || data.code || '' };
}
// Erro inesperado do Auth vira "Supabase ..." (o tratador de erros responde 503).
const fail = (r) => { throw new Error(`Supabase Auth ${r.status}: ${r.data.msg || r.data.message || r.data.error_description || r.code}`); };
const redirect = (page) => `?redirect_to=${encodeURIComponent(`${siteUrl()}${page}`)}`;

async function adminCreate(email, password) {
  const r = await gotrue('POST', '/admin/users', { email, password, email_confirm: true });
  if (r.code === 'email_exists') throw new AuthEmailTaken(email);
  if (!r.ok) fail(r);
  return r.data.id;
}

// Campos a gravar numa conta nova. confirm=true: o Supabase manda o e-mail de confirmação e o login só
// funciona depois do clique. replaceAuthId: usuário do Auth de uma ONG recusada que se cadastra de novo; é
// apagado para o cadastro novo passar pela confirmação (senão qualquer um assumiria o e-mail sem prová-lo).
async function newCredentials(email, password, { confirm = true, replaceAuthId = null } = {}) {
  if (!remote) return { passwordHash: store.hashPassword(password) };
  if (replaceAuthId) {
    const r = await gotrue('DELETE', `/admin/users/${replaceAuthId}`);
    if (!r.ok && r.status !== 404) fail(r);
  }
  if (!confirm) return { authUserId: await adminCreate(email, password), passwordHash: null };
  const r = await gotrue('POST', `/signup${redirect('/?confirmado=1')}`, { email, password });
  if (!r.ok) { if (r.code === 'user_already_exists' || r.code === 'email_exists') throw new AuthEmailTaken(email); fail(r); }
  const user = r.data.user || r.data;
  // Com "Confirm email" ligado, e-mail já existente volta 200 sem identidades (o Supabase não diz que existe).
  if (Array.isArray(user.identities) && user.identities.length === 0) throw new AuthEmailTaken(email);
  return { authUserId: user.id, passwordHash: null };
}

// Conta antiga (sem authUserId): cria no Auth com a senha dada e grava o vínculo.
// Se o e-mail já está no Auth (ex.: mesma pessoa com conta pessoal e de ONG antigas), segue com o hash local.
async function migrate(table, row, password) {
  let authUserId;
  try { authUserId = await adminCreate(row.email, password); } catch (err) {
    if (err instanceof AuthEmailTaken) return null;
    throw err;
  }
  await store.table(table).update({ id: row.id }, { authUserId, passwordHash: null });
  return authUserId;
}

// 'ok' | 'bad' | 'unconfirmed'
async function checkLogin(table, row, password) {
  if (!row) { store.checkPassword(password, DUMMY_HASH); return 'bad'; }
  if (!remote || !row.authUserId) {
    if (!store.checkPassword(password, row.passwordHash)) return 'bad';
    // Senha certa entra mesmo se a cópia para o Auth falhar (ex.: weak_password, 429); tenta de novo no próximo login.
    if (remote) await migrate(table, row, password).catch((err) => console.error('[auth] migração da conta adiada:', err.message));
    return 'ok';
  }
  const r = await gotrue('POST', '/token?grant_type=password', { email: row.email, password });
  if (r.ok) return 'ok';
  if (r.code === 'email_not_confirmed') return 'unconfirmed';
  if (r.status === 400 || r.code === 'invalid_credentials') return 'bad';
  return fail(r);
}

// confirmEmail: usado quando o admin troca a senha, para a conta que nunca confirmou o e-mail também passar a entrar.
async function setPassword(table, row, password, { confirmEmail = false } = {}) {
  if (!remote) return store.table(table).update({ id: row.id }, { passwordHash: store.hashPassword(password) });
  if (!row.authUserId) {
    // Se a cópia para o Auth falhar, a senha nova vale no hash local: o link de troca nunca é gasto sem a senha mudar.
    const migrated = await migrate(table, row, password).catch((err) => console.error('[auth] migração da conta adiada:', err.message));
    if (!migrated) await store.table(table).update({ id: row.id }, { passwordHash: store.hashPassword(password) });
    return;
  }
  const r = await gotrue('PUT', `/admin/users/${row.authUserId}`, { password, ...(confirmEmail ? { email_confirm: true } : {}) });
  if (!r.ok) fail(r);
}

// shortcut: o e-mail novo vale na hora, sem confirmação; para exigir, trocar pelo fluxo de "email change" do Auth.
async function setEmail(row, email) {
  if (!remote || !row.authUserId || email === row.email) return;
  const r = await gotrue('PUT', `/admin/users/${row.authUserId}`, { email, email_confirm: true });
  if (r.code === 'email_exists') throw new AuthEmailTaken(email);
  if (!r.ok) fail(r);
}

// E-mail de troca de senha enviado pelo Supabase. Só para contas já no Auth: conta antiga usa o link próprio
// do site (lib/routes/password.js), para a senha antiga continuar valendo até a nova ser criada.
async function sendReset(row) {
  const r = await gotrue('POST', `/recover${redirect('/redefinir-senha.html')}`, { email: row.email });
  if (!r.ok) fail(r);
}

async function resendConfirmation(email) {
  const r = await gotrue('POST', `/resend${redirect('/?confirmado=1')}`, { type: 'signup', email });
  if (!r.ok && r.status >= 500) fail(r);
}

// Link de troca de senha: devolve o id do usuário do Auth dono do token, ou null se o link não vale mais.
async function authIdFromToken(accessToken) {
  const r = await gotrue('GET', '/user', null, accessToken);
  if (r.status === 401 || r.status === 403) return null;
  if (!r.ok) fail(r);
  return r.data.id;
}

module.exports = { remote, AuthEmailTaken, newCredentials, checkLogin, setPassword, setEmail, sendReset, resendConfirmation, authIdFromToken };
