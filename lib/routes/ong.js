// Área da ONG: cadastro (com aprovação do admin), login e o painel em /ong.html para gerenciar
// pets, denúncias, pedidos de adoção e acompanhar as doações recebidas.
const express = require('express');
const store = require('../store');
const credentials = require('../credentials');
const { startSession, endSession, currentUser, requireNgo } = require('../auth');
const { sendTemplate } = require('../mail');
const { EMAIL_RE, UUID_RE, clean, formatPhone, listProblems, wrap, rateLimiter, loginFailures, avisoEmailExistente, siteUrl } = require('../util');
const { savePhoto, removePhoto, UploadError } = require('../uploads');

const router = express.Router();
// Cadastro grava e envia e-mail sem login: conta toda tentativa, antes de gravar.
const signups = rateLimiter(10, 60 * 60 * 1000);
const limitSignups = (req, res, next) => {
  if (signups.blocked(req)) return res.status(429).json({ error: 'Muitos cadastros seguidos. Aguarde e tente de novo.' });
  signups.hit(req);
  next();
};

const SPECIES = ['Cachorro', 'Gato', 'Coelho', 'Ave', 'Outro'];
const SIZES = ['Pequeno', 'Médio', 'Grande'];
const SEXES = ['Macho', 'Fêmea'];
const PET_STATUS = ['available', 'adopted', 'hidden'];

const publicNgo = (n) => ({ id: n.id, name: n.name, email: n.email, phone: n.phone, city: n.city, address: n.address, cnpj: n.cnpj });

router.param('id', (req, res, next, id) => (UUID_RE.test(id) ? next() : res.status(404).json({ error: 'Não encontrado.' })));

// ---------- cadastro e login ----------

router.post('/cadastro', limitSignups, wrap(async (req, res) => {
  const b = req.body || {};
  const data = {
    name: clean(b.name, 120), email: clean(b.email, 160).toLowerCase(), phone: formatPhone(b.phone),
    cnpj: clean(b.cnpj, 20).replace(/\D/g, ''), city: clean(b.city, 80), address: clean(b.address, 200), about: clean(b.about, 600),
  };
  const password = String(b.password || '');
  const problems = [
    data.name.length < 3 && 'o nome da ONG',
    !EMAIL_RE.test(data.email) && 'um e-mail válido',
    password.length < 8 && 'uma senha com 8 caracteres ou mais',
    !data.phone && 'um telefone no formato (XX)XXXXX-XXXX',
    data.city.length < 2 && 'a cidade',
    data.cnpj && data.cnpj.length !== 14 && 'um CNPJ com 14 dígitos (ou deixe em branco)',
  ].filter(Boolean);
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });

  // E-mail já usado (ONG aprovada ou em análise, ou conta pessoal): mesma resposta do cadastro novo, sem gravar. O dono é avisado.
  // Aviso em segundo plano (sem await, como no cadastro de pessoa) e no máximo 1 por dia por e-mail.
  const avisarExistente = (nome) => {
    if (!avisoEmailExistente.blocked(data.email)) {
      avisoEmailExistente.hit(data.email);
      (async () => { await sendTemplate('cadastroComEmailExistente', data.email, { nome }, siteUrl(req)); })()
        .catch((err) => console.error('[ong] aviso de e-mail existente falhou:', err.message));
    }
    return res.status(201).json({ ok: true, status: 'pending' });
  };
  const [existing] = await store.table('ngo_requests').select({ email: data.email, status: { neq: 'rejected' } }, { columns: ['name'] });
  if (existing) return avisarExistente(existing.name);
  const [dupUser] = await store.table('users').select({ email: data.email }, { columns: ['name'] });
  if (dupUser) return avisarExistente(dupUser.name);
  try {
    // ONG recusada que tenta de novo já tem usuário no Supabase Auth: ele é trocado por um novo, que exige confirmar o e-mail.
    const [old] = await store.table('ngo_requests').select({ email: data.email, status: 'rejected', authUserId: { neq: null } }, { columns: ['authUserId'], order: 'createdAt.desc', limit: 1 });
    // Só a recusa mais recente tem o id ainda vivo no Auth (cada recadastro troca o anterior).
    const cred = await credentials.newCredentials(data.email, password, { replaceAuthId: old?.authUserId });
    await store.table('ngo_requests').insert({ ...data, status: 'pending', ...cred });
  } catch (err) {
    if (err instanceof credentials.AuthEmailTaken) return avisarExistente(data.name);
    if (err instanceof store.DuplicateError) return res.status(201).json({ ok: true, status: 'pending' });
    throw err;
  }

  // E-mails em segundo plano: o tempo de resposta não pode diferir do ramo de e-mail já usado.
  (async () => {
    await sendTemplate('ongCadastroRecebido', data.email, { nome: data.name });
    const admins = (await store.table('admins').select({}, { columns: ['email'] })).map((a) => a.email);
    await sendTemplate('adminNovaOng', admins.join(', '), { nome: data.name, email: data.email, cidade: data.city }, `${siteUrl(req)}/admin.html`);
  })().catch((err) => console.error('[ong] e-mails do cadastro falharam:', err.message));

  res.status(201).json({ ok: true, status: 'pending' });
}));

