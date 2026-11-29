// Localização: endereço → latitude/longitude (OpenStreetMap/Nominatim) e retângulo em volta de um ponto.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Prazo total da geocodificação (todas as tentativas, esperas e os dois textos). Estourado, segue sem coordenadas.
const GEO_ORCAMENTO_MS = 10000;

async function search(text, ms) {
  const q = new URLSearchParams({ format: 'json', limit: '1', countrycodes: 'br', q: text });
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${q}`, {
    headers: { 'User-Agent': 'AdotaPet/1.0 (cadastro de ONGs)', 'Accept-Language': 'pt-BR' }, signal: AbortSignal.timeout(Math.min(8000, ms)),
  });
  if (res.status === 429 || res.status >= 500) throw new Error(`Nominatim ${res.status}`);
  const [hit] = res.ok ? await res.json() : [];
  return hit ? { latitude: Number(hit.lat), longitude: Number(hit.lon) } : null;
}

// Tenta o endereço completo e, se não achar, só a cidade. O Nominatim aceita ~1 consulta por segundo,
// então em caso de erro espera e tenta de novo.
async function geocode(address, city, orcamentoMs = GEO_ORCAMENTO_MS) {
  const fim = Date.now() + orcamentoMs;
  const restante = () => fim - Date.now();
  const attempts = [[address, city].filter(Boolean).join(', '), city].filter((t, i, all) => t && all.indexOf(t) === i);
  for (const text of attempts) {
    for (let tries = 0; tries < 3 && restante() > 0; tries++) {
      try {
        const hit = await search(text, restante());
        if (hit) return hit;
        break;
      } catch {
        await sleep(Math.max(0, Math.min(1500 * (tries + 1), restante())));
      }
    }
  }
  console.warn(`[geocode] não foi possível localizar "${attempts[0] || ''}"`);
  return null;
}

function boundingBox(lat, lng, radiusKm) {
  const dLat = radiusKm / 111.32, dLng = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  return { minLat: lat - dLat, maxLat: lat + dLat, minLng: lng - dLng, maxLng: lng + dLng };
}

const distanceKm = (a, b) => {
  const r = (x) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

module.exports = { geocode, boundingBox, distanceKm, GEO_ORCAMENTO_MS };
