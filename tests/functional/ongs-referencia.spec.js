// Busca "Encontrar ONGs perto de mim": ONG do catálogo de referência (origem 'catalogo') aparece com selo,
// sem botão Doar e sem entrar nas opções de doação; site vira link "Ver site".
// A API /api/abrigos é simulada com page.route (o modo arquivo não tem a ONG de catálogo real).
const { test, expect } = require('playwright/test');
const { gotoHome, evidence } = require('./helpers');

const BANCO = { id: 'ap/teste-referencia-1', name: 'Abrigo Cadastrado Teste', lat: -23.56, lng: -46.64, address: 'Rua das Patas, 10 — São Paulo', phone: '(11)91234-5678', origem: 'adotapet', aproximada: false, ngoId: 'teste-referencia-1', email: 'contato@abrigo.teste', site: '' };
const CATALOGO = { id: 'cat/7', name: 'Abrigo Referência Teste', lat: -23.55, lng: -46.60, address: 'São Paulo — SP (localização aproximada, centro da cidade)', phone: '', origem: 'catalogo', aproximada: true, ngoId: null, email: '', site: 'https://abrigo-referencia.exemplo.org.br/' };
// Resposta antiga (sem origem/aproximada/ngoId): deve ser tratada como cadastrada.
const ANTIGA = { id: 'ap/antiga-1', name: 'ONG Antiga Teste', lat: -23.57, lng: -46.65, address: 'Av. Antiga, 5', phone: '(11)98888-7777' };

// Cartão da ONG: o bloco mais interno com o nome e o "Como chegar" (grade e tela são ancestrais, vêm antes).
function cartao(page, nome) {
  return page.locator('div')
    .filter({ has: page.getByText(nome, { exact: true }) })
    .filter({ has: page.getByRole('link', { name: 'Como chegar' }) })
    .last();
}

test.describe('ONGs de referência na busca por localização', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/abrigos**', (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ places: [BANCO, CATALOGO, ANTIGA] }),
    }));
    // Nome da cidade (reverso do GPS): evita depender do Nominatim real.
    await page.route('https://nominatim.openstreetmap.org/**', (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ address: { city: 'São Paulo', 'ISO3166-2-lvl4': 'BR-SP' } }),
    }));
  });

  test('item do catálogo tem selo, sem Doar e com link Ver site; banco e antiga seguem como antes', async ({ page }) => {
    await gotoHome(page);
    await page.getByRole('button', { name: /Doações$/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Apoie a causa' })).toBeVisible();
    await page.getByRole('button', { name: /Encontrar ONGs perto de mim/ }).click();
    await expect(page.getByRole('button', { name: /Abrigo Cadastrado Teste/ })).toBeVisible();

    // Opções de doação: só ONG cadastrada (inclui a antiga, sem campos novos).
    await expect(page.getByRole('button', { name: /Abrigo Referência Teste/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /ONG Antiga Teste/ })).toBeVisible();

    // Cartões na tela de ONGs.
    await page.getByRole('button', { name: /ONGs$/ }).first().click();
    const catalogo = cartao(page, 'Abrigo Referência Teste');
    await expect(catalogo).toBeVisible();
    await expect(catalogo.getByText('Referência · localização aproximada', { exact: true })).toBeVisible();
    await expect(catalogo.getByText('Doar', { exact: true })).toHaveCount(0);
    const site = catalogo.getByRole('link', { name: 'Ver site', exact: true });
    await expect(site).toHaveAttribute('href', 'https://abrigo-referencia.exemplo.org.br/');
    await expect(site).toHaveAttribute('target', '_blank');
    await expect(site).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(catalogo.getByRole('link', { name: 'Como chegar' })).toBeVisible();

    const banco = cartao(page, 'Abrigo Cadastrado Teste');
    await expect(banco).toBeVisible();
    await expect(banco.getByText('Referência · localização aproximada', { exact: true })).toHaveCount(0);
    await expect(banco.getByText('Doar', { exact: true })).toBeVisible();
    await expect(banco.getByRole('link', { name: 'Ver site' })).toHaveCount(0);

    const antiga = cartao(page, 'ONG Antiga Teste');
    await expect(antiga.getByText('Doar', { exact: true })).toBeVisible();
    await expect(antiga.getByText('Referência · localização aproximada', { exact: true })).toHaveCount(0);

    await evidence(page, 'ongs-referencia-catalogo');
  });
});
