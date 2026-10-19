// AdotaPet — lógica da página (dados + estado + valores usados pelo template em index.html).
// Não é carregado como <script> comum: js/main.js busca este arquivo e o entrega ao dc-runtime,
// que o avalia com `DCLogic` e `React` no escopo.
const U = (id) => `img/${id}.jpg`;
const PETS = [
  { id: 'luna', name: 'Luna', species: 'Cachorro', breed: 'Golden Retriever', age: 24, sex: 'Fêmea', size: 'Grande', img: U('1552053831-71594a27632d'), ngoName: 'Abrigo São Francisco', vac: true, cast: true, verm: true, description: 'Luna é muito dócil e adora brincar com crianças. Tem bastante energia e precisa de espaço para correr.' },
  { id: 'milo', name: 'Milo', species: 'Gato', breed: 'SRD (Siamês mix)', age: 12, sex: 'Macho', size: 'Pequeno', img: U('1514888286974-6c03e2ca1dba'), ngoName: 'Amigos de Patas', vac: true, cast: true, verm: true, description: 'Milo é um gatinho curioso e carinhoso. Gosta de dormir no sol e caçar brinquedos.' },
  { id: 'bella', name: 'Bella', species: 'Cachorro', breed: 'Bulldog Francês', age: 36, sex: 'Fêmea', size: 'Pequeno', img: U('1583511655857-d19b40a7a54e'), ngoName: 'Abrigo São Francisco', vac: true, cast: false, verm: true, description: 'Bella é super tranquila, adora um sofá e passeios curtos. Excelente companhia para apartamento.' },
  { id: 'nina', name: 'Nina', species: 'Cachorro', breed: 'SRD', age: 6, sex: 'Fêmea', size: 'Médio', img: U('1543466835-00a7907e9de1'), ngoName: 'Lar dos Bichos', vac: true, cast: false, verm: true, description: 'Nina é uma filhote cheia de vida, resgatada das ruas. Já está aprendendo comandos básicos.' },
  { id: 'amora', name: 'Amora', species: 'Coelho', breed: 'Mini Lion', age: 18, sex: 'Fêmea', size: 'Pequeno', img: U('1452857297128-d9c29adba80b'), ngoName: 'Amigos de Patas', vac: false, cast: true, verm: true, description: 'Amora foi abandonada em uma praça. É tímida, mas muito dócil quando ganha confiança.' },
  { id: 'thor', name: 'Thor', species: 'Cachorro', breed: 'Pastor Alemão', age: 48, sex: 'Macho', size: 'Grande', img: U('1589941013453-ec89f33b5e95'), ngoName: 'Lar dos Bichos', vac: true, cast: true, verm: true, description: 'Thor é protetor e muito leal. Já sabe passear na guia e se dá bem com outros cães.' },
];
const ADOPTED = [{ id: 'bella', date: '12/03/2026' }];
const MAX_KM = 30;
const AMOUNTS = [20, 50, 100, 200];
const IMPACT = [[100, 'ajudam em castrações e cirurgias.'], [50, 'pagam vacinas anuais básicas.'], [20, 'alimentam um animal por uma semana.']];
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
  ['fome', 'Sem água ou comida', 'water_drop'], ['ferido', 'Animal ferido', 'healing'], ['outro', 'Outro', 'more_horiz'],
];
const REPORT_SPECIES = ['Cachorro', 'Gato', 'Cavalo', 'Ave', 'Silvestre', 'Outro'];
const REPORT_WHEN = ['Agora', 'Hoje', 'Esta semana', 'Há mais tempo'];
const EMPTY_REPORT = { type: '', species: '', when: '', place: '', desc: '', anon: true, contact: '', step: 'form', proto: '' };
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

async function fetchNearby(pos) {
  const r = MAX_KM * 1000;
  const q = `[out:json][timeout:25];(nwr["amenity"="animal_shelter"](around:${r},${pos.lat},${pos.lng});nwr["office"="ngo"]["name"~"animal|pet|bicho|patas|cão|cães|gato|protetor|abrigo",i](around:${r},${pos.lat},${pos.lng}););out center tags 80;`;
  const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  if (!res.ok) throw new Error('overpass');
  const { elements = [] } = await res.json();
  const seen = new Set();
  return elements.map((el) => {
    const t = el.tags || {};
    const lat = el.lat ?? el.center?.lat, lng = el.lon ?? el.center?.lon;
    if (!t.name || lat == null) return null;
    const street = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ');
    return { id: `${el.type}/${el.id}`, name: t.name, lat, lng, address: [street, t['addr:suburb'], t['addr:city']].filter(Boolean).join(' — '), phone: t.phone || t['contact:phone'] || '', dist: km(pos, { lat, lng }) };
  }).filter((n) => n && n.dist <= MAX_KM && !seen.has(n.name) && seen.add(n.name)).sort((a, b) => a.dist - b.dist);
}

