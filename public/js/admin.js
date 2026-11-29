// Painel do administrador: login, aprovação/recusa de ONGs e cadastro de administradores.
const $ = (sel, root = document) => root.querySelector(sel);
const fmtDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const STATUS = { pending: 'Pendente', approved: 'Aprovada', rejected: 'Recusada' };
const EMPTY = {
  pending: 'Nenhuma solicitação aguardando análise.',
  approved: 'Nenhuma ONG aprovada ainda.',
  rejected: 'Nenhuma solicitação recusada.',
};

let requests = [];
let filter = 'pending';
let rejectingId = null;

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    method: options.body ? 'POST' : 'GET',
    ...options,
    headers: { 'Content-Type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : options.method === 'POST' ? '{}' : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/admin/login') { showLogin(); throw new Error(data.error || 'Sessão expirada.'); }
  if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
  return data;
}

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4000);
}

function showError(form, msg) {
  const el = $('.error', form);
  el.textContent = msg;
  el.hidden = !msg;
}

function showLogin() {
  $('#panel-view').hidden = true;
  $('#who').hidden = true;
  $('#login-view').hidden = false;
  $('#login-form [name=email]').focus();
}

function showPanel(admin) {
  $('#login-view').hidden = true;
  $('#panel-view').hidden = false;
  $('#who').hidden = false;
  $('#who-name').textContent = admin.name;
  loadRequests();
  loadHelp();
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

function field(label, value, href) {
  if (!value) return null;
  return [el('dt', {}, label), el('dd', {}, href ? el('a', { href }, value) : value)];
}

function render() {
  const counts = { pending: 0, approved: 0, rejected: 0 };
  requests.forEach((r) => { counts[r.status]++; });
  document.querySelectorAll('[data-count]').forEach((c) => { c.textContent = counts[c.dataset.count]; });

  const isAdmins = filter === 'admins', isContas = filter === 'contas', isAtuar = filter === 'atuar';
  $('#admins').hidden = !isAdmins;
  $('#contas').hidden = !isContas;
  $('#atuar').hidden = !isAtuar;
  $('#list').hidden = isAdmins || isContas || isAtuar;
  if (isAdmins) return loadAdmins();
  if (isContas) return loadHelp();
  if (isAtuar) return loadOngs();

  const list = requests.filter((r) => r.status === filter);
  const box = $('#list');
  box.replaceChildren();
  if (!list.length) { box.append(el('div', { class: 'empty' }, EMPTY[filter])); return; }

  for (const r of list) {
    const cnpj = r.cnpj ? r.cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : '';
    const card = el('article', { class: 'req', 'aria-label': r.name },
      el('div', { class: 'req-top' },
        el('div', {},
          el('div', { class: 'req-name' }, r.name),
          el('div', { class: 'req-date' }, `Enviado em ${fmtDate.format(new Date(r.createdAt))}`)),
        el('span', { class: `status ${r.status}` }, STATUS[r.status])),
      el('dl', {},
        field('E-mail', r.email, `mailto:${r.email}`),
        field('Telefone', r.phone, `tel:${r.phone.replace(/[^\d+]/g, '')}`),
        field('CNPJ', cnpj),
        field('Cidade', r.city),
        field('Endereço', r.address)),
      r.about ? el('p', { class: 'about' }, r.about) : null,
    );

    if (r.status === 'pending') {
      const approve = el('button', { type: 'button', class: 'btn ok' }, 'Aprovar e enviar e-mail');
      const reject = el('button', { type: 'button', class: 'btn danger' }, 'Recusar');
      approve.addEventListener('click', () => approveRequest(r, approve, reject));
      reject.addEventListener('click', () => openReject(r));
      card.append(el('div', { class: 'row end' }, reject, approve));
    } else {
      const when = r.reviewedAt ? fmtDate.format(new Date(r.reviewedAt)) : '';
      card.append(el('p', { class: 'note' },
        `${r.status === 'approved' ? 'Aprovada' : 'Recusada'} por ${r.reviewedBy || '—'} em ${when}`,
        r.reason ? ` · Motivo: ${r.reason}` : '',
        r.status === 'approved' && !Number.isFinite(r.latitude) ? ' · Endereço não localizado no mapa: a ONG não aparece em "ONGs perto de você".' : ''));
      if (r.status === 'approved') {
        const revoke = el('button', { type: 'button', class: 'btn danger sm' }, 'Remover aprovação');
        revoke.addEventListener('click', () => openRevoke(r));
        card.append(el('div', { class: 'row end' }, revoke));
      }
    }
    box.append(card);
  }
}

async function loadRequests() {
  try {
    ({ requests } = await api('/admin/solicitacoes'));
    render();
  } catch (err) { toast(err.message); }
}

const emailNote = (mail) => (mail?.sent ? 'E-mail enviado para a ONG.' : mail?.error ? `Mas o e-mail falhou: ${mail.error}` : 'SMTP não configurado: o e-mail foi salvo em data/emails/.');

async function approveRequest(r, ...buttons) {
  if (!confirm(`Aprovar o cadastro de "${r.name}"? A ONG recebe um e-mail de confirmação.`)) return;
  buttons.forEach((b) => { b.disabled = true; });
  buttons[0].textContent = 'Aprovando…';
  try {
    const res = await api(`/admin/solicitacoes/${r.id}/aprovar`, { method: 'POST' });
    toast(`${r.name} aprovada. ${emailNote(res.email)}`);
    await loadRequests();
  } catch (err) {
    toast(err.message);
    buttons.forEach((b) => { b.disabled = false; });
    buttons[0].textContent = 'Aprovar e enviar e-mail';
  }
}

let dialogAction = 'recusar';

function openReject(r) {
  rejectingId = r.id;
  dialogAction = 'recusar';
  $('#reject-title').textContent = `Recusar cadastro de ${r.name}`;
  $('#reject-help').textContent = 'O motivo vai no e-mail para a ONG, para ela poder corrigir e enviar de novo.';
  $('#reject-submit').textContent = 'Recusar e avisar a ONG';
  $('#reject-form').reset();
  $('#reject-dialog').showModal();
}

function openRevoke(r) {
  rejectingId = r.id;
  dialogAction = 'remover-aprovacao';
  $('#reject-title').textContent = `Remover aprovação de ${r.name}`;
  $('#reject-help').textContent = 'O acesso da ONG ao painel será suspenso imediatamente, seus pets serão ocultados do site e ela receberá um e-mail com o motivo.';
  $('#reject-submit').textContent = 'Remover aprovação e avisar';
  $('#reject-form').reset();
  $('#reject-dialog').showModal();
}

async function loadAdmins() {
  try {
    const { admins } = await api('/admin/admins');
    $('#admin-list').replaceChildren(...admins.map((a) => el('li', {}, a.name, el('span', {}, a.email))));
  } catch (err) { toast(err.message); }
}

// ---------- contas e senhas ----------

let target = null; // conta escolhida para trocar a senha

async function loadHelp() {
  try {
    const { requests: list } = await api('/admin/ajuda');
    $('#help-count').textContent = list.filter((r) => r.status === 'pending').length;
    const box = $('#help-list');
    box.replaceChildren();
    if (!list.length) { box.append(el('li', { class: 'muted small' }, 'Nenhum pedido.')); return; }
    for (const r of list) {
      const pending = r.status === 'pending';
      box.append(el('li', { class: 'req' },
        el('div', { class: 'req-top' },
          el('div', {}, el('div', { class: 'req-name' }, r.name), el('div', { class: 'req-date' }, fmtDate.format(new Date(r.createdAt)))),
          el('span', { class: `status ${pending ? 'pending' : 'approved'}` }, pending ? 'Pendente' : 'Resolvido')),
        el('dl', {}, field('Telefone', r.phone, `tel:${r.phone.replace(/[^\d+]/g, '')}`), field('Cidade', r.city), field('Contato', r.contact)),
        el('p', { class: 'about' }, r.details),
        pending
          ? el('div', { class: 'row end' },
            el('button', { type: 'button', class: 'btn ghost sm', onclick: () => searchFor(r.name) }, 'Buscar conta'),
            el('button', { type: 'button', class: 'btn ok sm', onclick: () => resolveHelp(r.id) }, 'Marcar como resolvido'))
          : el('p', { class: 'note' }, `Resolvido por ${r.resolvedBy || '—'}${r.resolvedAt ? ` em ${fmtDate.format(new Date(r.resolvedAt))}` : ''}`)));
    }
  } catch (err) { toast(err.message); }
}

async function resolveHelp(id) {
  try {
    await api(`/admin/ajuda/${id}/resolver`, { method: 'POST' });
    toast('Pedido marcado como resolvido.');
    loadHelp();
  } catch (err) { toast(err.message); }
}

async function searchAccounts(q) {
  const box = $('#account-list');
  box.replaceChildren();
  $('#pwd-form').hidden = true;
  target = null;
  try {
    const { accounts } = await api(`/admin/contas?q=${encodeURIComponent(q)}`);
    if (!accounts.length) { box.append(el('li', { class: 'muted small' }, 'Nenhuma conta encontrada.')); return; }
    for (const a of accounts) {
      const kind = a.kind === 'ngo' ? `ONG (${(STATUS[a.status] || a.status).toLowerCase()})` : 'Conta pessoal';
      box.append(el('li', {},
        el('button', { type: 'button', class: 'btn ghost sm', onclick: () => pickAccount(a) }, 'Escolher'),
        ` ${a.name} — ${a.email} · ${kind}${a.phone ? ` · ${a.phone}` : ''}${a.city ? ` · ${a.city}` : ''}`));
    }
  } catch (err) { toast(err.message); }
}

function searchFor(q) {
  $('#search-form').q.value = q;
  searchAccounts(q);
}

function pickAccount(a) {
  target = a;
  const form = $('#pwd-form');
  form.reset();
  showError(form, '');
  $('#pwd-target').textContent = `Nova senha para ${a.name} (${a.email})`;
  form.hidden = false;
  form.password.focus();
}

$('#search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  searchAccounts(e.currentTarget.q.value.trim());
});

