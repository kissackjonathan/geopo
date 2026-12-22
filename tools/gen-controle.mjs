// Génère carte/zones.json : les zones de contrôle dessinées dans les pays divisés (textes et cadrages : carte/controle.js).
// Tracés approximatifs, relevés à la main ou repris des provinces de Natural Earth (domaine public).
// Préparation : dans /tmp/mapgen, `npm i polygon-clipping topojson-client topojson-server topojson-simplify` et télécharger
// adm1.geojson (ne_10m_admin_1_states_provinces) et disp.geojson (ne_10m_admin_0_disputed_areas).
// Usage : node tools/gen-controle.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire('/tmp/mapgen/package.json');
const pc = require('polygon-clipping');
const { feature } = require('topojson-client');
const { topology } = require('topojson-server');
const { presimplify, simplify } = require('topojson-simplify');
const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const monde = JSON.parse(fs.readFileSync(path.join(racine, 'carte/monde.json')));
const pays = Object.fromEntries(feature(monde.topo, monde.topo.objects.pays).features.map(f => [f.id, f.geometry]));
const lire = f => JSON.parse(fs.readFileSync('/tmp/mapgen/' + f)).features;
const adm1 = lire('adm1.geojson'), disp = lire('disp.geojson');

const multi = g => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
// Provinces d'un pays, par nom
const P = (a3, ...noms) => {
  const fs = adm1.filter(f => f.properties.adm0_a3 === a3 && (!noms.length || noms.includes(f.properties.name)));
  const vus = new Set(fs.map(f => f.properties.name));
  for (const n of noms) if (!vus.has(n)) throw new Error(`Province inconnue : ${a3} ${n}`);
  if (!fs.length) throw new Error('Aucune province : ' + a3);
  return pc.union(...fs.map(f => multi(f.geometry)));
};
const region = (a3, r) => pc.union(...adm1.filter(f => f.properties.adm0_a3 === a3 && f.properties.region === r).map(f => multi(f.geometry)));
const D = nom => {
  const fs = disp.filter(f => f.properties.NAME_LONG === nom || f.properties.BRK_NAME === nom);
  if (!fs.length) throw new Error('Zone inconnue : ' + nom);
  return pc.union(...fs.map(f => multi(f.geometry)));
};
const G = (...pts) => [[[...pts, pts[0]]]];
// Ville tenue au milieu d'une zone adverse
const V = (lon, lat, r = 0.2) => [[Array.from({ length: 17 }, (_, i) => [lon + r * Math.cos(i * Math.PI / 8) / Math.cos(lat * Math.PI / 180), lat + r * Math.sin(i * Math.PI / 8)])]];
const U = (...z) => pc.union(...z);

