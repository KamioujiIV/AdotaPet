// Rotas usadas pelo site público: pets das ONGs, pedidos de adoção, denúncias, doações e busca de ONGs.
const crypto = require('crypto');
const express = require('express');
const store = require('../store');
const { sendTemplate } = require('../mail');
const { EMAIL_RE, UUID_RE, clean, formatPhone, listProblems, wrap, rateLimiter, siteUrl } = require('../util');
const { boundingBox, distanceKm, geocode } = require('../geo');
const { currentUser, requireUser } = require('../auth');

const router = express.Router();
// Evita spam: no máximo 20 envios (pedido, denúncia, doação) por IP a cada 10 minutos.
const sends = rateLimiter(20, 10 * 60 * 1000);
const limitSends = (req, res, next) => {
  if (sends.blocked(req)) return res.status(429).json({ error: 'Muitos envios seguidos. Aguarde alguns minutos.' });
  sends.hit(req);
  next();
};

const REPORT_TYPES = ['maus', 'abandono', 'preso', 'fome', 'ferido', 'atropelado', 'doente', 'envenenado', 'intemperie', 'acumulo', 'rinha', 'venda', 'outro'];
const METHODS = ['pix', 'card', 'boleto'];

async function approvedNgos(filters = {}) {
  return store.table('ngo_requests').select({ status: 'approved', ...filters }, { columns: ['id', 'name', 'email', 'phone', 'city', 'address', 'latitude', 'longitude'] });
}

// Pets disponíveis cadastrados pelas ONGs aprovadas.
router.get('/pets', wrap(async (req, res) => {
  const [pets, ngos] = await Promise.all([
    store.table('pets').select({ status: 'available' }, { order: 'createdAt.desc', limit: 200 }),
    approvedNgos(),
  ]);
  const byId = Object.fromEntries(ngos.map((n) => [n.id, n]));
  res.json({
    pets: pets.filter((p) => byId[p.ngoId]).map((p) => ({
      id: p.id, name: p.name, species: p.species, breed: p.breed, sex: p.sex, size: p.size, ageMonths: p.ageMonths,
      description: p.description, vaccinated: p.vaccinated, neutered: p.neutered, dewormed: p.dewormed, photoUrl: p.photoUrl,
      ngoId: p.ngoId, ngoName: byId[p.ngoId].name,
    })),
  });
}));

router.post('/adocoes', requireUser, limitSends, wrap(async (req, res) => {
  const b = req.body || {};
  const u = req.user;
  const data = { adopterName: u.name, adopterEmail: u.email, adopterPhone: formatPhone(u.phone), message: clean(b.message, 600) };
  const petId = clean(b.petId, 40);
  const problems = [
    !UUID_RE.test(petId) && 'o pet',
    data.adopterName.length < 3 && 'seu nome',
    !EMAIL_RE.test(data.adopterEmail) && 'um e-mail válido',
    !data.adopterPhone && 'um telefone no seu perfil, no formato (XX)XXXXX-XXXX',
  ].filter(Boolean);
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });

  const [pet] = await store.table('pets').select({ id: petId, status: 'available' });
  const [ngo] = pet ? await approvedNgos({ id: pet.ngoId }) : [];
  if (!pet || !ngo) return res.status(404).json({ error: 'Este pet não está mais disponível para adoção.' });
  const [dup] = await store.table('adoption_requests').select({ petId, adopterEmail: data.adopterEmail, status: 'pending' }, { columns: ['id'] });
  if (dup) return res.status(409).json({ error: 'Você já tem um pedido em análise para este pet.' });

  const request = await store.table('adoption_requests').insert({ ...data, petId, ngoId: ngo.id, userId: u.id, status: 'pending' });
  await sendTemplate('ongNovoPedido', ngo.email, { adotante: data.adopterName, emailAdotante: data.adopterEmail, telefoneAdotante: data.adopterPhone, pet: pet.name, mensagem: data.message ? `Mensagem: ${data.message}` : '' }, `${siteUrl(req)}/ong.html`);
  res.status(201).json({ request: { id: request.id, status: request.status } });
}));

