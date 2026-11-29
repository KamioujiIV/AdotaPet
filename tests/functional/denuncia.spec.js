// Fluxo 3: denúncia de maus-tratos (tipos, "Outro", envio com vários tipos).
const { test, expect } = require('playwright/test');
const { gotoHome, evidence } = require('./helpers');

const TIPOS = [
  'Maus-tratos', 'Abandono', 'Preso ou acorrentado', 'Sem água ou comida', 'Animal ferido', 'Atropelado',
  'Doente sem tratamento', 'Envenenamento', 'Exposto a sol ou chuva', 'Acúmulo de animais', 'Rinha ou briga',
  'Venda ou criação irregular', 'Outro',
];

async function abrirDenuncia(page) {
  await gotoHome(page);
  await page.getByRole('button', { name: /Denúncias$/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Denuncie maus-tratos' })).toBeVisible();
}

test.describe('denúncia', () => {
  test('mostra os 13 tipos de situação', async ({ page }) => {
    await abrirDenuncia(page);
    for (const tipo of TIPOS) {
      await expect(page.getByRole('button', { name: tipo, exact: true }).first(), `tipo "${tipo}"`).toBeVisible();
    }
    expect(TIPOS).toHaveLength(13);
  });

  test('"Outro" exige o motivo antes de enviar', async ({ page }) => {
    await abrirDenuncia(page);
    await page.getByRole('button', { name: /Outro$/ }).first().click();
    await page.getByRole('textbox', { name: 'Local' }).fill('Rua das Flores, 10, São Paulo');
    await page.getByRole('textbox', { name: /Descreva a situação/ }).fill('Animal visto sozinho há três dias perto do portão.');
    const enviar = page.getByRole('button', { name: 'Enviar denúncia' });
    await expect(enviar).toBeDisabled();
    await expect(page.getByText(/qual é o outro motivo/)).toBeVisible();
    await page.getByLabel('Qual é o outro motivo?').fill('Cão preso em telhado');
    await expect(enviar).toBeEnabled();
    await evidence(page, 'denuncia-outro-liberado');
  });

  test('envio com vários tipos é aceito e devolve protocolo', async ({ page }) => {
    // O envio chama geocode() (Nominatim externo, timeouts de 8 s com novas tentativas): sem internet leva ~1 min.
    test.setTimeout(180_000);
    await abrirDenuncia(page);
    for (const tipo of ['Maus-tratos', 'Abandono', 'Doente sem tratamento']) {
      await page.getByRole('button', { name: tipo, exact: true }).click();
    }
    await page.getByRole('textbox', { name: 'Local' }).fill('Rua das Flores, 10, São Paulo');
    await page.getByRole('textbox', { name: /Descreva a situação/ }).fill('Cachorro magro, amarrado sem água no quintal dos fundos.');
    const enviar = page.getByRole('button', { name: 'Enviar denúncia' });
    await expect(enviar).toBeEnabled();
    await enviar.click();
    // O protocolo aparece no cartão de confirmação e de novo na lista "Suas denúncias": basta o do cartão.
    await expect(page.getByRole('heading', { name: 'Denúncia enviada' })).toBeVisible();
    await expect(page.getByText('Ela foi encaminhada para a ONG Abrigo Esperança Teste')).toBeVisible();
    await expect(page.getByText(/DEN-\d{4}-\d{6}/).first()).toBeVisible();
    await evidence(page, 'denuncia-enviada');
  });
});
