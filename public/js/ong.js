// Painel da ONG: pets, pedidos de adoção, denúncias e doações.
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const fmtDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const fmtDay = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
const fmtMonth = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });
const brl = (cents) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const brlShort = (cents) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const fmtAge = (m) => (m < 12 ? `${m} ${m === 1 ? 'mês' : 'meses'}` : `${Math.floor(m / 12)} ${Math.floor(m / 12) === 1 ? 'ano' : 'anos'}`);

const PET_STATUS = { available: ['Disponível', 'approved'], adopted: ['Adotado', 'pending'], hidden: ['Oculto', 'rejected'] };
const REQ_STATUS = { pending: 'Pendente', approved: 'Aprovado', rejected: 'Recusado', withdrawn: 'Adotante desistiu' };
const WITHDRAW_LABEL = { mudanca_planos: 'Mudança de planos', moradia: 'Moradia não permite', financeiro: 'Questões financeiras', saude: 'Saúde / alergia', familia: 'Família não concordou', adaptacao: 'O pet não se adaptou', outro: 'Outro motivo' };
const REP_STATUS = { pending: 'Pendente', accepted: 'Aceita', rejected: 'Recusada' };
const REP_TYPES = { maus: 'Maus-tratos', abandono: 'Abandono', preso: 'Preso ou acorrentado', fome: 'Sem água ou comida', ferido: 'Animal ferido', atropelado: 'Atropelado', doente: 'Doente sem tratamento', envenenado: 'Envenenamento', intemperie: 'Exposto a sol ou chuva', acumulo: 'Acúmulo de animais', rinha: 'Rinha ou briga', venda: 'Venda ou criação irregular', outro: 'Outro' };
const METHODS = { pix: 'PIX', card: 'Cartão', boleto: 'Boleto' };
const DON_STATUS = { confirmed: 'Confirmada', pending: 'Aguardando', canceled: 'Cancelada' };

const state = { tab: 'pets', pets: [], requests: [], reports: [], reqFilter: 'pending', repFilter: 'pending', editing: null, photo: null };

