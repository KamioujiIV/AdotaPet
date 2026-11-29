// Busca "Encontrar ONGs perto de mim": cada ONG mostra um ícone clicável por rede social (campo `redes` da API).
// A API /api/abrigos é simulada com page.route (o modo arquivo não tem ONG com redes cadastradas).
const { test, expect } = require('playwright/test');
const { gotoHome } = require('./helpers');

const COM_REDES = {
  id: 'ap/teste-redes-1', name: 'Abrigo Redes Teste', lat: -23.56, lng: -46.64, address: 'Rua das Redes, 20 — São Paulo',
  phone: '(11)91234-0000', origem: 'adotapet', aproximada: false, ngoId: 'teste-redes-1', email: 'redes@abrigo.teste', site: '',
  redes: [{ tipo: 'instagram', url: 'https://www.instagram.com/abrigoredesteste/' }],
};

// Cartão da ONG: o bloco mais interno com o nome e o "Como chegar".
function cartao(page, nome) {
  return page.locator('div')
    .filter({ has: page.getByText(nome, { exact: true }) })
    .filter({ has: page.getByRole('link', { name: 'Como chegar' }) })
    .last();
}

test.describe('redes sociais da ONG na busca por localização', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/abrigos**', (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ places: [COM_REDES] }),
    }));
    // Nome da cidade (reverso do GPS): evita depender do Nominatim real.
    await page.route('https://nominatim.openstreetmap.org/**', (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ address: { city: 'São Paulo', 'ISO3166-2-lvl4': 'BR-SP' } }),
    }));
  });

  test('ícone do Instagram aparece no cartão com href, target _blank, rel noopener noreferrer e nome acessível', async ({ page }) => {
    await gotoHome(page);
    await page.getByRole('button', { name: /Doações$/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Apoie a causa' })).toBeVisible();
    await page.getByRole('button', { name: /Encontrar ONGs perto de mim/ }).click();
    await expect(page.getByRole('button', { name: /Abrigo Redes Teste/ })).toBeVisible();

    await page.getByRole('button', { name: /ONGs$/ }).first().click();
    const card = cartao(page, 'Abrigo Redes Teste');
    await expect(card).toBeVisible();
    const instagram = card.getByRole('link', { name: 'Instagram de Abrigo Redes Teste', exact: true });
    await expect(instagram).toBeVisible();
    await expect(instagram).toHaveAttribute('href', 'https://www.instagram.com/abrigoredesteste/');
    await expect(instagram).toHaveAttribute('target', '_blank');
    await expect(instagram).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(instagram).toHaveAttribute('title', 'Instagram');
    // Os botões que já existiam continuam no cartão.
    await expect(card.getByRole('link', { name: 'Como chegar' })).toBeVisible();
    await expect(card.getByText('Doar', { exact: true })).toBeVisible();
  });
});