// Pour chaque pays : [groupe, tracé, 'i' si simple influence ou présence armée]. Le dernier dessiné l'emporte ;
// ce qui reste revient au groupe `defaut` de carte/controle.js.
const Z = {
  UKR: [['russie', U(D('Crimea'), P('UKR', "Luhans'k"), G([37.75, 50.08], [38.2, 50.05], [39.2, 49.9], [40.05, 49.6], [40.4, 49.25], [40.2, 48.85], [40.4, 48.3], [40, 47.7], [38.9, 47], [38.25, 46.9], [36.5, 46.3], [35, 45.8], [33.5, 45.5], [32.2, 45.6], [31.4, 46], [31.5, 46.55], [32.3, 46.52], [32.9, 46.68], [33.4, 46.85], [33.8, 47.2], [34.2, 47.5], [34.6, 47.4], [35.3, 47.35], [35.85, 47.55], [36.3, 47.7], [36.75, 47.9], [37.1, 48.2], [37.4, 48.4], [37.7, 48.55], [37.95, 48.75], [38.05, 49], [37.8, 49.3], [37.9, 49.7]))]],
  SYR: [
    ['kurdes_syr', U(G([40.2, 36.4], [40.2, 37.3], [42.6, 37.6], [42.6, 36.9], [41.4, 36.3]), G([38.1, 37.1], [38.7, 37.1], [38.7, 36.65], [38.15, 36.65])), 'i'],
    ['druzes', P('SYR', "As Suwayda'")],
    ['israel', U(D('Golan Heights'), P('SYR', 'UNDOF'), G([35.8, 33.45], [36.02, 33.42], [36.08, 33.2], [36, 32.72], [35.75, 32.7]))],
  ],
  YEM: [['houthis', G([42, 16.45], [43.2, 17.8], [44.5, 17.5], [45.4, 17.3], [45.6, 16.3], [45.1, 15.6], [45.35, 15.1], [45, 14.5], [44.9, 13.95], [44.2, 13.62], [44.15, 13.3], [43.8, 13.1], [43.6, 12.6], [43.2, 12.4], [42.4, 13.4])],
    ['gouv_yem', V(44.02, 13.58, 0.07)]],
  SDN: [
    ['fsr', U(P('SDN', 'Central Darfur', 'Southern Darfur', 'North Darfur', 'Western Darfur', 'Eastern Darfur'), G([26.5, 14.2], [27.9, 14], [28.7, 13.3], [28.8, 12.5], [29, 11.6], [29.4, 10.7], [29.6, 9.6], [27, 9.2], [26, 11]), G([33.9, 10.95], [34.6, 10.95], [34.6, 10.2], [33.9, 10.2]))],
    ['splmn', G([30.1, 11.5], [30.8, 11.6], [31.2, 11.1], [31, 10.4], [30.3, 10.3], [30.05, 10.8])],
    ['als', G([24, 13.4], [24.9, 13.7], [25.05, 13.3], [24.5, 12.8], [24, 12.9])],
    ['fas', G([22.4, 15.3], [23.2, 15.3], [23.2, 14.8], [22.4, 14.8])],
  ],
  SSD: [
    ['splmio', G([31.2, 9.1], [32.5, 9.3], [33.6, 8.8], [34.4, 8.5], [33.2, 7.5], [32, 7.2], [30.9, 7.8]), 'i'],
    ['nas', G([30.2, 4.9], [31, 5], [31.4, 4.3], [31, 3.5], [30, 3.6]), 'i'],
  ],
  COD: [
    ['frn', G([28.5, -0.7], [29.2, -0.6], [29.5, -1], [29.9, -1.35], [29.3, -1.66], [29.1, -1.95], [28.95, -2.2], [28.95, -2.45], [29.1, -2.8], [29.3, -2.9], [29.1, -3.1], [28.75, -3.15], [28.45, -2.85], [28.15, -2.35], [27.9, -1.85], [27.95, -1.3], [28.25, -0.9])],
    ['twirwaneho', G([28.45, -3.45], [28.95, -3.5], [28.95, -3.95], [28.5, -4]), 'i'],
    ['adf', G([29, 0.9], [29.8, 1.4], [30.1, 0.6], [29.6, 0.15], [29, 0.4]), 'i'],
    ['codeco', G([30.2, 2.4], [30.95, 2.4], [30.9, 1.6], [30.3, 1.4]), 'i'],
  ],
  SOM: [
    ['somaliland', P('SOL')],
    ['nordest', G([46.8, 7.8], [46.8, 9.3], [47.6, 9.9], [48.2, 10.3], [49.1, 10], [49.1, 7.8])],
    ['puntland', U(P('SOM', 'Bari', 'Nugaal'), G([47.4, 8.2], [50, 8.2], [49, 6.2], [47.6, 6.6], [46.9, 7.1]))],
    ['jubaland', P('SOM', 'Jubbada Hoose', 'Gedo')],
    ['shebab', U(P('SOM', 'Jubbada Dhexe'), G([41.8, 2.5], [42.2, 3.4], [44, 3.7], [45.3, 4.7], [46.4, 4.5], [46.3, 3.5], [45.2, 2.9], [44.4, 2.1], [43.6, 0.9], [42.2, 0.1], [41.7, 1.2]))],
    ['eis_som', G([49.5, 11.3], [50.6, 11.4], [50.6, 10.9], [49.5, 10.9]), 'i'],
    ['gouv_som', U(V(43.65, 3.11, 0.22), V(45.2, 4.73, 0.2))],
  ],
  LBY: [['haftar', P('LBY', 'Al Kufrah', 'Murzuq', 'Al Butnan', 'Ajdabiya', 'Al Qubbah', 'Al Jabal al Akhdar', 'Al Marj', 'Benghazi', 'Al Jufrah', 'Sabha', 'Wadi al Hayaa', "Ash Shati'", 'Ghat', 'Surt')]],
  MMR: [
    ['pdf', G([94.2, 25], [95.9, 25], [96, 22.8], [95.3, 21.9], [94.6, 21], [94.1, 21.3], [94, 22.5]), 'i'],
    ['chin', P('MMR', 'Chin')],
    ['arakan', U(P('MMR', 'Rakhine'), G([92.3, 20.9], [92.3, 22], [93.15, 22], [93.2, 21]))],
    ['junte', U(V(92.88, 20.15, 0.12), V(93.55, 19.42, 0.15), V(93.75, 18.85, 0.2))],
    ['kia', G([97.3, 24], [98, 24.05], [98.9, 25.8], [98.9, 27.6], [97.9, 27.2], [97.6, 26.2], [97, 25.9], [96.4, 26.3], [95.8, 25.6], [96.6, 25], [97, 24.7])],
    ['junte', U(V(97.4, 25.38, 0.25), V(97.23, 24.26, 0.12))],
    ['tnla', G([96.7, 23.4], [97.3, 24], [97.7, 23.8], [97.6, 23.1], [97.1, 22.75], [96.7, 22.95])],
    ['mndaa', G([97.75, 24.1], [98.9, 24.3], [99, 23.4], [98.5, 23.1], [97.95, 23.15], [97.7, 23.5])],
    ['wa', U(G([98.7, 23.3], [99.7, 23.3], [99.6, 22.1], [98.8, 22], [98.65, 22.7]), G([98.5, 19.9], [99.4, 20.35], [99.7, 20], [98.9, 19.4]))],
    ['karenni', P('MMR', 'Kayah'), 'i'],
    ['knu', P('MMR', 'Kayin'), 'i'],
  ],
  MLI: [
    ['jnim', U(G([-6.3, 15.4], [-4.5, 16.2], [-2.5, 16.2], [-0.8, 15.9], [-0.5, 14.8], [-2, 14], [-3.4, 13], [-4.6, 12.7], [-5.6, 13], [-6.5, 14]), G([-10.8, 15.6], [-8, 15.6], [-7.8, 14.2], [-10.8, 14])), 'i'],
    ['fla', P('MLI', 'Kidal'), 'i'],
    ['eis', G([0.6, 14.6], [1, 16], [1.8, 16.9], [3.6, 16.8], [4.4, 16.4], [4.2, 14.6]), 'i'],
    ['junte_mli', U(V(1.41, 18.44, 0.35), V(2.4, 15.92, 0.25), V(-0.04, 16.27, 0.3), V(-3, 16.77, 0.3))],
  ],
  BFA: [
    ['jnim', P('BFA', 'Soum', 'Loroum', 'Yatenga', 'Sourou', 'Kossi', 'Banwa', 'Bam', 'Namentenga', 'Sanmatenga', 'Komondjari', 'Gourma', 'Kompienga', 'Tapoa', 'Gnagna', 'Koulpélogo'), 'i'],
    ['eis', P('BFA', 'Oudalan', 'Séno', 'Yagha'), 'i'],
  ],
  NER: [
    ['eis', G([0.1, 15.1], [1, 15.1], [3.6, 15.8], [4.2, 16.4], [4.6, 15.2], [3, 14.3], [1.6, 14.2], [0.1, 14.4]), 'i'],
    ['jnim', G([0.2, 14.2], [1.5, 13.9], [2.2, 12.9], [2.5, 11.8], [1, 12.6]), 'i'],
    ['iswap', G([12.4, 14], [13.7, 14.5], [13.8, 13.5], [13, 13.2], [12.4, 13]), 'i'],
  ],
  NGA: [
    ['bandits', U(P('NGA', 'Zamfara'), G([6.2, 13.1], [7.8, 13], [7.8, 11.4], [7.3, 10.4], [6.2, 9.9], [5.4, 10.6], [5.6, 11.6])), 'i'],
    ['lakurawa', G([3.6, 12.9], [4, 13.8], [5.2, 13.9], [5.1, 12.9], [4.2, 12.2]), 'i'],
    ['iswap', U(G([12.2, 13], [13, 13.9], [14.4, 13.3], [14.6, 12.3], [13.5, 12.05], [12.4, 12.3]), G([12.1, 11.8], [13, 11.55], [13.2, 11.2], [12.3, 11.1])), 'i'],
    ['bokoharam', G([13.4, 11.6], [14.7, 11.5], [14, 10.8], [13.4, 10.9]), 'i'],
  ],
  ETH: [
    ['fano', P('ETH', 'Amhara'), 'i'],
    ['tplf', P('ETH', 'Tigray'), 'i'],
    ['ola', U(G([34.3, 9.7], [36.5, 9.9], [37.6, 9.8], [37, 8.6], [35.2, 8.3]), G([38.2, 5.9], [39.3, 5.8], [39.2, 4.4], [37.9, 4.6])), 'i'],
  ],
  PSE: [
    ['hamas', G([34, 31.2], [34, 31.7], [34.7, 31.7], [34.7, 31.2])],
    ['israel', G([34.507, 31.7], [34.7, 31.7], [34.7, 31.15], [34.1, 31.15], [34.235, 31.29], [34.29, 31.34], [34.355, 31.41], [34.42, 31.475], [34.47, 31.54])],
    ['israel', U(G([35.42, 32.45], [35.7, 32.45], [35.7, 31.4], [35.25, 31.3], [35.27, 31.6], [35.36, 31.9]), G([35.17, 31.7], [35.45, 31.7], [35.45, 31.87], [35.17, 31.87]), G([34.9, 31.3], [35.3, 31.3], [35.2, 31.42], [35, 31.45])), 'i'],
  ],
  LBN: [
    ['hezbollah', U(G([35.95, 34.55], [36.7, 34.6], [36.65, 34.05], [36.1, 33.75], [35.9, 33.85]), G([35.15, 33.5], [35.6, 33.6], [35.7, 33.35], [35, 33.05]), V(35.51, 33.85, 0.035)), 'i'],
    ['israel', G([35, 33], [35.15, 33.17], [35.3, 33.17], [35.42, 33.22], [35.5, 33.31], [35.6, 33.36], [35.68, 33.36], [35.72, 33.3], [35.6, 33])],
  ],
  CYP: [
    ['rtcn', P('CYN')],
    ['onu', D('Cyprus U.N. Buffer Zone')],
    ['bases_gb', U(G([32.83, 34.66], [33.03, 34.66], [33.03, 34.5], [32.83, 34.5]), G([33.66, 35.06], [33.86, 35.06], [33.86, 34.9], [33.66, 34.96]))],
  ],
  GEO: [
    ['abkhazie', P('GEO', 'Abkhazia')],
    ['ossetie', G([43.45, 42.62], [44, 42.72], [44.45, 42.62], [44.62, 42.35], [44.3, 42.05], [43.9, 42.1], [43.55, 42.25])],
  ],
  MDA: [
    ['transnistrie', U(D('Transnistria'), P('MDA', 'Bender'))],
    ['gagaouzie', P('MDA', 'Comrat')],
  ],
  MAR: [['polisario', pc.intersection(P('SAH'), G([-8.4, 28], [-9.6, 27.3], [-10.5, 26.6], [-11.3, 26], [-11.9, 25.3], [-12.5, 24.3], [-13, 23.1], [-13.6, 22.1], [-15.5, 21.45], [-17.2, 21.42], [-17.2, 20.6], [-8, 20.6]))]],
  HTI: [
    ['grangrif', G([-72.85, 19.35], [-72.2, 19.3], [-72.1, 18.95], [-72.6, 18.9], [-72.85, 19]), 'i'],
    ['vivansanm', G([-72.65, 18.8], [-72.3, 18.95], [-71.95, 18.9], [-71.95, 18.5], [-72.3, 18.42], [-72.65, 18.45])],
  ],
  IRQ: [['pdk', P('IRQ', 'Dihok', 'Arbil')], ['upk', P('IRQ', 'As-Sulaymaniyah')]],
  BIH: [
    ['rs', region('BIH', 'Repuplika Srpska')],
    ['brcko', P('BIH', 'Brčko Distrikt')],
  ],
  COL: [
    ['emc', U(P('COL', 'Cauca', 'Guaviare', 'Vaupés'), G([-79.2, 2.8], [-77.6, 2.3], [-77.4, 1.4], [-79.2, 1.2]), G([-74.2, 3], [-71, 3.2], [-71, 2], [-74, 2])), 'i'],
    ['calarca', G([-75.8, 2.2], [-74.6, 3], [-73.5, 2.4], [-73.6, 0.8], [-75, 0.6], [-75.9, 1.4]), 'i'],
    ['golfo', U(P('COL', 'Córdoba', 'Sucre'), G([-77.9, 8.8], [-76.4, 8.8], [-75, 8.2], [-74, 8.6], [-74, 7.2], [-75.4, 7], [-77.9, 6.8])), 'i'],
    ['eln', U(P('COL', 'Arauca'), G([-73.4, 9.4], [-72.6, 9.4], [-72.3, 8.2], [-73, 7.9], [-73.4, 8.3]), G([-77.7, 5.6], [-76.4, 5.8], [-76.3, 4.4], [-77.7, 4.3])), 'i'],
  ],
};

