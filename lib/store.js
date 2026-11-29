// Banco de dados do AdotaPet.
// Usa o Supabase (tabelas criadas por supabase/schema.sql) quando SUPABASE_URL e SUPABASE_SECRET_KEY
// estão no .env. Sem eles, guarda tudo em data/db.json — útil só para testar sem internet.
//
// Interface (igual nos dois modos), com nomes de colunas em camelCase:
//   store.table('pets').select({ ngoId: id, status: 'available' }, { columns, order: 'createdAt.desc', limit })
//   store.table('pets').insert({ ... })            → linha criada
//   store.table('pets').update({ id }, { ... })    → linhas alteradas
//   store.table('pets').remove({ id })             → linhas apagadas
// Filtros: valor simples = igual; null = é nulo; objeto = operadores { neq, gt, gte, lt, lte, in }.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = require('./env');

const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
};

const checkPassword = (password, stored) => {
  if (typeof password !== 'string') return false;
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

class DuplicateError extends Error {}

const snake = (k) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toSnake = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined).map(([k, v]) => [snake(k), v]));
const toCamel = (row) => row && Object.fromEntries(Object.entries(row).map(([k, v]) => [k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), v]));
const isOps = (c) => c !== null && typeof c === 'object' && !Array.isArray(c);
const hasFilters = (f) => f && Object.keys(f).length > 0;

// Tabelas cuja chave não é "id".
const KEYLESS = new Set(['admin_sessions', 'ngo_sessions', 'user_sessions', 'password_resets']);

// ---------------- Supabase (PostgREST) ----------------

function supabaseBackend() {
  // Chaves novas (sb_secret_...) vão só no cabeçalho apikey; a chave antiga service_role (JWT) também no Authorization.
  const headers = { apikey: SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' };
  if (SUPABASE_SECRET_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_SECRET_KEY}`;

  async function rest(method, table, q, body) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${q}`, {
      method,
      headers: { ...headers, ...(method !== 'GET' ? { Prefer: 'return=representation' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* resposta não-JSON */ }
    if (!res.ok) {
      if (data?.code === '23505') throw new DuplicateError(data.message);
      const hint = ['42P01', 'PGRST205', 'PGRST204', '42703'].includes(data?.code) ? ' (rode supabase/schema.sql no SQL Editor do Supabase)' : '';
      throw new Error(`Supabase ${res.status}: ${data?.message || text.slice(0, 200)}${hint}`);
    }
    return (data || []).map(toCamel);
  }

  const quote = (v) => `"${String(v).replace(/["\\]/g, '')}"`;
  function filterQuery(filters) {
    const q = new URLSearchParams();
    for (const [k, cond] of Object.entries(filters || {})) {
      const col = snake(k);
      if (cond === null) q.append(col, 'is.null');
      else if (isOps(cond)) {
        for (const [op, v] of Object.entries(cond)) {
          if (op === 'in') q.append(col, `in.(${v.map(quote).join(',')})`);
          else if (v === null) q.append(col, op === 'neq' ? 'not.is.null' : 'is.null');
          else q.append(col, `${op}.${v}`);
        }
      } else q.append(col, `eq.${cond}`);
    }
    return q;
  }

  return {
    kind: 'supabase',
    table: (name) => ({
      select(filters, { columns, order, limit } = {}) {
        const q = filterQuery(filters);
        q.set('select', columns ? columns.map(snake).join(',') : '*');
        if (order) q.set('order', order.split(',').map((o) => { const [c, d = 'asc'] = o.split('.'); return `${snake(c)}.${d}`; }).join(','));
        if (limit) q.set('limit', String(limit));
        return rest('GET', name, q);
      },
      insert: async (row) => (await rest('POST', name, new URLSearchParams(), toSnake(row)))[0],
      update(filters, patch) {
        if (!hasFilters(filters)) throw new Error('update sem filtro');
        return rest('PATCH', name, filterQuery(filters), toSnake(patch));
      },
      remove(filters) {
        if (!hasFilters(filters)) throw new Error('remove sem filtro');
        return rest('DELETE', name, filterQuery(filters));
      },
    }),
  };
}

// ---------------- Arquivo local (data/db.json) ----------------

function fileBackend() {
  // DATA_DIR: pasta alternativa (os testes usam uma temporária para não mexer em data/).
  const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  const FILE = path.join(DIR, 'db.json');
  let db = null;
  const load = () => {
    if (db) return db;
    try {
      db = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') throw new Error(`Não foi possível ler ${FILE}: ${err.message}`);
      db = {};
    }
    return db;
  };
  const save = () => {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(db));
    fs.renameSync(`${FILE}.tmp`, FILE);
  };
  const rows = (name) => (load()[name] ||= []);

  const test = (op, x, v) => {
    switch (op) {
      case 'eq': return v === null ? x == null : x === v;
      case 'neq': return v === null ? x != null : x !== v;
      case 'gt': return x != null && x > v;
      case 'gte': return x != null && x >= v;
      case 'lt': return x != null && x < v;
      case 'lte': return x != null && x <= v;
      case 'in': return v.includes(x);
      default: throw new Error(`operador desconhecido: ${op}`);
    }
  };
  const matches = (row, filters) => Object.entries(filters || {}).every(([k, cond]) => (
    cond === null ? row[k] == null : isOps(cond) ? Object.entries(cond).every(([op, v]) => test(op, row[k], v)) : row[k] === cond
  ));
  const copy = (x) => structuredClone(x);

  return {
    kind: 'file',
    table: (name) => ({
      async select(filters, { columns, order, limit } = {}) {
        let list = rows(name).filter((r) => matches(r, filters));
        if (order) {
          const keys = order.split(',').map((o) => o.split('.'));
          list = list.slice().sort((a, b) => {
            for (const [c, d = 'asc'] of keys) {
              if (a[c] === b[c]) continue;
              return (a[c] == null ? -1 : b[c] == null ? 1 : a[c] < b[c] ? -1 : 1) * (d === 'desc' ? -1 : 1);
            }
            return 0;
          });
        }
        if (limit) list = list.slice(0, limit);
        if (columns) list = list.map((r) => Object.fromEntries(columns.map((c) => [c, r[c] ?? null])));
        return copy(list);
      },
      async insert(row) {
        const full = { ...(KEYLESS.has(name) ? {} : { id: crypto.randomUUID() }), createdAt: new Date().toISOString(), ...row };
        rows(name).push(full);
        save();
        return copy(full);
      },
      async update(filters, patch) {
        if (!hasFilters(filters)) throw new Error('update sem filtro');
        const hit = rows(name).filter((r) => matches(r, filters));
        hit.forEach((r) => Object.assign(r, patch));
        if (hit.length) save();
        return copy(hit);
      },
      async remove(filters) {
        if (!hasFilters(filters)) throw new Error('remove sem filtro');
        const all = rows(name);
        const hit = all.filter((r) => matches(r, filters));
        db[name] = all.filter((r) => !matches(r, filters));
        if (hit.length) save();
        return copy(hit);
      },
    }),
  };
}

const backend = SUPABASE_URL && SUPABASE_SECRET_KEY ? supabaseBackend() : fileBackend();

module.exports = { ...backend, hashPassword, checkPassword, sha256, DuplicateError };