// Só entra depois de aprovada. Responde 200 { notNgo: true } só quando a senha é a da conta pessoal deste
// e-mail (o site segue com /api/conta/login). Qualquer outra senha errada, seja o e-mail de ONG ou não,
// responde o mesmo 401 e conta no limite compartilhado com o login da conta pessoal.
router.post('/login', wrap(async (req, res) => {
  if (loginFailures.blocked(req)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  const email = clean(req.body?.email, 160).toLowerCase();
  const list = await store.table('ngo_requests').select({ email }, { order: 'createdAt.asc' });
  const r = list.find((x) => x.status === 'approved') || list.find((x) => x.status === 'pending') || list[list.length - 1];
  const password = String(req.body?.password || '');
  const ngoResult = await credentials.checkLogin('ngo_requests', r, password);
  // O mesmo e-mail pode ter conta pessoal (dado antigo): se a senha é a da conta pessoal, o site segue para
  // ela (/api/conta/login, que também avisa se falta confirmar o e-mail). Só ONG aprovada com a senha certa passa na frente.
  if (!(ngoResult === 'ok' && r.status === 'approved')) {
    const [user] = await store.table('users').select({ email });
    if (user && (await credentials.checkLogin('users', user, password)) !== 'bad') return res.json({ notNgo: true });
  }
  if (ngoResult === 'bad') {
    loginFailures.hit(req);
    return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  }
  if (ngoResult === 'unconfirmed') return res.status(403).json({ unconfirmed: true, error: 'Confirme o e-mail da ONG pelo link que enviamos antes de entrar.' });
  if (r.status === 'pending') return res.status(403).json({ status: 'pending', error: 'Seu cadastro ainda está em análise. Você receberá um e-mail quando for liberado.' });
  if (r.status === 'rejected') return res.status(403).json({ status: 'rejected', error: `Seu cadastro não foi aprovado${r.reason ? `: ${r.reason}` : '.'}` });
  await startSession('ngo', req, res, r.id);
  res.json({ ok: true, ngo: publicNgo(r) });
}));

router.post('/logout', wrap(async (req, res) => {
  await endSession('ngo', req, res);
  res.json({ ok: true });
}));

router.get('/me', wrap(async (req, res) => {
  const ngo = await currentUser('ngo', req);
  res.json({ ngo: ngo && ngo.status === 'approved' ? publicNgo(ngo) : null });
}));

// ---------- painel: resumo ----------

router.get('/painel/resumo', requireNgo, wrap(async (req, res) => {
  const id = req.ngo.id;
  const [pets, reports, requests, donations] = await Promise.all([
    store.table('pets').select({ ngoId: id }, { columns: ['status'] }),
    store.table('reports').select({ ngoId: id, status: 'pending' }, { columns: ['id'] }),
    store.table('adoption_requests').select({ ngoId: id, status: 'pending' }, { columns: ['id'] }),
    store.table('donations').select({ ngoId: id, status: 'confirmed' }, { columns: ['amountCents'] }),
  ]);
  res.json({
    petsAvailable: pets.filter((p) => p.status === 'available').length,
    petsAdopted: pets.filter((p) => p.status === 'adopted').length,
    reportsPending: reports.length,
    requestsPending: requests.length,
    donationsCents: donations.reduce((a, d) => a + d.amountCents, 0),
  });
}));

// ---------- painel: pets ----------

function readPet(body, partial = false) {
  const b = body || {};
  const pet = {
    name: clean(b.name, 60), species: clean(b.species, 20), breed: clean(b.breed, 80), sex: clean(b.sex, 10), size: clean(b.size, 10),
    ageMonths: Number.parseInt(b.ageMonths, 10), description: clean(b.description, 1200),
    vaccinated: !!b.vaccinated, neutered: !!b.neutered, dewormed: !!b.dewormed,
  };
  const problems = [
    pet.name.length < 2 && 'o nome do pet',
    !SPECIES.includes(pet.species) && 'a espécie',
    !SEXES.includes(pet.sex) && 'o sexo',
    !SIZES.includes(pet.size) && 'o porte',
    !(pet.ageMonths >= 0 && pet.ageMonths <= 360) && 'a idade em meses (0 a 360)',
  ].filter(Boolean);
  if (b.status !== undefined) {
    if (!PET_STATUS.includes(b.status)) problems.push('um status válido');
    else pet.status = b.status;
  }
  return { pet, problems: partial ? [] : problems };
}

router.get('/painel/pets', requireNgo, wrap(async (req, res) => {
  res.json({ pets: await store.table('pets').select({ ngoId: req.ngo.id }, { order: 'createdAt.desc' }) });
}));

router.post('/painel/pets', requireNgo, wrap(async (req, res) => {
  const { pet, problems } = readPet(req.body);
  if (!req.body?.photo) problems.push('uma foto');
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });
  let photoUrl;
  try { photoUrl = await savePhoto(req.body.photo); } catch (err) {
    if (err instanceof UploadError) return res.status(400).json({ error: err.message });
    throw err;
  }
  const created = await store.table('pets').insert({ ...pet, status: pet.status || 'available', photoUrl, ngoId: req.ngo.id });
  res.status(201).json({ pet: created });
}));

