// Funções pequenas usadas pelas rotas.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const clean = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Telefone no formato (XX)XXXXX-XXXX (celular) ou (XX)XXXX-XXXX (fixo). Retorna '' se não tiver 10 ou 11 dígitos.
function formatPhone(value) {
  let d = String(value ?? '').replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)})${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)})${d.slice(2, 6)}-${d.slice(6)}`;
  return '';
}

// "Informe a, b e c."
const listProblems = (items) => `Informe ${items.join(', ').replace(/, ([^,]*)$/, ' e $1')}.`;

// Erros assíncronos vão para o tratador de erros do Express.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Limite simples por IP: no máximo `max` eventos a cada `windowMs`.
function rateLimiter(max, windowMs) {
  const hits = new Map();
  const recent = (key) => (hits.get(key) || []).filter((t) => Date.now() - t < windowMs);
  return {
    blocked: (req) => recent(req.ip).length >= max,
    hit: (req) => hits.set(req.ip, [...recent(req.ip), Date.now()]),
  };
}

const siteUrl = (req) => (process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

module.exports = { EMAIL_RE, UUID_RE, clean, esc, formatPhone, listProblems, wrap, rateLimiter, siteUrl };
