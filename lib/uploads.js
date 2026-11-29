// Fotos dos pets. No Supabase vão para o bucket público "pets" (Storage); sem Supabase, para data/uploads/.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = require('./env');

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const LOCAL_DIR = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'uploads');
const BUCKET = 'pets';

const storageHeaders = () => ({
  apikey: SUPABASE_SECRET_KEY,
  ...(SUPABASE_SECRET_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_SECRET_KEY}` } : {}),
});

class UploadError extends Error {}

// Assinatura dos primeiros bytes: o tipo declarado no data: URL não garante que o conteúdo é uma imagem.
const SIGNATURES = {
  'image/jpeg': (b) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  'image/png': (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};

// Estrutura até o fim: PNG termina no chunk IEND, JPEG no marcador EOI (FF D9) e WEBP tem o RIFF igual ao tamanho.
const ESTRUTURA = {
  'image/jpeg': (b) => b.subarray(-2).equals(Buffer.from([0xff, 0xd9])),
  'image/png': (b) => b.subarray(-8).equals(Buffer.from('49454e44ae426082', 'hex')),
  'image/webp': (b) => b.readUInt32LE(4) + 8 === b.length,
};

// Recebe "data:image/jpeg;base64,...", salva e devolve a URL pública.
async function savePhoto(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new UploadError('Envie uma foto em JPG, PNG ou WEBP.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_BYTES) throw new UploadError('A foto precisa ter no máximo 2 MB.');
  if (!SIGNATURES[m[1]](buf) || !ESTRUTURA[m[1]](buf)) throw new UploadError('O arquivo não é uma imagem JPG, PNG ou WEBP válida.');
  const name = `${crypto.randomUUID()}.${TYPES[m[1]]}`;

  if (store.kind === 'supabase') {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${name}`, {
      method: 'POST', headers: { ...storageHeaders(), 'Content-Type': m[1], 'Cache-Control': '31536000' }, body: buf, signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw new Error(`Supabase Storage ${res.status}: ${(await res.text()).slice(0, 200)} (rode supabase/schema.sql para criar o bucket "pets")`);
    return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${name}`;
  }
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  fs.writeFileSync(path.join(LOCAL_DIR, name), buf);
  return `/uploads/${name}`;
}

// Apaga uma foto salva por savePhoto (ignora URLs de outros lugares).
async function removePhoto(url) {
  if (!url) return;
  const name = String(url).split('/').pop();
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return;
  try {
    if (store.kind === 'supabase' && url.startsWith(SUPABASE_URL)) {
      await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${name}`, { method: 'DELETE', headers: storageHeaders(), signal: AbortSignal.timeout(10000) });
    } else if (url.startsWith('/uploads/')) {
      fs.rmSync(path.join(LOCAL_DIR, name), { force: true });
    }
  } catch (err) {
    console.error('[foto] não foi possível apagar:', err.message);
  }
}

module.exports = { savePhoto, removePhoto, UploadError, LOCAL_DIR };
