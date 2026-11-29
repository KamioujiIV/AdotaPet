// Teste das rotas do servidor (pets, doação, conta, denúncia, ajuda "não lembro o e-mail", senha pelo admin).
// Uso: node scripts/testar-rotas.js — sobe o servidor em modo arquivo (sem Supabase/SMTP) numa pasta temporária
// (DATA_DIR), sem tocar em data/, e apaga essa pasta no fim.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'adotapet-teste-')), 'data');

// Zera tudo que levaria ao Supabase ou ao SMTP de verdade (o .env não sobrescreve variáveis já definidas).
const env = { ...process.env, PORT: '3918', DATA_DIR: DATA };
for (const k of ['SUPABASE_URL', 'VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'SMTP_SERVICE', 'SMTP_HOST']) env[k] = '';

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const id = () => crypto.randomUUID();
const ngoId = id(), petComPedido = id(), petLivre = id(), token = crypto.randomBytes(32).toString('hex');
const adminId = id(), adminToken = crypto.randomBytes(32).toString('hex');
const future = new Date(Date.now() + 864e5).toISOString();
fs.mkdirSync(DATA);
fs.writeFileSync(path.join(DATA, 'db.json'), JSON.stringify({
  ngo_requests: [{ id: ngoId, name: 'ONG Teste', email: 'ong@teste.local', status: 'approved', city: 'Criciúma' }],
  ngo_sessions: [{ tokenHash: sha(token), ngoId, expiresAt: future }],
  admins: [{ id: adminId, name: 'Admin Teste', email: 'admin@teste.local' }],
  admin_sessions: [{ tokenHash: sha(adminToken), adminId, expiresAt: future }],
  pets: [
    { id: petComPedido, ngoId, name: 'Com pedido', status: 'available' },
    { id: petLivre, ngoId, name: 'Livre', status: 'available' },
  ],
  adoption_requests: [{ id: id(), petId: petComPedido, ngoId, status: 'approved', adopterEmail: 'a@teste.local' }],
}));

const base = 'http://localhost:3918';
const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });

