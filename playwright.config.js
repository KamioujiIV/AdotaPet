// Testes funcionais no navegador (modo arquivo, sem Supabase). Ver tests/functional/.
// Usa o Chromium do Playwright. Se a versão exigida pelo pacote não estiver instalada,
// usa o Chromium mais recente já baixado no cache do Playwright (ms-playwright).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { defineConfig, devices } = require('playwright/test');

const PORT = Number(process.env.PORT_FUNCIONAL || 3960);

function chromiumExecutable() {
  if (process.env.PW_CHROMIUM_PATH) return process.env.PW_CHROMIUM_PATH;
  const { chromium } = require('playwright');
  if (fs.existsSync(chromium.executablePath())) return undefined;
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH
    || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'ms-playwright');
  if (!fs.existsSync(cache)) return undefined;
  const dirs = fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    for (const rel of ['chrome-win64/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
      const exe = path.join(cache, d, rel);
      if (fs.existsSync(exe)) return exe;
    }
  }
  return undefined;
}

const executablePath = chromiumExecutable();

module.exports = defineConfig({
  testDir: 'tests/functional',
  testMatch: '**/*.spec.js',
  outputDir: 'test-results/artifacts',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [
    ['list'],
    ['json', { outputFile: 'test-results/relatorio.json' }],
    ['html', { outputFolder: 'test-results/relatorio-html', open: 'never' }],
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    screenshot: 'on',
    trace: 'retain-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    geolocation: { latitude: -23.55, longitude: -46.63 },
    permissions: ['geolocation'],
    launchOptions: executablePath ? { executablePath } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'node tests/functional/start-server.js',
    url: `http://localhost:${PORT}/api/saude`,
    env: { PORT: String(PORT) },
    reuseExistingServer: false,
    timeout: 30_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
