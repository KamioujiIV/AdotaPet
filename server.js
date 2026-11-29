const path = require('path');
const express = require('express');
const { SUPABASE_URL, SUPABASE_PUBLIC_KEY, SUPABASE_SECRET_KEY } = require('./lib/env');
const store = require('./lib/store');
const { mailConfigured, verifyMail } = require('./lib/mail');
const { boundingBox } = require('./lib/geo');
const { LOCAL_DIR } = require('./lib/uploads');
const adminRoutes = require('./lib/routes/admin');
const ongRoutes = require('./lib/routes/ong');
const passwordRoutes = require('./lib/routes/password');
const userRoutes = require('./lib/routes/user');
const { router: publicRoutes, nearbyApproved } = require('./lib/routes/public');
const { nearbyCatalog } = require('./lib/catalogo');

const app = express();
const PORT = process.env.PORT || 3000;
const SUPABASE_KEY = SUPABASE_SECRET_KEY || SUPABASE_PUBLIC_KEY;

// TRUST_PROXY: número de saltos (ex.: 1) ou IP/faixa confiável; sem valor, só loopback.
const trustProxy = (process.env.TRUST_PROXY || '').trim() || 'loopback';
app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
app.disable('x-powered-by');

// Cabeçalhos de segurança. O CSP libera só o que o site usa: fotos do Supabase Storage e as
// APIs de mapa (OpenStreetMap). script-src não libera inline nem eval: a lógica da página é
// js/app.js (arquivo próprio) e o dc-runtime monta o template de index.html sem new Function.
const SUPABASE_ORIGIN = (() => { try { return new URL(SUPABASE_URL).origin; } catch { return ''; } })();
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self), payment=()',
    'Content-Security-Policy': [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob: ${SUPABASE_ORIGIN}`.trim(),
      "font-src 'self'",
      "connect-src 'self' https://nominatim.openstreetmap.org https://photon.komoot.io https://overpass-api.de",
    ].join('; '),
  });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
  next();
});

app.get('/api/saude', async (req, res) => {
  try {
    await store.table('admins').select({}, { columns: ['id'], limit: 1 });
    res.json({ ok: true, banco: store.kind });
  } catch (err) {
    console.error('[saude]', err.message);
    res.status(503).json({ ok: false, banco: store.kind });
  }
});
// Fotos dos pets chegam em base64 (até 2 MB cada → ~2,7 MB no JSON).
app.use(express.json({ limit: '3mb' }));
app.use('/api/admin', adminRoutes);
app.use('/api/ongs', ongRoutes);
app.use('/api/senha', passwordRoutes);
app.use('/api/conta', userRoutes);
app.use('/api', publicRoutes);

// ONGs cadastradas na tabela `ngos` do Supabase, dentro de um quadrado em volta do ponto
// (o filtro exato por raio e a ordenação por distância são feitos no app).
async function searchSupabase(lat, lng, radiusKm) {
  const box = boundingBox(lat, lng, radiusKm);
  const q = new URLSearchParams({ select: 'id,name,phone,email,address,city,latitude,longitude', limit: '200' });
  q.append('latitude', `gte.${box.minLat}`); q.append('latitude', `lte.${box.maxLat}`);
  q.append('longitude', `gte.${box.minLng}`); q.append('longitude', `lte.${box.maxLng}`);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/ngos?${q}`, { headers: { apikey: SUPABASE_KEY, ...(SUPABASE_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_KEY}` } : {}) }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).map((n) => ({
    id: `sb/${n.id}`, name: n.name || 'Sem nome', lat: Number(n.latitude), lng: Number(n.longitude),
    address: [n.address, n.city].filter(Boolean).join(' — '), phone: n.phone || '', email: n.email || '',
  })).filter((n) => Number.isFinite(n.lat) && Number.isFinite(n.lng));
}

app.get('/api/abrigos', async (req, res) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  const radiusKm = Math.min(Number(req.query.raio) || 30000, 100000) / 1000;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return res.status(400).json({ error: 'lat/lng inválidos' });
  }
  // ONGs aprovadas pelo administrador + ONGs da tabela `ngos` do Supabase (se configurado).
  const places = [];
  try {
    places.push(...(await nearbyApproved(lat, lng, radiusKm)).map((p) => ({ ...p, origem: 'adotapet', aproximada: false, redes: [] })));
  } catch (err) {
    console.error('[abrigos] ONGs aprovadas:', err.message);
  }
  if (SUPABASE_URL && SUPABASE_KEY) {
    try {
      places.push(...(await searchSupabase(lat, lng, radiusKm)).map((p) => ({ ...p, origem: 'adotapet', aproximada: false, redes: [] })));
    } catch (err) {
      console.error('[abrigos]', err.message);
      if (!places.length) return res.status(502).json({ error: 'Falha ao consultar o Supabase' });
    }
  }
  try {
    places.push(...nearbyCatalog(lat, lng, radiusKm));
  } catch (err) {
    console.error('[abrigos] catálogo:', err.message);
  }
  res.json({ source: 'adotapet', places });
});

// Fotos enviadas pelas ONGs quando o Supabase não está configurado.
app.use('/uploads', express.static(LOCAL_DIR, { maxAge: '30d', fallthrough: false }));
app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Dados inválidos.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Arquivo grande demais. Envie uma foto de até 2 MB.' });
  // 4xx que o Express já marcou (arquivo fora da pasta, URL malformada): não é falha do servidor.
  const status = err.status || err.statusCode;
  if (status === 404) return res.status(404).end();
  if (status >= 400 && status < 500) return res.status(status).json({ error: 'Requisição inválida.' });
  console.error('[erro]', err);
  // Tabela ou coluna que não existe: o schema.sql novo ainda não foi aplicado no Supabase.
  if (/PGRST20[45]|42P01|42703|schema\.sql/.test(String(err.message))) {
    console.error('>>> Rode o arquivo supabase/schema.sql no SQL Editor do Supabase para criar as tabelas que faltam.');
    return res.status(503).json({ error: 'O banco de dados precisa ser atualizado. Avise o administrador do site.' });
  }
  // Falha de rede ou do Supabase: o banco está fora do ar ou mal configurado.
  if (err.name === 'TimeoutError' || err.message === 'fetch failed' || String(err.message).startsWith('Supabase')) {
    return res.status(503).json({ error: 'Banco de dados indisponível no momento. Tente de novo em instantes.' });
  }
  res.status(500).json({ error: 'Erro interno do servidor.' });
});

// Confere se o Supabase tem todas as tabelas que o site usa (avisa no terminal se faltar alguma).
async function checkSchema() {
  if (store.kind !== 'supabase') return;
  const tables = ['admins', 'ngo_requests', 'ngo_sessions', 'pets', 'adoption_requests', 'reports', 'donations', 'password_resets', 'users', 'user_sessions', 'account_help_requests'];
  const missing = [];
  for (const t of tables) {
    try { await store.table(t).select({}, { columns: t.endsWith('sessions') || t === 'password_resets' ? ['tokenHash'] : ['id'], limit: 1 }); } catch { missing.push(t); }
  }
  if (missing.length) console.error(`\n*** Faltam tabelas no Supabase: ${missing.join(', ')}.\n*** Rode supabase/schema.sql no SQL Editor do Supabase (SQL Editor → New query → colar → Run).\n`);
  else console.log('Banco de dados: todas as tabelas encontradas');
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`AdotaPet rodando em http://localhost:${PORT}`);
  console.log(`Painel do administrador: http://localhost:${PORT}/admin.html`);
  console.log(`Painel da ONG: http://localhost:${PORT}/ong.html`);
  if (mailConfigured()) {
    verifyMail().then((v) => console.log(v.ok ? `E-mails: enviados por ${process.env.SMTP_USER} (login no SMTP ok)` : `E-mails: ERRO no login do SMTP — ${v.reason}`));
  } else {
    console.log('E-mails: SMTP não configurado, salvos em data/emails/ para teste');
  }
  checkSchema();
  if (store.kind === 'supabase' && !(process.env.SITE_URL || '').trim()) {
    console.error(`\n*** SITE_URL não definido: os links dos e-mails (redefinir senha, painéis) vão apontar para http://localhost:${PORT}.\n*** Defina SITE_URL com o endereço público do site (ex.: SITE_URL=https://seu-dominio.com.br) e reinicie o servidor.\n`);
  }
  console.log(store.kind === 'supabase' ? 'Banco de dados: Supabase' : 'Banco de dados: arquivo data/db.json (defina SUPABASE_URL e SUPABASE_SECRET_KEY no .env para usar o Supabase)');
});