$('#pwd-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget, btn = $('button[type=submit]', form);
  if (!target) return;
  if (form.password.value.length < 8) return showError(form, 'A senha precisa ter pelo menos 8 caracteres.');
  if (!confirm(`Trocar a senha de ${target.name} (${target.email})? A pessoa recebe um e-mail avisando.`)) return;
  btn.disabled = true; showError(form, '');
  try {
    const res = await api('/admin/contas/senha', { body: { kind: target.kind, id: target.id, password: form.password.value } });
    form.hidden = true;
    toast(`Senha trocada. ${res.email?.sent ? 'A pessoa recebeu um e-mail avisando.' : res.email?.error ? `Mas o aviso por e-mail falhou: ${res.email.error}` : 'SMTP não configurado: o aviso foi salvo em data/emails/.'}`);
    target = null;
  } catch (err) { showError(form, err.message); } finally { btn.disabled = false; }
});

// ---------- acessar plataformas ----------

async function loadOngs() {
  const box = $('#atuar'), select = $('#atuar-select');
  showError(box, '');
  try {
    const { ongs } = await api('/admin/ongs-aprovadas');
    select.replaceChildren(
      el('option', { value: '' }, 'Escolha uma ONG'),
      ...ongs.map((o) => el('option', { value: o.id }, o.city ? `${o.name} — ${o.city}` : o.name)));
    $('#atuar-vazio').hidden = ongs.length > 0;
    $('#atuar-ong').hidden = ongs.length === 0;
    $('#atuar-ong-btn').disabled = true;
  } catch (err) { showError(box, err.message); }
}