// Textes de l'app : on y lit seulement le cadrage de chaque pays
const w = {};
new Function('window', fs.readFileSync(path.join(racine, 'carte/controle.js'), 'utf8'))(w);

// Point d'étiquette : l'endroit du tracé le plus éloigné de ses bords
const dedans = (p, x, y) => p.reduce((d, r) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; }, false);
const bord = (p, x, y) => { let m = Infinity; for (const r of p) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [ax, ay] = r[j], dx = r[i][0] - ax, dy = r[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy)); } return m; };
function etiquette(m, cadre) {
  if (cadre) { const [o, s, e, n] = cadre, c = pc.intersection(m, G([o, s], [e, s], [e, n], [o, n])); if (c.length) m = c; }
  const p = m.map(p => [aire([p]), p]).sort((a, b) => b[0] - a[0])[0][1];
  const xs = p[0].map(q => q[0]), ys = p[0].map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(...xs) - x0, dy = Math.max(...ys) - y0;
  let best = [-1, 0, 0];
  for (let i = 1; i < 40; i++) for (let j = 1; j < 40; j++) { const x = x0 + dx * i / 40, y = y0 + dy * j / 40; if (dedans(p, x, y)) { const d = bord(p, x, y); if (d > best[0]) best = [d, x, y]; } }
  return best.slice(1).map(v => +v.toFixed(2));
}