(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(`${base}/api/saude`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  assert.equal((await (await fetch(`${base}/api/saude`)).json()).banco, 'file', 'o servidor precisa estar em modo arquivo');

  const ong = { cookie: `adotapet_ong=${token}` };
  const del = (pet) => fetch(`${base}/api/ongs/painel/pets/${pet}`, { method: 'DELETE', headers: ong });
  assert.equal((await del(petComPedido)).status, 409, 'pet com pedido não pode ser excluído');
  assert.equal((await del(petLivre)).status, 200, 'pet sem pedido pode ser excluído');

  const doar = (headers = {}) => fetch(`${base}/api/doacoes`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ ngoId, amount: 100000, method: 'pix', donorName: 'Falso', donorEmail: 'falso@teste.local' }),
  });
  assert.equal((await doar()).status, 401, 'doação sem login é recusada');

  const senha = crypto.randomBytes(9).toString('hex'), nova = crypto.randomBytes(9).toString('hex');
  const post = (url, body, headers = {}) => fetch(`${base}${url}`, { method: url === '/api/conta/senha' ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const su = await post('/api/conta/cadastro', { name: 'Pessoa Teste', email: 'pessoa@teste.local', password: senha });
  assert.equal(su.status, 201, 'cadastro aceito');
  assert.equal((await su.clone().json()).user?.email, 'pessoa@teste.local', 'cadastro devolve { user } no modo arquivo');
  assert.ok(su.headers.get('set-cookie'), 'modo arquivo: cadastro novo abre sessão');
  const cookie = su.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('/api/conta/login', { email: 'pessoa@teste.local', password: 'errada123' })).status, 401, 'senha errada é recusada');
  const troca = await post('/api/conta/senha', { current: senha, next: nova }, { cookie });
  assert.equal(troca.status, 200, 'troca de senha');
  // A troca reemite a sessão desta pessoa: a partir daqui vale o cookie novo.
  const cookieNovo = troca.headers.get('set-cookie').split(';')[0];
  assert.equal((await post('/api/conta/login', { email: 'pessoa@teste.local', password: nova })).status, 200, 'entra com a senha nova');
  assert.equal((await doar({ cookie: cookieNovo })).status, 201, 'doação logada é aceita');
  const [don] = JSON.parse(fs.readFileSync(path.join(DATA, 'db.json'), 'utf8')).donations;
  assert.equal(don.donorEmail, 'pessoa@teste.local', 'o doador vem da conta, não do corpo da requisição');

  // Denúncia com vários tipos (ngoId evita a busca do local no mapa, que usa a internet).
  const denuncia = (type, otherReason) => post('/api/denuncias', { type, otherReason, ngoId, place: 'Rua Teste, 100', description: 'Descrição de teste com mais de vinte caracteres.' });
  assert.equal((await denuncia(['abandono', 'fome'])).status, 201, 'denúncia com vários tipos');
  assert.equal((await denuncia(['abandono', 'inventado'])).status, 400, 'tipo inválido é recusado');
  const rep = JSON.parse(fs.readFileSync(path.join(DATA, 'db.json'), 'utf8')).reports[0];
  assert.equal(rep.type, 'abandono,fome', 'tipos gravados juntos');
  assert.equal((await denuncia(['outro'])).status, 400, '"Outro" sem dizer qual é recusado');
  assert.equal((await denuncia(['outro'], 'Cão preso no telhado')).status, 201, '"Outro" com o motivo');
  const outro = JSON.parse(fs.readFileSync(path.join(DATA, 'db.json'), 'utf8')).reports[1];
  assert.ok(outro.description.startsWith('Outro motivo: Cão preso no telhado'), 'motivo vai no começo da descrição');

  // "Não lembro o e-mail" → pedido no painel do admin.
  // Esgota o limite do "Esqueci minha senha": o pedido de ajuda precisa continuar funcionando.
  for (let i = 0; i < 6; i++) await post('/api/senha/esqueci', { email: `x${i}@teste.local` });
  assert.equal((await post('/api/senha/esqueci', { email: 'y@teste.local' })).status, 429, 'limite do esqueci atingido');
  assert.equal((await post('/api/senha/ajuda', { name: 'Pessoa Teste', phone: '123', details: 'curto' })).status, 400, 'pedido de ajuda incompleto é recusado');
  assert.equal((await post('/api/senha/ajuda', { name: 'Pessoa Teste', phone: '(48)99999-0000', details: 'Criei a conta em março e adotei a Luna.' })).status, 201, 'pedido de ajuda aceito');
  const adm = { cookie: `adotapet_admin=${adminToken}` };
  const get = (url, headers) => fetch(`${base}${url}`, { headers });
  const { requests: ajuda } = await (await get('/api/admin/ajuda', adm)).json();
  assert.equal(ajuda.length, 1, 'pedido aparece para o admin');
  assert.equal((await post(`/api/admin/ajuda/${ajuda[0].id}/resolver`, {}, adm)).status, 200, 'admin resolve o pedido');
  assert.equal((await post(`/api/admin/ajuda/${ajuda[0].id}/resolver`, {}, adm)).status, 409, 'não resolve duas vezes');

  // Admin troca a senha de uma conta pessoal sem a senha atual; sem login de admin, não pode.
  const { accounts } = await (await get('/api/admin/contas?q=pessoa%20teste', adm)).json();
  const pessoa = accounts.find((a) => a.kind === 'user' && a.email === 'pessoa@teste.local');
  assert.ok(pessoa, 'busca encontra a conta pelo nome');
  const peloAdmin = crypto.randomBytes(9).toString('hex');
  assert.equal((await post('/api/admin/contas/senha', { kind: 'user', id: pessoa.id, password: peloAdmin })).status, 401, 'sem admin não troca senha');
  assert.equal((await post('/api/admin/contas/senha', { kind: 'user', id: pessoa.id, password: peloAdmin }, adm)).status, 200, 'admin troca a senha');
  assert.equal((await post('/api/conta/login', { email: 'pessoa@teste.local', password: peloAdmin })).status, 200, 'entra com a senha definida pelo admin');
  assert.equal((await post('/api/conta/login', { email: 'pessoa@teste.local', password: nova })).status, 401, 'senha anterior deixa de valer');

  console.log('OK: 26 verificações passaram');
})().catch((err) => { console.error('FALHOU:', err.message); process.exitCode = 1; }).finally(() => {
  // Apaga data/ só depois que o servidor terminou (no Windows ele ainda pode gravar e-mails logo após o kill).
  server.once('exit', () => fs.rmSync(path.dirname(DATA), { recursive: true, force: true }));
  server.kill();
});
