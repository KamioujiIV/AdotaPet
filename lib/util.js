// Funções pequenas usadas pelas rotas.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// shortcut: corte por unidades UTF-16; se cair no meio de um par substituto, descarta o byte isolado.
const clean = (v, max = 200) => {
  const s = String(v ?? '').trim().slice(0, max);
  return /[\uD800-\uDBFF]$/.test(s) ? s.slice(0, -1) : s;
};
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Telefone no formato (XX)XXXXX-XXXX (celular) ou (XX)XXXX-XXXX (fixo). Retorna '' se não tiver 10 ou 11 dígitos.
function formatPhone(value) {
  let d = String(value ?? '').replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)})${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)})${d.slice(2, 6)}-${d.slice(6)}`;
  return '';
}

// "Informe a, b e c."
const listProblems = (items) => (items.length ? `Informe ${items.join(', ').replace(/, ([^,]*)$/, ' e $1')}.` : '');

// Erros assíncronos vão para o tratador de erros do Express.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Limite simples por chave: no máximo `max` eventos a cada `windowMs`. Em memória, por processo.
// shortcut: o mapa cresce com cada chave distinta e nunca é limpo; reiniciar o processo zera.
function keyLimiter(max, windowMs) {
  const hits = new Map();
  const recent = (key) => (hits.get(key) || []).filter((t) => Date.now() - t < windowMs);
  return {
    blocked: (key) => recent(key).length >= max,
    hit: (key) => hits.set(key, [...recent(key), Date.now()]),
  };
}

// Limite simples por IP: no máximo `max` eventos a cada `windowMs`.
function rateLimiter(max, windowMs) {
  const porIp = keyLimiter(max, windowMs);
  return {
    blocked: (req) => porIp.blocked(req.ip),
    hit: (req) => porIp.hit(req.ip),
  };
}

const DIA = 24 * 60 * 60 * 1000;
// Limite por endereço de destino (não por IP), em memória e por processo: 1 aviso a cada 24 h por endereço.
const avisoEmailExistente = keyLimiter(1, DIA);

// Senhas erradas no login de conta pessoal e de ONG somam no mesmo contador (10 por IP a cada 15 min).
const loginFailures = rateLimiter(10, 15 * 60 * 1000);

// Endereço base dos links dos e-mails. Nunca vem do cabeçalho Host: ele é controlado por quem faz a
// requisição e levaria o link de redefinição de senha para o site de um atacante.
const siteUrl = () => ((process.env.SITE_URL || '').trim() || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, '');

module.exports = { EMAIL_RE, UUID_RE, clean, esc, formatPhone, listProblems, wrap, rateLimiter, avisoEmailExistente, loginFailures, siteUrl };
