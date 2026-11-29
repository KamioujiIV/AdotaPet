// Fluxo 5: painel da ONG (login de ONG aprovada, pets, pedidos de adoção).
const { test, expect, request: pwRequest } = require('playwright/test');
const { uniqueEmail, evidence, RESULTS } = require('./helpers');
const { ONG_EMAIL, ONG_PASSWORD } = require('./fixture');

async function loginOng(page) {
  await page.goto('/ong.html');
  await page.locator('input[name=email]').first().fill(ONG_EMAIL);
  await page.locator('input[type=password]').first().fill(ONG_PASSWORD);
  await page.getByRole('button', { name: 'Entrar', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Abrigo Esperança Teste' })).toBeVisible();
}

test.describe('painel da ONG', () => {
  let adotante;

  test.beforeAll(async ({ baseURL }) => {
    // Adotante criado pela API, com telefone no perfil (exigido para pedir adoção). Pede o Rex.
    adotante = { name: 'Carla Adotante', email: uniqueEmail('carla.adotante'), password: 'senha-carla-123', phone: '(11)97654-3210' };
    const ctx = await pwRequest.newContext({ baseURL });
    const c = await ctx.post('/api/conta/cadastro', { data: adotante });
    if (!c.ok()) throw new Error(`cadastro do adotante: ${c.status()} ${await c.text()}`);
    // O cadastro não abre sessão: entra pelo login da API para ganhar o cookie da conta.
    const l = await ctx.post('/api/conta/login', { data: { email: adotante.email, password: adotante.password } });
    if (!l.ok()) throw new Error(`login do adotante: ${l.status()} ${await l.text()}`);
    const pets = await (await ctx.get('/api/pets')).json();
    const rex = pets.pets.find((p) => p.name === 'Rex');
    const r = await ctx.post('/api/adocoes', { data: { petId: rex.id, message: 'Tenho quintal e tempo para passear.' } });
    if (!r.ok()) throw new Error(`pedido de adoção: ${r.status()} ${await r.text()}`);
    await ctx.dispose();
  });

  test('login de ONG aprovada abre o painel com os contadores do banco', async ({ page }) => {
    await loginOng(page);
    await expect(page.getByText('pets para adoção')).toBeVisible();
    await expect(page.getByText('pedido de adoção pendente').or(page.getByText('pedidos de adoção pendentes'))).toBeVisible();
    await evidence(page, 'ong-painel');
  });

  test('lista pets com status do banco (disponível, oculto, adotado)', async ({ page }) => {
    await loginOng(page);
    const card = (nome) => page.getByRole('article', { name: nome, exact: true });
    await expect(card('Rex')).toContainText('Disponível');
    await expect(card('Mia')).toContainText('Disponível');
    await expect(card('Bolinha')).toContainText('Disponível');
    await expect(card('Oculto')).toContainText('Oculto');
    await expect(card('Adotado')).toContainText('Adotado');
  });

  test('aba Pedidos de adoção mostra o pedido do adotante', async ({ page }) => {
    await loginOng(page);
    await page.getByRole('tab', { name: /Pedidos de adoção/ }).click();
    const pedido = page.getByRole('article', { name: `Pedido de ${adotante.name}` }).first();
    await expect(pedido).toBeVisible();
    await expect(pedido).toContainText('quer adotar Rex');
    await expect(pedido.getByRole('button', { name: 'Aprovar adoção' })).toBeVisible();
    await evidence(page, 'ong-pedidos');
  });
});