const sortie = {};
// Arrondi : la bibliothèque de découpage échoue sur des points presque confondus.
const net = m => m.map(p => p.map(r => r.map(([x, y]) => [+x.toFixed(4), +y.toFixed(4)])));
const rad = Math.PI / 180;
// Aire sur la sphère, en km²
const aire = m => { let s = 0; for (const p of m) for (const [i, r] of p.entries()) { let a = 0; for (let k = 0; k < r.length - 1; k++) a += (r[k + 1][0] - r[k][0]) * rad * (Math.sin(r[k][1] * rad) + Math.sin(r[k + 1][1] * rad)) / 2; s += (i ? -1 : 1) * Math.abs(a) * 6371 ** 2; } return s; };
for (const [id, zones] of Object.entries(Z)) {
  if (!pays[id]) throw new Error('Pays absent de monde.json : ' + id);
  const contour = net(multi(pays[id]));
  // Chaque zone est retirée de celles qui la précèdent, pour que le toucher et la légende tombent sur un seul groupe.
  let coupees = zones.map(([g, m, mode]) => [g, net(pc.intersection(net(m), contour)), mode]);
  coupees = coupees.map(([g, m, mode], i) => { const apres = coupees.slice(i + 1).map(z => z[1]).filter(z => z.length); return [g, apres.length ? net(pc.difference(m, ...apres)) : m, mode]; });
  const total = aire(contour), tol = Math.min(0.02, Math.sqrt(total) / 60000);
  const cadre = w.GEOPO_CONTROLE.pays[id].cadre, reste = pc.difference(contour, ...coupees.map(z => z[1]));
  const z = coupees.map(([g, m, mode]) => {
    if (!m.length) throw new Error(`Zone vide : ${id} ${g}`);
    console.log(id, g, Math.round(aire(m)) + ' km²', (100 * aire(m) / total).toFixed(1) + ' %');
    let t = presimplify(topology({ z: { type: 'MultiPolygon', coordinates: m } }));
    t = simplify(t, tol * tol);
    const f = feature(t, t.objects.z).geometry;
    // Lamelles laissées par le découpage : invisibles, on les jette.
    const c = multi(f).filter((p, _, tous) => aire([p]) > 0.004 * aire(tous)).map(p => p.map(r => r.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)])));
    return { g, i: mode === 'i' ? 1 : undefined, at: etiquette(m, cadre), c };
  });
  // at : étiquette du groupe par défaut, qui occupe ce qui reste du pays
  sortie[id] = { at: etiquette(reste, cadre), z };
}
fs.writeFileSync(path.join(racine, 'carte/zones.json'), JSON.stringify(sortie));
console.log(fs.statSync(path.join(racine, 'carte/zones.json')).size / 1024, 'Ko');
