// Script OFFLINE: geocodifica as cidades do catálogo de ONGs (Nominatim) e grava lib/dados/cidades-coords.json.
// Rodar uma vez com: node scripts/geocodificar-catalogo.js
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const CATALOGO = path.join(RAIZ, 'public', 'dados', 'ongs-animais.json');
const SAIDA = path.join(RAIZ, 'lib', 'dados', 'cidades-coords.json');
const INTERVALO_MS = 1100; // Nominatim: no máximo 1 requisição por segundo
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const normaliza = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

async function consulta(cidade, uf) {
  const q = new URLSearchParams({ format: 'json', limit: '1', countrycodes: 'br', q: `${cidade}, ${uf}, Brasil` });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${q}`, {
    headers: { 'User-Agent': 'AdotaPet/1.0 (catálogo de ONGs)', 'Accept-Language': 'pt-BR' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const [hit] = await res.json();
  if (!hit) return null;
  // Confere que o resultado menciona a cidade pedida, para não gravar um município homônimo de outro lugar.
  if (!normaliza(hit.display_name || '').includes(normaliza(cidade))) return null;
  const lat = Number(hit.lat), lng = Number(hit.lon);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

async function main() {
  const catalogo = JSON.parse(fs.readFileSync(CATALOGO, 'utf8'));
  const pares = new Map();
  for (const o of catalogo.ongs) {
    const cidade = (o.cidade || '').trim(), uf = (o.estado || '').trim();
    if (cidade && uf) pares.set(`${cidade}|${uf}`, { cidade, uf });
  }
  console.log(`Catálogo: ${catalogo.ongs.length} registros, ${pares.size} pares cidade|UF para geocodificar.`);

  const cidades = {};
  const naoEncontradas = [];
  const semCidade = catalogo.ongs.filter((o) => !(o.cidade || '').trim()).length;
  let falhasSeguidas = 0;
  let primeira = true;

  for (const [chave, { cidade, uf }] of pares) {
    if (!primeira) await sleep(INTERVALO_MS);
    primeira = false;
    try {
      const ponto = await consulta(cidade, uf);
      falhasSeguidas = 0;
      if (ponto) cidades[chave] = { lat: ponto.lat, lng: ponto.lng };
      else naoEncontradas.push(chave);
      console.log(`${ponto ? 'ok  ' : 'NAO '} ${chave}${ponto ? ` -> ${ponto.lat}, ${ponto.lng}` : ''}`);
    } catch (err) {
      falhasSeguidas++;
      naoEncontradas.push(`${chave} (erro: ${err.message})`);
      console.log(`ERRO ${chave}: ${err.message}`);
      // Rede fora ou serviço bloqueando: não grava arquivo parcial nem inventa coordenadas.
      if (falhasSeguidas >= 3) {
        console.error('Três falhas seguidas. Abortado sem gravar arquivo (verifique a rede).');
        process.exit(1);
      }
    }
  }

  const saida = { gerado_em: new Date().toISOString(), fonte: 'Nominatim/OpenStreetMap', cidades };
  fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
  fs.writeFileSync(SAIDA, JSON.stringify(saida, null, 2) + '\n', 'utf8');

  console.log(`\nGeocodificadas: ${Object.keys(cidades).length} de ${pares.size} pares.`);
  console.log(`Fora do arquivo: ${naoEncontradas.length}` + (naoEncontradas.length ? `\n  - ${naoEncontradas.join('\n  - ')}` : ''));
  if (semCidade) console.log(`Registros sem cidade no catálogo (ignorados): ${semCidade}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
