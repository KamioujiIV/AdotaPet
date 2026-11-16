// Fotos dos pets. No Supabase vão para o bucket público "pets" (Storage); sem Supabase, para data/uploads/.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const { SUPABASE_URL, SUPABASE_SECRET_KEY } = require('./env');

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const LOCAL_DIR = path.join(__dirname, '..', 'data', 'uploads');
const BUCKET = 'pets';

const storageHeaders = () => ({
  apikey: SUPABASE_SECRET_KEY,
  ...(SUPABASE_SECRET_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_SECRET_KEY}` } : {}),
});

class UploadError extends Error {}

// Recebe "data:image/jpeg;base64,...", salva e devolve a URL pública.
async function savePhoto(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new UploadError('Envie uma foto em JPG, PNG ou WEBP.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_BYTES) throw new UploadError('A foto precisa ter no máximo 2 MB.');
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
