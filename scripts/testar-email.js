// Testa o envio de e-mail: npm run testar-email -- seu@email.com
// Confere o login no SMTP e envia o e-mail de boas-vindas para o endereço informado.
require('../lib/env');
const { mailConfigured, verifyMail, sendTemplate } = require('../lib/mail');

(async () => {
  const to = process.argv[2] || process.env.SMTP_USER;
  if (!to) throw new Error('Informe o destinatário: npm run testar-email -- seu@email.com');
  if (!mailConfigured()) {
    console.log('SMTP não configurado no .env. O e-mail será salvo em data/emails/ (abra o .html no navegador para ver o visual).');
  } else {
    process.stdout.write('Conferindo login no SMTP… ');
    const v = await verifyMail();
    if (!v.ok) throw new Error(v.reason);
    console.log('ok');
  }
  const r = await sendTemplate('boasVindas', to, { nome: 'Teste' });
  if (r.error) throw new Error(r.error);
  console.log(r.sent ? `E-mail enviado para ${to}. Confira a caixa de entrada (e o spam).` : `E-mail salvo em ${r.file.replace(/\.eml$/, '.html')}`);
  process.exit(0);
})().catch((err) => { console.error('Erro:', err.message); process.exit(1); });
