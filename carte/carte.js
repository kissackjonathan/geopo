// Carte live : dessin sur canvas (d3-geo), fiches pays, couches et menu Actu.
// Données : carte/monde.json (frontières), carte/reference.js (couches), carte/controle.js et zones.json (qui contrôle quoi dans les pays divisés), carte/territoires.js (outre-mer) et la branche « data » du dépôt (chiffres et actualité).
window.GeopoCarte = (() => {
  const R = window.GEOPO_REF, C = window.GEOPO_CONTROLE;
  const T = Object.fromEntries(Object.entries(window.GEOPO_TERRITOIRES).map(([pays, l]) => [pays, l.map(([nom, lon, lat, texte, code]) => ({ pays, nom, at: [lon, lat], texte, id: /^[A-Z]{3}$/.test(code || '') ? code : null, exclave: code === 'exclave', rev: code === 'revendique' }))]));
  const RATTACHE = Object.fromEntries(Object.values(T).flat().filter(t => t.id).map(t => [t.id, t]));
  const COURS_PAR_ID = Object.fromEntries((window.GEOPO_COURS || []).map(c => [c.id, c]));
  // Le robot écrit dans la branche « data » ; la copie locale sert de secours si elle est injoignable.
  const LIVE = 'https://raw.githubusercontent.com/kissackjonathan/geopo/data/';
  const LARGEUR = 1000;
  const $ = id => document.getElementById(id);
  const section = $('carte'), toile = $('carte-toile'), ctx = toile.getContext('2d');
  const fiche = $('carte-fiche'), tiroir = $('carte-actu'), btnActu = $('btn-actu');

  const COUCHES = [
    { id: 'chaud', nom: '🔥 Zones chaudes' },
    { id: 'conflits', nom: '⚔️ Conflits' },
    { id: 'divises', nom: '🧩 Pays divisés' },
    { id: 'alliances', nom: '🤝 Alliances' },
    { id: 'detroits', nom: '⚓ Détroits' },
    { id: 'ressources', nom: '⛏️ Ressources' },
    { id: 'sanctions', nom: '🚫 Sanctions' },
  ];
  const NIVEAUX = { guerre: ['Guerre', '#ef4444'], violence: ['Violences armées', '#fb923c'], tension: ['Tension', '#facc15'] };
  const CHAUD = '#f472b6';
  const ETATS = { ouvert: ['Ouvert', '#22d3ee'], perturbé: ['Perturbé', '#f43f5e'] };
  const THEMES = { tout: 'Tout', conflit: 'Conflits', diplomatie: 'Diplomatie', economie: 'Économie', politique: 'Politique' };

  let infos = {}, formes = [], parId = {}, proj, W = 0, H = 0, vue = geo.zoomIdentity, zoom, hauteurMonde = 500;
  let pays = null, actu = null, choisi = null, groupe = null, terr = null, zones = {}, marque = null, alliance = R.alliances[0], theme = 'tout';
  let actives = new Set(['chaud', 'conflits']);
  try { const s = JSON.parse(localStorage.getItem('geopo-couches')); if (Array.isArray(s)) actives = new Set(s.filter(x => COUCHES.some(c => c.id === x))); } catch { /* stockage indisponible */ }

  function el(tag, attrs, ...enfants) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
    }
    e.append(...enfants.flat().filter(x => x != null && x !== false));
    return e;
  }

  /* ---------- Formats ---------- */
  const nf = (v, d = 0) => v.toLocaleString('fr-FR', { maximumFractionDigits: d });
  function grand(v, unite = '') {
    const [d, s] = v >= 1e12 ? [1e12, 'billions'] : v >= 1e9 ? [1e9, 'Mds'] : v >= 1e6 ? [1e6, 'M'] : [1, ''];
    const n = v / d;
    return [nf(n, n < 10 && d > 1 ? 2 : n < 100 && d > 1 ? 1 : 0), s, unite].filter(Boolean).join(' ');
  }
  const pct = v => nf(v, 1) + ' %';
  function ilya(t) {
    const m = Math.max(0, Math.round((Date.now() - t) / 60000));
    return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`;
  }
  const drapeau = a2 => a2 ? String.fromCodePoint(...[...a2].map(c => 127397 + c.charCodeAt(0))) : '🏳️';
  const plat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  const CONTINENTS = { Africa: 'Afrique', Asia: 'Asie', Europe: 'Europe', 'North America': 'Amérique du Nord', 'South America': 'Amérique du Sud', Oceania: 'Océanie', Antarctica: 'Antarctique', 'Seven seas (open ocean)': 'Îles océaniques' };

  /* ---------- Données ---------- */
  async function lire(f) {
    // Le plus récent des deux gagne : la copie du dépôt peut être en avance si le robot est arrêté.
    const essais = await Promise.allSettled([LIVE + f, 'carte/data/' + f].map(async u => {
      const r = await fetch(u, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }));
    return essais.filter(e => e.status === 'fulfilled').map(e => e.value).sort((a, b) => (b.maj || 0) - (a.maj || 0))[0] || null;
  }
  async function rafraichir() {
    const [p, a] = await Promise.all([lire('pays.json'), lire('actu.json')]);
    if (p) { pays = p; classer(); }
    if (a) actu = a;
    dessiner();
    if (!tiroir.hidden) remplirActu();
    // Ne pas remplacer une fiche en cours de lecture si elle a déjà ses chiffres.
    if (choisi && !groupe && !terr && !fiche.hidden && !fiche.dataset.complet) remplirFiche(choisi);
  }
  const rangs = {};
  function classer() {
    for (const c of ['pib', 'pop', 'def']) {
      rangs[c] = {};
      Object.entries(pays.pays).filter(([id, p]) => infos[id]?.souv && p.k?.[c]).sort((a, b) => b[1].k[c][0] - a[1].k[c][0]).forEach(([id], i) => { rangs[c][id] = i + 1; });
    }
  }

  /* ---------- Dessin ---------- */
  function preparer(monde, controle) {
    infos = monde.infos;
    proj = geo.geoNaturalEarth1().fitWidth(LARGEUR, { type: 'Sphere' });
    const chemin = geo.geoPath(proj).digits(2);
    hauteurMonde = chemin.bounds({ type: 'Sphere' })[1][1];
    formes = geo.feature(monde.topo, monde.topo.objects.pays).features.map(f => {
      // Le cadrage et l'étiquette suivent le plus grand morceau du pays (métropole, continent).
      let gros = f.geometry, aire = -1;
      if (f.geometry.type === 'MultiPolygon') for (const c of f.geometry.coordinates) { const g = { type: 'Polygon', coordinates: c }, a = chemin.area(g); if (a > aire) { aire = a; gros = g; } }
      return { id: f.id, f, p: new Path2D(chemin(f)), b: chemin.bounds(f), bg: chemin.bounds(gros), c: proj(infos[f.id].p) };
    });
    parId = Object.fromEntries(formes.map(s => [s.id, s]));
    for (const [id, { at, z }] of Object.entries(controle)) {
      if (!parId[id] || !C.pays[id]) continue;
      zones[id] = { at, z: z.map(({ g, i, at, c }) => {
        const p = new Path2D();
        for (const anneau of c.flat()) { anneau.forEach((q, n) => { const [x, y] = proj(q); if (n) p.lineTo(x, y); else p.moveTo(x, y); }); p.closePath(); }
        return { g, i, at, p };
      }) };
    }
  }

  function remplissage(id) {
    if (actives.has('alliances')) return alliance.membres.includes(id) ? alliance.couleur : alliance.associes?.includes(id) ? alliance.couleur + '66' : '#2b3a4f';
    if (actives.has('sanctions')) return R.sanctions.niveaux.find(n => n.pays[id])?.couleur || '#2b3a4f';
    return infos[id].souv ? '#33455f' : '#2b3a4f';
  }

  let prevu = false;
  function dessiner() {
    if (prevu) return;
    prevu = true;
    requestAnimationFrame(() => { prevu = false; peindre(); });
  }
  const ecran = at => { const [x, y] = proj(at); return [x * vue.k + vue.x, y * vue.k + vue.y]; };

  function peindre() {
    if (!formes.length || !W) return;
    const d = devicePixelRatio || 1, { k, x, y } = vue;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.fillStyle = '#0b1c33';
    ctx.fillRect(0, 0, W, H);
    ctx.setTransform(d * k, 0, 0, d * k, d * x, d * y);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.7 / k;
    ctx.strokeStyle = '#0b1c33';
    const visibles = formes.filter(({ b }) => b[1][0] * k + x > 0 && b[0][0] * k + x < W && b[1][1] * k + y > 0 && b[0][1] * k + y < H);
    const lies = new Set((T[choisi] || []).map(t => t.id).filter(Boolean));
    for (const s of visibles) { ctx.fillStyle = lies.has(s.id) || (s.id === choisi && T[choisi]) ? '#3b78d8' : s.id === choisi && !actives.has('alliances') && !actives.has('sanctions') ? '#4b6488' : remplissage(s.id); ctx.fill(s.p); ctx.stroke(s.p); }
    if (actives.has('divises') && !zones[choisi]) for (const s of visibles) if (zones[s.id]) peindreZones(s);
    if (zones[choisi]) peindreZones(parId[choisi]);
    if (choisi && parId[choisi]) { ctx.lineWidth = 2 / k; ctx.strokeStyle = '#fff'; ctx.stroke(parId[choisi].p); }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    marques = calculerMarques();
    epingles = (T[choisi] || []).map(t => { const [x, y] = ecran(t.at); return { x, y, r: 5, t }; });
    noms(visibles);
    for (const m of marques) peindreMarque(m);
  }

  // Hachures : groupe présent ou influent, sans contrôle complet.
  const motifs = {};
  function hachures(couleur, k) {
    if (!motifs[couleur]) {
      const c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = c.height = 32;
      x.strokeStyle = couleur; x.lineWidth = 11;
      for (const d of [-32, 0, 32]) { x.beginPath(); x.moveTo(d - 8, 40); x.lineTo(d + 40, -8); x.stroke(); }
      motifs[couleur] = ctx.createPattern(c, 'repeat');
    }
    motifs[couleur].setTransform(new DOMMatrix().scale(0.3 / k));
    return motifs[couleur];
  }
  function peindreZones(s) {
    const { k } = vue, defaut = C.pays[s.id].defaut, actif = s.id === choisi && groupe, ton = g => actif && g !== groupe ? 0.28 : 0.8;
    ctx.save();
    ctx.clip(s.p);
    ctx.fillStyle = '#1b2a40'; ctx.fill(s.p);
    ctx.globalAlpha = ton(defaut); ctx.fillStyle = C.groupes[defaut].c; ctx.fill(s.p);
    for (const { g, i, p } of zones[s.id].z) {
      // Un fond neutre sous chaque zone, pour que les couleurs ne se mélangent pas.
      if (!i) { ctx.globalAlpha = 1; ctx.fillStyle = '#1b2a40'; ctx.fill(p, 'evenodd'); }
      ctx.globalAlpha = i ? Math.min(1, ton(g) + 0.15) : ton(g);
      ctx.fillStyle = i ? hachures(C.groupes[g].c, k) : C.groupes[g].c;
      ctx.fill(p, 'evenodd');
      ctx.globalAlpha = 1; ctx.lineWidth = (actif && g === groupe ? 2.5 : 0.8) / k; ctx.strokeStyle = actif && g === groupe ? '#fff' : '#0b1c33';
      ctx.stroke(p);
    }
    ctx.restore();
  }
  // Territoires éloignés du pays choisi : un point pour chacun, car la plupart sont trop petits pour se voir.
  let epingles = [], nomPose = false;
  function peindreEpingles(pris) {
    ctx.font = '600 11.5px -apple-system, system-ui, sans-serif';
    for (const { x, y, r, t } of epingles) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
      ctx.fillStyle = t.rev ? '#0b1220' : '#fbbf24'; ctx.fill();
      ctx.lineWidth = t.rev ? 2 : 1.2; ctx.strokeStyle = t.rev ? '#fbbf24' : '#0b1220'; ctx.stroke();
      if (t === terr) { ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
    }
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(11, 18, 32, .85)';
    // Carte dézoomée : le nom du pays se met au-dessus de lui, sinon ses propres points le cachent.
    const s = parId[choisi];
    if (epingles.length && !zones[choisi] && (s.bg[1][0] - s.bg[0][0]) * vue.k < 60) {
      const nom = infos[choisi].n, l = ctx.measureText(nom).width, x = (s.bg[0][0] + s.bg[1][0]) / 2 * vue.k + vue.x, y = Math.max(10, s.bg[0][1] * vue.k + vue.y - 9);
      pris.push([x - l / 2, y - 7, x + l / 2, y + 7]);
      ctx.fillStyle = '#fff'; ctx.strokeText(nom, x, y); ctx.fillText(nom, x, y);
      nomPose = true;
    } else nomPose = false;
    ctx.fillStyle = '#fde68a';
    for (const { x, y, t } of terr ? [...epingles].sort((a, b) => (b.t === terr) - (a.t === terr)) : epingles) {
      const nom = t.nom.replace(/ \(.*/, ''), l = ctx.measureText(nom).width;
      for (const cote of [1, -1]) {
        const b = cote > 0 ? [x + 6, y - 7, x + 10 + l, y + 7] : [x - 10 - l, y - 7, x - 6, y + 7];
        if (b[0] < 2 || b[2] > W - 2 || pris.some(p => p[0] < b[2] && p[2] > b[0] && p[1] < b[3] && p[3] > b[1])) continue;
        pris.push(b);
        ctx.textAlign = cote > 0 ? 'left' : 'right';
        ctx.strokeText(nom, x + 9 * cote, y); ctx.fillText(nom, x + 9 * cote, y);
        break;
      }
    }
    ctx.textAlign = 'center';
  }
  // Noms des groupes et grandes villes du pays divisé que l'on regarde
  function nomsZones(pris) {
    const { defaut, villes } = C.pays[choisi], place = b => b[0] > 0 && b[2] < W && !pris.some(p => p[0] < b[2] && p[2] > b[0] && p[1] < b[3] && p[3] > b[1]) && pris.push(b);
    const vus = new Set();
    ctx.font = '700 13px -apple-system, system-ui, sans-serif';
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(11, 18, 32, .85)'; ctx.fillStyle = '#fff';
    for (const { g, at } of [{ g: defaut, at: zones[choisi].at }, ...zones[choisi].z]) {
      if (vus.has(g)) continue;
      const nom = C.groupes[g].court, l = ctx.measureText(nom).width, [x, y] = ecran(at);
      if (!place([x - l / 2, y - 8, x + l / 2, y + 8])) continue;
      vus.add(g);
      ctx.strokeText(nom, x, y); ctx.fillText(nom, x, y);
    }
    ctx.font = '500 11px -apple-system, system-ui, sans-serif';
    ctx.lineWidth = 3; ctx.textAlign = 'left';
    for (const [nom, lon, lat] of villes) {
      const l = ctx.measureText(nom).width, [x, y] = ecran([lon, lat]);
      const cote = place([x - 3, y - 6, x + 7 + l, y + 6]) ? 1 : place([x - 7 - l, y - 6, x + 3, y + 6]) ? -1 : 0;
      if (!cote) continue;
      ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill();
      ctx.textAlign = cote > 0 ? 'left' : 'right';
      ctx.strokeText(nom, x + 6 * cote, y); ctx.fillText(nom, x + 6 * cote, y);
    }
    ctx.textAlign = 'center';
  }

  function noms(visibles) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pris = [...marques, ...epingles].map(m => [m.x - m.r, m.y - m.r, m.x + m.r, m.y + m.r]);
    peindreEpingles(pris);
    if (zones[choisi]) nomsZones(pris);
    ctx.font = '600 11px -apple-system, system-ui, sans-serif';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(11, 28, 51, .75)';
    ctx.fillStyle = '#e6edf7';
    for (const s of [...visibles].sort((a, b) => infos[a.id].r - infos[b.id].r)) {
      if (s.id === choisi && (zones[choisi] || nomPose)) continue;
      const nom = infos[s.id].n, l = ctx.measureText(nom).width, large = (s.bg[1][0] - s.bg[0][0]) * vue.k, cx = s.c[0] * vue.k + vue.x, cy = s.c[1] * vue.k + vue.y;
      if (large < l * 0.95 && s.id !== choisi) continue;
      const boite = [cx - l / 2, cy - 7, cx + l / 2, cy + 7];
      if (pris.some(p => p[0] < boite[2] && p[2] > boite[0] && p[1] < boite[3] && p[3] > boite[1])) continue;
      pris.push(boite);
      ctx.strokeText(nom, cx, cy);
      ctx.fillText(nom, cx, cy);
    }
  }

  let marques = [];
  function calculerMarques() {
    // Zones de contrôle et territoires : les repères des autres couches les cacheraient et voleraient le toucher.
    if (zones[choisi] || T[choisi]) return [];
    const l = [], z = Math.min(1.5, Math.max(1, vue.k / 2.5));
    const poser = (at, r, couleur, type, data, ico) => { const [x, y] = ecran(at); if (x > -30 && x < W + 30 && y > -30 && y < H + 30) l.push({ x, y, r: r * z, couleur, type, data, ico }); };
    if (actives.has('chaud')) for (const p of actu?.points || []) poser([p.lo, p.la], 3 + Math.min(7, Math.sqrt(p.m)), CHAUD, 'chaud', p);
    if (actives.has('ressources')) for (const [id, type, at, texte] of R.ressources) poser(at, 9, R.ressTypes[type].couleur, 'ressource', { id, type, texte, at }, R.ressTypes[type].ico);
    if (actives.has('detroits')) for (const s of R.detroits) poser(s.at, 9, ETATS[s.etat][1], 'detroit', s, '⚓');
    if (actives.has('conflits')) for (const c of R.conflits) poser(c.at, 9, NIVEAUX[c.niveau][1], 'conflit', c, c.niveau === 'tension' ? '!' : '⚔');
    return l;
  }
  function peindreMarque(m) {
    const active = marque && marque.data === m.data;
    if (m.type === 'chaud') {
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 1.9, 0, 7); ctx.fillStyle = 'rgba(244, 114, 182, .25)'; ctx.fill();
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 0.65, 0, 7); ctx.fillStyle = m.couleur; ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 7); ctx.fillStyle = m.couleur; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#0b1220'; ctx.stroke();
      ctx.font = `700 ${m.r * 1.15}px -apple-system, system-ui, sans-serif`;
      ctx.fillStyle = '#0b1220'; ctx.fillText(m.ico, m.x, m.y + 0.5);
    }
    if (active) { ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 4, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
  }

  /* ---------- Déplacement ---------- */
  // Les limites de déplacement suivent la partie visible : sinon, carte dézoomée, le monde glisserait sous la fiche.
  const cadreVisible = () => zoom.extent([[0, 0], [W, fiche.hidden || large() ? H : H * 0.42]]);
  function mesurer() {
    const r = section.getBoundingClientRect();
    if (!r.width || (r.width === W && r.height === H)) return;
    const premier = !W, centre = !premier && vue.invert([W / 2, H / 2]);
    W = r.width; H = r.height;
    const d = devicePixelRatio || 1;
    toile.width = Math.round(W * d); toile.height = Math.round(H * d);
    const min = Math.min(W / LARGEUR, H / hauteurMonde);
    cadreVisible();
    zoom.scaleExtent([min, 60]).translateExtent([[-60, -120], [LARGEUR + 60, hauteurMonde + 160]]);
    // Sur téléphone le monde entier serait minuscule : on part de l'Europe, l'Afrique et le Moyen-Orient.
    const k = premier ? Math.max(W / LARGEUR, H / hauteurMonde * 0.95) : vue.k;
    const [cx, cy] = premier ? (W < 700 ? proj([28, 22]) : [LARGEUR / 2, hauteurMonde * 0.46]) : centre;
    aller(k, cx, cy, W / 2, H / 2, false);
  }
  let anim = 0;
  // Amène le point (cx, cy) du monde sous le point (ex, ey) de l'écran.
  function aller(k, cx, cy, ex, ey, doux = true) {
    cancelAnimationFrame(anim);
    const sel = geo.select(toile), but = [k, ex - cx * k, ey - cy * k], de = [vue.k, vue.x, vue.y];
    const poser = v => sel.call(zoom.transform, geo.zoomIdentity.translate(v[1], v[2]).scale(v[0]));
    if (!doux || matchMedia('(prefers-reduced-motion: reduce)').matches) return poser(but);
    const t0 = performance.now(), c0 = [(ex - de[1]) / de[0], (ey - de[2]) / de[0]];
    const pas = t => {
      const u = Math.min(1, (t - t0) / 450), e = 1 - (1 - u) ** 3, kk = de[0] * (k / de[0]) ** e;
      const px = c0[0] + (cx - c0[0]) * e, py = c0[1] + (cy - c0[1]) * e;
      poser([kk, ex - px * kk, ey - py * kk]);
      if (u < 1) anim = requestAnimationFrame(pas);
    };
    anim = requestAnimationFrame(pas);
  }
  const large = () => matchMedia('(min-width: 900px)').matches;
  const libre = () => Math.max(200, W - 390 - (tiroir.hidden ? 0 : 400));
  // Centre de la partie de carte que la fiche ne recouvre pas.
  const milieu = () => large() ? [390 + libre() / 2, H / 2] : [W / 2, H * 0.2];
  function cadrerPays(id) {
    const s = parId[id];
    if (!s) return;
    if (zones[id]) {
      // Pays divisé : on le montre en entier, ou sur la région qui compte, dans la partie de carte laissée libre.
      let [[x0, y0], [x1, y1]] = s.b;
      const cadre = C.pays[id].cadre;
      if (cadre) { const [o, su, e, n] = cadre, q = [[o, su], [o, n], [e, su], [e, n]].map(proj); [x0, x1] = [Math.min(...q.map(v => v[0])), Math.max(...q.map(v => v[0]))]; [y0, y1] = [Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[1]))]; }
      const haut = large() ? H : H * 0.54, k = Math.min(60, 0.88 * Math.min((large() ? libre() : W) / (x1 - x0), haut / (y1 - y0)));
      return aller(k, (x0 + x1) / 2, (y0 + y1) / 2, large() ? milieu()[0] : W / 2, haut / 2);
    }
    let [[x0, y0], [x1, y1]] = s.bg;
    const [ex, ey] = milieu();
    // Avec ses territoires lointains, sauf l'Antarctique qui écraserait tout.
    for (const t of T[id] || []) if (t.at[1] > -60) { const [x, y] = proj(t.at); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = Math.max(W / LARGEUR, Math.min(14, 0.6 * Math.min((large() ? libre() : W) / (x1 - x0), (large() ? H : H * 0.4) / (y1 - y0)) * (T[id] ? 1.25 : 1)));
    aller(k, (x0 + x1) / 2, (y0 + y1) / 2, ex, ey);
  }

  function toucher(ev) {
    const r = toile.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    $('carte-q').blur();
    const pin = epingles.map(e => [Math.hypot(e.x - x, e.y - y), e]).filter(([d]) => d < 17).sort((a, b) => a[0] - b[0])[0];
    if (pin) return ouvrirTerritoire(pin[1].t);
    const proche = marques.map(m => [Math.hypot(m.x - x, m.y - y) - m.r, m]).filter(([d]) => d < 10).sort((a, b) => a[0] - b[0])[0];
    if (proche) return ouvrirMarque(proche[1]);
    const [wx, wy] = vue.invert([x, y]);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    let s = formes.find(f => wx >= f.b[0][0] && wx <= f.b[1][0] && wy >= f.b[0][1] && wy <= f.b[1][1] && ctx.isPointInPath(f.p, wx, wy));
    // Micro-États : on accepte un doigt un peu à côté.
    if (!s) s = formes.map(f => [Math.hypot(f.c[0] - wx, f.c[1] - wy) * vue.k, f]).filter(([d, f]) => d < 22 && (f.bg[1][0] - f.bg[0][0]) * vue.k < 24).sort((a, b) => a[0] - b[0])[0]?.[1];
    if (s && s.id === choisi && zones[choisi]) return ouvrirGroupe(zones[choisi].z.findLast(z => ctx.isPointInPath(z.p, wx, wy, 'evenodd'))?.g || C.pays[choisi].defaut);
    if (s) ouvrirPays(s.id, false); else fermerFiche();
  }

  /* ---------- Fiches ---------- */
  function tete(titre, sous, ico, fermer) {
    const h = el('div', { class: 'p-tete' },
      fermer === fermerFiche && el('button', { type: 'button', class: 'p-poignee', 'aria-label': 'Agrandir ou réduire la fiche', onclick: () => fiche.classList.toggle('grand') }),
      el('div', { class: 'p-ligne' }, ico && el('span', { class: 'p-drapeau', 'aria-hidden': 'true' }, ico),
        el('div', { style: 'flex:1' }, el('h2', null, titre), sous && el('p', { class: 'p-sous' }, sous)),
        el('button', { type: 'button', class: 'p-fermer', 'aria-label': 'Fermer', onclick: fermer }, '✕')));
    if (fermer === fermerFiche) {
      let y0 = 0;
      h.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
      h.addEventListener('touchend', e => {
        const dy = e.changedTouches[0].clientY - y0;
        if (dy < -40) fiche.classList.add('grand');
        else if (dy > 40) { if (fiche.classList.contains('grand')) fiche.classList.remove('grand'); else fermerFiche(); }
      }, { passive: true });
    }
    return h;
  }
  function montrer(...contenu) {
    fiche.replaceChildren(...contenu);
    fiche.classList.toggle('divise', !!zones[choisi]);
    fiche.hidden = false;
    cadreVisible();
    fiche.scrollTop = 0;
    section.classList.add('avec-fiche');
    if (!large()) fermerActu();
    dessiner();
  }
  function fermerFiche() {
    choisi = groupe = terr = marque = null;
    fiche.hidden = true;
    cadreVisible();
    fiche.classList.remove('grand');
    section.classList.remove('avec-fiche');
    if (location.hash.startsWith('#carte/')) history.replaceState(null, '', '#carte');
    dessiner();
  }
  const lienCours = id => COURS_PAR_ID[id] && el('a', { class: 'p-cours', href: '#cours/' + id }, '📚 ' + COURS_PAR_ID[id].titre);
  const etiquettePays = id => infos[id] && el('button', { type: 'button', class: 'p-tag', onclick: () => ouvrirPays(id) }, drapeau(infos[id].a2) + ' ' + infos[id].n);

  function ouvrirPays(id, cadrer = true) {
    if (!parId[id]) return;
    choisi = id; groupe = terr = marque = null;
    fiche.classList.remove('grand');
    history.replaceState(null, '', '#carte/' + id);
    remplirFiche(id);
    if (cadrer || zones[id] || T[id] || recouvert(parId[id])) cadrerPays(id);
  }
  const recouvert = s => { const x = s.c[0] * vue.k + vue.x, y = s.c[1] * vue.k + vue.y; return large() ? x < 400 : y > H * 0.4; };

  /* ---------- Territoires éloignés ---------- */
  const retourPays = t => el('button', { type: 'button', class: 'z-retour', onclick: () => ouvrirPays(t.pays) }, `‹ ${infos[t.pays].n} et tous ses territoires`);
  function listeTerritoires(id) {
    const puce = t => el('button', { type: 'button', class: 'p-tag', onclick: () => ouvrirTerritoire(t) }, el('i', { class: 't-point' + (t.rev ? ' rev' : '') }), t.nom);
    const tenus = T[id].filter(t => !t.rev), rev = T[id].filter(t => t.rev);
    return [tenus.length > 0 && [el('h3', { id: 'p-territoires' }, `Outre-mer et territoires éloignés (${tenus.length})`), el('div', { class: 'p-tags' }, tenus.map(puce))],
      rev.length > 0 && [el('h3', { id: tenus.length ? null : 'p-territoires' }, 'Territoires revendiqués'), el('div', { class: 'p-tags' }, rev.map(puce))]].flat(2);
  }
  function ouvrirTerritoire(t) {
    // Ceux qui ont leurs propres chiffres ont une vraie fiche pays, sauf s'ils sont seulement revendiqués.
    if (t.id) return ouvrirPays(t.id);
    terr = t; groupe = marque = null;
    const cours = [...new Set([...(R.cours[t.pays] || []), 'outremer'])].slice(0, 2).map(lienCours).filter(Boolean);
    montrer(tete(t.nom, (t.rev ? 'Revendiqué par : ' : t.exclave ? 'Séparé du reste du pays : ' : 'Territoire : ') + infos[t.pays].n, drapeau(infos[t.pays].a2), fermerFiche),
      el('div', { class: 'p-corps' }, retourPays(t), el('p', null, t.texte), cours.length > 0 && [el('h3', null, 'Aller plus loin dans la Base'), ...cours]));
    const [x, y] = proj(t.at), [ex, ey] = milieu();
    aller(Math.max(5, Math.min(vue.k, 14)), x, y, ex, ey);
  }

  /* ---------- Pays divisés : qui contrôle quoi ---------- */
  const pastille = c => el('i', { class: 'z-pastille', style: 'background:' + c });
  const groupesDe = id => [...new Set([C.pays[id].defaut, ...zones[id].z.map(z => z.g), ...(C.pays[id].autres || [])])];
  function quiControle(id) {
    const autres = C.pays[id].autres || [], tenus = groupesDe(id).filter(g => !autres.includes(g));
    const ligne = g => { const d = C.groupes[g], flou = zones[id].z.some(z => z.g === g) && zones[id].z.filter(z => z.g === g).every(z => z.i);
      return el('button', { type: 'button', class: 'z-groupe', onclick: () => ouvrirGroupe(g) }, el('i', { class: 'z-pastille', style: flou ? `background:repeating-linear-gradient(135deg, ${d.c} 0 4px, #1b2a40 4px 7px)` : 'background:' + d.c }), el('span', null, d.nom, el('small', null, d.type)), el('span', { 'aria-hidden': 'true' }, '›')); };
    return el('div', { class: 'z-bloc' }, el('h3', null, 'Qui contrôle quoi'), el('p', null, C.pays[id].txt),
      el('div', { class: 'z-liste' }, tenus.map(ligne)), autres.length > 0 && [el('p', { class: 'p-sous' }, 'Sans territoire net'), el('div', { class: 'z-liste' }, autres.map(ligne))],
      el('p', { class: 'p-sous' }, `Touche une zone ou un nom pour ouvrir sa fiche.${zones[id].z.some(z => z.i) ? ' Hachures : présence ou influence, sans contrôle complet.' : ''} Tracés approximatifs, point au ${C.maj}.`));
  }
  function ouvrirGroupe(g) {
    // Un allié ou un adversaire peut vivre dans un autre pays : on y va.
    if (!choisi || !zones[choisi] || !groupesDe(choisi).includes(g)) { const ailleurs = Object.keys(zones).find(id => groupesDe(id).includes(g)); if (!ailleurs) return; ouvrirPays(ailleurs); }
    const d = C.groupes[g], id = choisi, presents = Object.keys(zones).filter(p => p !== id && groupesDe(p).includes(g));
    groupe = g; terr = null;
    const tag = x => infos[x] ? etiquettePays(x) : C.groupes[x] ? el('button', { type: 'button', class: 'p-tag', onclick: () => ouvrirGroupe(x) }, pastille(C.groupes[x].c), C.groupes[x].court) : el('span', { class: 'p-tag' }, x);
    const liste = (titre, l) => l.length > 0 && [el('h3', null, titre), el('div', { class: 'p-tags' }, l.map(tag))];
    const cours = [...new Set([d.cours, ...(R.cours[id] || [])])].slice(0, 2).map(lienCours).filter(Boolean);
    montrer(tete(d.nom, `${d.type} · ${infos[id].n}`, pastille(d.c), fermerFiche), el('div', { class: 'p-corps' },
      el('button', { type: 'button', class: 'z-retour', onclick: () => ouvrirPays(id) }, `‹ Voir tous les groupes et la fiche : ${infos[id].n}`),
      el('p', { class: 'p-chef' }, el('span', null, 'Dirigeant'), el('b', null, d.chef)),
      el('h3', null, 'Histoire'), el('p', null, d.h),
      el('h3', null, 'Ce qu\'il veut'), el('p', null, d.but),
      d.note && el('p', { class: 'p-info' }, d.note),
      liste('Alliés et soutiens', d.al), liste('Adversaires', d.en), liste('Présent aussi dans', presents),
      cours.length > 0 && [el('h3', null, 'Aller plus loin dans la Base'), ...cours],
      el('p', { class: 'p-sources' }, `Point au ${C.maj}. Tracés approximatifs, d'après les cours de la Base, les suivis de Critical Threats, du Council on Foreign Relations et la presse. Les lignes de front bougent et les camps se contredisent.`)));
  }

  function kpi(nom, v, format, rang) {
    const src = { BM: 'Banque mondiale', FMI: 'estimation FMI' };
    return v && el('div', null, el('dt', null, nom), el('dd', null, format(v[0]),
      el('small', null, [v[1], src[v[2]], rang && (rang === 1 ? '1er mondial' : rang + 'e mondial')].filter(Boolean).join(' · '))));
  }
  const depuis = d => d && /^\d{4}/.test(d) ? 'depuis ' + (/-01-01$/.test(d) ? d.slice(0, 4) : new Date(d + 'T12:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })) : '';

  function dirigeants(id, d) {
    const fixe = R.dirigeants.pays[id];
    if (!fixe) return d;
    const r = { ...d };
    for (const role of ['etat', 'gouv']) if (role in fixe && !(d[role]?.depuis > R.dirigeants.verifie)) r[role] = fixe[role];
    return r;
  }

  function remplirFiche(id) {
    const i = infos[id], p = pays?.pays[id] || {}, k = p.k || {}, d = dirigeants(id, p.d || {}), corps = el('div', { class: 'p-corps' });
    fiche.dataset.complet = pays && actu ? '1' : '';
    const capitale = R.capitales[id] || d.cap?.nom;

    if (RATTACHE[id]) corps.append(retourPays(RATTACHE[id]), el('p', null, RATTACHE[id].texte));
    if (T[id]) corps.append(el('button', { type: 'button', class: 'z-retour', onclick: () => $('p-territoires').scrollIntoView({ block: 'center' }) }, `🏝️ ${T[id].length} ${T[id].length > 1 ? 'territoires affichés' : 'territoire affiché'} sur la carte ›`));
    if (zones[id]) corps.append(quiControle(id));
    const chef = (role, c) => el('div', { class: 'p-chef' }, el('span', null, c.titre || role), el('b', null, c.nom, el('small', null, depuis(c.depuis))));
    // Pour un territoire, Wikidata donne souvent le gouverneur : ce n'est pas un chef d'État.
    const parent = RATTACHE[id] && pays?.pays[RATTACHE[id].pays]?.d?.etat?.nom, nomEtat = RATTACHE[id] && d.etat?.nom !== parent ? "Représentant de l'État ou gouverneur" : "Chef de l'État";
    if (d.etat || d.gouv) corps.append(el('div', { class: 'p-chefs' }, d.etat && d.gouv && d.etat.nom === d.gouv.nom
      ? chef("Chef de l'État et du gouvernement", d.etat)
      : [d.etat && chef(nomEtat, d.etat), d.gouv && chef('Chef du gouvernement', d.gouv)]));

    const cases = [
      kpi('PIB', k.pib, v => grand(v, '$'), rangs.pib?.[id]), kpi('PIB par habitant', k.pibh, v => nf(v) + ' $'),
      kpi('Budget de défense', k.def, v => grand(v, '$'), rangs.def?.[id]), kpi('Défense, part du PIB', k.defpib, pct),
      kpi('Forces armées', k.soldats, v => grand(v)), kpi('Population', k.pop, v => grand(v), rangs.pop?.[id]),
      kpi('Croissance', k.croissance, pct), kpi('Inflation', k.inflation, pct),
      kpi('Dette publique', k.dette, v => pct(v) + ' du PIB'), kpi('Chômage', k.chomage, pct),
      kpi('Espérance de vie', k.vie, v => nf(v, 1) + ' ans'), i.s && el('div', null, el('dt', null, 'Superficie'), el('dd', null, nf(i.s) + ' km²')),
    ].filter(Boolean);
    if (cases.length) corps.append(el('dl', { class: 'p-kpi' }, cases));
    if (!pays) corps.append(el('p', { class: 'p-sous' }, "Les chiffres ne sont pas encore chargés. Vérifie ta connexion."));
    if (R.notes[id]) corps.append(el('p', { class: 'p-info' }, R.notes[id]));

    if (T[id]) corps.append(...listeTerritoires(id).filter(Boolean));

    const al = R.alliances.filter(a => a.membres.includes(id) || a.associes?.includes(id));
    if (al.length || R.nucleaire.includes(id)) corps.append(el('h3', null, 'Alliances et statut'), el('div', { class: 'p-tags' },
      R.nucleaire.includes(id) && el('span', { class: 'p-tag' }, id === 'ISR' ? '☢️ Arme nucléaire (non déclarée)' : '☢️ Puissance nucléaire'),
      al.map(a => el('button', { type: 'button', class: 'p-tag', onclick: () => { alliance = a; activer('alliances', true); fermerFiche(); } }, a.nom + (a.membres.includes(id) ? '' : id === 'ARM' ? ' (gelée)' : id === 'SAU' ? ' (ambiguë)' : ' (partenaire)')))));

    const sanc = R.sanctions.niveaux.find(n => n.pays[id]);
    if (sanc) corps.append(el('h3', null, 'Sanctions'), el('p', { class: 'p-info', style: 'border-color:' + sanc.couleur }, sanc.pays[id]));
    const conf = R.conflits.filter(c => c.pays.includes(id));
    if (conf.length) corps.append(el('h3', null, 'Conflits et tensions'), ...conf.map(c => el('p', { class: 'p-info', style: 'border-color:' + NIVEAUX[c.niveau][1] }, el('b', null, c.nom + '. '), c.texte)));
    const ress = R.ressources.filter(r => r[0] === id);
    if (ress.length) corps.append(el('h3', null, 'Ressources stratégiques'), ...ress.map(r => el('p', { class: 'p-info', style: 'border-color:' + R.ressTypes[r[1]].couleur }, r[3])));

    // D'abord les titres qui nomment le pays, puis ceux dont le résumé l'évoque.
    const tous = actu?.articles || [], nommes = tous.filter(a => a.p.includes(id)), art = [...nommes, ...tous.filter(a => a.m?.includes(id))].slice(0, 6).sort((a, b) => b.d - a.d);
    corps.append(el('h3', null, 'Dernières nouvelles'), ...(art.length ? art.map(a => article(a, id)) : [el('p', { class: 'p-sous' }, actu ? 'Aucun titre sur ce pays ces sept derniers jours.' : "L'actualité n'est pas encore chargée.")]));

    const cours = (R.cours[id] || [R.coursContinent[i.c]]).map(lienCours).filter(Boolean);
    if (cours.length) corps.append(el('h3', null, 'Aller plus loin dans la Base'), ...cours);
    corps.append(el('p', { class: 'p-sources' }, `Sources : Banque mondiale, FMI, SIPRI (via la Banque mondiale), Wikidata${pays ? ', relevés ' + ilya(pays.maj) : ''}. Alliances, sanctions et conflits : point au ${R.maj}.`));
    montrer(tete(i.n, [capitale, CONTINENTS[i.c]].filter(Boolean).join(' · '), drapeau(i.a2), fermerFiche), corps);
  }

  function ouvrirMarque(m) {
    choisi = groupe = terr = null; marque = m;
    fiche.classList.remove('grand');
    if (location.hash.startsWith('#carte/')) history.replaceState(null, '', '#carte');
    const c = m.data, corps = el('div', { class: 'p-corps' });
    let titre, sous, at = c.at;
    const lies = ids => el('div', { class: 'p-tags', style: 'margin-top:12px' }, ids.map(etiquettePays));
    if (m.type === 'conflit') {
      titre = c.nom; sous = `${NIVEAUX[c.niveau][0]} · point au ${R.maj}`;
      corps.append(el('p', null, c.texte), lies(c.pays), lienCours(c.cours));
      const art = (actu?.articles || []).filter(a => a.g === 'conflit' && (c.pays.length === 1 || c.pays.length > 2 || c.nom === "Guerre d'Ukraine" ? a.p.some(p => c.pays.includes(p) && p !== 'USA' && !(c.pays.length > 1 && p === 'ISR')) : a.p.includes(c.pays[0]))).slice(0, 5);
      if (art.length) corps.append(el('h3', null, 'Dernières nouvelles'), ...art.map(a => article(a)));
    } else if (m.type === 'detroit') {
      titre = c.nom; sous = `Point de passage · ${ETATS[c.etat][0].toLowerCase()} au ${R.maj}`;
      corps.append(el('p', null, c.texte), lienCours(c.cours) || '');
    } else if (m.type === 'ressource') {
      titre = c.texte.split(' : ')[0]; sous = R.ressTypes[c.type].nom;
      const suite = c.texte.split(' : ').slice(1).join(' : ');
      corps.append(el('p', null, suite[0].toUpperCase() + suite.slice(1) + '.'), lies([c.id]), lienCours(R.ressTypes[c.type].cours) || '');
    } else {
      titre = c.n; sous = 'Zone chaude des dernières 24 heures'; at = [c.lo, c.la];
      const ici = formes.find(f => geo.geoContains(f.f, at));
      corps.append(el('p', null, `Combats ou violences signalés ici par ${c.m} médias différents.`), el('p', { class: 'p-sous' }, 'Repérage automatique à partir de la presse mondiale : le lieu peut être approximatif et une information peut être ancienne ou fausse.'), ici ? lies([ici.id]) : '');
      corps.append(el('p', { class: 'p-sources' }, 'Source : ', el('a', { href: 'https://www.gdeltproject.org/', target: '_blank', rel: 'noopener' }, 'The GDELT Project'), actu?.majPoints ? `, ${ilya(actu.majPoints)}.` : '.'));
    }
    montrer(tete(titre, sous, null, fermerFiche), corps);
    const [x, y] = ecran(at);
    if (large() ? x < 400 : y > H * 0.38 || y < 20) { const [wx, wy] = proj(at), [ex, ey] = milieu(); aller(vue.k, wx, wy, ex, ey); }
  }

  /* ---------- Actu ---------- */
  function article(a, sauf) {
    // Les titres viennent de flux extérieurs : texte brut uniquement, liens https uniquement.
    if (!/^https:\/\//.test(a.u)) return '';
    const autres = a.p.filter(p => p !== sauf);
    return el('article', { class: 'news' }, el('a', { href: a.u, target: '_blank', rel: 'noopener noreferrer' }, a.t),
      el('p', { class: 'news-meta' }, `${a.s} · ${ilya(a.d)}`), autres.length > 0 && el('div', { class: 'p-tags' }, autres.map(etiquettePays)));
  }
  function remplirActu() {
    const corps = el('div', { class: 'p-corps' }), tous = actu?.articles || [], jour = Date.now() - 864e5;
    const vieux = actu?.maj && Date.now() - actu.maj > 6 * 3600e3;
    corps.append(el('div', { class: 'puces', role: 'group', 'aria-label': 'Thème' }, Object.entries(THEMES).map(([id, nom]) =>
      el('button', { type: 'button', class: 'puce', 'aria-pressed': String(theme === id), onclick: () => { theme = id; remplirActu(); } }, nom))));
    let liste = tous.filter(a => theme === 'tout' || a.g === theme);
    if (theme === 'tout') {
      const une = liste.filter(a => a.d > jour && a.x >= 5).sort((a, b) => b.x - a.x || b.d - a.d).slice(0, 5);
      if (une.length) { corps.append(el('h3', null, 'À la une des dernières 24 h'), ...une.map(a => article(a)), el('h3', null, 'Tout le fil')); liste = liste.filter(a => !une.includes(a)); }
    }
    corps.append(...liste.slice(0, 60).map(a => article(a)));
    if (!liste.length) corps.append(el('p', { class: 'p-sous', style: 'margin-top:16px' }, actu ? 'Aucun titre pour ce thème.' : "L'actualité n'a pas pu être chargée. Vérifie ta connexion."));
    if (actu) corps.append(el('p', { class: 'p-sources' }, 'Titres et liens : ' + [...new Set(tous.map(a => a.s))].join(', ') + ". L'article s'ouvre sur le site du journal."));
    const t = tete('Actu', null, null, fermerActu);
    if (actu?.maj) t.querySelector('h2').after(el('p', { class: 'p-sous' + (vieux ? ' vieux' : '') }, 'Mis à jour ' + ilya(actu.maj)));
    const haut = tiroir.scrollTop;
    tiroir.replaceChildren(t, corps);
    tiroir.scrollTop = haut;
  }
  function ouvrirActu() {
    if (!large()) fermerFiche();
    tiroir.hidden = false;
    btnActu.setAttribute('aria-expanded', 'true');
    remplirActu();
    tiroir.scrollTop = 0;
  }
  function fermerActu() { tiroir.hidden = true; btnActu.setAttribute('aria-expanded', 'false'); }

  /* ---------- Couches ---------- */
  function activer(id, oui) {
    if (oui) {
      actives.add(id);
      // Ces deux couches colorent les pays : une seule à la fois.
      if (id === 'alliances') actives.delete('sanctions');
      if (id === 'sanctions') actives.delete('alliances');
    } else actives.delete(id);
    try { localStorage.setItem('geopo-couches', JSON.stringify([...actives])); } catch { /* stockage indisponible */ }
    boutons();
    dessiner();
  }
  function boutons() {
    $('carte-couches').replaceChildren(...COUCHES.map(c => el('button', { type: 'button', class: 'puce', 'aria-pressed': String(actives.has(c.id)), onclick: () => activer(c.id, !actives.has(c.id)) }, c.nom)));
    const sous = $('carte-sous');
    sous.hidden = !actives.has('alliances');
    sous.replaceChildren(...R.alliances.map(a => el('button', { type: 'button', class: 'puce', 'aria-pressed': String(a === alliance), onclick: () => { alliance = a; boutons(); dessiner(); } }, a.nom)));
    // Légende de la dernière couche activée seulement, sinon elle cacherait la carte sur téléphone.
    const l = [], vue1 = [...actives].filter(c => c !== 'chaud').pop();
    if (vue1 === 'alliances') { l.push([alliance.couleur, alliance.nom]); if (alliance.associes) l.push([alliance.couleur + '66', alliance.assocNom]); }
    if (vue1 === 'sanctions') for (const n of R.sanctions.niveaux) l.push([n.couleur, n.nom]);
    if (vue1 === 'conflits') for (const [n, c] of Object.values(NIVEAUX)) l.push([c, n]);
    if (vue1 === 'divises') l.push(['#38bdf8', 'Touche un pays coloré pour voir qui le contrôle']);
    if (vue1 === 'detroits') for (const [n, c] of Object.values(ETATS)) l.push([c, 'Passage ' + n.toLowerCase()]);
    if (vue1 === 'ressources') for (const t of Object.values(R.ressTypes)) l.push([t.couleur, t.nom]);
    if (actives.has('chaud')) l.push([CHAUD, 'Zones chaudes (24 h)']);
    $('carte-legende').hidden = !l.length;
    $('carte-legende').replaceChildren(...l.map(([c, n]) => el('span', null, el('i', { style: 'background:' + c }), n)));
  }

  /* ---------- Recherche ---------- */
  function chercher() {
    const q = plat($('carte-q').value), box = $('carte-resultats');
    if (!q) { box.hidden = true; return []; }
    const res = Object.entries(infos).map(([id, i]) => [plat(i.n), id]).filter(([n]) => n.split(' ').some(m => m.startsWith(q)) || n.startsWith(q))
      .sort((a, b) => b[0].startsWith(q) - a[0].startsWith(q) || infos[b[1]].souv - infos[a[1]].souv || a[0].localeCompare(b[0])).slice(0, 5).map(x => x[1]);
    box.replaceChildren(...(res.length ? res.map(id => el('button', { type: 'button', onclick: () => choisir(id) }, drapeau(infos[id].a2) + ' ' + infos[id].n)) : [el('p', null, 'Aucun pays trouvé')]));
    box.hidden = false;
    return res;
  }
  function choisir(id) { $('carte-q').value = ''; $('carte-q').blur(); $('carte-resultats').hidden = true; ouvrirPays(id); }

  /* ---------- Démarrage ---------- */
  let pret = null, dernier = 0;
  function demarrer() {
    zoom = geo.zoom().on('zoom', e => { vue = e.transform; dessiner(); });
    geo.select(toile).call(zoom).on('dblclick.zoom', null);
    toile.addEventListener('pointerdown', () => cancelAnimationFrame(anim));
    toile.addEventListener('click', toucher);
    btnActu.addEventListener('click', () => tiroir.hidden ? ouvrirActu() : fermerActu());
    document.querySelectorAll('.carte-zoom button').forEach(b => b.addEventListener('click', () => { const [x, y] = vue.invert([W / 2, H / 2]); const [a, z] = zoom.scaleExtent(); aller(Math.min(z, Math.max(a, vue.k * b.dataset.z)), x, y, W / 2, H / 2); }));
    $('carte-q').addEventListener('input', chercher);
    document.querySelector('.carte-cherche').addEventListener('submit', e => { e.preventDefault(); const r = chercher(); if (r.length) choisir(r[0]); });
    document.addEventListener('keydown', e => { if (e.key !== 'Escape' || section.hidden) return; if (!tiroir.hidden) fermerActu(); else fermerFiche(); });
    boutons();
    const json = f => fetch(f).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    // Sans les zones de contrôle, la carte marche quand même.
    return Promise.all([json('carte/monde.json'), json('carte/zones.json').catch(() => ({}))]).then(([m, z]) => {
      preparer(m, z);
      mesurer();
      new ResizeObserver(() => { mesurer(); peindre(); }).observe(section);
    });
  }
  async function afficher(id) {
    try { await (pret ||= demarrer()); } catch {
      pret = null;
      return montrer(tete('Carte indisponible', null, null, fermerFiche), el('div', { class: 'p-corps' }, el('p', null, 'Impossible de charger la carte. Vérifie ta connexion puis rouvre cet onglet.')));
    }
    mesurer();
    if (id && id !== choisi && parId[id]) ouvrirPays(id);
    actualiser();
  }
  function actualiser() { if (Date.now() - dernier > 10 * 60e3) { dernier = Date.now(); rafraichir(); } }
  // L'app reste souvent ouverte en arrière-plan sur iPhone : on recharge au retour et toutes les dix minutes.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !section.hidden && pret) actualiser(); });
  setInterval(() => { if (!document.hidden && !section.hidden && pret) actualiser(); }, 60e3);

  return { afficher };
})();
