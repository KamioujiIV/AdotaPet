// Utilitários dos testes de segurança: sobe o servidor em modo arquivo numa pasta temporária (DATA_DIR),
// cria a fixture com o próprio teste e faz as requisições. Não toca em data/.
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..', '..');

// Tudo que levaria ao Supabase ou ao SMTP real. Vazio: o .env não preenche de novo (lib/env.js só usa variáveis ausentes).
const ZERADAS = [
  'SUPABASE_URL', 'VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SMTP_SERVICE', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'SITE_URL', 'TRUST_PROXY',
];

const NOMES_COOKIE = { admin: 'adotapet_admin', ong: 'adotapet_ong', user: 'adotapet_user' };
const SENHAS = {
  admin: 'SenhaAdmin#2026', ongA: 'SenhaOngA#2026', ongB: 'SenhaOngB#2026', ongP: 'SenhaOngP#2026',
  ana: 'SenhaAna#2026', bruno: 'SenhaBruno#2026',
};

const id = () => crypto.randomUUID();
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const futuro = () => new Date(Date.now() + 864e5).toISOString();
const passado = () => new Date(Date.now() - 864e5).toISOString();
const token = () => crypto.randomBytes(32).toString('hex');

// Mesmo formato de lib/store.js (scrypt "sal:hash"). Usado só para montar a fixture.
function hashSenha(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  return `${sal}:${crypto.scryptSync(senha, sal, 64).toString('hex')}`;
}

function portaLivre() {
  return new Promise((ok, falha) => {
    const s = net.createServer();
    s.unref();
    s.once('error', falha);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); });
  });
}

// Fixture: duas ONGs aprovadas, uma pendente, duas pessoas, um admin, pedidos/doações/denúncias de Ana,
// e sessões válidas e expiradas. Os tokens são devolvidos em claro; o banco guarda só o SHA-256.
function criarFixture() {
  const ids = {
    admin: id(), ongA: id(), ongB: id(), ongP: id(), ana: id(), bruno: id(),
    petA: id(), petB: id(), petLivreA: id(), pedidoAna: id(), doacaoAna: id(), denunciaAna: id(),
  };
  const tokens = {
    admin: token(), expAdmin: token(), ongA: token(), expOngA: token(), ongB: token(), ongP: token(),
    ana: token(), expAna: token(), bruno: token(),
  };
  const agora = new Date().toISOString();
  const ngo = (key, name, email, status) => ({
    id: ids[key], name, email, phone: '(48)99999-0001', city: 'Criciúma', address: 'Rua das Flores, 10',
    cnpj: '', about: '', status, passwordHash: hashSenha(SENHAS[key]), createdAt: agora,
  });
  const pessoa = (key, name, email) => ({
    id: ids[key], name, email, phone: '(48)99999-0002', city: 'Criciúma', passwordHash: hashSenha(SENHAS[key]), createdAt: agora,
  });
  const pet = (key, ngoKey, name, extra = {}) => ({
    id: ids[key], ngoId: ids[ngoKey], name, species: 'Gato', breed: 'SRD', sex: 'Fêmea', size: 'Pequeno',
    ageMonths: 12, description: 'Pet de teste', vaccinated: true, neutered: false, dewormed: false,
    status: 'available', photoUrl: null, createdAt: agora, ...extra,
  });
  const db = {
    admins: [{ id: ids.admin, name: 'Admin Teste', email: 'admin@seguranca.local', passwordHash: hashSenha(SENHAS.admin), createdAt: agora }],
    ngo_requests: [
      ngo('ongA', 'ONG Alfa', 'ong.a@seguranca.local', 'approved'),
      ngo('ongB', 'ONG Beta', 'ong.b@seguranca.local', 'approved'),
      ngo('ongP', 'ONG Pendente', 'ong.p@seguranca.local', 'pending'),
    ],
    users: [
      pessoa('ana', 'Ana Teste', 'ana@seguranca.local'),
      pessoa('bruno', 'Bruno Teste', 'bruno@seguranca.local'),
    ],
    pets: [
      pet('petA', 'ongA', 'Luna'),
      pet('petB', 'ongB', 'Mel'),
      pet('petLivreA', 'ongA', 'Nina', { photoUrl: '/uploads/../../db.json' }),
    ],
    adoption_requests: [{
      id: ids.pedidoAna, petId: ids.petA, ngoId: ids.ongA, userId: ids.ana, adopterName: 'Ana Teste',
      adopterEmail: 'ana@seguranca.local', adopterPhone: '(48)99999-0002', message: '', status: 'pending', createdAt: agora,
    }],
    donations: [{
      id: ids.doacaoAna, userId: ids.ana, ngoId: ids.ongA, amountCents: 5000, method: 'pix', status: 'confirmed',
      donorName: 'Ana Teste', donorEmail: 'ana@seguranca.local', createdAt: agora,
    }],
    reports: [{
      id: ids.denunciaAna, protocol: 'DEN-2026-000001', type: 'maus', species: 'Cachorro', whenText: 'hoje',
      place: 'Rua Teste, 100', description: 'Descrição de teste com mais de vinte caracteres.', anonymous: false,
      contact: 'ana@seguranca.local', ngoId: ids.ongA, userId: ids.ana, status: 'pending', createdAt: agora,
    }],
    admin_sessions: [
      { tokenHash: sha256(tokens.admin), adminId: ids.admin, expiresAt: futuro() },
      { tokenHash: sha256(tokens.expAdmin), adminId: ids.admin, expiresAt: passado() },
    ],
    ngo_sessions: [
      { tokenHash: sha256(tokens.ongA), ngoId: ids.ongA, expiresAt: futuro() },
      { tokenHash: sha256(tokens.expOngA), ngoId: ids.ongA, expiresAt: passado() },
      { tokenHash: sha256(tokens.ongB), ngoId: ids.ongB, expiresAt: futuro() },
      { tokenHash: sha256(tokens.ongP), ngoId: ids.ongP, expiresAt: futuro() },
    ],
    user_sessions: [
      { tokenHash: sha256(tokens.ana), userId: ids.ana, expiresAt: futuro() },
      { tokenHash: sha256(tokens.expAna), userId: ids.ana, expiresAt: passado() },
      { tokenHash: sha256(tokens.bruno), userId: ids.bruno, expiresAt: futuro() },
    ],
  };
  return { ids, tokens, db };
}