async function api(path, options = {}) {
  const res = await fetch(`/api/ongs${path}`, {
    method: options.method || (options.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : options.method && options.method !== 'GET' ? '{}' : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') { showLogin(); throw new Error(data.error || 'Sessão expirada.'); }
  if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
  return data;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4000);
}

function showError(form, msg) {
  const e = $('.error', form);
  e.textContent = msg;
  e.hidden = !msg;
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}
const empty = (text) => el('div', { class: 'empty' }, text);
const field = (label, value, href) => (value ? [el('dt', {}, label), el('dd', {}, href ? el('a', { href }, value) : value)] : null);

// ---------- sessão ----------

function showLogin() {
  $('#panel-view').hidden = true;
  $('#who').hidden = true;
  $('#login-view').hidden = false;
  $('#login-form [name=email]').focus();
}

function showPanel(ngo) {
  $('#login-view').hidden = true;
  $('#panel-view').hidden = false;
  $('#who').hidden = false;
  $('#who-name').textContent = ngo.name;
  $('#ngo-title').textContent = ngo.name;
  document.title = `${ngo.name} — Painel da ONG`;
  loadSummary();
  openTab(location.hash.slice(1) || 'pets');
}

async function loadSummary() {
  try {
    const s = await api('/painel/resumo');
    for (const [k, v] of Object.entries(s)) {
      const node = $(`[data-stat="${k}"]`);
      if (node) node.textContent = k.endsWith('Cents') ? brl(v) : v;
    }
    $('[data-count="pedidos"]').textContent = s.requestsPending;
    $('[data-count="denuncias"]').textContent = s.reportsPending;
  } catch (err) { toast(err.message); }
}

function openTab(tab) {
  if (!['pets', 'pedidos', 'denuncias', 'doacoes'].includes(tab)) tab = 'pets';
  state.tab = tab;
  $$('[role=tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === tab)));
  $$('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  history.replaceState(null, '', `#${tab}`);
  ({ pets: loadPets, pedidos: loadRequests, denuncias: loadReports, doacoes: loadDonations })[tab]();
}

// ---------- pets ----------

async function loadPets() {
  try { ({ pets: state.pets } = await api('/painel/pets')); renderPets(); } catch (err) { toast(err.message); }
}

function renderPets() {
  const box = $('#pets-list');
  box.replaceChildren();
  if (!state.pets.length) { box.append(empty('Nenhum pet cadastrado ainda. Clique em "Cadastrar pet" para começar.')); return; }
  for (const p of state.pets) {
    const [label, tone] = PET_STATUS[p.status];
    box.append(el('article', { class: 'pet', 'aria-label': p.name },
      el('img', { src: p.photoUrl, alt: p.name, loading: 'lazy', width: 300, height: 170 }),
      el('div', { class: 'pet-body' },
        el('div', { class: 'pet-name' }, p.name, el('span', { class: `status ${tone}` }, label)),
        el('div', { class: 'pet-meta' }, [p.species, p.breed, fmtAge(p.ageMonths), p.sex, p.size].filter(Boolean).join(' · ')),
        el('div', { class: 'row' },
          el('button', { type: 'button', class: 'btn ghost sm', onclick: () => openPetForm(p) }, 'Editar'),
          el('button', { type: 'button', class: 'btn danger sm', onclick: () => deletePet(p) }, 'Excluir')))));
  }
}

function openPetForm(pet = null) {
  const form = $('#pet-form');
  form.reset();
  showError(form, '');
  state.editing = pet;
  state.photo = null;
  $('#pet-title').textContent = pet ? `Editar ${pet.name}` : 'Cadastrar pet';
  const preview = $('#pet-preview');
  preview.hidden = !pet;
  if (pet) {
    preview.src = pet.photoUrl;
    preview.alt = `Foto atual de ${pet.name}`;
    for (const k of ['name', 'species', 'breed', 'ageMonths', 'sex', 'size', 'description', 'status']) form[k].value = pet[k] ?? '';
    for (const k of ['vaccinated', 'neutered', 'dewormed']) form[k].checked = !!pet[k];
  }
  $('#pet-dialog').showModal();
  form.name.focus();
}

// Reduz a foto no navegador (lado maior até 1200px, JPEG) para enviar rápido e caber no limite de 2 MB.
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Escolha uma foto em JPG, PNG ou WEBP.'));
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('Não foi possível ler esta imagem.'));
    img.src = URL.createObjectURL(file);
  });
}

$('#pet-form [name=photo]').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    state.photo = await shrinkPhoto(file);
    const preview = $('#pet-preview');
    preview.src = state.photo;
    preview.alt = 'Foto escolhida';
    preview.hidden = false;
    showError($('#pet-form'), '');
  } catch (err) { showError($('#pet-form'), err.message); }
});

$('#pet-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget, btn = $('button[type=submit]', form);
  const body = {
    name: form.name.value, species: form.species.value, breed: form.breed.value, ageMonths: form.ageMonths.value,
    sex: form.sex.value, size: form.size.value, description: form.description.value, status: form.status.value,
    vaccinated: form.vaccinated.checked, neutered: form.neutered.checked, dewormed: form.dewormed.checked,
    ...(state.photo ? { photo: state.photo } : {}),
  };
  if (!state.editing && !state.photo) return showError(form, 'Escolha uma foto do pet.');
  btn.disabled = true; btn.textContent = 'Salvando…'; showError(form, '');
  try {
    const editing = state.editing;
    await api(editing ? `/painel/pets/${editing.id}` : '/painel/pets', { method: editing ? 'PUT' : 'POST', body });
    $('#pet-dialog').close();
    toast(editing ? 'Pet atualizado.' : 'Pet cadastrado e publicado no site.');
    loadPets(); loadSummary();
  } catch (err) { showError(form, err.message); } finally { btn.disabled = false; btn.textContent = 'Salvar pet'; }
});

