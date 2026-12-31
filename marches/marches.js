// Onglet Marchés : cours suivis par john. Les valeurs viennent de tools/maj-marches.mjs (branche « data »).
window.GeopoMarches = (() => {
  const SOURCES = ['https://raw.githubusercontent.com/kissackjonathan/geopo/data/marches.json', 'marches/marches.json'];
  const J = 864e5;
  const LIGNES = [
    ['Taux', [
      { id: 'fed', nom: 'Taux de la Fed', sous: 'Taux directeur américain', cours: 'dollar', pourquoi: "Quand la Fed monte son taux, le dollar se renforce et la dette en dollars pèse plus lourd sur les pays émergents." },
    ]],
    ['Métaux', [
      { id: 'or', nom: 'Or', sous: 'Contrat à terme, New York', unite: '$ l’once', dec: 0, cours: 'dollar', pourquoi: "Valeur refuge : il monte souvent avec les crises, et les banques centrales en achètent pour dépendre moins du dollar." },
      { id: 'cuivre', nom: 'Cuivre', sous: 'Contrat à terme, New York', unite: '$ la livre', dec: 2, tonne: 2204.62, cours: 'metaux', pourquoi: "Présent dans tous les réseaux électriques, il sert de baromètre de l'industrie mondiale. Le Chili et le Pérou dominent la production." },
      { id: 'fer', nom: 'Minerai de fer', sous: 'Teneur 62 %, livré en Chine', unite: '$ la tonne', dec: 2, cours: 'australie', pourquoi: "La Chine achète l'essentiel du minerai transporté par mer, surtout à l'Australie et au Brésil. Son prix suit la construction et l'acier chinois." },
    ]],
    ['Énergie', [
      { id: 'petrole', nom: 'Pétrole', sous: 'Baril de Brent, mer du Nord', unite: '$ le baril', dec: 2, cours: 'petrole', pourquoi: "Le prix de référence mondial. Il réagit aux décisions de l'OPEP+, aux sanctions et aux tensions autour d'Ormuz et de la mer Rouge." },
      { id: 'gaz', nom: 'Gaz européen', sous: 'Référence TTF, Pays-Bas', unite: '€ le MWh', dec: 2, cours: 'energie', pourquoi: "Le prix qui compte pour l'Europe. Il a explosé en 2022 quand la Russie a réduit ses livraisons, et dépend maintenant surtout du gaz liquéfié importé par bateau." },
    ]],
    ['Actions', [
      { id: 'tesla', nom: 'Tesla', sous: 'Nasdaq, TSLA', unite: '$', dec: 2, cours: 'metaux', pourquoi: "Exposée à la rivalité entre Washington et Pékin : usine à Shanghai, batteries, droits de douane et concurrence chinoise." },
      { id: 'apple', nom: 'Apple', sous: 'Nasdaq, AAPL', unite: '$', dec: 2, cours: 'mondialisation', pourquoi: "Ses chaînes de production en Asie en font un bon indicateur des tensions commerciales entre les États-Unis et la Chine." },
    ]],
    ['Indices mondiaux', [
      { id: 'msci', nom: 'MSCI World', sous: 'Grandes entreprises de 23 pays développés', unite: 'points', dec: 0, cours: 'mondialisation', pourquoi: "Malgré son nom, il ne contient ni la Chine ni l'Inde, et les États-Unis y pèsent de loin le plus lourd." },
      { id: 'emergents', nom: 'MSCI Émergents', sous: "Grandes entreprises des pays émergents", unite: 'points', dec: 0, cours: 'brics', pourquoi: "Les bourses des pays émergents, où la Chine, Taïwan, l'Inde et la Corée du Sud pèsent le plus lourd. Il souffre souvent quand le dollar monte." },
    ]],
    ['Indices américains', [
      { id: 'sp500', nom: 'S&P 500', sous: '500 grandes entreprises américaines', unite: 'points', dec: 0, cours: 'etatsunis', pourquoi: "Le thermomètre de la bourse américaine, qui donne le ton aux autres places." },
      { id: 'nasdaq', nom: 'Nasdaq 100', sous: "100 grandes valeurs, surtout la tech", unite: 'points', dec: 0, cours: 'technologies', pourquoi: "Le pari sur la technologie américaine : puces, intelligence artificielle, plateformes. Il réagit vite aux restrictions d'exportation vers la Chine." },
      { id: 'dow', nom: 'Dow Jones', sous: "30 grandes entreprises américaines", unite: 'points', dec: 0, cours: 'etatsunis', pourquoi: "Le plus célèbre et l'un des plus anciens indices américains, avec seulement 30 entreprises. Le S&P 500 donne une image plus complète." },
    ]],
    ['Indices chinois', [
      { id: 'shanghai', nom: 'Shanghai Composite', sous: "Actions cotées à Shanghai", unite: 'points', dec: 0, cours: 'chine', pourquoi: "La bourse de Chine continentale, très sensible aux plans de relance de Pékin et à la crise immobilière." },
      { id: 'hangseng', nom: 'Hang Seng', sous: "Grandes entreprises cotées à Hong Kong", unite: 'points', dec: 0, cours: 'chine', pourquoi: "La porte d'entrée des investisseurs étrangers vers la Chine, avec des géants comme Tencent et Alibaba. Il réagit fort aux tensions avec Washington." },
    ]],
    ['Autres émergents', [
      { id: 'inde', nom: 'Nifty 50', sous: "50 grandes entreprises indiennes", unite: 'points', dec: 0, cours: 'inde', pourquoi: "La bourse indienne, portée par la croissance du pays et par les entreprises qui cherchent une alternative à la Chine." },
      { id: 'bresil', nom: 'Ibovespa', sous: "Bourse de São Paulo, Brésil", unite: 'points', dec: 0, cours: 'bresil', pourquoi: "Un indice dominé par les matières premières et les banques : il suit de près le fer, le pétrole et la demande chinoise." },
    ]],
    ['Europe et Japon', [
      { id: 'stoxx', nom: 'Euro Stoxx 50', sous: "50 grandes entreprises de la zone euro", unite: 'points', dec: 0, cours: 'ue', pourquoi: "Le résumé de la zone euro, exposé aux prix de l'énergie et aux droits de douane américains." },
      { id: 'cac', nom: 'CAC 40', sous: "40 grandes entreprises françaises", unite: 'points', dec: 0, cours: 'france', pourquoi: "Luxe, énergie, aéronautique et défense : ses entreprises gagnent la plus grande partie de leur argent hors de France." },
      { id: 'dax', nom: 'DAX', sous: "40 grandes entreprises allemandes", unite: 'points', dec: 0, cours: 'allemagne', pourquoi: "L'industrie exportatrice allemande, dépendante du marché chinois et du prix de l'énergie. Il compte les dividendes, contrairement au CAC 40." },
      { id: 'ftse', nom: 'FTSE 100', sous: "100 grandes entreprises cotées à Londres", unite: 'points', dec: 0, cours: 'royaumeuni', pourquoi: "Beaucoup de pétrole, de mines et de banques : il reflète plus l'économie mondiale que celle du Royaume-Uni." },
      { id: 'nikkei', nom: 'Nikkei 225', sous: "225 grandes entreprises japonaises", unite: 'points', dec: 0, cours: 'japon', pourquoi: "La bourse de Tokyo monte souvent quand le yen baisse, car cela aide les exportateurs japonais." },
    ]],
    ['Crypto', [
      { id: 'bitcoin', nom: 'Bitcoin', sous: 'Coté jour et nuit, week-end compris', unite: '$', dec: 0, cours: 'sanctions', pourquoi: "Hors du contrôle des États et des banques, il sert à spéculer, mais aussi parfois à contourner des sanctions ou une monnaie qui s'effondre." },
    ]],
  ];
  const PERIODES = [['1 mois', 31], ['6 mois', 183], ['1 an', 366], ['5 ans', 1830]];
  const boite = document.getElementById('marches-corps');
  let data = null, ouvert = null, periode = 2, chargement = null;

  const nb = (v, d) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = v => (v > 0 ? '+' : v < 0 ? '−' : '') + nb(Math.abs(v), 2) + ' %';
  const sens = v => (v > 0 ? 'hausse' : v < 0 ? 'baisse' : 'stable');
  const fleche = v => (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '');
  const jour = (j, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(j * J).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' });
  const quand = ms => {
    const d = new Date(ms), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return (d.toDateString() === new Date().toDateString() ? 'aujourd’hui' : 'le ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })) + ' à ' + h;
  };
  // Certains cours n'ont qu'une clôture par jour, sans heure.
  const moment = c => (c.heure ? quand(c.heure) : 'clôture du ' + jour(c.jour, { day: 'numeric', month: 'long' }));
  const fourchette = p => `${nb(p[1], 2)} à ${nb(p[2], 2)} %`;
  const valeur = (l, v) => l.id === 'fed' ? nb(v, 2) + ' %' : `${nb(v, decDe(l))} ${uniteDe(l)}`;
  const decDe = l => (data.cours[l.id].etf ? 2 : l.dec);
  const uniteDe = l => (data.cours[l.id].etf ? '$' : l.unite);

  // Même forme pour tous : liste de [jour, valeur]. Le taux de la Fed avance par paliers (borne haute).
  function serie(l) {
    const c = data.cours[l.id];
    const tous = l.id === 'fed' ? [...c.s.map(p => [p[0], p[2]]), [c.vu, c.s.at(-1)[2]]] : c.s;
    const debut = tous.at(-1)[0] - PERIODES[periode][1];
    const pts = tous.filter(p => p[0] >= debut);
    const avant = tous.filter(p => p[0] < debut).at(-1);
    if (l.id === 'fed' && avant) pts.unshift([debut, avant[1]]);
    return pts;
  }

  function graphique(l) {
    const pts = serie(l), W = 340, H = 170, g = 8, d = 8, h = 12, b = 24;
    const boiteG = el('div', 'm-graph');
    if (pts.length < 2) { boiteG.append(el('p', 'm-note', 'Pas assez de points sur cette période.')); return boiteG; }
    const v = pts.map(p => p[1]);
    let min = Math.min(...v), max = Math.max(...v);
    const marge = (max - min) * 0.08 || Math.abs(max) * 0.05 || 1;
    const x0 = pts[0][0], x1 = pts.at(-1)[0];
    const X = j => g + (j - x0) / (x1 - x0) * (W - g - d), Y = y => h + (max + marge - y) / (max - min + 2 * marge) * (H - h - b);
    let trace = `M${X(pts[0][0]).toFixed(1)} ${Y(v[0]).toFixed(1)}`;
    for (const [j, y] of pts.slice(1)) trace += l.id === 'fed' ? `H${X(j).toFixed(1)}V${Y(y).toFixed(1)}` : `L${X(j).toFixed(1)} ${Y(y).toFixed(1)}`;
    const NS = 'http://www.w3.org/2000/svg';
    const n = (tag, a, t) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; };
    const evo = (v.at(-1) / v[0] - 1) * 100, dec = l.id === 'fed' ? 2 : decDe(l);
    const evoTexte = l.id === 'fed' ? `de ${nb(v[0], 2)} % à ${nb(v.at(-1), 2)} %` : pct(evo);
    const svg = n('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${l.nom} sur ${PERIODES[periode][0]} : ${evoTexte}, minimum ${nb(min, dec)}, maximum ${nb(max, dec)}` });
    for (const y of min === max ? [max] : [max, min]) {
      svg.append(n('line', { x1: g, x2: W - d, y1: Y(y), y2: Y(y), class: 'm-grille' }));
    }
    const fmt = x1 - x0 < 200 ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' };
    svg.append(n('text', { x: g, y: H - 6, class: 'm-axe' }, jour(x0, fmt)), n('text', { x: W - d, y: H - 6, class: 'm-axe', 'text-anchor': 'end' }, jour(x1, fmt)));
    svg.append(n('path', { d: trace, class: 'm-ligne' }));
    const curseur = n('g', { visibility: 'hidden' }), trait = n('line', { y1: h, y2: H - b, class: 'm-curseur' }), rond = n('circle', { r: 4.5, class: 'm-rond' });
    curseur.append(trait, rond);
    svg.append(curseur);
    const lecture = el('p', 'm-lecture');
    const repos = () => {
      curseur.setAttribute('visibility', 'hidden');
      lecture.textContent = l.id === 'fed' ? `Borne haute, ${evoTexte}` : `${evoTexte} sur ${PERIODES[periode][0]} · min. ${nb(min, dec)} · max. ${nb(max, dec)}`;
    };
    const viser = e => {
      const r = svg.getBoundingClientRect(), j = x0 + ((e.clientX - r.left) / r.width * W - g) / (W - g - d) * (x1 - x0);
      let p = pts[0], xj = null;
      if (l.id === 'fed') { xj = Math.round(Math.min(x1, Math.max(x0, j))); p = pts.filter(q => q[0] <= xj).at(-1); }
      else for (const q of pts) if (Math.abs(q[0] - j) < Math.abs(p[0] - j)) p = q;
      const cx = X(xj ?? p[0]);
      trait.setAttribute('x1', cx); trait.setAttribute('x2', cx);
      rond.setAttribute('cx', cx); rond.setAttribute('cy', Y(p[1]));
      curseur.setAttribute('visibility', 'visible');
      lecture.textContent = `${jour(xj ?? p[0])} : ${valeur(l, p[1])}`;
    };
    svg.addEventListener('pointerdown', viser);
    svg.addEventListener('pointermove', viser);
    for (const t of ['pointerleave', 'pointercancel']) svg.addEventListener(t, repos);
    repos();
    boiteG.append(lecture, svg);
    return boiteG;
  }

  function detail(l) {
    const c = data.cours[l.id], box = el('div', 'm-detail');
    box.id = 'm-detail-' + l.id;
    const choix = el('div', 'm-periodes');
    choix.setAttribute('role', 'group');
    choix.setAttribute('aria-label', 'Période');
    PERIODES.forEach(([nom], i) => {
      const b = el('button', null, nom);
      b.type = 'button';
      b.setAttribute('aria-pressed', i === periode);
      b.addEventListener('click', () => { periode = i; dessiner(); document.querySelector(`#m-detail-${l.id} .m-periodes button:nth-child(${i + 1})`).focus({ preventScroll: true }); });
      choix.append(b);
    });
    box.append(choix, graphique(l), el('p', 'm-pourquoi', l.pourquoi));
    if (l.id === 'fed') box.append(el('p', 'm-note', `Fourchette fixée par la Fed, vérifiée jusqu’au ${jour(c.vu)}. Source : ${c.src}.`));
    else {
      const t = l.tonne ? ` Soit environ ${nb(c.prix * l.tonne, 0)} $ la tonne.` : '';
      box.append(el('p', 'm-note', `${c.etf ? `Indice indisponible : valeur de l’${c.etf}, qui le suit de près. ` : ''}${c.heure ? 'Dernière cotation ' + quand(c.heure) : 'Dernière clôture le ' + jour(c.jour)}.${t} Source : Yahoo Finance.`));
    }
    const lien = (window.GEOPO_COURS || []).find(x => x.id === l.cours);
    if (lien) { const a = el('a', 'm-lien', '📚 ' + lien.titre); a.href = '#cours/' + lien.id; box.append(a); }
    return box;
  }

  function ligne(l) {
    const c = data.cours[l.id], bloc = el('div', 'm-item');
    const b = el('button', 'm-rang');
    b.type = 'button';
    const gauche = el('span', 'm-g'), droite = el('span', 'm-d');
    gauche.append(el('span', 'm-nom', l.nom), el('span', 'm-sous', c?.etf || l.sous));
    b.append(gauche, droite);
    bloc.append(b);
    if (!c) { b.disabled = true; droite.append(el('span', 'm-sous', 'Indisponible')); return bloc; }
    if (l.id === 'fed') {
      const [avant, p] = [c.s.at(-2), c.s.at(-1)], e = avant ? p[2] - avant[2] : 0;
      droite.append(el('span', 'm-prix', fourchette(p)));
      // Sans changement dans la période lue, on ne connaît pas la date de la dernière décision.
      if (avant) droite.append(el('span', 'm-var', `${fleche(e)}${e > 0 ? '+' : '−'}${nb(Math.abs(e), 2)} pt`), el('span', 'm-date', 'depuis le ' + jour(p[0])));
      else droite.append(el('span', 'm-date', 'au ' + jour(c.vu)));
    } else {
      const e = (c.prix / c.veille - 1) * 100;
      const prix = el('span', 'm-prix', nb(c.prix, decDe(l)) + ' ');
      prix.append(el('small', null, uniteDe(l)));
      droite.append(prix, el('span', 'm-var ' + sens(e), fleche(e) + pct(e)), el('span', 'm-date', moment(c)));
    }
    b.setAttribute('aria-expanded', ouvert === l.id);
    b.setAttribute('aria-controls', 'm-detail-' + l.id);
    b.addEventListener('click', () => { ouvert = ouvert === l.id ? null : l.id; dessiner(); document.getElementById('m-' + l.id).focus({ preventScroll: true }); });
    b.id = 'm-' + l.id;
    if (ouvert === l.id) bloc.append(detail(l));
    return bloc;
  }

  function dessiner() {
    boite.textContent = '';
    if (!data) return boite.append(el('p', 'base-intro', 'Impossible de charger les cours. Vérifie ta connexion puis rouvre cet onglet.'));
    boite.append(el('p', 'base-intro', `Variation depuis la clôture précédente. Relevé ${quand(data.maj)}, refait plusieurs fois par jour. Touche une ligne pour voir la courbe.`));
    for (const [titre, lignes] of LIGNES) {
      const s = el('section', 'm-groupe');
      s.append(el('h2', null, titre));
      const carte = el('div', 'm-carte');
      carte.append(...lignes.map(ligne));
      s.append(carte);
      boite.append(s);
    }
  }

  async function charger() {
    const essais = await Promise.allSettled(SOURCES.map(async u => {
      const r = await fetch(u, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }));
    const recu = essais.filter(e => e.status === 'fulfilled' && e.value?.cours).map(e => e.value).sort((a, b) => b.maj - a.maj)[0];
    if (recu && recu.maj === data?.maj) return; // rien de neuf : ne pas redessiner sous le doigt
    if (recu) data = recu;
    dessiner();
  }
  function afficher() {
    if (!data) boite.textContent = 'Chargement…';
    chargement ||= charger().finally(() => { chargement = null; });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !document.getElementById('marches').hidden) afficher(); });
  return { afficher };
})();
