// Carrega variáveis do arquivo .env (se existir) sem depender de pacotes extras.
const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const pickEnv = (...names) => names.map((n) => (process.env[n] || '').trim()).find(Boolean) || '';

const SUPABASE_URL = pickEnv('SUPABASE_URL', 'VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
const SUPABASE_PUBLIC_KEY = pickEnv(
  'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY',
  'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
);
// Chave secreta: só no servidor. Dá acesso total ao banco (ignora o RLS).
const SUPABASE_SECRET_KEY = pickEnv('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY');

module.exports = { pickEnv, SUPABASE_URL, SUPABASE_PUBLIC_KEY, SUPABASE_SECRET_KEY };
