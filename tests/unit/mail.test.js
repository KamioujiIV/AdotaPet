// Testes unitários de lib/mail.js e lib/email-templates.js: montagem dos e-mails e envio em arquivo (sem SMTP).
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { tmp, comEnv } = require('./support');
const mail = require('../../lib/mail');
const TEMPLATES = require('../../lib/email-templates');

const SITE_PADRAO = 'http://localhost:3000';
const contarParagrafos = (html) => (html.match(/<p style="margin:0 0 14px">/g) || []).length;

// Template temporário para testar o motor de preenchimento sem depender dos textos reais.
function comTemplate(nome, modelo, fn) {
  TEMPLATES[nome] = modelo;
  try { return fn(); } finally { delete TEMPLATES[nome]; }
}

describe('renderTemplate', () => {
  test('template desconhecido lança erro', () => {
    assert.throws(() => mail.renderTemplate('nao-existe', {}), /Template de e-mail desconhecido: nao-existe/);
  });

  test('preenche assunto, texto e HTML com o nome', () => {
    const r = mail.renderTemplate('boasVindas', { nome: 'Ana' });
    assert.equal(r.subject, 'Bem-vindo(a) ao AdotaPet, Ana! 🐾');
    assert.match(r.text, /Olá, Ana!/);
    assert.match(r.html, /<strong>Ana<\/strong>/);
    assert.match(r.html, /<html lang="pt-BR">/);
  });

  test('não deixa placeholders {{...}} vazarem para o e-mail', () => {
    const r = mail.renderTemplate('redefinirSenha', { nome: 'Ana', minutos: 60 });
    assert.ok(!/\{\{/.test(r.text) && !/\{\{/.test(r.html) && !/\{\{/.test(r.subject));
    assert.match(r.text, /60 minutos/);
  });

  test('valor malicioso é escapado no HTML e o texto puro fica literal', () => {
    const malicioso = '<img src=x onerror="alert(1)">';
    const r = mail.renderTemplate('boasVindas', { nome: malicioso });
    assert.ok(!r.html.includes('<img src=x'));
    assert.ok(r.html.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'));
    assert.ok(r.text.includes(malicioso));
  });

  test('parágrafo que fica vazio sem a variável é removido', () => {
    const r = mail.renderTemplate('adocaoRecusada', { nome: 'Ana', pet: 'Rex', ong: 'ONG', motivo: '' });
    assert.equal(contarParagrafos(r.html), 3);
  });

  test('parágrafo com variável preenchida permanece', () => {
    const r = mail.renderTemplate('adocaoRecusada', { nome: 'Ana', pet: 'Rex', ong: 'ONG', motivo: 'Falta de espaço.' });
    assert.equal(contarParagrafos(r.html), 4);
    assert.match(r.text, /Falta de espaço\./);
  });

  test('sem link usa o endereço do site no botão', () => {
    comEnv({ SITE_URL: undefined }, () => {
      const r = mail.renderTemplate('boasVindas', { nome: 'Ana' });
      assert.ok(r.html.includes(`href="${SITE_PADRAO}"`));
    });
  });

  test('com link usa o link informado no botão e no texto', () => {
    const link = 'https://adotapet.exemplo/redefinir?t=abc';
    const r = mail.renderTemplate('redefinirSenha', { nome: 'Ana', minutos: 30 }, link);
    assert.ok(r.html.includes(`href="${link}"`));
    assert.ok(r.text.includes(`Criar nova senha: ${link}`));
  });

  test('trata {{ nome }} com espaços, número zero e negrito', () => comTemplate('teste_unit', {
    subject: 'Oi {{ nome }}',
    title: 'Título',
    body: ['**Negrito** {{ nome }} = {{zero}}', 'Linha um\nLinha dois'],
  }, () => {
    const r = mail.renderTemplate('teste_unit', { nome: 'Bia', zero: 0 });
    assert.equal(r.subject, 'Oi Bia');
    assert.match(r.text, /^Título\nNegrito Bia = 0/m);
    assert.match(r.html, /<strong>Negrito<\/strong> Bia = 0/);
    assert.match(r.html, /Linha um<br>Linha dois/);
  }));

  test('variável ausente vira texto vazio, sem lançar erro', () => comTemplate('teste_unit', {
    subject: 'S {{falta}}',
    title: 'T',
    body: ['A {{falta}} B'],
  }, () => {
    const r = mail.renderTemplate('teste_unit', {});
    assert.equal(r.subject, 'S ');
    assert.match(r.text, /A  B/);
  }));
});

describe('emailLayout', () => {
  test('monta documento HTML com título e corpo informados', () => {
    const html = mail.emailLayout('Assunto X', '<p>corpo</p>');
    assert.match(html, /^<!doctype html>/);
    assert.match(html, /<title>Assunto X<\/title>/);
    assert.ok(html.includes('<p>corpo</p>'));
  });
});

describe('verifyMail, mailConfigured e notify sem SMTP', () => {
  test('sem SMTP no .env, mailConfigured é false e verifyMail explica o motivo', async () => {
    assert.equal(mail.mailConfigured(), false);
    assert.deepEqual(await mail.verifyMail(), { ok: false, reason: 'SMTP não configurado' });
  });

  test('notify sem destinatário pula o envio sem criar arquivo', async () => {
    const pasta = path.join(tmp, 'emails');
    const antes = fs.existsSync(pasta) ? fs.readdirSync(pasta).length : 0;
    assert.deepEqual(await mail.notify('sem-dest', { to: '' }), { sent: false, skipped: true });
    assert.equal(fs.existsSync(pasta) ? fs.readdirSync(pasta).length : 0, antes);
  });

  test('sem SMTP grava .eml e .html em DATA_DIR/emails', async () => {
    const r = await mail.sendTemplate('boasVindas', 'ana@exemplo.com', { nome: 'Ana' });
    assert.equal(r.sent, false);
    assert.ok(r.file.startsWith(path.join(tmp, 'emails')), `arquivo fora da pasta: ${r.file}`);
    const eml = fs.readFileSync(r.file, 'utf8');
    assert.match(eml, /^Subject: /m);
    assert.match(eml, /To: ana@exemplo\.com/);
    assert.ok(fs.readFileSync(r.file.replace(/\.eml$/, '.html'), 'utf8').includes('<!doctype html>'));
  });

  test('destinatário com "../" não escapa da pasta de e-mails', async () => {
    const r = await mail.sendMail({ to: '../../fora@x.com', subject: 's', text: 't', html: '<p>h</p>' });
    assert.equal(path.dirname(r.file), path.join(tmp, 'emails'));
    assert.ok(!path.basename(r.file).includes('/'));
  });

  test('falha de escrita é capturada pelo notify e vira { sent:false, error }', async (t) => {
    t.mock.method(console, 'error', () => {});
    const bloqueio = path.join(tmp, 'arquivo-no-lugar-da-pasta');
    fs.writeFileSync(bloqueio, 'x');
    const anterior = process.env.DATA_DIR;
    process.env.DATA_DIR = bloqueio;
    try {
      const r = await mail.sendTemplate('boasVindas', 'ana@exemplo.com', { nome: 'Ana' });
      assert.equal(r.sent, false);
      assert.ok(typeof r.error === 'string' && r.error.length > 0);
    } finally {
      process.env.DATA_DIR = anterior;
    }
  });
});
