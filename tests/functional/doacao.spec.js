// Fluxo 2: doação (validação de valor e de campos do cartão, CVV, cartão legível em 390px).
const { test, expect } = require('playwright/test');
const { gotoHome, evidence, uniqueEmail, logInUI, criarContaAPI } = require('./helpers');

const senha = 'senha-doacao-123';
let conta;

test.beforeAll(async ({ request }) => {
  conta = await criarContaAPI(request, { name: 'Ana Doadora', email: uniqueEmail('ana.doacao'), password: senha, phone: '(11)98765-4321' });
});

async function irParaDoacao(page) {
  await gotoHome(page);
  await page.getByRole('button', { name: /Doações$/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Apoie a causa' })).toBeVisible();
  await page.getByRole('button', { name: /Encontrar ONGs perto de mim/ }).click();
  await expect(page.getByRole('button', { name: /Abrigo Esperança Teste/ })).toBeVisible();
  await page.getByRole('button', { name: /Abrigo Esperança Teste/ }).click();
}

async function irParaCartao(page, valor = '50') {
  await irParaDoacao(page);
  await page.getByRole('textbox', { name: 'Outro valor em reais' }).fill(valor);
  await page.getByRole('button', { name: /^Cartão/ }).first().click();
  await page.getByRole('button', { name: /^Continuar ·/ }).click();
  await expect(page.getByLabel('Número do cartão')).toBeVisible();
}

test.describe('doação', () => {
  test('valor fora da faixa bloqueia a doação e mostra o motivo', async ({ page }) => {
    await irParaDoacao(page);
    const valor = page.getByRole('textbox', { name: 'Outro valor em reais' });
    await valor.fill('0');
    await expect(page.getByText(/Mínimo de R\$\s?1,00/).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Mínimo de R\$\s?1,00/ })).toBeDisabled();
    await valor.fill('100001');
    await expect(page.getByText(/Máximo de R\$\s?100\.000,00/).first()).toBeVisible();
    // Campo limpo volta ao valor pré-selecionado (R$ 50), que é válido.
    await valor.fill('');
    await expect(page.getByRole('button', { name: /Entrar para doar · R\$\s?50,00/ })).toBeEnabled();
    await evidence(page, 'doacao-valor-invalido');
  });

  test('valor válido libera "Entrar para doar" sem login', async ({ page }) => {
    await irParaDoacao(page);
    await page.getByRole('textbox', { name: 'Outro valor em reais' }).fill('25');
    await expect(page.getByRole('button', { name: /Entrar para doar · R\$\s?25,00/ })).toBeEnabled();
  });

  test('cartão: CVV aceita no máximo 3 dígitos', async ({ page }) => {
    await logInUI(page, { email: conta.email, password: senha });
    await irParaCartao(page);
    const cvv = page.getByLabel('CVV');
    await cvv.fill('12345');
    await expect(cvv).toHaveValue('123');
    await cvv.fill('12a');
    await expect(cvv).toHaveValue('12');
  });

  test('cartão: lista o que falta e só paga com todos os campos válidos', async ({ page }) => {
    await logInUI(page, { email: conta.email, password: senha });
    await irParaCartao(page);
    const pagar = page.getByRole('button', { name: /Pagar R\$\s?50,00/ });
    await expect(pagar).toBeDisabled();
    await expect(page.getByText(/Falta informar/)).toContainText('o número do cartão');
    await page.getByLabel('Número do cartão').fill('4111111111111111');
    await page.getByLabel('Nome impresso no cartão').fill('ANA DOADORA');
    await page.getByLabel('Validade').fill('1230');
    await expect(page.getByLabel('Validade')).toHaveValue('12/30');
    await page.getByLabel('CVV').fill('123');
    await expect(pagar).toBeEnabled();
    await evidence(page, 'doacao-cartao-pronto');
    await pagar.click();
    await expect(page.getByText(/obrigad/i).first()).toBeVisible({ timeout: 15_000 });
    const historico = await page.request.get('/api/conta/historico');
    const { donations } = await historico.json();
    expect(donations.some((d) => d.amountCents === 5000 && d.status === 'confirmed')).toBe(true);
  });

  test.describe('390px', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('cartão legível em 390px: sem rolagem horizontal e número visível', async ({ page }) => {
      await logInUI(page, { email: conta.email, password: senha });
      await irParaCartao(page);
      await page.getByLabel('Número do cartão').fill('5555555555554444');
      await page.getByLabel('Nome impresso no cartão').fill('ANA DOADORA');
      await expect(page.getByText('5555 5555 5555 4444')).toBeVisible();
      const largura = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(largura, 'rolagem horizontal na página').toBeLessThanOrEqual(390);
      const box = await page.getByText('5555 5555 5555 4444').boundingBox();
      expect(box.x, 'número cortado à esquerda').toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, 'número cortado à direita').toBeLessThanOrEqual(390 - 16 + 1);
      const cortado = await page.getByText('5555 5555 5555 4444').evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(cortado, 'número do cartão com overflow').toBe(false);
      await evidence(page, 'doacao-cartao-390');
    });
  });
});
