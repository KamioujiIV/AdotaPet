// Envio de e-mails do AdotaPet.
// Com SMTP configurado no .env (ex.: Gmail), envia de verdade; sem ele, salva em data/emails/*.eml para teste.
// Os textos ficam em lib/email-templates.js; nome, contato e redes da equipe ficam no .env (EMAIL_*).
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const TEMPLATES = require('./email-templates');

const env = (k, fallback = '') => (process.env[k] || fallback).trim();

let transport;

function getTransport() {
  if (transport !== undefined) return transport;
  const host = env('SMTP_HOST') || (env('SMTP_SERVICE').toLowerCase() === 'gmail' ? 'smtp.gmail.com' : '');
  // Gmail sem usuário/senha preenchidos: ainda não configurado, salva os e-mails em arquivo.
  if (!host || (host === 'smtp.gmail.com' && (!env('SMTP_USER') || !env('SMTP_PASS')))) return (transport = null);
  const port = Number(env('SMTP_PORT')) || (host === 'smtp.gmail.com' ? 465 : 587);
  transport = nodemailer.createTransport({
    host,
    port,
    secure: env('SMTP_SECURE') ? env('SMTP_SECURE') === 'true' : port === 465,
    // A senha de app do Gmail é mostrada com espaços ("abcd efgh ijkl mnop"); removemos para evitar erro.
    auth: env('SMTP_USER') ? { user: env('SMTP_USER'), pass: env('SMTP_PASS').replace(/\s+/g, '') } : undefined,
    pool: true,
    maxConnections: 3,
    connectionTimeout: 15000,
  });
  return transport;
}

const mailConfigured = () => !!getTransport();

// Confere usuário e senha no servidor SMTP (usado na inicialização e no npm run testar-email).
async function verifyMail() {
  const smtp = getTransport();
  if (!smtp) return { ok: false, reason: 'SMTP não configurado' };
  try {
    await smtp.verify();
    return { ok: true };
  } catch (err) {
    const hint = /Invalid login|Username and Password not accepted|535/i.test(err.message)
      ? ' — confira SMTP_USER e a senha de app do Gmail (não é a senha normal da conta)'
      : '';
    return { ok: false, reason: `${err.message}${hint}` };
  }
}

function sender() {
  const name = env('EMAIL_FROM_NAME', 'AdotaPet');
  const address = env('EMAIL_FROM_ADDRESS') || env('SMTP_USER') || 'nao-responda@adotapet.local';
  return { from: `"${name.replace(/"/g, '')}" <${address}>`, replyTo: env('EMAIL_REPLY_TO') || undefined };
}