class Component extends DCLogic {
  state = {
    screen: 'adocao', petId: 'luna', requested: [], boxScale: 1, logged: false, menuOpen: false,
    ngoStatus: 'idle', ngos: [], place: '', locMsg: '', cityQuery: '', radius: MAX_KM,
    don: { ngo: 'geral', amount: 50, custom: '', method: 'pix', step: 'form' },
    card: { number: '', name: '', exp: '', cvv: '', inst: '1' },
    pixLeft: 1800, copied: '',
    profile: { name: 'Mariana Souza', email: 'mariana.souza@email.com', phone: '(48) 99812-3344', city: 'Criciúma, SC' },
    draft: null, pwd: { cur: '', next: '', conf: '' },
    donations: [
      { ngo: 'Abrigo São Francisco', method: 'PIX', value: 50, date: '02/09/2026' },
      { ngo: 'Doação geral', method: 'Cartão', value: 100, date: '15/07/2026' },
    ],
    rep: EMPTY_REPORT, reports: [],
    auth: 'login', signup: { name: '', email: '', pwd: '' },
    toast: '',
  };

  componentDidMount() {
    this.onResize = () => this.setState({ vw: window.innerWidth });
    window.addEventListener('resize', this.onResize);
    this.onResize();
    this.timer = setInterval(() => {
      if (this.state.don.step === 'pix' && this.state.pixLeft > 0) this.setState((s) => ({ pixLeft: s.pixLeft - 1 }));
    }, 1000);
  }
  componentWillUnmount() { window.removeEventListener('resize', this.onResize); clearInterval(this.timer); clearTimeout(this.toastT); }

  go = (screen, extra = {}) => { this.setState({ screen, menuOpen: false, ...extra }); window.scrollTo({ top: 0 }); };
  say = (toast) => { clearTimeout(this.toastT); this.setState({ toast }); this.toastT = setTimeout(() => this.setState({ toast: '' }), 2600); };
  setRep = (p) => this.setState((s) => ({ rep: { ...s.rep, ...p } }));
  setDon = (p) => this.setState((s) => ({ don: { ...s.don, ...p } }));
  copy = (text, key) => { navigator.clipboard?.writeText(text).catch(() => {}); this.setState({ copied: key }); setTimeout(() => this.setState({ copied: '' }), 1800); };

