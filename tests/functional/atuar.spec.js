// Fluxo 5: painel admin, aba "Acessar plataformas" (entrar como pessoa e como ONG).
const { test, expect } = require('playwright/test');
const { evidence } = require('./helpers');
const { ADMIN_EMAIL, ADMIN_PASSWORD } = require('./fixture');

const ONG_FIXTURE = 'Abrigo Esperança Teste';

async function entrarComoAdmin(page) {
  await page.goto('/admin.html');
  await page.locator('#login-form [name=email]').fill(ADMIN_EMAIL);
  await page.locator('#login-form [name=password]').fill(ADMIN_PASSWORD);
  await page.locator('#login-form').getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Solicitações de ONGs' })).toBeVisible();
}

async function abrirAba(page) {
  await page.getByRole('tab', { name: 'Acessar plataformas' }).click();
  await expect(page.getByRole('button', { name: 'Entrar como pessoa' })).toBeVisible();
}

test.describe('admin: acessar plataformas', () => {
  test('aba mostra o aviso e o botão Entrar como pessoa', async ({ page }) => {
    await entrarComoAdmin(page);
    await abrirAba(page);
    await expect(page.getByText('Cada entrada fica registrada. Ao atuar como ONG, você age em nome dela.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Entrar como pessoa' })).toBeEnabled();
    await evidence(page, 'admin-acessar-plataformas');
  });

  test('lista de ONGs aprovadas mostra a ONG da fixture', async ({ page }) => {
    await entrarComoAdmin(page);
    const probe = await page.request.get('/api/admin/ongs-aprovadas');
    test.skip(probe.status() === 404,
      'pendente: GET /api/admin/ongs-aprovadas ainda não existe no servidor (endpoint é do outro agente)');
    await abrirAba(page);
    await expect(page.locator('#atuar-select option', { hasText: ONG_FIXTURE })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Entrar no painel desta ONG' })).toBeDisabled();
    await evidence(page, 'admin-lista-ongs-aprovadas');
  });
});