// Sobe server.js em modo arquivo, numa porta livre e numa pasta temporária própria.
async function iniciarServidor({ db = {}, bancoCorrompido = false, env: extra = {} } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'adotapet-seguranca-'));
  const dataDir = path.join(raiz, 'data');
  fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, 'db.json'), bancoCorrompido ? '{ json quebrado' : JSON.stringify(db));
  const porta = await portaLivre();
  const env = { ...process.env, PORT: String(porta), DATA_DIR: dataDir };
  for (const k of ZERADAS) env[k] = '';
  Object.assign(env, extra);
  const saida = [];
  const proc = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  proc.stdout.on('data', (d) => saida.push(String(d)));
  proc.stderr.on('data', (d) => saida.push(String(d)));
  const base = `http://127.0.0.1:${porta}`;

  let pronto = false;
  for (let i = 0; i < 100 && !pronto; i++) {
    try { await fetch(`${base}/api/saude`, { signal: AbortSignal.timeout(500) }); pronto = true; }
    catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  if (!pronto) throw new Error(`servidor não subiu:\n${saida.join('')}`);

  return {
    base, porta, dataDir, raiz,
    logs: () => saida.join(''),
    async parar() {
      if (proc.exitCode === null && proc.signalCode === null) {
        const saiu = new Promise((r) => proc.once('exit', r));
        proc.kill();
        await saiu;
      }
      try { fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* arquivo ainda em uso no Windows */ }
    },
  };
}

// Requisição normal (fetch). `caminho` precisa ser ASCII e sem segmentos "..": use pedirCru para isso.
async function pedir(servidor, metodo, caminho, { corpo, cookie, cabecalhos = {} } = {}) {
  const headers = { ...cabecalhos };
  if (cookie) headers.Cookie = cookie;
  let body;
  if (corpo !== undefined) {
    body = typeof corpo === 'string' ? corpo : JSON.stringify(corpo);
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  }
  const res = await fetch(servidor.base + caminho, { method: metodo, headers, body, redirect: 'manual', signal: AbortSignal.timeout(20000) });
  const texto = await res.text();
  let json;
  try { json = JSON.parse(texto); } catch { json = undefined; }
  return { status: res.status, headers: res.headers, texto, json, cookies: res.headers.getSetCookie() };
}

