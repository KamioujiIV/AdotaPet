// Redefinição de senha: lê o token da URL (ou o access_token do Supabase no #hash) e envia o formulário.
const $ = (s, r = document) => r.querySelector(s);
const token = new URLSearchParams(location.search).get('token') || '';
// Link do Supabase Auth: o token vem depois do # (#access_token=...&type=recovery, ou #error=... se expirou).
const hash = new URLSearchParams(location.hash.slice(1));
const accessToken = hash.get('type') === 'recovery' ? hash.get('access_token') || '' : '';
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
let minLen = 6;

document.querySelectorAll('.pwd-eye').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = btn.closest('.pwd-wrap').querySelector('input');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
    btn.querySelector('.material-symbols-outlined').textContent = show ? 'visibility_off' : 'visibility';
  });
});

(async () => {
  if (hash.get('error')) { showInvalid('Este link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".'); return; }
  if (accessToken) {
    // O servidor confere o link ao salvar.
    $('#account-email').textContent = 'sua conta';
    $('#loading').hidden = true;
    $('#form-view').hidden = false;
    $('#form-view [name=password]').focus();
    return;
  }
  if (!token) { showInvalid('Nenhum código de recuperação foi informado.'); return; }
  try {
    const res = await fetch(`/api/senha/token/${encodeURIComponent(token)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    minLen = data.minLength;
    $('#account-email').textContent = data.email;
    $('#login-link').href = data.kind === 'admin' ? '/admin.html' : '/ong.html';
    $('#form-view [name=password]').placeholder = `Mínimo de ${minLen} caracteres`;
    $('#loading').hidden = true;
    $('#form-view').hidden = false;
    $('#form-view [name=password]').focus();
  } catch (err) {
    showInvalid(err.message);
  }
})();

function showInvalid(msg) {
  $('#loading').hidden = true;
  $('#invalid-msg').textContent = msg;
  $('#invalid').hidden = false;
}

$('#reset-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget, btn = $('button[type=submit]', form), err = $('.error', form);
  const pwd = form.password.value, conf = form.confirm.value;
  if (pwd.length < minLen) { err.textContent = `A senha precisa ter pelo menos ${minLen} caracteres.`; err.hidden = false; return; }
  if (pwd !== conf) { err.textContent = 'As duas senhas não são iguais.'; err.hidden = false; return; }
  err.hidden = true; btn.disabled = true; btn.textContent = 'Salvando…';
  try {
    const res = await fetch('/api/senha/redefinir', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(accessToken ? { accessToken, password: pwd } : { token, password: pwd }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    if (data.login) $('#login-link').href = data.login;
    $('#form-view').hidden = true;
    $('#done-view').hidden = false;
  } catch (e2) {
    err.textContent = e2.message; err.hidden = false;
    btn.disabled = false; btn.textContent = 'Salvar nova senha';
  }
});