async function atuarComoPessoa() {
  const btn = $('#atuar-pessoa');
  btn.disabled = true; showError($('#atuar'), '');
  try {
    const { redirect } = await api('/admin/atuar/pessoa', { method: 'POST' });
    window.location.href = redirect || '/';
  } catch (err) {
    showError($('#atuar'), err.message);
    btn.disabled = false;
  }
}

async function atuarComoOng() {
  const btn = $('#atuar-ong-btn');
  const ngoId = $('#atuar-select').value;
  if (!ngoId) return;
  btn.disabled = true; showError($('#atuar'), '');
  try {
    const { redirect } = await api('/admin/atuar/ong', { body: { ngoId } });
    window.location.href = redirect || '/ong.html';
  } catch (err) {
    showError($('#atuar'), err.message);
    btn.disabled = !$('#atuar-select').value;
  }
}

// ---------- eventos ----------

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget, btn = $('button[type=submit]', form);
  const data = Object.fromEntries(new FormData(form));
  if (!data.email || !data.password) return showError(form, 'Informe e-mail e senha.');
  btn.disabled = true; btn.textContent = 'Entrando…'; showError(form, '');
  try {
    const { admin } = await api('/admin/login', { body: data });
    form.reset();
    showPanel(admin);
  } catch (err) {
    showError(form, err.message);
  } finally {
    btn.disabled = false; btn.textContent = 'Entrar';
  }
});

