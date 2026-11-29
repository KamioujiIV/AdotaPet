// Isolamento dos testes unitários: DATA_DIR temporário e nenhuma credencial real.
// Deve ser o primeiro require de cada arquivo de teste: lib/env.js lê o .env ao ser carregado, e uma
// variável já presente em process.env (mesmo vazia) impede que o .env sobrescreva o valor.
const fs = require('fs');
const os = require('os');
const path = require('path');

const VARS_EM_BRANCO = [
  'SUPABASE_URL', 'VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY',
  'SMTP_HOST', 'SMTP_SERVICE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_PORT', 'SMTP_SECURE',
  'EMAIL_FROM_NAME', 'EMAIL_FROM_ADDRESS', 'EMAIL_REPLY_TO', 'EMAIL_TEAM_NAME', 'EMAIL_LOGO_URL',
  'EMAIL_CONTACT_PHONE', 'EMAIL_CONTACT_WHATSAPP', 'EMAIL_CONTACT_EMAIL', 'EMAIL_INSTAGRAM', 'EMAIL_ADDRESS',
  'SITE_URL', 'PORT',
];

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adotapet-unit-'));
for (const k of VARS_EM_BRANCO) process.env[k] = '';
process.env.DATA_DIR = tmp;

// Define variáveis para um trecho e restaura o estado anterior ao terminar (inclusive se lançar erro).
function comEnv(vars, fn) {
  const anterior = {};
  for (const k of Object.keys(vars)) {
    anterior[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  try { return fn(); } finally {
    for (const k of Object.keys(anterior)) {
      if (anterior[k] === undefined) delete process.env[k];
      else process.env[k] = anterior[k];
    }
  }
}

function limpar() {
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.on('exit', limpar);

module.exports = { tmp, comEnv, limpar, VARS_EM_BRANCO };
