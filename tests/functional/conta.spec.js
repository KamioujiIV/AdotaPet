// Fluxo 4: conta de quem adota e doa (cadastro, e-mail em modo arquivo, login, logout, troca de conta).
const { test, expect } = require('playwright/test');
const { gotoHome, evidence, uniqueEmail, signUpUI, logInUI, emailsTo, criarContaAPI } = require('./helpers');

const senhaA = 'senha-conta-a-123';
const senhaB = 'senha-conta-b-123';
const A = { name: 'Ana Teste', email: uniqueEmail('ana.conta'), password: senhaA };
let B;

test.describe.configure({ mode: 'serial' });

async function sair(page) {
  await page.getByRole('button', { name: 'Minha conta', exact: true }).click();
  await page.getByRole('button', { name: /Sair$/ }).first().click();
  await expect(page.getByRole('button', { name: 'Entrar', exact: true }).first()).toBeVisible();
}

test.describe('conta', () => {
  test.beforeAll(async ({ request }) => {
    B = await criarContaAPI(request, { name: 'Bruno Teste', email: uniqueEmail('bruno.conta'), password: senhaB });
  });

  test('cadastro pela interface entra direto e grava o e-mail de boas-vindas em modo arquivo', async ({ page }) => {
    await signUpUI(page, A);
    await expect(page.getByText('Olá, Ana!').first()).toBeVisible();
    await expect(page.getByText('Confirme seu e-mail')).toHaveCount(0);
    await evidence(page, 'conta-cadastro-logado');
    await expect.poll(() => emailsTo(A.email).length, { message: 'e-mail .eml de boas-vindas' }).toBeGreaterThan(0);
  });

  test('sair e entrar de novo com a mesma conta', async ({ page }) => {
    await logInUI(page, { email: A.email, password: senhaA });
    await expect(page.getByText('Olá, Ana!').first()).toBeVisible();
    await sair(page);
    await logInUI(page, { email: A.email, password: senhaA });
    await expect(page.getByText('Olá, Ana!').first()).toBeVisible();
  });

  test('senha errada mostra mensagem e não entra', async ({ page }) => {
    await logInUI(page, { email: A.email, password: 'senha-errada-999', esperarSessao: false });
    await expect(page.getByText('E-mail ou senha incorretos.')).toBeVisible();
    await expect(page.getByText('Olá, Ana!')).toHaveCount(0);
  });

  test('troca de conta na mesma aba não vaza dados da conta anterior', async ({ page }) => {
    await logInUI(page, { email: A.email, password: senhaA });
    await expect(page.getByText('Olá, Ana!').first()).toBeVisible();

    // Ana faz uma doação geral (fica salva no navegador, na chave adotapet:<e-mail>).
    await page.getByRole('button', { name: /Doações$/ }).first().click();
    await page.getByRole('button', { name: /^Doação geral/ }).click();
    await page.getByRole('textbox', { name: 'Outro valor em reais' }).fill('30');
    await page.getByRole('button', { name: /PIX/ }).first().click();
    await page.getByRole('button', { name: /^Continuar ·/ }).click();
    await page.getByRole('button', { name: /Já paguei/ }).click();
    await expect(page.getByText(/obrigad/i).first()).toBeVisible({ timeout: 15_000 });

    const chaveA = `adotapet:${A.email}`;
    const dadosA = await page.evaluate((k) => localStorage.getItem(k), chaveA);
    expect(dadosA, 'doação de Ana gravada na chave dela').toContain('"donations":[{');

    await sair(page);
    await logInUI(page, { email: B.email, password: senhaB });
    await expect(page.getByText('Olá, Bruno!').first()).toBeVisible();
    await evidence(page, 'conta-troca-bruno');

    const dadosB = await page.evaluate((k) => localStorage.getItem(k), `adotapet:${B.email}`);
    expect(dadosB ?? '', 'chave da Bruno não pode ter dados da Ana').not.toContain('"donations":[{');
    expect(await page.evaluate((k) => localStorage.getItem(k), chaveA)).toBe(dadosA);

    // Histórico no servidor: a conta da Bruno não tem doações (a da Ana continua só na dela).
    await page.getByRole('button', { name: /Doações$/ }).first().click();
    await expect(page.getByText('R$ 30,00')).toHaveCount(0);
    const historicoB = await (await page.request.get('/api/conta/historico')).json();
    expect(historicoB.donations).toHaveLength(0);
  });
});
