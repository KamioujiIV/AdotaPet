// Catálogo de referência de ONGs (public/dados/ongs-animais.json) como lugares de "ONGs perto de você".
// Não há coordenadas no catálogo: cada cidade é localizada por lib/dados/cidades-coords.json (gerado offline).
const fs = require('fs');
const path = require('path');
const { distanceKm } = require('./geo');

const CATALOGO = path.join(__dirname, '..', 'public', 'dados', 'ongs-animais.json');
const COORDS = path.join(__dirname, 'dados', 'cidades-coords.json');

let cache = null;
function carrega() {
  if (!cache) {
    const ongs = JSON.parse(fs.readFileSync(CATALOGO, 'utf8')).ongs;
    const cidades = JSON.parse(fs.readFileSync(COORDS, 'utf8')).cidades;
    cache = { ongs, cidades };
  }
  return cache;
}

const TIPOS_REDES = ['instagram', 'facebook', 'whatsapp', 'youtube', 'tiktok'];

// Descarta silenciosamente redes com tipo fora da lista ou url que não seja https válida.
function sanitizaRedes(redes) {
  if (!Array.isArray(redes)) return [];
  return redes.flatMap((r) => {
    if (!r || !TIPOS_REDES.includes(r.tipo) || typeof r.url !== 'string') return [];
    try {
      const u = new URL(r.url);
      return u.protocol === 'https:' ? [{ tipo: r.tipo, url: u.href }] : [];
    } catch {
      return [];
    }
  });
}

function nearbyCatalog(lat, lng, radiusKm) {
  const { ongs, cidades } = carrega();
  const aqui = { lat, lng };
  const places = [];
  ongs.forEach((o, indice) => {
    const cidade = (o.cidade || '').trim(), uf = (o.estado || '').trim();
    const ponto = cidades[`${cidade}|${uf}`];
    if (!ponto) return;
    if (distanceKm(aqui, ponto) > radiusKm) return;
    places.push({
      id: `cat/${indice}`, ngoId: null, name: o.nome || 'Sem nome', lat: ponto.lat, lng: ponto.lng,
      address: `${cidade} — ${uf} (localização aproximada, centro da cidade)`,
      phone: '', email: '', site: o.site || '', origem: 'catalogo', aproximada: true,
      redes: sanitizaRedes(o.redes),
    });
  });
  return places;
}

module.exports = { nearbyCatalog, sanitizaRedes };