async function deletePet(p) {
  if (!confirm(`Excluir ${p.name}? Os pedidos de adoção deste pet também serão apagados.`)) return;
  try { await api(`/painel/pets/${p.id}`, { method: 'DELETE' }); toast(`${p.name} foi excluído.`); loadPets(); loadSummary(); } catch (err) { toast(err.message); }
}

$('#new-pet').addEventListener('click', () => openPetForm());

// ---------- aprovar / recusar com observação ----------

function askNote({ title, help, label, submit, danger }) {
  return new Promise((resolve) => {
    const dlg = $('#note-dialog'), form = $('#note-form');
    form.reset();
    $('#note-title').textContent = title;
    $('#note-help').textContent = help;
    $('#note-label').textContent = label;
    const btn = $('#note-submit');
    btn.textContent = submit;
    btn.className = `btn ${danger ? 'danger' : 'ok'}`;
    const done = (value) => { form.onsubmit = null; dlg.onclose = null; dlg.close(); resolve(value); };
    form.onsubmit = (e) => { e.preventDefault(); done(form.note.value); };
    dlg.onclose = () => resolve(null);
    dlg.showModal();
  });
}

function filterButtons(groupSel, key, render) {
  $$(`${groupSel} [data-filter]`).forEach((b) => b.addEventListener('click', () => {
    state[key] = b.dataset.filter;
    $$(`${groupSel} [data-filter]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    render();
  }));
}

// ---------- pedidos de adoção ----------

async function loadRequests() {
  try { ({ requests: state.requests } = await api('/painel/pedidos')); renderRequests(); } catch (err) { toast(err.message); }
}

function renderRequests() {
  const box = $('#requests-list');
  box.replaceChildren();
  const list = state.requests.filter((r) => r.status === state.reqFilter);
  if (!list.length) { box.append(empty({ pending: 'Nenhum pedido de adoção aguardando análise.', approved: 'Nenhum pedido aprovado ainda.', rejected: 'Nenhum pedido recusado.', withdrawn: 'Nenhum adotante desistiu.' }[state.reqFilter])); return; }
  for (const r of list) {
    const petName = r.pet?.name || 'Pet removido';
    const card = el('article', { class: 'req', 'aria-label': `Pedido de ${r.adopterName}` },
      el('div', { class: 'req-top' },
        el('div', {},
          el('div', { class: 'req-name' }, `${r.adopterName} quer adotar ${petName}`),
          el('div', { class: 'req-date' }, `Enviado em ${fmtDate.format(new Date(r.createdAt))}`)),
        el('span', { class: `status ${r.status}` }, REQ_STATUS[r.status])),
      el('dl', {},
        field('E-mail', r.adopterEmail, `mailto:${r.adopterEmail}`),
        field('Telefone', r.adopterPhone, `tel:${r.adopterPhone.replace(/\D/g, '')}`)),
      r.message ? el('p', { class: 'about' }, r.message) : null);
    if (r.status === 'pending') {
      card.append(el('div', { class: 'row end' },
        el('button', { type: 'button', class: 'btn danger', onclick: () => reviewRequest(r, 'recusar') }, 'Recusar'),
        el('button', { type: 'button', class: 'btn ok', onclick: () => reviewRequest(r, 'aprovar') }, 'Aprovar adoção')));
    } else if (r.status === 'withdrawn') {
      const [key, ...rest] = String(r.withdrawReason || '').split(': ');
      const motivo = [WITHDRAW_LABEL[key] || key, rest.join(': ')].filter(Boolean).join(' — ');
      const quando = r.withdrawStage === 'approved' ? 'depois da aprovação — combine a devolução do pet' : 'antes da sua análise';
      card.append(el('p', { class: 'note' }, `Desistiu ${quando} em ${fmtDate.format(new Date(r.withdrawnAt))}.${motivo ? ` Motivo: ${motivo}` : ''}`));
    } else if (r.note) card.append(el('p', { class: 'note' }, `Observação: ${r.note}`));
    box.append(card);
  }
}

async function reviewRequest(r, action) {
  const approve = action === 'aprovar';
  const petName = r.pet?.name || 'o pet';
  const note = await askNote({
    title: approve ? `Aprovar a adoção de ${petName}` : `Recusar o pedido de ${r.adopterName}`,
    help: approve ? `${r.adopterName} recebe um e-mail com o contato da ONG. ${petName} sai da vitrine e os outros pedidos dele são recusados automaticamente.` : `${r.adopterName} recebe um e-mail avisando.`,
    label: approve ? 'Mensagem para o adotante (opcional)' : 'Motivo (opcional)',
    submit: approve ? 'Aprovar e avisar' : 'Recusar e avisar', danger: !approve,
  });
  if (note === null) return;
  try {
    await api(`/painel/pedidos/${r.id}/${action}`, { body: { note } });
    toast(approve ? `Adoção de ${petName} aprovada.` : 'Pedido recusado.');
    loadRequests(); loadSummary();
  } catch (err) { toast(err.message); }
}

// ---------- denúncias ----------

async function loadReports() {
  try { ({ reports: state.reports } = await api('/painel/denuncias')); renderReports(); } catch (err) { toast(err.message); }
}

function renderReports() {
  const box = $('#reports-list');
  box.replaceChildren();
  const list = state.reports.filter((r) => r.status === state.repFilter);
  if (!list.length) { box.append(empty({ pending: 'Nenhuma denúncia aguardando análise.', accepted: 'Nenhuma denúncia aceita.', rejected: 'Nenhuma denúncia recusada.' }[state.repFilter])); return; }
  for (const r of list) {
    const card = el('article', { class: 'req', 'aria-label': `Denúncia ${r.protocol}` },
      el('div', { class: 'req-top' },
        el('div', {},
          el('div', { class: 'req-name' }, `${r.type.split(',').map((t) => REP_TYPES[t] || 'Outro').join(', ')}${r.species ? ` · ${r.species}` : ''}`),
          el('div', { class: 'req-date' }, `${r.protocol} · recebida em ${fmtDate.format(new Date(r.createdAt))}`)),
        el('span', { class: `status ${r.status}` }, REP_STATUS[r.status])),
      el('dl', {},
        field('Local', r.place, `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.place)}`),
        field('Quando', r.whenText),
        field('Denunciante', r.anonymous ? 'Anônimo' : r.contact)),
      el('p', { class: 'about' }, r.description));
    if (r.status === 'pending') {
      card.append(el('div', { class: 'row end' },
        el('button', { type: 'button', class: 'btn danger', onclick: () => reviewReport(r, 'recusar') }, 'Recusar'),
        el('button', { type: 'button', class: 'btn ok', onclick: () => reviewReport(r, 'aceitar') }, 'Aceitar e atender')));
    } else if (r.note) card.append(el('p', { class: 'note' }, `Observação: ${r.note}`));
    box.append(card);
  }
}

async function reviewReport(r, action) {
  const accept = action === 'aceitar';
  const note = await askNote({
    title: accept ? `Aceitar a denúncia ${r.protocol}` : `Recusar a denúncia ${r.protocol}`,
    help: accept ? 'Sua ONG assume o acompanhamento do caso.' : 'Use quando a denúncia for falsa, fora da sua área ou já resolvida.',
    label: accept ? 'Observação (opcional)' : 'Motivo (opcional)',
    submit: accept ? 'Aceitar denúncia' : 'Recusar denúncia', danger: !accept,
  });
  if (note === null) return;
  try {
    const res = await api(`/painel/denuncias/${r.id}/${action}`, { body: { note } });
    toast(`Denúncia ${accept ? 'aceita' : 'recusada'}.${res.email?.sent ? ' O denunciante foi avisado por e-mail.' : ''}`);
    loadReports(); loadSummary();
  } catch (err) { toast(err.message); }
}

// ---------- doações ----------

async function loadDonations() {
  try {
    const d = await api('/painel/doacoes');
    $('#don-total').textContent = brl(d.totalCents);
    $('#don-month').textContent = brl(d.monthCents);
    $('#don-count').textContent = d.count;
    $('#don-avg').textContent = brl(d.averageCents);
    const pending = $('#don-pending');
    pending.hidden = !d.pendingCents;
    pending.textContent = `${brl(d.pendingCents)} em boletos aguardando pagamento (entram no total quando forem pagos).`;

    const max = Math.max(...d.byMonth.map((m) => m.cents), 1);
    const chart = $('#don-chart');
    chart.setAttribute('aria-label', `Doações por mês: ${d.byMonth.map((m) => `${fmtMonth.format(new Date(`${m.month}-01T00:00:00Z`))} ${brl(m.cents)}`).join(', ')}`);
    chart.replaceChildren(...d.byMonth.map((m) => el('div', { class: 'bar', 'aria-hidden': 'true' },
      el('span', { class: 'bar-value' }, m.cents ? brlShort(m.cents) : '–'),
      el('span', { class: 'bar-fill', style: `height:${Math.round((m.cents / max) * 100)}%` }),
      el('span', { class: 'bar-label' }, fmtMonth.format(new Date(`${m.month}-01T00:00:00Z`)).replace('.', '')))));

    $('#don-methods').replaceChildren(...d.byMethod.map((m) => el('li', {}, el('strong', {}, brl(m.cents)), METHODS[m.method], el('span', {}, `${m.count} ${m.count === 1 ? 'doação' : 'doações'}`))));

    const rows = $('#don-rows');
    rows.replaceChildren(...d.donations.map((x) => el('tr', {},
      el('td', {}, fmtDay.format(new Date(x.createdAt))),
      el('td', {}, x.donorName || 'Anônimo'),
      el('td', {}, METHODS[x.method]),
      el('td', {}, el('span', { class: `status ${x.status === 'confirmed' ? 'approved' : x.status === 'pending' ? 'pending' : 'rejected'}` }, DON_STATUS[x.status])),
      el('td', { class: 'num' }, brl(x.amountCents)))));
    if (!d.donations.length) rows.append(el('tr', {}, el('td', { colspan: 5, class: 'note' }, 'Nenhuma doação recebida ainda.')));
  } catch (err) { toast(err.message); }
}

// ---------- eventos ----------

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget, btn = $('button[type=submit]', form);
  const data = Object.fromEntries(new FormData(form));
  if (!data.email || !data.password) return showError(form, 'Informe e-mail e senha.');
  btn.disabled = true; btn.textContent = 'Entrando…'; showError(form, '');
  try {
    const { ngo, notNgo } = await api('/login', { body: data });
    // notNgo cobre e-mail sem ONG e senha da conta pessoal; a mensagem não diz qual, para não revelar se o e-mail tem ONG.
    if (notNgo) {
      showError(form, 'Este e-mail e esta senha não são de uma ONG aprovada. Se a conta for pessoal, entre pela ');
      $('.error', form).append(el('a', { href: '/' }, 'página inicial'), '. Se for da sua ONG, confira a senha.');
      return;
    }
    form.reset();
    showPanel(ngo);
  } catch (err) {
    showError(form, err.message);
  } finally { btn.disabled = false; btn.textContent = 'Entrar'; }
});

$('#logout').addEventListener('click', async () => { await api('/logout', { method: 'POST' }).catch(() => {}); showLogin(); });
$$('[role=tab]').forEach((t) => t.addEventListener('click', () => openTab(t.dataset.tab)));
$$('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
filterButtons('[data-panel=pedidos]', 'reqFilter', renderRequests);
filterButtons('[data-panel=denuncias]', 'repFilter', renderReports);

api('/me').then(({ ngo }) => (ngo ? showPanel(ngo) : showLogin())).catch(() => showLogin());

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
$('#ong-forgot')?.addEventListener('click', (e) => {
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
      body: JSON.stringify({ email: form.email.value, tipo: 'ngo' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    ok.textContent = data.message;
    ok.hidden = false;
  } catch (err) { showError(form, err.message); btn.disabled = false; }
  finally { btn.textContent = 'Enviar link'; }
});
