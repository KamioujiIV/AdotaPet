// Sobe o servidor em modo arquivo para os testes funcionais (chamado pelo webServer do Playwright).
// Limpa as variáveis do Supabase/SMTP antes de carregar o servidor, para nunca cair no banco remoto.
const fs = require('fs');
const path = require('path');
const { createFixture } = require('./fixture');

for (const name of ['SUPABASE_URL', 'VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SECRET_KEY',
  'SUPABASE_SERVICE_ROLE_KEY', 'SMTP_SERVICE', 'SMTP_USER', 'SMTP_PASS']) delete process.env[name];

const { dataDir } = createFixture();
process.env.DATA_DIR = dataDir;
process.env.PORT = process.env.PORT || '3960';

const outDir = path.join(__dirname, '..', '..', 'test-results');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'functional-data-dir.txt'), dataDir);

require(path.join(__dirname, '..', '..', 'server.js'));