// Desistência da adoção pelo próprio adotante (só quem está logado na conta que fez o pedido).
//  - durante a análise (pending): o pedido sai da fila da ONG.
//  - depois da aprovação (approved): o pet volta para a vitrine e a ONG é avisada para combinar a devolução.
const WITHDRAW_REASONS = ['mudanca_planos', 'moradia', 'financeiro', 'saude', 'familia', 'adaptacao', 'outro'];
router.post('/adocoes/:id/desistir', requireUser, limitSends, wrap(async (req, res) => {
  if (!UUID_RE.test(req.params.id)) return res.status(404).json({ error: 'Pedido não encontrado.' });
  const reasonKey = WITHDRAW_REASONS.includes(req.body?.reason) ? req.body.reason : 'outro';
  const details = clean(req.body?.details, 400);
  const reason = [reasonKey, details].filter(Boolean).join(': ');

  const [current] = await store.table('adoption_requests').select({ id: req.params.id, userId: req.user.id });
  if (!current) return res.status(404).json({ error: 'Pedido não encontrado.' });
  if (!['pending', 'approved'].includes(current.status)) {
    return res.status(409).json({ error: current.status === 'withdrawn' ? 'Você já desistiu deste pedido.' : 'Este pedido já foi encerrado pela ONG.' });
  }
  // Só muda se ainda estiver no mesmo status (se a ONG analisou no mesmo instante, responde 409).
  const now = new Date().toISOString();
  const [r] = await store.table('adoption_requests').update(
    { id: current.id, userId: req.user.id, status: current.status },
    { status: 'withdrawn', withdrawnAt: now, withdrawStage: current.status, withdrawReason: reason },
  );
  if (!r) return res.status(409).json({ error: 'O pedido mudou enquanto você desistia. Atualize a página e tente de novo.' });

  const [pet] = await store.table('pets').select({ id: r.petId }, { columns: ['id', 'name', 'status'] });
  const petName = pet?.name || 'o pet';
  const afterApproval = current.status === 'approved';
  // Depois da aprovação: o pet volta a ficar disponível para outras famílias.
  if (afterApproval && pet?.status === 'adopted') {
    await store.table('pets').update({ id: pet.id, status: 'adopted' }, { status: 'available', updatedAt: now });
  }
  const [ngo] = await store.table('ngo_requests').select({ id: r.ngoId }, { columns: ['email', 'name'] });
  const labels = { mudanca_planos: 'Mudança de planos', moradia: 'Moradia não permite', financeiro: 'Questões financeiras', saude: 'Saúde / alergia', familia: 'Família não concordou', adaptacao: 'O pet não se adaptou', outro: 'Outro motivo' };
  const motivoTxt = `${labels[reasonKey]}${details ? ` — ${details}` : ''}`;
  await Promise.all([
    ngo && sendTemplate(afterApproval ? 'ongDesistenciaAposAprovacao' : 'ongDesistenciaPedido', ngo.email,
      { adotante: r.adopterName, emailAdotante: r.adopterEmail, telefoneAdotante: r.adopterPhone, pet: petName, motivo: motivoTxt }, `${siteUrl(req)}/ong.html`),
    sendTemplate('adotanteDesistencia', r.adopterEmail, { nome: r.adopterName, pet: petName, ong: ngo?.name || 'a ONG', depois: afterApproval ? 'A ONG vai entrar em contato para combinar a devolução com cuidado.' : '' }, siteUrl(req)),
  ]);
  res.json({ ok: true, stage: current.status, petAvailableAgain: afterApproval });
}));

