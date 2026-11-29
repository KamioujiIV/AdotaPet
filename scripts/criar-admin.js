// Cria um administrador pelo terminal: npm run criar-admin
// Também aceita variáveis: ADMIN_NAME, ADMIN_EMAIL e ADMIN_PASSWORD (útil em servidores).
const readline = require('readline');
const store = require('../lib/store');
const credentials = require('../lib/credentials');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ask(rl, question, hidden = false) {
  return new Promise((resolve) => {
    if (!hidden) return rl.question(question, (a) => resolve(a.trim()));
    const out = rl.output;
    rl._writeToOutput = (s) => out.write(s.includes(question) ? s : '*'.repeat(s.replace(/[\r\n]/g, '').length ? 1 : 0));
    rl.question(question, (a) => { rl._writeToOutput = (s) => out.write(s); out.write('\n'); resolve(a); });
  });
}

(async () => {
  let { ADMIN_NAME: name, ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (!name || !email || !password) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    console.log('Cadastro de administrador do AdotaPet\n');
    name = name || await ask(rl, 'Nome: ');
    email = email || await ask(rl, 'E-mail: ');
    password = password || await ask(rl, 'Senha (mínimo 8 caracteres): ', true);
    rl.close();
  }
  email = String(email).trim().toLowerCase();
  if (String(name).trim().length < 3) throw new Error('Nome muito curto.');
  if (!EMAIL_RE.test(email)) throw new Error('E-mail inválido.');
  if (String(password).length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');

  const [existing] = await store.table('admins').select({ email });
  if (existing) {
    await store.table('admins').update({ id: existing.id }, { name: String(name).trim() });
    await credentials.setPassword('admins', existing, password);
    console.log(`\nAdministrador ${email} já existia: nome e senha atualizados.`);
  } else {
    // Criado já confirmado no Supabase Auth (sem e-mail de confirmação).
    const cred = await credentials.newCredentials(email, password, { confirm: false });
    await store.table('admins').insert({ name: String(name).trim(), email, ...cred });
    console.log(`\nAdministrador ${email} criado.`);
  }
  console.log(store.kind === 'supabase' ? 'Salvo no Supabase (tabela admins).' : 'Salvo em data/db.json (Supabase não configurado no .env).');
  console.log('Entre em http://localhost:3000/admin.html');
})().catch((err) => { console.error('Erro:', err.message); process.exit(1); });
