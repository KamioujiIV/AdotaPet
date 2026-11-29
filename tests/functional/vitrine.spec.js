// Fluxo 1: vitrine de pets (lista, busca, filtros, "Limpar", estado vazio).
const { test, expect } = require('playwright/test');
const { openVitrine, fixtureNames, cardNames, evidence } = require('./helpers');

test.describe('vitrine', () => {
  test.beforeEach(async ({ page }) => {
    await openVitrine(page);
  });

  test('lista carrega com os pets disponíveis do banco e esconde os ocultos e adotados', async ({ page }) => {
    await expect(page.getByRole('button', { name: /Adotar Rex/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Adotar Mia/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Adotar Bolinha/ })).toBeVisible();
    const names = await cardNames(page);
    expect(names).not.toContain('Oculto');
    expect(names).not.toContain('Adotado');
    await evidence(page, 'vitrine-lista');
  });

  test('vitrine mostra somente pets vindos do banco (sem pets de exemplo)', async ({ page }) => {
    // Falha esperada hoje: app.js (const PETS, renderVals: ALL = [...remotePets, ...PETS]) sempre inclui os 6 pets de exemplo.
    const names = await cardNames(page);
    expect(names.sort()).toEqual(['Bolinha', 'Mia', 'Rex']);
  });

  test('busca por nome filtra a lista', async ({ page }) => {
    const busca = page.getByRole('searchbox', { name: 'Buscar animais' });
    await busca.fill('Mia');
    await expect.poll(() => fixtureNames(page)).toEqual(['Mia']);
    await busca.fill('');
    await expect.poll(() => fixtureNames(page)).toEqual(['Bolinha', 'Mia', 'Rex']);
  });

  test('busca ignora acento e casa com o nome da ONG', async ({ page }) => {
    const busca = page.getByRole('searchbox', { name: 'Buscar animais' });
    await busca.fill('esperanca');
    await expect.poll(() => fixtureNames(page)).toEqual(['Bolinha', 'Mia', 'Rex']);
  });

  test('busca por raça encontra só o pet correspondente', async ({ page }) => {
    await page.getByRole('searchbox', { name: 'Buscar animais' }).fill('vira-lata');
    await expect.poll(() => fixtureNames(page)).toEqual(['Rex']);
  });

  test('filtro de espécie restringe a lista', async ({ page }) => {
    await page.getByRole('button', { name: /Filtros/ }).first().click();
    await page.getByRole('button', { name: 'Gato', exact: true }).click();
    await expect.poll(() => fixtureNames(page)).toEqual(['Mia']);
  });

  test('filtros de espécie e sexo combinam (E)', async ({ page }) => {
    await page.getByRole('button', { name: /Filtros/ }).first().click();
    await page.getByRole('button', { name: 'Cachorro', exact: true }).click();
    await page.getByRole('button', { name: 'Macho', exact: true }).click();
    await expect.poll(() => fixtureNames(page)).toEqual(['Rex']);
  });

  test('filtros de porte e idade combinam (Pequeno + Filhote)', async ({ page }) => {
    await page.getByRole('button', { name: /Filtros/ }).first().click();
    await page.getByRole('button', { name: 'Pequeno', exact: true }).click();
    await page.getByRole('button', { name: 'Filhote', exact: true }).click();
    await expect.poll(() => fixtureNames(page)).toEqual(['Mia']);
  });

  test('filtro de saúde (Vacinado) combina com espécie', async ({ page }) => {
    await page.getByRole('button', { name: /Filtros/ }).first().click();
    await page.getByRole('button', { name: 'Vacinado', exact: true }).click();
    await expect.poll(() => fixtureNames(page)).toEqual(['Mia', 'Rex']);
    await page.getByRole('button', { name: 'Gato', exact: true }).click();
    await expect.poll(() => fixtureNames(page)).toEqual(['Mia']);
  });

  test('clicar de novo no filtro marcado desmarca', async ({ page }) => {
    await page.getByRole('button', { name: /Filtros/ }).first().click();
    await page.getByRole('button', { name: 'Coelho', exact: true }).click();
    await expect.poll(() => fixtureNames(page)).toEqual(['Bolinha']);
    await page.getByRole('button', { name: 'Coelho', exact: true }).click();
    await expect.poll(() => fixtureNames(page)).toEqual(['Bolinha', 'Mia', 'Rex']);
  });

  test('"Limpar" zera busca e filtros', async ({ page }) => {
    await page.getByRole('searchbox', { name: 'Buscar animais' }).fill('Rex');
    await page.getByRole('button', { name: /Filtros/ }).first().click();
    await page.getByRole('button', { name: 'Cachorro', exact: true }).click();
    await expect.poll(() => fixtureNames(page)).toEqual(['Rex']);
    await page.getByRole('button', { name: 'Limpar', exact: true }).click();
    await expect(page.getByRole('searchbox', { name: 'Buscar animais' })).toHaveValue('');
    await expect(page.getByRole('button', { name: 'Cachorro', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => fixtureNames(page)).toEqual(['Bolinha', 'Mia', 'Rex']);
  });

  test('estado vazio aparece sem resultado e some ao limpar', async ({ page }) => {
    await page.getByRole('searchbox', { name: 'Buscar animais' }).fill('zzz-sem-resultado');
    await expect(page.getByText('Nenhum animal com esses filtros.')).toBeVisible();
    await evidence(page, 'vitrine-estado-vazio');
    await page.getByText('Nenhum animal com esses filtros.').getByRole('button', { name: 'Limpar' }).click();
    await expect(page.getByText('Nenhum animal com esses filtros.')).toHaveCount(0);
    await expect.poll(() => fixtureNames(page)).toEqual(['Bolinha', 'Mia', 'Rex']);
  });
});
