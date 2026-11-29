// Utilitários dos testes funcionais: navegação pela interface, evidências e leitura do modo arquivo.
const fs = require('fs');
const path = require('path');
const { expect } = require('playwright/test');

const RESULTS = path.join(__dirname, '..', '..', 'test-results');
const EVIDENCE = path.join(RESULTS, 'evidencias');

const FIXTURE_NAMES = ['Rex', 'Mia', 'Bolinha'];

function dataDir() {
  return fs.readFileSync(path.join(RESULTS, 'functional-data-dir.txt'), 'utf8').trim();
}

function uniqueEmail(tag) {
  return `${tag}.${Date.now()}.${Math.floor(Math.random() * 1e4)}@teste.local`;
}

async function evidence(page, name) {
  fs.mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: path.join(EVIDENCE, `${name}.png`), fullPage: true });
}

// Nomes dos cards da vitrine (botões "Adotar <nome>").
async function cardNames(page) {
  const texts = await page.locator('button', { hasText: /Adotar / }).allInnerTexts();
  return texts.map((t) => { const m = t.match(/Adotar\s+(.+)$/m); return m ? m[1].trim() : null; }).filter(Boolean);
}

// Só os pets cadastrados no fixture (ignora os de exemplo que a vitrine também mostra).
async function fixtureNames(page) {
  const all = await cardNames(page);
  return all.filter((n) => FIXTURE_NAMES.includes(n)).sort();
}

async function gotoHome(page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Todo animal merece um lar' })).toBeVisible();
}

async function openVitrine(page) {
  await gotoHome(page);
  await page.getByRole('button', { name: /Ver animais/ }).click();
  await expect(page.getByRole('heading', { name: 'Nossos amiguinhos' })).toBeVisible();
}

// Cadastro pela interface (aba Entrar > Cadastrar). Deixa a conta logada.
async function signUpUI(page, { name, email, password }) {
  await gotoHome(page);
  await page.getByRole('button', { name: 'Entrar', exact: true }).first().click();
  await page.getByRole('button', { name: /Cadastrar$/ }).first().click();
  await page.getByLabel('Nome completo').fill(name);
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.locator('input[type=password]').first().fill(password);
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
  // Modo arquivo: o servidor responde { user } e a interface entra direto (botão "Minha conta" só aparece logado).
  await expect(page.getByRole('button', { name: 'Minha conta', exact: true })).toBeVisible();
}

// Entrada pela interface (aba Entrar).
async function logInUI(page, { email, password, esperarSessao = true }) {
  await gotoHome(page);
  await page.getByRole('button', { name: 'Entrar', exact: true }).first().click();
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.locator('input[type=password]').first().fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).last().click();
  // Espera a sessão ficar ativa: sem isso, o próximo goto cancela a requisição de login.
  if (esperarSessao) await expect(page.getByRole('button', { name: 'Minha conta', exact: true })).toBeVisible();
}

// Lê os .eml gravados pelo modo arquivo (lib/mail.js) e devolve os textos que mencionam o destinatário.
function emailsTo(address) {
  const dir = path.join(dataDir(), 'emails');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.eml'))
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'))
    .filter((txt) => txt.includes(address));
}

module.exports = {
  FIXTURE_NAMES, RESULTS, dataDir, uniqueEmail, evidence, cardNames, fixtureNames,
  gotoHome, openVitrine, signUpUI, logInUI, emailsTo,
};

// Cria conta pela API (poupa cadastros, que têm limite de 10 por hora no servidor).
async function criarContaAPI(request, conta) {
  const r = await request.post('/api/conta/cadastro', { data: conta });
  if (!r.ok()) throw new Error(`cadastro via API falhou: ${r.status()} ${await r.text()}`);
  return conta;
}

module.exports.criarContaAPI = criarContaAPI;