async function sendMail({ to, subject, text, html, replyTo }) {
  const { from, replyTo: defaultReplyTo } = sender();
  const message = { from, to, subject, text, html, replyTo: replyTo || defaultReplyTo };
  const smtp = getTransport();
  if (smtp) {
    await smtp.sendMail(message);
    return { sent: true };
  }
  const dir = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'emails');
  fs.mkdirSync(dir, { recursive: true });
  const preview = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
  const info = await preview.sendMail(message);
  const file = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${String(to).replace(/[^\w.@-]/g, '_').slice(0, 80)}.eml`);
  fs.writeFileSync(file, info.message);
  fs.writeFileSync(file.replace(/\.eml$/, '.html'), html || '');
  return { sent: false, file };
}

// ---------------- layout ----------------

const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fill = (str, vars) => String(str).replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (vars[k] ?? ''));
// Texto do template → HTML seguro: escapa tudo e depois aplica **negrito** e quebras de linha.
const richHtml = (str, vars) => esc(fill(str, vars)).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
const plain = (str, vars) => fill(str, vars).replace(/\*\*(.+?)\*\*/g, '$1');

function team() {
  const site = env('SITE_URL', 'http://localhost:3000').replace(/\/+$/, '');
  return {
    name: env('EMAIL_TEAM_NAME', 'Equipe AdotaPet'),
    site,
    logo: env('EMAIL_LOGO_URL'),
    phone: env('EMAIL_CONTACT_PHONE'),
    whatsapp: env('EMAIL_CONTACT_WHATSAPP'),
    email: env('EMAIL_CONTACT_EMAIL') || env('EMAIL_REPLY_TO'),
    instagram: env('EMAIL_INSTAGRAM'),
    address: env('EMAIL_ADDRESS'),
  };
}

function layout({ title, paragraphs, button, note, preheader }) {
  const t = team();
  const logo = t.logo
    ? `<img src="${esc(t.logo)}" alt="AdotaPet" width="140" style="display:block;border:0;max-width:140px;height:auto">`
    : `<table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="background:#f97316;border-radius:12px;width:40px;height:40px;text-align:center;font-size:22px;line-height:40px;color:#ffffff">&#10084;</td>
        <td style="padding-left:10px;font:900 24px Arial,Helvetica,sans-serif;color:#111111">AdotaPet</td>
      </tr></table>`;
  const contact = [
    t.phone && `Telefone: ${esc(t.phone)}`,
    t.whatsapp && `WhatsApp: <a href="https://wa.me/${esc(t.whatsapp.replace(/\D/g, ''))}" style="color:#c2410c">${esc(t.whatsapp)}</a>`,
    t.email && `<a href="mailto:${esc(t.email)}" style="color:#c2410c">${esc(t.email)}</a>`,
    t.instagram && `Instagram: <a href="https://instagram.com/${esc(t.instagram.replace(/^@/, ''))}" style="color:#c2410c">${esc(t.instagram)}</a>`,
  ].filter(Boolean).join(' &nbsp;·&nbsp; ');

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#fff3e8">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader || '')}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff3e8;padding:32px 12px">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
      <tr><td style="padding:0 8px 18px">${logo}</td></tr>
      <tr><td style="background:#ffffff;border-radius:20px;padding:32px 28px;border-top:6px solid #f97316;font:16px/1.6 Arial,Helvetica,sans-serif;color:#1f2937">
        <h1 style="margin:0 0 18px;font:900 24px/1.25 Arial,Helvetica,sans-serif;color:#111111">${title}</h1>
        ${paragraphs.map((p) => `<p style="margin:0 0 14px">${p}</p>`).join('\n        ')}
        ${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 8px"><tr><td style="background:#f97316;border-radius:12px">
          <a href="${esc(button.href)}" style="display:inline-block;padding:14px 26px;font:700 16px Arial,Helvetica,sans-serif;color:#ffffff;text-decoration:none">${esc(button.label)}</a>
        </td></tr></table>` : ''}
        ${note ? `<p style="margin:18px 0 0;font-size:13px;color:#64748b">${note}</p>` : ''}
        <p style="margin:26px 0 0;padding-top:18px;border-top:1px solid #f1f1f1">Com carinho,<br><strong>${esc(t.name)}</strong></p>
      </td></tr>
      <tr><td style="padding:20px 8px 0;font:12px/1.6 Arial,Helvetica,sans-serif;color:#64748b;text-align:center">
        ${contact ? `${contact}<br>` : ''}
        ${t.address ? `${esc(t.address)}<br>` : ''}
        <a href="${esc(t.site)}" style="color:#c2410c">${esc(t.site.replace(/^https?:\/\//, ''))}</a><br>
        Este é um e-mail automático do AdotaPet. Todo animal merece um lar. 🐾
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

// Antigo: mantido para quem ainda monta o HTML na mão.
function emailLayout(title, body) {
  return layout({ title, paragraphs: [body] });
}

// Monta um e-mail a partir de lib/email-templates.js. Parágrafos que ficam vazios depois de
// preencher as variáveis (ex.: {{motivo}} sem motivo) são removidos.
function renderTemplate(name, vars = {}, link = '') {
  const tpl = TEMPLATES[name];
  if (!tpl) throw new Error(`Template de e-mail desconhecido: ${name}`);
  const t = team();
  const all = { site: t.site, equipe: t.name, ...vars };
  const body = (tpl.body || []).filter((p) => fill(p, all).trim());
  const href = link || t.site;
  const text = [
    plain(tpl.title, all), '',
    ...body.map((p) => plain(p, all)),
    tpl.button ? `\n${plain(tpl.button, all)}: ${href}` : '',
    tpl.note ? `\n${plain(tpl.note, all)}` : '',
    `\nCom carinho,\n${t.name}`,
    [t.phone, t.whatsapp && `WhatsApp ${t.whatsapp}`, t.email, t.instagram].filter(Boolean).join(' · '),
    t.site,
  ].filter((x) => x !== '').join('\n');
  const html = layout({
    title: richHtml(tpl.title, all),
    paragraphs: body.map((p) => richHtml(p, all)),
    button: tpl.button ? { label: plain(tpl.button, all), href } : null,
    note: tpl.note ? richHtml(tpl.note, all) : '',
    preheader: plain(body[1] || body[0] || '', all),
  });
  return { subject: plain(tpl.subject, all), text, html };
}

// Envia sem derrubar a requisição se o e-mail falhar; o resultado vai para o log e para a resposta.
async function notify(label, mail) {
  if (!mail.to) return { sent: false, skipped: true };
  try {
    const r = await sendMail(mail);
    if (!r.sent) console.log(`[e-mail] ${label}: SMTP não configurado, salvo em ${r.file}`);
    return r;
  } catch (err) {
    console.error(`[e-mail] ${label}: falhou —`, err.message);
    return { sent: false, error: err.message };
  }
}

// Atalho: notify a partir de um template. Ex.: sendTemplate('boasVindas', email, { nome }, link)
function sendTemplate(name, to, vars, link) {
  return notify(name, { to, ...renderTemplate(name, vars, link) });
}

module.exports = { sendMail, mailConfigured, verifyMail, emailLayout, renderTemplate, notify, sendTemplate };