// Requisição crua (node:http): não normaliza caminho, então serve para testar traversal (%2e%2e, %2f).
function pedirCru(servidor, caminho, { metodo = 'GET', cabecalhos = {}, corpo } = {}) {
  return new Promise((ok, falha) => {
    const req = http.request({ host: '127.0.0.1', port: servidor.porta, path: caminho, method: metodo, headers: cabecalhos }, (res) => {
      const partes = [];
      res.on('data', (d) => partes.push(d));
      res.on('end', () => ok({ status: res.statusCode, headers: res.headers, texto: Buffer.concat(partes).toString('utf8') }));
    });
    req.on('error', falha);
    req.setTimeout(20000, () => req.destroy(new Error('tempo esgotado')));
    if (corpo !== undefined) req.write(typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
    req.end();
  });
}

const cookieDe = (papel, tok) => `${NOMES_COOKIE[papel]}=${tok}`;

// Valor "nome=valor" do Set-Cookie de uma resposta.
function cookieDaResposta(res, papel) {
  const linha = res.cookies.find((c) => c.startsWith(`${NOMES_COOKIE[papel]}=`));
  return linha ? linha.split(';')[0] : null;
}

const lerDb = (servidor) => JSON.parse(fs.readFileSync(path.join(servidor.dataDir, 'db.json'), 'utf8'));
const lerDbTexto = (servidor) => fs.readFileSync(path.join(servidor.dataDir, 'db.json'), 'utf8');

// Espera até aparecer um arquivo em data/emails/ com o conteúdo pedido (o envio de e-mail é em segundo plano).
async function esperarEmail(servidor, contem, tempoMs = 5000) {
  const pasta = path.join(servidor.dataDir, 'emails');
  const fim = Date.now() + tempoMs;
  while (Date.now() < fim) {
    if (fs.existsSync(pasta)) {
      // Nomes começam com a data ISO: ordem decrescente devolve o e-mail mais recente primeiro.
      for (const nome of fs.readdirSync(pasta).sort().reverse()) {
        if (!nome.endsWith('.html')) continue;
        const conteudo = fs.readFileSync(path.join(pasta, nome), 'utf8').replace(/=\r?\n/g, '');
        if (conteudo.includes(contem)) return conteudo;
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

// Como esperarEmail, mas só aceita arquivos que não existiam em `antes` (use nomesEmails antes da requisição).
// O servidor apaga o link anterior ao gerar um novo, então pegar o e-mail antigo quebraria o teste.
async function esperarEmailNovo(servidor, contem, antes, tempoMs = 5000) {
  const pasta = path.join(servidor.dataDir, 'emails');
  const fim = Date.now() + tempoMs;
  while (Date.now() < fim) {
    if (fs.existsSync(pasta)) {
      for (const nome of fs.readdirSync(pasta).sort().reverse()) {
        if (!nome.endsWith('.html') || antes.has(nome)) continue;
        const conteudo = fs.readFileSync(path.join(pasta, nome), 'utf8').replace(/=\r?\n/g, '');
        if (conteudo.includes(contem)) return conteudo;
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

function nomesEmails(servidor) {
  const pasta = path.join(servidor.dataDir, 'emails');
  return new Set(fs.existsSync(pasta) ? fs.readdirSync(pasta) : []);
}

function todosEmails(servidor) {
  const pasta = path.join(servidor.dataDir, 'emails');
  if (!fs.existsSync(pasta)) return '';
  return fs.readdirSync(pasta).map((n) => fs.readFileSync(path.join(pasta, n), 'utf8')).join('\n');
}

module.exports = {
  SENHAS, NOMES_COOKIE, criarFixture, iniciarServidor, pedir, pedirCru, cookieDe, cookieDaResposta,
  lerDb, lerDbTexto, esperarEmail, esperarEmailNovo, nomesEmails, todosEmails, hashSenha, sha256, id, futuro, passado,
};
