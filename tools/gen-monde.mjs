// Génère carte/monde.json (frontières) et carte/vendor.js (d3 + topojson réunis).
// Préparation : dans /tmp/mapgen, `npm i d3-geo@3 d3-zoom@3 d3-selection@3 topojson-client@3 topojson-server@3 topojson-simplify@3 world-countries esbuild`
// et télécharger ne_10m_admin_0_countries_fra.geojson (Natural Earth, vue officielle française, domaine public).
// Usage : node tools/gen-monde.mjs
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const require = createRequire('/tmp/mapgen/package.json');
const { topology } = require('topojson-server');
const { presimplify, simplify } = require('topojson-simplify');
const { quantize } = require('topojson-client');
const world = require('world-countries');
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'carte');

const src = JSON.parse(fs.readFileSync('/tmp/mapgen/ne_10m_admin_0_countries_fra.geojson'));
// Bases, récifs et îlots sans fiche propre : on les laisse de côté ou on les rattache.
const SKIP = new Set(['ESB', 'WSB', 'USG', 'SCR', 'PGA', 'BRI', 'CLP', 'ATC', 'CSI', 'IOA', 'UMI', 'HMD']);
const FIX = { KOS: 'XKX', PSX: 'PSE', SDS: 'SSD', ALD: 'ALA', BRT: 'BRT' };
const noms = new Intl.DisplayNames(['fr'], { type: 'region' });
const NOM = { COD: 'RD Congo', COG: 'Congo-Brazzaville', MMR: 'Birmanie (Myanmar)', PSE: 'Palestine', HKG: 'Hong Kong', MAC: 'Macao', BRT: 'Bir Tawil (non revendiqué)', CIV: "Côte d'Ivoire", XKX: 'Kosovo', TUR: 'Turquie', CZE: 'Tchéquie', FSM: 'Micronésie', VAT: 'Vatican', TLS: 'Timor oriental' };

const infos = {};
const features = src.features.filter(f => !SKIP.has(f.properties.ADM0_A3)).map(f => {
  const a3 = f.properties.ADM0_A3;
  const id = FIX[a3] || a3;
  const w = world.find(c => c.cca3 === (id === 'XKX' ? 'UNK' : id));
  const a2 = id === 'XKX' ? 'XK' : w?.cca2;
  infos[id] = {
    n: NOM[id] || (a2 && noms.of(a2)) || f.properties.NAME_FR,
    a2: a2 || null,
    s: w?.area > 0 ? w.area : null,
    c: f.properties.CONTINENT,
    // Point d'étiquette fourni par Natural Earth
    p: [+(+f.properties.LABEL_X).toFixed(2), +(+f.properties.LABEL_Y).toFixed(2)],
    r: +f.properties.LABELRANK,
    souv: w ? !!(w.independent || w.unMember || ['XKX', 'PSE', 'TWN', 'VAT'].includes(id)) : false,
  };
  return { type: 'Feature', id, properties: {}, geometry: f.geometry };
});

// Les petites îles alourdissent le fichier : on garde toujours le plus grand polygone de chaque pays,
// puis seulement ceux qui se voient à l'échelle de l'app.
const aire = ring => { let a = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]; return Math.abs(a / 2); };
for (const f of features) {
  if (f.geometry.type !== 'MultiPolygon') continue;
  const ps = f.geometry.coordinates.map(p => [aire(p[0]), p]).sort((x, y) => y[0] - x[0]);
  f.geometry.coordinates = ps.filter(([a], i) => i === 0 || a > 0.03 || (i < 6 && ps[0][0] < 0.5 && a > 0.0005)).map(x => x[1]);
}
let t = presimplify(topology({ pays: { type: 'FeatureCollection', features } }, 1e6));
t = quantize(simplify(t, +process.env.SEUIL || 0.003), 2e4);
fs.writeFileSync(path.join(out, 'monde.json'), JSON.stringify({ topo: t, infos }));

fs.writeFileSync('/tmp/mapgen/entry.js', `
export { geoNaturalEarth1, geoPath, geoGraticule10, geoCentroid, geoContains } from 'd3-geo';
export { zoom, zoomIdentity } from 'd3-zoom';
export { select } from 'd3-selection';
export { feature } from 'topojson-client';`);
require('esbuild').buildSync({ entryPoints: ['/tmp/mapgen/entry.js'], bundle: true, minify: true, format: 'iife', globalName: 'geo', outfile: path.join(out, 'vendor.js'), target: 'es2020', legalComments: 'none', banner: { js: '/* d3-geo, d3-zoom, d3-selection (Mike Bostock) et topojson-client, licence ISC. Généré par tools/gen-monde.mjs */' } });
for (const f of ['monde.json', 'vendor.js']) console.log(f, (fs.statSync(path.join(out, f)).size / 1024).toFixed(0), 'Ko');
console.log(Object.keys(infos).length, 'territoires');