// Denúncia: vai para a ONG aprovada mais próxima do local (ou para a escolhida), que aceita ou recusa no painel.
router.post('/denuncias', limitSends, wrap(async (req, res) => {
  const b = req.body || {};
  const anonymous = b.anonymous !== false;
  // Vários tipos podem ser marcados: chegam como lista (ou um só, como texto) e são gravados "abandono,fome".
  const types = [...new Set([].concat(b.type ?? []).map((t) => clean(t, 20)))];
  const data = {
    type: types.join(','), species: clean(b.species, 120), whenText: clean(b.when, 30),
    place: clean(b.place, 300), description: clean(b.description, 2000), anonymous,
    contact: anonymous ? '' : clean(b.contact, 160),
  };
  const problems = [
    !(types.length && types.every((t) => REPORT_TYPES.includes(t))) && 'o tipo de situação',
    types.includes('outro') && clean(b.otherReason, 120).length < 3 && 'qual é o outro motivo',
    data.place.length < 5 && 'o local',
    data.description.length < 20 && 'uma descrição com pelo menos 20 caracteres',
    !anonymous && data.contact.length < 8 && 'um contato para retorno',
  ].filter(Boolean);
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });
  // "Outro" vai no começo da descrição, que a ONG já lê no painel (sem coluna nova no banco).
  if (types.includes('outro')) data.description = `Outro motivo: ${clean(b.otherReason, 120)}\n\n${data.description}`;

  const ngos = await approvedNgos();
  let ngo = UUID_RE.test(b.ngoId || '') ? ngos.find((n) => n.id === b.ngoId) : null;
  let coords = null;
  if (!ngo) {
    coords = await geocode(data.place);
    const located = ngos.filter((n) => Number.isFinite(n.latitude) && Number.isFinite(n.longitude));
    if (coords && located.length) {
      const here = { lat: coords.latitude, lng: coords.longitude };
      ngo = located.map((n) => ({ ...n, d: distanceKm(here, { lat: n.latitude, lng: n.longitude }) })).sort((x, y) => x.d - y.d)[0];
    }
    // Sem localização no mapa: usa a ONG cuja cidade aparece no endereço informado.
    if (!ngo) {
      const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const place = norm(data.place);
      ngo = ngos.find((n) => n.city && place.includes(norm(n.city).split(',')[0].trim())) || null;
    }
  }

  const protocol = `DEN-${new Date().getFullYear()}-${crypto.randomInt(0, 1e6).toString().padStart(6, '0')}`;
  // Denúncia anônima nunca é ligada à conta, mesmo com a pessoa logada.
  const user = anonymous ? null : await currentUser('user', req);
  const report = await store.table('reports').insert({ ...data, ...(coords || {}), protocol, ngoId: ngo?.id || null, userId: user?.id || null, status: 'pending' });
  if (ngo) {
    await sendTemplate('ongNovaDenuncia', ngo.email, { protocolo: protocol, local: data.place, descricao: data.description }, `${siteUrl(req)}/ong.html`);
  }
  res.status(201).json({ protocol: report.protocol, ngoName: ngo?.name || null });
}));

// Doação para uma ONG aprovada (PIX/cartão confirmados na hora nesta demonstração; boleto fica pendente).
router.post('/doacoes', requireUser, limitSends, wrap(async (req, res) => {
  const b = req.body || {};
  const amountCents = Math.round(Number(b.amount) * 100);
  const method = clean(b.method, 10);
  const ngoId = clean(b.ngoId, 40);
  const problems = [
    !(amountCents >= 100 && amountCents <= 10_000_000) && 'um valor entre R$ 1 e R$ 100.000',
    !METHODS.includes(method) && 'a forma de pagamento',
  ].filter(Boolean);
  if (problems.length) return res.status(400).json({ error: listProblems(problems) });
  const [ngo] = UUID_RE.test(ngoId) ? await approvedNgos({ id: ngoId }) : [];
  if (!ngo) return res.status(404).json({ error: 'ONG não encontrada.' });
  const donation = await store.table('donations').insert({
    userId: req.user.id, ngoId: ngo.id, amountCents, method, status: method === 'boleto' ? 'pending' : 'confirmed',
    donorName: req.user.name, donorEmail: req.user.email,
  });
  res.status(201).json({ donation: { id: donation.id, status: donation.status } });
}));

// ONGs aprovadas dentro de um retângulo, para a busca "ONGs perto de você".
async function nearbyApproved(lat, lng, radiusKm) {
  const box = boundingBox(lat, lng, radiusKm);
  const list = await approvedNgos({ latitude: { gte: box.minLat, lte: box.maxLat }, longitude: { gte: box.minLng, lte: box.maxLng } });
  return list.map((r) => ({ id: `ap/${r.id}`, ngoId: r.id, name: r.name, lat: r.latitude, lng: r.longitude, address: [r.address, r.city].filter(Boolean).join(' — '), phone: r.phone || '', email: r.email }));
}

module.exports = { router, nearbyApproved };