$('#logout').addEventListener('click', async () => {
  await api('/admin/logout', { method: 'POST' }).catch(() => {});
  showLogin();
});

document.querySelectorAll('[role=tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    filter = tab.dataset.filter;
    document.querySelectorAll('[role=tab]').forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    render();
  });
});

$('#reject-cancel').addEventListener('click', () => $('#reject-dialog').close());
$('#reject-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('button[type=submit]', e.currentTarget);
  btn.disabled = true;
  try {
    const res = await api(`/admin/solicitacoes/${rejectingId}/${dialogAction}`, { body: { reason: e.currentTarget.reason.value } });
    $('#reject-dialog').close();
    toast(`${dialogAction === 'remover-aprovacao' ? 'Aprovação removida' : 'Cadastro recusado'}. ${emailNote(res.email)}`);
    await loadRequests();
  } catch (err) { toast(err.message); } finally { btn.disabled = false; }
});

$('#admin-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget, btn = $('button[type=submit]', form);
  btn.disabled = true; showError(form, '');
  try {
    const { admin } = await api('/admin/admins', { body: Object.fromEntries(new FormData(form)) });
    form.reset();
    toast(`Administrador ${admin.email} cadastrado.`);
    loadAdmins();
  } catch (err) { showError(form, err.message); } finally { btn.disabled = false; }
});

$('#atuar-pessoa').addEventListener('click', atuarComoPessoa);
$('#atuar-select').addEventListener('change', (e) => { $('#atuar-ong-btn').disabled = !e.currentTarget.value; });
$('#atuar-ong-btn').addEventListener('click', atuarComoOng);

api('/admin/me').then(({ admin }) => (admin ? showPanel(admin) : showLogin())).catch(() => showLogin());

// Mostrar / ocultar senha
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.pwd-eye');
  if (!btn) return;
  const input = btn.closest('.pwd-wrap').querySelector('input');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
  btn.querySelector('.material-symbols-outlined').textContent = show ? 'visibility_off' : 'visibility';
});

// Esqueci minha senha
$('#admin-forgot')?.addEventListener('click', (e) => {
  e.preventDefault();
  const form = $('#forgot-form');
  form.reset();
  form.email.value = $('#login-form [name=email]').value || '';
  showError(form, '');
  $('#forgot-ok').hidden = true;
  $('button[type=submit]', form).disabled = false;
  $('#forgot-dialog').showModal();
});
$('#forgot-cancel')?.addEventListener('click', () => $('#forgot-dialog').close());
$('#forgot-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget, btn = $('button[type=submit]', form), ok = $('#forgot-ok');
  showError(form, ''); ok.hidden = true; btn.disabled = true; btn.textContent = 'Enviando…';
  try {
    const res = await fetch('/api/senha/esqueci', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.email.value, tipo: 'admin' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    ok.textContent = data.message;
    ok.hidden = false;
  } catch (err) { showError(form, err.message); btn.disabled = false; }
  finally { btn.textContent = 'Enviar link'; }
});