router.put('/painel/pets/:id', requireNgo, wrap(async (req, res) => {
  const [current] = await store.table('pets').select({ id: req.params.id, ngoId: req.ngo.id });
  if (!current) return res.status(404).json({ error: 'Pet não encontrado.' });
  const { pet, problems } = readPet(req.body);
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });
  let photoUrl;
  if (req.body?.photo) {
    try { photoUrl = await savePhoto(req.body.photo); } catch (err) {
      if (err instanceof UploadError) return res.status(400).json({ error: err.message });
      throw err;
    }
  }
  const [updated] = await store.table('pets').update({ id: current.id, ngoId: req.ngo.id }, { ...pet, ...(photoUrl ? { photoUrl } : {}), updatedAt: new Date().toISOString() });
  if (photoUrl) removePhoto(current.photoUrl);
  res.json({ pet: updated });
}));

router.delete('/painel/pets/:id', requireNgo, wrap(async (req, res) => {
  // Apagar o pet apagaria em cascata os pedidos de adoção (histórico de quem adotou).
  const [hasRequest] = await store.table('adoption_requests').select({ petId: req.params.id, ngoId: req.ngo.id }, { columns: ['id'], limit: 1 });
  if (hasRequest) return res.status(409).json({ error: 'Este pet tem pedidos de adoção. Mude o status para "Oculto" em vez de excluir.' });
  const [removed] = await store.table('pets').remove({ id: req.params.id, ngoId: req.ngo.id });
  if (!removed) return res.status(404).json({ error: 'Pet não encontrado.' });
  removePhoto(removed.photoUrl);
  res.json({ ok: true });
}));

// ---------- painel: denúncias ----------

router.get('/painel/denuncias', requireNgo, wrap(async (req, res) => {
  res.json({ reports: await store.table('reports').select({ ngoId: req.ngo.id }, { order: 'createdAt.desc' }) });
}));

// Aceitar = a ONG assume o caso; Recusar = não vai atender (com motivo). Só vale se ainda estiver pendente.
async function reviewReport(req, res, status) {
  const note = clean(req.body?.note, 400);
  const [r] = await store.table('reports').update(
    { id: req.params.id, ngoId: req.ngo.id, status: 'pending' },
    { status, note, reviewedAt: new Date().toISOString() },
  );
  if (!r) {
    const [exists] = await store.table('reports').select({ id: req.params.id, ngoId: req.ngo.id }, { columns: ['id'] });
    return res.status(exists ? 409 : 404).json({ error: exists ? 'Esta denúncia já foi analisada.' : 'Denúncia não encontrada.' });
  }
  const accepted = status === 'accepted';
  const mail = r.contact && EMAIL_RE.test(r.contact)
    ? await sendTemplate(accepted ? 'denunciaAceita' : 'denunciaRecusada', r.contact, { protocolo: r.protocol, ong: req.ngo.name, observacao: note ? `Observação da ONG: ${note}` : '' })
    : { sent: false, skipped: true };
  res.json({ report: r, email: mail });
}

router.post('/painel/denuncias/:id/aceitar', requireNgo, wrap((req, res) => reviewReport(req, res, 'accepted')));
router.post('/painel/denuncias/:id/recusar', requireNgo, wrap((req, res) => reviewReport(req, res, 'rejected')));

// ---------- painel: pedidos de adoção ----------