  adopt = (e, pet) => {
    if (this.state.requested.includes(pet.id)) return;
    const from = e.currentTarget.getBoundingClientRect();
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
    this.setState({ ngoStatus: 'loading', locMsg: '', place });
    try {
      const ngos = await fetchNearby(pos);
      this.setState({ ngos, ngoStatus: 'done' });
    } catch {
      this.setState({ ngoStatus: 'idle', locMsg: 'Não foi possível buscar as ONGs agora. Tente de novo em instantes.' });
    }
  };
  locate = () => {
    if (!navigator.geolocation) { this.setState({ locMsg: 'Seu navegador não oferece geolocalização. Digite sua cidade.' }); return; }
    this.setState({ ngoStatus: 'locating', locMsg: '' });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => this.loadNgos({ lat: coords.latitude, lng: coords.longitude }, 'sua localização'),
      () => this.setState({ ngoStatus: 'idle', locMsg: 'Não foi possível acessar sua localização. Permita o acesso ou digite sua cidade.' }),
      { timeout: 10000 },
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
      this.loadNgos({ lat: Number(hit.lat), lng: Number(hit.lon) }, hit.display_name.split(',').slice(0, 2).join(','));
    } catch {
      this.setState({ ngoStatus: 'idle', locMsg: 'Não foi possível localizar essa cidade agora.' });
    }
  };

  onInput = (path, fmt) => (e) => {
    const v = fmt ? fmt(e.target.value) : e.target.value;
    const [k, f] = path.split('.');
    this.setState((s) => ({ [k]: { ...(s[k] || s.profile), [f]: v } }));
  };

  renderVals() {
    const s = this.state;
    const scr = s.screen;
    const adoptedIds = ADOPTED.map((a) => a.id);

    const petView = (p) => {
      const req = s.requested.includes(p.id);
      return {
        ...p, ageText: fmtAge(p.age), requested: req,
        btnLabel: req ? 'Na caixa' : `Adotar ${p.name}`, btnIcon: req ? 'check' : 'favorite', btnVariant: req ? 'secondary' : 'accent',
        open: () => this.go('pet', { petId: p.id }), adopt: (e) => (s.logged ? this.adopt(e, p) : this.go('login', { auth: 'login' })),
      };
    };
    const pets = PETS.filter((p) => !adoptedIds.includes(p.id)).map(petView);
    const cur = petView(PETS.find((p) => p.id === s.petId) || PETS[0]);
    const pet = {
      ...cur,
      facts: [{ label: 'Idade', value: cur.ageText }, { label: 'Sexo', value: cur.sex }, { label: 'Porte', value: cur.size }, { label: 'Espécie', value: cur.species }],
      health: [['vac', 'Vacinado', 'vaccines'], ['cast', 'Castrado', 'content_cut'], ['verm', 'Vermifugado', 'medication']].map(([k, label, icon]) => ({
        label: cur[k] ? label : `Não ${label.toLowerCase()}`, icon: cur[k] ? icon : 'remove',
        bg: cur[k] ? '#fff3e8' : '#f2f4f7', color: cur[k] ? '#c2410c' : '#64748b',
      })),
    };

    const requestList = s.requested.map((id) => {
      const p = PETS.find((x) => x.id === id);
      return { ...p, open: () => this.go('pet', { petId: id }), cancel: () => { this.setState((st) => ({ requested: st.requested.filter((x) => x !== id) })); this.say(`Pedido de ${p.name} cancelado`); } };
    });

    // ONGs
    const busy = s.ngoStatus === 'locating' || s.ngoStatus === 'loading';
    const radii = [5, 10, 20, 30].map((r) => {
      const on = s.radius === r;
      return { label: `Até ${r} km`, pick: () => this.setState({ radius: r }), bg: on ? '#f97316' : '#fff', color: on ? '#fff' : '#111', border: on ? '#f97316' : '#ddd' };
    });
    const ngoList = s.ngos.filter((n) => n.dist <= s.radius).map((n, i) => ({
      ...n, distText: fmtKm(n.dist), nearest: i === 0, border: i === 0 ? '2px solid #f97316' : '1px solid #ececec',
      addressText: n.address || 'Endereço não informado', hasPhone: !!n.phone, tel: `tel:${n.phone.replace(/[^\d+]/g, '')}`,
      mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${n.lat},${n.lng}`,
      donate: () => { this.setDon({ ngo: n.id, step: 'form' }); this.go('doacoes'); },
    }));

    // Doação
    const d = s.don;
    const value = d.custom ? Number(d.custom.replace(',', '.')) : d.amount;
    const valid = Number.isFinite(value) && value >= 1 && value <= 100000;
    const chosenNgo = s.ngos.find((n) => n.id === d.ngo);
    const donNgoName = chosenNgo ? chosenNgo.name : 'Doação geral';
    const sel = (on) => ({ border: on ? '2px solid #f97316' : '1px solid #ececec', bg: on ? '#fff3e8' : '#fff', iconColor: on ? '#f97316' : '#64748b' });
    const ngoOptions = [
      ...s.ngos.slice(0, 7).map((n) => ({ id: n.id, name: n.name, sub: `${fmtKm(n.dist)} de você`, icon: 'home_work' })),
      { id: 'geral', name: 'Doação geral', sub: 'Dividida entre ONGs parceiras', icon: 'diversity_1' },
    ].map((o) => ({ ...o, ...sel(d.ngo === o.id || (o.id === 'geral' && !chosenNgo)), pick: () => this.setDon({ ngo: o.id }) }));
    const amounts = AMOUNTS.map((a) => {
      const on = !d.custom && d.amount === a;
      return { label: `R$ ${a}`, pick: () => this.setDon({ amount: a, custom: '' }), bg: on ? '#f97316' : '#fff', color: on ? '#fff' : '#111', border: on ? '#f97316' : '#ddd' };
    });
    const methods = METHODS.map((m) => ({ ...m, ...sel(d.method === m.id), pick: () => this.setDon({ method: m.id }) }));
    const donMethodName = METHODS.find((m) => m.id === d.method).label;
    const imp = IMPACT.find(([v]) => value >= v);
    const impactText = valid && imp ? `Com ${brl(value)}: R$ ${imp[0]} ${imp[1]}` : 'Toda doação ajuda em resgates, vacinas e alimentação.';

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
    const brandChips = [...BRANDS].reverse().map(([id, label]) => {
      const on = id === brandId;
      return { label, border: on ? '#f97316' : '#ececec', color: on ? '#c2410c' : (brandId === 'none' ? '#64748b' : '#b0b0b0'), bg: on ? '#fff3e8' : '#fff' };
    });
    const isAmex = brandId === 'amex';
    const maxLen = isAmex ? 15 : 16;
    const cardNumberShown = isAmex
      ? (digits + '•'.repeat(Math.max(0, 15 - digits.length))).slice(0, 15).replace(/^(.{4})(.{6})(.{5})$/, '$1 $2 $3')
      : (digits + '•'.repeat(Math.max(0, 16 - digits.length))).slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
    const cantPay = !(digits.length === maxLen && c.name.trim().length > 2 && /^\d{2}\/\d{2}$/.test(c.exp) && c.cvv.length === (isAmex ? 4 : 3));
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
    const pwdOk = p.cur.length > 0 && p.next.length >= 6 && p.next === p.conf;
    const pwdBad = p.next && (p.next.length < 6 || (p.conf && p.next !== p.conf));
    const pwdHint = !p.next ? 'Use pelo menos 6 caracteres.' : p.next.length < 6 ? 'A nova senha precisa ter 6 caracteres ou mais.' : p.conf && p.next !== p.conf ? 'As senhas não conferem.' : p.conf ? 'Tudo certo.' : 'Confirme a nova senha.';
    const initials = s.profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
    const myPets = [
      ...ADOPTED.map((a) => { const pp = PETS.find((x) => x.id === a.id); return { ...pp, status: `Adotado em ${a.date}`, tagBg: '#111', tagColor: '#fff', open: () => this.go('pet', { petId: pp.id }) }; }),
      ...s.requested.map((id) => { const pp = PETS.find((x) => x.id === id); return { ...pp, status: 'Pedido em análise', tagBg: '#fff3e8', tagColor: '#c2410c', open: () => this.go('pet', { petId: id }) }; }),
    ];
    const totalDonated = s.donations.reduce((a, x) => a + x.value, 0);
    const methodIcon = { PIX: 'qr_code_2', 'Cartão': 'credit_card', Boleto: 'receipt_long' };

    // Denúncias
    const rp = s.rep;
    const chip = (on) => ({ bg: on ? '#f97316' : '#fff', color: on ? '#fff' : '#111', border: on ? '#f97316' : '#ddd' });
    const repMissing = [
      !rp.type && 'o tipo de situação',
      rp.place.trim().length < 5 && 'o local',
      rp.desc.trim().length < 20 && 'uma descrição (mín. 20 caracteres)',
      !rp.anon && rp.contact.trim().length < 8 && 'um contato para retorno',
    ].filter(Boolean);
    const repTypeLabel = (id) => (REPORT_TYPES.find(([x]) => x === id) || [, 'Outro'])[1];

    const su = s.signup;
    const NAV = [['adocao', 'Adoção', 'pets'], ['denuncias', 'Denúncias', 'warning'], ['ongs', 'ONGs', 'location_on'], ['doacoes', 'Doações', 'volunteer_activism']];
    const onScreens = { adocao: ['adocao', 'pet'] };

    const vw = s.vw || 1280;
    const byId = (id) => PETS.find((x) => x.id === id);
    return {
      heroWide: vw >= 900, heroNarrow: vw < 900,
      heroPet: petView(byId('luna')),
      heroSide: byId('thor').img, heroLeft: byId('milo').img, heroCenter: U('1548199973-03cce0bbc87b'), heroRight: byId('nina').img,
      heroAvatars: [byId('milo').img, byId('amora').img, byId('thor').img],
      goDoacoes: () => this.go('doacoes'),
      scrollToPets: () => { const el = document.getElementById('lista-pets'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 96, behavior: 'smooth' }); },
      navLinks: NAV.map(([id, label, icon]) => {
        const on = (onScreens[id] || [id]).includes(scr);
        return { label, icon, go: () => this.go(id), bg: on ? '#f97316' : 'transparent', color: on ? '#fff' : '#475569' };
      }),
      goHome: () => this.go('adocao'), goPedidos: () => this.go('pedidos'), goPerfil: () => this.go('perfil'), goEditar: () => this.go('editar'), goOngs: () => this.go('ongs'),
      goLogin: () => this.go('login', { auth: 'login' }),
      logged: s.logged, loggedOut: !s.logged,
      menuOpen: s.menuOpen, toggleMenu: () => this.setState((st) => ({ menuOpen: !st.menuOpen })), closeMenu: () => this.setState({ menuOpen: false }),
      ringW: s.menuOpen || scr === 'perfil' || scr === 'editar' ? '3px' : '0px',
      logout: () => { this.go('login', { logged: false, auth: 'login', requested: [] }); this.say('Você saiu da sua conta'); },
      login: () => { this.go('adocao', { logged: true }); this.say(`Olá, ${s.profile.name.split(' ')[0]}!`); },
      boxScale: s.boxScale, boxBorder: scr === 'pedidos' ? '#f97316' : '#ececec',
      hasRequests: s.requested.length > 0, noRequests: s.requested.length === 0, requestCount: s.requested.length,
      initials, profile: s.profile,
      isAdocao: scr === 'adocao', isPet: scr === 'pet', isPedidos: scr === 'pedidos', isOngs: scr === 'ongs', isDoacoes: scr === 'doacoes', isPerfil: scr === 'perfil', isEditar: scr === 'editar', isLogin: scr === 'login', isDenuncias: scr === 'denuncias',
      pets, petCount: pets.length, pet, requestList,
      busy, locate: this.locate, searchCity: this.searchCity,
      cityQuery: s.cityQuery, onCity: (e) => this.setState({ cityQuery: e.target.value }), onCityKey: (e) => { if (e.key === 'Enter') this.searchCity(); },
      locateLabel: s.ngoStatus === 'locating' ? 'Obtendo localização...' : 'Usar minha localização',
      locText: s.ngoStatus === 'done' ? `Abrigos e ONGs reais a até ${MAX_KM} km de ${s.place}, da mais próxima para a mais distante.` : `Mostramos só ONGs reais a até ${MAX_KM} km de você.`,
      hasLocMsg: !!s.locMsg, locMsg: s.locMsg,
      isLoadingNgos: s.ngoStatus === 'loading', ngosReady: s.ngoStatus === 'done',
      radii, ngoList, ngoEmpty: ngoList.length === 0,
      ngoEmptyText: s.ngos.length ? `Nenhuma ONG a até ${s.radius} km. Aumente o raio.` : `Não encontramos ONGs a até ${MAX_KM} km. Tente outra cidade.`,
      ngoCountText: `${ngoList.length} ${ngoList.length === 1 ? 'encontrada' : 'encontradas'}`,
      donIsForm: d.step === 'form', donIsPix: d.step === 'pix', donIsCard: d.step === 'card', donIsBoleto: d.step === 'boleto', donIsDone: d.step === 'done',
      ngoOptions, needNgos: s.ngos.length === 0, findNgosLabel: busy ? 'Buscando ONGs...' : 'Encontrar ONGs perto de mim',
      amounts, methods, customAmount: d.custom,
      onCustomAmount: (e) => this.setDon({ custom: e.target.value.replace(/[^\d,.]/g, '') }),
      cantContinue: !valid, continueLabel: valid ? `Continuar · ${brl(value)}` : 'Informe um valor',
      toPayment: () => this.setState((st) => ({ don: { ...st.don, step: st.don.method }, pixLeft: 1800 })),
      backToForm: () => this.setDon({ step: 'form' }),
      finish: () => this.setState((st) => ({ don: { ...st.don, step: 'done' }, donations: [{ ngo: donNgoName, method: donMethodName, value, date: today() }, ...st.donations] })),
      resetDonation: () => this.setState((st) => ({ don: { ...st.don, step: 'form', custom: '' }, card: { number: '', name: '', exp: '', cvv: '', inst: '1' } })),
      donNgoName, donMethodName, donValueText: valid ? brl(value) : '—', impactText, doneText,
      qrSvg, pixCode, pixTimer: `${mm}:${ss}`, copyPix: () => this.copy(pixCode, 'pix'), pixCopyLabel: s.copied === 'pix' ? 'Copiado' : 'Copiar',
      barcodeSvg, boletoLine, boletoDue: due.toLocaleDateString('pt-BR'),
      copyBoleto: () => this.copy(boletoLine.replace(/\D/g, ''), 'boleto'), boletoCopyLabel: s.copied === 'boleto' ? 'Código copiado' : 'Copiar código',
      downloadBoleto: () => this.say('Boleto em PDF baixado'),
      card: c, brand, brandChips, cardNumberShown, cardNameShown: c.name || 'Nome do titular', cardExpShown: c.exp || 'MM/AA', cvvPh: isAmex ? '1234' : '123',
      cantPay, installments, payLabel: valid ? `Pagar ${brl(value)}` : 'Pagar',
      stats: [{ value: String(ADOPTED.length), label: ADOPTED.length === 1 ? 'pet adotado' : 'pets adotados' }, { value: String(s.requested.length), label: 'pedidos em análise' }, { value: brl(totalDonated).replace(',00', ''), label: 'doados' }],
      myPets, donationHistory: s.donations.map((x) => ({ ...x, valueText: brl(x.value), icon: methodIcon[x.method] || 'volunteer_activism' })),
      draft, notDirty: !dirty, emailChanged: draft.email !== s.profile.email,
      discard: () => this.setState({ draft: null }),
      saveProfile: () => { this.setState({ profile: draft, draft: null }); this.say('Perfil atualizado'); },
      pwd: p, pwdHint, pwdHintColor: pwdBad ? '#b42318' : '#64748b',
      cantChangePwd: !pwdOk, changePwd: () => { this.setState({ pwd: { cur: '', next: '', conf: '' } }); this.say('Senha atualizada'); },
      authSent: s.auth === 'sent', authForm: s.auth !== 'sent', isSignup: s.auth === 'signup',
      authFormMax: vw >= 900 ? '50vw' : '100%', authEmail: su.email,
      authTitle: s.auth === 'signup' ? 'Crie sua conta' : 'Bem-vindo de volta',
      authSubtitle: s.auth === 'signup' ? 'Junte-se a nós para fazer a diferença' : 'Entre para adotar, doar e acompanhar seus pedidos',
      authTabs: [['login', 'Entrar', 'login'], ['signup', 'Cadastrar', 'person_add']].map(([id, label, icon]) => {
        const on = (s.auth === 'signup') === (id === 'signup');
        return { label, icon, pick: () => this.setState({ auth: id }), bg: on ? '#fff' : 'transparent', color: on ? '#f97316' : '#64748b', shadow: on ? '0 4px 6px -1px rgba(0,0,0,.05),0 2px 4px -1px rgba(0,0,0,.03)' : 'none' };
      }),
      roles: [['comum', 'Para adotar'], ['ong', 'Sou uma ONG']].map(([id, label]) => {
        const on = (s.role || 'comum') === id;
        return { label, pick: () => this.setState({ role: id }), border: on ? '#f97316' : 'rgba(226,232,240,.8)', bg: on ? 'rgba(249,115,22,.05)' : 'rgba(255,255,255,.5)', color: on ? '#f97316' : '#64748b', shadow: on ? '0 4px 12px rgba(249,115,22,.1)' : 'none' };
      }),
      nameLabel: s.role === 'ong' ? 'Nome da ONG' : 'Nome completo', namePh: s.role === 'ong' ? 'Ex: Abrigo São Francisco' : 'Ex: João Silva',
      pwdPh: s.auth === 'signup' ? 'Mínimo de 6 caracteres' : 'Sua senha',
      cantAuth: s.auth === 'signup' ? !(su.name.trim() && /\S+@\S+\.\S+/.test(su.email) && su.pwd.length >= 6) : !(/\S+@\S+\.\S+/.test(su.email) && su.pwd.length >= 6),
      submitBg: (s.auth === 'signup' ? (su.name.trim() && /\S+@\S+\.\S+/.test(su.email) && su.pwd.length >= 6) : (/\S+@\S+\.\S+/.test(su.email) && su.pwd.length >= 6)) ? '#f97316' : '#94a3b8',
      submitLabel: s.auth === 'signup' ? 'Criar conta' : 'Entrar',
      authSubmit: () => (s.auth === 'signup' ? this.setState({ auth: 'sent' }) : (this.go('adocao', { logged: true }), this.say(`Olá, ${s.profile.name.split(' ')[0]}!`))),
      toSignup: () => this.setState({ auth: 'signup' }), toLoginForm: () => this.setState({ auth: 'login' }),
      signup: su, cantSignup: !(su.name.trim() && /\S+@\S+\.\S+/.test(su.email) && su.pwd.length >= 6),
      doSignup: () => this.setState({ auth: 'sent' }),
      resend: () => this.say(`Link reenviado para ${su.email}`),
      rep: rp, repIsForm: rp.step === 'form', repIsDone: rp.step === 'done',
      repTypes: REPORT_TYPES.map(([id, label, icon]) => ({ label, icon, ...chip(rp.type === id), pick: () => this.setRep({ type: id }) })),
      repSpecies: REPORT_SPECIES.map((label) => ({ label, ...chip(rp.species === label), pick: () => this.setRep({ species: rp.species === label ? '' : label }) })),
      repWhen: REPORT_WHEN.map((label) => ({ label, ...chip(rp.when === label), pick: () => this.setRep({ when: rp.when === label ? '' : label }) })),
      repDescCount: `${rp.desc.trim().length} caracteres`,
      toggleAnon: () => this.setRep({ anon: !rp.anon, contact: rp.anon && s.logged && !rp.contact ? s.profile.phone : rp.contact }),
      anonIcon: rp.anon ? 'check_box' : 'check_box_outline_blank', anonColor: rp.anon ? '#f97316' : '#94a3b8', notAnon: !rp.anon,
      cantReport: repMissing.length > 0,
      repHint: repMissing.length ? `Falta informar ${repMissing.join(', ').replace(/, ([^,]*)$/, ' e $1')}.` : 'Tudo pronto para enviar.',
      repHintColor: repMissing.length ? '#64748b' : '#15803d',
      sendReport: () => {
        if (repMissing.length) return;
        const proto = `DEN-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`;
        this.setState((st) => ({
          rep: { ...st.rep, step: 'done', proto },
          reports: [{ proto, type: repTypeLabel(rp.type), species: rp.species, place: rp.place.trim(), date: today(), anon: rp.anon }, ...st.reports],
        }));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      newReport: () => this.setState({ rep: EMPTY_REPORT }),
      copyProto: () => this.copy(rp.proto, 'proto'), protoCopyLabel: s.copied === 'proto' ? 'Copiado' : 'Copiar',
      repDoneText: rp.anon
        ? 'Sua denúncia foi registrada de forma anônima. Guarde o protocolo para acompanhar o caso.'
        : 'Sua denúncia foi registrada. Uma ONG parceira pode entrar em contato pelo contato informado.',
      hasReports: s.reports.length > 0,
      reportList: s.reports.map((x) => ({ ...x, sub: [x.species, x.place].filter(Boolean).join(' · '), who: x.anon ? 'Anônima' : 'Identificada' })),
      hasToast: !!s.toast, toast: s.toast,
      on: {
        cardNumber: this.onInput('card.number', (v) => {
          const x = v.replace(/\D/g, '');
          return /^3[47]/.test(x) ? x.slice(0, 15).replace(/^(\d{4})(\d{0,6})(\d{0,5}).*/, (m, a, b, cc) => [a, b, cc].filter(Boolean).join(' ')) : x.slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ');
        }),
        cardName: this.onInput('card.name'),
        cardExp: this.onInput('card.exp', (v) => { const x = v.replace(/\D/g, '').slice(0, 4); return x.length > 2 ? `${x.slice(0, 2)}/${x.slice(2)}` : x; }),
        cardCvv: this.onInput('card.cvv', (v) => v.replace(/\D/g, '').slice(0, 4)),
        cardInst: this.onInput('card.inst'),
        name: this.onInput('draft.name'), phone: this.onInput('draft.phone'), email: this.onInput('draft.email'), city: this.onInput('draft.city'),
        pwdCur: this.onInput('pwd.cur'), pwdNext: this.onInput('pwd.next'), pwdConf: this.onInput('pwd.conf'),
        repPlace: this.onInput('rep.place'), repDesc: this.onInput('rep.desc'), repContact: this.onInput('rep.contact'),
        suName: this.onInput('signup.name'), suEmail: this.onInput('signup.email'), suPwd: this.onInput('signup.pwd'),
      },
    };
  }
}
