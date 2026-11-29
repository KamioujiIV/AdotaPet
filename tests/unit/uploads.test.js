// Testes unitários de lib/uploads.js em modo arquivo: validação de foto, gravação e remoção em DATA_DIR temporário.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { tmp } = require('./support');
const uploads = require('../../lib/uploads');

const PNG = Buffer.from('89504e470d0a1a0a0000000d494844520000000049454e44ae426082', 'hex'); // termina no chunk IEND
const JPEG = Buffer.from('ffd8ffe000104a46494600ffd9', 'hex'); // termina em FF D9
const WEBP = Buffer.from('524946460400000057454250', 'hex'); // RIFF = 4 + 8 = 12 bytes
const dataUrl = (tipo, buf) => `data:${tipo};base64,${buf.toString('base64')}`;
const MSG_TIPO = 'Envie uma foto em JPG, PNG ou WEBP.';

describe('savePhoto: validação', () => {
  test('entradas que não são data URL de imagem suportada são recusadas', async () => {
    const ruins = [
      undefined, null, '', 'https://exemplo.com/foto.png',
      dataUrl('image/gif', PNG), dataUrl('image/svg+xml', PNG), dataUrl('application/pdf', PNG),
      'data:image/png;base64,', 'data:image/png;base64,@@@@', 'data:image/png,AAAA',
    ];
    for (const v of ruins) {
      await assert.rejects(uploads.savePhoto(v), (e) => e instanceof uploads.UploadError && e.message === MSG_TIPO, `entrada ${String(v).slice(0, 40)}`);
    }
  });

  test('foto com mais de 2 MB é recusada', async () => {
    const grande = Buffer.alloc(2 * 1024 * 1024 + 1, 1);
    await assert.rejects(uploads.savePhoto(dataUrl('image/jpeg', grande)), (e) => e instanceof uploads.UploadError && /máximo 2 MB/.test(e.message));
  });

  test('PNG, JPEG e WEBP sem o marcador final (ou com RIFF errado) são recusados', async () => {
    const cortados = [
      ['image/png', PNG.subarray(0, -8)], // sem IEND
      ['image/jpeg', JPEG.subarray(0, -2)], // sem FF D9
      ['image/webp', Buffer.concat([WEBP, Buffer.from([0])])], // RIFF não bate com o tamanho do arquivo
    ];
    for (const [tipo, buf] of cortados) {
      await assert.rejects(uploads.savePhoto(dataUrl(tipo, buf)), (e) => e instanceof uploads.UploadError && e.message === 'O arquivo não é uma imagem JPG, PNG ou WEBP válida.', tipo);
    }
  });

  test('foto com exatamente 2 MB é aceita', async () => {
    const limite = Buffer.concat([JPEG.subarray(0, -2), Buffer.alloc(2 * 1024 * 1024 - JPEG.length, 1), JPEG.subarray(-2)]);
    const url = await uploads.savePhoto(dataUrl('image/jpeg', limite));
    assert.match(url, /\.jpg$/);
  });
});

describe('savePhoto: gravação local', () => {
  test('PNG é gravado em DATA_DIR/uploads com nome UUID e URL relativa', async () => {
    const url = await uploads.savePhoto(dataUrl('image/png', PNG));
    assert.match(url, /^\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/);
    const nome = url.split('/').pop();
    assert.ok(fs.readFileSync(path.join(tmp, 'uploads', nome)).equals(PNG));
    assert.equal(uploads.LOCAL_DIR, path.join(tmp, 'uploads'));
  });

  test('JPEG e WEBP recebem as extensões certas', async () => {
    assert.match(await uploads.savePhoto(dataUrl('image/jpeg', JPEG)), /\.jpg$/);
    assert.match(await uploads.savePhoto(dataUrl('image/webp', WEBP)), /\.webp$/);
  });
});

describe('removePhoto', () => {
  test('apaga a foto salva localmente', async () => {
    const url = await uploads.savePhoto(dataUrl('image/png', PNG));
    const arquivo = path.join(tmp, 'uploads', url.split('/').pop());
    assert.ok(fs.existsSync(arquivo));
    await uploads.removePhoto(url);
    assert.equal(fs.existsSync(arquivo), false);
  });

  test('vazio, nulo ou nome que não é UUID não faz nada', async () => {
    await uploads.removePhoto(null);
    await uploads.removePhoto('');
    const fora = path.join(tmp, 'nao-apagar.png');
    fs.writeFileSync(fora, 'x');
    await uploads.removePhoto('/uploads/../nao-apagar.png');
    await uploads.removePhoto('/uploads/nao-apagar.png');
    assert.equal(fs.existsSync(fora), true);
  });

  test('URL de outro lugar (fora de /uploads/) é ignorada', async () => {
    const fora = path.join(tmp, 'uploads', '00000000-0000-4000-8000-000000000000.png');
    fs.mkdirSync(path.dirname(fora), { recursive: true });
    fs.writeFileSync(fora, 'x');
    await uploads.removePhoto('https://outro-site.com/00000000-0000-4000-8000-000000000000.png');
    assert.equal(fs.existsSync(fora), true);
  });

  test('foto inexistente não gera erro', async () => {
    await uploads.removePhoto('/uploads/11111111-1111-4111-8111-111111111111.png');
  });
});