router.get('/painel/pedidos', requireNgo, wrap(async (req, res) => {
  const [requests, pets] = await Promise.all([
    store.table('adoption_requests').select({ ngoId: req.ngo.id }, { order: 'createdAt.desc' }),
    store.table('pets').select({ ngoId: req.ngo.id }, { columns: ['id', 'name', 'photoUrl', 'status'] }),
  ]);
  const byId = Object.fromEntries(pets.map((p) => [p.id, p]));
  res.json({ requests: requests.map((r) => ({ ...r, pet: byId[r.petId] || null })) });
}));

async function reviewAdoption(req, res, status) {
  const note = clean(req.body?.note, 400);
  const [r] = await store.table('adoption_requests').update(
    { id: req.params.id, ngoId: req.ngo.id, status: 'pending' },
    { status, note, reviewedAt: new Date().toISOString() },
  );
  if (!r) {
    const [cur] = await store.table('adoption_requests').select({ id: req.params.id, ngoId: req.ngo.id }, { columns: ['status'] });
    return res.status(cur ? 409 : 404).json({ error: !cur ? 'Pedido não encontrado.' : cur.status === 'withdrawn' ? 'O adotante desistiu deste pedido.' : 'Este pedido já foi analisado.' });
  }
  const [pet] = await store.table('pets').select({ id: r.petId, ngoId: req.ngo.id }, { columns: ['id', 'name'] });
  const petName = pet?.name || 'o pet';
  if (status === 'approved' && pet) {
    // Pet adotado: sai da vitrine e os outros pedidos pendentes dele são recusados.
    await store.table('pets').update({ id: pet.id, ngoId: req.ngo.id }, { status: 'adopted', updatedAt: new Date().toISOString() });
    const others = await store.table('adoption_requests').update(
      { petId: pet.id, ngoId: req.ngo.id, status: 'pending' },
      { status: 'rejected', note: `${petName} já foi adotado(a) por outra família.`, reviewedAt: new Date().toISOString() },
    );
    for (const o of others) {
      await sendTemplate('petJaAdotado', o.adopterEmail, { nome: o.adopterName, pet: petName }, siteUrl(req));
    }
  }
  const approved = status === 'approved';
  const mail = approved
    ? await sendTemplate('adocaoAprovada', r.adopterEmail, { nome: r.adopterName, pet: petName, ong: req.ngo.name, telefoneOng: req.ngo.phone, emailOng: req.ngo.email, mensagem: note ? `Mensagem da ONG: ${note}` : '' })
    : await sendTemplate('adocaoRecusada', r.adopterEmail, { nome: r.adopterName, pet: petName, ong: req.ngo.name, motivo: note ? `Motivo: ${note}` : '' }, siteUrl(req));
  res.json({ request: r, email: mail });
}

router.post('/painel/pedidos/:id/aprovar', requireNgo, wrap((req, res) => reviewAdoption(req, res, 'approved')));
router.post('/painel/pedidos/:id/recusar', requireNgo, wrap((req, res) => reviewAdoption(req, res, 'rejected')));

// ---------- painel: doações ----------

router.get('/painel/doacoes', requireNgo, wrap(async (req, res) => {
  const list = await store.table('donations').select({ ngoId: req.ngo.id }, { order: 'createdAt.desc' });
  const confirmed = list.filter((d) => d.status === 'confirmed');
  const sum = (arr) => arr.reduce((a, d) => a + d.amountCents, 0);
  const monthKey = (iso) => iso.slice(0, 7);
  const thisMonth = monthKey(new Date().toISOString());

  // Últimos 6 meses, inclusive os sem doação.
  const months = [];
  const d = new Date(); d.setUTCDate(1);
  for (let i = 0; i < 6; i++) { months.unshift(monthKey(d.toISOString())); d.setUTCMonth(d.getUTCMonth() - 1); }
  const byMonth = months.map((m) => ({ month: m, cents: sum(confirmed.filter((x) => monthKey(x.createdAt) === m)) }));
  const byMethod = ['pix', 'card', 'boleto'].map((m) => ({ method: m, cents: sum(confirmed.filter((x) => x.method === m)), count: confirmed.filter((x) => x.method === m).length }));

  res.json({
    totalCents: sum(confirmed),
    monthCents: sum(confirmed.filter((x) => monthKey(x.createdAt) === thisMonth)),
    pendingCents: sum(list.filter((x) => x.status === 'pending')),
    count: confirmed.length,
    averageCents: confirmed.length ? Math.round(sum(confirmed) / confirmed.length) : 0,
    byMonth, byMethod,
    donations: list.slice(0, 100).map(({ donorEmail, ...x }) => x),
  });
}));

module.exports = router;
