// AdotaPet — lógica da página (dados + estado + valores usados pelo template em index.html).
// Carregado como <script> comum; registra window.__dcLogic, que o dc-runtime chama com DCLogic e React.
window.__dcLogic = function (DCLogic, StreamableLogic, React) {
const U = (id) => `img/${id}.jpg`;
const PETS = [
  { id: 'luna', name: 'Luna', species: 'Cachorro', breed: 'Golden Retriever', age: 24, sex: 'Fêmea', size: 'Grande', img: U('1552053831-71594a27632d'), ngoName: 'Abrigo São Francisco', vac: true, cast: true, verm: true, description: 'Luna é muito dócil e adora brincar com crianças. Tem bastante energia e precisa de espaço para correr.' },
  { id: 'milo', name: 'Milo', species: 'Gato', breed: 'SRD (Siamês mix)', age: 12, sex: 'Macho', size: 'Pequeno', img: U('1514888286974-6c03e2ca1dba'), ngoName: 'Amigos de Patas', vac: true, cast: true, verm: true, description: 'Milo é um gatinho curioso e carinhoso. Gosta de dormir no sol e caçar brinquedos.' },
  { id: 'bella', name: 'Bella', species: 'Cachorro', breed: 'Bulldog Francês', age: 36, sex: 'Fêmea', size: 'Pequeno', img: U('1583511655857-d19b40a7a54e'), ngoName: 'Abrigo São Francisco', vac: true, cast: false, verm: true, description: 'Bella é super tranquila, adora um sofá e passeios curtos. Excelente companhia para apartamento.' },
  { id: 'nina', name: 'Nina', species: 'Cachorro', breed: 'SRD', age: 6, sex: 'Fêmea', size: 'Médio', img: U('1543466835-00a7907e9de1'), ngoName: 'Lar dos Bichos', vac: true, cast: false, verm: true, description: 'Nina é uma filhote cheia de vida, resgatada das ruas. Já está aprendendo comandos básicos.' },
  { id: 'amora', name: 'Amora', species: 'Coelho', breed: 'Mini Lion', age: 18, sex: 'Fêmea', size: 'Pequeno', img: U('1452857297128-d9c29adba80b'), ngoName: 'Amigos de Patas', vac: false, cast: true, verm: true, description: 'Amora foi abandonada em uma praça. É tímida, mas muito dócil quando ganha confiança.' },
  { id: 'thor', name: 'Thor', species: 'Cachorro', breed: 'Pastor Alemão', age: 48, sex: 'Macho', size: 'Grande', img: U('1589941013453-ec89f33b5e95'), ngoName: 'Lar dos Bichos', vac: true, cast: true, verm: true, description: 'Thor é protetor e muito leal. Já sabe passear na guia e se dá bem com outros cães.' },
];
const MAX_KM = 30;
const AMOUNTS = [20, 50, 100, 200];
// shortcut: custo médio fixo de castração + cirurgia por animal; trocar pelo valor real da ONG quando houver.
const COST_PER_ANIMAL = 100;
const METHODS = [
  { id: 'pix', label: 'PIX', sub: 'QR Code na hora', icon: 'qr_code_2' },
  { id: 'card', label: 'Cartão', sub: 'Crédito, até 3x', icon: 'credit_card' },
  { id: 'boleto', label: 'Boleto', sub: 'Até 3 dias úteis', icon: 'receipt_long' },
];
const BRANDS = [
  ['elo', 'Elo', /^(401178|401179|431274|438935|451416|457393|457631|457632|504175|506699|5067|509|627780|636297|636368|650|6516|6550)/],
  ['hiper', 'Hipercard', /^(606282|3841)/],
  ['amex', 'Amex', /^3[47]/],
  ['master', 'Mastercard', /^(5[1-5]|2[2-7])/],
  ['visa', 'Visa', /^4/],
];
const REPORT_TYPES = [
  ['maus', 'Maus-tratos', 'front_hand'], ['abandono', 'Abandono', 'wrong_location'], ['preso', 'Preso ou acorrentado', 'link'],
  ['fome', 'Sem água ou comida', 'water_drop'], ['ferido', 'Animal ferido', 'healing'], ['atropelado', 'Atropelado', 'car_crash'],
  ['doente', 'Doente sem tratamento', 'sick'], ['envenenado', 'Envenenamento', 'skull'], ['intemperie', 'Exposto a sol ou chuva', 'thunderstorm'],
  ['acumulo', 'Acúmulo de animais', 'groups'], ['rinha', 'Rinha ou briga', 'sports_mma'], ['venda', 'Venda ou criação irregular', 'sell'],
  ['outro', 'Outro', 'more_horiz'],
];
const REPORT_SPECIES = ['Cachorro', 'Gato', 'Cavalo', 'Ave', 'Silvestre', 'Outro'];
const REPORT_WHEN = ['Agora', 'Hoje', 'Esta semana', 'Há mais tempo'];
// type e species aceitam várias opções (listas); when é um momento só.
const EMPTY_REPORT = { type: [], other: '', species: [], when: '', place: '', desc: '', anon: true, contact: '', step: 'form', proto: '' };
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtKm = (d) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace('.', ',')} km`);
const km = (a, b) => {
  const r = (x) => (x * Math.PI) / 180, R = 6371;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const fmtAge = (m) => (m < 12 ? `${m} ${m === 1 ? 'mês' : 'meses'}` : `${Math.floor(m / 12)} ${Math.floor(m / 12) === 1 ? 'ano' : 'anos'}`);
const rng = (seed) => () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const today = () => new Date().toLocaleDateString('pt-BR');
const MIN_DON = 1, MAX_DON = 100000;
// Telefone no formato (XX)XXXXX-XXXX (celular) ou (XX)XXXX-XXXX (fixo), formatado enquanto digita.
const maskPhone = (v) => {
  const d = String(v).replace(/\D/g, '').slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  const rest = d.slice(2), split = d.length === 11 ? 5 : 4;
  return rest.length <= split ? `(${d.slice(0, 2)})${rest}` : `(${d.slice(0, 2)})${rest.slice(0, split)}-${rest.slice(split)}`;
};
const phoneOk = (v) => /^\(\d{2}\)\d{4,5}-\d{4}$/.test(v);
// Contato da denúncia aceita telefone (com máscara) ou e-mail.
const maskContact = (v) => (/[a-z@]/i.test(v) ? v : maskPhone(v));
async function postJson(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Não foi possível concluir agora.'), { status: res.status });
  return data;
}
// Pets cadastrados pelas ONGs (vêm do servidor) no mesmo formato dos pets de exemplo.
const fromApiPet = (p) => ({
  id: p.id, remote: true, name: p.name, species: p.species, breed: p.breed || p.species, age: p.ageMonths, sex: p.sex, size: p.size,
  img: p.photoUrl, ngoName: p.ngoName, vac: p.vaccinated, cast: p.neutered, verm: p.dewormed, description: p.description || `${p.name} está esperando um lar.`,
});
// Lê valores digitados como "50", "50,90", "1.000", "1.000,50" ou "1000.50".
const parseAmount = (txt) => {
  const s = txt.trim();
  if (!s) return NaN;
  if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''));
  return Number(s);
};
const luhn = (num) => {
  let sum = 0;
  for (let i = 0; i < num.length; i++) {
    let n = Number(num[num.length - 1 - i]);
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return num.length > 0 && sum % 10 === 0;
};
const expOk = (exp) => {
  const m = exp.match(/^(\d{2})\/(\d{2})$/);
  if (!m) return false;
  const month = Number(m[1]), year = 2000 + Number(m[2]), now = new Date();
  return month >= 1 && month <= 12 && (year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1));
};
const download = (name, text, type = 'text/html') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

const OVERPASS = ['https://overpass-api.de/api/interpreter'];
const SHELTER_NAME = 'animal|anima|pet|bicho|patas|patinha|focinho|c[aã]o|c[aã]es|gato|protetor|prote[cç][aã]o|abrigo|resgate|canil|gatil';
const timeoutSignal = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
const withDist = (pos, list) => {
  // Duplicata = mesmo nome no mesmo ponto (arredondado a ~10 m). Mesmo nome em lugares diferentes continua aparecendo.
  const seen = new Set();
  const chave = (n) => `${String(n.name || '').toLowerCase()}|${Number(n.lat).toFixed(4)}|${Number(n.lng).toFixed(4)}`;
  return list.map((n) => ({ ...n, dist: km(pos, n) }))
    .filter((n) => n.dist <= MAX_KM && !seen.has(chave(n)) && seen.add(chave(n)))
    .sort((a, b) => a.dist - b.dist);
};
// ONG do catálogo de referência: não cadastrada no AdotaPet, localização aproximada. Sem origem vale como cadastrada.
const isCatalogo = (n) => n.origem === 'catalogo';
// Site vem de fonte externa: só http(s) vira link.
const safeHttpUrl = (u) => { try { const x = new URL(String(u || '')); return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
// Redes sociais da ONG (campo `redes` da API): só https e tipos conhecidos. Ícone = círculo com letra, sem imagem externa.
const REDES = new Map([
  ['instagram', { label: 'Instagram', letra: 'IG', cor: '#E1306C' }],
  ['facebook', { label: 'Facebook', letra: 'f', cor: '#1877F2' }],
  ['whatsapp', { label: 'WhatsApp', letra: 'WA', cor: '#25D366' }],
  ['youtube', { label: 'YouTube', letra: 'YT', cor: '#FF0000' }],
  ['tiktok', { label: 'TikTok', letra: 'TT', cor: '#000000' }],
]);
const httpsOnlyUrl = (u) => { try { const x = new URL(String(u || '')); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
const redesIcons = (n) => (Array.isArray(n.redes) ? n.redes : []).flatMap((r) => {
  const meta = REDES.get(String(r?.tipo || '').toLowerCase()), url = httpsOnlyUrl(r?.url);
  return meta && url ? [{ ...meta, url, aria: `${meta.label} de ${String(n.name || '')}` }] : [];
});

// 1) ONGs cadastradas no Supabase (via servidor). 2) OpenStreetMap, se não houver servidor ou nenhuma ONG cadastrada por perto.
async function fetchSupabase(pos) {
  const res = await fetch(`/api/abrigos?lat=${pos.lat}&lng=${pos.lng}&raio=${MAX_KM * 1000}`, { signal: timeoutSignal(15000) });
  if (!res.ok) throw new Error(`api ${res.status}`);
  return (await res.json()).places;
}
// Termos fortes de abrigo/proteção animal e o que não é abrigo (lojas, clínicas, estações...).
const SHELTER_RE = /abrigo (de |dos |para )?(animais|c[aã]es|gatos|bichos)|protetor|prote[cç][aã]o (animal|aos animais|dos animais)|resgate animal|bem.estar animal|canil (municipal|p[uú]blico)|gatil|zoonose|ado[cç][aã]o de (c[aã]es|gatos|animais)|ong .*(anima|pet|bich|pata|focinho)|sociedade .*animais|associa[cç][aã]o .*animais/i;
const NOT_SHELTER_RE = /pet ?shop|ra[cç][aã]o|agropecu|cl[ií]nica|hospital|banho e tosa|est[eé]tica|hotel|creche|adestra|rodovi|esta[cç][aã]o|cptm|praia|pra[cç]a|batalh|pol[ií]cia|militar|guarda|bombeiro|canil central|\b(PM|PMSC|PMESP|PRF|GCM|GM|BM)\b/i;
const isShelter = (name, key, value) => {
  if (!name || NOT_SHELTER_RE.test(name)) return false;
  if (['highway', 'place', 'boundary', 'railway', 'natural', 'shop'].includes(key)) return false;
  if (key === 'amenity' && value === 'animal_shelter') return true;
  return SHELTER_RE.test(name);
};
const bbox = (pos, r) => {
  const d = r / 111.32, e = r / (111.32 * Math.cos((pos.lat * Math.PI) / 180));
  return [pos.lng - e, pos.lat - d, pos.lng + e, pos.lat + d].map((x) => x.toFixed(4)).join(',');
};

// Photon (komoot): busca textual nos dados do OpenStreetMap, rápida e estável.
async function fetchPhoton(pos) {
  const box = bbox(pos, MAX_KM);
  const terms = ['abrigo de animais', 'protetora dos animais', 'proteção animal', 'canil municipal', 'ONG animais'];
  const lists = await Promise.all(terms.map(async (q) => {
    try {
      const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&bbox=${box}&limit=20&lang=default`, { signal: timeoutSignal(10000) });
      return res.ok ? (await res.json()).features || [] : [];
    } catch { return []; }
  }));
  return lists.flat().map(({ properties: p, geometry: g }) => {
    if (!isShelter(p.name, p.osm_key, p.osm_value)) return null;
    const street = [p.street, p.housenumber].filter(Boolean).join(', ');
    return { id: `${p.osm_type}/${p.osm_id}`, name: p.name, lat: g.coordinates[1], lng: g.coordinates[0], address: [street, p.district, p.city].filter(Boolean).join(' — '), phone: '' };
  }).filter(Boolean);
}
// Overpass: busca por etiquetas do OSM. Os servidores públicos vivem sobrecarregados, então o tempo limite é curto.
async function fetchOverpass(pos) {
  const at = `(around:${MAX_KM * 1000},${pos.lat},${pos.lng})`;
  const q = `[out:json][timeout:10];(nwr["amenity"="animal_shelter"]${at};nwr["office"~"^(ngo|association|charity)$"]["name"~"${SHELTER_NAME}",i]${at};);out center tags 60;`;
  for (const url of OVERPASS) {
    try {
      const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: timeoutSignal(7000) });
      if (!res.ok) continue;
      const { elements = [] } = await res.json();
      return elements.map((el) => {
        const t = el.tags || {};
        const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
        if (lat == null || !(t.amenity === 'animal_shelter' ? t.name : isShelter(t.name, 'office', t.office))) return null;
        const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ');
        return { id: `${el.type}/${el.id}`, name: t.name, lat, lng, address: [street, t['addr:suburb'], t['addr:city']].filter(Boolean).join(' — '), phone: t.phone || t['contact:phone'] || '' };
      }).filter(Boolean);
    } catch { /* tenta o próximo servidor */ }
  }
  return [];
}
async function fetchOsm(pos) {
  const [a, b] = await Promise.all([fetchOverpass(pos), fetchPhoton(pos)]);
  return [...a, ...b];
}
async function fetchNearby(pos) {
  try {
    const list = withDist(pos, await fetchSupabase(pos));
    if (list.length) return { source: 'ONGs cadastradas no AdotaPet', list };
  } catch { /* sem servidor ou Supabase indisponível: usa o OpenStreetMap */ }
  return { source: 'OpenStreetMap', list: withDist(pos, await fetchOsm(pos)) };
}
// Nome legível (bairro, cidade) para a coordenada obtida do GPS.
async function placeName(pos, zoom = 16) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=${zoom}&accept-language=pt-BR&lat=${pos.lat}&lon=${pos.lng}`, { signal: timeoutSignal(8000) });
    const a = (await res.json()).address || {};
    const city = a.city || a.town || a.village || a.municipality;
    const parts = [zoom >= 14 && (a.suburb || a.neighbourhood || a.quarter), city].filter(Boolean);
    return parts.length ? `${parts.join(', ')}${a['ISO3166-2-lvl4'] ? ' - ' + a['ISO3166-2-lvl4'].split('-')[1] : ''}` : 'sua localização';
  } catch {
    return 'sua localização';
  }
}

class Component extends DCLogic {
  state = {
    screen: 'adocao', petId: 'luna', requested: [], boxScale: 1, logged: false, menuOpen: false,
    ngoStatus: 'idle', ngos: [], place: '', locMsg: '', cityQuery: '', radius: MAX_KM,
    don: { ngo: 'geral', amount: 50, custom: '', method: 'pix', step: 'form' },
    card: { number: '', name: '', exp: '', cvv: '', inst: '1' },
    pixLeft: 1800, copied: '',
    profile: { name: '', email: '', phone: '', city: '' },
    draft: null, pwd: { cur: '', next: '', conf: '' }, profileBusy: false, pwdBusy: false,
    donations: [], history: { requests: [], donations: [], reports: [] },
    rep: EMPTY_REPORT, reports: [], remotePets: [], adoptionIds: {}, repBusy: false, repError: '', donBusy: false,
    adoptAsk: null, adoptMsg: '', quit: null, quitReason: '', quitDetails: '', quitBusy: false,
    auth: 'login', signup: { name: '', email: '', pwd: '', phone: '', city: '', address: '', cnpj: '' }, authBusy: false, authError: '', showSuPwd: false, forgotEmail: '', forgotMsg: '', forgotBusy: false,
    toast: '', petQ: '', petF: {}, showPetF: false,
    help: { name: '', phone: '', city: '', contact: '', details: '' }, helpBusy: false, helpMsg: '', helpDone: false,
  };

  componentDidMount() {
    this.onResize = () => this.setState({ vw: window.innerWidth });
    window.addEventListener('resize', this.onResize);
    this.onResize();
    // Volta do link de confirmação de cadastro (Supabase Auth redireciona para /?confirmado=1, com #error=... se falhou).
    if (new URLSearchParams(location.search).has('confirmado')) {
      const failed = /error/.test(location.hash);
      history.replaceState(null, '', '/');
      this.go('login', { auth: 'login' });
      this.say(failed ? 'Este link de confirmação expirou ou já foi usado. Entre para pedir outro.' : 'E-mail confirmado! Agora é só entrar.');
    }
    fetch('/api/pets').then((r) => (r.ok ? r.json() : { pets: [] })).then(({ pets }) => this.setState({ remotePets: (pets || []).map(fromApiPet) })).catch(() => {});
    fetch('/api/conta/me').then((r) => (r.ok ? r.json() : null)).then((data) => { if (data?.user) { this.setUser(data.user); this.loadHistory(); } }).catch(() => {});
    this.timer = setInterval(() => {
      if (this.state.don.step === 'pix' && this.state.pixLeft > 0) this.setState((s) => ({ pixLeft: s.pixLeft - 1 }));
    }, 1000);
  }
  componentWillUnmount() { window.removeEventListener('resize', this.onResize); clearInterval(this.timer); clearTimeout(this.toastT); }
  // Pets de exemplo e doações que o servidor não guarda ficam no navegador, por conta, para sobreviver ao F5.
  // shortcut: só vale neste navegador; se o servidor passar a guardar tudo, remover.
  componentDidUpdate() {
    const s = this.state;
    if (!s.logged || !s.profile.email) return;
    const data = JSON.stringify({ requested: s.requested.filter((id) => PETS.some((p) => p.id === id)), donations: s.donations });
    // Só grava quando muda (o timer do PIX e cada tecla também disparam esta função). A chave entra na
    // comparação: outra conta na mesma aba com o mesmo conteúdo ainda precisa gravar na chave dela.
    const key = `adotapet:${s.profile.email}`;
    if (key + data === this.lastSaved) return;
    this.lastSaved = key + data;
    try { localStorage.setItem(key, data); } catch { /* armazenamento bloqueado */ }
  }
  loadLocal = (email) => {
    try { return JSON.parse(localStorage.getItem(`adotapet:${email}`)) || {}; } catch { return {}; }
  };

  go = (screen, extra = {}) => { this.setState({ screen, menuOpen: false, ...extra }); window.scrollTo({ top: 0 }); };
  say = (toast) => { clearTimeout(this.toastT); this.setState({ toast }); this.toastT = setTimeout(() => this.setState({ toast: '' }), 2600); };
  setRep = (p) => this.setState((s) => ({ rep: { ...s.rep, ...p }, repError: '' }));
  setDon = (p) => this.setState((s) => ({ don: { ...s.don, ...p } }));
  copy = (text, key) => { navigator.clipboard?.writeText(text).catch(() => {}); this.setState({ copied: key }); setTimeout(() => this.setState({ copied: '' }), 1800); };

  // Antes de enviar: abre a revisão do pedido (com opção de desistir sem enviar nada).
  askAdopt = (e, pet) => {
    if (this.state.requested.includes(pet.id)) return;
    this.adoptFrom = e?.currentTarget || null;
    this.setState({ adoptAsk: pet.id, adoptMsg: '' });
  };

  adopt = async (e, pet) => {
    if (this.state.requested.includes(pet.id)) return;
    const target = e?.currentTarget || this.adoptFrom || document.getElementById('caixa-adocao');
    if (pet.remote) {
      const { profile } = this.state;
      if (!phoneOk(profile.phone)) { this.go('editar'); this.say('Cadastre seu telefone no formato (XX)XXXXX-XXXX para pedir a adoção'); return; }
      try {
        const { request } = await postJson('/api/adocoes', { petId: pet.id, message: this.state.adoptMsg });
        this.setState((s) => ({ adoptionIds: { ...s.adoptionIds, [pet.id]: request.id } }));
      } catch (err) { this.say(err.message); return; }
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.setState((s) => ({ requested: [...s.requested, pet.id] }));
      this.say(`${pet.name} foi para sua caixa de adoção`);
      return;
    }
    const from = target.getBoundingClientRect();
    const box = document.getElementById('caixa-adocao');
    const to = box ? box.getBoundingClientRect() : from;
    const el = document.createElement('div');
    const sx = from.left + from.width / 2 - 26, sy = from.top + from.height / 2 - 26;
    Object.assign(el.style, { position: 'fixed', left: sx + 'px', top: sy + 'px', width: '52px', height: '52px', borderRadius: '999px', backgroundImage: `url(${pet.img})`, backgroundSize: 'cover', backgroundPosition: 'center', border: '3px solid #f97316', boxShadow: '0 8px 20px rgba(0,0,0,.25)', zIndex: 100, pointerEvents: 'none' });
    document.body.appendChild(el);
    const dx = to.left + to.width / 2 - 26 - sx, dy = to.top + to.height / 2 - 26 - sy;
    const anim = el.animate([
      { transform: 'translate(0,0) scale(1)' },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 90}px) scale(.85)`, offset: 0.45 },
      { transform: `translate(${dx}px, ${dy}px) scale(.25)`, opacity: 0.4 },
    ], { duration: 700, easing: 'cubic-bezier(.45,0,.55,1)' });
    anim.onfinish = () => {
      el.remove();
      this.setState((s) => ({ requested: [...s.requested, pet.id], boxScale: 1.22 }));
      setTimeout(() => this.setState({ boxScale: 1 }), 180);
      this.say(`${pet.name} foi para sua caixa de adoção`);
    };
  };

  loadNgos = async (pos, place) => {
    this.setState({ ngoStatus: 'loading', locMsg: '', place: typeof place === 'string' ? place : 'sua localização' });
    try {
      const [{ source, list }, name] = await Promise.all([fetchNearby(pos), place]);
      this.setState({ ngos: list, ngoSource: source, place: name, accuracy: pos.acc || 0, ngoStatus: 'done' });
    } catch {
      this.setState({ ngoStatus: 'idle', locMsg: 'Não foi possível buscar as ONGs agora. Tente de novo em instantes.' });
    }
  };
  locate = () => {
    if (!navigator.geolocation) { this.setState({ locMsg: 'Seu navegador não oferece geolocalização. Digite sua cidade.' }); return; }
    this.setState({ ngoStatus: 'locating', locMsg: '' });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const pos = { lat: coords.latitude, lng: coords.longitude, acc: coords.accuracy };
        this.loadNgos(pos, placeName(pos));
      },
      (err) => this.setState({ ngoStatus: 'idle', locMsg: err.code === 1 ? 'Você bloqueou o acesso à localização. Libere no ícone ao lado do endereço do site ou digite sua cidade.' : 'Não foi possível obter sua localização agora. Tente de novo ou digite sua cidade.' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };
  searchCity = async () => {
    const q = this.state.cityQuery.trim();
    if (!q) return;
    this.setState({ ngoStatus: 'loading', locMsg: '' });
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`);
      const [hit] = await res.json();
      if (!hit) { this.setState({ ngoStatus: 'idle', locMsg: 'Cidade não encontrada. Confira o nome e tente de novo.' }); return; }
      const pos = { lat: Number(hit.lat), lng: Number(hit.lon) };
      this.loadNgos(pos, placeName(pos, 10));
    } catch {
      this.setState({ ngoStatus: 'idle', locMsg: 'Não foi possível localizar essa cidade agora.' });
    }
  };

  // Durante (pedido em análise) ou depois (adoção aprovada): abre a janela de desistência.
  askQuit = (q) => this.setState({ quit: q, quitReason: '', quitDetails: '' });

  confirmQuit = async () => {
    const { quit, quitReason, quitDetails } = this.state;
    if (!quit || !quitReason || this.state.quitBusy) return;
    this.setState({ quitBusy: true });
    try {
      if (quit.requestId) {
        await postJson(`/api/adocoes/${quit.requestId}/desistir`, { reason: quitReason, details: quitDetails });
      }
      this.setState((st) => ({
        quit: null, quitBusy: false,
        requested: st.requested.filter((x) => x !== quit.petId),
        adoptionIds: Object.fromEntries(Object.entries(st.adoptionIds).filter(([k]) => k !== quit.petId)),
      }));
      this.say(quit.stage === 'approved' ? `Desistência registrada. A ONG vai combinar a devolução de ${quit.petName}.` : `Você desistiu do pedido de ${quit.petName}.`);
      await this.loadHistory();
      fetch('/api/pets').then((r) => (r.ok ? r.json() : null)).then((d) => d && this.setState((st) => ({ remotePets: [...d.pets.map(fromApiPet), ...st.remotePets.filter((p) => !d.pets.some((x) => x.id === p.id) && st.requested.includes(p.id))] }))).catch(() => {});
    } catch (err) {
      this.setState({ quitBusy: false });
      this.say(err.message);
    }
  };

  setUser = (u) => {
    const local = this.loadLocal(u.email);
    this.setState((s) => ({
      logged: true, profile: { name: u.name, email: u.email, phone: u.phone || '', city: u.city || '' }, draft: null,
      requested: [...new Set([...s.requested, ...(local.requested || [])])],
      donations: s.donations.length ? s.donations : local.donations || [],
    }));
  };

  // Pedidos, doações e denúncias da conta, vindos do banco.
  loadHistory = async () => {
    try {
      const res = await fetch('/api/conta/historico');
      if (!res.ok) return;
      const h = await res.json();
      const pending = h.requests.filter((r) => r.status === 'pending' && r.pet);
      this.setState((s) => ({
        history: h,
        requested: [...new Set([...s.requested.filter((id) => !s.remotePets.some((p) => p.id === id)), ...pending.map((r) => r.pet.id)])],
        adoptionIds: { ...s.adoptionIds, ...Object.fromEntries(pending.map((r) => [r.pet.id, r.id])) },
        remotePets: [...s.remotePets, ...pending.map((r) => fromApiPet({ ...r.pet, ngoName: r.ngoName })).filter((p) => !s.remotePets.some((x) => x.id === p.id))],
      }));
    } catch { /* sem servidor: mantém o que estiver na tela */ }
  };

  // Cadastro de ONG vai para análise do administrador; ONG só entra depois de aprovada.
  submitAuth = async () => {
    const s = this.state, su = s.signup, isOng = s.role === 'ong';
    const enter = (user) => {
      this.setUser(user);
      this.go(s.afterLogin || 'adocao', { afterLogin: null, authError: '', authBusy: false, signup: { ...su, pwd: '' } });
      this.say(`Olá, ${user.name.split(' ')[0]}!`);
      this.loadHistory();
    };
    this.setState({ authBusy: true, authError: '' });
    try {
      if (s.auth === 'signup' && !isOng) {
        const data = await postJson('/api/conta/cadastro', { name: su.name, email: su.email, password: su.pwd });
        // Com Supabase Auth a conta só vale depois do link de confirmação enviado por e-mail.
        if (data.pending) return this.setState({ auth: 'sent', authBusy: false, signup: { ...su, pwd: '' } });
        return enter(data.user);
      }
      if (s.auth === 'signup') {
        const res = await fetch('/api/ongs/cadastro', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: su.name, email: su.email, password: su.pwd, phone: su.phone, city: su.city, address: su.address, cnpj: su.cnpj }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Não foi possível enviar o cadastro.');
        this.setState({ auth: 'ongPending', authBusy: false });
        return;
      }
      const res = await fetch('/api/ongs/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: su.email, password: su.pwd }) });
      const data = await res.json().catch(() => ({}));
      this.setState({ authBusy: false });
      if (res.ok && data.notNgo) {
        // Não é ONG: tenta a conta pessoal.
        const u = await postJson('/api/conta/login', { email: su.email, password: su.pwd });
        return enter(u.user);
      }
      if (data.unconfirmed) return this.setState({ auth: 'sent' });
      if (!res.ok) throw new Error(data.error || 'Não foi possível entrar.');
      window.location.href = '/ong.html';
    } catch (err) {
      // 403 no login da conta pessoal = e-mail ainda não confirmado.
      if (err.status === 403) return this.setState({ auth: 'sent', authBusy: false });
      this.setState({ authBusy: false, authError: err instanceof TypeError ? 'Sem conexão com o servidor. Tente de novo.' : err.message });
    }
  };

  onInput = (path, fmt) => (e) => {
    const v = fmt ? fmt(e.target.value) : e.target.value;
    const [k, f] = path.split('.');
    this.setState((s) => ({ [k]: { ...(s[k] || s.profile), [f]: v } }));
  };
  // Mexer no formulário da denúncia apaga o erro do último envio.
  repInput = (path, fmt) => (e) => { this.onInput(path, fmt)(e); this.setState({ repError: '' }); };

  renderVals() {
    const s = this.state;
    const scr = s.screen;
    // Vitrine e contagens usam só os pets do banco; PETS de exemplo ficam acessíveis por id (caixa de adoção, detalhe).
    // Vitrine e contagens usam só os pets do banco; PETS de exemplo ficam acessíveis por id (caixa de adoção, detalhe).
    const ALL = s.remotePets;
    const findPet = (id) => ALL.find((x) => x.id === id) || PETS.find((x) => x.id === id);

    const petView = (p) => {
      const req = s.requested.includes(p.id);
      return {
        ...p, ageText: fmtAge(p.age), requested: req,
        btnLabel: req ? 'Na caixa' : `Adotar ${p.name}`, btnIcon: req ? 'check' : 'favorite', btnVariant: req ? 'secondary' : 'accent',
        open: () => this.go('pet', { petId: p.id }), adopt: (e) => (s.logged ? this.askAdopt(e, p) : this.go('login', { auth: 'login', afterLogin: 'pet', petId: p.id })),
      };
    };
    const chip = (on) => ({ on, bg: on ? '#f97316' : '#fff', color: on ? '#fff' : '#111', border: on ? '#f97316' : '#ddd' });
    // Busca + filtros da vitrine (clicar de novo no filtro marcado desmarca).
    const norm = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const pf = s.petF, q = norm(s.petQ.trim());
    const ageGroup = (m) => (m < 12 ? 'Filhote' : m <= 84 ? 'Adulto' : 'Idoso');
    const PET_FILTERS = [
      ['species', 'Espécie', [...new Set(ALL.map((p) => p.species))], (p) => p.species],
      ['size', 'Porte', ['Pequeno', 'Médio', 'Grande'], (p) => p.size],
      ['sex', 'Sexo', ['Fêmea', 'Macho'], (p) => p.sex],
      ['age', 'Idade', ['Filhote', 'Adulto', 'Idoso'], (p) => ageGroup(p.age)],
      ['health', 'Saúde', ['Vacinado', 'Castrado', 'Vermifugado'], (p) => [p.vac && 'Vacinado', p.cast && 'Castrado', p.verm && 'Vermifugado']],
    ];
    const shown = ALL.filter((p) => (!q || [p.name, p.breed, p.species, p.ngoName].some((x) => norm(x).includes(q)))
      && PET_FILTERS.every(([k, , , get]) => !pf[k] || [].concat(get(p)).includes(pf[k])));
    const petFilters = PET_FILTERS.map(([k, label, opts]) => ({
      label, opts: opts.map((o) => ({ label: o, ...chip(pf[k] === o), pick: () => this.setState((st) => ({ petF: { ...st.petF, [k]: st.petF[k] === o ? '' : o } })) })),
    }));
    const pets = shown.map(petView);
    const cur = petView(findPet(s.petId) || PETS[0]);
    const pet = {
      ...cur,
      facts: [{ label: 'Idade', value: cur.ageText }, { label: 'Sexo', value: cur.sex }, { label: 'Porte', value: cur.size }, { label: 'Espécie', value: cur.species }],
      health: [['vac', 'Vacinado', 'vaccines'], ['cast', 'Castrado', 'content_cut'], ['verm', 'Vermifugado', 'medication']].map(([k, label, icon]) => ({
        label: cur[k] ? label : `Não ${label.toLowerCase()}`, icon: cur[k] ? icon : 'remove',
        bg: cur[k] ? '#fff3e8' : '#f2f4f7', color: cur[k] ? '#c2410c' : '#64748b',
      })),
    };

    const requestList = s.requested.map((id) => {
      const p = findPet(id);
      if (!p) return null;
      const cancel = () => this.askQuit({ requestId: p.remote ? s.adoptionIds[id] : null, petId: id, petName: p.name, ngoName: p.ngoName, stage: 'pending' });
      const hr = s.history.requests.find((r) => r.id === s.adoptionIds[id]);
      return { ...p, sentText: hr ? `enviado em ${new Date(hr.createdAt).toLocaleDateString('pt-BR')}` : 'enviado agora', open: () => this.go('pet', { petId: id }), cancel };
    }).filter(Boolean);

    // ONGs
    const busy = s.ngoStatus === 'locating' || s.ngoStatus === 'loading';
    const radii = [5, 10, 20, 30].map((r) => {
      const on = s.radius === r;
      return { on, label: `Até ${r} km`, pick: () => this.setState({ radius: r }), bg: on ? '#f97316' : '#fff', color: on ? '#fff' : '#111', border: on ? '#f97316' : '#ddd' };
    });
    const ngoList = s.ngos.filter((n) => n.dist <= s.radius).map((n, i) => {
      const catalogo = isCatalogo(n), phone = String(n.phone || ''), site = catalogo ? safeHttpUrl(n.site) : '', redes = redesIcons(n);
      return {
        ...n, phone, catalogo, siteUrl: site, hasSite: !!site, canDonate: !catalogo, redesIcons: redes, hasRedes: redes.length > 0,
        distText: fmtKm(n.dist), nearest: i === 0 && !n.catalogo, border: i === 0 && !n.catalogo ? '2px solid #f97316' : '1px solid #ececec',
        addressText: n.address || 'Endereço não informado', hasPhone: !!phone, tel: `tel:${phone.replace(/[^\d+]/g, '')}`,
        mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${n.lat},${n.lng}`,
        donate: () => { this.setDon({ ngo: n.id, ngoName: n.name, ngoDist: n.dist, step: 'form' }); this.go('doacoes'); },
      };
    });

    // Doação
    const d = s.don;
    const value = d.custom ? parseAmount(d.custom) : d.amount;
    const valid = Number.isFinite(value) && value >= MIN_DON && value <= MAX_DON;
    const valueProblem = !d.custom || valid ? '' : !Number.isFinite(value) ? 'Valor inválido' : value < MIN_DON ? `Mínimo de ${brl(MIN_DON)}` : `Máximo de ${brl(MAX_DON)}`;
    // A ONG escolhida continua valendo mesmo que a lista de ONGs mude (nova busca) ou que ela não esteja entre as primeiras.
    const chosenNgo = s.ngos.find((n) => n.id === d.ngo && !isCatalogo(n)) || (d.ngo !== 'geral' && !String(d.ngo).startsWith('cat/') && d.ngoName ? { id: d.ngo, name: d.ngoName, dist: d.ngoDist } : null);
    const donNgoName = chosenNgo ? chosenNgo.name : 'Doação geral';
    const sel = (on) => ({ on, border: on ? '2px solid #f97316' : '1px solid #ececec', bg: on ? '#fff3e8' : '#fff', iconColor: on ? '#f97316' : '#64748b' });
    // Doação só para ONG cadastrada: o catálogo de referência não entra nas opções.
    const nearNgos = s.ngos.filter((n) => !isCatalogo(n)).slice(0, 7);
    if (chosenNgo && !nearNgos.some((n) => n.id === chosenNgo.id)) nearNgos.unshift(chosenNgo);
    const ngoOptions = [
      ...nearNgos.map((n) => ({ id: n.id, name: n.name, ngoName: n.name, ngoDist: n.dist, sub: Number.isFinite(n.dist) ? `${fmtKm(n.dist)} de você` : 'ONG escolhida', icon: 'home_work' })),
      { id: 'geral', name: 'Doação geral', sub: 'Dividida entre ONGs parceiras', icon: 'diversity_1' },
    ].map((o) => ({ ...o, ...sel(d.ngo === o.id || (o.id === 'geral' && !chosenNgo)), pick: () => this.setDon({ ngo: o.id, ngoName: o.ngoName || '', ngoDist: o.ngoDist }) }));
    const amounts = AMOUNTS.map((a) => {
      const on = !d.custom && d.amount === a;
      return { on, label: `R$ ${a}`, pick: () => this.setDon({ amount: a, custom: '' }), bg: on ? '#f97316' : '#fff', color: on ? '#fff' : '#111', border: on ? '#f97316' : '#ddd' };
    });
    const methods = METHODS.map((m) => ({ ...m, ...sel(d.method === m.id), pick: () => this.setDon({ method: m.id }) }));
    const donMethodName = METHODS.find((m) => m.id === d.method).label;
    const animals = Math.floor(value / COST_PER_ANIMAL);
    const impactText = !valid ? 'Toda doação ajuda em resgates, vacinas e alimentação.'
      : animals < 1 ? `Com ${brl(value)}: você ajuda a pagar a castração e a cirurgia de 1 animal.`
      : `Com ${brl(value)}: ${animals} ${animals === 1 ? 'animal pode' : 'animais podem'} ter acesso a castração e cirurgias.`;

    const r = rng(Math.round(value * 100) + d.ngo.length * 17);
    const N = 29, cell = 6, rects = [];
    const finder = (x, y) => {
      for (const [fx, fy] of [[0, 0], [N - 7, 0], [0, N - 7]]) if (x >= fx && x < fx + 7 && y >= fy && y < fy + 7) { const a = x - fx, b = y - fy; return a === 0 || a === 6 || b === 0 || b === 6 || (a >= 2 && a <= 4 && b >= 2 && b <= 4) ? 1 : 0; }
      for (const [fx, fy] of [[0, 0], [N - 8, 0], [0, N - 8]]) if (x >= fx && x < fx + 8 && y >= fy && y < fy + 8) return 0;
      return -1;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const f = finder(x, y); if (f === 1 || (f === -1 && r() > 0.52)) rects.push(React.createElement('rect', { key: `${x}-${y}`, x: x * cell, y: y * cell, width: cell, height: cell })); }
    const qrSvg = React.createElement('svg', { width: N * cell, height: N * cell, viewBox: `0 0 ${N * cell} ${N * cell}`, fill: '#111', style: { display: 'block' }, shapeRendering: 'crispEdges' }, rects);
    const amtStr = valid ? value.toFixed(2) : '0.00';
    const pixCode = `00020126580014br.gov.bcb.pix0136adotapet-${d.ngo.replace(/\W/g, '')}52040000530398654${String(amtStr.length).padStart(2, '0')}${amtStr}5802BR5913ADOTAPET6009CRICIUMA62070503***6304A1F3`;
    const mm = String(Math.floor(s.pixLeft / 60)).padStart(2, '0'), ss = String(s.pixLeft % 60).padStart(2, '0');

    const br = rng(Math.round(value * 7) + 3), bars = [];
    let bx = 0, k = 0;
    while (bx < 600) { const w = 1 + Math.floor(br() * 3); bars.push(React.createElement('rect', { key: k++, x: bx, y: 0, width: w, height: 56 })); bx += w + 1 + Math.floor(br() * 3); }
    const barcodeSvg = React.createElement('svg', { viewBox: '0 0 600 56', preserveAspectRatio: 'none', style: { width: '100%', height: 56, display: 'block' }, fill: '#111' }, bars);
    const cents = String(Math.round((valid ? value : 0) * 100)).padStart(10, '0');
    const boletoLine = `23793.38128 60000.000003 35000.063305 9 9876${cents}`;
    const due = new Date(); due.setDate(due.getDate() + 3);

    const c = s.card;
    const digits = c.number.replace(/\D/g, '');
    const hit = BRANDS.find(([, , re]) => re.test(digits));
    const brandId = digits.length >= 1 && hit ? hit[0] : 'none';
    const brand = { visa: brandId === 'visa', master: brandId === 'master', elo: brandId === 'elo', amex: brandId === 'amex', hiper: brandId === 'hiper', none: brandId === 'none' };
    // Só a bandeira reconhecida aparece; sem número reconhecido, nenhuma.
    const brandChips = brandId === 'none' ? [] : [{ label: hit[1], border: '#f97316', color: '#c2410c', bg: '#fff3e8' }];
    const isAmex = brandId === 'amex';
    const maxLen = isAmex ? 15 : 16;
    const cardNumberShown = isAmex
      ? (digits + '•'.repeat(Math.max(0, 15 - digits.length))).slice(0, 15).replace(/^(.{4})(.{6})(.{5})$/, '$1 $2 $3')
      : (digits + '•'.repeat(Math.max(0, 16 - digits.length))).slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
    const cardProblems = [
      digits.length !== maxLen ? `o número do cartão (${maxLen} dígitos)` : !luhn(digits) ? 'um número de cartão válido (confira os dígitos)' : '',
      c.name.trim().length > 2 ? '' : 'o nome impresso no cartão',
      expOk(c.exp) ? '' : /^\d{2}\/\d{2}$/.test(c.exp) ? 'uma validade que não esteja vencida' : 'a validade (MM/AA)',
      c.cvv.length === 3 ? '' : 'o CVV (3 dígitos)',
    ].filter(Boolean);
    const cantPay = cardProblems.length > 0;
    const cardHint = cantPay ? `Falta informar ${cardProblems.join(', ').replace(/, ([^,]*)$/, ' e $1')}.` : '';
    const installments = [1, 2, 3].map((n) => ({ value: String(n), label: n === 1 ? `À vista · ${brl(valid ? value : 0)}` : `${n}x de ${brl((valid ? value : 0) / n)} sem juros` }));

    const doneText = {
      pix: `Recebemos seu PIX de ${brl(value)} para ${donNgoName}. O comprovante foi enviado para ${s.profile.email}.`,
      card: `Pagamento de ${brl(value)} aprovado para ${donNgoName}. O comprovante foi enviado para ${s.profile.email}.`,
      boleto: `Seu boleto de ${brl(value)} para ${donNgoName} foi enviado para ${s.profile.email}. A doação é confirmada após a compensação.`,
    }[d.method];

    // Perfil
    const draft = s.draft || s.profile;
    const dirty = JSON.stringify(draft) !== JSON.stringify(s.profile);
    const p = s.pwd;
    const pwdOk = p.cur.length > 0 && p.next.length >= 8 && p.next === p.conf;
    const pwdBad = p.next && (p.next.length < 8 || (p.conf && p.next !== p.conf));
    const pwdHint = !p.next ? 'Use pelo menos 8 caracteres.' : p.next.length < 8 ? 'A nova senha precisa ter 8 caracteres ou mais.' : p.conf && p.next !== p.conf ? 'As senhas não conferem.' : p.conf ? 'Tudo certo.' : 'Confirme a nova senha.';
    const initials = s.profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
    const H = s.history;
    const fmtDay = (iso) => new Date(iso).toLocaleDateString('pt-BR');
    const REQ_TAG = { pending: ['Pedido em análise', '#fff3e8', '#c2410c'], approved: ['Adoção aprovada', '#dcfce7', '#15803d'], rejected: ['Pedido recusado', '#f2f4f7', '#64748b'], withdrawn: ['Você desistiu', '#f2f4f7', '#64748b'] };
    const myPets = H.requests.filter((r) => r.pet).map((r) => {
      const [label, tagBg, tagColor] = REQ_TAG[r.status] || REQ_TAG.pending;
      const extra = r.status === 'approved' && r.ngoContact ? ` · ${r.ngoContact.phone}` : r.status === 'withdrawn' && r.withdrawnAt ? ` em ${fmtDay(r.withdrawnAt)}` : '';
      const canQuit = r.status === 'pending' || r.status === 'approved';
      return {
        id: r.id, name: r.pet.name, img: r.pet.photoUrl, status: `${label}${extra}`, tagBg, tagColor,
        open: () => (findPet(r.pet.id) ? this.go('pet', { petId: r.pet.id }) : this.say(`${r.pet.name} não está mais na vitrine.`)),
        canQuit, quitLabel: r.status === 'approved' ? 'Desistir da adoção' : 'Desistir do pedido',
        quit: () => this.askQuit({ requestId: r.id, petId: r.pet.id, petName: r.pet.name, ngoName: r.ngoName, stage: r.status }),
      };
    });
    const METHOD_LABEL = { pix: 'PIX', card: 'Cartão', boleto: 'Boleto' };
    const serverDonations = H.donations.map((x) => ({ ngo: x.ngoName, method: METHOD_LABEL[x.method] || x.method, value: x.amountCents / 100, date: fmtDay(x.createdAt), pending: x.status === 'pending' }));
    const allDonations = [...s.donations, ...serverDonations];
    const totalDonated = allDonations.filter((x) => !x.pending).reduce((a, x) => a + x.value, 0);
    const adoptedCount = H.requests.filter((r) => r.status === 'approved').length;
    const pendingCount = H.requests.filter((r) => r.status === 'pending').length;
    const methodIcon = { PIX: 'qr_code_2', 'Cartão': 'credit_card', Boleto: 'receipt_long' };

    // Denúncias
    const rp = s.rep;
    const repMissing = [
      !rp.type.length && 'o tipo de situação',
      rp.type.includes('outro') && rp.other.trim().length < 3 && 'qual é o outro motivo',
      rp.place.trim().length < 5 && 'o local',
      rp.desc.trim().length < 20 && 'uma descrição (mín. 20 caracteres)',
      !rp.anon && !(phoneOk(rp.contact) || /\S+@\S+\.\S+/.test(rp.contact)) && 'um contato para retorno (telefone (XX)XXXXX-XXXX ou e-mail)',
    ].filter(Boolean);
    // Aceita um tipo, uma lista ou "abandono,fome" (como vem do servidor).
    const repTypeLabel = (ids) => String(ids).split(',').map((id) => (REPORT_TYPES.find(([x]) => x === id) || [, 'Outro'])[1]).join(', ');
    const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

    const su = s.signup;
    const emailOk = /\S+@\S+\.\S+/.test(su.email), pwdLen = su.pwd.length >= 8;
    const authOk = s.auth !== 'signup' ? emailOk && su.pwd.length > 0
      : s.role === 'ong' ? su.name.trim().length >= 3 && emailOk && pwdLen && phoneOk(su.phone) && su.city.trim().length >= 2
      : !!su.name.trim() && emailOk && pwdLen;
    const NAV = [['adocao', 'Adoção', 'pets'], ['denuncias', 'Denúncias', 'warning'], ['ongs', 'ONGs', 'location_on'], ['doacoes', 'Doações', 'volunteer_activism']];
    const onScreens = { adocao: ['adocao', 'pet'] };

    const vw = s.vw || 1280;
    const byId = (id) => PETS.find((x) => x.id === id);
    return {
      heroWide: vw >= 900, heroNarrow: vw < 900,
      // Em telas estreitas os links vão para uma segunda linha, para não ficarem escondidos fora da tela.
      navPad: vw < 760 ? '0 16px 10px' : '0 24px', navOrder: vw < 760 ? 3 : 0, navBasis: vw < 760 ? '100%' : 'auto', navJustify: vw < 760 ? 'center' : 'flex-end',
      navFont: vw < 420 ? '12px' : '16px', navBtnPad: vw < 420 ? '4px' : '16px', navGap: vw < 420 ? '2px' : '7px', navFlex: vw < 420 ? '1 1 0' : vw < 760 ? '1 1 auto' : 'none',
      navDir: vw < 420 ? 'column' : 'row', navH: vw < 420 ? '54px' : '46px', navIcon: vw < 420 ? '20px' : '22px',
      heroPet: petView(byId('luna')),
      heroSide: byId('thor').img, heroLeft: byId('milo').img, heroCenter: U('1548199973-03cce0bbc87b'), heroRight: byId('nina').img,
      heroAvatars: [byId('milo').img, byId('amora').img, byId('thor').img],
      goDoacoes: () => this.go('doacoes'),
      scrollToPets: () => { const el = document.getElementById('lista-pets'); const nav = document.querySelector('nav'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (nav ? nav.offsetHeight : 76) - 20, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
      navLinks: NAV.map(([id, label, icon]) => {
        const on = (onScreens[id] || [id]).includes(scr);
        return { label, icon, on, off: !on, go: () => this.go(id), bg: on ? '#f97316' : 'transparent', color: on ? '#fff' : '#475569' };
      }),
      goHome: () => this.go('adocao'), goPedidos: () => this.go('pedidos'), goPerfil: () => this.go('perfil'), goEditar: () => this.go('editar'), goOngs: () => this.go('ongs'),
      goLogin: () => this.go('login', { auth: 'login' }),
      logged: s.logged, loggedOut: !s.logged,
      menuOpen: s.menuOpen, toggleMenu: () => this.setState((st) => ({ menuOpen: !st.menuOpen })), closeMenu: () => this.setState({ menuOpen: false }),
      ringW: s.menuOpen || scr === 'perfil' || scr === 'editar' ? '3px' : '0px',
      logout: () => {
        fetch('/api/conta/logout', { method: 'POST' }).catch(() => {});
        this.go('adocao', { logged: false, auth: 'login', requested: [], adoptionIds: {}, history: { requests: [], donations: [], reports: [] }, donations: [], profile: { name: '', email: '', phone: '', city: '' }, draft: null });
        this.say('Você saiu da sua conta');
      },
      login: () => { this.go(s.afterLogin || 'adocao', { logged: true, afterLogin: null }); this.say(`Olá, ${s.profile.name.split(' ')[0]}!`); },
      boxLabel: s.requested.length ? `Caixa de adoção, ${s.requested.length} ${s.requested.length === 1 ? 'pedido' : 'pedidos'}` : 'Caixa de adoção', boxScale: s.boxScale, boxBorder: scr === 'pedidos' ? '#f97316' : '#ececec',
      hasRequests: s.requested.length > 0, noRequests: s.requested.length === 0, requestCount: s.requested.length,
      initials, profile: s.profile, hasPhone: !!s.profile.phone, hasCity: !!s.profile.city, profileIncomplete: !phoneOk(s.profile.phone),
      isAdocao: scr === 'adocao', isPet: scr === 'pet', isPedidos: scr === 'pedidos', isOngs: scr === 'ongs', isDoacoes: scr === 'doacoes', isPerfil: scr === 'perfil', isEditar: scr === 'editar', isLogin: scr === 'login', isDenuncias: scr === 'denuncias',
      pets, petCount: ALL.length, pet, requestList,
      petQ: s.petQ, onPetQ: (e) => this.setState({ petQ: e.target.value }), petFilters,
      showPetF: s.showPetF, togglePetF: () => this.setState((st) => ({ showPetF: !st.showPetF })),
      petFilterLabel: (() => { const n = Object.values(pf).filter(Boolean).length; return n ? `Filtros (${n})` : 'Filtros'; })(),
      petFiltered: !!q || Object.values(pf).some(Boolean), noPets: pets.length === 0,
      clearPetF: () => this.setState({ petQ: '', petF: {} }),
      shownText: `${pets.length} de ${ALL.length} ${ALL.length === 1 ? 'animal' : 'animais'}`,
      busy, locate: this.locate, searchCity: this.searchCity,
      cityQuery: s.cityQuery, onCity: (e) => this.setState({ cityQuery: e.target.value }), onCityKey: (e) => { if (e.key === 'Enter') this.searchCity(); },
      locateLabel: s.ngoStatus === 'locating' ? 'Obtendo localização…' : 'Usar minha localização',
      locText: s.ngoStatus === 'done'
        ? `Abrigos e ONGs a até ${s.radius} km de ${s.place}${s.accuracy > 1000 ? ` (localização aproximada, ±${fmtKm(s.accuracy / 1000)})` : ''}, da mais próxima para a mais distante. Fonte: ${s.ngoSource}.`
        : `Mostramos abrigos e ONGs reais a até ${MAX_KM} km de você.`,
      hasLocMsg: !!s.locMsg, locMsg: s.locMsg,
      isLoadingNgos: s.ngoStatus === 'loading', ngosReady: s.ngoStatus === 'done',
      radii, ngoList, ngoEmpty: ngoList.length === 0,
      ngoEmptyText: s.ngos.length ? `Nenhuma ONG a até ${s.radius} km. Aumente o raio.`
        : s.ngoSource === 'OpenStreetMap' ? `Ainda não há ONGs cadastradas no AdotaPet nem no OpenStreetMap a até ${MAX_KM} km de ${s.place}.`
        : `Não encontramos abrigos ou ONGs a até ${MAX_KM} km de ${s.place}. Tente outra cidade.`,
      ngoCountText: `${ngoList.length} ${ngoList.length === 1 ? 'encontrada' : 'encontradas'}`,
      donIsForm: d.step === 'form', donIsPix: d.step === 'pix', donIsCard: d.step === 'card', donIsBoleto: d.step === 'boleto', donIsDone: d.step === 'done',
      ngoOptions, needNgos: !s.ngos.some((n) => !isCatalogo(n)), findNgosLabel: busy ? 'Buscando ONGs…' : 'Encontrar ONGs perto de mim',
      amounts, methods, customAmount: d.custom,
      onCustomAmount: (e) => this.setDon({ custom: e.target.value.replace(/[^\d,.]/g, '') }),
      cantContinue: !valid, continueLabel: valid ? (s.logged ? `Continuar · ${brl(value)}` : `Entrar para doar · ${brl(value)}`) : valueProblem || 'Informe um valor',
      valueProblem, hasValueProblem: !!valueProblem,
      toPayment: () => {
        if (!s.logged) { this.go('login', { auth: 'login', afterLogin: 'doacoes' }); this.say('Entre na sua conta para concluir a doação'); return; }
        this.setState((st) => ({ don: { ...st.don, step: st.don.method }, pixLeft: 1800 }));
      },
      backToForm: () => this.setDon({ step: 'form' }),
      finish: async () => {
        if (s.don.step === 'pix' && s.pixLeft === 0) { this.say('O código PIX expirou. Gere um novo código.'); return; }
        if (s.donBusy) return;
        if (String(d.ngo).startsWith('ap/')) {
          this.setState({ donBusy: true });
          try {
            await postJson('/api/doacoes', { ngoId: d.ngo.slice(3), amount: value, method: d.method, donorName: s.profile.name, donorEmail: s.profile.email });
          } catch (err) { this.setState({ donBusy: false }); this.say(err.message); return; }
        }
        const saved = String(d.ngo).startsWith('ap/');
        this.setState((st) => ({ donBusy: false, don: { ...st.don, step: 'done' }, donations: saved ? st.donations : [{ ngo: donNgoName, method: donMethodName, value, date: today(), pending: d.method === 'boleto' }, ...st.donations] }));
        if (saved) this.loadHistory();
      },
      resetDonation: () => this.setState((st) => ({ don: { ...st.don, step: 'form', custom: '' }, card: { number: '', name: '', exp: '', cvv: '', inst: '1' } })),
      donNgoName, donMethodName, donValueText: valid ? brl(value) : '—', impactText, doneText,
      qrSvg, pixCode, pixTimer: `${mm}:${ss}`, pixExpired: s.pixLeft === 0, pixActive: s.pixLeft > 0, renewPix: () => this.setState({ pixLeft: 1800 }), copyPix: () => this.copy(pixCode, 'pix'), pixCopyLabel: s.copied === 'pix' ? 'Copiado' : 'Copiar',
      barcodeSvg, boletoLine, boletoDue: due.toLocaleDateString('pt-BR'),
      copyBoleto: () => this.copy(boletoLine.replace(/\D/g, ''), 'boleto'), boletoCopyLabel: s.copied === 'boleto' ? 'Código copiado' : 'Copiar código',
      downloadBoleto: () => {
        const esc = (x) => String(x).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
        download(`boleto-adotapet-${today().replace(/\//g, '-')}.html`, `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Boleto AdotaPet</title>
<style>body{font:14px system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;color:#111}h1{font-size:20px}dl{display:grid;grid-template-columns:140px 1fr;gap:8px}dt{color:#64748b}code{font:15px monospace;word-break:break-all}.aviso{margin-top:24px;padding:12px;border:1px dashed #f97316;border-radius:8px;color:#c2410c}</style></head>
<body><h1>Boleto de doação — AdotaPet</h1><dl><dt>Beneficiário</dt><dd>${esc(donNgoName)}</dd><dt>Pagador</dt><dd>${esc(s.profile.name)}</dd><dt>Valor</dt><dd>${esc(brl(value))}</dd><dt>Vencimento</dt><dd>${esc(due.toLocaleDateString('pt-BR'))}</dd></dl>
<p>Linha digitável:</p><p><code>${esc(boletoLine)}</code></p><p class="aviso">Documento de demonstração: este boleto não é válido para pagamento.</p><script>print()<\/script></body></html>`);
        this.say('Boleto baixado. Abra o arquivo para imprimir ou salvar em PDF.');
      },
      card: c, brand, brandChips, cardNumberShown, cardNameShown: c.name || 'Nome do titular', cardExpShown: c.exp || 'MM/AA', cvvPh: '123',
      cantPay, cardHint, hasCardHint: !!cardHint, installments, payLabel: s.donBusy ? 'Processando…' : valid ? `Pagar ${brl(value)}` : 'Pagar',
      stats: [{ value: String(adoptedCount), label: adoptedCount === 1 ? 'adoção aprovada' : 'adoções aprovadas' }, { value: String(pendingCount), label: pendingCount === 1 ? 'pedido em análise' : 'pedidos em análise' }, { value: brl(totalDonated).replace(',00', ''), label: 'doados' }],
      myPets, hasMyPets: myPets.length > 0, noMyPets: myPets.length === 0,
      donationHistory: allDonations.map((x) => ({ ...x, method: x.pending ? `${x.method} · aguardando pagamento` : x.method, valueText: brl(x.value), icon: methodIcon[x.method] || 'volunteer_activism' })),
      hasDonations: allDonations.length > 0, noDonations: allDonations.length === 0,
      draft, notDirty: !dirty || !phoneOk(draft.phone), phoneInvalid: !phoneOk(draft.phone), emailChanged: draft.email !== s.profile.email,
      discard: () => this.setState({ draft: null }),
      saveProfile: async () => {
        if (s.profileBusy) return;
        this.setState({ profileBusy: true });
        try {
          const r = await fetch('/api/conta/perfil', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || 'Não foi possível salvar.');
          this.setUser(j.user);
          this.setState({ profileBusy: false });
          this.say('Perfil atualizado');
        } catch (err) { this.setState({ profileBusy: false }); this.say(err.message); }
      },
      saveProfileLabel: s.profileBusy ? 'Salvando…' : 'Salvar alterações',
      pwd: p, pwdHint, pwdHintColor: pwdBad ? '#b42318' : '#64748b',
      cantChangePwd: !pwdOk || s.pwdBusy,
      changePwd: async () => {
        if (!pwdOk || s.pwdBusy) return;
        this.setState({ pwdBusy: true });
        try {
          const r = await fetch('/api/conta/senha', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current: p.cur, next: p.next }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || 'Não foi possível trocar a senha.');
          this.setState({ pwdBusy: false, pwd: { cur: '', next: '', conf: '' } });
          this.say('Senha atualizada');
        } catch (err) { this.setState({ pwdBusy: false }); this.say(err.message); }
      },
      changePwdLabel: s.pwdBusy ? 'Salvando…' : 'Atualizar senha',
      authSent: s.auth === 'sent', authOngPending: s.auth === 'ongPending', authForgot: s.auth === 'forgot', authHelp: s.auth === 'help', authForm: !['sent', 'ongPending', 'forgot', 'help'].includes(s.auth), isSignup: s.auth === 'signup',
      isOngSignup: s.auth === 'signup' && s.role === 'ong',
      authFormMax: vw >= 900 ? '50vw' : '100%', authEmail: su.email,
      authTitle: s.auth === 'signup' ? 'Crie sua conta' : 'Bem-vindo de volta',
      authSubtitle: s.auth === 'signup' ? (s.role === 'ong' ? 'Cadastre sua ONG para receber adoções, denúncias e doações' : 'Crie sua conta para adotar, doar e acompanhar seus pedidos') : 'Entre para adotar, doar e acompanhar seus pedidos',
      authTabs: [['login', 'Entrar', 'login'], ['signup', 'Cadastrar', 'person_add']].map(([id, label, icon]) => {
        const on = (s.auth === 'signup') === (id === 'signup');
        return { on, label, icon, pick: () => this.setState({ auth: id, authError: '' }), bg: on ? '#fff' : 'transparent', color: on ? '#f97316' : '#64748b', shadow: on ? '0 4px 6px -1px rgba(0,0,0,.05),0 2px 4px -1px rgba(0,0,0,.03)' : 'none' };
      }),
      roles: [['comum', 'Para adotar'], ['ong', 'Sou uma ONG']].map(([id, label]) => {
        const on = (s.role || 'comum') === id;
        return { on, label, pick: () => this.setState({ role: id, authError: '' }), border: on ? '#f97316' : 'rgba(226,232,240,.8)', bg: on ? 'rgba(249,115,22,.05)' : 'rgba(255,255,255,.5)', color: on ? '#f97316' : '#64748b', shadow: on ? '0 4px 12px rgba(249,115,22,.1)' : 'none' };
      }),
      nameLabel: s.role === 'ong' ? 'Nome da ONG' : 'Nome completo', namePh: s.role === 'ong' ? 'Ex: Abrigo São Francisco' : 'Ex: João Silva',
      pwdPh: s.auth === 'signup' ? 'Mínimo de 8 caracteres' : 'Sua senha',
      pwdAutocomplete: s.auth === 'signup' ? 'new-password' : 'current-password', nameAutocomplete: s.role === 'ong' ? 'organization' : 'name',
      cantAuth: !authOk || s.authBusy,
      submitBg: authOk && !s.authBusy ? '#f97316' : '#94a3b8',
      submitLabel: s.authBusy ? 'Enviando…' : s.auth === 'signup' ? (s.role === 'ong' ? 'Enviar para análise' : 'Criar conta') : 'Entrar',
      authSubmit: this.submitAuth,
      hasAuthError: !!s.authError, authError: s.authError,
      toSignup: () => this.setState({ auth: 'signup', authError: '' }),
      toLoginForm: () => this.setState({ auth: 'login', authError: '', forgotMsg: '' }),
      showForgotLink: s.auth === 'login',
      openForgot: () => this.setState({ auth: 'forgot', forgotEmail: su.email || s.profile.email, forgotMsg: '', authError: '' }),
      forgotEmail: s.forgotEmail, onForgotEmail: (e) => this.setState({ forgotEmail: e.target.value }),
      hasForgotMsg: !!s.forgotMsg, forgotMsg: s.forgotMsg,
      cantForgot: !/\S+@\S+\.\S+/.test(s.forgotEmail) || s.forgotBusy,
      forgotBg: /\S+@\S+\.\S+/.test(s.forgotEmail) && !s.forgotBusy ? '#f97316' : '#94a3b8',
      forgotLabel: s.forgotBusy ? 'Enviando…' : 'Enviar link de recuperação',
      sendForgot: async () => {
        if (!/\S+@\S+\.\S+/.test(s.forgotEmail) || s.forgotBusy) return;
        this.setState({ forgotBusy: true, forgotMsg: '' });
        try {
          // Envia para os dois tipos de conta: a resposta é igual exista ou não a conta.
          const [a] = await Promise.all([
            postJson('/api/senha/esqueci', { email: s.forgotEmail, tipo: 'user' }),
            postJson('/api/senha/esqueci', { email: s.forgotEmail, tipo: 'ngo' }).catch(() => null),
          ]);
          this.setState({ forgotBusy: false, forgotMsg: a.message });
        } catch (err) {
          this.setState({ forgotBusy: false, forgotMsg: err.message });
        }
      },
      // "Não lembro o e-mail": formulário que vai para o painel do administrador.
      help: s.help, hasHelpMsg: !!s.helpMsg, helpMsg: s.helpMsg, helpDone: s.helpDone, helpForm: !s.helpDone,
      openHelp: () => this.setState({ auth: 'help', helpMsg: '', helpDone: false }),
      backToForgot: () => this.setState({ auth: 'forgot', helpMsg: '' }),
      cantHelp: s.helpBusy || s.help.name.trim().length < 3 || !phoneOk(s.help.phone) || s.help.details.trim().length < 10,
      helpBg: s.helpBusy || s.help.name.trim().length < 3 || !phoneOk(s.help.phone) || s.help.details.trim().length < 10 ? '#94a3b8' : '#f97316',
      helpLabel: s.helpBusy ? 'Enviando…' : 'Enviar para a equipe',
      sendHelp: async () => {
        if (s.helpBusy) return;
        this.setState({ helpBusy: true, helpMsg: '' });
        try {
          const data = await postJson('/api/senha/ajuda', s.help);
          this.setState({ helpBusy: false, helpDone: true, helpMsg: data.message, help: { name: '', phone: '', city: '', contact: '', details: '' } });
        } catch (err) {
          this.setState({ helpBusy: false, helpMsg: err instanceof TypeError ? 'Sem conexão com o servidor. Tente de novo.' : err.message });
        }
      },
      suPwdType: s.showSuPwd ? 'text' : 'password',
      suPwdEyeIcon: s.showSuPwd ? 'visibility_off' : 'visibility',
      suPwdEyeLabel: s.showSuPwd ? 'Ocultar senha' : 'Mostrar senha',
      toggleSuPwd: () => this.setState((st) => ({ showSuPwd: !st.showSuPwd })),
      signup: su,
      resend: () => postJson('/api/conta/reenviar-confirmacao', { email: su.email })
        .then(() => this.say(`Se a conta ainda não foi confirmada, reenviamos o link para ${su.email}`))
        .catch((err) => this.say(err.message)),
      rep: rp, repIsForm: rp.step === 'form', repIsDone: rp.step === 'done',
      repTypes: REPORT_TYPES.map(([id, label, icon]) => ({ label, icon, ...chip(rp.type.includes(id)), pick: () => this.setRep({ type: toggle(rp.type, id) }) })),
      repHasOther: rp.type.includes('outro'),
      repSpecies: REPORT_SPECIES.map((label) => ({ label, ...chip(rp.species.includes(label)), pick: () => this.setRep({ species: toggle(rp.species, label) }) })),
      repWhen: REPORT_WHEN.map((label) => ({ label, ...chip(rp.when === label), pick: () => this.setRep({ when: rp.when === label ? '' : label }) })),
      repDescCount: `${rp.desc.trim().length} caracteres`,
      toggleAnon: () => this.setRep({ anon: !rp.anon, contact: rp.anon && s.logged && !rp.contact ? s.profile.email : rp.contact }),
      anonIcon: rp.anon ? 'check_box' : 'check_box_outline_blank', anonColor: rp.anon ? '#f97316' : '#94a3b8', notAnon: !rp.anon,
      cantReport: repMissing.length > 0 || s.repBusy,
      repHint: repMissing.length ? `Falta informar ${repMissing.join(', ').replace(/, ([^,]*)$/, ' e $1')}.` : 'Tudo pronto para enviar.',
      repHintColor: repMissing.length ? '#64748b' : '#15803d',
      sendReport: async () => {
        if (repMissing.length || s.repBusy) return;
        this.setState({ repBusy: true, repError: '' });
        let proto, ngoName = null;
        try {
          ({ protocol: proto, ngoName } = await postJson('/api/denuncias', {
            type: rp.type, otherReason: rp.type.includes('outro') ? rp.other : '', species: rp.species.join(', '), when: rp.when, place: rp.place, description: rp.desc, anonymous: rp.anon, contact: rp.contact,
          }));
        } catch (err) {
          // Sem err.status = falha de rede: a denúncia não chegou ao servidor.
          this.setState({ repBusy: false, repError: err.status ? err.message : 'Sua denúncia não foi enviada: não conseguimos falar com o servidor. Confira sua conexão e tente de novo.' });
          return;
        }
        // 2xx sem protocolo (ex.: portal de Wi-Fi devolvendo HTML): não dá para confirmar o registro.
        if (!proto) { this.setState({ repBusy: false, repError: 'Não conseguimos confirmar o envio da sua denúncia. Confira sua conexão e tente de novo.' }); return; }
        this.setState((st) => ({
          repBusy: false,
          rep: { ...st.rep, step: 'done', proto, ngoName },
          reports: [{ proto, type: repTypeLabel(rp.type), species: rp.species.join(', '), place: rp.place.trim(), date: today(), anon: rp.anon }, ...st.reports],
        }));
        window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        if (s.logged) this.loadHistory();
      },
      newReport: () => this.setState({ rep: EMPTY_REPORT, repError: '' }),
      hasRepError: !!s.repError, repError: s.repError,
      copyProto: () => this.copy(rp.proto, 'proto'), protoCopyLabel: s.copied === 'proto' ? 'Copiado' : 'Copiar',
      repDoneText: `${rp.anon ? 'Sua denúncia foi registrada de forma anônima.' : 'Sua denúncia foi registrada.'} ${rp.ngoName ? `Ela foi encaminhada para a ONG ${rp.ngoName}, que vai analisar o caso.` : 'Ela será analisada por uma ONG parceira.'} Guarde o protocolo para acompanhar.`,
      sendReportLabel: s.repBusy ? 'Enviando…' : 'Enviar denúncia',
      hasReports: s.reports.length > 0 || s.history.reports.length > 0,
      reportList: [
        ...s.reports.filter((x) => !s.history.reports.some((y) => y.protocol === x.proto)).map((x) => ({ ...x, statusText: 'Recebida', statusBg: '#fff3e8', statusColor: '#c2410c', sub: [x.species, x.place].filter(Boolean).join(' · '), who: x.anon ? 'Anônima' : 'Identificada' })),
        ...s.history.reports.map((x) => {
          const [statusText, statusBg, statusColor] = { pending: ['Em análise', '#fff3e8', '#c2410c'], accepted: ['Aceita pela ONG', '#dcfce7', '#15803d'], rejected: ['Recusada', '#f2f4f7', '#64748b'] }[x.status] || ['Recebida', '#fff3e8', '#c2410c'];
          return { proto: x.protocol, type: repTypeLabel(x.type), date: new Date(x.createdAt).toLocaleDateString('pt-BR'), who: x.ngoName ? `ONG ${x.ngoName}` : 'Identificada', sub: [x.species, x.place].filter(Boolean).join(' · ') + (x.note ? ` · ${x.note}` : ''), statusText, statusBg, statusColor };
        }),
      ],
      hasToast: !!s.toast, toast: s.toast,
      // Antes do envio
      adoptOpen: !!s.adoptAsk && s.logged,
      adoptPet: petView(findPet(s.adoptAsk) || PETS[0]),
      adoptNoPhone: !!s.adoptAsk && findPet(s.adoptAsk)?.remote && !phoneOk(s.profile.phone),
      adoptProfileLine: [s.profile.name, s.profile.email, s.profile.phone].filter(Boolean).join(' · '),
      adoptMsg: s.adoptMsg, onAdoptMsg: (e) => this.setState({ adoptMsg: e.target.value.slice(0, 600) }),
      cancelAdoptAsk: () => { this.setState({ adoptAsk: null, adoptMsg: '' }); this.say('Pedido não enviado. Você pode voltar quando quiser.'); },
      confirmAdopt: () => {
        const pet = findPet(s.adoptAsk);
        if (!pet) return;
        this.setState({ adoptAsk: null });
        this.adopt(null, pet);
      },
      fixPhone: () => { this.setState({ adoptAsk: null }); this.go('editar'); },
      // Durante / depois
      quitOpen: !!s.quit,
      quitTitle: s.quit ? (s.quit.stage === 'approved' ? `Desistir da adoção de ${s.quit.petName}?` : `Desistir do pedido de ${s.quit.petName}?`) : '',
      quitText: s.quit
        ? (s.quit.stage === 'approved'
          ? `A adoção já foi aprovada${s.quit.ngoName ? ` pela ONG ${s.quit.ngoName}` : ''}. Ao desistir, ${s.quit.petName} volta para a ONG, que vai entrar em contato para combinar a devolução com cuidado. Nunca abandone o animal: a ONG ajuda em tudo.`
          : `O pedido ainda está em análise. Ao desistir, ele sai da fila${s.quit.ngoName ? ` da ONG ${s.quit.ngoName}` : ''} e ${s.quit.petName} continua disponível para outras famílias.`)
        : '',
      quitIsAfter: s.quit?.stage === 'approved',
      quitReasons: [['mudanca_planos', 'Mudança de planos'], ['moradia', 'Moradia não permite'], ['financeiro', 'Questões financeiras'], ['saude', 'Saúde / alergia'], ['familia', 'Família não concordou'], ['adaptacao', 'O pet não se adaptou'], ['outro', 'Outro motivo']]
        .filter(([id]) => id !== 'adaptacao' || s.quit?.stage === 'approved')
        .map(([id, label]) => ({ label, on: s.quitReason === id, pick: () => this.setState({ quitReason: id }), bg: s.quitReason === id ? '#fff3e8' : '#fff', border: s.quitReason === id ? '#f97316' : '#ddd', color: s.quitReason === id ? '#c2410c' : '#111' })),
      quitDetails: s.quitDetails, onQuitDetails: (e) => this.setState({ quitDetails: e.target.value.slice(0, 400) }),
      cantQuit: !s.quitReason || s.quitBusy,
      quitBtnLabel: s.quitBusy ? 'Registrando…' : 'Confirmar desistência',
      quitBtnBg: !s.quitReason || s.quitBusy ? '#94a3b8' : '#b42318',
      closeQuit: () => this.setState({ quit: null }),
      confirmQuit: this.confirmQuit,
      on: {
        cardNumber: this.onInput('card.number', (v) => {
          const x = v.replace(/\D/g, '');
          return /^3[47]/.test(x) ? x.slice(0, 15).replace(/^(\d{4})(\d{0,6})(\d{0,5}).*/, (m, a, b, cc) => [a, b, cc].filter(Boolean).join(' ')) : x.slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ');
        }),
        cardName: this.onInput('card.name'),
        cardExp: this.onInput('card.exp', (v) => { const x = v.replace(/\D/g, '').slice(0, 4); return x.length > 2 ? `${x.slice(0, 2)}/${x.slice(2)}` : x; }),
        cardCvv: this.onInput('card.cvv', (v) => v.replace(/\D/g, '').slice(0, 3)),
        cardInst: this.onInput('card.inst'),
        name: this.onInput('draft.name'), phone: this.onInput('draft.phone', maskPhone), email: this.onInput('draft.email'), city: this.onInput('draft.city'),
        pwdCur: this.onInput('pwd.cur'), pwdNext: this.onInput('pwd.next'), pwdConf: this.onInput('pwd.conf'),
        helpName: this.onInput('help.name'), helpPhone: this.onInput('help.phone', maskPhone), helpCity: this.onInput('help.city'),
        helpContact: this.onInput('help.contact'), helpDetails: this.onInput('help.details', (v) => v.slice(0, 1000)),
        repPlace: this.repInput('rep.place'), repOther: this.repInput('rep.other', (v) => v.slice(0, 120)), repDesc: this.repInput('rep.desc'), repContact: this.repInput('rep.contact', maskContact),
        suName: this.onInput('signup.name'), suEmail: this.onInput('signup.email'), suPwd: this.onInput('signup.pwd'),
        suPhone: this.onInput('signup.phone', maskPhone), suCity: this.onInput('signup.city'), suAddress: this.onInput('signup.address'),
        suCnpj: this.onInput('signup.cnpj', (v) => v.replace(/\D/g, '').slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2')),
      },
    };
  }
}
return Component;
};
