// Génère les cartes SVG des cours (d3-geo + world-atlas). Usage : npm i world-atlas@2 d3-geo@3 topojson-client@3 dans /tmp/mapgen, puis node tools/gen-cartes.mjs cours/img
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/tmp/mapgen/package.json');
const d3 = require('d3-geo');
const topo = require('topojson-client');
const load = r => { const t = JSON.parse(fs.readFileSync(`/tmp/mapgen/node_modules/world-atlas/land-${r}.json`)); return topo.feature(t, t.objects.land); };
const L = { '110m': load('110m'), '50m': load('50m'), '10m': load('10m') };
const C = {};
const countries = r => { if (!C[r]) { const t = JSON.parse(fs.readFileSync(`/tmp/mapgen/node_modules/world-atlas/countries-${r}.json`)); C[r] = topo.feature(t, t.objects.countries).features; } return C[r]; };
const out = process.argv[2];
const set = process.argv[3] || 'mers';
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;');

function map({ name, res, w, h, proj, bbox, markers = [], lines = [], title, labels = [], k = 1, fills = [], polys = [], legend = [], lk, lpos = 'bl', fit, landbox }) {
  let p;
  if (bbox) {
    const [x0,y0,x1,y1] = bbox;
    const poly = { type:'MultiPoint', coordinates:[[x0,y0],[x1,y1]] };
    p = d3.geoMercator().fitExtent([[0,0],[w,h]], poly);
  } else if (fit) { p = proj.fitExtent([[0,0],[w,h]], fit); p.clipExtent([[-5,-5],[w+5,h+5]]); } else { p = proj.fitExtent([[6,6],[w-6,h-6]], { type:'Sphere' }); }
  const path = d3.geoPath(p).digits(1);
  // clip land to viewport by clipExtent
  if (bbox) p.clipExtent([[-5,-5],[w+5,h+5]]);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}" font-family="-apple-system,Helvetica,Arial,sans-serif">`;
  s += `<defs><marker id="ar" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>`;
  s += `<rect width="${w}" height="${h}" fill="#0e2a47"/>`;
  if (!bbox) { s += `<path d="${d3.geoPath(p)(d3.geoGraticule10())}" fill="none" stroke="#1d4268" stroke-width="0.5"/>`; }
  let land = L[res];
  if (bbox||landbox) { const [x0,y0,x1,y1]=bbox||landbox; const all = (land.features||[land]).flatMap(f => f.geometry.type==="Polygon"?[f.geometry.coordinates]:f.geometry.coordinates); const polys = all.filter(pc => { let a=1e9,b=1e9,c=-1e9,d=-1e9; for (const [x,y] of pc[0]) { if(x<a)a=x; if(x>c)c=x; if(y<b)b=y; if(y>d)d=y; } return !(c < x0-1 || a > x1+1 || d < y0-1 || b > y1+1); }); land = {type:'MultiPolygon', coordinates: polys}; }
  s += `<path d="${path(land)}" fill="#2b3a4f" stroke="#4d6280" stroke-width="0.5"/>`;
  if (fills.length) {
    const fs_ = countries(res);
    for (const f of fills) for (const id of f.ids) { const ft = fs_.find(x => x.id === id || (x.properties && x.properties.name === id)); if (!ft) { console.warn('pays absent', id); continue; } s += `<path d="${path(ft)}" fill="${f.color}" fill-opacity="${f.op||0.85}" stroke="${f.stroke||'#0e2a47'}" stroke-width="${f.sw||0.6}"/>`; }
  }
  if (polys.length) {
    s += `<clipPath id="landclip-${name}"><path d="${path(land)}"/></clipPath>`;
    for (const pl of polys) { s += `<path d="${path({type:'Polygon', coordinates:[pl.coords]})}" fill="${pl.color}" fill-opacity="${pl.op||0.85}" clip-path="url(#landclip-${name})"/>`; }
  }
  for (const l of lines) {
    const d = path({ type:'LineString', coordinates:l.coords });
    s += `<path d="${d}" fill="none" stroke="${l.color||'#f5b942'}" stroke-width="${(l.width||1.6)*k}" ${l.dash?`stroke-dasharray="${l.dash.split(' ').map(x=>x*k).join(' ')}"`:''} stroke-linecap="round" opacity="${l.op||0.95}" ${l.arrow?'marker-end="url(#ar)"':''}/>`;
    if (l.label) { const [x,y] = p(l.labelAt); s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${l.color||'#f5b942'}" font-size="${(l.fs||10)*k}" font-style="italic">${esc(l.label)}</text>`; }
  }
  for (const t of labels) { const [x,y] = p(t.at); s += `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${t.color||'#8fb3d9'}" font-size="${(t.fs||11)*k}" text-anchor="middle" font-style="italic" letter-spacing="1">${esc(t.text)}</text>`; }
  for (const m of markers) {
    const [x,y] = p(m.at);
    const c = m.color || '#ff5a5f';
    s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(m.r||4)*k}" fill="${c}" fill-opacity="${m.op||1}" stroke="#fff" stroke-width="1"/>`;
    const dx = (m.dx ?? 6)*k, dy = (m.dy ?? 4)*k;
    s += `<text x="${(x+dx).toFixed(1)}" y="${(y+dy).toFixed(1)}" fill="#fff" font-size="${(m.fs||11)*k}" font-weight="600" text-anchor="${m.anchor||'start'}" paint-order="stroke" stroke="#0e2a47" stroke-width="${3*k}">${esc(m.label)}</text>`;
  }
  if (legend.length) {
    const q = lk || k, lh = 18*q, lw = Math.max(...legend.map(l => l.text.length))*6.2*q + 34*q, x0 = 10, y0 = lpos === 'tl' ? 22 : h - legend.length*lh - 16;
    s += `<rect x="${x0}" y="${y0-6}" width="${lw}" height="${legend.length*lh+12}" rx="6" fill="#0e2a47" fill-opacity="0.85" stroke="#4d6280"/>`;
    legend.forEach((l, i) => { const y = y0 + i*lh; s += `<rect x="${x0+8}" y="${y+2}" width="${12*q}" height="${10*q}" fill="${l.color}"/><text x="${x0+14+12*q}" y="${y+10*q}" fill="#fff" font-size="${11*q}">${esc(l.text)}</text>`; });
  }
  s += `</svg>`;
  fs.writeFileSync(`${out}/${name}.svg`, s);
}

const R='#ff5a5f', Y='#f5b942', B='#5ec2ff', G='#7ddc8a';
if (set === 'mers') {
map({ name:'monde-detroits', res:'110m', w:1000, h:520, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les grands détroits et canaux du monde', k:1.7,
  markers:[
    {at:[56.25,26.57],label:'Ormuz',dy:-6},
    {at:[43.33,12.58],label:'Bab el-Mandeb',dy:14,dx:4},
    {at:[32.33,30.6],label:'Suez',anchor:'end',dx:-6,dy:-4},
    {at:[29.07,41.12],label:'Bosphore',dy:-6,anchor:'end',dx:-4},
    {at:[101.3,2.5],label:'Malacca',anchor:'end',dx:-6,dy:12},
    {at:[119.5,24.5],label:'Taïwan',dy:-4},
    {at:[-79.7,9.1],label:'Panama',anchor:'end',dx:-6},
    {at:[-5.6,35.95],label:'Gibraltar',anchor:'end',dx:-6,dy:10},
    {at:[12.7,55.8],label:'Détroits danois',dy:-6},
    {at:[1.5,51],label:'Pas de Calais',anchor:'end',dx:-6,dy:-4,color:Y,r:3},
    {at:[18.47,-34.35],label:'Cap de Bonne-Espérance',color:Y,dy:14},
    {at:[-169,65.8],label:'Béring',color:B,dy:-6},
    {at:[115.8,-8.5],label:'Lombok',color:Y,r:3,dy:12},
    {at:[105.8,-6],label:'Sonde',color:Y,r:3,anchor:'end',dx:-6,dy:12},
    {at:[-65,-55.5],label:'Cap Horn / Magellan',color:Y,dy:14}
  ]});

map({ name:'moyen-orient-routes', res:'50m', w:900, h:700, bbox:[29,10,62,32.5], title:'Suez, mer Rouge, Golfe : le système des détroits du Moyen-Orient', k:1.9,
  lines:[
    {coords:[[49.68,25.94],[45,25],[41,24.6],[38.06,24.09]], color:G, width:2.2, dash:'5 3', label:'Oléoduc Est-Ouest (Petroline)', labelAt:[40.5,25.6], fs:12},
    {coords:[[53.6,23.9],[55,24.4],[56.33,25.12]], color:G, width:2.2, dash:'5 3', label:'Habshan–Fujaïrah', labelAt:[51.2,22.9], fs:12},
    {coords:[[32.5,29.6],[29.9,31.2]], color:G, width:2.2, dash:'5 3', label:'SUMED', labelAt:[29.2,29.5], fs:12},
    {coords:[[32.34,31.26],[32.56,29.95]], color:Y, width:3}
  ],
  labels:[{text:'MER ROUGE',at:[38.6,20]},{text:'GOLFE D\'ADEN',at:[49,12.3]},{text:'MÉDITERRANÉE',at:[34.2,32.1]}],
  markers:[
    {at:[56.25,26.57],label:'Ormuz',dy:-8},
    {at:[43.33,12.58],label:'Bab el-Mandeb',anchor:'end',dx:-6,dy:14},
    {at:[32.45,30.6],label:'Canal de Suez',dx:8,dy:-2},
    {at:[38.06,24.09],label:'Yanbu',color:Y,r:3.5,anchor:'end',dx:-6},
    {at:[56.33,25.12],label:'Fujaïrah',color:Y,r:3.5,dy:12},
    {at:[50.16,26.64],label:'Ras Tanura',color:Y,r:3.5,anchor:'end',dx:-6,dy:-2},
    {at:[50.32,29.25],label:'Kharg',color:Y,r:3.5,dy:-4},
    {at:[42.95,14.8],label:'Hodeïda',color:Y,r:3.5,anchor:'end',dx:-6},
    {at:[43.15,11.6],label:'Djibouti',color:B,r:3.5,dy:14,dx:-2},
    {at:[45.03,12.8],label:'Aden',color:Y,r:3.5,dy:12},
    {at:[56.27,27.18],label:'Bandar Abbas',color:Y,r:3.5,dy:-8,dx:-12,anchor:'end'},
    {at:[57.77,25.64],label:'Jask',color:Y,r:3.5,dy:-4}
  ]});

map({ name:'ormuz-zoom', res:'10m', w:900, h:640, bbox:[54.2,24.6,58.4,27.6], title:'Le détroit d\'Ormuz en détail', k:1.8,
  lines:[
    {coords:[[55.3,26.2],[56.1,26.55],[56.55,26.45],[56.75,26.15],[57.3,25.75]], color:B, width:2, dash:'6 4', label:'Rail de navigation (indicatif)', labelAt:[56.8,25.8], fs:12},
    {coords:[[55.9,26.95],[56.25,26.95],[56.6,26.7],[57,26.4]], color:R, width:2, dash:'2 4', label:'Chenal iranien au nord de Larak (2026)', labelAt:[55.75,27.45], fs:12}
  ],
  labels:[{text:'GOLFE PERSIQUE',at:[54.85,25.4],fs:13},{text:'MER D\'OMAN',at:[57.7,25.05],fs:13},{text:'IRAN',at:[57.8,27.2],fs:16,color:'#c9d6e6'},{text:'ÉMIRATS',at:[55.2,24.85],fs:14,color:'#c9d6e6'},{text:'OMAN (Musandam)',at:[56.15,25.85],fs:12,color:'#c9d6e6'}],
  markers:[
    {at:[55.03,25.87],label:'Abou Moussa',color:Y,dx:-8,anchor:'end'},
    {at:[55.3,26.27],label:'Grande Tomb',color:Y,dy:-6,anchor:'end',dx:-6},
    {at:[55.15,26.23],label:'Petite Tomb',color:Y,r:3,dy:14,anchor:'end',dx:-6},
    {at:[56.36,26.86],label:'Larak',color:Y,dy:-6},
    {at:[56.0,26.75],label:'Qeshm',color:Y,r:3,anchor:'end',dx:-6,dy:-6},
    {at:[56.46,27.06],label:'Hormuz (île)',color:Y,r:3,dy:-6},
    {at:[56.27,27.18],label:'Bandar Abbas',color:R,anchor:'end',dx:-6,dy:-4},
    {at:[56.33,25.12],label:'Fujaïrah',color:G},
    {at:[56.25,26.2],label:'Khasab',color:B,r:3,dx:6,dy:14}
  ]});

map({ name:'mer-de-chine', res:'50m', w:820, h:900, bbox:[99,-2,127,25], title:'La mer de Chine méridionale', k:1.8,
  lines:[
    {coords:[[108.2,18],[109.6,15.5],[110,12],[109.3,8.5],[109.3,6],[110.5,4],[112.4,3.6],[114.2,4.6],[115.9,6.9],[117.6,9.3],[118.6,11.8],[119.1,14.2],[119.4,16.6],[119.5,18.9],[121.2,21.2]], color:R, width:2.4, dash:'14 10', label:'Ligne en neuf traits', labelAt:[113.3,20.4], fs:12}
  ],
  labels:[{text:'MER DE CHINE MÉRIDIONALE',at:[113.2,13.6],fs:14},{text:'CHINE',at:[112,23.5],fs:16,color:'#c9d6e6'},{text:'VIETNAM',at:[105.6,16.2],fs:13,color:'#c9d6e6'},{text:'PHILIPPINES',at:[123.6,12.3],fs:13,color:'#c9d6e6'},{text:'MALAISIE',at:[114.8,2.2],fs:13,color:'#c9d6e6'},{text:'INDONÉSIE',at:[109.8,-0.8],fs:13,color:'#c9d6e6'}],
  markers:[
    {at:[112,16.5],label:'Paracels',color:Y,dy:-6},
    {at:[113.2,11.3],label:'Îles Spratleys',color:Y,dy:-8,anchor:'middle',dx:0},
    {at:[117.76,15.15],label:'Scarborough',color:R,dy:-6},
    {at:[115.87,9.75],label:'Second Thomas (Ayungin)',color:R,dy:14,dx:-4},
    {at:[115.53,9.9],label:'Mischief',color:R,r:3,anchor:'end',dx:-6,dy:-6},
    {at:[112.89,9.55],label:'Fiery Cross',color:R,r:3,anchor:'end',dx:-6,dy:12},
    {at:[109.5,18.25],label:'Sanya (base de sous-marins)',color:B,dy:-6,dx:6},
    {at:[121,20.5],label:'Détroit de Luçon',color:B,dy:-6},
    {at:[119.5,24.3],label:'Détroit de Taïwan',color:B,anchor:'end',dx:-6},
    {at:[108.2,4],label:'Natuna',color:Y,r:3,anchor:'end',dx:-6},
    {at:[101.3,2.5],label:'Malacca',color:B,dy:14},
    {at:[103.82,1.28],label:'Singapour',color:B,r:3,dy:14,dx:-4}
  ]});
}

if (set === 'petrole') {
  const res = [
    ['Venezuela 304',[-66,7.5],304,{anchor:'end',dx:-10}],
    ['Golfe persique ≈ 860',[50,27],861,{dy:-26,anchor:'middle',dx:0}],
    ['Canada 170',[-113,56],170,{dy:-14}],
    ['États-Unis 74',[-99,33],74,{}],
    ['Russie 80*',[72,61],80,{}],
    ['Libye 48',[17,27],48,{anchor:'end',dx:-10,dy:-4}],
    ['Nigeria 37',[6,6],37,{anchor:'end',dx:-10}],
    ['Kazakhstan 30',[64,47],30,{dy:-8}],
    ['Chine 26',[103,37],26,{}],
    ['Brésil 13',[-42,-22.5],13,{}],
    ['Guyana ≈ 11',[-58.5,6.5],11,{dy:14}],
  ];
  map({ name:'petrole-reserves', res:'110m', w:1000, h:520, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Où se trouvent les réserves de pétrole', k:1.6,
    markers: res.map(([label,at,v,o]) => ({ label, at, r: Math.sqrt(v)*0.75, color:'#f5b942', op:0.55, fs:10, ...o })) });

  map({ name:'petrole-russie', res:'50m', w:1000, h:620, bbox:[8,32,146,71], title:'Les routes d\'exportation du pétrole russe', k:1.7,
    lines:[
      {coords:[[52.3,54.9],[40,53.5],[30,52.5],[23.5,52.2],[14.4,52.5]], color:Y, width:2.2, label:'Oléoduc Droujba', labelAt:[33,50.3], fs:10},
      {coords:[[30,52.5],[24,49],[19,47.5]], color:Y, width:2.2, label:'(sud)', labelAt:[14,46], fs:10},
      {coords:[[97.9,55.9],[112,57],[124,54],[131,47.5],[133,42.75]], color:Y, width:2.2, label:'ESPO', labelAt:[110,60], fs:10},
      {coords:[[124,54],[125,46.6]], color:Y, width:2.2, label:'vers Daqing', labelAt:[113,47.5], fs:10},
      {coords:[[53.4,46.1],[50,46.5],[47,45.5],[44,45.2],[41,45],[37.8,44.7]], color:G, width:2.4, label:'CPC (pétrole kazakh)', labelAt:[44,41.5], fs:10},
      {coords:[[28.5,59.9],[22,58.5],[18,56],[13,55.2],[11,56.5],[9,57.5]], color:R, width:2, dash:'4 3', arrow:true, label:'Flotte fantôme (Baltique → Danemark)', labelAt:[8.5,62.5], fs:10},
      {coords:[[37.8,44.7],[32,43],[29.1,41.1]], color:R, width:2, dash:'4 3', arrow:true, label:'→ Bosphore', labelAt:[22,39], fs:10}
    ],
    labels:[{text:'RUSSIE',at:[90,64],fs:16,color:'#c9d6e6'},{text:'CHINE',at:[105,36],fs:14,color:'#c9d6e6'},{text:'KAZAKHSTAN',at:[67,48],fs:11,color:'#c9d6e6'}],
    markers:[
      {at:[28.6,60.35],label:'Primorsk',dy:-6},
      {at:[28.4,59.7],label:'Oust-Louga',dy:14,r:3},
      {at:[37.8,44.7],label:'Novorossiïsk',dx:8,dy:-4},
      {at:[132.9,42.75],label:'Kozmino',anchor:'end',dx:-8},
      {at:[33.1,69],label:'Mourmansk',color:B,r:3},
      {at:[97.9,55.9],label:'Taïchet',color:Y,r:3,dy:14},
      {at:[52.3,54.9],label:'Almetievsk',color:Y,r:3,dy:-6},
      {at:[53.4,46.1],label:'Tengiz',color:G,r:3,dy:14}
    ]});
}
if (set === 'theories') {
map({ name:'grece-431', res:'10m', w:900, h:700, bbox:[12.5,35.2,29.5,42.2], title:'Le monde grec au début de la guerre du Péloponnèse (431 av. J.-C.)', k:1.8,
  labels:[{text:'MER ÉGÉE',at:[25,38.6],fs:13},{text:'MER IONIENNE',at:[18,37.6],fs:13},{text:'PERSE',at:[28.6,39.6],fs:13,color:'#c9d6e6'},{text:'MACÉDOINE',at:[22.4,41.2],fs:12,color:'#c9d6e6'}],
  markers:[
    {at:[23.73,37.98],label:'Athènes',color:B,dy:14},
    {at:[22.43,37.08],label:'Sparte',color:R,dx:8,dy:8},
    {at:[22.88,37.94],label:'Corinthe',color:R,anchor:'end',dx:-6,dy:-6},
    {at:[24.43,36.7],label:'Mélos (416)',color:Y,dy:12},
    {at:[19.92,39.62],label:'Corcyre',color:B,anchor:'end',dx:-6},
    {at:[23.33,40.17],label:'Potidée',color:Y,r:3},
    {at:[21.7,38.37],label:'Naupacte',color:B,r:3,anchor:'end',dx:-6,dy:-4},
    {at:[21.67,36.92],label:'Pylos',color:Y,r:3,anchor:'end',dx:-6,dy:8},
    {at:[15.29,37.08],label:'Syracuse (415-413)',color:R,dy:16,dx:-30},
    {at:[26.6,40.35],label:'Aigos Potamos (405)',color:Y,r:3,anchor:'end',dx:-6,dy:-6},
    {at:[26.55,39.1],label:'Mytilène',color:B,r:3,anchor:'end',dx:-6,dy:-4},
    {at:[23.32,38.33],label:'Platées',color:B,r:3,anchor:'end',dx:-6,dy:-4}
  ],
  lk:1.55, legend:[{text:'Athènes et ses alliés (ligue de Délos)',color:B},{text:'Sparte et ses alliés (ligue du Péloponnèse)',color:R},{text:'Lieux d\'événements clés',color:Y}]});

const nato = {
  f49:['840','124','826','250','056','528','442','578','208','352','380','620'],
  g52:['300','792','276','724'],
  w99:['616','203','348'],
  w04:['100','233','428','440','642','703','705'],
  w09:['008','191','499','807'],
  w23:['246','752']
};
map({ name:'otan-elargissements', res:'50m', w:900, h:820, bbox:[-12,34,46,71], title:'Les élargissements de l\'OTAN (1949-2024)', k:1.7,
  fills:[
    {ids:nato.f49, color:'#3b6fb6'},{ids:nato.g52, color:'#5ec2ff'},{ids:nato.w99, color:'#7ddc8a'},{ids:nato.w04, color:'#f5b942'},{ids:nato.w09, color:'#f08a4b'},{ids:nato.w23, color:'#b48cf2'},
    {ids:['804','268'], color:'#ff5a5f', op:0.55},{ids:['643','112'], color:'#6b2b33', op:0.7}
  ],
  labels:[{text:'RUSSIE',at:[40,58],fs:14,color:'#f3d0d3'},{text:'UKRAINE',at:[31.5,49],fs:11,color:'#fff'},{text:'BIÉLORUSSIE',at:[28,53.6],fs:9,color:'#f3d0d3'}],
  markers:[{at:[20.5,54.7],label:'Kaliningrad',color:'#ff5a5f',r:3,dy:-6,dx:-4,anchor:'end'}],
  lk:1.45, lpos:'tl', legend:[{text:'Membres fondateurs (1949)',color:'#3b6fb6'},{text:'Guerre froide (1952-1982)',color:'#5ec2ff'},{text:'1999',color:'#7ddc8a'},{text:'2004',color:'#f5b942'},{text:'2009-2020 (Balkans)',color:'#f08a4b'},{text:'2023-2024 (Finlande, Suède)',color:'#b48cf2'},{text:'Promesse de Bucarest (Ukraine, Géorgie)',color:'#ff5a5f'},{text:'Russie et Biélorussie',color:'#6b2b33'}]});

map({ name:'cuba-1962', res:'50m', w:900, h:760, bbox:[-104,8,-62,47], title:'La crise des missiles de Cuba (octobre 1962)', k:1.8,
  lines:[
    {coords:[[-83.07,22.68],[-77.04,38.9]], color:R, width:1.6, dash:'4 4', label:'≈ 1 800 km : Washington à portée des R-12', labelAt:[-96,33.5], fs:11},
    {coords:[[-75.5,30.0],[-70,28],[-66.5,24.5],[-66.5,20.5],[-69,17.5]], color:B, width:2.4, dash:'8 5', label:'Quarantaine (US Navy)', labelAt:[-76,15.8], fs:11}
  ],
  labels:[{text:'ÉTATS-UNIS',at:[-92,38],fs:15,color:'#c9d6e6'},{text:'MEXIQUE',at:[-101,22],fs:12,color:'#c9d6e6'},{text:'GOLFE DU MEXIQUE',at:[-90,25],fs:11},{text:'ATLANTIQUE',at:[-67,35],fs:13},{text:'MER DES CARAÏBES',at:[-79,12.3],fs:11}],
  markers:[
    {at:[-77.04,38.9],label:'Washington',color:B,dy:-6},
    {at:[-82.38,23.13],label:'La Havane',color:R,anchor:'end',dx:-6,dy:-6},
    {at:[-83.07,22.68],label:'San Cristóbal (sites R-12)',color:R,anchor:'end',dx:-6,dy:14},
    {at:[-75.16,19.9],label:'Guantánamo (base US)',color:B,r:3,dy:14},
    {at:[-81.1,21.95],label:'Baie des Cochons (1961)',color:Y,r:3,dy:16,dx:-2},
    {at:[-80.6,28.4],label:'Cap Canaveral',color:B,r:3},
    {at:[-74,40.7],label:'New York',color:B,r:3,dy:-6}
  ]});
}
console.log('ok', set);

if (set === 'chine') {
  map({ name:'chine-voisinage', res:'50m', w:1000, h:820, bbox:[62,-12,158,54], title:'La Chine et son environnement stratégique', k:1.6,
    lines:[
      {coords:[[131.5,43],[135,36],[130,31.5],[127.7,26.2],[121.5,25.2],[121.8,22],[120.5,18],[119.5,11],[117.5,7.5],[115,4.8],[109,2.5]], color:R, width:2.2, dash:'8 5', label:'1ʳᵉ chaîne d\'îles', labelAt:[124.5,29.5], fs:11},
      {coords:[[141,36],[142,27],[144.8,13.5],[138,8],[134.5,7.3],[131,-1],[134,-7]], color:B, width:2, dash:'8 5', label:'2ᵉ chaîne d\'îles', labelAt:[143,20], fs:11},
      {coords:[[75.8,39.5],[74.5,36],[73,33.7],[67,25],[62.3,25.1]], color:G, width:2.4, label:'CPEC → Gwadar', labelAt:[63,29.5], fs:11},
      {coords:[[102.7,25],[98,24],[96,21.5],[93.5,19.4]], color:G, width:2.4, label:'Corridor birman (Kyaukpyu)', labelAt:[78,18], fs:11},
      {coords:[[78,35.5],[80,34.5],[79.2,33.2]], color:Y, width:3},
      {coords:[[91.6,27.9],[94,28.2],[96,28.3],[97.3,28]], color:Y, width:3}
    ],
    labels:[{text:'CHINE',at:[103,34],fs:18,color:'#c9d6e6'},{text:'INDE',at:[79,22],fs:14,color:'#c9d6e6'},{text:'JAPON',at:[139,38.5],fs:12,color:'#c9d6e6'},{text:'RUSSIE',at:[118,51],fs:13,color:'#c9d6e6'},{text:'MONGOLIE',at:[103,46],fs:11,color:'#c9d6e6'},{text:'PACIFIQUE',at:[150,28],fs:13},{text:'OCÉAN INDIEN',at:[80,2],fs:13}],
    markers:[
      {at:[121,23.7],label:'Taïwan',color:R,anchor:'end',dx:-9,dy:-5},
      {at:[123.5,25.8],label:'Senkaku / Diaoyu',color:R,r:3,dy:-6},
      {at:[113.5,11],label:'Spratleys',color:R,r:3,anchor:'end',dx:-6},
      {at:[112,16.5],label:'Paracels',color:R,r:3,dx:7,dy:4},
      {at:[79.5,35],label:'Aksai Chin',color:Y,r:3,dx:8,dy:-6},
      {at:[94,28],label:'Arunachal Pradesh',color:Y,r:3,dy:14},
      {at:[87.6,43.8],label:'Xinjiang',color:Y,r:3},
      {at:[91.1,29.6],label:'Tibet',color:Y,r:3,anchor:'end',dx:-6,dy:-6},
      {at:[114.2,22.3],label:'Hong Kong',color:Y,r:3,anchor:'end',dx:-6,dy:12},
      {at:[109.5,18.2],label:'Sanya',color:B,r:3,anchor:'end',dx:-6,dy:-4},
      {at:[62.3,25.1],label:'Gwadar',color:G,r:3.5,dy:14},
      {at:[103.6,10.5],label:'Ream',color:G,r:3,anchor:'end',dx:-6},
      {at:[81.1,6.1],label:'Hambantota',color:G,r:3,dy:14},
      {at:[101,3],label:'Malacca',color:B,r:3,anchor:'end',dx:-6,dy:12},
      {at:[144.8,13.5],label:'Guam (É.-U.)',color:B,r:3},
      {at:[127.7,26.3],label:'Okinawa (É.-U.)',color:B,r:3,dy:14},
      {at:[125.7,39],label:'Pyongyang',color:Y,r:3,anchor:'end',dx:-6}
    ]});
  map({ name:'chine-taiwan', res:'10m', w:900, h:900, bbox:[116.5,21,123.5,27.2], title:'Le détroit de Taïwan', k:1.8,
    lines:[{coords:[[117.8,27.2],[121.9,21.5]], color:'#8fb3d9', width:1.2, dash:'6 6', label:'Ligne médiane (contestée par Pékin)', labelAt:[117.2,21.6], fs:11}],
    labels:[{text:'CHINE',at:[117.6,25.8],fs:18,color:'#c9d6e6'},{text:'TAÏWAN',at:[121,23.6],fs:16,color:'#c9d6e6'},{text:'DÉTROIT DE TAÏWAN',at:[119.6,23.4],fs:12},{text:'PACIFIQUE',at:[122.8,22.6],fs:12}],
    markers:[
      {at:[121.56,25.03],label:'Taipei',color:R},
      {at:[120.3,22.62],label:'Kaohsiung',color:Y,r:3,anchor:'end',dx:-6},
      {at:[120.97,24.8],label:'Hsinchu (TSMC)',color:Y,r:3,anchor:'end',dx:-6},
      {at:[118.35,24.45],label:'Kinmen',color:B,dy:14},
      {at:[119.95,26.16],label:'Matsu',color:B,dy:-6},
      {at:[119.58,23.57],label:'Penghu',color:B,anchor:'end',dx:-6},
      {at:[118.09,24.48],label:'Xiamen',color:Y,r:3,anchor:'end',dx:-6,dy:-6},
      {at:[119.3,26.08],label:'Fuzhou',color:Y,r:3,anchor:'end',dx:-6}
    ]});
}
if (set === 'auteurs') {
const pivot = ['643','398','860','795','417','762','496'];
const inner = ['250','276','724','620','380','056','528','442','756','040','616','203','703','348','705','191','070','688','499','008','807','300','100','642','498','804','112','440','428','233','208','578','752','246','792','760','422','376','275','400','368','364','682','887','512','784','634','414','004','586','356','524','064','050','144','104','764','418','116','704','458','156','408','410','268','051','031','818','434','788','012','504'];
const outer = ['840','124','484','826','372','392','036','554','710','076','032','360','608','158'];
map({ name:'heartland-rimland', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-20,0]), title:'Heartland, croissants et Rimland : les grands modèles de Mackinder et Spykman', k:1.6,
  fills:[{ids:pivot, color:'#c0392b'},{ids:inner, color:'#f5b942', op:0.75},{ids:outer, color:'#3b6fb6', op:0.8}],
  labels:[{text:'HEARTLAND',at:[78,60],fs:14,color:'#fff'},{text:'(zone pivot)',at:[78,53],fs:10,color:'#fff'},{text:'OCÉAN ATLANTIQUE',at:[-35,28],fs:10},{text:'OCÉAN PACIFIQUE',at:[-150,10],fs:10},{text:'OCÉAN INDIEN',at:[78,-22],fs:10}],
  markers:[{at:[30.5,50.45],label:'Europe de l\'Est',color:'#fff',r:3,dx:-6,dy:22,anchor:'end'}],
  lk:1.7, legend:[{text:'Zone pivot / Heartland (Mackinder 1904-1919)',color:'#c0392b'},{text:'Croissant intérieur (Mackinder) ≈ Rimland (Spykman)',color:'#f5b942'},{text:'Croissant extérieur, puissances insulaires et maritimes',color:'#3b6fb6'}]});

map({ name:'grand-jeu', res:'50m', w:900, h:760, bbox:[46,22,88,47], title:'Le Grand Jeu en Asie centrale (1813-1907)', k:1.8,
  lines:[
    {coords:[[71.0,36.7],[72.5,37.0],[74.5,37.2],[75.0,37.1]], color:Y, width:3, label:'Corridor du Wakhan (1893-1895)', labelAt:[71.3,36.0], fs:11},
    {coords:[[58.5,39.0],[62,35.6],[64.5,36.5],[67.5,37.2],[69.8,37.3]], color:R, width:2, dash:'6 4', label:'Avancée russe', labelAt:[47.2,40.3], fs:11}
  ],
  labels:[{text:'EMPIRE RUSSE',at:[66,45.5],fs:14,color:'#f3d0d3'},{text:'INDE BRITANNIQUE',at:[77.5,26],fs:14,color:'#cfe2ff'},{text:'AFGHANISTAN',at:[66.6,33.1],fs:12,color:'#c9d6e6'},{text:'PERSE',at:[54,31.5],fs:13,color:'#c9d6e6'},{text:'CHINE (Xinjiang)',at:[83.5,40],fs:12,color:'#c9d6e6'}],
  markers:[
    {at:[69.17,34.53],label:'Kaboul',color:B,anchor:'end',dx:-6,dy:-8},
    {at:[64.42,39.77],label:'Boukhara',color:R,anchor:'end',dx:-6,dy:-6},
    {at:[60.36,41.38],label:'Khiva',color:R,anchor:'end',dx:-6},
    {at:[66.96,39.65],label:'Samarcande',color:R,dy:16},
    {at:[69.24,41.3],label:'Tachkent',color:R,dy:-6},
    {at:[62.2,34.35],label:'Hérat',color:Y,anchor:'end',dx:-6},
    {at:[62.1,37.6],label:'Merv (1884)',color:R,r:3,anchor:'end',dx:-6,dy:-6},
    {at:[62.55,35.95],label:'Pendjeh (1885)',color:Y,r:3,anchor:'end',dx:-6,dy:12},
    {at:[71.1,34.1],label:'Passe de Khyber',color:Y,r:3,dy:16},
    {at:[65.7,31.6],label:'Kandahar',color:B,r:3,dy:12},
    {at:[74.3,31.55],label:'Lahore',color:B,r:3}
  ]});
}
if (set === 'histoire1') {
const FR='#3b6fb6', UK='#ff5a5f', DE='#9aa0a6', BE='#f5b942', PT='#7ddc8a', IT='#b48cf2', ES='#f08a4b', IND='#ffffff';
map({ name:'afrique-1914', res:'50m', w:820, h:900, bbox:[-19,-36,53,38], title:'L\'Afrique coloniale en 1914', k:1.7,
  fills:[
    {ids:['012','788','504','478','686','466','324','384','854','562','204','148','140','178','266','450','262'], color:FR},
    {ids:['818','729','728','800','404','566','288','694','270','710','894','716','454','072','426','748'], color:UK},
    {ids:['834','646','108','516','120','768'], color:DE},
    {ids:['180'], color:BE},
    {ids:['024','508','624'], color:PT},
    {ids:['434','232','706'], color:IT},
    {ids:['732','226'], color:ES},
    {ids:['231','430'], color:IND, op:0.9}
  ],
  markers:[
    {at:[30.2,9.9],label:'Fachoda (1898)',color:Y,r:3.5,dx:8},
    {at:[38.9,14.2],label:'Adoua (1896)',color:Y,r:3.5,dx:8,dy:-4}
  ],
  lk:1.6, legend:[{text:'France',color:FR},{text:'Royaume-Uni',color:UK},{text:'Allemagne',color:DE},{text:'Belgique',color:BE},{text:'Portugal',color:PT},{text:'Italie',color:IT},{text:'Espagne',color:ES},{text:'États indépendants (Éthiopie, Liberia)',color:IND}]});

map({ name:'europe-traites', res:'50m', w:900, h:700, bbox:[-6,38,41,59], title:'Traités et batailles qui ont fait l\'Europe (1618-1945)', k:1.5,
  markers:[
    {at:[7.63,51.96],label:'Münster et Osnabrück (1648)',color:B,anchor:'end',dx:-6,dy:-6},
    {at:[14.42,50.09],label:'Prague (1618)',color:R,dy:-6},
    {at:[16.37,48.21],label:'Vienne (1815)',color:B,dx:7,dy:8},
    {at:[16.76,49.13],label:'Austerlitz (1805)',color:R,r:3,dy:-6,dx:6},
    {at:[4.4,50.68],label:'Waterloo (1815)',color:R,anchor:'end',dx:-6,dy:-4},
    {at:[2.12,48.8],label:'Versailles (1871, 1919)',color:B,dx:2,dy:20},
    {at:[5.39,49.16],label:'Verdun (1916)',color:R,dx:7,dy:2},
    {at:[13.4,52.5],label:'Berlin (1878, 1884-85)',color:B,dy:-6},
    {at:[11.58,48.14],label:'Munich (1938)',color:Y,anchor:'middle',dx:14,dy:24},
    {at:[18.43,43.86],label:'Sarajevo (1914)',color:R,dy:12},
    {at:[23.68,52.1],label:'Brest-Litovsk (1918)',color:B,dy:-6},
    {at:[37.6,55.75],label:'Moscou (1812)',color:R,anchor:'end',dx:-6,dy:-6},
    {at:[33.5,44.6],label:'Sébastopol (1854-55)',color:R,anchor:'end',dx:-6,dy:-6},
    {at:[34.1,44.5],label:'Yalta (1945)',color:Y,r:3,anchor:'end',dx:-6,dy:14},
    {at:[-0.6,49.35],label:'Normandie (1944)',color:R,anchor:'middle',dx:0,dy:-10}
  ],
  labels:[{text:'MER DU NORD',at:[3,56.2],fs:11},{text:'MÉDITERRANÉE',at:[6,39.2],fs:11},{text:'MER NOIRE',at:[35.5,42.6],fs:11},{text:'BALTIQUE',at:[19,57.6],fs:11},{text:'ATLANTIQUE',at:[-3.5,45.5],fs:11}]});
}
if (set === 'guerrefroide') {
const ussr = ['643','804','112','233','428','440','498','268','051','031','398','860','795','417','762'];
const pacte = ['616','203','703','348','642','100','008'];
const otan = ['840','124','826','250','056','528','442','578','208','352','380','620','300','792'];
const allies = ['392','410','158','608','764','586','364','036','554','724','484','076','032','152','170','604','862','218','068','600','858','320','340','222','558','188','591','214','332'];
const comm = ['156','496','408','192'];
const nonal = ['356','360','818','705','191','070','688','499','807','288','144','104','050'];
const W='#3b6fb6', WA='#7fb0e8', E='#c0392b', EA='#e07a6e', NA='#7ddc8a';
map({ name:'monde-blocs', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Le monde des blocs vers 1962', k:1.6,
  fills:[{ids:otan,color:W},{ids:allies,color:WA,op:0.8},{ids:ussr,color:E},{ids:pacte,color:EA},{ids:comm,color:'#f08a4b'},{ids:nonal,color:NA,op:0.8}],
  markers:[{at:[13.4,52.5],label:'Berlin',color:'#fff',r:3,dy:-6,anchor:'end',dx:-6},{at:[106,16],label:'Vietnam',color:Y,r:3,dy:14},{at:[-80,22],label:'Cuba',color:Y,r:3,dy:-6,anchor:'end',dx:-6},{at:[127.5,38.3],label:'Corée',color:Y,r:3}],
  lk:1.6, legend:[{text:'OTAN',color:W},{text:'Autres alliés des États-Unis (traités)',color:WA},{text:'URSS',color:E},{text:'Pacte de Varsovie',color:EA},{text:'Autres États communistes',color:'#f08a4b'},{text:'Non-alignés (Belgrade, 1961)',color:NA}]});

map({ name:'rideau-de-fer', res:'50m', w:900, h:820, bbox:[-9,36,32,62], title:'Le rideau de fer en Europe', k:1.6,
  fills:[{ids:otan.filter(x=>!['840','124','352'].includes(x)),color:W},{ids:['724'],color:WA,op:0.8},{ids:pacte.filter(x=>x!=='008'),color:EA},{ids:['008'],color:'#f08a4b'},{ids:ussr,color:E},{ids:['705','191','070','688','499','807'],color:NA,op:0.8},{ids:['040','756','246','752','372'],color:'#d9dde3',op:0.55}],
  lines:[{coords:[[10.9,54.0],[10.8,53.1],[11.3,52.6],[10.6,52.0],[10.2,51.4],[10.0,50.7],[11.9,50.4],[12.3,50.2],[12.5,49.7],[13.8,48.8],[15.0,48.8],[16.9,48.6],[17.1,48.0],[16.5,46.9],[16.2,46.6]], color:'#fff', width:3, label:'Rideau de fer', labelAt:[4.8,50.9], fs:12}],
  markers:[
    {at:[13.4,52.5],label:'Berlin',color:Y,dy:-6},
    {at:[8.68,50.11],label:'RFA',color:W,r:0.01,dx:-14,dy:20},
    {at:[12.4,51.3],label:'RDA',color:E,r:0.01,dx:-4,dy:22},
    {at:[19.04,47.5],label:'Budapest (1956)',color:Y,dy:12},
    {at:[14.42,50.09],label:'Prague (1968)',color:Y,dx:8,dy:-6},
    {at:[18.65,54.35],label:'Gdańsk (1980)',color:Y,dy:-6},
    {at:[24.94,60.17],label:'Helsinki (1975)',color:B,anchor:'end',dx:-6,dy:-6},
    {at:[13.77,45.65],label:'Trieste',color:'#fff',r:3,anchor:'end',dx:-6,dy:10},
    {at:[14.55,53.43],label:'Stettin',color:'#fff',r:3,dx:6,dy:-6}
  ],
  lk:1.35, lpos:'tl', legend:[{text:'OTAN',color:W},{text:'Pacte de Varsovie',color:EA},{text:'URSS',color:E},{text:'Yougoslavie (non alignée)',color:NA},{text:'Albanie (rompt avec Moscou en 1961)',color:'#f08a4b'},{text:'Neutres',color:'#d9dde3'}]});
}
if (set === 'colonies') {
const FR='#3b6fb6', UK='#ff5a5f', DE='#9aa0a6', BE='#f5b942', PT='#7ddc8a', IT='#b48cf2', ES='#f08a4b', NL='#ff9ad5', US='#5ec2ff', JP='#ffffff', RU='#a0522d', SEMI='#6b7a8f';
map({ name:'empires-1914', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les empires coloniaux en 1914', k:1.6,
  fills:[
    {ids:['826'],color:UK,op:1},{ids:['356','586','050','104','144','458','124','036','554','710','818','729','728','800','404','566','288','694','270','716','894','454','072','426','748','328','084','388','372','598','096','196','414','634','784','048','242','780','044'],color:UK,op:0.7},
    {ids:['250'],color:FR,op:1},{ids:['012','788','504','478','686','466','324','384','854','562','204','148','140','178','266','450','262','704','418','116','540','174'],color:FR,op:0.7},
    {ids:['276'],color:DE,op:1},{ids:['516','120','768','834','646','108'],color:DE,op:0.7},
    {ids:['056'],color:BE,op:1},{ids:['180'],color:BE,op:0.7},
    {ids:['620'],color:PT,op:1},{ids:['024','508','624','626'],color:PT,op:0.7},
    {ids:['724'],color:ES,op:1},{ids:['732','226'],color:ES,op:0.7},
    {ids:['380'],color:IT,op:1},{ids:['434','232','706'],color:IT,op:0.7},
    {ids:['528'],color:NL,op:1},{ids:['360','740'],color:NL,op:0.7},
    {ids:['840'],color:US,op:1},{ids:['608','630'],color:US,op:0.7},
    {ids:['392'],color:JP,op:1},{ids:['410','408','158'],color:JP,op:0.7},
    {ids:['398','860','795','417','762'],color:RU,op:0.8},
    {ids:['156','364','792'],color:SEMI,op:0.9}
  ],
  markers:[{at:[38.7,9],label:'Éthiopie',color:Y,r:3,dx:7,dy:4},{at:[-9.4,6.4],label:'Liberia',color:Y,r:3,anchor:'end',dx:-6,dy:4},{at:[100.5,15],label:'Siam',color:Y,r:3,anchor:'end',dx:-6,dy:4}],
  lk:1.12, legend:[{text:'Royaume-Uni et dominions',color:UK},{text:'France',color:FR},{text:'Allemagne',color:DE},{text:'Belgique',color:BE},{text:'Portugal',color:PT},{text:'Espagne',color:ES},{text:'Italie',color:IT},{text:'Pays-Bas',color:NL},{text:'États-Unis',color:US},{text:'Japon',color:JP},{text:'Russie (Asie centrale)',color:RU},{text:'États semi-colonisés',color:SEMI}]});

map({ name:'traite-atlantique', res:'110m', w:1000, h:760, bbox:[-100,-38,40,58], title:'La traite atlantique (XVIe-XIXe siècle)', k:1.5,
  lines:[
    {coords:[[-1.6,47.2],[-12,38],[-17,22],[-14,13]], color:B, width:1.6, arrow:true},
    {coords:[[3,5],[-15,-2],[-34,-8]], color:R, width:3, arrow:true},
    {coords:[[12,-9],[-10,-14],[-38,-14]], color:R, width:3.6, arrow:true},
    {coords:[[3,5],[-30,12],[-60.5,14.5]], color:R, width:2.6, arrow:true},
    {coords:[[-15,12],[-45,22],[-73,19]], color:R, width:2, arrow:true},
    {coords:[[-15,13],[-50,28],[-78,32]], color:R, width:1.2, arrow:true},
    {coords:[[-62,18],[-40,32],[-12,44],[-3,47]], color:Y, width:1.6, dash:'5 4', arrow:true}
  ],
  markers:[
    {at:[-1.55,47.22],label:'Nantes',color:B,r:3,dx:7,dy:4},
    {at:[-2.98,53.41],label:'Liverpool',color:B,r:3,dx:7,dy:4},
    {at:[-9.14,38.72],label:'Lisbonne',color:B,r:3,dx:7,dy:6},
    {at:[-17.4,14.7],label:'Sénégambie',color:Y,r:3,dx:7,dy:4},
    {at:[2.4,6.4],label:'Golfe du Bénin',color:Y,r:3,dx:7,dy:4},
    {at:[13.2,-8.8],label:'Luanda (Angola)',color:Y,r:3,dx:7,dy:4},
    {at:[-38.5,-12.97],label:'Brésil : ≈ 4,8 M',color:R,r:4,dx:7,dy:16},
    {at:[-72.3,19],label:'Caraïbes : ≈ 4,5 M',color:R,r:4,anchor:'end',dx:-7,dy:16},
    {at:[-79.9,32.8],label:'Amérique du Nord : ≈ 0,4 M',color:R,r:3,dx:8,dy:-8}
  ],
  labels:[{text:'OCÉAN ATLANTIQUE',at:[-35,0],fs:12},{text:'AFRIQUE',at:[20,10],fs:13},{text:'EUROPE',at:[15,50],fs:13},{text:'AMÉRIQUES',at:[-62,-25],fs:13}],
  lk:1.4, lpos:'tl', legend:[{text:'Navires européens vers l\'Afrique',color:B},{text:'Captifs vers les Amériques (≈ 10,7 M arrivés)',color:R},{text:'Sucre, café, coton vers l\'Europe',color:Y}]});
}
if (set === 'decolonisation') {
const A='#5ec2ff', Bq='#f5b942', Cq='#ff5a5f', Dq='#b48cf2', Wq='#ffffff';
const v1=['608','356','586','050','104','144','360','704','418','116','410','408','760','422','400','376','434'];
const v2=['729','788','504','288','458','324','120','768','450','180','706','204','562','854','384','148','140','178','266','686','466','566','478','694','834','196','012','646','108','800','388','780','882','404','454','894','470','270','462','702','414'];
const v3=['072','426','328','052','887','480','748','226','242','048','634','784','044','624','508','024','132','740','598','174','262','090','716','548'];
const v4=['084','096','516','626','232','728'];
const dep=['732','238','540','258'];
map({ name:'independances', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les vagues de la décolonisation', k:1.6,
  fills:[{ids:v1,color:A},{ids:v2,color:Bq},{ids:v3,color:Cq},{ids:v4,color:Dq},{ids:dep,color:Wq,op:0.9}],
  markers:[{at:[107.6,-6.9],label:'Bandung (1955)',color:'#fff',r:3,dx:7,dy:12},{at:[32.3,31.25],label:'Suez (1956)',color:'#fff',r:3,anchor:'end',dx:-7,dy:-4}],
  lk:1.25, legend:[{text:'1945-1955 : Asie, Proche-Orient',color:A},{text:'1956-1965 : Maghreb, Afrique',color:Bq},{text:'1966-1980 : petits États, colonies portugaises',color:Cq},{text:'Après 1980',color:Dq},{text:'Territoires non autonomes (liste ONU)',color:Wq},{text:'Déjà indépendants en 1945',color:'#2b3a4f'}]});

map({ name:'partition-inde', res:'50m', w:900, h:820, bbox:[60,6,99,37.5], title:'La partition de l\'Inde (1947)', k:1.6,
  fills:[{ids:['356'],color:'#f5b942',op:0.75},{ids:['586','050'],color:'#7ddc8a',op:0.75},{ids:['144','104','524','064'],color:'#d9dde3',op:0.35}],
  lines:[{coords:[[74.6,32.6],[74.6,31.2],[74.0,30.3],[73.3,29.4]], color:'#fff', width:2.2, dash:'4 3'},
    {coords:[[74.3,31.6],[76.5,30.0],[77.2,28.6]], color:R, width:2, arrow:true},
    {coords:[[75.2,31.0],[73.6,31.3],[71.5,30.2]], color:R, width:2, arrow:true}],
  markers:[
    {at:[74.34,31.55],label:'Lahore',color:'#fff',r:3,anchor:'end',dx:-7,dy:-4},
    {at:[74.87,31.63],label:'Amritsar',color:'#fff',r:3,dx:7,dy:-6},
    {at:[77.21,28.61],label:'New Delhi',color:'#fff',r:3.5,dx:7,dy:4},
    {at:[67.0,24.86],label:'Karachi',color:'#fff',r:3.5,anchor:'end',dx:-7,dy:4},
    {at:[88.36,22.57],label:'Calcutta',color:'#fff',r:3.5,anchor:'end',dx:-7,dy:12},
    {at:[90.41,23.81],label:'Dacca (Pakistan oriental)',color:'#fff',r:3.5,anchor:'end',dx:4,dy:-12},
    {at:[74.8,34.08],label:'Cachemire (disputé)',color:Y,r:4,dx:8,dy:-6},
    {at:[78.47,17.38],label:'Hyderabad (1948)',color:Y,r:3.5,dx:7,dy:4},
    {at:[70.46,21.52],label:'Junagadh (1947)',color:Y,r:3.5,anchor:'end',dx:-7,dy:12}
  ],
  labels:[{text:'INDE',at:[79,22],fs:16},{text:'PAKISTAN',at:[67.5,28.6],fs:14},{text:'OCÉAN INDIEN',at:[86,10],fs:12}],
  lk:1.8, lpos:'bl', legend:[{text:'Union indienne',color:'#f5b942'},{text:'Pakistan (Ouest et Est)',color:'#7ddc8a'},{text:'Ligne Radcliffe (Pendjab)',color:'#fff'},{text:'Exode des réfugiés',color:R}]});
}
if (set === 'neocolonialisme') {
const AES='#ff5a5f', UE='#f5b942', CE='#7ddc8a';
map({ name:'zone-cfa', res:'50m', w:820, h:760, bbox:[-19,-6,45,25], title:'Franc CFA et présence militaire française en Afrique', k:1.6,
  fills:[{ids:['466','854','562'],color:AES},{ids:['204','384','624','686','768'],color:UE},{ids:['120','140','178','266','226','148'],color:CE}],
  markers:[
    {at:[-17.44,14.69],label:'Dakar (fermée 2025)',color:'#fff',r:3.5,dx:4,dy:-12},
    {at:[-4.01,5.32],label:'Abidjan (rétrocédée 2025)',color:'#fff',r:3.5,dx:7,dy:12},
    {at:[9.45,0.39],label:'Libreville (camp partagé 2025)',color:'#fff',r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[15.04,12.13],label:'N\'Djamena (fermée 2025)',color:'#fff',r:3.5,dx:7,dy:4},
    {at:[2.11,13.51],label:'Niamey (quittée 2023)',color:'#fff',r:3.5,dx:7,dy:-6},
    {at:[-0.04,16.27],label:'Gao (quittée 2022)',color:'#fff',r:3.5,dx:7,dy:-4},
    {at:[43.15,11.59],label:'Djibouti (maintenue)',color:B,r:4.5,dx:-7,dy:-8,anchor:'end'}
  ],
  lk:1.4, lpos:'bl', legend:[{text:'UEMOA : Alliance des États du Sahel (AES)',color:AES},{text:'UEMOA : autres membres',color:UE},{text:'CEMAC (franc CFA d\'Afrique centrale)',color:CE},{text:'Base militaire française',color:'#fff'}]});

map({ name:'routes-soie-afrique', res:'50m', w:1000, h:720, bbox:[5,-32,100,32], title:'Ports, corridors et minerais : la compétition autour de l\'océan Indien', k:1.6,
  lines:[
    {coords:[[13.55,-12.36],[18,-12],[23,-11.5],[25.5,-10.7],[28.2,-12.8]], color:B, width:2.4, label:'Corridor de Lobito (États-Unis, UE)', labelAt:[8,-21], fs:10},
    {coords:[[39.28,-6.82],[33,-8.5],[28.3,-14.4]], color:R, width:2.4, label:'Tazara (Chine, 1975)', labelAt:[30,-18.5], fs:10},
    {coords:[[39.66,-4.04],[36.82,-1.29]], color:R, width:2.4},
    {coords:[[43.15,11.59],[38.75,9.0]], color:R, width:2.4},
    {coords:[[62.32,25.12],[67.0,30.2],[73,35.5]], color:R, width:2.4, dash:'5 4', label:'CPEC', labelAt:[64.6,28.4], fs:10}
  ],
  markers:[
    {at:[25.47,-10.71],label:'Kolwezi (cobalt)',color:Y,r:4.5,dx:7,dy:-6},
    {at:[43.15,11.59],label:'Djibouti : base chinoise (2017)',color:R,r:4.5,dx:7,dy:-6},
    {at:[38.75,9.0],label:'Addis-Abeba',color:R,r:3,anchor:'end',dx:-7,dy:4},
    {at:[39.66,-4.04],label:'Mombasa',color:R,r:3.5,dx:7,dy:6},
    {at:[36.82,-1.29],label:'Nairobi',color:R,r:3,anchor:'end',dx:-7,dy:-4},
    {at:[62.32,25.12],label:'Gwadar',color:R,r:4,anchor:'end',dx:-7,dy:12},
    {at:[81.12,6.12],label:'Hambantota (bail de 99 ans, 2017)',color:R,r:4.5,anchor:'end',dx:-7,dy:14},
    {at:[93.4,19.4],label:'Kyaukpyu',color:R,r:3.5,dx:-7,dy:-8,anchor:'end'},
    {at:[13.55,-12.36],label:'Lobito',color:B,r:4,dx:-7,dy:14,anchor:'end'},
    {at:[72.42,-7.31],label:'Diego Garcia (base américaine)',color:B,r:4,dx:7,dy:4}
  ],
  labels:[{text:'OCÉAN INDIEN',at:[70,-18],fs:14},{text:'AFRIQUE',at:[20,2],fs:13}],
  lk:1.35, lpos:'tl', legend:[{text:'Projets chinois',color:R},{text:'Projets et bases occidentaux',color:B},{text:'Minerais critiques',color:Y}]});
}
if (set === 'outremer') {
const FR='#5ec2ff', UK='#ff5a5f', US='#f5b942', NL='#ff9ad5', DK='#ffffff';
map({ name:'outremer-monde', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les outre-mer dans le monde', k:1.5,
  fills:[{ids:['540','258','876','666','652','663','260'],color:FR,op:1},{ids:['238','060','292','086','239','654','612','796','092','136','660','500'],color:UK,op:1},{ids:['630','316','850','580','016'],color:US,op:1},{ids:['533','531','534'],color:NL,op:1},{ids:['304'],color:DK,op:0.75}],
  markers:[
    {at:[-61.5,16.2],label:'Guadeloupe, Martinique',color:FR,r:3,dx:6,dy:-8},
    {at:[-53.1,4.0],label:'Guyane (Kourou)',color:FR,r:3.5,dx:7,dy:6},
    {at:[-56.2,46.9],label:'Saint-Pierre-et-Miquelon',color:FR,r:3,dx:-6,dy:-6,anchor:'end'},
    {at:[55.5,-21.1],label:'La Réunion',color:FR,r:3.5,dx:7,dy:8},
    {at:[45.15,-12.8],label:'Mayotte',color:FR,r:3.5,anchor:'end',dx:-7,dy:4},
    {at:[69.5,-49.3],label:'Kerguelen (TAAF)',color:FR,r:3,dx:7,dy:6},
    {at:[165.5,-21.3],label:'Nouvelle-Calédonie',color:FR,r:3.5,anchor:'end',dx:-7,dy:12},
    {at:[-176.2,-13.3],label:'Wallis-et-Futuna',color:FR,r:3,anchor:'end',dx:-7,dy:-6},
    {at:[-69,12.2],label:'Curaçao, Aruba',color:NL,r:3,anchor:'end',dx:-7,dy:16},
    {at:[-149.4,-17.6],label:'Polynésie française',color:FR,r:3.5,dx:7,dy:4},
    {at:[-109.2,10.3],label:'Clipperton',color:FR,r:2.5,anchor:'end',dx:-7,dy:-6},
    {at:[-59.5,-51.7],label:'Malouines',color:UK,r:3,dx:7,dy:4},
    {at:[-5.35,36.14],label:'Gibraltar',color:UK,r:3,anchor:'end',dx:-7,dy:10},
    {at:[72.4,-7.3],label:'Chagos (Diego Garcia)',color:UK,r:3,dx:7,dy:-2},
    {at:[144.8,13.4],label:'Guam',color:US,r:3,dx:7,dy:4},
    {at:[-66.5,18.2],label:'Porto Rico',color:US,r:3,anchor:'end',dx:-7,dy:-6},
    {at:[-42,72],label:'Groenland',color:DK,r:0.01,anchor:'middle',dx:0,dy:4}
  ],
  lk:1.3, legend:[{text:'France',color:FR},{text:'Royaume-Uni',color:UK},{text:'États-Unis',color:US},{text:'Pays-Bas',color:NL},{text:'Danemark',color:DK}]});

map({ name:'mayotte-comores', res:'10m', w:900, h:640, bbox:[42.4,-13.3,46.0,-10.3], title:'Mayotte et l\'archipel des Comores', k:1.6,
  fills:[{ids:['174'],color:'#7ddc8a',op:0.85},{ids:['250'],color:FR,op:0.9}],
  lines:[{coords:[[44.4,-12.25],[44.75,-12.5],[45.05,-12.72]], color:R, width:2.2, dash:'5 4', arrow:true, label:'Kwassa-kwassa (≈ 70 km)', labelAt:[43.55,-12.75], fs:11}],
  markers:[
    {at:[43.25,-11.7],label:'Grande Comore (Moroni)',color:'#fff',r:3.5,dx:8,dy:-6},
    {at:[43.75,-12.3],label:'Mohéli',color:'#fff',r:3.5,dx:8,dy:14},
    {at:[44.42,-12.2],label:'Anjouan',color:'#fff',r:3.5,dx:8,dy:-8},
    {at:[45.23,-12.78],label:'Mayotte',color:Y,r:4,dx:9,dy:-8}
  ],
  labels:[{text:'CANAL DU MOZAMBIQUE',at:[43.4,-13.1],fs:12},{text:'OCÉAN INDIEN',at:[45.3,-11.2],fs:12}],
  lk:1.5, lpos:'tl', legend:[{text:'Union des Comores (indépendante en 1975)',color:'#7ddc8a'},{text:'Mayotte (France, département depuis 2011)',color:FR},{text:'Traversées clandestines',color:R}]});
}
if (set === 'monde1991') {
const C1='#5ec2ff', C2='#f5b942', C3='#7ddc8a', C4='#ff9ad5', C5='#c9a7ff', C6='#ff8a5c', C7='#ff5a5f';
map({ name:'ex-yougoslavie', res:'50m', w:820, h:760, bbox:[13.2,40.6,23.4,46.9], title:'L\'éclatement de la Yougoslavie (1991-2008)', k:1.5,
  fills:[{ids:['705'],color:C1},{ids:['191'],color:C2},{ids:['070'],color:C3},{ids:['688'],color:C5},{ids:['499'],color:C4},{ids:['807'],color:C6},{ids:['Kosovo'],color:C7}],
  markers:[
    {at:[15.98,45.81],label:'Zagreb',color:'#fff',r:3,dx:7,dy:-4},
    {at:[19.0,45.35],label:'Vukovar (1991)',color:'#fff',r:3.5,dx:7,dy:-6},
    {at:[20.46,44.82],label:'Belgrade',color:'#fff',r:3.5,dx:7,dy:4},
    {at:[18.41,43.86],label:'Sarajevo (siège 1992-1996)',color:'#fff',r:3.5,dx:-7,dy:16,anchor:'end'},
    {at:[19.30,44.10],label:'Srebrenica (1995)',color:'#fff',r:3.5,dx:7,dy:4},
    {at:[21.17,42.66],label:'Pristina',color:'#fff',r:3.5,dx:7,dy:4},
    {at:[16.2,44.05],label:'Krajina (1991-1995)',color:'#fff',r:2.5,dx:-7,dy:-8,anchor:'end'},
    {at:[18.1,42.65],label:'Dubrovnik',color:'#fff',r:3,dx:-7,dy:12,anchor:'end'}
  ],
  labels:[{text:'MER ADRIATIQUE',at:[15.3,42.6],fs:12}],
  lk:1.3, lpos:'bl', legend:[{text:'Slovénie (1991)',color:C1},{text:'Croatie (1991)',color:C2},{text:'Bosnie-Herzégovine (1992)',color:C3},{text:'Serbie',color:C5},{text:'Monténégro (2006)',color:C4},{text:'Macédoine du Nord (1991)',color:C6},{text:'Kosovo (2008, contesté)',color:C7}]});

map({ name:'conflits-1991', res:'50m', w:1000, h:780, bbox:[-18,-8,72,56], title:'Guerres et interventions depuis 1991, de l\'Europe à l\'Asie centrale', k:1.45,
  markers:[
    {at:[17.8,44.0],label:'Bosnie 1992-95',color:R,r:4,dx:-7,dy:-8,anchor:'end'},
    {at:[20.9,42.6],label:'Kosovo 1999',color:B,r:4,dx:-7,dy:14,anchor:'end'},
    {at:[45.7,43.3],label:'Tchétchénie 1994-2009',color:R,r:4,dx:7,dy:-8},
    {at:[43.5,42.2],label:'Géorgie 2008',color:R,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[46.8,39.8],label:'Haut-Karabakh 2020, 2023',color:R,r:4,dx:7,dy:10},
    {at:[36.5,48.5],label:'Ukraine 2014, 2022-',color:R,r:5.5,dx:7,dy:-6},
    {at:[34.2,45.0],label:'Crimée 2014',color:R,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[47.9,29.3],label:'Koweït 1991',color:B,r:4,dx:-7,dy:14,anchor:'end'},
    {at:[44.4,33.3],label:'Irak 2003-11, Daech 2014-17',color:B,r:5,dx:7,dy:-4},
    {at:[38.3,35.0],label:'Syrie 2011-24',color:Y,r:5,dx:-7,dy:-8,anchor:'end'},
    {at:[34.4,31.4],label:'Gaza 2023-',color:R,r:4.5,dx:-7,dy:6,anchor:'end'},
    {at:[35.6,33.6],label:'Liban 2006, 2024',color:Y,r:3.5,dx:-7,dy:-2,anchor:'end'},
    {at:[53.7,32.4],label:'Iran 2025, 2026',color:R,r:5,dx:7,dy:4},
    {at:[56.3,26.6],label:'Ormuz 2026',color:R,r:3.5,dx:7,dy:10},
    {at:[44.2,15.4],label:'Yémen 2014-',color:Y,r:4.5,dx:7,dy:4},
    {at:[67.7,34.5],label:'Afghanistan 2001-21',color:B,r:5,dx:-7,dy:-10,anchor:'end'},
    {at:[45.3,2.0],label:'Somalie 1992-93',color:B,r:4,dx:7,dy:4},
    {at:[30.1,-1.95],label:'Rwanda 1994',color:R,r:4,dx:7,dy:4},
    {at:[25.0,-3.5],label:'RDC 1996-2003',color:Y,r:5,dx:-7,dy:14,anchor:'end'},
    {at:[30.5,15.5],label:'Soudan 2023-',color:Y,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[39.5,13.5],label:'Tigré 2020-22',color:Y,r:3.5,dx:0,dy:20,anchor:'middle'},
    {at:[17.5,27.0],label:'Libye 2011',color:B,r:4.5,dx:7,dy:4},
    {at:[-2.0,16.5],label:'Mali, Sahel 2012-',color:B,r:5,dx:7,dy:4},
    {at:[-11.5,8.5],label:'Sierra Leone, Liberia',color:Y,r:3.5,dx:7,dy:12}
  ],
  lk:1.3, lpos:'bl', legend:[{text:'Guerre interétatique ou d\'agression',color:R},{text:'Guerre civile internationalisée',color:Y},{text:'Intervention occidentale',color:B}]});
}
if (set === 'etatsunis') {
const US='#5ec2ff', OT='#7ddc8a', AS='#f5b942', PA='#c9a7ff';
const otan=['124','826','250','276','380','724','620','528','056','442','208','578','352','300','792','616','203','348','703','705','191','642','100','233','428','440','008','499','807','246','752','304'];
map({ name:'usa-monde', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Alliances et grandes bases militaires des États-Unis', k:1.5,
  fills:[{ids:['840'],color:US,op:1},{ids:otan,color:OT,op:0.8},{ids:['392','410','036','554','608'],color:AS,op:0.9},{ids:['158','376','634','048','682','784','414'],color:PA,op:0.8}],
  markers:[
    {at:[7.6,49.44],label:'Ramstein',color:'#fff',r:3,dx:-7,dy:-8,anchor:'end'},
    {at:[14.25,40.85],label:'Naples (6e flotte)',color:'#fff',r:3,dx:7,dy:10},
    {at:[-6.35,36.62],label:'Rota',color:'#fff',r:3,dx:-7,dy:8,anchor:'end'},
    {at:[-68.7,76.5],label:'Pituffik',color:'#fff',r:3,dx:7,dy:4},
    {at:[51.0,25.6],label:'Al Udeid, Bahreïn (5e flotte)',color:'#fff',r:3.5,dx:7,dy:12},
    {at:[43.15,11.55],label:'Djibouti',color:'#fff',r:3,dx:-7,dy:12,anchor:'end'},
    {at:[72.4,-7.3],label:'Diego Garcia',color:'#fff',r:3,dx:7,dy:4},
    {at:[127.03,36.96],label:'Corée (Camp Humphreys)',color:'#fff',r:3,dx:-7,dy:-8,anchor:'end'},
    {at:[134.0,30.5],label:'Japon',color:'#fff',r:3.5,dx:8,dy:8},
    {at:[144.8,13.4],label:'Guam',color:'#fff',r:3,dx:7,dy:4},
    {at:[-157.95,21.35],label:'Pearl Harbor',color:'#fff',r:3,dx:7,dy:4},
    {at:[-75.1,19.9],label:'Guantánamo',color:'#fff',r:3,dx:-7,dy:12,anchor:'end'}
  ],
  lk:1.3, legend:[{text:'États-Unis',color:US},{text:'Alliés de l\'OTAN',color:OT},{text:'Alliés par traité en Asie-Pacifique',color:AS},{text:'Partenaires sans traité (Israël, Taïwan, Golfe)',color:PA},{text:'Grande base américaine',color:'#fff'}]});

map({ name:'usa-expansion', res:'50m', w:1000, h:760, bbox:[-170,7,-60,72], title:'L\'expansion territoriale des États-Unis (1783-1917)', k:1.5,
  fills:[{ids:['840'],color:US,op:0.55}],
  markers:[
    {at:[-79,38.5],label:'Territoire de 1783',color:Y,r:4.5,dx:7,dy:4},
    {at:[-97,41],label:'Louisiane (France, 1803)',color:Y,r:4.5,dx:-7,dy:-8,anchor:'end'},
    {at:[-82,28.5],label:'Floride (Espagne, 1819)',color:Y,r:4,dx:7,dy:4},
    {at:[-99,31],label:'Texas (1845)',color:Y,r:4,dx:-7,dy:14,anchor:'end'},
    {at:[-120,44.5],label:'Oregon (1846)',color:Y,r:4,dx:7,dy:-6},
    {at:[-117,36.5],label:'Cession mexicaine (1848)',color:Y,r:4,dx:-7,dy:14,anchor:'end'},
    {at:[-152,64],label:'Alaska (Russie, 1867)',color:Y,r:4.5,dx:7,dy:4},
    {at:[-157,20.5],label:'Hawaï (1898)',color:R,r:4,dx:7,dy:-6},
    {at:[-66.5,18.2],label:'Porto Rico (1898), îles Vierges (1917)',color:R,r:4,dx:-7,dy:18,anchor:'end'},
    {at:[-75.2,20.0],label:'Cuba : protectorat (1901), Guantánamo (1903)',color:R,r:3.5,dx:-9,dy:-8,anchor:'end'},
    {at:[-79.7,9.1],label:'Zone du canal de Panama (1903-1999)',color:R,r:4,dx:-8,dy:4,anchor:'end'}
  ],
  labels:[{text:'MEXIQUE',at:[-101.5,19.5],fs:12},{text:'CANADA',at:[-105,58],fs:13},{text:'OCÉAN PACIFIQUE',at:[-138,30],fs:13},{text:'OCÉAN ATLANTIQUE',at:[-66,32],fs:12}],
  lk:1.3, lpos:'bl', legend:[{text:'Expansion continentale (1783-1867)',color:Y},{text:'Expansion outre-mer (1898-1917)',color:R}]});
}
if (set === 'russie') {
const RU='#ff5a5f', BY='#ff9a76', CS='#f5b942', UA='#5ec2ff', GM='#7ddc8a', AM='#c9a7ff';
map({ name:'russie-voisinage', res:'50m', w:1000, h:700, bbox:[18,33,88,62], title:'La Russie et l\'espace post-soviétique', k:1.5,
  fills:[{ids:['643'],color:RU,op:0.75},{ids:['112'],color:BY,op:0.85},{ids:['398','417','762'],color:CS,op:0.8},{ids:['804'],color:UA,op:0.85},{ids:['268','498'],color:GM,op:0.8},{ids:['051'],color:AM,op:0.85}],
  polys:[{coords:[[33.2,46.3],[33.9,46.35],[34.9,46.15],[35.4,45.6],[36.8,45.6],[36.8,45.2],[35.3,44.7],[34.2,44.25],[33.2,44.4],[32.3,45.5],[33.2,46.3]],color:UA,op:0.85}],
  markers:[
    {at:[20.5,54.7],label:'Kaliningrad',color:'#fff',r:3.5,dx:8,dy:4},
    {at:[29.5,47.0],label:'Transnistrie',color:'#fff',r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[34.1,45.0],label:'Crimée (annexée 2014)',color:'#fff',r:3.5,dx:-7,dy:16,anchor:'end'},
    {at:[38.3,47.9],label:'Territoires occupés (≈ 19 % de l\'Ukraine)',color:'#fff',r:4,dx:7,dy:-8},
    {at:[41.0,43.1],label:'Abkhazie',color:'#fff',r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[44.0,42.35],label:'Ossétie du Sud',color:'#fff',r:3.5,dx:7,dy:-6},
    {at:[43.85,40.79],label:'Gyumri (base)',color:'#fff',r:3,dx:-7,dy:12,anchor:'end'},
    {at:[46.75,39.82],label:'Haut-Karabakh (Bakou, 2023)',color:'#fff',r:3,dx:7,dy:12},
    {at:[35.89,34.89],label:'Tartous (Syrie)',color:'#fff',r:3.5,dx:7,dy:4},
    {at:[74.85,42.89],label:'Kant (base)',color:'#fff',r:3,dx:7,dy:-4},
    {at:[68.78,38.56],label:'Douchanbé (201e base)',color:'#fff',r:3,dx:7,dy:12}
  ],
  labels:[{text:'RUSSIE',at:[62,57],fs:16,color:'#fff'},{text:'CASPIENNE',at:[50.8,41.5],fs:10}],
  lk:1.25, lpos:'tl', legend:[{text:'Russie',color:RU},{text:'Biélorussie (alliée)',color:BY},{text:'Alliés de l\'OTSC en Asie centrale',color:CS},{text:'Ukraine (en guerre)',color:UA},{text:'Géorgie, Moldavie (territoires séparatistes)',color:GM},{text:'Arménie (retrait de l\'OTSC)',color:AM},{text:'Conflit gelé, territoire occupé ou base',color:'#fff'}]});

map({ name:'russie-expansion', res:'50m', w:1000, h:640, bbox:[2,36,180,72], title:'L\'expansion russe et les invasions subies', k:1.45,
  fills:[{ids:['643'],color:'#5ec2ff',op:0.45}],
  markers:[
    {at:[37.6,55.75],label:'Moscou',color:Y,r:4,dx:6,dy:-9},
    {at:[49.1,55.8],label:'Kazan (1552)',color:Y,r:4,dx:7,dy:4},
    {at:[68.25,58.2],label:'Sibérie : Ermak (1582)',color:Y,r:4,dx:7,dy:4},
    {at:[143.2,59.4],label:'Pacifique (1639)',color:Y,r:4,dx:-7,dy:-8,anchor:'end'},
    {at:[30.3,59.9],label:'Saint-Pétersbourg (1703)',color:Y,r:4,dx:7,dy:-8},
    {at:[31.5,50.1],label:'Pereïaslav (1654)',color:Y,r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[34.1,45.0],label:'Crimée (1783)',color:Y,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[44.8,41.7],label:'Caucase (1801-1864)',color:Y,r:3.5,dx:-7,dy:16,anchor:'end'},
    {at:[69.3,41.3],label:'Tachkent (1865)',color:Y,r:4,dx:7,dy:4},
    {at:[131.9,43.1],label:'Vladivostok (1860)',color:Y,r:4,dx:7,dy:4},
    {at:[34.55,49.59],label:'Poltava 1709',color:R,r:3.5,dx:-7,dy:16,anchor:'end'},
    {at:[35.8,55.5],label:'Borodino 1812',color:R,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[44.5,48.7],label:'Stalingrad 1942-43',color:R,r:4,dx:7,dy:-4}
  ],
  labels:[{text:'SIBÉRIE',at:[100,63],fs:14},{text:'OCÉAN ARCTIQUE',at:[90,72.5],fs:12},{text:'CHINE',at:[105,40],fs:12}],
  lk:1.3, lpos:'bl', legend:[{text:'Étapes de l\'expansion russe',color:Y},{text:'Grandes invasions repoussées',color:R}]});
}
if (set === 'ue') {
const F='#3b6fb6', W73='#5ec2ff', W8x='#7ddc8a', W95='#b48cf2', W04='#f5b942', W07='#f08a4b', W13='#ff7eb6', CAND='#9aa5b1', UK='#6b2b33';
map({ name:'ue-elargissements', res:'50m', w:1000, h:820, bbox:[-24,33,46,71], title:'Les élargissements de l\'Union européenne (1957-2026)', k:1.3,
  fills:[{ids:['250','276','380','056','528','442'],color:F,op:0.85},{ids:['208','372'],color:W73,op:0.85},{ids:['826'],color:UK,op:0.8},
    {ids:['300','724','620'],color:W8x,op:0.85},{ids:['040','246','752'],color:W95,op:0.85},
    {ids:['196','203','233','348','428','440','470','616','703','705'],color:W04,op:0.85},{ids:['100','642'],color:W07,op:0.85},{ids:['191'],color:W13,op:0.85},
    {ids:['499','008','688','807','070','498','804','268','792','Kosovo'],color:CAND,op:0.7}],
  markers:[
    {at:[4.35,50.85],label:'Bruxelles',color:'#fff',r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[12.5,41.9],label:'Rome (1957)',color:'#fff',r:3.5,dx:-7,dy:-4,anchor:'end'},
    {at:[5.69,50.85],label:'Maastricht (1992)',color:'#fff',r:3,dx:7,dy:-6},
    {at:[14.5,35.9],label:'Malte',color:'#fff',r:3,dx:7,dy:4},
    {at:[19.26,42.44],label:'Monténégro (traité en rédaction)',color:'#fff',r:3.5,dx:-4,dy:26,anchor:'end'},
    {at:[30.5,50.45],label:'Ukraine, Moldavie (candidats 2022)',color:'#fff',r:3.5,dx:7,dy:-6},
    {at:[44.8,41.7],label:'Géorgie (gelée)',color:'#fff',r:3,dx:-7,dy:-8,anchor:'end'},
    {at:[32.85,39.93],label:'Turquie (candidate depuis 1999, gelée)',color:'#fff',r:3.5,dx:0,dy:16,anchor:'middle'}
  ],
  labels:[{text:'MER DU NORD',at:[3,56],fs:10},{text:'MÉDITERRANÉE',at:[6,38.6],fs:11},{text:'ATLANTIQUE',at:[-17,46],fs:11},{text:'RUSSIE',at:[40,60],fs:13}],
  lk:1.2, lpos:'tl', legend:[{text:'Fondateurs (1957)',color:F},{text:'1973 (Danemark, Irlande)',color:W73},{text:'Royaume-Uni (1973, sorti en 2020)',color:UK},{text:'1981-1986 (Grèce, Espagne, Portugal)',color:W8x},{text:'1995 (Autriche, Finlande, Suède)',color:W95},{text:'2004 (dix pays, dont l\'Europe centrale)',color:W04},{text:'2007 (Bulgarie, Roumanie)',color:W07},{text:'2013 (Croatie)',color:W13},{text:'Candidats et candidats potentiels',color:CAND}]});

const EZ='#3b6fb6', NE='#5ec2ff', AE='#7ddc8a', RU2='#ff5a5f';
map({ name:'ue-cercles', res:'50m', w:1000, h:820, bbox:[-24,33,46,71], title:'L\'Europe à plusieurs cercles (2026)', k:1.3,
  fills:[{ids:['040','056','100','191','196','233','246','250','276','300','372','380','428','440','442','470','528','620','703','705','724'],color:EZ,op:0.85},
    {ids:['203','208','348','616','642','752'],color:NE,op:0.85},{ids:['578','352','756'],color:AE,op:0.8},{ids:['826'],color:UK,op:0.8},
    {ids:['643','112'],color:RU2,op:0.55}],
  markers:[
    {at:[4.35,50.85],label:'Bruxelles (Commission, Conseil)',color:'#fff',r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[7.75,48.58],label:'Strasbourg (Parlement)',color:'#fff',r:3.5,dx:7,dy:12},
    {at:[6.13,49.61],label:'Luxembourg (Cour de justice)',color:'#fff',r:3,dx:-7,dy:14,anchor:'end'},
    {at:[8.68,50.11],label:'Francfort (BCE)',color:'#fff',r:3.5,dx:7,dy:-6},
    {at:[20.5,54.7],label:'Kaliningrad',color:'#fff',r:3,dx:-7,dy:-6,anchor:'end'},
    {at:[30.5,50.45],label:'Ukraine (en guerre, candidate)',color:'#fff',r:3.5,dx:7,dy:12}
  ],
  labels:[{text:'MÉDITERRANÉE',at:[6,38.6],fs:11},{text:'ATLANTIQUE',at:[-17,46],fs:11},{text:'RUSSIE',at:[40,60],fs:13}],
  lk:1.2, lpos:'tl', legend:[{text:'UE et zone euro (21 pays, Bulgarie en 2026)',color:EZ},{text:'UE hors zone euro (6 pays)',color:NE},{text:'AELE : marché intérieur ou accords (Norvège, Islande, Suisse)',color:AE},{text:'Royaume-Uni (hors UE depuis 2020)',color:UK},{text:'Russie et Biélorussie',color:RU2}]});
}
if (set === 'inde') {
const IN='#f5b942', PK='#7ddc8a', CN='#ff5a5f', VO='#5ec2ff', W='#fff';
map({ name:'inde-voisinage', res:'50m', w:1000, h:880, bbox:[60,5,100,38], title:'L\'Inde et son voisinage : frontières disputées et rivalités', k:1.4,
  fills:[{ids:['356'],color:IN,op:0.8},{ids:['586'],color:PK,op:0.8},{ids:['156'],color:CN,op:0.6},{ids:['050','144','524','064','104','462'],color:VO,op:0.7},{ids:['004'],color:'#9aa5b1',op:0.6}],
  markers:[
    {at:[77.2,28.6],label:'New Delhi',color:W,r:4,dx:7,dy:4},
    {at:[72.88,19.08],label:'Mumbai',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[75.32,34.01],label:'Pahalgam (attentat, 2025)',color:W,r:3.5,dx:-7,dy:16,anchor:'end'},
    {at:[76.13,34.55],label:'Kargil (1999)',color:W,r:3,dx:-7,dy:-6,anchor:'end'},
    {at:[79.4,34.75],label:'Galwan (2020)',color:W,r:3.5,dx:7,dy:-4},
    {at:[79.5,35.3],label:'Aksai Chin (tenu par la Chine)',color:W,r:3,dx:7,dy:-10},
    {at:[89.0,27.3],label:'Doklam (2017)',color:W,r:3,dx:4,dy:16,anchor:'middle'},
    {at:[92.4,27.9],label:'Arunachal Pradesh',color:W,r:3.5,dx:7,dy:4},
    {at:[62.33,25.13],label:'Gwadar (port chinois)',color:W,r:3.5,dx:7,dy:16},
    {at:[81.1,6.12],label:'Hambantota (Sri Lanka)',color:W,r:3.5,dx:7,dy:4},
    {at:[85.3,27.7],label:'Katmandou',color:W,r:3,dx:-7,dy:14,anchor:'end'},
    {at:[90.4,23.8],label:'Dacca',color:W,r:3,dx:7,dy:4}
  ],
  labels:[{text:'INDE',at:[78.5,22],fs:18,color:'#fff'},{text:'PAKISTAN',at:[67.5,28],fs:12},{text:'CHINE',at:[90,33],fs:14},{text:'MER D\'OMAN',at:[64,18],fs:10},{text:'GOLFE DU BENGALE',at:[88,15],fs:10},{text:'TIBET',at:[86,31],fs:11}],
  lk:1.25, lpos:'bl', legend:[{text:'Inde',color:IN},{text:'Pakistan (rival, puissance nucléaire)',color:PK},{text:'Chine (rival, frontière disputée)',color:CN},{text:'Voisins d\'Asie du Sud',color:VO},{text:'Lieu de crise ou point stratégique',color:W}]});

map({ name:'inde-ocean', res:'110m', w:1000, h:760, bbox:[30,-28,122,32], title:'L\'océan Indien : routes, détroits et bases', k:1.35,
  fills:[{ids:['356'],color:IN,op:0.8},{ids:['156'],color:CN,op:0.45}],
  markers:[
    {at:[56.4,26.6],label:'Détroit d\'Ormuz',color:CN,r:4.5,dx:-4,dy:-10,anchor:'end'},
    {at:[43.4,12.6],label:'Bab el-Mandeb',color:CN,r:4.5,dx:-7,dy:16,anchor:'end'},
    {at:[100.5,3.2],label:'Détroit de Malacca',color:CN,r:4.5,dx:7,dy:4},
    {at:[43.15,11.6],label:'Djibouti (base chinoise)',color:'#ff9a76',r:3.5,dx:7,dy:16},
    {at:[62.33,25.13],label:'Gwadar',color:'#ff9a76',r:3.5,dx:0,dy:18,anchor:'middle'},
    {at:[81.1,6.12],label:'Hambantota',color:'#ff9a76',r:3.5,dx:-7,dy:16,anchor:'end'},
    {at:[93.6,19.4],label:'Kyaukpyu',color:'#ff9a76',r:3.5,dx:7,dy:4},
    {at:[60.6,25.3],label:'Chabahar (port indien en Iran)',color:IN,r:3.5,dx:4,dy:-10,anchor:'start'},
    {at:[57.7,19.6],label:'Duqm (Oman, accès indien)',color:IN,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[92.7,11.6],label:'Port Blair (Andaman)',color:IN,r:3.5,dx:7,dy:4},
    {at:[56.6,-10.4],label:'Agaléga (Maurice, piste indienne)',color:IN,r:3.5,dx:7,dy:4},
    {at:[72.4,-7.3],label:'Diego Garcia (base américaine)',color:'#5ec2ff',r:4,dx:7,dy:4}
  ],
  labels:[{text:'OCÉAN INDIEN',at:[78,-15],fs:16},{text:'MER D\'ARABIE',at:[64,14],fs:11},{text:'GOLFE DU BENGALE',at:[88,14],fs:10},{text:'INDE',at:[78.5,22],fs:14,color:'#fff'}],
  lk:1.25, lpos:'bl', legend:[{text:'Détroits stratégiques',color:CN},{text:'Points d\'appui chinois (« collier de perles »)',color:'#ff9a76'},{text:'Points d\'appui indiens',color:IN},{text:'Base américano-britannique',color:'#5ec2ff'}]});
}
if (set === 'moyenorient') {
const W='#fff', IR='#ff5a5f', IL='#5ec2ff', GU='#f5b942', TR='#b48cf2', AR='#7ddc8a', PA='#9be7a8';
map({ name:'mo-carte', res:'50m', w:1000, h:900, bbox:[24,11,64,42], title:'Le Moyen-Orient en 2026', k:1.4,
  fills:[{ids:['364'],color:IR,op:0.7},{ids:['376'],color:IL,op:0.85},{ids:['275'],color:PA,op:0.9},{ids:['682','784','634','048','414','512'],color:GU,op:0.75},{ids:['792'],color:TR,op:0.7},{ids:['818','760','368','400','422','887'],color:AR,op:0.6}],
  markers:[
    {at:[35.22,31.78],label:'Jérusalem',color:W,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[39.83,21.42],label:'La Mecque',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[46.7,24.7],label:'Riyad',color:W,r:3.5,dx:7,dy:4},
    {at:[51.39,35.69],label:'Téhéran',color:W,r:3.5,dx:7,dy:-4},
    {at:[44.37,33.31],label:'Bagdad',color:W,r:3.5,dx:7,dy:4},
    {at:[36.29,33.51],label:'Damas',color:W,r:3.5,dx:7,dy:4},
    {at:[31.24,30.04],label:'Le Caire',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[32.86,39.93],label:'Ankara',color:W,r:3.5,dx:7,dy:4},
    {at:[44.2,15.35],label:'Sanaa',color:W,r:3.5,dx:7,dy:4},
    {at:[56.4,26.6],label:'Ormuz',color:IR,r:5,dx:7,dy:-6},
    {at:[43.4,12.6],label:'Bab el-Mandeb',color:IR,r:5,dx:7,dy:12},
    {at:[32.55,30.0],label:'Canal de Suez',color:IR,r:4.5,dx:-7,dy:-10,anchor:'end'},
    {at:[28.98,41.01],label:'Bosphore',color:IR,r:4,dx:7,dy:-4}
  ],
  labels:[{text:'IRAN',at:[54,32.5],fs:15,color:'#fff'},{text:'ARABIE SAOUDITE',at:[45,23],fs:13,color:'#fff'},{text:'TURQUIE',at:[35,39],fs:13,color:'#fff'},{text:'ÉGYPTE',at:[29.5,26.5],fs:12,color:'#fff'},{text:'IRAK',at:[43.5,32.2],fs:11,color:'#fff'},{text:'SYRIE',at:[38.6,35.2],fs:10,color:'#fff'},{text:'GOLFE',at:[51.6,27.4],fs:10},{text:'MER ROUGE',at:[37.6,20.6],fs:10},{text:'MÉDITERRANÉE',at:[29,34],fs:11},{text:'MER CASPIENNE',at:[51,40.5],fs:10}],
  lk:1.25, lpos:'bl', legend:[{text:'Iran',color:IR},{text:'Israël',color:IL},{text:'Territoires palestiniens',color:PA},{text:'Monarchies du Golfe',color:GU},{text:'Turquie',color:TR},{text:'Républiques arabes du Levant, Égypte, Irak, Yémen',color:AR},{text:'Détroits et canaux stratégiques',color:IR}]});

map({ name:'mo-sykespicot', res:'50m', w:1000, h:780, bbox:[27,28,50,42.5], title:'Les accords Sykes-Picot (1916)', k:1.35,
  polys:[
    {coords:[[32.5,38.6],[40,39.8],[40,38.2],[37.6,36.9],[36.7,35.8],[36.4,34.4],[36.0,33.3],[35.1,33.1],[35.5,34.5],[35.75,35.5],[35.6,36.55],[34.0,36.4],[32.5,36.3],[32.5,38.6]],color:'#3b6fb6',op:0.85},
    {coords:[[37.6,36.9],[40,38.2],[44.5,37.2],[45.5,35.6],[42.5,34.2],[39.5,32.6],[37.2,32.3],[36.0,33.3],[36.4,34.4],[36.7,35.8],[37.6,36.9]],color:'#5ec2ff',op:0.6},
    {coords:[[35.6,33.0],[37.2,32.3],[39.5,32.6],[42.5,34.2],[45.5,35.6],[46.2,34.8],[44.5,33.4],[43,32],[39,29.5],[35.0,29.5],[34.3,30.8],[35.6,31.5],[35.6,33.0]],color:'#ff9a76',op:0.55},
    {coords:[[44.5,33.4],[46.2,34.8],[48.5,32],[48.5,29.8],[47.5,29.5],[46,31],[43,32],[44.5,33.4]],color:'#ff5a5f',op:0.8},
    {coords:[[34.0,33.2],[35.6,33.0],[35.6,31.5],[34.3,31.2],[33.8,31.6],[34.0,33.2]],color:'#c9a26b',op:0.95},
    {coords:[[38.5,41.4],[42.5,41.6],[44.6,39.6],[44,38],[41.5,38.3],[39,39.8],[38.5,41.4]],color:'#7ddc8a',op:0.6}
  ],
  markers:[
    {at:[36.29,33.51],label:'Damas',color:W,r:3.5,dx:7,dy:4},
    {at:[37.16,36.2],label:'Alep',color:W,r:3.5,dx:7,dy:4},
    {at:[43.13,36.34],label:'Mossoul',color:W,r:3.5,dx:7,dy:-4},
    {at:[44.37,33.31],label:'Bagdad',color:W,r:3.5,dx:7,dy:4},
    {at:[47.8,30.5],label:'Bassora',color:W,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[35.5,33.89],label:'Beyrouth',color:W,r:3,dx:-7,dy:-4,anchor:'end'},
    {at:[35.22,31.78],label:'Jérusalem',color:W,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[35.0,32.8],label:'Haïfa',color:W,r:3,dx:-7,dy:-2,anchor:'end'},
    {at:[35.32,36.99],label:'Adana',color:W,r:3,dx:-6,dy:-6,anchor:'end'},
    {at:[41.27,39.9],label:'Erzurum',color:W,r:3,dx:7,dy:4}
  ],
  labels:[{text:'Zone bleue',at:[34.6,37.9],fs:11,color:'#fff'},{text:'Zone A',at:[40.4,35.6],fs:12,color:'#fff'},{text:'Zone B',at:[39.5,30.8],fs:12,color:'#fff'},{text:'Zone rouge',at:[46.6,31.4],fs:11,color:'#fff'},{text:'Zone russe',at:[41.7,40.4],fs:11,color:'#fff'},{text:'EMPIRE OTTOMAN',at:[30.2,38.2],fs:11},{text:'PERSE',at:[49,36.5],fs:12},{text:'ARABIE',at:[42,29],fs:12},{text:'MÉDITERRANÉE',at:[31,34],fs:11}],
  lk:1.2, lpos:'tl', legend:[{text:'Zone bleue : administration française directe',color:'#3b6fb6'},{text:'Zone A : influence française',color:'#5ec2ff'},{text:'Zone B : influence britannique',color:'#ff9a76'},{text:'Zone rouge : administration britannique directe',color:'#ff5a5f'},{text:'Zone brune : administration internationale (Palestine)',color:'#c9a26b'},{text:'Zone promise à la Russie',color:'#7ddc8a'}]});

map({ name:'mo-israel', res:'10m', w:800, h:1000, bbox:[33.9,29.4,36.9,33.45], title:'Israël et les territoires palestiniens', k:1.3,
  fills:[{ids:['376'],color:IL,op:0.75},{ids:['275'],color:PA,op:0.9},{ids:['818','400','760','422'],color:'#9aa5b1',op:0.35}],
  polys:[{coords:[[35.69,33.28],[35.86,33.34],[35.96,32.9],[35.88,32.68],[35.65,32.72],[35.69,33.28]],color:'#f5b942',op:0.85}],
  markers:[
    {at:[35.22,31.78],label:'Jérusalem',color:W,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[34.78,32.08],label:'Tel-Aviv',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[34.99,32.8],label:'Haïfa',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[35.2,31.9],label:'Ramallah',color:W,r:3,dx:8,dy:-2},
    {at:[35.1,31.53],label:'Hébron',color:W,r:3,dx:8,dy:6},
    {at:[35.26,32.22],label:'Naplouse',color:W,r:3,dx:8,dy:2},
    {at:[34.47,31.5],label:'Gaza',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[34.25,31.3],label:'Rafah',color:W,r:3,dx:-8,dy:10,anchor:'end'},
    {at:[34.95,29.56],label:'Eilat',color:W,r:3,dx:8,dy:4},
    {at:[35.76,32.98],label:'Golan',color:W,r:0.1,dx:10,dy:-2},
    {at:[36.29,33.4],label:'Damas',color:W,r:3,dx:-6,dy:14,anchor:'end'},
    {at:[35.93,31.95],label:'Amman',color:W,r:3.5,dx:8,dy:4}
  ],
  labels:[{text:'ISRAËL',at:[34.85,30.6],fs:13,color:'#fff'},{text:'CISJORDANIE',at:[35.33,32.05],fs:8.5,color:'#0e2a47'},{text:'SINAÏ (Égypte)',at:[34.3,29.9],fs:10},{text:'JORDANIE',at:[36.35,30.9],fs:11},{text:'MÉDITERRANÉE',at:[34.25,32.6],fs:10},{text:'Mer Morte',at:[35.85,31.45],fs:8}],
  lk:1.15, lpos:'bl', legend:[{text:'Israël (lignes de 1949)',color:IL},{text:'Cisjordanie et Gaza',color:PA},{text:'Golan (pris à la Syrie en 1967, annexé en 1981)',color:'#f5b942'}]});

map({ name:'mo-iran2026', res:'50m', w:1000, h:820, bbox:[27,11,64,40], title:'L\'Iran, son « axe » et la guerre de 2026', k:1.4,
  fills:[{ids:['364'],color:IR,op:0.7},{ids:['376'],color:IL,op:0.85},{ids:['682','784','634','048','414','512'],color:GU,op:0.6},{ids:['368','422','887'],color:'#ff9a76',op:0.55}],
  lines:[{coords:[[49.68,25.94],[46.5,24.6],[42,24.2],[38.06,24.09]],color:'#fff',width:1.6,dash:'5 4'}],
  markers:[
    {at:[56.4,26.6],label:'Détroit d\'Ormuz',color:IR,r:5,dx:7,dy:-8},
    {at:[43.4,12.6],label:'Bab el-Mandeb',color:IR,r:5,dx:7,dy:4},
    {at:[51.39,35.69],label:'Téhéran',color:W,r:3.5,dx:7,dy:-4},
    {at:[51.72,33.72],label:'Natanz',color:W,r:3,dx:7,dy:4},
    {at:[50.98,34.88],label:'Fordo',color:W,r:3,dx:-7,dy:-4,anchor:'end'},
    {at:[52.0,27.5],label:'South Pars',color:W,r:3,dx:-6,dy:-8,anchor:'end'},
    {at:[51.53,25.92],label:'Ras Laffan',color:W,r:3,dx:7,dy:-4},
    {at:[51.32,25.12],label:'Al-Udeid (base US)',color:IL,r:3.5,dx:7,dy:12},
    {at:[50.6,26.2],label:'Bahreïn (5e flotte)',color:IL,r:3.5,dx:-7,dy:-10,anchor:'end'},
    {at:[49.68,25.94],label:'Abqaiq',color:W,r:3,dx:-8,dy:14,anchor:'end'},
    {at:[38.06,24.09],label:'Yanbu (oléoduc Est-Ouest)',color:W,r:3.5,dx:-7,dy:16,anchor:'middle'},
    {at:[35.5,33.89],label:'Hezbollah (Liban)',color:'#ff9a76',r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[44.2,15.35],label:'Houthis (Sanaa)',color:'#ff9a76',r:3.5,dx:7,dy:4},
    {at:[44.37,33.31],label:'Milices irakiennes',color:'#ff9a76',r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[34.47,31.5],label:'Gaza (Hamas)',color:'#ff9a76',r:3.5,dx:-7,dy:12,anchor:'end'}
  ],
  labels:[{text:'IRAN',at:[55,32],fs:15,color:'#fff'},{text:'ARABIE SAOUDITE',at:[44.5,21.5],fs:12,color:'#fff'},{text:'GOLFE',at:[51.8,27.6],fs:10},{text:'MER ROUGE',at:[38,19],fs:10}],
  lk:1.25, lpos:'tl', legend:[{text:'Iran (République islamique)',color:IR},{text:'Pays où agissent des membres de l\'« axe de la résistance »',color:'#ff9a76'},{text:'Monarchies du Golfe, frappées en 2026',color:GU},{text:'Israël et bases américaines',color:IL},{text:'Oléoduc saoudien Est-Ouest (contournement d\'Ormuz)',color:'#fff'}]});
}
if (set === 'afrique') {
const W='#fff', WAR='#ff5a5f', AES='#f5b942', COUP='#b48cf2', PW='#5ec2ff';
map({ name:'afr-carte', res:'50m', w:820, h:900, bbox:[-24,-36,60,38], title:'L\'Afrique en 2026 : guerres, juntes et puissances', k:1.7,
  fills:[{ids:['729','180','706','231','232','728'],color:WAR,op:0.7},{ids:['466','854','562'],color:AES,op:0.8},{ids:['324','624','266','148','450'],color:COUP,op:0.7},{ids:['818','566','710','404','504','012'],color:PW,op:0.55}],
  markers:[
    {at:[38.74,9.03],label:'Addis-Abeba (UA)',color:W,r:3.5,dx:-8,dy:16,anchor:'end'},
    {at:[31.24,30.04],label:'Le Caire',color:W,r:3.5,dx:7,dy:-4},
    {at:[7.49,9.06],label:'Abuja',color:W,r:3.5,dx:7,dy:-4},
    {at:[28.19,-25.75],label:'Pretoria',color:W,r:3.5,dx:7,dy:4},
    {at:[15.31,-4.33],label:'Kinshasa',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[36.82,-1.29],label:'Nairobi',color:W,r:3.5,dx:7,dy:4},
    {at:[-8.0,12.64],label:'Bamako',color:W,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[32.53,15.6],label:'Khartoum',color:W,r:3.5,dx:-7,dy:-4,anchor:'end'},
    {at:[25.35,13.63],label:'El-Fasher',color:WAR,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[29.22,-1.68],label:'Goma',color:WAR,r:3.5,dx:7,dy:4},
    {at:[43.15,11.6],label:'Djibouti (bases)',color:PW,r:4.5,dx:8,dy:12},
    {at:[43.4,12.6],label:'Bab el-Mandeb',color:WAR,r:4,dx:8,dy:-6},
    {at:[32.55,30.0],label:'Suez',color:WAR,r:4,dx:7,dy:10},
    {at:[-5.6,35.95],label:'Gibraltar',color:WAR,r:4,dx:7,dy:-4},
    {at:[18.47,-34.36],label:'Cap de Bonne-Espérance',color:WAR,r:4,dx:8,dy:10}
  ],
  labels:[{text:'SAHARA',at:[8,24],fs:13},{text:'OCÉAN ATLANTIQUE',at:[-12,-8],fs:11},{text:'OCÉAN INDIEN',at:[47,-13],fs:11},{text:'AES',at:[1,16.6],fs:12,color:'#0e2a47'},{text:'SOUDAN',at:[30.5,19.5],fs:10,color:'#fff'},{text:'RD CONGO',at:[23,-2],fs:10,color:'#fff'}],
  lk:1.2, lpos:'bl', legend:[{text:'Guerres majeures en 2026',color:WAR},{text:'Juntes de l\'AES (Mali, Burkina, Niger)',color:AES},{text:'Pouvoirs issus d\'un putsch depuis 2021',color:COUP},{text:'Puissances régionales',color:PW},{text:'Détroits et caps stratégiques',color:WAR}]});

map({ name:'afr-ressources', res:'50m', w:820, h:900, bbox:[-24,-36,60,38], title:'Les richesses de l\'Afrique et la nouvelle ruée', k:1.7,
  fills:[{ids:['180','894'],color:'#c9a26b',op:0.5}],
  lines:[{coords:[[13.54,-12.35],[16.9,-12.4],[22.2,-10.7],[25.47,-10.71],[27.48,-11.66]],color:'#5ec2ff',width:2.4},
         {coords:[[28.68,-13.97],[31.2,-10.2],[33.46,-8.9],[37.3,-7.3],[39.28,-6.8]],color:'#ff5a5f',width:2.4,dash:'6 4'}],
  markers:[
    {at:[25.47,-10.71],label:'Katanga : cuivre, cobalt',color:'#c9a26b',r:5,dx:0,dy:-14,anchor:'middle'},
    {at:[28.95,-1.55],label:'Kivu : coltan, or',color:'#c9a26b',r:4.5,dx:8,dy:-6},
    {at:[-8.9,8.6],label:'Simandou : fer',color:'#c9a26b',r:4.5,dx:0,dy:-10,anchor:'middle'},
    {at:[7.38,18.74],label:'Arlit : uranium',color:'#c9a26b',r:4.5,dx:8,dy:4},
    {at:[6.0,4.8],label:'Delta du Niger : pétrole',color:'#333',r:4.5,dx:8,dy:2},
    {at:[12.2,-6.5],label:'Angola : pétrole',color:'#333',r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[6.07,31.68],label:'Hassi Messaoud : pétrole, gaz',color:'#333',r:4.5,dx:8,dy:4},
    {at:[18.5,29.0],label:'Libye : pétrole',color:'#333',r:4.5,dx:8,dy:16},
    {at:[40.55,-10.8],label:'Cabo Delgado : GNL',color:'#333',r:4.5,dx:-6,dy:20,anchor:'middle'},
    {at:[28.2,-25.0],label:'Bushveld : platine, chrome',color:'#c9a26b',r:4.5,dx:8,dy:4},
    {at:[31.0,-19.5],label:'Zimbabwe : lithium',color:'#c9a26b',r:4,dx:8,dy:4},
    {at:[-1.67,6.2],label:'Ghana : or',color:'#ffd84a',r:4,dx:6,dy:-8},
    {at:[-5.5,6.9],label:'Côte d\'Ivoire : cacao',color:'#7ddc8a',r:4,dx:0,dy:22,anchor:'middle'},
    {at:[-6.9,32.88],label:'Maroc : phosphates',color:'#7ddc8a',r:4,dx:0,dy:-10,anchor:'middle'},
    {at:[35.09,11.21],label:'GERD (barrage)',color:'#5ec2ff',r:4.5,dx:8,dy:-4},
    {at:[13.54,-12.35],label:'Lobito',color:'#5ec2ff',r:4,dx:-7,dy:14,anchor:'end'},
    {at:[39.28,-6.8],label:'Dar es-Salaam',color:'#ff5a5f',r:4,dx:8,dy:4}
  ],
  labels:[{text:'OCÉAN ATLANTIQUE',at:[-10,-18],fs:11},{text:'OCÉAN INDIEN',at:[52,-28],fs:11},{text:'SAHARA',at:[10,22],fs:13}],
  lk:1.2, lpos:'bl', legend:[{text:'Minerais (« ceinture du cuivre » en beige)',color:'#c9a26b'},{text:'Hydrocarbures',color:'#333'},{text:'Produits agricoles et phosphates',color:'#7ddc8a'},{text:'Corridor de Lobito (soutien américain et européen)',color:'#5ec2ff'},{text:'TAZARA (chemin de fer chinois, en rénovation)',color:'#ff5a5f'}]});
}
if (set === 'indopacifique') {
const W='#fff', CN='#ff5a5f', Q='#5ec2ff', AS='#7ddc8a', KO='#b48cf2';
map({ name:'ip-carte', res:'110m', w:1000, h:760, bbox:[38,-45,180,48], title:'L\'Indo-Pacifique : puissances, détroits et bases', k:1.4,
  fills:[{ids:['156'],color:CN,op:0.65},{ids:['356','392','036'],color:Q,op:0.6},{ids:['608','704','360','458','764','104','116','418','702','096'],color:AS,op:0.55},{ids:['410','408','158'],color:KO,op:0.7}],
  lines:[{coords:[[130.5,33],[127.7,26.3],[121.5,25],[120.9,18.5],[119,10],[117.5,6.5],[115,4.5]],color:'#ffd84a',width:2,dash:'6 4'},
         {coords:[[139.7,35],[142,27],[144.8,13.4],[134.5,7.5],[131,-2]],color:'#ffd84a',width:1.4,dash:'2 4'}],
  markers:[
    {at:[56.4,26.6],label:'Ormuz',color:CN,r:4.5,dx:-7,dy:-6,anchor:'end'},
    {at:[43.4,12.6],label:'Bab el-Mandeb',color:CN,r:4.5,dx:6,dy:14},
    {at:[101.5,2.5],label:'Malacca',color:CN,r:4.5,dx:8,dy:14},
    {at:[105.8,-6.0],label:'Sonde',color:CN,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[115.7,-8.6],label:'Lombok',color:CN,r:3.5,dx:7,dy:12},
    {at:[119.5,24.2],label:'Détroit de Taïwan',color:CN,r:4.5,dx:-7,dy:-8,anchor:'end'},
    {at:[144.8,13.45],label:'Guam (base US)',color:Q,r:4,dx:7,dy:4},
    {at:[72.4,-7.3],label:'Diego Garcia (base US)',color:Q,r:4,dx:-7,dy:4,anchor:'end'},
    {at:[130.84,-12.46],label:'Darwin',color:Q,r:3.5,dx:7,dy:4},
    {at:[127.7,26.3],label:'Okinawa',color:Q,r:3.5,dx:7,dy:8},
    {at:[103.7,10.5],label:'Ream (Chine)',color:CN,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[62.3,25.1],label:'Gwadar (Chine)',color:CN,r:3.5,dx:7,dy:8},
    {at:[81.1,6.1],label:'Hambantota (Chine)',color:CN,r:3.5,dx:7,dy:10},
    {at:[160,-9.4],label:'Îles Salomon',color:W,r:3.5,dx:7,dy:4},
    {at:[166.4,-22.3],label:'Nouvelle-Calédonie (Fr.)',color:W,r:3.5,dx:0,dy:18,anchor:'middle'},
    {at:[55.5,-21.1],label:'La Réunion (Fr.)',color:W,r:3.5,dx:7,dy:4}
  ],
  labels:[{text:'OCÉAN INDIEN',at:[78,-25],fs:13},{text:'OCÉAN PACIFIQUE',at:[160,15],fs:13},{text:'CHINE',at:[102,35],fs:13,color:'#fff'},{text:'INDE',at:[78,22],fs:12,color:'#fff'},{text:'AUSTRALIE',at:[133,-26],fs:13,color:'#fff'},{text:'JAPON',at:[146,40],fs:11},{text:'ASEAN',at:[123.5,-4.5],fs:11}],
  lk:1.15, lpos:'bl', legend:[{text:'Chine',color:CN},{text:'Membres asiatiques du Quad (Inde, Japon, Australie)',color:Q},{text:'ASEAN',color:AS},{text:'Corées et Taïwan',color:KO},{text:'Première chaîne d\'îles (tirets) et deuxième (pointillés)',color:'#ffd84a'},{text:'Détroits et ports chinois',color:CN}]});

map({ name:'ip-nordest', res:'50m', w:900, h:900, bbox:[117,21,150,46], title:'L\'Asie du Nord-Est : Corées, Japon, Taïwan', k:1.6,
  fills:[{ids:['156'],color:CN,op:0.5},{ids:['408'],color:'#ff9a76',op:0.8},{ids:['410'],color:KO,op:0.75},{ids:['392'],color:Q,op:0.7},{ids:['158'],color:AS,op:0.85},{ids:['643'],color:'#9aa5b1',op:0.4}],
  lines:[{coords:[[124.7,37.7],[126.1,37.75],[126.7,37.95],[127.2,38.3],[128.35,38.6]],color:'#fff',width:2.2}],
  markers:[
    {at:[125.75,39.03],label:'Pyongyang',color:W,r:3.5,dx:-7,dy:-4,anchor:'end'},
    {at:[126.98,37.57],label:'Séoul',color:W,r:3.5,dx:7,dy:12},
    {at:[129.4,41.3],label:'Punggye-ri (essais nucléaires)',color:'#ff5a5f',r:3.5,dx:7,dy:-4},
    {at:[139.69,35.69],label:'Tokyo',color:W,r:3.5,dx:7,dy:4},
    {at:[127.77,26.35],label:'Okinawa (bases US)',color:W,r:3.5,dx:7,dy:4},
    {at:[123.5,25.75],label:'Senkaku / Diaoyu',color:'#ffd84a',r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[121.56,25.03],label:'Taipei',color:W,r:3.5,dx:7,dy:4},
    {at:[131.87,37.24],label:'Dokdo / Takeshima',color:'#ffd84a',r:3.5,dx:7,dy:-6},
    {at:[146.5,43.8],label:'Kouriles du Sud',color:'#ffd84a',r:4,dx:-7,dy:-8,anchor:'end'},
    {at:[121.47,31.23],label:'Shanghai',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[131.9,43.1],label:'Vladivostok',color:W,r:3.5,dx:7,dy:4}
  ],
  labels:[{text:'CORÉE DU NORD',at:[126.3,40.4],fs:9.5,color:'#0e2a47'},{text:'CORÉE DU SUD',at:[128,36.2],fs:9.5,color:'#fff'},{text:'JAPON',at:[138.3,36.4],fs:12,color:'#0e2a47'},{text:'CHINE',at:[120,34.5],fs:13,color:'#fff'},{text:'TAÏWAN',at:[120.9,23.3],fs:9,color:'#0e2a47'},{text:'MER DU JAPON',at:[134.5,40.5],fs:10},{text:'MER DE CHINE ORIENTALE',at:[125.5,29.5],fs:10},{text:'OCÉAN PACIFIQUE',at:[144,29],fs:11},{text:'RUSSIE',at:[136,46.3],fs:11}],
  lk:1.15, lpos:'tl', legend:[{text:'Corée du Nord',color:'#ff9a76'},{text:'Corée du Sud',color:KO},{text:'Japon',color:Q},{text:'Taïwan',color:AS},{text:'Îles disputées',color:'#ffd84a'},{text:'Ligne de démarcation (DMZ)',color:'#fff'}]});
}
if (set === 'amlat') {
const W='#fff', L='#ff5a5f', R='#5ec2ff', AU='#b48cf2', VE='#f5b942';
map({ name:'amlat-carte', res:'110m', w:820, h:1000, bbox:[-118,-56,-34,33], title:'L\'Amérique latine en 2026 : gouvernements et points chauds', k:1.5,
  fills:[{ids:['076','484','858','320'],color:L,op:0.6},{ids:['032','152','170','604','218','068','600','222','340','591'],color:R,op:0.55},{ids:['192','558'],color:AU,op:0.75},{ids:['862'],color:VE,op:0.8}],
  markers:[
    {at:[-66.9,10.5],label:'Caracas',color:VE,r:4,dx:7,dy:-5},
    {at:[-82.37,23.13],label:'La Havane',color:AU,r:4,dx:7,dy:-5},
    {at:[-79.68,9.1],label:'Canal de Panama',color:W,r:4.5,dx:-8,dy:14,anchor:'end'},
    {at:[-72.33,18.54],label:'Port-au-Prince',color:W,r:3.5,dx:7,dy:14},
    {at:[-47.88,-15.79],label:'Brasília',color:W,r:3.5,dx:7,dy:4},
    {at:[-99.13,19.43],label:'Mexico',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[-58.38,-34.6],label:'Buenos Aires',color:W,r:3.5,dx:7,dy:4},
    {at:[-74.07,4.71],label:'Bogotá',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[-77.04,-12.05],label:'Lima',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[-77.27,-11.58],label:'Chancay (port chinois)',color:L,r:4,dx:-7,dy:-8,anchor:'end'},
    {at:[-70.67,-33.45],label:'Santiago',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[-59.5,-51.7],label:'Malouines (R.-U.)',color:W,r:4,dx:8,dy:4},
    {at:[-52.65,5.16],label:'Kourou (France)',color:W,r:4,dx:8,dy:4},
    {at:[-59.5,6.5],label:'Essequibo',color:VE,r:4,dx:8,dy:-4},
    {at:[-75.15,19.9],label:'Guantánamo',color:R,r:3.5,dx:-8,dy:-6,anchor:'end'}
  ],
  labels:[{text:'OCÉAN PACIFIQUE',at:[-100,-20],fs:12},{text:'OCÉAN ATLANTIQUE',at:[-44,-30],fs:11},{text:'MER DES CARAÏBES',at:[-76,14.5],fs:9},{text:'AMAZONIE',at:[-62,-5],fs:11,color:'#fff'}],
  lk:1.2, lpos:'bl', legend:[{text:'Gauche et centre-gauche',color:L},{text:'Droite et centre-droit',color:R},{text:'Régimes autoritaires (Cuba, Nicaragua)',color:AU},{text:'Venezuela : transition sous tutelle américaine',color:VE}]});

map({ name:'amlat-ressources', res:'110m', w:820, h:1000, bbox:[-118,-56,-34,33], title:'Ressources et trafics : l\'Amérique latine convoitée', k:1.5,
  fills:[{ids:['032','068','152'],color:'#c9a26b',op:0.35}],
  lines:[{coords:[[-75,4],[-79,8.5],[-84,12],[-88,15],[-92,17],[-97,22],[-99,26.5],[-104,30]],color:'#ff5a5f',width:2.4,dash:'6 4'},
         {coords:[[-75,4],[-74,11],[-72,15],[-73,19.5],[-77,24.5],[-80.2,25.8]],color:'#ff5a5f',width:2,dash:'6 4'},
         {coords:[[-78,-2],[-82,-1],[-90,4],[-97,12],[-102,17]],color:'#ff5a5f',width:2,dash:'2 4'}],
  markers:[
    {at:[-64,8.2],label:'Orénoque : 1res réserves de pétrole',color:'#333',r:5,dx:6,dy:-10},
    {at:[-57.5,8],label:'Guyana : champ Stabroek',color:'#333',r:4.5,dx:8,dy:6},
    {at:[-41,-24.5],label:'Brésil : pré-sal',color:'#333',r:4.5,dx:-8,dy:14,anchor:'end'},
    {at:[-69,-38.5],label:'Vaca Muerta : gaz et pétrole de schiste',color:'#333',r:4.5,dx:8,dy:4},
    {at:[-67.5,-21.5],label:'« Triangle du lithium »',color:'#c9a26b',r:5,dx:8,dy:4},
    {at:[-68.9,-22.3],label:'Chili : cuivre (Chuquicamata)',color:'#c9a26b',r:4,dx:-8,dy:12,anchor:'end'},
    {at:[-72,-14.5],label:'Pérou : cuivre, or',color:'#c9a26b',r:4,dx:-8,dy:4,anchor:'end'},
    {at:[-55,-13],label:'Mato Grosso : soja',color:'#7ddc8a',r:4.5,dx:8,dy:4},
    {at:[-63,-4],label:'Amazonie : forêt, déforestation',color:'#7ddc8a',r:4.5,dx:8,dy:4},
    {at:[-75,4.3],label:'Colombie : coca',color:'#ff5a5f',r:4.5,dx:8,dy:10},
    {at:[-79.68,9.1],label:'Canal de Panama',color:'#5ec2ff',r:4.5,dx:-8,dy:16,anchor:'end'},
    {at:[-77.27,-11.58],label:'Chancay',color:'#5ec2ff',r:4,dx:-7,dy:4,anchor:'end'},
    {at:[-79.9,-2.2],label:'Guayaquil',color:'#ff5a5f',r:4,dx:-7,dy:4,anchor:'end'},
    {at:[-107.4,24.8],label:'Sinaloa',color:'#ff5a5f',r:4,dx:-7,dy:4,anchor:'end'}
  ],
  labels:[{text:'OCÉAN PACIFIQUE',at:[-102,-25],fs:12},{text:'OCÉAN ATLANTIQUE',at:[-44,-32],fs:11},{text:'ÉTATS-UNIS',at:[-98,31.5],fs:10}],
  lk:1.2, lpos:'bl', legend:[{text:'Minerais (lithium en beige : Argentine, Bolivie, Chili)',color:'#c9a26b'},{text:'Hydrocarbures',color:'#333'},{text:'Agriculture et forêt',color:'#7ddc8a'},{text:'Routes de la cocaïne vers les États-Unis',color:'#ff5a5f'},{text:'Grands ports et canal',color:'#5ec2ff'}]});
}
if (set === 'asiecentrale') {
const W='#fff', C5='#7ddc8a', CA='#f5b942', RU='#ff5a5f', CN='#b48cf2', PL='#5ec2ff';
map({ name:'ac-carte', res:'50m', w:1000, h:720, bbox:[38,34,88,56], title:'Asie centrale et Caucase : le cœur de l\'Eurasie', k:1.4,
  fills:[{ids:['398','860','795','417','762'],color:C5,op:0.55},{ids:['268','051','031'],color:CA,op:0.7},{ids:['643'],color:RU,op:0.35},{ids:['156'],color:CN,op:0.4}],
  lines:[{coords:[[49.87,40.4],[46.5,41.3],[44.8,41.7],[42.5,41.3],[39,40.5],[35.8,37]],color:PL,width:2.4},
         {coords:[[61.5,37.6],[63.5,39.2],[66,40.5],[69.2,41.3],[73,43],[76.9,43.3],[80.3,44.2],[84,44.5]],color:CN,width:2.2,dash:'6 4'},
         {coords:[[51.3,43.6],[53,41.5],[52.9,40],[49.87,40.4]],color:PL,width:1.6,dash:'2 4'}],
  markers:[
    {at:[49.87,40.4],label:'Bakou',color:W,r:3.5,dx:7,dy:12},
    {at:[44.8,41.72],label:'Tbilissi',color:W,r:3.5,dx:0,dy:-9,anchor:'middle'},
    {at:[44.51,40.18],label:'Erevan',color:W,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[71.45,51.17],label:'Astana',color:W,r:3.5,dx:7,dy:-4},
    {at:[76.9,43.24],label:'Almaty',color:W,r:3.5,dx:7,dy:12},
    {at:[69.24,41.3],label:'Tachkent',color:W,r:3.5,dx:7,dy:-6},
    {at:[74.6,42.87],label:'Bichkek',color:W,r:3.5,dx:0,dy:-9,anchor:'middle'},
    {at:[68.78,38.56],label:'Douchanbé',color:W,r:3.5,dx:7,dy:10},
    {at:[58.38,37.95],label:'Achgabat',color:W,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[66.97,39.65],label:'Samarcande',color:W,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[63.3,45.6],label:'Baïkonour',color:RU,r:4,dx:7,dy:-4},
    {at:[59.6,45.3],label:'Mer d\'Aral',color:PL,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[71.8,40.8],label:'Vallée de Ferghana',color:W,r:3.5,dx:0,dy:18,anchor:'middle'},
    {at:[80.3,44.2],label:'Khorgos (frontière chinoise)',color:CN,r:4,dx:-4,dy:-10,anchor:'middle'},
    {at:[51.3,43.6],label:'Aktaou',color:PL,r:3.5,dx:7,dy:-4},
    {at:[45.4,39.2],label:'Nakhitchevan',color:CA,r:3.5,dx:-7,dy:16,anchor:'end'}
  ],
  labels:[{text:'MER CASPIENNE',at:[50.6,42.3],fs:10},{text:'KAZAKHSTAN',at:[67,48.5],fs:13,color:'#0e2a47'},{text:'RUSSIE',at:[62,54.3],fs:12},{text:'CHINE',at:[85,40],fs:12},{text:'IRAN',at:[55,35.3],fs:11},{text:'AFGHANISTAN',at:[66,35],fs:10},{text:'TURQUIE',at:[41.2,37.4],fs:10}],
  lk:1.2, lpos:'tl', legend:[{text:'Les cinq républiques d\'Asie centrale',color:C5},{text:'Caucase du Sud (Géorgie, Arménie, Azerbaïdjan)',color:CA},{text:'Oléoduc Bakou-Tbilissi-Ceyhan',color:PL},{text:'Corridor médian (transcaspien)',color:PL},{text:'Gazoduc Asie centrale-Chine',color:CN}]});

map({ name:'ac-caucase', res:'50m', w:900, h:700, bbox:[39.5,38.2,50.6,44.2], title:'Le Caucase du Sud : conflits gelés et nouvelles routes', k:1.6,
  fills:[{ids:['268'],color:'#5ec2ff',op:0.5},{ids:['051'],color:'#f5b942',op:0.7},{ids:['031'],color:'#7ddc8a',op:0.55},{ids:['643'],color:'#ff5a5f',op:0.3}],
  lines:[{coords:[[46.9,39.25],[46.55,38.95],[46.25,38.9],[45.9,39.05],[45.5,39.2]],color:'#ff5a5f',width:3},
         {coords:[[49.87,40.4],[47.5,40.9],[46.3,41.3],[44.8,41.7],[43.2,41.4],[42.2,41.4]],color:'#fff',width:1.6,dash:'6 4'}],
  markers:[
    {at:[41.0,43.0],label:'Abkhazie (occupée par la Russie)',color:'#ff5a5f',r:5,dx:6,dy:-10},
    {at:[44.0,42.3],label:'Ossétie du Sud (occupée)',color:'#ff5a5f',r:5,dx:8,dy:-6},
    {at:[46.75,39.82],label:'Haut-Karabakh (repris en 2023)',color:'#7ddc8a',r:5,dx:8,dy:4},
    {at:[46.25,38.9],label:'Meghri : « route Trump » (TRIPP)',color:'#ff5a5f',r:4.5,dx:0,dy:20,anchor:'middle'},
    {at:[44.8,41.72],label:'Tbilissi',color:'#fff',r:3.5,dx:7,dy:-6},
    {at:[44.51,40.18],label:'Erevan',color:'#fff',r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[49.87,40.4],label:'Bakou',color:'#fff',r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[45.4,39.2],label:'Nakhitchevan',color:'#fff',r:3.5,dx:0,dy:-10,anchor:'middle'},
    {at:[43.85,40.79],label:'Gyumri (base russe)',color:'#ff5a5f',r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[41.64,41.64],label:'Batoumi',color:'#fff',r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[41.55,42.15],label:'Anaklia',color:'#5ec2ff',r:3.5,dx:7,dy:4},
    {at:[45.69,43.32],label:'Grozny (Tchétchénie)',color:'#ff5a5f',r:3.5,dx:7,dy:-4}
  ],
  labels:[{text:'MER NOIRE',at:[40.2,42.5],fs:11},{text:'MER CASPIENNE',at:[50.3,41.8],fs:10},{text:'GÉORGIE',at:[43,42],fs:11,color:'#0e2a47'},{text:'ARMÉNIE',at:[44.9,40.5],fs:10,color:'#0e2a47'},{text:'AZERBAÏDJAN',at:[48,40.1],fs:11,color:'#0e2a47'},{text:'RUSSIE',at:[44,43.8],fs:12},{text:'TURQUIE',at:[41.5,39.2],fs:11},{text:'IRAN',at:[47.5,38.5],fs:11}],
  lk:1.2, lpos:'bl', legend:[{text:'Géorgie',color:'#5ec2ff'},{text:'Arménie',color:'#f5b942'},{text:'Azerbaïdjan (avec l\'exclave du Nakhitchevan)',color:'#7ddc8a'},{text:'Route Trump (TRIPP) en projet',color:'#ff5a5f'},{text:'Corridor Bakou-Tbilissi vers la mer Noire',color:'#fff'}]});
}
if (set === 'arctique') {
const W='#fff', RU='#ff5a5f', NA='#5ec2ff', GL='#7ddc8a', Y='#ffd84a';
const P = () => d3.geoAzimuthalEqualArea().rotate([-20,-90]).clipAngle(33);
map({ name:'arc-carte', res:'50m', w:900, h:900, proj:P(), title:'L\'Arctique : routes maritimes et puissances', k:1.5,
  fills:[{ids:['643'],color:RU,op:0.55},{ids:['840','124','578','752','246','352','208'],color:NA,op:0.45},{ids:['304'],color:GL,op:0.55}],
  lines:[{coords:[[33,69.5],[45,71],[58,70.6],[70,73.5],[80,74.5],[96,77],[105,77.9],[115,76.5],[129,74],[140,74.5],[155,72],[170,70],[-175,67],[-169,65.8]],color:RU,width:2.6},
         {coords:[[-56,68],[-62,72],[-75,74],[-82,74.3],[-95,74.4],[-105,73],[-120,71.5],[-130,71],[-140,70.6],[-156,71.6],[-166,68],[-169,65.8]],color:NA,width:2.4,dash:'6 4'},
         {coords:[[-169,65.8],[-172,72],[180,80],[0,90],[0,82],[2,78],[0,72]],color:Y,width:1.8,dash:'2 5'}],
  markers:[
    {at:[0,90],label:'Pôle Nord',color:W,r:4,dx:7,dy:-6},
    {at:[33.4,69.1],label:'Mourmansk et Severomorsk (flotte du Nord)',color:RU,r:5,dx:8,dy:12},
    {at:[72,71.3],label:'Sabetta (Yamal GNL)',color:RU,r:4.5,dx:8,dy:4},
    {at:[87.6,69.35],label:'Norilsk (nickel)',color:RU,r:4,dx:8,dy:4},
    {at:[-68.7,76.5],label:'Pituffik (base américaine)',color:NA,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[-51.7,64.2],label:'Nuuk',color:GL,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[15.6,78.2],label:'Svalbard',color:W,r:4.5,dx:8,dy:-4},
    {at:[-169,65.8],label:'Détroit de Béring',color:W,r:4.5,dx:8,dy:10},
    {at:[-21,64.1],label:'Islande (passage GIUK)',color:NA,r:4.5,dx:-8,dy:12,anchor:'end'},
    {at:[30,69.7],label:'Kirkenes',color:NA,r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[-156.8,71.3],label:'Utqiagvik',color:NA,r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[-62.3,82.5],label:'Alert (Canada)',color:NA,r:3.5,dx:8,dy:-4},
    {at:[105,77.9],label:'Cap Tcheliouskine',color:RU,r:3.5,dx:8,dy:-4}
  ],
  labels:[{text:'OCÉAN ARCTIQUE',at:[-150,84],fs:13},{text:'RUSSIE',at:[100,66],fs:13},{text:'CANADA',at:[-100,65],fs:12},{text:'GROENLAND',at:[-41,73],fs:11,color:'#0e2a47'},{text:'ALASKA',at:[-152,65],fs:10}],
  lk:1.2, lpos:'bl', legend:[{text:'Russie',color:RU},{text:'États arctiques de l\'OTAN',color:NA},{text:'Groenland (royaume de Danemark)',color:GL},{text:'Route maritime du Nord (Russie)',color:RU},{text:'Passage du Nord-Ouest (Canada)',color:NA},{text:'Route transpolaire (à venir)',color:Y}]});

map({ name:'arc-ressources', res:'50m', w:900, h:900, proj:P(), title:'Ressources et revendications dans l\'Arctique', k:1.5,
  fills:[{ids:['643'],color:RU,op:0.35},{ids:['304'],color:GL,op:0.4},{ids:['124','840','578'],color:NA,op:0.3}],
  lines:[{coords:[[142,76.5],[150,82],[160,86],[0,90],[-70,86],[-75,83]],color:Y,width:2.6,dash:'8 4'}],
  markers:[
    {at:[148.5,72.5],label:'Hydrocarbures de Sibérie orientale',color:'#333',r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[72,71.3],label:'Yamal : gaz',color:'#333',r:5,dx:8,dy:4},
    {at:[74,68],label:'Arctic LNG 2 (Gydan)',color:'#333',r:4.5,dx:8,dy:12},
    {at:[43.5,73],label:'Chtokman : gaz',color:'#333',r:4.5,dx:8,dy:-6},
    {at:[23.7,70.7],label:'Hammerfest : Snøhvit (gaz)',color:'#333',r:4.5,dx:-8,dy:12,anchor:'end'},
    {at:[-148.5,70.3],label:'Prudhoe Bay : pétrole',color:'#333',r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[-162.9,68.1],label:'Red Dog : zinc',color:'#c9a26b',r:4,dx:-8,dy:12,anchor:'end'},
    {at:[87.6,69.35],label:'Norilsk : nickel, palladium',color:'#c9a26b',r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[-45.9,60.9],label:'Kvanefjeld et Tanbreez : terres rares',color:'#c9a26b',r:4.5,dx:8,dy:14},
    {at:[-50.7,67],label:'Kangerlussuaq',color:'#c9a26b',r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[0,90],label:'Pôle Nord',color:W,r:4,dx:8,dy:-6}
  ],
  labels:[{text:'Dorsale de Lomonossov (revendiquée par la Russie, le Danemark et le Canada)',at:[-20,86.5],fs:10,color:Y},{text:'OCÉAN ARCTIQUE',at:[-150,82],fs:12}],
  lk:1.2, lpos:'bl', legend:[{text:'Hydrocarbures',color:'#333'},{text:'Minerais et terres rares',color:'#c9a26b'},{text:'Dorsale de Lomonossov, cœur des revendications du plateau continental',color:Y}]});
}
if (set === 'energie') {
const W='#fff', EX='#5ec2ff', RU='#ff5a5f', IM='#f5b942', Y='#ffd84a';
map({ name:'en-gaz', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La géopolitique du gaz : tubes, GNL et dépendances', k:1.5,
  fills:[{ids:['840','634','036','578','012','124'],color:EX,op:0.6},{ids:['643','364','795'],color:RU,op:0.6},{ids:['156','392','410','356','276','380','250','724'],color:IM,op:0.45}],
  lines:[{coords:[[28.7,60.7],[20,57],[13.6,54.1]],color:RU,width:2,dash:'3 3'},
         {coords:[[37.3,44.9],[32,43],[28.1,41.6]],color:RU,width:2.2},
         {coords:[[124,62],[127.5,50.3],[118,40]],color:RU,width:2.2},
         {coords:[[-93.9,29.7],[-70,32],[-40,40],[-10,45],[2,50]],color:EX,width:2,dash:'6 4'},
         {coords:[[51.5,25.9],[58,23],[65,15],[80,6],[100,3],[115,15],[128,30],[135,34]],color:EX,width:2,dash:'6 4'},
         {coords:[[115.5,-20.8],[118,-5],[125,15],[135,34]],color:EX,width:1.6,dash:'6 4'}],
  markers:[
    {at:[51.5,25.9],label:'Ras Laffan (Qatar)',color:EX,r:4.5,dx:8,dy:12},
    {at:[56.4,26.6],label:'Ormuz',color:RU,r:4.5,dx:-7,dy:-6,anchor:'end'},
    {at:[-93.9,29.7],label:'Sabine Pass (GNL américain)',color:EX,r:4.5,dx:6,dy:16},
    {at:[72,71.3],label:'Yamal GNL',color:RU,r:4,dx:8,dy:4},
    {at:[20,57],label:'Nord Stream (saboté en 2022)',color:RU,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[32,43],label:'TurkStream',color:RU,r:3.5,dx:8,dy:12},
    {at:[127.5,50.3],label:'Force de Sibérie',color:RU,r:3.5,dx:8,dy:4},
    {at:[115.5,-20.8],label:'Australie (GNL)',color:EX,r:4,dx:8,dy:4}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Grands exportateurs alliés de l\'Occident',color:EX},{text:'Russie, Iran, Turkménistan (gazoducs)',color:RU},{text:'Grands importateurs (Asie, Europe)',color:IM},{text:'Routes du GNL (pointillés)',color:EX}]});

map({ name:'en-transition', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La transition énergétique : nouvelles dépendances', k:1.5,
  fills:[{ids:['156'],color:RU,op:0.7},{ids:['398','124','516','036','860','562'],color:'#c9a26b',op:0.65},{ids:['250','840','643','410','356'],color:'#b48cf2',op:0.45}],
  markers:[
    {at:[111,30.8],label:'Trois-Gorges',color:EX,r:4,dx:8,dy:10},
    {at:[-54.6,-25.4],label:'Itaipu',color:EX,r:4,dx:8,dy:4},
    {at:[141,37.4],label:'Fukushima (2011)',color:Y,r:4,dx:8,dy:-4},
    {at:[30.1,51.4],label:'Tchernobyl (1986)',color:Y,r:4,dx:8,dy:-6},
    {at:[34.6,47.5],label:'Zaporijjia (occupée)',color:Y,r:4,dx:8,dy:10},
    {at:[-1.88,49.5],label:'Flamanville',color:'#b48cf2',r:4,dx:-8,dy:-4,anchor:'end'},
    {at:[35.1,11.2],label:'GERD (barrage)',color:EX,r:4,dx:8,dy:4}
  ],
  labels:[{text:'Chine : ≈ 80 % des panneaux solaires et des batteries',at:[95,5],fs:10,color:'#fff'}],
  lk:1.25, lpos:'bl', legend:[{text:'Chine : usine de la transition',color:RU},{text:'Grands producteurs d\'uranium',color:'#c9a26b'},{text:'Grandes puissances du nucléaire civil',color:'#b48cf2'},{text:'Barrages géants',color:EX},{text:'Accidents nucléaires',color:Y}]});
}
if (set === 'metaux') {
const CN='#ff5a5f', MI='#c9a26b', AL='#5ec2ff', Y='#ffd84a', PU='#b48cf2';
map({ name:'met-carte', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Où sont les métaux de la transition ?', k:1.5,
  fills:[{ids:['156'],color:CN,op:0.7},{ids:['180','152','036','032','068','360','604','894','716','076','710','324','104'],color:MI,op:0.6}],
  markers:[
    {at:[26.5,-10.7],label:'RDC : ≈ 75 % du cobalt',color:MI,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[-68.2,-23.5],label:'Triangle du lithium',color:MI,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[-70.4,-22.3],label:'Chili : 1er producteur de cuivre',color:MI,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[118.8,-30.8],label:'Australie : lithium, terres rares',color:MI,r:4,dx:-30,dy:40},
    {at:[122,-2.5],label:'Indonésie : ≈ 60 % du nickel',color:MI,r:4.5,dx:-8,dy:16,anchor:'end'},
    {at:[109.9,40.6],label:'Bayan Obo (terres rares)',color:CN,r:4.5,dx:8,dy:-4},
    {at:[114.9,25.8],label:'Ganzhou',color:CN,r:4,dx:8,dy:12},
    {at:[97.6,25.4],label:'Kachin (Birmanie)',color:Y,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[-115.5,35.5],label:'Mountain Pass (MP Materials)',color:AL,r:4,dx:8,dy:-6},
    {at:[-46,61],label:'Groenland : Kvanefjeld, Tanbreez',color:AL,r:4,dx:8,dy:-4},
    {at:[-13.7,10.9],label:'Guinée : bauxite, Simandou',color:MI,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[29.9,-25.7],label:'Afrique du Sud : platine, manganèse',color:MI,r:4,dx:-8,dy:18,anchor:'end'},
    {at:[-46.9,-19.6],label:'Brésil : niobium (≈ 90 %)',color:MI,r:4,dx:8,dy:10},
    {at:[36.5,48],label:'Ukraine (accord d\'avril 2025)',color:AL,r:3.5,dx:8,dy:-6}
  ],
  labels:[{text:'Chine : raffine 19 métaux stratégiques sur 20',at:[92,8],fs:10,color:'#fff'}],
  lk:1.25, lpos:'bl', legend:[{text:'Chine : extraction et raffinage dominants',color:CN},{text:'Grands pays miniers de la transition',color:MI},{text:'Projets occidentaux de diversification',color:AL},{text:'Mines illégales ou contestées',color:Y}]});

map({ name:'met-blocs', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La guerre des métaux : contrôles et alliances', k:1.5,
  fills:[{ids:['156'],color:CN,op:0.7},{ids:['180','360','716','508'],color:Y,op:0.6},
         {ids:['840','036','392','410','826','124','804','032','504','604','608','784','860','324','218','600','682','398','458','764'],color:AL,op:0.5},
         {ids:['250','276','380','724','616','752','246','056','528','040','203','300','620','642','100','372','208','348','703','705','191','440','428','233','196','470','442'],color:PU,op:0.5}],
  markers:[
    {at:[113,23],label:'Contrôles chinois à l\'export',color:CN,r:4,dx:-8,dy:20,anchor:'end'},
    {at:[22,-4],label:'RDC : quotas de cobalt',color:Y,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[110,-6.5],label:'Indonésie : minerai interdit à l\'export',color:Y,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[30,-18],label:'Zimbabwe : lithium',color:Y,r:3.5,dx:8,dy:6},
    {at:[5.3,51.4],label:'Nexperia (2025)',color:PU,r:3.5,dx:-8,dy:-8,anchor:'end'}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Chine : maître des contrôles à l\'exportation',color:CN},{text:'Pays producteurs qui restreignent leurs exportations',color:Y},{text:'États-Unis et partenaires (accords-cadres 2025-2026)',color:AL},{text:'Union européenne (CRMA, 2024)',color:PU}]});
}
if (set === 'eau') {
const ST='#ff5a5f', RV='#5ec2ff', DM='#ffd84a', UP='#7bd389', DN='#f5b942';
map({ name:'eau-carte', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Stress hydrique et grands bassins disputés', k:1.5,
  fills:[{ids:['048','196','414','422','512','634','784','682','376','818','434','887','072','364','400','152','056','300','788','516','710','368','356','760'],color:ST,op:0.55}],
  lines:[
    {coords:[[33,0.4],[31.6,4.8],[32.5,15.6],[31.8,18.7],[32.9,24],[31.2,30],[31,31.5]],color:RV,width:2},
    {coords:[[38.5,39.7],[40,36.5],[43,34],[44.4,33.3],[47,31],[48.3,30.2]],color:RV,width:2},
    {coords:[[81,31],[75,35.5],[72.5,33],[71,29],[68.5,25],[67.5,24]],color:RV,width:2},
    {coords:[[94,33],[99.5,27],[100.5,21],[104,17.5],[105.8,15],[106,11.5],[106.5,9.8]],color:RV,width:2},
    {coords:[[82,30.5],[90,29.3],[95,29.5],[95.3,28],[90.5,26],[90,23.5],[90.5,22]],color:RV,width:2},
    {coords:[[71.5,37],[66,37.3],[62,40],[59.5,43.5]],color:RV,width:2},
    {coords:[[-106,40],[-112,36],[-114.6,32.7],[-114.9,31.8]],color:RV,width:2}
  ],
  markers:[
    {at:[35.1,11.2],label:'Nil : GERD',color:DM,r:4.5,dx:8,dy:12},
    {at:[38.6,37.5],label:'Tigre-Euphrate',color:DM,r:4,dx:-8,dy:2,anchor:'end'},
    {at:[73.5,33.2],label:'Indus',color:DM,r:4,dx:-8,dy:24,anchor:'end'},
    {at:[95,29.6],label:'Barrage de Medog',color:DM,r:4,dx:6,dy:-10},
    {at:[100.4,24.6],label:'Mékong : barrages chinois',color:DM,r:4,dx:8,dy:14},
    {at:[60,45],label:'Mer d\'Aral',color:DM,r:4,dx:8,dy:-6},
    {at:[35.5,32.4],label:'Jourdain',color:DM,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[51.4,35.7],label:'Téhéran',color:ST,r:3.5,dx:6,dy:12},
    {at:[33.4,46.8],label:'Kakhovka (2023)',color:ST,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[-114.7,36],label:'Colorado (lac Mead)',color:DM,r:4,dx:8,dy:-6}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Stress hydrique extrêmement élevé (WRI Aqueduct, 2023)',color:ST},{text:'Grands fleuves transfrontaliers',color:RV},{text:'Barrages et points de tension',color:DM}]});

map({ name:'eau-nil', res:'50m', w:700, h:900, bbox:[22,-4,46,32.5], title:'Le bassin du Nil : amont contre aval', k:1.3,
  fills:[{ids:['818','729'],color:DN,op:0.55},{ids:['231','646','834','800','108','728'],color:UP,op:0.5},{ids:['404','180'],color:'#8fb8de',op:0.35}],
  lines:[
    {coords:[[33,0.4],[32.3,1.5],[31.6,4.8],[31.6,9.5],[32.5,15.6]],color:RV,width:2.6},
    {coords:[[37.3,12],[38,10.3],[36.5,10.6],[35.09,11.21],[34.4,11.8],[33.6,13.5],[32.5,15.6]],color:RV,width:2.6},
    {coords:[[32.5,15.6],[33.9,17.6],[32.5,18.5],[31.8,18.7],[30.5,19.2],[31.35,21.8],[32.88,24],[32.64,25.7],[31.24,30.04],[31,31.4]],color:RV,width:2.6},
    {coords:[[38,14.5],[36,16.5],[34,17.6]],color:RV,width:1.6}
  ],
  markers:[
    {at:[35.09,11.21],label:'GERD (2011-2025)',color:DM,r:5.5,dx:10,dy:16},
    {at:[37.3,12],label:'Lac Tana (Nil Bleu)',color:RV,r:4,dx:8,dy:-4},
    {at:[33,0.4],label:'Lac Victoria (Nil Blanc)',color:RV,r:4,dx:8,dy:4},
    {at:[32.5,15.6],label:'Khartoum',color:'#fff',r:4,dx:-8,dy:4,anchor:'end'},
    {at:[32.88,24],label:'Haut barrage d\'Assouan',color:DM,r:5,dx:8,dy:4},
    {at:[31.24,30.04],label:'Le Caire',color:'#fff',r:4,dx:-8,dy:4,anchor:'end'},
    {at:[34.4,11.8],label:'Roseires (Soudan)',color:DM,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[31.8,18.7],label:'Merowe',color:DM,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[32.5,29.9],label:'Canal de Suez',color:'#fff',r:3,dx:8,dy:-6}
  ],
  labels:[{text:'ÉGYPTE',at:[28.5,26.5],fs:14},{text:'SOUDAN',at:[29.5,16],fs:14},{text:'ÉTHIOPIE',at:[39.5,8],fs:14},{text:'SOUDAN DU SUD',at:[29.3,7.2],fs:11},{text:'OUGANDA',at:[32.2,2.4],fs:10},{text:'ÉRYTHRÉE',at:[38.3,16.3],fs:10}],
  lk:1.2, lpos:'bl', legend:[{text:'Aval : Égypte et Soudan (traités de 1929 et 1959)',color:DN},{text:'Amont : signataires de l\'accord-cadre d\'Entebbe (en vigueur 2024)',color:UP},{text:'Nil, Nil Blanc, Nil Bleu, Atbara',color:RV},{text:'Grands barrages',color:DM}]});
}
if (set === 'alimentation') {
const EX='#7bd389', IM='#f5b942', FA='#ff5a5f', Y='#ffd84a', FE='#b48cf2', B='#5ec2ff';
map({ name:'alim-carte', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Greniers, importateurs et faims du monde', k:1.5,
  fills:[{ids:['840','076','032','643','804','124','036','764','704','356','250'],color:EX,op:0.55},
         {ids:['818','012','682','364','368','887','760','400','422','504','788','434','784','414','634','512','048','586','050','392','410','156','360','608'],color:IM,op:0.5},
         {ids:['729','728','332','887','466','706'],color:FA,op:0.7}],
  markers:[
    {at:[34.4,31.4],label:'Gaza (famine, 2025)',color:FA,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[25.3,13.6],label:'El Fasher (famine)',color:FA,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[31,47],label:'Mer Noire : blé et maïs',color:Y,r:4,dx:8,dy:-8},
    {at:[-90,37],label:'Corn Belt',color:Y,r:4,dx:8,dy:-4},
    {at:[-55,-13],label:'Mato Grosso : soja',color:Y,r:4,dx:8,dy:4},
    {at:[75,30.5],label:'Pendjab : riz, blé',color:Y,r:4,dx:8,dy:14}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Grands exportateurs agricoles',color:EX},{text:'Grands importateurs (céréales, soja)',color:IM},{text:'Famine ou risque de famine (IPC 5)',color:FA},{text:'Greniers stratégiques',color:Y}]});

map({ name:'alim-flux', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les routes de la faim : détroits et engrais', k:1.5,
  fills:[{ids:['643','112','124','504','634','682','156','840'],color:FE,op:0.5}],
  lines:[{coords:[[31,46.5],[29,41],[26,38],[32.3,31.3]],color:B,width:2},
         {coords:[[32.5,30],[34,26],[39,18],[43.4,12.6],[50,12],[60,15],[72,18]],color:B,width:2},
         {coords:[[-90,29],[-80,24],[-60,28],[-20,33],[-5.5,36],[10,37.5],[30,32]],color:B,width:2,dash:'6 4'},
         {coords:[[-48,-26],[-30,-15],[-10,-5],[10,-20],[20,-35],[60,-20],[95,-5],[105,2],[115,15],[122,30]],color:B,width:2,dash:'6 4'}],
  markers:[
    {at:[29,41.1],label:'Bosphore',color:Y,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[32.5,30],label:'Suez',color:Y,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[43.4,12.6],label:'Bab el-Mandeb',color:Y,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[56.4,26.6],label:'Ormuz : ≈ 1/4 de l\'urée mondiale',color:FA,r:4.5,dx:8,dy:-6},
    {at:[-79.7,9.1],label:'Panama',color:Y,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[101,2.5],label:'Malacca',color:Y,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[-5.5,36],label:'Gibraltar',color:Y,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[30.7,46.5],label:'Odessa',color:Y,r:3.5,dx:8,dy:-6}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Grands producteurs d\'engrais (potasse, phosphates, azote)',color:FE},{text:'Routes céréalières et du soja',color:B},{text:'Détroits critiques',color:Y},{text:'Ormuz : verrou des engrais en 2026',color:FA}]});
}
if (set === 'nucleaire') {
const BIG='#ff5a5f', MID='#f5b942', SH='#5ec2ff', TH='#b48cf2', Y='#ffd84a', Z='#7bd389';
map({ name:'nuc-carte', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les puissances nucléaires en 2026', k:1.5,
  fills:[{ids:['032','076','152','170','218','604','862','068','600','858','484','320','340','222','558','188','591','192','214','332','388','780','012','024','072','108','120','140','148','178','180','204','231','232','262','266','270','288','324','404','426','430','434','450','454','466','478','480','504','508','516','562','566','624','646','686','694','706','710','716','728','729','732','748','768','788','800','818','834','854','894','226','384','132','174','690','104','116','360','418','458','608','702','704','764','096','626','036','554','242','598','090','548','398','417','762','795','860'],color:Z,op:0.22},
         {ids:['840','643'],color:BIG,op:0.7},{ids:['156','250','826','356','586','408','376'],color:MID,op:0.65},
         {ids:['056','276','380','528','792','112'],color:SH,op:0.55},{ids:['364','392','410','682'],color:TH,op:0.55}],
  markers:[
    {at:[-100,40],label:'États-Unis ≈ 5 040',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[95,62],label:'Russie ≈ 5 420',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[106,31],label:'Chine ≈ 620',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[2.5,46.5],label:'France ≈ 290',color:'#fff',r:3,dx:-8,dy:6,anchor:'end'},
    {at:[-2,53.5],label:'Royaume-Uni 225',color:'#fff',r:3,dx:-8,dy:-4,anchor:'end'},
    {at:[79,21],label:'Inde ≈ 190',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[64,26],label:'Pakistan ≈ 170',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[127,40],label:'Corée du Nord ≈ 60',color:'#fff',r:3,dx:8,dy:-6},
    {at:[35,31],label:'Israël ≈ 90',color:'#fff',r:3,dx:-8,dy:12,anchor:'end'}
  ],
  lk:1.2, lpos:'bl', legend:[{text:'États-Unis et Russie (83 % des stocks)',color:BIG},{text:'Autres puissances nucléaires',color:MID},{text:'Armes nucléaires étrangères (OTAN, Biélorussie)',color:SH},{text:'États du seuil ou tentés',color:TH},{text:'Zones exemptes d\'armes nucléaires',color:Z}]});

map({ name:'nuc-essais', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Essais, bombardements et sites de crise', k:1.5,
  markers:[
    {at:[-106.5,33.7],label:'Trinity (1945)',color:Y,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[-116,37.1],label:'Nevada (≈ 930 essais)',color:Y,r:4,dx:8,dy:-8},
    {at:[165.4,11.6],label:'Bikini',color:Y,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[78,50.4],label:'Semipalatinsk (456 essais)',color:Y,r:4,dx:8,dy:-6},
    {at:[54,73.5],label:'Nouvelle-Zemble (Tsar Bomba)',color:Y,r:4,dx:8,dy:-4},
    {at:[88.3,41.5],label:'Lop Nor',color:Y,r:4,dx:8,dy:12},
    {at:[0.06,26.3],label:'Reggane (1960)',color:Y,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[-138.9,-21.8],label:'Mururoa (1966-1996)',color:Y,r:4,dx:8,dy:4},
    {at:[131.7,-30.2],label:'Maralinga',color:Y,r:4,dx:8,dy:4},
    {at:[71.8,27.1],label:'Pokhran, Chagai (1998)',color:Y,r:4,dx:-8,dy:18,anchor:'end'},
        {at:[129.1,41.3],label:'Punggye-ri',color:Y,r:4,dx:8,dy:-4},
    {at:[132.5,34.4],label:'Hiroshima',color:BIG,r:4.5,dx:8,dy:14},{at:[129.9,32.75],label:'Nagasaki',color:BIG,r:4,dx:-8,dy:16,anchor:'end'},
    {at:[51.7,33.7],label:'Sites iraniens frappés',color:BIG,r:4.5,dx:-10,dy:-10,anchor:'end'},
    {at:[34.6,47.5],label:'Zaporijjia',color:BIG,r:4,dx:8,dy:-6},
    {at:[-80,22.5],label:'Cuba (1962)',color:BIG,r:4,dx:8,dy:10},
    {at:[30.1,51.4],label:'Tchernobyl',color:TH,r:3.5,dx:-8,dy:-6,anchor:'end'}
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Grands sites d\'essais nucléaires',color:Y},{text:'Bombardements et crises nucléaires',color:BIG}]});
}
if (set === 'hybride') {
const RU='#ff5a5f', NA='#5ec2ff', Y='#ffd84a', PU='#b48cf2', CY='#7bd389';
map({ name:'hyb-europe', res:'50m', w:900, h:760, bbox:[-6,40,42,66], title:'La guerre hybride russe en Europe (2007-2026)', k:1.2,
  fills:[{ids:['643','112'],color:RU,op:0.45},{ids:['616','440','428','233','246','752','578','208','276','826','250','528','056','203','703','348','642','100','300','380','724','620','040','191','705','442','372','352','498','804'],color:NA,op:0.18}],
  markers:[
    {at:[15.4,55.5],label:'Nord Stream (2022)',color:Y,r:4.5,dx:-8,dy:18,anchor:'end'},
    {at:[24.5,59.7],label:'Balticconnector, Estlink 2',color:Y,r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[24.75,59.44],label:'Tallinn : cyberattaque (2007)',color:CY,r:4,dx:10,dy:6},
    {at:[22.5,51.2],label:'Drones en Pologne (sept. 2025)',color:RU,r:4.5,dx:8,dy:4},
    {at:[12.65,55.62],label:'Copenhague (drones)',color:RU,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[11.79,48.35],label:'Munich (drones)',color:RU,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[12.24,51.42],label:'Leipzig (drone)',color:RU,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[25.28,54.69],label:'Vilnius (ballons)',color:RU,r:4,dx:8,dy:4},
    {at:[21.6,51.6],label:'Sabotage ferroviaire (nov. 2025)',color:RU,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[23.5,53.3],label:'Migrants instrumentalisés (2021)',color:PU,r:4,dx:-8,dy:8,anchor:'end'},
    {at:[26.1,44.4],label:'Roumanie : élection annulée (2024)',color:PU,r:4,dx:8,dy:4},
    {at:[28.85,47.0],label:'Moldavie (2025)',color:PU,r:4,dx:8,dy:4},
    {at:[-1.8,51.07],label:'Salisbury (2018)',color:RU,r:4,dx:8,dy:14},
    {at:[24.75,42.15],label:'Brouillage GPS (Plovdiv)',color:CY,r:3.5,dx:8,dy:10},
    {at:[20.5,54.7],label:'Kaliningrad',color:'#fff',r:3.5,dx:6,dy:16},
    {at:[30.3,50.45],label:'Ukraine : réseau électrique, NotPetya',color:CY,r:4,dx:-8,dy:22,anchor:'end'}
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Russie et Biélorussie',color:RU},{text:'Sabotage d\'infrastructures sous-marines',color:Y},{text:'Drones, sabotages, assassinats',color:RU},{text:'Ingérences électorales, migrants',color:PU},{text:'Cyber et brouillage',color:CY}]});

map({ name:'hyb-cyber', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les grandes cyberopérations étatiques', k:1.5,
  fills:[{ids:['840','156','643','364','408','376','826'],color:CY,op:0.5}],
  markers:[
    {at:[51.7,33.7],label:'Stuxnet (Natanz, 2010)',color:Y,r:4,dx:8,dy:12},
    {at:[30.5,50.4],label:'NotPetya (2017)',color:RU,r:4,dx:8,dy:-6},
    {at:[24.7,59.4],label:'Estonie (2007)',color:RU,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[-77,39],label:'SolarWinds, Salt Typhoon',color:Y,r:4,dx:8,dy:4},
    {at:[-95,30],label:'Colonial Pipeline (2021)',color:Y,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[90.4,23.7],label:'Banque du Bangladesh (2016)',color:Y,r:4,dx:-8,dy:16,anchor:'end'},
    {at:[121,25],label:'Taïwan (câbles coupés)',color:Y,r:4,dx:8,dy:4},
    {at:[35.5,33.9],label:'Liban : bipeurs (2024)',color:Y,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[-1.5,52.5],label:'WannaCry (NHS, 2017)',color:Y,r:4,dx:-8,dy:-6,anchor:'end'}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Grandes cyberpuissances étatiques',color:CY},{text:'Opérations et attaques majeures',color:Y},{text:'Attaques russes contre l\'Ukraine et les Baltes',color:RU}]});
}
if (set === 'terrorisme') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', PU='#b48cf2';
map({ name:'ter-carte', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Le terrorisme dans le monde : foyers et grands attentats', k:1.5,
  fills:[{ids:['586','854','566','562','180'],color:R,op:0.6},{ids:['466','706','760','004','170','120','148','368','508'],color:O,op:0.45}],
  markers:[
    {at:[-74,40.7],label:'New York, 11-Septembre (2001)',color:Y,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[-3.7,40.4],label:'Madrid (2004)',color:Y,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[2.35,48.85],label:'Paris (2015), Nice (2016)',color:Y,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[37.6,55.75],label:'Moscou, Crocus (2024)',color:Y,r:4,dx:8,dy:-4},
    {at:[72.8,19.0],label:'Bombay (2008)',color:Y,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[151.27,-33.89],label:'Bondi, Sydney (2025)',color:Y,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[45.3,2.05],label:'Mogadiscio (2017)',color:Y,r:3.5,dx:8,dy:10},
    {at:[44.4,33.3],label:'Bagdad, Karrada (2016)',color:Y,r:3.5,dx:8,dy:-4},
    {at:[66.99,30.18],label:'Quetta, Baloutchistan',color:Y,r:3.5,dx:8,dy:10}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Les 5 pays les plus touchés (GTI 2026)',color:R},{text:'Autres foyers majeurs',color:O},{text:'Grands attentats',color:Y}]});

map({ name:'ter-sahel', res:'50m', w:1000, h:600, bbox:[-18,3,26,25], title:'Le Sahel, épicentre mondial du jihadisme', k:1.25,
  fills:[{ids:['466','854','562'],color:R,op:0.5},{ids:['566','148','120','204','768'],color:O,op:0.35}],
  markers:[
    {at:[-8.0,12.65],label:'Bamako (blocus du JNIM)',color:Y,r:4.5,dx:-8,dy:16,anchor:'end'},
    {at:[-1.0,16.27],label:'Gao',color:'#fff',r:3.5,dx:8,dy:4},
    {at:[1.0,18.44],label:'Kidal (FLA, 2026)',color:'#fff',r:3.5,dx:8,dy:4},
    {at:[-3.0,16.77],label:'Tombouctou',color:'#fff',r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[-1.53,12.37],label:'Ouagadougou',color:'#fff',r:3.5,dx:-8,dy:16,anchor:'end'},
    {at:[-1.63,14.1],label:'Djibo',color:R,r:3.5,dx:8,dy:4},
    {at:[2.11,13.51],label:'Niamey',color:'#fff',r:3.5,dx:8,dy:4},
    {at:[1.5,14.8],label:'Liptako-Gourma (EIS)',color:PU,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[2.3,11.9],label:'Parc W (Bénin)',color:R,r:3.5,dx:8,dy:10},
    {at:[13.15,11.85],label:'Maiduguri (Boko Haram)',color:Y,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[14.2,13.2],label:'Lac Tchad (ISWAP)',color:PU,r:4,dx:8,dy:-6},
    {at:[15.04,12.1],label:"N'Djamena",color:'#fff',r:3.5,dx:8,dy:6},
    {at:[7.44,10.52],label:'Kaduna',color:'#fff',r:3.0,dx:8,dy:4},
    {at:[-17.45,14.7],label:'Dakar',color:'#fff',r:3.0,dx:8,dy:4}
  ],
  lk:1.15, lpos:'tl', legend:[{text:'Alliance des États du Sahel (juntes)',color:R},{text:'Pays voisins touchés',color:O},{text:'Zones de l\'État islamique',color:PU}]});
}
if (set === 'mondialisation') {
const EU=['040','056','100','191','196','203','208','233','246','250','276','300','348','372','380','428','440','442','470','528','616','620','642','703','705','724','752'];
const USMCA=['840','124','484'], MERC=['032','076','600','858','068'];
const RCEP=['156','392','410','036','554','096','116','360','418','458','104','608','702','764','704'];
const B='#5ec2ff', G='#7bd389', Y='#ffd84a', R='#ff5a5f', PU='#b48cf2', O='#ffa24a';
map({ name:'mond-blocs', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les grands blocs commerciaux régionaux', k:1.5,
  fills:[{ids:EU,color:B,op:0.55},{ids:USMCA,color:R,op:0.45},{ids:MERC,color:G,op:0.5},{ids:RCEP,color:Y,op:0.45},{ids:['012','024','072','108','120','132','140','148','174','178','180','204','226','231','262','266','270','288','324','384','404','426','430','434','450','454','466','478','480','504','508','516','562','566','624','646','678','686','694','706','710','716','728','729','768','788','800','818','834','854','894'],color:O,op:0.3}],
  markers:[
    {at:[-100,45],label:'ACEUM (1994, 2020)',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-58,-18],label:'Mercosur (1991)',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[105,32],label:'RCEP (2022)',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[15,49],label:'UE',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[20,5],label:'ZLECAf (2021)',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Union européenne (marché unique, 27)',color:B},{text:'ACEUM / USMCA (États-Unis, Mexique, Canada)',color:R},{text:'Mercosur',color:G},{text:'RCEP (15 pays d\'Asie-Pacifique)',color:Y},{text:'ZLECAf (zone de libre-échange africaine)',color:O}]});

map({ name:'mond-chaines', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La recomposition des chaînes de valeur (« Chine + 1 »)', k:1.5,
  fills:[{ids:['840'],color:R,op:0.45},{ids:['156'],color:Y,op:0.55},{ids:['484','704','356','458','764','360','504','616','792'],color:G,op:0.55}],
  markers:[
    {at:[-102,23.5],label:'Mexique : nearshoring',color:G,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[105.8,21],label:'Vietnam',color:G,r:4,dx:8,dy:10},
    {at:[77,22],label:'Inde : iPhone',color:G,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[101.7,3.1],label:'Malaisie : puces',color:G,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[-7.6,33.6],label:'Maroc',color:G,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[21,52.2],label:'Pologne',color:G,r:3.5,dx:8,dy:-6},
    {at:[121.5,31.2],label:'Chine : excédent record',color:Y,r:4.5,dx:8,dy:-6},
    {at:[-118.2,33.8],label:'Los Angeles',color:'#fff',r:3.5,dx:8,dy:-8}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'États-Unis : droits de douane',color:R},{text:'Chine : « atelier du monde »',color:Y},{text:'Pays gagnants de la relocalisation',color:G}]});
}
if (set === 'onu') {
const B='#5ec2ff', R='#ff5a5f', Y='#ffd84a', G='#7bd389', PU='#b48cf2';
map({ name:'onu-carte', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Conseil de sécurité et opérations de paix de l\'ONU', k:1.5,
  fills:[{ids:['840','643','156','250','826'],color:R,op:0.5},{ids:['276','392','356','076'],color:B,op:0.5},{ids:['710','566','818'],color:PU,op:0.4}],
  markers:[
    {at:[35.5,33.2],label:'FINUL (Liban)',color:Y,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[33.4,35.1],label:'Chypre',color:Y,r:3.5,dx:-8,dy:10,anchor:'end'},
    {at:[30.5,7.5],label:'Soudan du Sud',color:Y,r:4,dx:8,dy:4},
    {at:[20.9,6.6],label:'Centrafrique',color:Y,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[28.5,-1.5],label:'RD Congo',color:Y,r:4,dx:8,dy:12},
    {at:[-13,24.5],label:'Sahara occidental',color:Y,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[21,42.6],label:'Kosovo',color:Y,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[75,34],label:'Cachemire',color:Y,r:3.5,dx:8,dy:-4},
    {at:[35.8,33.0],label:'Golan',color:Y,r:3,dx:8,dy:-6},
    {at:[-73.97,40.75],label:'Siège (New York)',color:'#fff',r:4,dx:-8,dy:-6,anchor:'end'}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Membres permanents du Conseil (P5)',color:R},{text:'G4 : candidats à un siège permanent',color:B},{text:'Candidats africains possibles',color:PU},{text:'Opérations de paix de l\'ONU',color:Y}]});

map({ name:'onu-europe', res:'50m', w:900, h:640, bbox:[-6,40,22,55], title:'La « Genève internationale » et les sièges européens du système onusien', k:1.2,
  fills:[],
  markers:[
    {at:[6.14,46.2],label:'Genève : ONU, OMS, HCR, OMC, OIT, CICR',color:Y,r:5,dx:-10,dy:18,anchor:'end'},
    {at:[7.45,46.95],label:'Berne : UPU',color:B,r:4,dx:8,dy:-6},
    {at:[16.37,48.21],label:'Vienne : AIEA, ONUDC',color:Y,r:5,dx:-40,dy:22},
    {at:[2.35,48.86],label:'Paris : UNESCO, OCDE',color:B,r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[4.3,52.08],label:'La Haye : CIJ, CPI',color:R,r:5,dx:-8,dy:-6,anchor:'end'},
    {at:[12.5,41.9],label:'Rome : FAO, PAM, FIDA',color:G,r:4.5,dx:8,dy:4},
    {at:[7.1,50.73],label:'Bonn : CCNUCC',color:G,r:4,dx:8,dy:4},
    {at:[-0.12,51.5],label:'Londres : OMI',color:B,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[4.35,50.85],label:'Bruxelles : OTAN, UE',color:'#fff',r:3.5,dx:-8,dy:16,anchor:'end'},
    {at:[7.75,48.58],label:'Strasbourg : Conseil de l\'Europe',color:'#fff',r:3.5,dx:8,dy:4}
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Grands sièges de l\'ONU',color:Y},{text:'Agences spécialisées',color:B},{text:'Juridictions internationales',color:R},{text:'Alimentation, climat',color:G}]});
}
if (set === 'climat') {
const EU=['040','056','100','191','196','203','208','233','246','250','276','300','348','372','380','428','440','442','470','528','616','620','642','703','705','724','752'];
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389';
map({ name:'clim-emetteurs', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les grands émetteurs de CO2 fossile', k:1.5,
  fills:[{ids:['156'],color:R,op:0.7},{ids:['840'],color:O,op:0.6},{ids:['356'],color:O,op:0.45},{ids:EU,color:Y,op:0.45},{ids:['643','392','364','682','410','360','076','124','484','710','792','036'],color:Y,op:0.25}],
  markers:[
    {at:[104,35],label:'Chine ~ 30 %',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-100,40],label:'États-Unis ~ 13 %',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[79,21],label:'Inde ~ 8 %',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[12,48],label:'UE ~ 6 %',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[90,62],label:'Russie ~ 5 %',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Premier émetteur mondial',color:R},{text:'Deuxième et troisième émetteurs',color:O},{text:'Union européenne et autres grands émetteurs',color:Y}]});

map({ name:'clim-risques', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les géographies du risque climatique', k:1.5,
  fills:[{ids:['050','586','466','562','148','706','332','104','608'],color:R,op:0.45}],
  markers:[
    {at:[179.2,-8.5],label:'Tuvalu',color:B,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[73.5,3.2],label:'Maldives',color:B,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[173,1.4],label:'Kiribati',color:B,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[90.4,23.7],label:'Bangladesh : deltas',color:R,r:4,dx:8,dy:14},
    {at:[68,27],label:'Pakistan : crues 2022',color:R,r:4,dx:8,dy:-12},
    {at:[22.6,32.7],label:'Derna (2023)',color:R,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[2,15],label:'Sahel : sécheresses',color:O,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[-60,-5],label:'Amazonie : point de bascule',color:G,r:4,dx:8,dy:14},
    {at:[-42,72],label:'Groenland : fonte',color:B,r:4,dx:8,dy:4},
    {at:[-72.3,19],label:'Haïti, Caraïbes : ouragans',color:R,r:3.5,dx:-8,dy:12,anchor:'end'}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Pays parmi les plus vulnérables',color:R},{text:'Petits États insulaires et glaces',color:B},{text:'Sécheresses',color:O},{text:'Écosystèmes menacés',color:G}]});
}
if (set === 'migrations') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2';
map({ name:'mig-carte', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Réfugiés et déplacés : origines et pays d\'accueil (fin 2025)', k:1.5,
  fills:[{ids:['004','728','729','760','804','862'],color:R,op:0.55},{ids:['170','276','792','800','364','148','586'],color:B,op:0.5}],
  markers:[
    {at:[30,15],label:'Soudan',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[38.5,35],label:'Syrie',color:'#fff',r:0.01,dx:0,dy:-4,anchor:'middle'},
    {at:[66,34],label:'Afghanistan',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[31,49],label:'Ukraine',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-66,7],label:'Venezuela',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-74,3],label:'Colombie',color:'#fff',r:0.01,dx:-34,dy:14,anchor:'middle'},
    {at:[10,51],label:'Allemagne',color:'#fff',r:0.01,dx:-6,dy:-8,anchor:'end'},
    {at:[32.5,1.5],label:'Ouganda',color:'#fff',r:0.01,dx:0,dy:10,anchor:'middle'}
  ],
  lines:[
    {coords:[[66,34],[54,32]],color:Y,width:2.2,arrow:true},
    {coords:[[38.5,35],[34,39]],color:Y,width:2.2,arrow:true},
    {coords:[[31,49],[14,51]],color:Y,width:2.2,arrow:true},
    {coords:[[-66,7],[-73,5]],color:Y,width:2.2,arrow:true},
    {coords:[[30,10],[19,13]],color:Y,width:2.2,arrow:true},
    {coords:[[-90,15],[-100,30]],color:O,width:2.2,dash:'5 3',arrow:true},
    {coords:[[15,32],[13,38]],color:O,width:2.2,dash:'5 3',arrow:true}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Principaux pays d\'origine des réfugiés',color:R},{text:'Principaux pays d\'accueil',color:B},{text:'Flux de réfugiés vers les voisins',color:Y},{text:'Routes migratoires vers le Nord',color:O}]});

map({ name:'mig-routes', res:'50m', w:1000, h:640, bbox:[-20,22,40,52], title:'Les routes migratoires vers l\'Union européenne (2025-2026)', k:1.2,
  fills:[],
  lines:[
    {coords:[[-14.8,25.5],[-15.4,27.6]],color:O,width:3,arrow:true,label:'Afrique de l\'Ouest - Canaries',labelAt:[-19.5,24.6],fs:12},
    {coords:[[1,35.7],[-1,37.6]],color:Y,width:3,arrow:true,label:'Méditerranée occidentale',labelAt:[-2.5,34.6],fs:12},
    {coords:[[13,32.9],[12.6,35.5]],color:R,width:3.5,arrow:true,label:'Méditerranée centrale',labelAt:[4.5,33.6],fs:12},
    {coords:[[22,32.8],[24.5,34.9]],color:R,width:3,arrow:true,label:'Libye orientale - Crète',labelAt:[24.5,32.3],fs:12},
    {coords:[[27,38],[26.3,39]],color:PU,width:3,arrow:true,label:'Méditerranée orientale',labelAt:[28,37.3],fs:12},
    {coords:[[26,41.5],[21.5,42.8],[19.5,45.5]],color:B,width:3,dash:'6 3',arrow:true,label:'Balkans occidentaux',labelAt:[22.8,44],fs:12},
    {coords:[[2.5,50.9],[1.4,51.1]],color:G,width:3,arrow:true,label:'Manche',labelAt:[2.2,49.9],fs:12}
  ],
  markers:[
    {at:[12.6,35.5],label:'Lampedusa',color:'#fff',r:3.5,dx:8,dy:4},
    {at:[-5.3,35.9],label:'Ceuta',color:'#fff',r:3,dx:-8,dy:12,anchor:'end'},
    {at:[19.8,41.3],label:'Albanie (centres italiens)',color:'#fff',r:3,dx:-8,dy:-6,anchor:'end'},
    {at:[13.2,32.9],label:'Tripoli',color:'#fff',r:3,dx:-8,dy:12,anchor:'end'}
  ],
  lk:1.1, lpos:'tl', legend:[{text:'Méditerranée centrale et Crète',color:R},{text:'Méditerranée occidentale',color:Y},{text:'Canaries',color:O},{text:'Méditerranée orientale',color:PU},{text:'Balkans occidentaux',color:B},{text:'Manche (vers le Royaume-Uni)',color:G}]});
}
if (set === 'espace') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2';
map({ name:'esp-blocs', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La Lune divise le monde : accords Artemis et station lunaire sino-russe (fin 2026)', k:1.5,
  fills:[
    {ids:['036','124','380','392','442','784','826','840','804','410','554','076','616','484','376','642','048','702','170','250','682','566','646','203','724','218','356','032','276','352','528','100','024','056','300','858','756','752','705','440','604','703','051','214','233','196','152','208','591','040','438','246','050','578','348','458','608','620','512','428','400','504','470','372','600','072','480','792','262','008','191','384','674'],color:B,op:0.5},
    {ids:['156','643','862','710','031','586','112','818','558','398'],color:R,op:0.55},
    {ids:['764','686','688'],color:PU,op:0.7}
  ],
  markers:[
    {at:[-100,40],label:'États-Unis',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[100,62],label:'Russie',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[104,34],label:'Chine',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[79,22],label:'Inde',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-52,-10],label:'Brésil',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[134,-25],label:'Australie',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[24,-30],label:'Afr. du Sud',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-66,7],label:'Venezuela',color:'#fff',r:0.01,dx:0,dy:0,anchor:'middle'}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Signataires des accords Artemis (76)',color:B},{text:'Partenaires de la station lunaire ILRS',color:R},{text:'Membres des deux (Thaïlande, Sénégal, Serbie)',color:PU}]});

map({ name:'esp-bases', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les puissances spatiales et leurs principales bases de lancement', k:1.5,
  fills:[
    {ids:['840','643','156','392','356','376','364','408','410'],color:R,op:0.5},
    {ids:['250','276','380','724','056','528','752','578','208','246','756','040','620','372','300','203','616','642','348','442','233','826'],color:B,op:0.45}
  ],
  markers:[
    {at:[-80.6,28.5],label:'Cap Canaveral',color:Y,r:3.5,dx:8,dy:10},
    {at:[-120.6,34.7],label:'Vandenberg',color:Y,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[-97.2,26],label:'Starbase',color:Y,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[-52.8,5.2],label:'Kourou',color:Y,r:4,dx:8,dy:4},
    {at:[-44.4,-2.3],label:'Alcântara',color:Y,r:3,dx:8,dy:8},
    {at:[16,69.3],label:'Andøya',color:Y,r:3,dx:-8,dy:-4,anchor:'end'},
    {at:[40.6,62.9],label:'Plesetsk',color:Y,r:3,dx:8,dy:-4},
    {at:[63.3,45.9],label:'Baïkonour',color:Y,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[128.3,51.9],label:'Vostotchny',color:Y,r:3.5,dx:8,dy:-4},
    {at:[100.3,41],label:'Jiuquan',color:Y,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[102,28.2],label:'Xichang',color:Y,r:3,dx:8,dy:4},
    {at:[110.9,19.6],label:'Wenchang',color:Y,r:3.5,dx:8,dy:12},
    {at:[80.2,13.7],label:'Sriharikota',color:Y,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[131,30.4],label:'Tanegashima',color:Y,r:3.5,dx:8,dy:10},
    {at:[124.7,39.7],label:'Sohae',color:Y,r:3,dx:6,dy:-6},
    {at:[53.9,35.2],label:'Semnan',color:Y,r:3,dx:-6,dy:-8,anchor:'end'},
    {at:[34.7,31.9],label:'Palmachim',color:Y,r:3,dx:-8,dy:10,anchor:'end'},
    {at:[177.9,-39.3],label:'Mahia (Rocket Lab)',color:Y,r:3,dx:-8,dy:14,anchor:'end'}
  ],
  lk:1.25, lpos:'bl', legend:[{text:'États capables de lancer leurs propres satellites',color:R},{text:'États membres de l\'ESA (lanceurs européens)',color:B},{text:'Principales bases de lancement',color:Y}]});
}
if (set === 'technologies') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2';
map({ name:'tech-puces', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La chaîne mondiale des semi-conducteurs : qui fait quoi ?', k:1.5,
  fills:[{ids:['840'],color:B,op:0.5},{ids:['158','410'],color:R,op:0.9},{ids:['392','528'],color:G,op:0.75},{ids:['156'],color:O,op:0.5},{ids:['458','704','608'],color:Y,op:0.45},{ids:['356','276','250','826','376'],color:PU,op:0.4}],
  markers:[
    {at:[-122,37.4],label:'Conception (Nvidia, Apple)',color:'#fff',r:3.5,dx:8,dy:-10},
    {at:[-112,33.4],label:'Usines TSMC, Intel',color:'#fff',r:3,dx:6,dy:16},
    {at:[5.5,51.4],label:'ASML : lithographie EUV',color:'#fff',r:3.5,dx:-8,dy:-10,anchor:'end'},
    {at:[121,24.8],label:'Taïwan : TSMC',color:'#fff',r:4,dx:10,dy:8},
    {at:[127,37.2],label:'Corée : mémoire',color:'#fff',r:3.5,dx:-6,dy:-14,anchor:'end'},
    {at:[139.7,35.7],label:'Japon : matériaux',color:'#fff',r:3,dx:6,dy:-10},
    {at:[121.5,31.2],label:'Chine : SMIC, Huawei',color:'#fff',r:3.5,dx:-10,dy:16,anchor:'end'},
    {at:[100.3,5.4],label:'Malaisie : test et assemblage',color:'#fff',r:3,dx:-8,dy:12,anchor:'end'}
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Conception et logiciels',color:B},{text:'Fabrication avancée et mémoire',color:R},{text:'Équipements et matériaux',color:G},{text:'Chine : fabrication mature, terres rares',color:O},{text:'Assemblage et test',color:Y},{text:'Autres pôles (Inde, Europe, Israël)',color:PU}]});

map({ name:'tech-asie', res:'50m', w:1000, h:640, bbox:[98,8,146,44], title:'Le cœur asiatique de l\'électronique mondiale', k:1.2,
  fills:[{ids:['158'],color:R,op:0.6},{ids:['410'],color:R,op:0.4},{ids:['392'],color:G,op:0.4},{ids:['156'],color:O,op:0.35}],
  markers:[
    {at:[120.97,24.8],label:'Hsinchu : siège de TSMC',color:'#fff',r:4,dx:10,dy:-6},
    {at:[120.3,23],label:'Tainan : usines les plus avancées',color:'#fff',r:3.5,dx:10,dy:12},
    {at:[127,37],label:'Pyeongtaek, Icheon : Samsung, SK Hynix',color:'#fff',r:3.5,dx:-10,dy:-8,anchor:'end'},
    {at:[130.7,32.8],label:'Kumamoto : usine TSMC au Japon',color:'#fff',r:3.5,dx:10,dy:12},
    {at:[141.35,43.06],label:'Hokkaido : Rapidus (2 nm)',color:'#fff',r:3.5,dx:-10,dy:4,anchor:'end'},
    {at:[121.5,31.2],label:'Shanghai : SMIC, Hua Hong',color:'#fff',r:3.5,dx:-10,dy:-6,anchor:'end'},
    {at:[114.06,22.54],label:'Shenzhen : Huawei, électronique',color:'#fff',r:3.5,dx:-10,dy:4,anchor:'end'},
    {at:[114.3,30.6],label:'Wuhan : YMTC (mémoire)',color:'#fff',r:3,dx:-10,dy:4,anchor:'end'},
    {at:[116.4,39.9],label:'Pékin : laboratoires d\'IA',color:'#fff',r:3,dx:-10,dy:-4,anchor:'end'},
    {at:[120.15,30.27],label:'Hangzhou : Alibaba, DeepSeek',color:'#fff',r:3,dx:-10,dy:14,anchor:'end'}
  ],
  lines:[{coords:[[119.6,26.5],[119.9,23.2]],color:Y,width:2,dash:'6 4'}],
  lk:1.1, lpos:'bl', legend:[{text:'Taïwan et Corée : fabrication avancée',color:R},{text:'Japon : équipements, matériaux, relance',color:G},{text:'Chine : rattrapage sous sanctions',color:O},{text:'Détroit de Taïwan (180 km)',color:Y}]});
}
if (set === 'europeest') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', DR='#a83240';
map({ name:'eo-carte', res:'50m', w:1000, h:700, bbox:[12,38.5,42,60], title:'Europe orientale et Balkans : entre l\'Union européenne et la Russie (fin 2026)', k:1.2,
  fills:[
    {ids:['616','440','428','233','642','100','348','703','203','705','191','300','246','040','276','752'],color:B,op:0.45},
    {ids:['804','498','499','008','688','807','070','268'],color:O,op:0.55},{ids:['Kosovo'],color:Y,op:0.55},
    {ids:['643','112'],color:R,op:0.5}
  ],
  polys:[{coords:[[40.2,49.6],[40.1,48.9],[39.7,47.6],[38.2,47.1],[37.0,47.0],[35.3,46.3],[36.7,45.3],[35.5,44.6],[34.4,44.3],[33.4,44.4],[32.4,45.4],[33.6,46.1],[32.4,46.5],[33.5,46.85],[35.0,47.6],[36.2,47.6],[37.4,47.9],[37.7,48.5],[38.0,49.4],[40.2,49.6]],color:DR,op:0.85}],
  labels:[{text:'UKRAINE',at:[30.5,49.6],fs:15,color:'#fff'},{text:'BIÉLORUSSIE',at:[28,53.6],fs:13,color:'#fff'},{text:'RUSSIE',at:[38.5,55.5],fs:15,color:'#fff'},{text:'POLOGNE',at:[19.3,52.2],fs:13,color:'#fff'},{text:'ROUMANIE',at:[24.8,45.9],fs:12,color:'#fff'},{text:'MOLDAVIE',at:[28.6,47.6],fs:9,color:'#fff'},{text:'BULGARIE',at:[25.3,42.7],fs:11,color:'#fff'},{text:'HONGRIE',at:[19.3,47.1],fs:11,color:'#fff'},{text:'SERBIE',at:[20.8,44],fs:10,color:'#fff'},{text:'BALTES',at:[24.5,56.6],fs:11,color:'#fff'},{text:'TURQUIE',at:[33,39.6],fs:12,color:'#fff'},{text:'MER NOIRE',at:[34,43.2],fs:12}],
  markers:[
    {at:[20.5,54.7],label:'Kaliningrad',color:'#fff',r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[23.5,54.2],label:'Corridor de Suwałki',color:Y,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[29.6,46.85],label:'Transnistrie',color:Y,r:3.5,dx:8,dy:16},
    {at:[36.2,51.7],label:'',color:'#fff',r:0.01}
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Membres de l\'UE',color:B},{text:'Candidats à l\'UE',color:O},{text:'Kosovo (candidature déposée)',color:Y},{text:'Russie et Biélorussie',color:R},{text:'Territoires ukrainiens occupés',color:DR}]});

map({ name:'eo-mernoire', res:'50m', w:1000, h:620, bbox:[26.5,40.3,42,48.2], title:'La mer Noire, front maritime de la guerre d\'Ukraine', k:1.25,
  fills:[{ids:['804','498','268'],color:O,op:0.5},{ids:['643'],color:R,op:0.45},{ids:['642','100'],color:B,op:0.5},{ids:['792'],color:G,op:0.4}],
  polys:[{coords:[[40.2,49.6],[40.1,48.9],[39.7,47.6],[38.2,47.1],[37.0,47.0],[35.3,46.3],[36.7,45.3],[35.5,44.6],[34.4,44.3],[33.4,44.4],[32.4,45.4],[33.6,46.1],[32.4,46.5],[33.5,46.85],[35.0,47.6],[36.2,47.6],[37.4,47.9],[37.7,48.5],[38.0,49.4],[40.2,49.6]],color:DR,op:0.85}],
  lines:[{coords:[[30.6,46.2],[30.3,45.4],[29.6,44.5],[29.1,43.0]],color:G,width:3,dash:'7 4',arrow:true}],
  labels:[{text:'UKRAINE',at:[31,47.6],fs:14,color:'#fff'},{text:'RUSSIE',at:[40.5,46.6],fs:14,color:'#fff'},{text:'TURQUIE',at:[34,40.9],fs:14,color:'#fff'},{text:'ROUMANIE',at:[26.9,45.9],fs:11,color:'#fff'},{text:'BULGARIE',at:[26.9,42.6],fs:11,color:'#fff'},{text:'GÉORGIE',at:[41.6,42.15],fs:10,color:'#fff'},{text:'MER NOIRE',at:[34.5,43],fs:16},{text:'CRIMÉE',at:[34.2,45.25],fs:11,color:'#fff'},{text:'MER D\'AZOV',at:[36.6,46.25],fs:9}],
  markers:[
    {at:[30.73,46.48],label:'Odessa',color:'#fff',r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[33.52,44.6],label:'Sébastopol',color:'#fff',r:4,dx:-8,dy:12,anchor:'end'},
    {at:[37.77,44.72],label:'Novorossiïsk',color:'#fff',r:3.5,dx:8,dy:12},
    {at:[28.65,44.17],label:'Constanța (OTAN)',color:'#fff',r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[29.0,41.1],label:'Bosphore (Montreux)',color:'#fff',r:4,dx:-8,dy:14,anchor:'end'},
    {at:[30.2,45.25],label:'Île aux Serpents',color:Y,r:3.5,dx:8,dy:4},
    {at:[36.5,45.3],label:'Pont de Kertch',color:Y,r:3.5,dx:8,dy:-6},
    {at:[37.55,47.1],label:'Marioupol',color:'#fff',r:3,dx:8,dy:-4},
    {at:[29.6,46.85],label:'Transnistrie',color:Y,r:3.5,dx:-8,dy:-8,anchor:'end'}
  ],
  lk:1.0, lpos:'bl', legend:[{text:'Territoires ukrainiens occupés',color:DR},{text:'Riverains membres de l\'OTAN et de l\'UE',color:B},{text:'Corridor maritime ukrainien (depuis 2023)',color:G}]});
}
if (set === 'iran') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'ir-carte', res:'50m', w:1000, h:780, bbox:[43,24.5,64,40.5], title:'L\'Iran : un plateau-forteresse et une mosaïque de peuples', k:1.3,
  fills:[{ids:['364'],color:G,op:0.35}],
  labels:[{text:'PERSES (environ 60 %)',at:[53.5,33],fs:15,color:'#fff'},{text:'AZÉRIS',at:[48.0,37.0],fs:13,color:Y},{text:'KURDES',at:[46.3,35.4],fs:13,color:Y},{text:'LORS',at:[48.4,33.3],fs:11,color:Y},{text:'ARABES',at:[49.4,30.5],fs:12,color:Y},{text:'BALOUTCHES',at:[60.6,27.6],fs:12,color:Y},{text:'TURKMÈNES',at:[55.6,37.7],fs:11,color:Y},{text:'IRAK',at:[44.2,33],fs:12},{text:'TURQUIE',at:[43.6,39.4],fs:11},{text:'AFGHANISTAN',at:[63.2,33.4],fs:11},{text:'PAKISTAN',at:[63.2,27.2],fs:11},{text:'TURKMÉNISTAN',at:[59.6,39.6],fs:11},{text:'MER CASPIENNE',at:[51,39.7],fs:12},{text:'GOLFE PERSIQUE',at:[51.4,27.2],fs:12},{text:'ZAGROS',at:[50.9,31.6],fs:11,color:'#cfd8e3'},{text:'ELBOURZ',at:[52.6,36.7],fs:11,color:'#cfd8e3'},{text:'DASHT-E KAVIR',at:[55.2,34.4],fs:11,color:'#cfd8e3'}],
  markers:[
    {at:[51.39,35.69],label:'Téhéran',color:W,r:5,dx:8,dy:-6},
    {at:[59.6,36.3],label:'Mechhed',color:W,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[51.67,32.65],label:'Ispahan',color:W,r:4,dx:8,dy:4},
    {at:[46.29,38.08],label:'Tabriz',color:W,r:4,dx:8,dy:14},
    {at:[52.53,29.6],label:'Chiraz',color:W,r:4,dx:8,dy:4},
    {at:[50.88,34.64],label:'Qom',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[48.67,31.32],label:'Ahvaz',color:W,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[56.27,27.18],label:'Bandar Abbas',color:W,r:3.5,dx:8,dy:-4},
    {at:[60.86,29.5],label:'Zahedan',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[52.89,30.2],label:'Persépolis',color:Y,r:3.5,dx:8,dy:-6},
    {at:[56.5,26.6],label:'Détroit d\'Ormuz',color:R,r:4,dx:8,dy:14}
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Iran : environ 92 millions d\'habitants',color:G},{text:'Minorités (régions principales)',color:Y},{text:'Grandes villes',color:W}]});

map({ name:'ir-energie', res:'50m', w:1000, h:700, bbox:[44,24,62,38.5], title:'Pétrole, gaz et nucléaire : les sites stratégiques de l\'Iran', k:1.3,
  fills:[{ids:['364'],color:G,op:0.3},{ids:['634','784','682','368','414','048','512'],color:B,op:0.25}],
  markers:[
    {at:[51.73,33.72],label:'Natanz (enrichissement)',color:R,r:4.5,dx:8,dy:4},
    {at:[50.99,34.88],label:'Fordo',color:R,r:4.5,dx:-8,dy:-6,anchor:'end'},
    {at:[51.67,32.65],label:'Ispahan (conversion)',color:R,r:4.5,dx:8,dy:12},
    {at:[49.24,34.37],label:'Arak',color:R,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[50.84,28.83],label:'Bouchehr (centrale)',color:R,r:4.5,dx:-8,dy:14,anchor:'end'},
    {at:[50.32,29.24],label:'Kharg (90 % des exportations de brut)',color:Y,r:4.5,dx:-8,dy:-10,anchor:'end'},
    {at:[48.3,30.35],label:'Abadan (raffinerie)',color:Y,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[52.6,27.5],label:'Assalouyeh : South Pars (gaz partagé avec le Qatar)',color:Y,r:4.5,dx:8,dy:-8},
    {at:[57.77,25.64],label:'Jask',color:Y,r:3.5,dx:8,dy:4},
    {at:[60.64,25.3],label:'Chabahar (port indien)',color:B,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[56.27,27.18],label:'Bandar Abbas (marine)',color:B,r:4,dx:8,dy:-6},
    {at:[51.39,35.69],label:'Téhéran',color:W,r:4,dx:8,dy:-6}
  ],
  lines:[{coords:[[55.8,26.8],[56.4,26.4],[57.1,25.9]],color:R,width:3,dash:'6 4'}],
  labels:[{text:'QATAR',at:[51.2,25.0],fs:10},{text:'ÉMIRATS',at:[54.6,24.4],fs:10},{text:'ARABIE SAOUDITE',at:[46.5,25.6],fs:11},{text:'IRAK',at:[44.8,32.5],fs:11},{text:'KOWEÏT',at:[47.4,29.6],fs:9},{text:'OMAN',at:[57.3,24.4],fs:10},{text:'GOLFE PERSIQUE',at:[50.3,27.3],fs:11},{text:'GOLFE D\'OMAN',at:[59.2,24.6],fs:11}],
  lk:1.1, lpos:'tl', legend:[{text:'Sites nucléaires',color:R},{text:'Pétrole et gaz',color:Y},{text:'Ports et bases navales',color:B},{text:'Détroit d\'Ormuz',color:R}]});
}
if (set === 'turquie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'tr-carte', res:'50m', w:1000, h:620, bbox:[25.3,35.3,45.2,42.6], title:'La Turquie : un pont entre Europe et Asie, entre trois mers', k:1.3,
  fills:[{ids:['792'],color:G,op:0.35},{ids:['196'],color:PU,op:0.35}],
  polys:[{coords:[[37.0,36.7],[37.6,38.3],[38.8,38.9],[40.5,39.4],[42.5,40.0],[44.0,39.5],[44.2,37.3],[42.3,37.1],[40.5,37.0],[38.5,36.8],[37.0,36.7]],color:O,op:0.5}],
  labels:[{text:'ANATOLIE',at:[33.2,39.0],fs:16,color:'#fff'},{text:'THRACE',at:[27.0,41.55],fs:11,color:'#fff'},{text:'KURDES (sud-est)',at:[41.2,38.6],fs:13,color:'#fff'},{text:'MER NOIRE',at:[34.5,42.3],fs:13},{text:'MER ÉGÉE',at:[26.5,38.9],fs:11},{text:'MÉDITERRANÉE',at:[31.0,35.7],fs:13},{text:'GRÈCE',at:[26.0,41.0],fs:10},{text:'BULGARIE',at:[26.2,42.35],fs:10},{text:'SYRIE',at:[38.6,35.6],fs:11},{text:'IRAK',at:[43.6,36.2],fs:11},{text:'IRAN',at:[44.7,38.6],fs:10},{text:'GÉORGIE',at:[43.0,42.2],fs:10},{text:'ARMÉNIE',at:[44.6,40.55],fs:9},{text:'CHYPRE',at:[33.2,35.4],fs:10,color:PU},{text:'TAURUS',at:[32.6,37.5],fs:11,color:'#cfd8e3'},{text:'PONTIQUES',at:[39.0,40.6],fs:11,color:'#cfd8e3'}],
  markers:[
    {at:[32.86,39.93],label:'Ankara',color:W,r:5,dx:8,dy:-6},
    {at:[28.98,41.01],label:'Istanbul',color:W,r:5,dx:-8,dy:14,anchor:'end'},
    {at:[27.14,38.42],label:'Izmir',color:W,r:4,dx:8,dy:4},
    {at:[30.7,36.9],label:'Antalya',color:W,r:3.5,dx:8,dy:12},
    {at:[35.32,37.0],label:'Adana',color:W,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[35.42,36.98],label:'Incirlik (base OTAN)',color:B,r:4,dx:8,dy:14},
    {at:[40.23,37.91],label:'Diyarbakır',color:W,r:4,dx:8,dy:4},
    {at:[29.0,41.15],label:'Bosphore',color:R,r:3.5,dx:8,dy:-14},
    {at:[26.4,40.2],label:'Dardanelles',color:R,r:3.5,dx:8,dy:14},
    {at:[38.4,39.0],label:'Kürecik (radar OTAN)',color:B,r:3.5,dx:8,dy:-6},
    {at:[38.32,38.3],label:'Barrage Atatürk',color:B,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[43.0,37.3],label:'Qandil (PKK), en Irak →',color:R,r:0.01,dx:-4,dy:16,anchor:'end'}
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Turquie : environ 86 millions d\'habitants',color:G},{text:'Zone à majorité kurde',color:O},{text:'Détroits turcs',color:R},{text:'Installations de l\'OTAN',color:B}]});

map({ name:'tr-influence', res:'110m', w:1000, h:700, bbox:[5,-3,72,50], title:'La projection de la Turquie : bases, alliés et monde turcique', k:1.3,
  fills:[{ids:['792'],color:G,op:0.6},{ids:['031','398','417','860','795'],color:Y,op:0.4},{ids:['434','706','634','008','070','499','804','586'],color:B,op:0.3}],
  markers:[
    {at:[51.3,25.2],label:'Qatar (base Tariq ibn Ziyad)',color:R,r:4.5,dx:8,dy:4},
    {at:[45.3,2.0],label:'Somalie (camp TURKSOM)',color:R,r:4.5,dx:8,dy:4},
    {at:[13.2,32.9],label:'Libye (Tripoli, Al-Watiya)',color:R,r:4.5,dx:8,dy:14},
    {at:[38.0,36.6],label:'Nord de la Syrie',color:R,r:4.5,dx:6,dy:20},
    {at:[43.8,37.0],label:'Kurdistan irakien (Bachiqa)',color:R,r:4.5,dx:8,dy:4},
    {at:[33.4,35.25],label:'Chypre du Nord',color:R,r:4.5,dx:-8,dy:14,anchor:'end'},
    {at:[49.9,40.4],label:'Azerbaïdjan',color:R,r:4.5,dx:8,dy:-6},
    {at:[32.9,39.9],label:'Ankara',color:W,r:5,dx:-8,dy:-8,anchor:'end'}
  ],
  labels:[{text:'MONDE TURCIQUE',at:[62,46],fs:14,color:Y},{text:'MER NOIRE',at:[34,43.3],fs:10},{text:'MÉDITERRANÉE',at:[18,35.3],fs:11},{text:'MER ROUGE',at:[38.6,19],fs:10},{text:'OCÉAN INDIEN',at:[62,8],fs:12}],
  lk:1.1, lpos:'bl', legend:[{text:'Turquie',color:G},{text:'États turcophones (Organisation des États turciques)',color:Y},{text:'Partenaires (drones, accords de défense)',color:B},{text:'Présence militaire turque',color:R}]});
}
if (set === 'israel') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', IL='#5ec2ff';
map({ name:'is-region', res:'110m', w:1000, h:760, bbox:[24,10,62,42], title:'Israël dans son environnement stratégique', k:1.3,
  fills:[{ids:['376'],color:IL,op:0.95},{ids:['818','400'],color:G,op:0.45},{ids:['784','048','504','729'],color:Y,op:0.45},{ids:['364'],color:R,op:0.5},{ids:['887'],color:O,op:0.45},{ids:['422'],color:O,op:0.45},{ids:['682'],color:PU,op:0.3}],
  lines:[{coords:[[51.4,35.7],[35.2,31.8]],color:R,width:2,dash:'6 4'},{coords:[[44.2,15.4],[35.0,29.6]],color:O,width:2,dash:'6 4'}],
  markers:[
    {at:[35.2,31.78],label:'Jérusalem',color:W,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[51.4,35.7],label:'Téhéran (1 600 km)',color:W,r:4,dx:8,dy:-6},
    {at:[44.2,15.35],label:'Sanaa (Houthis, 2 000 km)',color:W,r:4,dx:8,dy:4},
    {at:[35.5,33.89],label:'Beyrouth (Hezbollah)',color:W,r:3.5,dx:8,dy:-8},
    {at:[36.3,33.5],label:'Damas',color:W,r:3.5,dx:8,dy:8},
    {at:[54.4,24.45],label:'Abou Dhabi',color:W,r:3.5,dx:8,dy:4},
    {at:[50.6,26.2],label:'Manama',color:W,r:3,dx:-8,dy:-6,anchor:'end'},
    {at:[31.2,30.05],label:'Le Caire',color:W,r:3.5,dx:-8,dy:4,anchor:'end'}
  ],
  labels:[{text:'IRAN',at:[55,32],fs:14,color:'#fff'},{text:'ARABIE SAOUDITE',at:[45,23.5],fs:12,color:'#fff'},{text:'ÉGYPTE',at:[29.5,26.5],fs:12},{text:'YÉMEN',at:[47.5,16],fs:11},{text:'IRAK',at:[43.5,33],fs:11},{text:'SOUDAN',at:[30,15.5],fs:11},{text:'TURQUIE',at:[34,39.3],fs:11},{text:'MER ROUGE',at:[38.2,20.5],fs:10},{text:'MÉDITERRANÉE',at:[28.5,34.0],fs:11}],
  lk:1.1, lpos:'bl', legend:[{text:'Israël',color:IL},{text:'Traités de paix (Égypte 1979, Jordanie 1994)',color:G},{text:'Accords d\'Abraham (2020)',color:Y},{text:'Arabie saoudite (normalisation suspendue)',color:PU},{text:'Iran et ses alliés (« axe de la résistance »)',color:R},{text:'Alliés de l\'Iran : Hezbollah (Liban), Houthis (Yémen)',color:O}]});

map({ name:'is-nord', res:'10m', w:900, h:820, bbox:[34.85,32.45,36.65,34.05], title:'Le front nord : Liban, Golan et sud de la Syrie', k:1.3,
  fills:[{ids:['376'],color:IL,op:0.6},{ids:['422'],color:G,op:0.3},{ids:['760'],color:'#9aa5b1',op:0.3},{ids:['400'],color:'#9aa5b1',op:0.25}],
  polys:[
    {coords:[[35.69,33.28],[35.86,33.34],[35.96,32.9],[35.88,32.68],[35.65,32.72],[35.69,33.28]],color:Y,op:0.75},
    {coords:[[35.86,33.34],[35.97,33.38],[36.05,33.1],[36.02,32.82],[35.96,32.9],[35.86,33.34]],color:R,op:0.45},
    {coords:[[35.1,33.09],[35.1,33.34],[35.25,33.37],[35.48,33.33],[35.52,33.27],[35.5,33.1],[35.1,33.09]],color:O,op:0.5}
  ],
  lines:[{coords:[[35.24,33.34],[35.42,33.32],[35.5,33.3],[35.53,33.38],[35.6,33.48]],color:'#fff',width:1.6,dash:'4 3'}],
  markers:[
    {at:[35.5,33.89],label:'Beyrouth',color:W,r:4,dx:8,dy:-6},
    {at:[35.2,33.27],label:'Tyr',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[35.37,33.56],label:'Saïda',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[36.3,33.51],label:'Damas',color:W,r:4,dx:8,dy:4},
    {at:[34.99,32.8],label:'Haïfa',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[35.57,33.21],label:'Kiryat Shmona',color:W,r:3,dx:8,dy:-6},
    {at:[35.82,33.42],label:'Mont Hermon',color:Y,r:3.5,dx:8,dy:-6},
    {at:[35.53,32.8],label:'Lac de Tibériade',color:B,r:0.01,dx:-6,dy:4,anchor:'end'},
    {at:[35.95,33.25],label:'Kuneitra',color:W,r:3,dx:8,dy:4},
    {at:[36.1,32.62],label:'Deraa',color:W,r:3,dx:8,dy:4}
  ],
  labels:[{text:'LIBAN',at:[35.85,33.8],fs:14,color:'#fff'},{text:'SYRIE',at:[36.4,33.0],fs:14,color:'#fff'},{text:'ISRAËL',at:[35.25,32.95],fs:13,color:'#fff'},{text:'MÉDITERRANÉE',at:[35.0,33.65],fs:11},{text:'Litani',at:[35.36,33.38],fs:9,color:'#fff'}],
  lk:1.1, lpos:'bl', legend:[{text:'Israël',color:IL},{text:'Golan (occupé en 1967, annexé en 1981)',color:Y},{text:'Zone tampon occupée en Syrie depuis décembre 2024',color:R},{text:'Sud-Liban : zone de la résolution 1701 (sud du Litani)',color:O}]});
}
if (set === 'arabie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'sa-carte', res:'50m', w:1000, h:820, bbox:[34,14.8,57,33], title:'L\'Arabie saoudite : lieux saints, pétrole et grands projets', k:1.3,
  fills:[{ids:['682'],color:G,op:0.4}],
  lines:[{coords:[[49.9,26.1],[47.5,25.5],[44.5,24.8],[41.5,24.3],[38.06,24.09]],color:Y,width:2.6,dash:'7 4'}],
  markers:[
    {at:[46.72,24.71],label:'Riyad',color:W,r:5,dx:-8,dy:-8,anchor:'end'},
    {at:[39.83,21.42],label:'La Mecque',color:G,r:5,dx:8,dy:4},
    {at:[39.61,24.47],label:'Médine',color:G,r:5,dx:-8,dy:-6,anchor:'end'},
    {at:[39.17,21.54],label:'Djedda',color:W,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[50.1,26.43],label:'Dhahran (Aramco)',color:Y,r:4.5,dx:8,dy:-8},
    {at:[49.68,25.94],label:'Abqaiq',color:Y,r:4,dx:8,dy:10},
    {at:[49.3,25.2],label:'Ghawar',color:Y,r:4.5,dx:8,dy:16},
    {at:[48.8,27.9],label:'Safaniya',color:Y,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[38.06,24.09],label:'Yanbu',color:Y,r:4.5,dx:6,dy:18},
    {at:[35.2,27.9],label:'NEOM',color:B,r:4.5,dx:8,dy:4},
    {at:[37.9,26.6],label:'AlUla',color:B,r:3.5,dx:8,dy:4},
    {at:[42.5,18.2],label:'Abha',color:W,r:3.5,dx:8,dy:4},
    {at:[44.2,15.35],label:'Sanaa (Houthis)',color:R,r:4,dx:8,dy:4}
  ],
  labels:[{text:'NAJD',at:[44.5,26.6],fs:13,color:'#fff'},{text:'HEDJAZ',at:[38.6,23.0],fs:12,color:'#fff'},{text:'RUB AL-KHALI',at:[50.5,20.5],fs:13,color:'#cfd8e3'},{text:'IRAK',at:[44.5,31.6],fs:11},{text:'JORDANIE',at:[37.0,31.0],fs:10},{text:'KOWEÏT',at:[47.6,29.4],fs:9},{text:'QATAR',at:[51.2,25.0],fs:9},{text:'ÉMIRATS',at:[54.5,23.7],fs:10},{text:'OMAN',at:[56.0,20.5],fs:11},{text:'YÉMEN',at:[47.5,16.2],fs:11},{text:'IRAN',at:[53.5,30.5],fs:11},{text:'ÉGYPTE',at:[34.8,25.0],fs:10},{text:'MER ROUGE',at:[37.2,21.0],fs:11},{text:'GOLFE',at:[51.4,27.4],fs:10}],
  lk:1.1, lpos:'bl', legend:[{text:'Arabie saoudite : environ 35 millions d\'habitants',color:G},{text:'Pétrole et oléoduc Est-Ouest (vers Yanbu)',color:Y},{text:'Projets de Vision 2030',color:B},{text:'Houthis (Yémen)',color:R}]});

map({ name:'sa-golfe', res:'50m', w:1000, h:700, bbox:[43,20,60,31.5], title:'Les monarchies du Golfe : richesses, bases et rivalités', k:1.3,
  fills:[{ids:['682'],color:G,op:0.35},{ids:['784'],color:Y,op:0.45},{ids:['634'],color:PU,op:0.6},{ids:['414','048'],color:B,op:0.5},{ids:['512'],color:O,op:0.35},{ids:['364'],color:R,op:0.3}],
  markers:[
    {at:[51.53,25.29],label:'Doha',color:W,r:4,dx:8,dy:4},
    {at:[51.31,25.12],label:'Al-Udeid (base américaine)',color:B,r:4,dx:-8,dy:18,anchor:'end'},
    {at:[51.53,25.9],label:'Ras Laffan (GNL, frappé en mars 2026)',color:R,r:4.5,dx:8,dy:-10},
    {at:[50.58,26.22],label:'Manama (Ve flotte)',color:W,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[47.98,29.37],label:'Koweït',color:W,r:4,dx:8,dy:4},
    {at:[54.37,24.45],label:'Abou Dhabi',color:W,r:4,dx:8,dy:10},
    {at:[55.27,25.2],label:'Dubaï',color:W,r:4,dx:8,dy:-6},
    {at:[56.35,25.12],label:'Fujaïrah (oléoduc évitant Ormuz)',color:Y,r:4,dx:8,dy:10},
    {at:[58.4,23.6],label:'Mascate',color:W,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[46.72,24.71],label:'Riyad',color:W,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[56.3,26.6],label:'Ormuz',color:R,r:4.5,dx:-8,dy:-6,anchor:'end'},
    {at:[52.6,27.5],label:'South Pars / North Dome',color:Y,r:4,dx:8,dy:-8}
  ],
  lines:[{coords:[[54.2,24.0],[55.3,24.6],[56.35,25.12]],color:Y,width:2.2,dash:'6 4'}],
  labels:[{text:'ARABIE SAOUDITE',at:[47.5,23.0],fs:13,color:'#fff'},{text:'IRAN',at:[54.5,29.8],fs:13,color:'#fff'},{text:'IRAK',at:[45.2,30.8],fs:11},{text:'OMAN',at:[56.8,21.5],fs:12,color:'#fff'},{text:'GOLFE PERSIQUE',at:[50.8,27.9],fs:11},{text:'GOLFE D\'OMAN',at:[59.0,24.2],fs:10}],
  lk:1.1, lpos:'bl', legend:[{text:'Arabie saoudite',color:G},{text:'Émirats arabes unis',color:Y},{text:'Qatar',color:PU},{text:'Koweït et Bahreïn',color:B},{text:'Oman (médiateur)',color:O},{text:'Iran',color:R}]});
}
if (set === 'japon') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'jp-carte', res:'50m', w:1000, h:900, bbox:[122,23,150,46.5], title:'Le Japon : un archipel en première ligne', k:1.3,
  fills:[{ids:['392'],color:G,op:0.45},{ids:['156'],color:R,op:0.2},{ids:['408'],color:R,op:0.35},{ids:['410'],color:B,op:0.3},{ids:['643'],color:O,op:0.25},{ids:['158'],color:B,op:0.3}],
  markers:[
    {at:[139.69,35.69],label:'Tokyo',color:W,r:5,dx:8,dy:4},
    {at:[135.5,34.69],label:'Osaka',color:W,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[132.46,34.39],label:'Hiroshima',color:W,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[129.87,32.75],label:'Nagasaki',color:W,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[141.35,43.06],label:'Sapporo',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[141.03,37.42],label:'Fukushima',color:Y,r:4,dx:8,dy:4},
    {at:[127.68,26.21],label:'Okinawa (bases américaines)',color:B,r:4.5,dx:8,dy:10},
    {at:[123.5,25.75],label:'Senkaku / Diaoyu',color:R,r:4.5,dx:8,dy:-16},
    {at:[131.87,37.24],label:'Takeshima / Dokdo',color:R,r:4.5,dx:8,dy:-6},
    {at:[147.0,44.4],label:'Kouriles du Sud',color:R,r:4.5,dx:-8,dy:-12,anchor:'end'},
    {at:[139.35,35.28],label:'Yokosuka (VIIe flotte)',color:B,r:3.5,dx:8,dy:16},
    {at:[123.0,24.45],label:'Yonaguni (110 km de Taïwan)',color:Y,r:3.5,dx:8,dy:14},
    {at:[126.98,37.57],label:'Séoul',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[125.75,39.02],label:'Pyongyang',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[121.5,25.05],label:'Taipei',color:W,r:0.01,dx:0,dy:0}
  ],
  labels:[{text:'JAPON',at:[138.3,37.0],fs:16,color:'#fff'},{text:'CHINE',at:[124.5,43.5],fs:13,color:'#fff'},{text:'CORÉE DU NORD',at:[128.0,40.8],fs:11,color:'#fff'},{text:'CORÉE DU SUD',at:[128.2,36.0],fs:10,color:'#fff'},{text:'RUSSIE',at:[136.0,45.8],fs:12,color:'#fff'},{text:'TAÏWAN',at:[124.3,23.6],fs:10,color:'#fff'},{text:'MER DU JAPON',at:[134.5,40.5],fs:12},{text:'OCÉAN PACIFIQUE',at:[144.5,33.0],fs:13},{text:'MER DE CHINE ORIENTALE',at:[126.0,30.0],fs:11},{text:'HOKKAIDO',at:[143.0,43.0],fs:10,color:'#cfd8e3'},{text:'HONSHU',at:[140.0,39.0],fs:10,color:'#cfd8e3'},{text:'KYUSHU',at:[131.0,32.0],fs:10,color:'#cfd8e3'},{text:'RYUKYU',at:[129.6,27.8],fs:10,color:'#cfd8e3'}],
  lk:1.1, lpos:'tl', legend:[{text:'Japon : environ 123 millions d\'habitants',color:G},{text:'Territoires disputés',color:R},{text:'Alliés et bases américaines',color:B},{text:'Fukushima (2011) et îles frontières',color:Y}]});

map({ name:'jp-empire', res:'110m', w:1000, h:760, bbox:[88,-12,170,55], title:'L\'Empire japonais : de Taïwan (1895) à l\'apogée de 1942', k:1.3,
  fills:[{ids:['392'],color:R,op:0.85},{ids:['158','410','408'],color:R,op:0.6},{ids:['608','360','458','104','704','418','116','096','626'],color:O,op:0.5},{ids:['764'],color:Y,op:0.4}],
  polys:[
    {coords:[[118,40],[120,40.5],[121.5,39],[124.5,40],[128,42],[130.5,42.5],[131,44.5],[134,48],[130,48.5],[127.5,50],[125,53],[121,53.3],[119,50],[115.5,47],[119.5,46],[118,42],[118,40]].reverse(),color:R,op:0.5},
    {coords:[[110,20],[117,23],[119.5,26],[122,30],[121,32],[120.5,36],[118,38],[116,40],[113,40],[112,36],[112,30],[109,24],[110,20]].reverse(),color:O,op:0.45}
  ],
  markers:[
    {at:[139.69,35.69],label:'Tokyo',color:W,r:4.5,dx:8,dy:4},
    {at:[160.5,22.5],label:'Pearl Harbor (7 déc. 1941) →',color:W,r:0.01,dx:0,dy:0},
    {at:[160.0,-9.4],label:'Guadalcanal (1942-1943)',color:W,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[103.85,1.29],label:'Singapour (fév. 1942)',color:W,r:4,dx:8,dy:4},
    {at:[118.78,32.06],label:'Nankin (1937)',color:W,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[125.3,43.9],label:'Mandchoukouo (1932)',color:W,r:0.01,dx:0,dy:-2},
    {at:[129.87,32.75],label:'Nagasaki',color:Y,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[132.46,34.39],label:'Hiroshima',color:Y,r:3.5,dx:-6,dy:-8,anchor:'end'},
    {at:[166.6,19.3],label:'Wake',color:W,r:3,dx:-6,dy:14,anchor:'end'},
    {at:[145.75,15.2],label:'Saipan (1944)',color:W,r:3.5,dx:8,dy:4},
    {at:[127.68,26.21],label:'Okinawa (1945)',color:W,r:3.5,dx:8,dy:10}
  ],
  labels:[{text:'CHINE',at:[103,33],fs:13,color:'#fff'},{text:'URSS',at:[110,52],fs:12},{text:'INDE BRITANNIQUE',at:[92,24],fs:10},{text:'AUSTRALIE',at:[134,-8],fs:12},{text:'OCÉAN PACIFIQUE',at:[155,32],fs:13},{text:'Midway (juin 1942) →',at:[163,27.5],fs:10,color:'#fff'}],
  lk:1.1, lpos:'bl', legend:[{text:'Japon et colonies (Taïwan 1895, Corée 1910, Mandchourie 1931-1932)',color:R},{text:'Conquêtes de 1937-1942',color:O},{text:'Thaïlande, alliée du Japon',color:Y}]});
}
if (set === 'bresil') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'br-carte', res:'50m', w:1000, h:960, bbox:[-75,-34.5,-33,6], title:'Le Brésil : un pays-continent', k:1.3,
  fills:[{ids:['076'],color:G,op:0.25}],
  polys:[{coords:[[-73.8,-7.3],[-72,-10],[-66,-10.5],[-60,-13.5],[-55,-15],[-50.5,-13.5],[-48,-9],[-44,-6],[-44,-2.5],[-50,0],[-51.5,4],[-60,5],[-67,2],[-70,0],[-73.8,-7.3]].reverse(),color:'#2f9e5b',op:0.55}],
  lines:[{coords:[[-60,-13.5],[-55,-12],[-52,-10],[-49.5,-7],[-48,-4],[-47,-2.5]],color:O,width:3,dash:'7 4'}],
  markers:[
    {at:[-47.88,-15.79],label:'Brasília',color:W,r:5,dx:8,dy:-6},
    {at:[-46.63,-23.55],label:'São Paulo',color:W,r:5,dx:-8,dy:6,anchor:'end'},
    {at:[-43.2,-22.9],label:'Rio de Janeiro',color:W,r:4.5,dx:8,dy:4},
    {at:[-38.5,-12.97],label:'Salvador',color:W,r:4,dx:8,dy:4},
    {at:[-34.88,-8.05],label:'Recife',color:W,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[-60.02,-3.12],label:'Manaus (zone franche)',color:W,r:4,dx:8,dy:-6},
    {at:[-48.5,-1.45],label:'Belém (COP30)',color:W,r:4,dx:8,dy:-8},
    {at:[-54.59,-25.41],label:'Itaipu (barrage binational)',color:B,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[-41.5,-24.5],label:'Pré-sal (pétrole offshore)',color:Y,r:5,dx:8,dy:14},
    {at:[-44.4,-2.37],label:'Alcântara (base spatiale)',color:B,r:3.5,dx:8,dy:4},
    {at:[-50.15,-6.05],label:'Carajás (fer)',color:Y,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[-56.1,-15.6],label:'Mato Grosso (soja)',color:Y,r:4,dx:-8,dy:4,anchor:'end'}
  ],
  labels:[{text:'AMAZONIE',at:[-62,-5],fs:16,color:'#fff'},{text:'CERRADO',at:[-48,-12.5],fs:12,color:'#cfd8e3'},{text:'NORDESTE',at:[-40,-7.5],fs:12,color:'#cfd8e3'},{text:'SUD-EST',at:[-45,-19.5],fs:12,color:'#cfd8e3'},{text:'SUD',at:[-52,-28.5],fs:12,color:'#cfd8e3'},{text:'PANTANAL',at:[-57,-18.5],fs:10,color:'#cfd8e3'},{text:'OCÉAN ATLANTIQUE',at:[-38,-28],fs:13},{text:'VENEZUELA',at:[-65,5.4],fs:10},{text:'COLOMBIE',at:[-73,2.5],fs:10},{text:'PÉROU',at:[-73.5,-10.5],fs:10},{text:'BOLIVIE',at:[-64.5,-17],fs:10},{text:'PARAGUAY',at:[-58.5,-23],fs:9},{text:'ARGENTINE',at:[-63,-29.5],fs:10},{text:'URUGUAY',at:[-55.8,-32.6],fs:9},{text:'GUYANE (France)',at:[-52.5,4.6],fs:8}],
  lk:1.1, lpos:'bl', legend:[{text:'Brésil : 213 millions d\'habitants, 8,5 millions de km²',color:G},{text:'Amazonie (forêt)',color:'#2f9e5b'},{text:'« Arc de la déforestation »',color:O},{text:'Ressources (pétrole, fer, soja)',color:Y},{text:'Infrastructures stratégiques',color:B}]});
}
if (set === 'pakistan') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'pk-carte', res:'50m', w:1000, h:860, bbox:[60,23.5,80,39.8], title:'Le Pakistan : un État entre Indus, Cachemire et frontière afghane', k:1.3,
  fills:[{ids:['586'],color:G,op:0.4},{ids:['356'],color:R,op:0.25},{ids:['004'],color:O,op:0.3},{ids:['156'],color:B,op:0.25},{ids:['364'],color:PU,op:0.2}],
  lines:[
    {coords:[[74.65,32.85],[74.1,33.3],[73.9,33.9],[74.1,34.4],[74.6,34.7],[75.4,34.65],[76.1,34.6],[76.7,34.85],[77.05,35.0]],color:R,width:3,dash:'6 4'},
    {coords:[[75.99,39.47],[75.42,36.85],[74.3,35.92],[73.05,33.69],[70.9,31.83],[66.99,30.18],[64.5,27.5],[62.33,25.13]],color:B,width:2.6,dash:'8 4'},
    {coords:[[75.6,35.3],[74.5,35.7],[73.5,35.2],[72.6,34.3],[71.9,33.0],[71.2,31.5],[70.7,29.5],[69.5,28.2],[68.5,27.0],[68.3,25.5],[67.5,24.2]],color:'#7fc8ff',width:2.2}
  ],
  markers:[
    {at:[73.05,33.69],label:'Islamabad / Rawalpindi (GHQ)',color:W,r:5,dx:-10,dy:18,anchor:'end'},
    {at:[74.35,31.55],label:'Lahore',color:W,r:4.5,dx:8,dy:4},
    {at:[67.0,24.86],label:'Karachi',color:W,r:5,dx:8,dy:10},
    {at:[71.58,34.01],label:'Peshawar',color:W,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[66.99,30.18],label:'Quetta',color:W,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[62.33,25.13],label:'Gwadar (port chinois)',color:B,r:4.5,dx:8,dy:14},
    {at:[60.64,25.29],label:'Chabahar (port indo-iranien)',color:PU,r:3.5,dx:4,dy:-10},
    {at:[69.17,34.53],label:'Kaboul',color:W,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[77.2,28.61],label:'New Delhi',color:W,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[74.8,34.08],label:'Srinagar',color:W,r:3.5,dx:4,dy:20},
    {at:[73.21,34.15],label:'Abbottabad (Ben Laden, 2011)',color:Y,r:3.5,dx:8,dy:-14},
    {at:[71.68,29.4],label:'Bahawalpur (frappé en mai 2025)',color:R,r:3.5,dx:8,dy:4},
    {at:[75.32,34.01],label:'Pahalgam (avril 2025)',color:R,r:3.5,dx:8,dy:6},
    {at:[77.1,35.4],label:'Siachen',color:R,r:3.5,dx:8,dy:-6},
    {at:[64.4,28.8],label:'Chagai (essais nucléaires 1998)',color:Y,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[75.42,36.85],label:'Khunjerab',color:B,r:3,dx:8,dy:4}
  ],
  labels:[{text:'PENDJAB',at:[72.3,30.8],fs:12,color:'#fff'},{text:'SIND',at:[68.6,26.2],fs:12,color:'#fff'},{text:'BALOUTCHISTAN',at:[65.6,27.3],fs:12,color:'#fff'},{text:'KHYBER',at:[71.3,35.3],fs:10,color:'#fff'},{text:'PAKHTUNKHWA',at:[71.3,34.85],fs:10,color:'#fff'},{text:'GILGIT-BALTISTAN',at:[73.4,36.3],fs:10,color:'#fff'},{text:'AFGHANISTAN',at:[65.5,33.4],fs:13,color:'#fff'},{text:'INDE',at:[76.8,30.0],fs:14,color:'#fff'},{text:'CHINE',at:[78.5,37.8],fs:13,color:'#fff'},{text:'IRAN',at:[61.0,31.0],fs:12,color:'#fff'},{text:'MER D\'ARABIE',at:[64.0,24.0],fs:11},{text:'Ligne Durand',at:[68.6,31.9],fs:9,color:'#ffd0a0'},{text:'Indus',at:[70.2,28.9],fs:10,color:'#7fc8ff'},{text:'Ligne de contrôle',at:[76.4,33.0],fs:9,color:'#ffb0b0'}],
  lk:1.1, lpos:'tl', legend:[{text:'Pakistan : environ 250 millions d\'habitants',color:G},{text:'Inde et ligne de contrôle au Cachemire',color:R},{text:'Afghanistan des talibans (guerre ouverte en 2026)',color:O},{text:'Corridor économique Chine-Pakistan (CPEC)',color:B},{text:'Indus',color:'#7fc8ff'}]});

map({ name:'pk-monde', res:'110m', w:1000, h:700, bbox:[20,5,125,52], title:'Le Pakistan dans son environnement stratégique (2026)', k:1.3,
  fills:[{ids:['586'],color:G,op:0.85},{ids:['156'],color:B,op:0.55},{ids:['682'],color:Y,op:0.55},{ids:['792'],color:Y,op:0.35},{ids:['356'],color:R,op:0.5},{ids:['004'],color:O,op:0.55},{ids:['364'],color:PU,op:0.4},{ids:['050'],color:G,op:0.3},{ids:['784'],color:O,op:0.25}],
  markers:[
    {at:[73.05,33.69],label:'Islamabad (médiation États-Unis-Iran, 2026)',color:W,r:5,dx:10,dy:22},
    {at:[116.4,39.9],label:'Pékin : allié « de tous les temps »',color:W,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[46.72,24.71],label:'Riyad (pacte de défense, 2025)',color:W,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[32.86,39.93],label:'Ankara',color:W,r:3.5,dx:8,dy:-6},
    {at:[51.39,35.69],label:'Téhéran',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[77.2,28.61],label:'New Delhi',color:W,r:4,dx:8,dy:10},
    {at:[90.41,23.81],label:'Dacca (ex-Pakistan oriental, 1971)',color:W,r:3.5,dx:8,dy:4},
    {at:[62.33,25.13],label:'Gwadar',color:B,r:3.5,dx:-6,dy:16,anchor:'end'}
  ],
  lines:[{coords:[[75.99,39.47],[75.42,36.85],[73.05,33.69],[66.99,30.18],[62.33,25.13]],color:B,width:2.4,dash:'7 4'}],
  labels:[{text:'CHINE',at:[100,35],fs:14,color:'#fff'},{text:'INDE',at:[78.5,21],fs:14,color:'#fff'},{text:'ARABIE',at:[45,20.5],fs:11,color:'#fff'},{text:'IRAN',at:[55,32],fs:12,color:'#fff'},{text:'TURQUIE',at:[36,38.3],fs:10,color:'#fff'},{text:'AFGH.',at:[66,34.5],fs:9,color:'#fff'},{text:'RUSSIE',at:[80,49],fs:12},{text:'OCÉAN INDIEN',at:[72,10],fs:13},{text:'MER D\'ARABIE',at:[63,17],fs:10}],
  lk:1.1, lpos:'bl', legend:[{text:'Pakistan',color:G},{text:'Chine et corridor CPEC',color:B},{text:'Partenaires sunnites (Arabie, Turquie)',color:Y},{text:'Inde, rival existentiel',color:R},{text:'Afghanistan (guerre) et Émirats (tensions)',color:O},{text:'Iran, voisin et médiation',color:PU}]});
}
if (set === 'ormuz') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'oz-carte', res:'10m', w:1000, h:780, bbox:[53.2,23.6,58.8,28.0], title:'Le détroit d\'Ormuz : îles, ports et couloirs de navigation', k:1.3,
  fills:[{ids:['364'],color:R,op:0.3},{ids:['512'],color:O,op:0.4},{ids:['784'],color:Y,op:0.35}],
  lines:[
    {coords:[[54.6,26.0],[55.6,26.3],[56.2,26.5],[56.55,26.55],[56.85,26.3],[57.2,25.9],[57.6,25.4]],color:B,width:2.2,dash:'6 4'},
    {coords:[[54.6,26.15],[55.6,26.45],[56.2,26.65],[56.62,26.68],[56.98,26.38],[57.35,25.95],[57.75,25.45]],color:B,width:2.2,dash:'6 4'},
    {coords:[[53.65,23.85],[54.6,24.2],[55.5,24.6],[56.34,25.12]],color:Y,width:3},
    {coords:[[53.2,27.6],[54.5,27.45],[55.8,27.4],[56.8,27.05],[57.3,26.4],[57.77,25.64]],color:G,width:2.4,dash:'3 4'}
  ],
  markers:[
    {at:[56.27,27.18],label:'Bandar Abbas (base navale)',color:W,r:5,dx:8,dy:-8},
    {at:[55.9,26.78],label:'Qeshm',color:R,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[56.46,27.06],label:'Ormuz (île)',color:R,r:3.5,dx:8,dy:4},
    {at:[56.36,26.86],label:'Larak',color:R,r:3.5,dx:8,dy:8},
    {at:[55.3,26.26],label:'Grande Tomb',color:PU,r:3.5,dx:8,dy:-6},
    {at:[55.15,26.24],label:'Petite Tomb',color:PU,r:3,dx:-8,dy:-6,anchor:'end'},
    {at:[55.03,25.88],label:'Abou Moussa',color:PU,r:3.5,dx:8,dy:6},
    {at:[54.54,25.91],label:'Sirri',color:R,r:3,dx:-8,dy:-6,anchor:'end'},
    {at:[53.98,26.53],label:'Kish',color:R,r:3,dx:-8,dy:4,anchor:'end'},
    {at:[56.25,26.18],label:'Khasab',color:W,r:3.5,dx:-8,dy:8,anchor:'end'},
    {at:[56.34,25.12],label:'Fujaïrah (terminal)',color:Y,r:5,dx:8,dy:6},
    {at:[55.27,25.2],label:'Dubaï',color:W,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[55.94,25.79],label:'Ras el-Khaïmah',color:W,r:3,dx:-8,dy:10,anchor:'end'},
    {at:[57.77,25.64],label:'Jask (terminal iranien)',color:G,r:4.5,dx:8,dy:-6},
    {at:[54.37,24.47],label:'Abou Dhabi',color:W,r:4,dx:-6,dy:16,anchor:'end'}
  ],
  labels:[{text:'IRAN',at:[57.0,27.75],fs:16,color:'#fff'},{text:'OMAN',at:[57.9,24.4],fs:13,color:'#fff'},{text:'MUSANDAM',at:[56.3,25.95],fs:9,color:'#fff'},{text:'(Oman)',at:[56.3,25.82],fs:8,color:'#fff'},{text:'ÉMIRATS ARABES UNIS',at:[55.0,24.1],fs:11,color:'#fff'},{text:'GOLFE PERSIQUE',at:[54.2,26.0],fs:12},{text:'GOLFE D\'OMAN',at:[58.0,25.0],fs:12},{text:'≈ 33 km',at:[56.75,26.72],fs:11,color:'#ffd84a'},{text:'Couloirs de navigation',at:[57.95,26.35],fs:9,color:'#9fdcff'}],
  lk:1.1, lpos:'tl', legend:[{text:'Iran',color:R},{text:'Oman',color:O},{text:'Émirats arabes unis',color:Y},{text:'Îles disputées (occupées par l\'Iran depuis 1971)',color:PU},{text:'Oléoduc Habshan-Fujaïrah (1,8 Mb/j)',color:Y},{text:'Oléoduc iranien Goreh-Jask',color:G},{text:'Couloirs entrant et sortant',color:B}]});

map({ name:'oz-flux', res:'110m', w:1000, h:640, bbox:[-5,-8,145,52], title:'Ormuz, artère énergétique de l\'Asie : les flux de 2024', k:1.3,
  fills:[{ids:['682','368','414','784','634','364'],color:Y,op:0.55},{ids:['156'],color:R,op:0.45},{ids:['356'],color:O,op:0.45},{ids:['392','410'],color:B,op:0.5}],
  lines:[
    {coords:[[56.4,26.5],[58.5,23.5],[62,20],[72,10],[80,5.5],[95,5.5],[103.8,1.3],[109,8],[114,18],[121.5,30.5]],color:R,width:4},
    {coords:[[56.4,26.5],[61,23],[66,21],[72.8,19.0]],color:O,width:3},
    {coords:[[114,18],[121,21.5],[126,28],[129,34.5]],color:B,width:2.6},
    {coords:[[126,28],[132,31],[139.7,35.2]],color:B,width:2.6},
    {coords:[[56.4,26.5],[58.5,23.5],[56,18],[51,13.5],[43.4,12.6],[39,18],[34.5,27],[32.5,30],[29,32.5],[20,34.5],[10,37.5]],color:G,width:2,dash:'6 4'},
    {coords:[[49.68,25.94],[45,24.8],[40.5,24.3],[38.06,24.09]],color:W,width:2,dash:'4 3'}
  ],
  markers:[
    {at:[56.4,26.5],label:'Ormuz : 20 Mb/j, 20 % de la consommation mondiale',color:W,r:5,dx:8,dy:-12},
    {at:[103.8,1.3],label:'Malacca',color:W,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[43.4,12.6],label:'Bab el-Mandeb',color:W,r:3.5,dx:-8,dy:10,anchor:'end'},
    {at:[32.5,30],label:'Suez',color:W,r:3.5,dx:-8,dy:-4,anchor:'end'},
    {at:[38.06,24.09],label:'Yanbu',color:W,r:3.5,dx:-8,dy:4,anchor:'end'}
  ],
  labels:[{text:'CHINE',at:[103,35],fs:14,color:'#fff'},{text:'INDE',at:[78.5,22],fs:12,color:'#fff'},{text:'JAPON',at:[140,39.5],fs:10,color:'#fff'},{text:'CORÉE',at:[128.5,37.8],fs:9,color:'#fff'},{text:'EUROPE',at:[12,47],fs:12},{text:'OCÉAN INDIEN',at:[75,-3],fs:12},{text:'AFRIQUE',at:[20,8],fs:12}],
  lk:1.1, lpos:'bl', legend:[{text:'Exportateurs du Golfe',color:Y},{text:'Vers la Chine (premier client)',color:R},{text:'Vers l\'Inde',color:O},{text:'Vers le Japon et la Corée du Sud',color:B},{text:'Vers l\'Europe par la mer Rouge',color:G},{text:'Oléoduc saoudien Est-Ouest (contournement)',color:W}]});
}
if (set === 'malacca') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'ml-carte', res:'10m', w:1000, h:860, bbox:[94.5,-1.2,105.5,8.0], title:'Le détroit de Malacca : 900 km entre Sumatra et la péninsule malaise', k:1.3,
  fills:[{ids:['458'],color:O,op:0.35},{ids:['360'],color:R,op:0.3},{ids:['702'],color:B,op:0.9},{ids:['764'],color:Y,op:0.3}],
  lines:[{coords:[[95.0,6.4],[97.0,5.6],[98.6,4.3],[100.0,3.1],[101.2,2.2],[102.4,1.6],[103.4,1.18],[103.85,1.15],[104.4,1.28],[105.2,2.0]],color:W,width:2.6,dash:'7 4'}],
  markers:[
    {at:[103.82,1.29],label:'Singapour',color:B,r:5,dx:8,dy:-10},
    {at:[103.6,1.12],label:'Phillips Channel (2,7 km)',color:R,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[102.25,2.19],label:'Malacca',color:W,r:4.5,dx:8,dy:-6},
    {at:[101.39,3.0],label:'Port Klang',color:W,r:4,dx:8,dy:4},
    {at:[101.69,3.14],label:'Kuala Lumpur',color:W,r:4,dx:8,dy:-10},
    {at:[100.33,5.41],label:'Penang (1786)',color:W,r:4,dx:8,dy:4},
    {at:[98.67,3.59],label:'Medan',color:W,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[95.32,5.55],label:'Banda Aceh',color:W,r:4,dx:8,dy:14},
    {at:[104.03,1.1],label:'Batam',color:W,r:3,dx:6,dy:16},
    {at:[105.4,-0.95],label:'Palembang (Srivijaya) ↓',color:Y,r:0.01,dx:0,dy:0,anchor:'end'},
    {at:[98.3,7.9],label:'Phuket',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[101.45,1.67],label:'Dumai (pétrole)',color:Y,r:3.5,dx:-8,dy:10,anchor:'end'}
  ],
  labels:[{text:'SUMATRA',at:[100.2,0.3],fs:15,color:'#fff'},{text:'(Indonésie)',at:[100.2,-0.05],fs:10,color:'#fff'},{text:'MALAISIE',at:[102.3,4.4],fs:14,color:'#fff'},{text:'PÉNINSULE',at:[102.3,4.0],fs:9,color:'#fff'},{text:'THAÏLANDE',at:[100.9,7.5],fs:11,color:'#fff'},{text:'MER D\'ANDAMAN',at:[96.4,7.3],fs:12},{text:'DÉTROIT DE MALACCA',at:[99.3,3.0],fs:11,color:'#9fdcff'},{text:'MER DE CHINE MÉRIDIONALE',at:[104.6,4.2],fs:10},{text:'Îles Riau',at:[104.7,0.6],fs:9,color:'#fff'}],
  lk:1.1, lpos:'bl', legend:[{text:'Malaisie',color:O},{text:'Indonésie',color:R},{text:'Singapour',color:B},{text:'Thaïlande',color:Y},{text:'Route maritime principale',color:W}]});

map({ name:'ml-routes', res:'50m', w:1000, h:760, bbox:[78,-12,125,28], title:'Le « dilemme de Malacca » : passages et contournements', k:1.3,
  fills:[{ids:['156'],color:R,op:0.35},{ids:['104'],color:O,op:0.4},{ids:['360'],color:Y,op:0.25},{ids:['458','702'],color:B,op:0.35},{ids:['356'],color:G,op:0.25}],
  lines:[
    {coords:[[80,5.5],[92,6],[96,5.8],[100,3.1],[103.8,1.2],[106,3],[110,8],[114,16],[118,22]],color:W,width:3},
    {coords:[[90,-2],[100,-7.5],[105.8,-6.0],[107,-4],[108.5,1],[110,8]],color:Y,width:2.2,dash:'6 4'},
    {coords:[[90,-4],[105,-10],[115.7,-8.8],[117.5,-4],[118.5,1],[120,6],[120.2,10.5],[119.8,14],[120.5,19],[121.5,21]],color:B,width:2.2,dash:'6 4'},
    {coords:[[93.6,19.4],[96,21.9],[98.5,24],[102.7,25.04]],color:O,width:3},
    {coords:[[98.3,8.5],[100.4,7.2]],color:G,width:3}
  ],
  markers:[
    {at:[103.8,1.29],label:'Malacca-Singapour',color:W,r:5,dx:8,dy:14},
    {at:[105.8,-6.0],label:'Sunda (peu profond)',color:Y,r:4,dx:8,dy:4},
    {at:[115.7,-8.8],label:'Lombok (grands pétroliers)',color:B,r:4,dx:8,dy:14},
    {at:[118.5,-1],label:'Makassar',color:B,r:3,dx:8,dy:4},
    {at:[93.6,19.4],label:'Kyaukphyu',color:O,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[102.7,25.04],label:'Kunming (oléoduc et gazoduc)',color:O,r:4,dx:8,dy:-6},
    {at:[99.3,7.8],label:'Isthme de Kra (projet de « pont terrestre »)',color:G,r:0.01,dx:-6,dy:-16},
    {at:[92.7,11.6],label:'Andaman-et-Nicobar (Inde)',color:G,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[109.5,10.0],label:'→ mer de Chine méridionale',color:W,r:0.01,dx:0,dy:0}
  ],
  labels:[{text:'CHINE',at:[106,26],fs:14,color:'#fff'},{text:'BIRMANIE',at:[96,22],fs:10,color:'#fff'},{text:'INDE',at:[80.5,21],fs:12,color:'#fff'},{text:'INDONÉSIE',at:[112,-3],fs:12,color:'#fff'},{text:'OCÉAN INDIEN',at:[97,-10.5],fs:13},{text:'GOLFE DU BENGALE',at:[87.5,14.5],fs:11},{text:'PHILIPPINES',at:[123.5,12],fs:9}],
  lk:1.1, lpos:'bl', legend:[{text:'Route principale par Malacca',color:W},{text:'Détroit de la Sonde',color:Y},{text:'Détroits de Lombok et Makassar (+ 2 à 3 jours)',color:B},{text:'Oléoduc et gazoduc Birmanie-Chine',color:O},{text:'Projets thaïlandais et présence indienne',color:G}]});
}
if (set === 'suez') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'sz-canal', res:'10m', w:1000, h:900, bbox:[29.3,29.3,34.0,31.8], title:'Le canal de Suez : 193 km entre Méditerranée et mer Rouge', k:1.3,
  fills:[{ids:['818'],color:O,op:0.3},{ids:['376'],color:B,op:0.3}],
  lines:[
    {coords:[[32.30,31.27],[32.31,31.0],[32.33,30.8],[32.32,30.6],[32.35,30.45],[32.42,30.35],[32.5,30.25],[32.55,30.1],[32.57,30.0],[32.55,29.93]],color:B,width:3.5},
    {coords:[[32.36,30.97],[32.40,30.8],[32.38,30.62]],color:Y,width:3},
    {coords:[[32.36,29.6],[31.5,30.0],[30.6,30.6],[29.85,31.05]],color:G,width:3,dash:'6 4'}
  ],
  markers:[
    {at:[32.30,31.26],label:'Port-Saïd',color:W,r:5,dx:8,dy:-6},
    {at:[32.27,30.60],label:'Ismaïlia (siège de l\'Autorité du canal)',color:W,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[32.55,29.97],label:'Suez',color:W,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[32.45,30.32],label:'Grand Lac Amer',color:PU,r:4,dx:10,dy:-4},
    {at:[32.57,30.02],label:'Ever Given (mars 2021)',color:R,r:4,dx:10,dy:6},
    {at:[32.36,29.6],label:'Aïn Soukhna',color:G,r:4,dx:8,dy:4},
    {at:[29.85,31.05],label:'Sidi Kerir (oléoduc SUMED)',color:G,r:4,dx:8,dy:16},
    {at:[31.24,30.04],label:'Le Caire',color:W,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[29.92,31.2],label:'Alexandrie',color:W,r:4,dx:-8,dy:-14,anchor:'end'},
  ],
  labels:[{text:'ÉGYPTE',at:[30.7,29.8],fs:15,color:'#fff'},{text:'SINAÏ',at:[33.5,30.2],fs:14,color:'#fff'},{text:'MER MÉDITERRANÉE',at:[31.3,31.6],fs:12},{text:'DELTA DU NIL',at:[31.1,30.9],fs:10,color:'#cfd8e3'},{text:'GOLFE DE SUEZ',at:[32.95,29.45],fs:10},{text:'Nouveau canal (2015)',at:[32.85,30.85],fs:10,color:'#ffd84a'}],
  lk:1.1, lpos:'tl', legend:[{text:'Canal de Suez (1869)',color:B},{text:'Dérivation parallèle de 2015',color:Y},{text:'Oléoduc SUMED (1977)',color:G},{text:'Lieux de crises',color:R}]});

map({ name:'sz-merrouge', res:'50m', w:1000, h:960, bbox:[31,10.5,46.5,31.5], title:'La mer Rouge, de Suez à Bab el-Mandeb (2026)', k:1.3,
  fills:[{ids:['818'],color:O,op:0.3},{ids:['682'],color:Y,op:0.3},{ids:['887'],color:R,op:0.35},{ids:['232'],color:PU,op:0.35},{ids:['262'],color:B,op:0.6},{ids:['231'],color:G,op:0.25},{ids:['729'],color:O,op:0.15},{ids:['706'],color:G,op:0.15},{ids:['376','400'],color:B,op:0.3}],
  lines:[{coords:[[32.55,29.9],[33.6,27.5],[35.5,24.5],[37.8,21],[40,17],[42,14.5],[43.4,12.6],[45.5,11.9]],color:W,width:2.6,dash:'7 4'},
    {coords:[[49.68,25.94],[46,24.8],[42,24.4],[38.06,24.09]],color:Y,width:2.4,dash:'5 3'}],
  markers:[
    {at:[32.55,29.97],label:'Suez',color:W,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[38.06,24.09],label:'Yanbu (pétrole saoudien)',color:Y,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[39.17,21.54],label:'Djeddah',color:W,r:4,dx:8,dy:4},
    {at:[42.95,14.8],label:'Hodeïda',color:R,r:4,dx:8,dy:4},
    {at:[43.25,13.32],label:'Mokha',color:R,r:3.5,dx:8,dy:4},
    {at:[43.42,12.65],label:'Périm (Houthis, sept. 2026)',color:R,r:4,dx:8,dy:26},
    {at:[43.15,11.6],label:'Djibouti (bases)',color:B,r:4.5,dx:-8,dy:12,anchor:'end'},
    {at:[42.74,13.0],label:'Assab',color:PU,r:3.5,dx:-8,dy:-4,anchor:'end'},
    {at:[44.2,15.35],label:'Sanaa',color:R,r:4,dx:8,dy:4},
    {at:[45.03,12.8],label:'Aden',color:W,r:4,dx:8,dy:-6},
    {at:[34.95,29.55],label:'Eilat',color:B,r:3.5,dx:8,dy:4},
    {at:[39.45,15.6],label:'Massaoua',color:PU,r:3,dx:-8,dy:4,anchor:'end'},
    {at:[37.22,19.62],label:'Port-Soudan',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[42.7,15.7],label:'Îles Hanish',color:PU,r:3,dx:-8,dy:-6,anchor:'end'}
  ],
  labels:[{text:'ÉGYPTE',at:[31.9,26],fs:13,color:'#fff'},{text:'ARABIE SAOUDITE',at:[42.5,25.5],fs:13,color:'#fff'},{text:'SOUDAN',at:[33.5,18],fs:12,color:'#fff'},{text:'ÉRYTHRÉE',at:[38.2,16.2],fs:10,color:'#fff'},{text:'ÉTHIOPIE',at:[39.5,12.3],fs:11,color:'#fff'},{text:'YÉMEN',at:[45.8,16.4],fs:12,color:'#fff'},{text:'MER ROUGE',at:[37.5,22.5],fs:13},{text:'GOLFE D\'ADEN',at:[46.0,11.3],fs:10},{text:'BAB EL-MANDEB',at:[41.3,12.5],fs:9,color:'#ffb0b0'}],
  lk:1.1, lpos:'tr', legend:[{text:'Route maritime Suez-Bab el-Mandeb',color:W},{text:'Oléoduc saoudien Est-Ouest',color:Y},{text:'Yémen (Houthis à l\'ouest)',color:R},{text:'Érythrée',color:PU},{text:'Djibouti (bases étrangères)',color:B}]});
}
if (set === 'panama') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'pa-canal', res:'10m', w:1000, h:860, bbox:[-80.35,8.75,-79.3,9.5], title:'Le canal de Panama : 80 km entre Atlantique et Pacifique', k:1.3,
  fills:[{ids:['591'],color:O,op:0.25}],
  polys:[{coords:[[-79.95,9.25],[-79.85,9.27],[-79.75,9.2],[-79.68,9.12],[-79.7,9.05],[-79.78,9.07],[-79.88,9.12],[-79.97,9.17],[-79.95,9.25]],color:B,op:0.55}],
  lines:[
    {coords:[[-79.92,9.38],[-79.92,9.27],[-79.85,9.2],[-79.75,9.13],[-79.69,9.10],[-79.66,9.05],[-79.63,9.0],[-79.6,8.95],[-79.55,8.88],[-79.52,8.82]],color:B,width:3.5},
    {coords:[[-80.0,9.15],[-80.1,9.05],[-80.2,8.95]],color:G,width:2.5,dash:'5 3'}
  ],
  markers:[
    {at:[-79.90,9.36],label:'Colón',color:W,r:5,dx:10,dy:2},
    {at:[-79.88,9.35],label:'Cristóbal (port)',color:Y,r:4,dx:-12,dy:10,anchor:'end'},
    {at:[-79.92,9.27],label:'Écluses de Gatún et Agua Clara',color:W,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[-79.69,9.10],label:'Gamboa (rio Chagres)',color:W,r:3.5,dx:8,dy:-6},
    {at:[-79.65,9.02],label:'Coupe Culebra (Gaillard)',color:R,r:3.5,dx:8,dy:-4},
    {at:[-79.61,8.98],label:'Pedro Miguel',color:W,r:3.5,dx:-8,dy:2,anchor:'end'},
    {at:[-79.59,8.96],label:'Miraflores et Cocolí',color:W,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[-79.56,8.95],label:'Balboa (port)',color:Y,r:4,dx:8,dy:-4},
    {at:[-79.52,8.98],label:'Panama (ville)',color:W,r:5.5,dx:8,dy:8},
    {at:[-79.56,8.88],label:'Pont des Amériques',color:W,r:3,dx:8,dy:10},
    {at:[-80.2,8.95],label:'Projet de lac du rio Indio',color:G,r:4,dx:-10,dy:20},
    {at:[-79.57,9.22],label:'Lac Alhajuela',color:B,r:3.5,dx:8,dy:4},
  ],
  labels:[{text:'MER DES CARAÏBES',at:[-79.95,9.47],fs:12},{text:'OCÉAN PACIFIQUE',at:[-79.6,8.8],fs:12},{text:'LAC GATÚN',at:[-79.86,9.17],fs:12,color:'#fff'},{text:'PANAMA',at:[-79.42,9.12],fs:15,color:'#fff'}],
  lk:1.1, lpos:'br', legend:[{text:'Canal et chenaux',color:B},{text:'Ports (concession annulée 2026)',color:Y},{text:'Projet du rio Indio',color:G},{text:'Coupe Culebra',color:R}]});

map({ name:'pa-region', res:'50m', w:1000, h:820, bbox:[-100,5,-70,27], title:'Le canal dans son espace : Caraïbes, Amérique centrale et routes rivales', k:1.25,
  fills:[{ids:['591'],color:O,op:0.6},{ids:['840'],color:B,op:0.25},{ids:['484'],color:G,op:0.25},{ids:['558'],color:PU,op:0.35},{ids:['170'],color:Y,op:0.25},{ids:['862'],color:R,op:0.25},{ids:['192'],color:R,op:0.35}],
  lines:[
    {coords:[[-83.9,11.0],[-85.0,11.3],[-85.9,11.45]],color:PU,width:3,dash:'5 3'},
    {coords:[[-94.42,18.13],[-94.8,17.4],[-95.2,16.2]],color:G,width:3,dash:'5 3'},
    {coords:[[-79.9,9.4],[-77,14],[-74.3,18.8],[-73.9,20.1],[-73.3,22],[-75,26.5]],color:W,width:2,dash:'7 4'},
    {coords:[[-79.55,8.85],[-79.6,7.2],[-83,6.6],[-88,9.8],[-96,14]],color:W,width:2,dash:'7 4'}
  ],
  markers:[
    {at:[-79.7,9.1],label:'Canal de Panama',color:O,r:5.5,dx:10,dy:14},
    {at:[-84.8,11.3],label:'Projet de canal nicaraguayen (abandonné)',color:PU,r:4,dx:-8,dy:-10,anchor:'end'},
    {at:[-94.8,17.2],label:'Corridor interocéanique de Tehuantepec',color:G,r:4,dx:10,dy:4},
    {at:[-75.5,10.4],label:'Carthagène',color:Y,r:3.5,dx:8,dy:-4},
    {at:[-77.5,8.0],label:'Darién',color:R,r:3.5,dx:8,dy:10},
    {at:[-82.4,23.1],label:'La Havane',color:W,r:3.5,dx:8,dy:-4},
    {at:[-80.2,25.8],label:'Miami',color:W,r:3.5,dx:8,dy:4},
    {at:[-90.1,29.9],label:'',color:W,r:0.01},
    {at:[-76.8,18.0],label:'Kingston',color:W,r:3,dx:8,dy:4},
  ],
  labels:[{text:'ÉTATS-UNIS',at:[-97,26],fs:12,color:'#fff'},{text:'MEXIQUE',at:[-98.3,22.5],fs:13,color:'#fff'},{text:'COLOMBIE',at:[-73.5,6.5],fs:12,color:'#fff'},{text:'VENEZUELA',at:[-71.5,7.5],fs:11,color:'#fff'},{text:'CUBA',at:[-79,21.9],fs:11,color:'#fff'},{text:'MER DES CARAÏBES',at:[-80.6,14.2],fs:13},{text:'GOLFE DU MEXIQUE',at:[-90,25],fs:12},{text:'OCÉAN PACIFIQUE',at:[-92,9],fs:13},{text:'NICARAGUA',at:[-85.4,13.3],fs:10,color:'#fff'}],
  lk:1.1, lpos:'bl', legend:[{text:'Panama',color:O},{text:'Routes maritimes principales',color:W},{text:'Projet nicaraguayen',color:PU},{text:'Tehuantepec (Mexique)',color:G}]});
}
if (set === 'bosphore') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'bs-detroits', res:'10m', w:1000, h:700, bbox:[25.6,39.8,29.4,41.4], title:'Les détroits turcs : Dardanelles, mer de Marmara et Bosphore', k:1.3,
  fills:[{ids:['792'],color:O,op:0.3},{ids:['300'],color:B,op:0.3},{ids:['100'],color:G,op:0.25}],
  lines:[{coords:[[26.05,40.0],[26.25,40.1],[26.42,40.25],[26.6,40.38],[26.75,40.45],[27.3,40.6],[28.0,40.75],[28.7,40.85],[28.99,41.0],[29.05,41.1],[29.12,41.22]],color:W,width:2.6,dash:'7 4'},
    {coords:[[28.76,41.0],[28.73,41.1],[28.67,41.2],[28.62,41.3]],color:PU,width:3,dash:'5 3'}],
  markers:[
    {at:[28.98,41.01],label:'Istanbul',color:W,r:5.5,dx:10,dy:14},
    {at:[29.05,41.08],label:'Bosphore (31 km, 700 m au plus étroit)',color:Y,r:4,dx:-10,dy:40,anchor:'end'},
    {at:[26.41,40.15],label:'Çanakkale',color:W,r:4,dx:10,dy:8},
    {at:[26.19,40.05],label:'Gallipoli 1915',color:R,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[26.24,39.95],label:'Troie',color:W,r:3,dx:10,dy:8},
    {at:[26.67,40.41],label:'Gelibolu',color:W,r:3,dx:-8,dy:-6,anchor:'end'},
    {at:[29.92,40.77],label:'',color:W,r:0.01},
    {at:[27.5,40.98],label:'Tekirdağ',color:W,r:3,dx:-8,dy:-6,anchor:'end'},
    {at:[28.67,41.2],label:'Projet Kanal Istanbul',color:PU,r:0.01,dx:-10,dy:4,anchor:'end'},
    {at:[26.56,41.68],label:'',color:W,r:0.01},
    {at:[29.06,41.25],label:'Pont Yavuz Sultan Selim',color:W,r:3,dx:-10,dy:-6,anchor:'end'},
  ],
  labels:[{text:'MER NOIRE',at:[28.6,41.5],fs:13},{text:'MER DE MARMARA',at:[28.0,40.6],fs:13},{text:'MER ÉGÉE',at:[25.85,39.85],fs:12},{text:'TURQUIE (ANATOLIE)',at:[28.3,40.0],fs:13,color:'#fff'},{text:'THRACE ORIENTALE',at:[27.0,41.25],fs:11,color:'#fff'},{text:'GRÈCE',at:[26.1,41.3],fs:11,color:'#fff'},{text:'PRESQU\'ÎLE DE GALLIPOLI',at:[26.45,40.33],fs:8,color:'#cfd8e3'},{text:'DARDANELLES (1,2 km au plus étroit)',at:[27.05,40.22],fs:9,color:'#ffd84a'}],
  lk:1.1, lpos:'br', legend:[{text:'Route des détroits',color:W},{text:'Projet de canal Istanbul',color:PU},{text:'Bataille des Dardanelles (1915)',color:R}]});

map({ name:'bs-flux', res:'50m', w:1000, h:700, bbox:[20,34,45,48], title:'Les détroits turcs, porte de la mer Noire (2026)', k:1.25,
  polys:[{coords:[[33.6,46.1],[34.6,46.15],[35.3,46.3],[36.7,45.3],[35.5,44.6],[34.4,44.3],[33.4,44.4],[32.4,45.4],[33.6,46.1]],color:'#8a6a2a',op:0.9}],
  fills:[{ids:['792'],color:O,op:0.45},{ids:['643'],color:R,op:0.3},{ids:['804'],color:Y,op:0.35},{ids:['642','100','300'],color:B,op:0.35},{ids:['268'],color:G,op:0.3},{ids:['398'],color:PU,op:0.25}],
  lines:[
    {coords:[[37.77,44.72],[35,43.6],[31.5,42.2],[29.1,41.2],[28.2,40.7],[26.4,40.2],[25.5,39],[24,36.5]],color:R,width:2.6,dash:'7 4',arrow:true},
    {coords:[[30.7,46.4],[30.3,45.4],[29.6,44.5],[29.1,43.0],[29.1,41.3]],color:Y,width:2.6,dash:'6 3',arrow:true},
    {coords:[[38.7,44.32],[37.5,42.8],[36.33,41.29]],color:B,width:2.4},
    {coords:[[37.4,44.9],[33,43.1],[29.5,42.2],[28.0,41.75]],color:G,width:2.4}
  ],
  markers:[
    {at:[37.77,44.72],label:'Novorossiïsk (pétrole russe et kazakh)',color:R,r:4.5,dx:8,dy:16},
    {at:[30.73,46.48],label:'Odessa',color:Y,r:4.5,dx:-8,dy:-6,anchor:'end'},
    {at:[33.52,44.6],label:'Sébastopol',color:R,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[28.98,41.01],label:'Istanbul',color:W,r:5,dx:-8,dy:14,anchor:'end'},
    {at:[28.65,44.17],label:'Constanța',color:B,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[41.64,41.65],label:'Batoumi',color:G,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[39.7,47.2],label:'',color:W,r:0.01},
    {at:[37.5,42.8],label:'Blue Stream',color:B,r:0.01,dx:8,dy:4},
    {at:[28.2,41.8],label:'TurkStream',color:G,r:0.01,dx:-6,dy:-10,anchor:'end'},
  ],
  labels:[{text:'MER NOIRE',at:[34.5,43.2],fs:15},{text:'MÉDITERRANÉE',at:[22.5,35],fs:12},{text:'TURQUIE',at:[34,39],fs:15,color:'#fff'},{text:'RUSSIE',at:[41,46.5],fs:14,color:'#fff'},{text:'UKRAINE',at:[32,47.6],fs:13,color:'#fff'},{text:'ROUMANIE',at:[24.5,45.8],fs:11,color:'#fff'},{text:'BULGARIE',at:[24.8,42.7],fs:11,color:'#fff'},{text:'GRÈCE',at:[22.2,39.6],fs:11,color:'#fff'},{text:'GÉORGIE',at:[43.5,42.3],fs:10,color:'#fff'},{text:'MER ÉGÉE',at:[25.0,38.6],fs:10},{text:'CRIMÉE (annexée)',at:[34.3,45.2],fs:9,color:'#fff'}],
  lk:1.05, lpos:'bl', legend:[{text:'Exportations russes et kazakhes',color:R},{text:'Corridor ukrainien (depuis 2023)',color:Y},{text:'Gazoducs sous-marins vers la Turquie',color:G},{text:'Riverains de l\'OTAN',color:B}]});
}
if (set === 'frontieres') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'fn-monde', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Murs, barrières et frontières disputées dans le monde (2026)', k:1.5,
  markers:[
    {at:[-106,31.5],label:'États-Unis / Mexique',color:R,r:4,dx:-6,dy:14,anchor:'end'},
    {at:[35.2,31.8],label:'Israël / Cisjordanie',color:R,r:4,dx:6,dy:8},
    {at:[74.5,34.5],label:'Cachemire',color:Y,r:4,dx:6,dy:-6},
    {at:[127,38.3],label:'DMZ coréenne',color:R,r:4,dx:6,dy:4},
    {at:[88.5,24.5],label:'Inde / Bangladesh',color:R,r:3.5,dx:6,dy:2},
    {at:[-10,26],label:'Sahara occidental',color:R,r:4,dx:-6,dy:4,anchor:'end'},
    {at:[26,53.5],label:'Front oriental de l\'UE',color:R,r:4,dx:-6,dy:-8,anchor:'end'},
    {at:[36,48],label:'Front en Ukraine',color:Y,r:4,dx:6,dy:-6},
    {at:[103,14.3],label:'Thaïlande / Cambodge',color:Y,r:3.5,dx:-6,dy:-4,anchor:'end'},
    {at:[-60,6.5],label:'Essequibo',color:Y,r:3.5,dx:6,dy:6},
    {at:[38,14.8],label:'Éthiopie / Érythrée',color:Y,r:3.5,dx:-6,dy:14,anchor:'end'},
    {at:[-42,72],label:'Groenland',color:PU,r:3.5,dx:6,dy:4},
    {at:[114,10],label:'Mer de Chine méridionale',color:B,r:3.5,dx:6,dy:16},
    {at:[33.3,35.1],label:'Chypre',color:R,r:3,dx:-6,dy:-4,anchor:'end'},
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Murs et barrières',color:R},{text:'Frontières terrestres disputées ou en guerre',color:Y},{text:'Frontières maritimes disputées',color:B},{text:'Souveraineté contestée',color:PU}]});

map({ name:'fn-europe', res:'50m', w:1000, h:860, bbox:[-12,35,40,71], title:'L\'espace Schengen et ses frontières (2026)', k:1.3,
  fills:[{ids:['040','208','250','276','380','528','578','705','752'],color:O,op:0.75},
    {ids:['056','100','191','203','233','246','300','348','352','428','438','440','442','470','616','620','642','703','724','756'],color:B,op:0.6},
    {ids:['643','112'],color:R,op:0.35}],
  lines:[
    {coords:[[27.9,70.0],[28.8,69.0],[29.5,67.7],[30.1,65.7],[29.6,64.2],[31.5,62.8],[28.0,60.5]],color:R,width:3.5},
    {coords:[[27.7,57.8],[27.4,56.4],[26.6,55.7],[25.7,54.3],[23.5,53.9],[23.7,52.3],[23.6,51.5]],color:R,width:3.5},
    {coords:[[20.3,46.2],[19.0,46.15],[18.9,45.9]],color:R,width:3.5},
    {coords:[[26.3,41.7],[26.6,41.2],[26.1,40.6]],color:R,width:3.5},
    {coords:[[22.4,54.35],[20.5,54.4],[19.6,54.45]],color:R,width:3.5},
    {coords:[[27.8,57.6],[28.2,56.2],[27.6,55.8]],color:R,width:3.5}
  ],
  markers:[
    {at:[6.37,49.46],label:'Schengen (1985)',color:W,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[39.5,67.3],label:'Frontière finno-russe fermée (2023)',color:R,r:0.01,dx:0,dy:0,anchor:'end'},
    {at:[24,52.8],label:'Pologne : « Bouclier Est »',color:R,r:0.01,dx:10,dy:22},
    {at:[26.4,41.3],label:'Évros (Grèce / Turquie)',color:R,r:0.01,dx:8,dy:14},
    {at:[19.6,46.1],label:'Hongrie / Serbie (2015)',color:R,r:0.01,dx:-8,dy:16,anchor:'end'},
    {at:[20.5,54.7],label:'Kaliningrad',color:W,r:3,dx:-8,dy:-6,anchor:'end'},
    {at:[-5.35,36.0],label:'Ceuta et Melilla',color:R,r:3.5,dx:8,dy:10},
    {at:[12.6,35.5],label:'Lampedusa',color:Y,r:3.5,dx:8,dy:4},
  ],
  labels:[{text:'RUSSIE',at:[36,60],fs:15,color:'#fff'},{text:'BIÉLORUSSIE',at:[28.2,53.3],fs:9,color:'#fff'},{text:'ROYAUME-UNI',at:[-2,53.5],fs:10,color:'#fff'},{text:'IRLANDE',at:[-8.2,53.2],fs:9,color:'#fff'},{text:'UKRAINE',at:[31.5,49],fs:11,color:'#fff'},{text:'TURQUIE',at:[33,39],fs:11,color:'#fff'}],
  lk:1.1, lpos:'tl', legend:[{text:'Schengen avec contrôles aux frontières intérieures',color:O},{text:'Autres membres de Schengen',color:B},{text:'Clôtures et barrières extérieures',color:R}]});
}
if (set === 'droit') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'dr-cpi', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La Cour pénale internationale et ses absents (2026)', k:1.5,
  fills:[{ids:['840','156','643','356','376','792','364','682','360','586','818'],color:R,op:0.5},
    {ids:['854','466','562','148','862','108','608'],color:O,op:0.7},
    {ids:['804'],color:Y,op:0.6}],
  markers:[
    {at:[4.3,52.08],label:'La Haye (CIJ, CPI)',color:W,r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[36.68,-3.37],label:'Arusha (TPIR)',color:B,r:3.5,dx:8,dy:4},
    {at:[-13.23,8.48],label:'Freetown (TSSL)',color:B,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[104.9,11.55],label:'Phnom Penh (CETC)',color:B,r:3.5,dx:8,dy:4},
    {at:[4.3,52.08],label:'',color:W,r:0.01},
    {at:[-77,39],label:'États-Unis : sanctions contre la CPI',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Grandes puissances non membres de la CPI',color:R},{text:'Retraits (Burundi, Philippines, Sahel, Tchad, Venezuela)',color:O},{text:'Ukraine (membre depuis 2025)',color:Y},{text:'Tribunaux pénaux internationaux ou mixtes',color:B}]});
}
if (set === 'religions') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b4';
const MUS=['004','008','012','031','048','050','096','854','148','174','262','818','270','324','360','364','368','400','398','414','417','434','458','462','466','478','504','562','512','586','275','634','682','686','694','706','729','760','762','788','792','795','784','860','887','732','Kosovo'];
const MIX=['566','232','070','422','384','624','834'];
const HIN=['356','524'], BUD=['764','104','144','116','418','064','496','392'], NONE=['156','408','704','203','233'];
const CHR=['840','124','484','076','032','152','170','604','862','218','068','600','858','328','740','320','340','222','558','188','591','192','214','332','388','780','044','826','250','276','380','724','620','056','528','040','756','616','804','643','112','642','100','300','191','705','703','348','440','428','246','752','578','208','372','352','442','688','499','807','268','051','178','180','024','716','710','894','454','508','072','516','426','748','800','404','646','108','140','120','266','226','288','768','204','430','231','728','036','554','598','242','090','548','608','626','498','196','470','304','238'];
map({ name:'rl-monde', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les religions majoritaires dans le monde', k:1.5,
  fills:[{ids:CHR,color:B,op:0.55},{ids:MUS,color:G,op:0.6},{ids:MIX,color:GR,op:0.6},{ids:HIN,color:O,op:0.7},{ids:BUD,color:Y,op:0.6},{ids:NONE,color:PU,op:0.55},{ids:['376'],color:W,op:0.8}],
  markers:[
    {at:[39.83,21.42],label:'La Mecque',color:W,r:3.5,dx:-6,dy:12,anchor:'end'},
    {at:[35.23,31.78],label:'Jérusalem',color:W,r:3.5,dx:-6,dy:-6,anchor:'end'},
    {at:[12.45,41.9],label:'Rome (Vatican)',color:W,r:3.5,dx:-6,dy:-6,anchor:'end'},
    {at:[83.0,25.3],label:'Bénarès',color:W,r:3,dx:6,dy:4},
    {at:[91.1,29.65],label:'Lhassa',color:W,r:3,dx:6,dy:-10},
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Majorité chrétienne',color:B},{text:'Majorité musulmane',color:G},{text:'Pays religieusement mixtes',color:GR},{text:'Majorité hindoue',color:O},{text:'Majorité bouddhiste ou shinto-bouddhiste',color:Y},{text:'Majorité sans religion ou religions populaires',color:PU},{text:'Israël (majorité juive)',color:W}]});

map({ name:'rl-islam', res:'50m', w:1000, h:700, bbox:[-18,5,75,45], title:'Sunnites et chiites au Moyen-Orient et en Asie du Sud-Ouest', k:1.3,
  fills:[{ids:['364','368','048','031'],color:G,op:0.6},{ids:['422','887'],color:Y,op:0.5},{ids:['682','818','792','760','400','784','634','414','586','004','504','012','788','434','729','706','478','795','860','762','398','417','275','262'],color:B,op:0.45},{ids:['512'],color:PU,op:0.55},{ids:['376'],color:W,op:0.7}],
  markers:[
    {at:[39.83,21.42],label:'La Mecque',color:W,r:4,dx:-6,dy:12,anchor:'end'},
    {at:[39.61,24.47],label:'Médine',color:W,r:3.5,dx:-6,dy:-4,anchor:'end'},
    {at:[44.32,32.0],label:'Najaf',color:G,r:3.5,dx:-6,dy:12,anchor:'end'},
    {at:[44.02,32.62],label:'Kerbala',color:G,r:3.5,dx:-6,dy:-6,anchor:'end'},
    {at:[50.88,34.64],label:'Qom',color:G,r:3.5,dx:6,dy:4},
    {at:[59.6,36.3],label:'Mechhed',color:G,r:3.5,dx:6,dy:4},
    {at:[35.23,31.78],label:'Jérusalem',color:W,r:3.5,dx:-6,dy:4,anchor:'end'},
    {at:[31.25,30.05],label:'Le Caire (al-Azhar)',color:B,r:3.5,dx:-6,dy:12,anchor:'end'},
    {at:[43.6,33.3],label:'',color:W,r:0.01},
    {at:[35.5,33.9],label:'Liban (Hezbollah)',color:Y,r:0.01,dx:-14,dy:-12,anchor:'end'},
    {at:[44.2,15.35],label:'Houthis (zaydites)',color:Y,r:0.01,dx:8,dy:4},
    {at:[50.6,26.2],label:'Bahreïn (majorité chiite, roi sunnite)',color:G,r:3,dx:6,dy:-6},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Majorité chiite',color:G},{text:'Forte présence chiite ou zaydite',color:Y},{text:'Majorité sunnite',color:B},{text:'Oman (ibadite)',color:PU}]});
}
if (set === 'demographie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
const F1=['562','148','706','180','140','466','024','108','508'];
const F2=['566','728','729','854','324','694','430','384','120','266','178','800','834','231','646','454','894','716','204','768','478','686','270','624','004','887','232','586','598','090','288','404','368','516','226'];
const F3=['818','012','360','682','376','862','068','600','320','340','504','748','426','710','072','400','760','434','795','860','762','417','398','218','604','222','558','590','104','262','242','050'];
const F4=['840','250','356','036','554','484','076','364','608','704','608','352','372','208','616','288','496','031','051','268','144','524','188','214','332','458','512','414','634','048','784','788','203','233','428','440','348','642','112','498','688','807','070','191','008','499','056','528','192','858','604'];
const F5=['156','410','392','158','643','276','380','724','804','124','826','792','032','152','170','764','703','100','300','620','040','756','246','752','578','702','344','705','630'];
map({ name:'dm-fecondite', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La fécondité dans le monde (enfants par femme, ordres de grandeur 2024-2025)', k:1.5,
  fills:[{ids:F5,color:PU,op:0.6},{ids:F4,color:B,op:0.55},{ids:F3,color:G,op:0.55},{ids:F2,color:O,op:0.6},{ids:F1,color:R,op:0.7}],
  markers:[
    {at:[127.8,36.5],label:'Corée du Sud 0,8',color:W,r:3,dx:4,dy:20},
    {at:[139.7,35.7],label:'Japon 1,14',color:W,r:3,dx:8,dy:-6},
    {at:[116.4,39.9],label:'Chine ~1,0',color:W,r:3,dx:-6,dy:-6,anchor:'end'},
    {at:[77.2,28.6],label:'Inde 1,9',color:W,r:3,dx:-6,dy:-6,anchor:'end'},
    {at:[2.35,48.85],label:'France 1,56',color:W,r:3,dx:-6,dy:4,anchor:'end'},
    {at:[2.1,13.5],label:'Niger ~6',color:W,r:3,dx:-6,dy:12,anchor:'end'},
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Moins de 1,5 (très basse)',color:PU},{text:'1,5 à 2,1 (sous le remplacement)',color:B},{text:'2,1 à 3',color:G},{text:'3 à 4,5',color:O},{text:'Plus de 4,5',color:R}]});

const DOWN=['156','392','410','643','804','380','724','616','642','100','300','620','688','191','070','112','498','008','276','348','203','703','440','428','233','764','192','158','268','051'];
const UP=['562','148','706','180','140','466','024','108','508','566','728','729','854','324','694','430','384','120','266','178','800','834','231','646','454','894','716','204','768','478','686','270','624','004','887','232','586','598','090','288','404','368','516','226','818','012','760','400','760'];
map({ name:'dm-2050', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Qui gagne et qui perd des habitants d\'ici 2050 ? (projections ONU, variante moyenne)', k:1.5,
  fills:[{ids:DOWN,color:PU,op:0.6},{ids:UP,color:O,op:0.6}],
  markers:[
    {at:[78.9,22.5],label:'Inde ≈ 1,68 Md',color:W,r:4,dx:-6,dy:14,anchor:'end'},
    {at:[104,35],label:'Chine ≈ 1,26 Md',color:W,r:4,dx:6,dy:-6},
    {at:[-98,39],label:'États-Unis ≈ 380 M',color:W,r:4,dx:6,dy:-6},
    {at:[69.3,30.4],label:'Pakistan ≈ 370 M',color:W,r:3.5,dx:-6,dy:-8,anchor:'end'},
    {at:[8.1,9.1],label:'Nigeria ≈ 360 M',color:W,r:3.5,dx:-6,dy:-6,anchor:'end'},
    {at:[113.9,-1.5],label:'Indonésie ≈ 320 M',color:W,r:3.5,dx:6,dy:12},
    {at:[-51.9,-10.8],label:'Brésil ≈ 230 M',color:W,r:3.5,dx:6,dy:4},
    {at:[23.6,-2.9],label:'RDC ≈ 220 M',color:W,r:3.5,dx:-6,dy:12,anchor:'end'},
    {at:[40.5,9.1],label:'Éthiopie ≈ 215 M',color:W,r:3.5,dx:6,dy:4},
    {at:[90.4,23.7],label:'Bangladesh ≈ 205 M',color:W,r:3,dx:6,dy:10},
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Population en baisse d\'ici 2050',color:PU},{text:'Forte croissance (souvent plus de 40 %)',color:O},{text:'Les 10 pays les plus peuplés en 2050',color:W}]});
}
if (set === 'risque') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'rk-carte', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les points chauds du risque géopolitique en 2026', k:1.5,
  fills:[{ids:['804','364','729','104','466','854','562','180','887','728','706','332'],color:R,op:0.6},{ids:['643','376','275','422','760','368','586','356','408','862','158','624','231','566'],color:O,op:0.45}],
  markers:[
    {at:[56.3,26.6],label:'Ormuz',color:Y,r:4,dx:6,dy:12},
    {at:[43.4,12.6],label:'Bab el-Mandeb',color:Y,r:3.5,dx:-6,dy:12,anchor:'end'},
    {at:[120.5,24.5],label:'Détroit de Taïwan',color:Y,r:4,dx:6,dy:4},
    {at:[114,12],label:'Mer de Chine du Sud',color:Y,r:3.5,dx:6,dy:10},
    {at:[127,38.3],label:'Corée',color:Y,r:3.5,dx:6,dy:-6},
    {at:[20,57],label:'Baltique (sabotages)',color:Y,r:3.5,dx:-6,dy:-6,anchor:'end'},
    {at:[-79.7,9.1],label:'Panama (sécheresse)',color:Y,r:3.5,dx:-6,dy:4,anchor:'end'},
    {at:[-66.9,10.5],label:'Venezuela',color:Y,r:3.5,dx:6,dy:-6},
    {at:[75,34],label:'Cachemire',color:Y,r:3.5,dx:6,dy:-6},
    {at:[-1,15.5],label:'Sahel',color:W,r:0.01,dx:0,dy:4,anchor:'middle'},
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Guerre ou conflit armé majeur',color:R},{text:'Tensions fortes, sanctions ou instabilité',color:O},{text:'Point de passage ou zone de friction',color:Y}]});

map({ name:'rk-expropriations', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Un siècle de nationalisations et d\'expropriations', k:1.5,
  fills:[{ids:['484','364','818','152','068','862','032','643','716','562','466','854','591'],color:O,op:0.5}],
  markers:[
    {at:[-99.1,19.4],label:'Mexique 1938 (pétrole)',color:W,r:3.5,dx:-6,dy:4,anchor:'end'},
    {at:[51.4,35.7],label:'Iran 1951 (Anglo-Iranian)',color:W,r:3.5,dx:6,dy:-6},
    {at:[32.3,30.6],label:'Égypte 1956 (canal de Suez)',color:W,r:3.5,dx:-6,dy:-8,anchor:'end'},
    {at:[-70.6,-33.4],label:'Chili 1971 (cuivre)',color:W,r:3.5,dx:-6,dy:4,anchor:'end'},
    {at:[-68.1,-16.5],label:'Bolivie 2006 (gaz)',color:W,r:3.5,dx:6,dy:4},
    {at:[-66.9,10.5],label:'Venezuela 2007 (pétrole)',color:W,r:3.5,dx:2,dy:22},
    {at:[-58.4,-34.6],label:'Argentine 2012 (YPF)',color:W,r:3.5,dx:6,dy:8},
    {at:[37.6,55.75],label:'Russie 2022-2023 (actifs occidentaux)',color:W,r:3.5,dx:6,dy:-6},
    {at:[31.0,-17.8],label:'Zimbabwe 2000 (terres)',color:W,r:3.5,dx:6,dy:4},
    {at:[7.4,18.7],label:'Niger 2024-2025 (uranium)',color:W,r:3.5,dx:6,dy:-6},
    {at:[-11.4,13.0],label:'Mali 2025 (or)',color:W,r:3.5,dx:-6,dy:-8,anchor:'end'},
    {at:[-1.5,12.4],label:'Burkina Faso (mines d\'or)',color:W,r:3,dx:6,dy:14},
    {at:[-79.9,9.35],label:'Panama 2026 (ports)',color:W,r:3.5,dx:-6,dy:12,anchor:'end'},
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Nationalisation ou expropriation marquante',color:O}]});
}
if (set === 'guerres') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b4';
map({ name:'gm-front', res:'50m', w:1000, h:820, bbox:[-0.5,47.2,8.6,51.6], title:'Le front de l\'Ouest (1914-1918)', k:1.3,
  fills:[{ids:['250'],color:B,op:0.35},{ids:['056'],color:B,op:0.5},{ids:['276','442'],color:GR,op:0.5},{ids:['528','756'],color:W,op:0.15}],
  lines:[{coords:[[2.75,51.13],[2.88,50.85],[2.9,50.69],[2.78,50.36],[2.75,50.2],[2.72,50.0],[2.8,49.7],[3.0,49.55],[3.32,49.42],[3.7,49.42],[4.03,49.3],[4.5,49.2],[4.95,49.17],[5.35,49.2],[5.55,48.92],[6.05,48.9],[6.6,48.6],[6.95,48.32],[7.1,47.95],[7.12,47.72],[7.17,47.5]], color:R, width:3, label:'Front stabilisé (1915-1917)', labelAt:[-0.4,50.75], fs:13},
    {coords:[[2.3,49.6],[2.85,48.95],[3.6,48.8],[4.6,48.75],[5.2,48.95]], color:Y, width:2, dash:'6 4', label:'Avancée allemande maximale (septembre 1914)', labelAt:[0.0,48.6], fs:12}],
  markers:[
    {at:[2.35,48.86],label:'Paris',color:W,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[2.13,48.8],label:'Versailles (1919)',color:W,r:3,dx:-8,dy:14,anchor:'end'},
    {at:[3.2,48.95],label:'La Marne (1914, 1918)',color:Y,r:4,dx:6,dy:16},
    {at:[5.39,49.16],label:'Verdun (1916)',color:R,r:5,dx:8,dy:4},
    {at:[2.65,50.0],label:'La Somme (1916)',color:R,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[2.88,50.85],label:'Ypres (1914-1917)',color:R,r:4.5,dx:8,dy:4},
    {at:[2.77,50.38],label:'Vimy (1917)',color:R,r:3.5,dx:8,dy:4},
    {at:[3.65,49.44],label:'Chemin des Dames (1917)',color:R,r:4,dx:6,dy:-10},
    {at:[2.91,49.43],label:'Rethondes (11 nov. 1918)',color:W,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[5.4,50.85],label:'Belgique (neutre envahie)',color:W,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[7.5,49.9],label:'Empire allemand',color:W,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'br', legend:[{text:'France et Belgique (Alliés)',color:B},{text:'Empire allemand',color:GR},{text:'Ligne de front 1915-1917',color:R},{text:'Avancée allemande de 1914',color:Y}]});

const AX=['276','380','392','040'], AXA=['348','642','100','246','764','703'], NEU=['724','620','756','752','372','792'];
const AL=['840','826','643','804','112','156','250','124','036','554','710','356','616','056','528','578','300','688','070','191','705','499','807','008','076','484','203','208','442','233','428','440','268','051','031','398','860','417','762','795','498'];
map({ name:'gm-monde', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La Seconde Guerre mondiale : belligérants et grandes batailles', k:1.5,
  fills:[{ids:AL,color:B,op:0.5},{ids:AX,color:R,op:0.65},{ids:AXA,color:O,op:0.6},{ids:NEU,color:W,op:0.3}],
  markers:[
    {at:[44.5,48.7],label:'Stalingrad',color:Y,r:3.5,dx:6,dy:4},
    {at:[-0.6,49.3],label:'Normandie',color:Y,r:3.5,dx:-6,dy:-6,anchor:'end'},
    {at:[19.2,50.03],label:'Auschwitz',color:W,r:3,dx:4,dy:-8},
    {at:[28.9,30.8],label:'El-Alamein',color:Y,r:3.5,dx:-6,dy:10,anchor:'end'},
    {at:[-157.9,21.35],label:'Pearl Harbor',color:Y,r:3.5,dx:6,dy:4},
    {at:[-177.4,28.2],label:'Midway',color:Y,r:3.5,dx:-6,dy:-6,anchor:'end'},
    {at:[132.45,34.4],label:'Hiroshima',color:W,r:3.5,dx:6,dy:12},
    {at:[118.8,32.05],label:'Nankin',color:W,r:3,dx:-6,dy:4,anchor:'end'},
    {at:[159.9,-9.4],label:'Guadalcanal',color:Y,r:3,dx:-6,dy:14,anchor:'end'},
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Alliés (frontières actuelles)',color:B},{text:'Axe : Allemagne, Italie, Japon',color:R},{text:'Alliés de l\'Axe',color:O},{text:'Neutres',color:W}]});
}
if (set === 'empires') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
const ROME=[[-10,36],[-9.8,43.8],[-4.5,48.7],[-6,50],[-5.5,55],[-1.8,55.1],[2,53],[4.3,51.9],[6.2,51.8],[7.2,50.5],[8.5,50.3],[9.6,49.3],[10.6,48.8],[12,48.9],[13.6,48.5],[16.5,48.2],[18.8,47.8],[19.2,46.4],[21.2,46.2],[22.5,47.6],[24.5,47.9],[26,47.3],[27.2,45.8],[28.3,45.4],[29.7,45.2],[30.5,44],[33,41.5],[40,41.3],[42,41.8],[44.5,41.5],[46,40.2],[45.5,38],[44.5,36],[47.8,31.2],[48.5,30],[46,29.8],[43,31],[39,31],[38.5,29.2],[36.6,27.2],[35,28],[34,27],[33.6,22.5],[30,22.5],[25,29.4],[20,30.3],[15,31],[11.5,32],[10,33.6],[8,34],[5,34.8],[2,35],[-1,34.6],[-4.5,34],[-6.5,33.8],[-8,34.6],[-10,36]];
const OTT=[[15.8,44.9],[16.6,46.4],[17.5,47.6],[19.5,48.3],[22.2,48.3],[24.5,48.2],[26.6,48.3],[28.5,48.6],[30.3,47.9],[32.5,47],[34.5,46.4],[36.8,45.5],[38,45],[39.5,44],[41.6,41.6],[43.5,41.3],[44.5,40],[44.3,37.7],[45.8,35.5],[46.2,33],[48.2,30.4],[48.5,29.2],[47.5,28.4],[44,29.2],[40.5,27],[39,21.5],[37.2,22.5],[35.5,24.5],[34.5,27.5],[33.6,22],[30,22],[25,29.5],[20,30.3],[15,30.8],[11.5,32],[10,33.2],[8.2,34.2],[2,34.5],[-1.8,35],[-1.8,36.2],[5,38],[9,38.6],[12.2,36.3],[15.6,36.2],[18.8,39.4],[19.2,40.2],[19.3,41.8],[17.5,43],[16.2,43.7],[15.8,44.9]];
map({ name:'em-mediterranee', res:'50m', w:1000, h:700, bbox:[-11,19,52,57], title:'Deux empires méditerranéens : Rome (117) et les Ottomans (vers 1683)', k:1.3,
  polys:[{coords:ROME,color:R,op:0.38},{coords:OTT,color:B,op:0.42}],
  lines:[{coords:[[-5.5,55],[-1.8,55.1]],color:R,width:3,label:'Mur d\'Hadrien',labelAt:[-11,56.3],fs:12},{coords:[[6.2,51.8],[7.2,50.5],[8.5,50.3],[9.6,49.3],[10.6,48.8],[12,48.9],[13.6,48.5],[16.5,48.2]],color:R,width:2.5,dash:'5 3',label:'Limes Rhin-Danube',labelAt:[2.5,50.9],fs:12}],
  markers:[
    {at:[12.5,41.9],label:'Rome',color:R,r:5,dx:-8,dy:14,anchor:'end'},
    {at:[28.97,41.01],label:'Constantinople / Istanbul',color:B,r:5,dx:6,dy:-8},
    {at:[16.37,48.21],label:'Vienne (sièges 1529, 1683)',color:Y,r:4.5,dx:6,dy:-8},
    {at:[29.9,31.2],label:'Alexandrie',color:W,r:3.5,dx:-6,dy:16,anchor:'middle'},
    {at:[44.4,33.3],label:'Bagdad',color:W,r:3.5,dx:6,dy:4},
    {at:[39.83,21.42],label:'La Mecque',color:W,r:3.5,dx:6,dy:4},
    {at:[10.3,36.85],label:'Carthage / Tunis',color:W,r:3.5,dx:-6,dy:-8,anchor:'end'},
    {at:[35.2,31.78],label:'Jérusalem',color:W,r:3,dx:6,dy:-6},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Empire romain à son apogée (Trajan, 117)',color:R},{text:'Empire ottoman vers 1683 (avec vassaux)',color:B},{text:'Zones communes aux deux empires',color:PU}]});

const MONG=[[24,48],[28,52],[36,55],[44,57],[52,58],[60,57],[68,55.5],[78,54],[88,52.5],[98,52.5],[108,52.5],[117,51.5],[122,50],[128,47],[131,43],[129.5,41.5],[127,39.5],[126.5,37.5],[126,34.5],[121.5,31],[121.8,28],[119.5,25],[116,22.5],[111,21],[108.5,21.5],[106.5,22.5],[102,22.5],[98.5,24.5],[97.5,28],[92,28],[86,28],[80,30],[76,33.5],[73,35.5],[70,33],[66,29],[62,25.5],[57,26],[53,27],[50.5,29],[48.5,30],[47,31.5],[45.5,33],[44,34.5],[41.5,36.5],[38.5,37],[36.3,37],[33,37.8],[29.5,39],[28.5,41],[31,41.3],[36,41.6],[40,41.3],[42,42.5],[40,45],[36.5,45.5],[33,46],[30.5,46.6],[27.5,47.2],[24,48]];
map({ name:'em-mongols', res:'110m', w:1000, h:620, bbox:[18,8,146,64], title:'L\'Empire mongol vers 1279, le plus vaste empire continu de l\'histoire', k:1.3,
  polys:[{coords:MONG,color:O,op:0.5}],
  markers:[
    {at:[102.8,47.2],label:'Karakorum',color:Y,r:5,dx:6,dy:-8},
    {at:[116.4,39.9],label:'Khanbaliq (Pékin)',color:Y,r:4.5,dx:6,dy:4},
    {at:[44.4,33.3],label:'Bagdad (sac de 1258)',color:R,r:4.5,dx:8,dy:14},
    {at:[45.9,48.5],label:'Saraï (Horde d\'Or)',color:W,r:4,dx:6,dy:-6},
    {at:[66.96,39.65],label:'Samarcande',color:W,r:3.5,dx:6,dy:12},
    {at:[48.3,38.1],label:'Tabriz (Ilkhanat)',color:W,r:3.5,dx:6,dy:-8},
    {at:[30.5,50.45],label:'Kiev (prise en 1240)',color:R,r:3.5,dx:6,dy:-8},
    {at:[35.3,32.55],label:'Aïn Djalout (1260)',color:G,r:3.5,dx:-4,dy:18,anchor:'end'},
    {at:[130,33.3],label:'Invasions du Japon (1274, 1281)',color:G,r:3.5,dx:-6,dy:22,anchor:'end'},
  ],
  lk:1.05, lpos:'br', legend:[{text:'Empire mongol et khanats (vers 1279)',color:O},{text:'Défaites mongoles',color:G}]});
}
if (set === 'france') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'fr-monde', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La France dans le monde : outre-mer, bases et forces prépositionnées (2026)', k:1.5,
  fills:[{ids:['250'],color:B,op:0.75}],
  markers:[
    {at:[-53,4],label:'Guyane (Kourou)',color:B,r:4,dx:6,dy:12},
    {at:[-61.5,16],label:'Antilles',color:B,r:3.5,dx:-6,dy:-6,anchor:'end'},
    {at:[-56.3,46.9],label:'Saint-Pierre-et-Miquelon',color:B,r:3,dx:-6,dy:-4,anchor:'end'},
    {at:[55.5,-21.1],label:'La Réunion',color:B,r:4,dx:6,dy:10},
    {at:[45.2,-12.8],label:'Mayotte',color:B,r:3.5,dx:-6,dy:12,anchor:'end'},
    {at:[165.6,-21.3],label:'Nouvelle-Calédonie',color:B,r:4,dx:-6,dy:14,anchor:'end'},
    {at:[-149.5,-17.6],label:'Polynésie française',color:B,r:4,dx:6,dy:4},
    {at:[-176.2,-13.3],label:'Wallis-et-Futuna',color:B,r:3,dx:-6,dy:-6,anchor:'end'},
    {at:[69.5,-49.3],label:'Terres australes (Kerguelen)',color:B,r:3,dx:6,dy:4},
    {at:[43.15,11.6],label:'Djibouti',color:Y,r:4,dx:6,dy:4},
    {at:[54.4,24.45],label:'Abou Dhabi',color:Y,r:4,dx:6,dy:-4},
    {at:[9.45,0.4],label:'Libreville (camp partagé)',color:Y,r:3.5,dx:6,dy:14},
  ],
  lk:1.2, lpos:'bl', legend:[{text:'France métropolitaine et outre-mer',color:B},{text:'Bases et forces prépositionnées à l\'étranger',color:Y}]});

const LEFT=['466','854','562','148','686','384','140'];
map({ name:'fr-afrique', res:'50m', w:1000, h:860, bbox:[-18,-6,46,24], title:'La fin des bases françaises en Afrique (2022-2025)', k:1.3,
  fills:[{ids:LEFT,color:R,op:0.5},{ids:['262'],color:Y,op:0.6},{ids:['266'],color:O,op:0.55}],
  markers:[
    {at:[-2.5,18.5],label:'Mali (août 2022)',color:W,r:0.01,anchor:'middle'},
    {at:[-1.6,12.6],label:'Burkina (2023)',color:W,r:0.01,anchor:'middle'},
    {at:[9.5,17.5],label:'Niger (déc. 2023)',color:W,r:0.01,anchor:'middle'},
    {at:[18.6,15.8],label:'Tchad (janv. 2025)',color:W,r:0.01,anchor:'middle'},
    {at:[-17.4,17.2],label:'Sénégal (juil. 2025)',color:W,r:0.01},
    {at:[-5.6,7.8],label:'Côte d\'Ivoire (fév. 2025)',color:W,r:0.01,anchor:'middle'},
    {at:[20.5,6.6],label:'Centrafrique (2022)',color:W,r:0.01,anchor:'middle'},
    {at:[11.7,-0.8],label:'Gabon : camp partagé',color:W,r:0.01,anchor:'middle'},
    {at:[43.15,11.6],label:'Djibouti : principale base maintenue',color:Y,r:4.5,dx:-6,dy:-10,anchor:'end'},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Départ des forces françaises',color:R},{text:'Présence réduite et partagée',color:O},{text:'Base maintenue',color:Y}]});
}
if (set === 'royaumeuni') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
const CW=['028','036','044','050','052','084','072','096','120','124','196','212','748','242','266','270','288','308','328','356','388','404','296','426','454','458','462','470','480','508','516','520','554','566','586','598','646','659','662','670','882','690','694','702','090','710','144','834','768','776','780','798','800','548','894'];
map({ name:'uk-monde', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Le Royaume-Uni dans le monde : Commonwealth, territoires et bases (2026)', k:1.5,
  fills:[{ids:CW,color:G,op:0.45},{ids:['826'],color:B,op:0.85}],
  markers:[
    {at:[-5.35,36.14],label:'Gibraltar',color:Y,r:3.5,dx:-8,dy:18,anchor:'end'},
    {at:[33.0,34.6],label:'Akrotiri (Chypre)',color:Y,r:3.5,dx:6,dy:-6},
    {at:[50.6,26.2],label:'Bahreïn',color:Y,r:3.5,dx:6,dy:-4},
    {at:[57.7,19.6],label:'Duqm (Oman)',color:Y,r:3.5,dx:6,dy:10},
    {at:[72.4,-7.3],label:'Diego Garcia (Chagos)',color:R,r:4,dx:6,dy:12},
    {at:[114.9,4.9],label:'Brunei',color:Y,r:3.5,dx:6,dy:-4},
    {at:[103.8,1.3],label:'Singapour',color:Y,r:3,dx:-6,dy:-8,anchor:'end'},
    {at:[-59,-51.7],label:'Malouines',color:B,r:4,dx:6,dy:4},
    {at:[-36.5,-54.3],label:'Géorgie du Sud',color:B,r:3,dx:6,dy:10},
    {at:[-14.4,-7.9],label:'Ascension',color:B,r:3,dx:6,dy:-4},
    {at:[-5.7,-15.9],label:'Sainte-Hélène',color:B,r:3,dx:6,dy:10},
    {at:[-64.8,32.3],label:'Bermudes',color:B,r:3,dx:6,dy:-4},
    {at:[-81.3,19.3],label:'Caïmans',color:B,r:3,dx:-6,dy:-6,anchor:'end'},
    {at:[-128.3,-24.4],label:'Pitcairn',color:B,r:3,dx:6,dy:4},
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Royaume-Uni et territoires d\'outre-mer',color:B},{text:'Membres du Commonwealth (56)',color:G},{text:'Bases et facilités militaires',color:Y},{text:'Diego Garcia : souveraineté contestée',color:R}]});

map({ name:'uk-iles', res:'50m', w:820, h:1000, bbox:[-11,49.6,2.5,61], title:'Un royaume désuni ? Les quatre nations en 2026', k:1.2,
  fills:[{ids:['826'],color:B,op:0.35},{ids:['372'],color:G,op:0.45}],
  markers:[
    {at:[-4.3,57.9],label:'Écosse',color:W,r:0.01,anchor:'middle'},
    {at:[-4.3,57.5],label:'Remain 62 % (2016)',color:W,r:0.01,anchor:'middle'},
    {at:[-4.3,57.1],label:'SNP 58 sièges sur 129 (2026)',color:W,r:0.01,anchor:'middle'},
    {at:[-1.0,53.5],label:'Angleterre',color:W,r:0.01,anchor:'middle'},
    {at:[-1.0,53.1],label:'Leave 53,4 % (2016)',color:W,r:0.01,anchor:'middle'},
    {at:[-3.75,52.7],label:'Pays de Galles',color:W,r:0.01,anchor:'middle'},
    {at:[-3.75,52.3],label:'Leave 52,5 %',color:W,r:0.01,anchor:'middle'},
    {at:[-6.9,54.95],label:'Irlande du Nord',color:W,r:0.01,anchor:'middle'},
    {at:[-7.0,54.45],label:'Remain 55,8 %',color:W,r:0.01,anchor:'middle'},
    {at:[-8.0,53.0],label:'République d\'Irlande (UE)',color:W,r:0.01,anchor:'middle'},
    {at:[-4.82,56.07],label:'Faslane (sous-marins Trident)',color:Y,r:4,dx:-8,dy:16,anchor:'end'},
    {at:[-0.13,51.5],label:'Londres',color:Y,r:4,dx:6,dy:4},
    {at:[-5.93,54.6],label:'Belfast',color:Y,r:3,dx:8,dy:4},
    {at:[-3.19,55.95],label:'Édimbourg',color:Y,r:3,dx:6,dy:-2},
    {at:[-3.18,51.48],label:'Cardiff',color:Y,r:3,dx:6,dy:10},
  ],
  lk:1.1, lpos:'tr', legend:[{text:'Royaume-Uni (référendum de 2016 par nation)',color:B},{text:'République d\'Irlande',color:G}]});
}
if (set === 'allemagne') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
const RDA=[[10.9,54.6],[14.3,54.6],[14.25,53.9],[14.4,53.3],[14.15,52.95],[14.6,52.6],[14.72,52.0],[14.95,51.5],[15.05,51.1],[14.85,50.9],[14.3,51.05],[14.0,50.88],[13.5,50.7],[13.0,50.55],[12.5,50.42],[12.2,50.32],[11.9,50.42],[11.3,50.45],[10.6,50.35],[10.0,50.6],[10.1,50.85],[9.95,51.1],[10.0,51.4],[10.55,51.6],[10.6,52.0],[10.95,52.3],[11.0,52.6],[11.6,52.9],[11.3,53.1],[10.6,53.35],[10.75,53.6],[10.9,54.0],[10.9,54.6]];
const EST=[[14.25,53.9],[14.0,55.3],[17.9,55.3],[17.9,54.85],[17.8,54.1],[17.4,53.6],[17.4,53.1],[16.6,53.0],[16.3,52.4],[16.9,51.7],[17.6,51.4],[18.0,50.95],[18.4,50.6],[18.6,50.05],[17.7,50.25],[16.9,50.25],[16.3,50.62],[15.4,50.78],[14.85,50.9],[15.05,51.1],[14.95,51.5],[14.72,52.0],[14.6,52.6],[14.15,52.95],[14.4,53.3],[14.25,53.9]];
const PRUS=[[19.4,54.3],[19.5,55.2],[21.2,55.4],[22.0,55.1],[22.8,54.9],[22.8,54.3],[22.0,53.6],[21.0,53.45],[20.0,53.6],[19.4,54.3]];
map({ name:'de-division', res:'50m', w:1000, h:760, bbox:[4.5,46.8,24,55.6], title:'De la division à la réunification : l\'Allemagne de 1945 à 1990', k:1.25,
  fills:[{ids:['276'],color:B,op:0.45}],
  polys:[{coords:RDA,color:R,op:0.45},{coords:EST,color:O,op:0.45},{coords:PRUS,color:O,op:0.45}],
  markers:[
    {at:[9.3,51.4],label:'RFA (1949)',color:W,r:0.01,anchor:'middle'},
    {at:[12.4,51.9],label:'RDA (1949)',color:W,r:0.01,anchor:'middle'},
    {at:[17.0,51.15],label:'Silésie',color:W,r:0.01,anchor:'middle'},
    {at:[16.0,53.7],label:'Poméranie',color:W,r:0.01,anchor:'middle'},
    {at:[21.0,54.45],label:'Prusse-Orientale',color:W,r:0.01,anchor:'middle'},
    {at:[13.4,52.52],label:'Berlin (mur 1961-1989)',color:Y,r:4.5,dx:6,dy:-8},
    {at:[7.1,50.73],label:'Bonn, capitale de la RFA',color:Y,r:3.5,dx:6,dy:14},
    {at:[14.6,51.2],label:'Ligne Oder-Neisse',color:W,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[11.08,49.45],label:'Nuremberg (procès 1945-1946)',color:Y,r:3,dx:6,dy:12},
    {at:[13.06,52.4],label:'Potsdam (1945)',color:Y,r:3,dx:-6,dy:12,anchor:'end'},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'République fédérale d\'Allemagne (RFA)',color:B},{text:'République démocratique allemande (RDA)',color:R},{text:'Territoires de l\'Est perdus en 1945 (Pologne, URSS)',color:O}]});

map({ name:'de-europe', res:'50m', w:1000, h:760, bbox:[-1,45,30,60.5], title:'L\'Allemagne au cœur de l\'Europe : énergie et sécurité (2026)', k:1.25,
  fills:[{ids:['276'],color:B,op:0.7},{ids:['440'],color:G,op:0.4}],
  lines:[{coords:[[28.6,60.6],[26,59.9],[22,58.6],[19,56.6],[15.5,55.2],[13.65,54.15]],color:R,width:3,dash:'6 3',label:'Nord Stream (saboté en 2022)',labelAt:[17.2,58.7],fs:13}],
  markers:[
    {at:[13.65,54.15],label:'Lubmin',color:R,r:4,dx:-6,dy:14,anchor:'end'},
    {at:[8.1,53.55],label:'Wilhelmshaven (GNL)',color:Y,r:4,dx:-6,dy:-8,anchor:'end'},
    {at:[7.6,49.44],label:'Ramstein (base américaine)',color:Y,r:4,dx:6,dy:12},
    {at:[7.08,50.17],label:'Büchel (partage nucléaire)',color:Y,r:4,dx:-6,dy:-6,anchor:'end'},
    {at:[24.9,54.9],label:'Brigade blindée 45 (Lituanie)',color:G,r:5,dx:-6,dy:16,anchor:'end'},
    {at:[13.4,52.52],label:'Berlin',color:W,r:4,dx:6,dy:-6},
    {at:[30.3,59.94],label:'Saint-Pétersbourg',color:W,r:3,dx:-6,dy:14,anchor:'end'},
    {at:[21.0,52.23],label:'Varsovie',color:W,r:3,dx:6,dy:4},
    {at:[2.35,48.86],label:'Paris',color:W,r:3,dx:6,dy:4},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Allemagne',color:B},{text:'Lituanie : première brigade allemande stationnée à l\'étranger',color:G},{text:'Gazoducs Nord Stream 1 et 2',color:R},{text:'Infrastructures stratégiques',color:Y}]});
}
if (set === 'coreedusud') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'ks-carte', res:'50m', w:900, h:1000, bbox:[123.5,33,132.5,40.8], title:'La Corée du Sud, une presqu\'île devenue île', k:1.2,
  fills:[{ids:['410'],color:B,op:0.6},{ids:['408'],color:R,op:0.45},{ids:['156'],color:O,op:0.25},{ids:['392'],color:PU,op:0.3}],
  lines:[
    {coords:[[126.1,37.7],[126.7,37.75],[127.1,38.0],[127.6,38.3],[128.2,38.4],[128.4,38.6]],color:Y,width:3,label:'DMZ (ligne d\'armistice de 1953)',labelAt:[127.5,38.85],fs:12},
    {coords:[[124.6,37.85],[125.5,37.75],[126.1,37.7]],color:Y,width:2,dash:'5 3',label:'Ligne de limite nord (NLL)',labelAt:[123.7,37.4],fs:11}],
  markers:[
    {at:[126.98,37.57],label:'Séoul (25 millions d\'habitants avec sa région)',color:W,r:5,dx:8,dy:14},
    {at:[125.75,39.03],label:'Pyongyang',color:W,r:4.5,dx:6,dy:-6},
    {at:[127.03,36.96],label:'Camp Humphreys (Pyeongtaek, forces américaines)',color:Y,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[129.04,35.1],label:'Busan',color:W,r:4,dx:6,dy:12},
    {at:[129.3,35.55],label:'Ulsan (chantiers navals, automobile)',color:W,r:3.5,dx:6,dy:-4},
    {at:[126.53,33.25],label:'Base navale de Jeju',color:Y,r:3.5,dx:6,dy:4},
    {at:[131.87,37.24],label:'Dokdo / Takeshima',color:PU,r:3.5,dx:-6,dy:-8,anchor:'end'},
    {at:[125.7,37.67],label:'Yeonpyeong (2010)',color:R,r:3.5,dx:-6,dy:14,anchor:'end'},
    {at:[126.68,37.66],label:'Kaesong',color:W,r:0.01,dx:-6,dy:-14,anchor:'end'},
    {at:[127.05,35.85],label:'Corée du Sud',color:W,r:0.01,anchor:'middle'},
    {at:[127.0,40.1],label:'Corée du Nord',color:W,r:0.01,anchor:'middle'},
    {at:[126.85,35.16],label:'Gwangju (1980)',color:W,r:3.5,dx:-6,dy:12,anchor:'end'},
  ],
  lk:1.1, lpos:'br', legend:[{text:'Corée du Sud',color:B},{text:'Corée du Nord',color:R},{text:'Chine',color:O},{text:'Japon',color:PU}]});

const K2=['616','642','578','246','233','036','818','356','608','368','458','784','682','360','792'];
map({ name:'ks-defense', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([-30,0]), title:'K-défense : les clients de l\'industrie d\'armement sud-coréenne (2026)', k:1.5,
  fills:[{ids:K2,color:G,op:0.55},{ids:['410'],color:B,op:0.9}],
  markers:[
    {at:[19.4,52.1],label:'Pologne : chars K2, obusiers K9, FA-50',color:W,r:3.5,dx:-6,dy:-10,anchor:'end'},
    {at:[25,46],label:'Roumanie : K9',color:W,r:3,dx:6,dy:10},
    {at:[45,24],label:'Arabie et Émirats : défense antiaérienne',color:W,r:3,dx:6,dy:-10},
    {at:[30.8,26.8],label:'Égypte : K9',color:W,r:3,dx:-6,dy:14,anchor:'end'},
    {at:[78,22],label:'Inde : K9 Vajra',color:W,r:3,dx:6,dy:14},
    {at:[122,12],label:'Philippines : FA-50',color:W,r:3,dx:6,dy:4},
    {at:[134,-25],label:'Australie : K9 Huntsman',color:W,r:3,dx:6,dy:4},
    {at:[127.8,36.4],label:'Corée du Sud',color:B,r:4.5,dx:6,dy:-6},
  ],
  lk:1.2, lpos:'bl', legend:[{text:'Corée du Sud',color:B},{text:'Pays clients des grands contrats d\'armement coréens',color:G}]});
}
if (set === 'indonesie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
const NDL=[[108.5,3.6],[109.6,6.2],[111.2,7.8],[112.6,9.6],[114.6,11.0]];
map({ name:'id-carte', res:'50m', w:1000, h:560, bbox:[94,-11.5,141.5,8], title:'L\'Indonésie : un archipel de 17 000 îles entre deux océans', k:1.25,
  fills:[{ids:['360'],color:B,op:0.6},{ids:['626'],color:G,op:0.5},{ids:['598'],color:PU,op:0.3},{ids:['458'],color:O,op:0.3}],
  lines:[{coords:NDL,color:R,width:2.5,dash:'6 3',label:'Ligne en neuf traits chinoise',labelAt:[110.8,7.4],fs:11}],
  markers:[
    {at:[106.85,-6.2],label:'Jakarta',color:Y,r:5,dx:6,dy:-8},
    {at:[116.7,-0.97],label:'Nusantara (future capitale)',color:Y,r:4,dx:6,dy:-6},
    {at:[95.3,5.55],label:'Aceh (autonomie 2005)',color:W,r:3.5,dx:6,dy:-6},
    {at:[138.5,-4.2],label:'Papouasie (conflit)',color:R,r:4,dx:-6,dy:16,anchor:'end'},
    {at:[125.6,-8.6],label:'Timor oriental (indépendant en 2002)',color:G,r:3.5,dx:6,dy:14},
    {at:[108.2,4.0],label:'Natuna',color:W,r:3.5,dx:-6,dy:4,anchor:'end'},
    {at:[122.2,-2.8],label:'Morowali (nickel)',color:O,r:3.5,dx:6,dy:4},
    {at:[127.9,0.5],label:'Weda Bay (nickel)',color:O,r:3.5,dx:6,dy:-4},
    {at:[115.2,-8.65],label:'Bali',color:W,r:3,dx:-6,dy:-6,anchor:'end'},
    {at:[100.5,2.5],label:'Détroit de Malacca',color:W,r:0.01,anchor:'middle'},
    {at:[104.3,-6.9],label:'Détroit de la Sonde',color:W,r:0.01,anchor:'end'},
    {at:[116.0,-10.2],label:'Détroit de Lombok',color:W,r:0.01,anchor:'middle'},
    {at:[118.4,-2.5],label:'Makassar',color:W,r:0.01,anchor:'middle'},
    {at:[103.8,1.35],label:'Singapour',color:W,r:3,dx:6,dy:-6},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Indonésie',color:B},{text:'Timor oriental',color:G},{text:'Ligne revendiquée par la Chine',color:R},{text:'Sites du nickel',color:O}]});

map({ name:'id-histoire', res:'50m', w:1000, h:560, bbox:[92,-12,142,10], title:'Des empires maritimes aux Indes néerlandaises', k:1.25,
  fills:[{ids:['360'],color:B,op:0.35}],
  polys:[
    {coords:[[95,6],[104,6],[106,1],[110,-3],[106,-7],[101,-4],[95,2],[95,6]],color:O,op:0.35},
    {coords:[[105,-5.5],[115,-6],[124,-7.5],[124,-10],[114,-9],[105,-7.5],[105,-5.5]],color:R,op:0.35}],
  markers:[
    {at:[104.75,-2.98],label:'Palembang, cœur de Sriwijaya (VIIe-XIIIe s.)',color:O,r:4,dx:8,dy:4},
    {at:[112.4,-7.55],label:'Trowulan, capitale de Majapahit (1293-vers 1500)',color:R,r:4,dx:6,dy:22},
    {at:[102.25,2.2],label:'Malacca (sultanat, puis portugaise 1511)',color:W,r:3.5,dx:6,dy:-6},
    {at:[106.8,-6.13],label:'Batavia (VOC, 1619)',color:Y,r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[127.4,0.8],label:'Moluques, îles aux épices',color:Y,r:4,dx:6,dy:-6},
    {at:[129.9,-4.5],label:'Banda (muscade)',color:Y,r:3.5,dx:6,dy:10},
    {at:[107.6,-6.9],label:'Bandung (conférence de 1955)',color:G,r:3.5,dx:-6,dy:18,anchor:'end'},
  ],
  lk:1.1, lpos:'tl', legend:[{text:'Influence de Sriwijaya (approximative)',color:O},{text:'Cœur de Majapahit (approximatif)',color:R},{text:'Comptoirs et épices',color:Y}]});
}
if (set === 'australie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff';
map({ name:'au-carte', res:'50m', w:1000, h:820, bbox:[111,-44.5,155,-9.5], title:'L\'Australie : un continent-mine tourné vers l\'Asie', k:1.25,
  fills:[{ids:['036'],color:B,op:0.45},{ids:['598'],color:G,op:0.4},{ids:['360'],color:PU,op:0.3}],
  markers:[
    {at:[118.5,-22.3],label:'Pilbara (minerai de fer)',color:O,r:5,dx:6,dy:14},
    {at:[116.4,-20.6],label:'Plateau du Nord-Ouest (GNL)',color:O,r:4,dx:6,dy:-8},
    {at:[121.0,-31.5],label:'Lithium (Greenbushes, Goldfields)',color:O,r:4,dx:6,dy:12},
    {at:[148.5,-22.5],label:'Bassin de Bowen (charbon)',color:O,r:4,dx:-6,dy:4,anchor:'end'},
    {at:[136.9,-30.4],label:'Olympic Dam (cuivre, uranium)',color:O,r:4,dx:6,dy:4},
    {at:[115.68,-32.24],label:'HMAS Stirling (sous-marins AUKUS)',color:Y,r:4.5,dx:8,dy:16},
    {at:[130.84,-12.46],label:'Darwin (marines américains, port à bail chinois)',color:Y,r:4.5,dx:6,dy:-6},
    {at:[133.74,-23.8],label:'Pine Gap (renseignement)',color:Y,r:4,dx:6,dy:4},
    {at:[132.4,-14.5],label:'Tindal (bombardiers)',color:Y,r:3.5,dx:6,dy:10},
    {at:[149.13,-35.28],label:'Canberra',color:W,r:4,dx:-6,dy:4,anchor:'end'},
    {at:[151.21,-33.87],label:'Sydney',color:W,r:4,dx:6,dy:4},
    {at:[144.96,-37.81],label:'Melbourne',color:W,r:3.5,dx:-6,dy:12,anchor:'end'},
    {at:[138.6,-34.93],label:'Adélaïde (chantiers navals)',color:W,r:3.5,dx:-6,dy:14,anchor:'end'},
    {at:[153.03,-27.47],label:'Brisbane',color:W,r:3.5,dx:-6,dy:-6,anchor:'end'},
  ],
  lk:1.1, lpos:'tl', legend:[{text:'Australie',color:B},{text:'Ressources minières et énergétiques',color:O},{text:'Sites militaires et alliés',color:Y}]});

const PAC=['090','548','242','520','798','296','882','776','583','585','584'];
map({ name:'au-pacifique', res:'50m', w:1000, h:700, bbox:[128,-30,179.8,4], title:'La compétition pour le Pacifique Sud (2026)', k:1.25,
  fills:[{ids:['036'],color:B,op:0.45},{ids:['598'],color:G,op:0.55},{ids:PAC,color:O,op:0.5},{ids:['554'],color:B,op:0.3},{ids:['360'],color:PU,op:0.25}],
  markers:[
    {at:[147.2,-9.45],label:'Papouasie-Nouvelle-Guinée : traité Pukpuk (2026)',color:G,r:4.5,dx:6,dy:20},
    {at:[159.95,-9.43],label:'Salomon : pacte avec la Chine (2022)',color:R,r:4.5,dx:8,dy:-10},
    {at:[166.93,-0.52],label:'Nauru : traité avec l\'Australie (2024)',color:Y,r:4,dx:6,dy:-6},
    {at:[179.2,-8.5],label:'Tuvalu : union Falepili (2023)',color:Y,r:4,dx:-6,dy:-8,anchor:'end'},
    {at:[168.3,-17.73],label:'Vanuatu',color:W,r:3.5,dx:6,dy:4},
    {at:[178.44,-18.14],label:'Fidji',color:W,r:3.5,dx:-6,dy:14,anchor:'end'},
    {at:[166.45,-22.27],label:'Nouvelle-Calédonie (France)',color:W,r:3.5,dx:6,dy:12},
    {at:[147.15,-2.05],label:'Manus (base navale de Lombrum)',color:Y,r:3.5,dx:6,dy:-6},
    {at:[130.84,-12.46],label:'Darwin',color:W,r:3.5,dx:6,dy:4},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Australie et Nouvelle-Zélande',color:B},{text:'Papouasie-Nouvelle-Guinée, alliée depuis 2026',color:G},{text:'États insulaires du Pacifique',color:O},{text:'Accords de sécurité avec l\'Australie',color:Y},{text:'Pacte avec la Chine',color:R}]});
}
if (set === 'canada') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
const fitCA={type:'MultiPoint',coordinates:[[-138,42],[-47,46],[-60,82],[-125,74],[-95,40]]};
map({ name:'ca-carte', res:'110m', w:1000, h:800, proj:d3.geoConicConformal().parallels([49,77]).rotate([96,0]), fit:fitCA, landbox:[-175,30,-15,85], title:'Le Canada : un pays-continent adossé aux États-Unis', k:1.25,
  fills:[{ids:['124'],color:B,op:0.45},{ids:['840'],color:GR,op:0.35},{ids:['304'],color:G,op:0.4}],
  lines:[{coords:[[-60,74.5],[-74,74.3],[-82,74.3],[-90,74.4],[-97,74.1],[-104,73.6],[-112,74.2],[-118,74.6],[-124,74],[-128,71.5],[-136,70.2],[-141,70.2],[-150,71]],color:Y,width:2.4,dash:'6 4',label:'Passage du Nord-Ouest',labelAt:[-105,76.4],fs:12},
         {coords:[[-113.5,53.5],[-118.6,53.0],[-120.3,50.7],[-122.9,49.2]],color:O,width:2.4,label:'Trans Mountain',labelAt:[-133,50.6],fs:11},
         {coords:[[-79.4,43.6],[-75.7,45.4],[-73.6,45.5],[-71.2,46.8],[-66,49.5],[-62,50]],color:B,width:2,label:'Saint-Laurent',labelAt:[-68.5,50.9],fs:11}],
  markers:[
    {at:[-75.7,45.42],label:'Ottawa',color:W,r:4.5,dx:-7,dy:-6,anchor:'end'},
    {at:[-79.38,43.65],label:'Toronto',color:W,r:4,dx:-7,dy:12,anchor:'end'},
    {at:[-73.57,45.5],label:'Montréal',color:W,r:4,dx:7,dy:12},
    {at:[-71.21,46.81],label:'Québec',color:W,r:3.5,dx:7,dy:4},
    {at:[-123.1,49.28],label:'Vancouver',color:W,r:4,dx:-7,dy:14,anchor:'end'},
    {at:[-114.07,51.05],label:'Calgary',color:W,r:3.5,dx:7,dy:12},
    {at:[-111.38,56.73],label:'Sables bitumineux (Fort McMurray)',color:O,r:5,dx:-7,dy:-8,anchor:'end'},
    {at:[-48.8,46.75],label:'Hibernia (pétrole offshore)',color:O,r:4,dx:-7,dy:16,anchor:'end'},
    {at:[-68.52,63.75],label:'Iqaluit (Nunavut)',color:W,r:3.5,dx:7,dy:4},
    {at:[-62.35,82.5],label:'Alert (station militaire)',color:Y,r:3.5,dx:7,dy:4},
    {at:[-94.83,74.7],label:'Resolute',color:Y,r:3,dx:7,dy:-8},
    {at:[-66.45,80.83],label:'Île Hans (partagée, 2022)',color:Y,r:3.5,dx:7,dy:12},
    {at:[-94.16,58.77],label:'Churchill (port arctique)',color:Y,r:3.5,dx:7,dy:4},
    {at:[-133.7,68.36],label:'Inuvik',color:Y,r:3,dx:7,dy:4},
    {at:[-104.6,50.45],label:'Potasse (Saskatchewan)',color:O,r:4,dx:-7,dy:16,anchor:'end'},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Canada',color:B},{text:'Énergie et mines',color:O},{text:'Arctique et souveraineté',color:Y},{text:'Groenland',color:G}]});

const EU=['040','056','100','191','196','203','208','233','246','250','276','300','348','372','380','428','440','442','470','528','616','620','642','703','705','724','752'];
const CPTPP=['036','096','152','392','458','484','554','604','702','704','826'];
map({ name:'ca-commerce', res:'110m', w:1000, h:540, proj:d3.geoNaturalEarth1().rotate([30,0]), title:'Le Canada cherche à diversifier son commerce (2026)', k:1.5,
  fills:[{ids:['124'],color:B,op:0.75},{ids:['840'],color:R,op:0.6},{ids:EU,color:Y,op:0.55},{ids:CPTPP,color:G,op:0.55},{ids:['356','360'],color:PU,op:0.6},{ids:['156'],color:O,op:0.6},{ids:['076','032','600','858'],color:GR,op:0.5}],
  markers:[
    {at:[-100,39],label:'États-Unis : ≈ 75 % des exportations',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[10,50],label:'AECG/CETA (2017)',color:Y,r:0.01,dx:0,dy:-30,anchor:'middle'},
    {at:[104,35],label:'Chine : accord de janvier 2026',color:O,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[78,22],label:'Inde : libre-échange (déc. 2026)',color:PU,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[114,-4],label:'Indonésie (2026)',color:PU,r:0.01,dx:0,dy:10,anchor:'middle'},
    {at:[-58,-20],label:'Mercosur, Brésil : négociations',color:GR,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Canada',color:B},{text:'États-Unis (ACEUM en révision)',color:R},{text:'Union européenne (AECG)',color:Y},{text:'Membres du PTPGP (CPTPP)',color:G},{text:'Accords récents : Inde, Indonésie',color:PU},{text:'Chine',color:O}]});
}
if (set === 'mexique') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'mx-carte', res:'50m', w:1000, h:700, bbox:[-118,13.5,-86,33.5], title:'Le Mexique : un pays tourné vers le Nord', k:1.25,
  fills:[{ids:['484'],color:G,op:0.4},{ids:['840'],color:GR,op:0.35},{ids:['320','084'],color:PU,op:0.3}],
  lines:[{coords:[[-95.2,16.2],[-94.9,17.2],[-94.6,18.1]],color:Y,width:3,label:'Corridor interocéanique',labelAt:[-98.6,15.4],fs:11},
         {coords:[[-91.4,17.6],[-90.5,19.85],[-89.6,20.97],[-87.07,20.63],[-87.45,18.5],[-88.3,18.5],[-89.4,18.4],[-91.0,17.8],[-92.0,17.5]],color:B,width:2,dash:'5 4',label:'Train Maya',labelAt:[-91.8,21.9],fs:11}],
  markers:[
    {at:[-99.13,19.43],label:'Mexico',color:W,r:5,dx:7,dy:18},
    {at:[-103.35,20.67],label:'Guadalajara',color:W,r:4,dx:-7,dy:12,anchor:'end'},
    {at:[-100.31,25.69],label:'Monterrey (industrie)',color:O,r:4.5,dx:7,dy:4},
    {at:[-117.04,32.52],label:'Tijuana',color:O,r:4,dx:7,dy:14},
    {at:[-106.49,31.69],label:'Ciudad Juárez',color:O,r:4,dx:7,dy:12},
    {at:[-99.51,27.48],label:'Nuevo Laredo (1er poste frontière commercial)',color:O,r:4,dx:7,dy:-4},
    {at:[-107.39,24.8],label:'Culiacán (cartel de Sinaloa)',color:R,r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[-103.73,19.95],label:'Tapalpa (mort d\'El Mencho, 2026)',color:R,r:4,dx:-7,dy:16,anchor:'end'},
    {at:[-101.18,19.7],label:'Michoacán',color:R,r:3.5,dx:0,dy:20,anchor:'middle'},
    {at:[-92.1,19.5],label:'Cantarell (pétrole offshore)',color:Y,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[-93.2,18.4],label:'Dos Bocas (raffinerie)',color:Y,r:3.5,dx:7,dy:12},
    {at:[-104.32,19.05],label:'Manzanillo (port)',color:Y,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[-92.26,14.68],label:'Frontière sud (migrants)',color:PU,r:4,dx:7,dy:8},
    {at:[-86.85,21.16],label:'Cancún',color:W,r:3.5,dx:-7,dy:-6,anchor:'end'},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Mexique',color:G},{text:'Pôles industriels et frontaliers',color:O},{text:'Énergie et infrastructures',color:Y},{text:'Violence des cartels',color:R},{text:'Amérique centrale',color:PU}]});

map({ name:'mx-flux', res:'50m', w:1000, h:760, bbox:[-120,-4,-66,38], title:'Drogues, armes et migrants : les flux qui traversent le Mexique', k:1.3,
  fills:[{ids:['484'],color:G,op:0.4},{ids:['840'],color:B,op:0.3},{ids:['170','604','068','218'],color:O,op:0.4},{ids:['320','340','222','558'],color:PU,op:0.4},{ids:['862'],color:R,op:0.3},{ids:['156'],color:Y,op:0.3}],
  lines:[{coords:[[-74,4.6],[-79,8.5],[-84,12],[-88,15],[-92,17],[-97,22],[-99,26.5],[-104,30],[-110,32.3]],color:O,width:2.6,dash:'6 4',arrow:true,label:'Cocaïne andine',labelAt:[-80.5,4.2],fs:12},
         {coords:[[-93.5,32],[-99,27.8],[-101.5,24.5],[-105,22]],color:B,width:2.4,arrow:true,label:'Armes (≈ 200 000 par an)',labelAt:[-95.5,33.6],fs:12},
         {coords:[[-89,14.8],[-92.2,15.2],[-95,18],[-98.5,20.5],[-101,25],[-106.4,31.2]],color:PU,width:2.4,arrow:true},
         {coords:[[-77.3,8.1],[-79.8,8.8],[-83,10.5],[-86.3,13],[-88.5,14.2]],color:PU,width:2,dash:'3 4',label:'Darién (migrants)',labelAt:[-78.5,11.2],fs:11},
         {coords:[[-112,21],[-110.6,26],[-113,31.5]],color:Y,width:2,dash:'2 4',arrow:true,label:'Précurseurs du fentanyl (Asie)',labelAt:[-119.6,17.0],fs:11}],
  markers:[
    {at:[-107.39,24.8],label:'Sinaloa',color:R,r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[-103.35,20.67],label:'Jalisco (CJNG)',color:R,r:4.5,dx:-7,dy:12,anchor:'end'},
    {at:[-117.04,32.52],label:'Tijuana / San Diego',color:W,r:4,dx:7,dy:-8},
    {at:[-99.13,19.43],label:'Mexico',color:W,r:4,dx:7,dy:12},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Mexique',color:G},{text:'Pays producteurs de coca',color:O},{text:'Triangle du Nord et Nicaragua (migrants)',color:PU},{text:'Venezuela',color:R},{text:'Routes migratoires',color:PU}]});
}
if (set === 'egypte') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'eg-carte', res:'50m', w:900, h:900, bbox:[24.5,21.6,37.2,32.2], title:'L\'Égypte : un don du Nil entre deux mers', k:1.25,
  fills:[{ids:['818'],color:O,op:0.35},{ids:['376','275'],color:GR,op:0.4}],
  polys:[{coords:[[30.0,31.55],[32.3,31.3],[31.6,30.2],[31.3,29.0],[31.0,27.2],[32.2,26.0],[32.9,24.2],[33.0,22.2],[32.6,22.2],[32.6,24.0],[31.6,25.9],[30.7,27.0],[30.6,29.2],[30.9,30.1],[29.8,30.9],[30.0,31.55]],color:G,op:0.75}],
  lines:[{coords:[[32.36,31.26],[32.32,30.6],[32.55,29.97]],color:B,width:3,label:'Canal de Suez',labelAt:[32.75,30.75],fs:12},
         {coords:[[36.9,22.0],[33.2,22.0]],color:Y,width:2,dash:'4 3'},
         {coords:[[34.2,31.32],[34.9,29.5]],color:GR,width:1.6,dash:'4 3'}],
  markers:[
    {at:[31.24,30.04],label:'Le Caire',color:W,r:5,dx:-7,dy:4,anchor:'end'},
    {at:[31.75,30.02],label:'Nouvelle capitale administrative',color:Y,r:4,dx:-4,dy:22,anchor:'start'},
    {at:[29.92,31.2],label:'Alexandrie',color:W,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[32.3,31.26],label:'Port-Saïd',color:B,r:3.5,dx:-6,dy:-8,anchor:'end'},
    {at:[32.55,29.97],label:'Suez',color:B,r:3.5,dx:7,dy:4},
    {at:[32.89,24.09],label:'Assouan (haut barrage, lac Nasser)',color:B,r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[32.64,25.69],label:'Louxor',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[34.33,27.91],label:'Charm el-Cheikh',color:W,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[34.25,31.28],label:'Rafah (Gaza)',color:R,r:4,dx:7,dy:-6},
    {at:[33.3,29.3],label:'Sinaï (insurrection 2011-2023)',color:R,r:0.01,dx:0,dy:0},
    {at:[31.8,33.0],label:'',color:O,r:0.01},
    {at:[32.4,31.95],label:'Zohr (gaz offshore)',color:O,r:4.5,dx:7,dy:-4},
    {at:[27.8,31.1],label:'Ras el-Hekma (investissement émirati)',color:Y,r:4,dx:-7,dy:16,anchor:'start'},
    {at:[35.6,22.6],label:'Triangle de Halayeb (disputé)',color:Y,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[34.7,22.1],label:'',color:Y,r:0.01},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Vallée et delta du Nil (95 % de la population)',color:G},{text:'Égypte (désert)',color:O},{text:'Eau et canal',color:B},{text:'Zones de tension',color:R},{text:'Grands projets et litiges',color:Y}]});

map({ name:'eg-region', res:'50m', w:1000, h:860, bbox:[18,-3,52,35.5], title:'L\'Égypte au milieu des crises (2026)', k:1.3,
  fills:[{ids:['818'],color:G,op:0.6},{ids:['729'],color:R,op:0.45},{ids:['231'],color:O,op:0.5},{ids:['232','706','262'],color:B,op:0.4},{ids:['434'],color:PU,op:0.4},{ids:['682'],color:Y,op:0.35},{ids:['887'],color:R,op:0.3},{ids:['376','275'],color:GR,op:0.45}],
  lines:[{coords:[[35.1,11.2],[34.2,14],[33.5,15.6],[32.5,15.6],[32.5,19],[33.3,20.5],[32.9,24.0],[31.2,30.0]],color:B,width:2.4,label:'Nil Bleu et Nil',labelAt:[28.6,17.2],fs:12}],
  markers:[
    {at:[35.09,11.21],label:'Grand barrage de la Renaissance (GERD)',color:O,r:5,dx:7,dy:14},
    {at:[24.4,13.6],label:'Darfour (El-Facher tombé en 2025)',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[20.07,32.12],label:'Benghazi (Haftar)',color:PU,r:4,dx:7,dy:-6},
    {at:[43.3,12.6],label:'Bab el-Mandeb (Houthis)',color:R,r:4.5,dx:7,dy:4},
    {at:[45.34,2.04],label:'Mogadiscio (troupes égyptiennes)',color:B,r:4,dx:-7,dy:4,anchor:'end'},
    {at:[38.93,15.33],label:'Asmara (alliée du Caire)',color:B,r:4,dx:7,dy:-6},
    {at:[34.4,31.4],label:'Gaza',color:R,r:4,dx:7,dy:-4},
    {at:[38.06,24.09],label:'Yanbu',color:Y,r:3.5,dx:7,dy:4},
    {at:[32.55,29.97],label:'Canal de Suez',color:W,r:4,dx:-7,dy:16,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Égypte',color:G},{text:'Soudan et Yémen en guerre',color:R},{text:'Éthiopie',color:O},{text:'Érythrée, Somalie, Djibouti',color:B},{text:'Libye',color:PU},{text:'Arabie saoudite',color:Y}]});
}
if (set === 'nigeria') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'ng-carte', res:'50m', w:1000, h:820, bbox:[2.4,3.6,14.9,15.6], title:'Le Nigeria : un géant aux fractures multiples', k:1.25,
  fills:[{ids:['566'],color:G,op:0.35}],
  polys:[{coords:[[5.0,4.3],[5.0,6.2],[6.6,6.5],[8.3,6.2],[8.6,4.5],[7.0,4.3],[5.0,4.3]],color:O,op:0.5}],
  markers:[
    {at:[3.38,6.45],label:'Lagos (≈ 20 millions d\'hab.)',color:W,r:5,dx:7,dy:-8},
    {at:[3.98,6.43],label:'Raffinerie Dangote',color:Y,r:4,dx:7,dy:14},
    {at:[7.49,9.06],label:'Abuja (capitale depuis 1991)',color:W,r:5,dx:7,dy:4},
    {at:[8.52,12.0],label:'Kano',color:W,r:4,dx:7,dy:4},
    {at:[13.16,11.85],label:'Maiduguri (Boko Haram, ISWAP)',color:R,r:4.5,dx:-7,dy:-8,anchor:'end'},
    {at:[5.24,13.06],label:'Sokoto (frappes américaines, 2025)',color:R,r:4.5,dx:7,dy:-6},
    {at:[6.74,11.0],label:'Zamfara (« bandits »)',color:R,r:4,dx:7,dy:4},
    {at:[8.89,9.9],label:'Plateau (violences intercommunautaires)',color:R,r:4,dx:7,dy:12},
    {at:[7.0,4.82],label:'Port Harcourt (pétrole du delta)',color:O,r:4.5,dx:7,dy:14},
    {at:[6.25,4.6],label:'Oloibiri (1er puits, 1956)',color:O,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[7.49,6.45],label:'Enugu (ex-capitale du Biafra)',color:Y,r:4,dx:7,dy:-4},
    {at:[14.2,13.2],label:'Lac Tchad',color:B,r:0.01,dx:0,dy:0,anchor:'end'},
    {at:[9.5,11.3],label:'NORD : majorité musulmane',color:PU,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[5.3,7.6],label:'SUD : majorité chrétienne',color:Y,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.1, lpos:'tl', legend:[{text:'Delta du Niger (pétrole)',color:O},{text:'Foyers d\'insécurité',color:R},{text:'Infrastructures et mémoire du Biafra',color:Y}]});

const ECO=['566','288','384','686','324','694','430','270','624','132','204','768'];
map({ name:'ng-afrique', res:'50m', w:1000, h:680, bbox:[-18,1,25,24], title:'Le Nigeria et l\'Afrique de l\'Ouest (2026)', k:1.25,
  fills:[{ids:ECO,color:B,op:0.4},{ids:['566'],color:G,op:0.75},{ids:['466','854','562'],color:R,op:0.45},{ids:['148','120'],color:Y,op:0.3}],
  markers:[
    {at:[7.49,9.06],label:'Abuja (siège de la CEDEAO)',color:W,r:5,dx:7,dy:4},
    {at:[2.43,6.37],label:'Cotonou (putsch déjoué, déc. 2025)',color:Y,r:4,dx:-7,dy:16,anchor:'end'},
    {at:[2.11,13.51],label:'Niamey (putsch de 2023)',color:R,r:4,dx:7,dy:-6},
    {at:[-8.0,12.64],label:'Bamako',color:R,r:4,dx:7,dy:4},
    {at:[-1.52,12.37],label:'Ouagadougou',color:R,r:4,dx:7,dy:12},
    {at:[14.0,13.0],label:'Bassin du lac Tchad',color:R,r:4,dx:7,dy:-4},
    {at:[5.5,2.6],label:'Golfe de Guinée (piraterie, pétrole)',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Nigeria',color:G},{text:'États membres de la CEDEAO',color:B},{text:'Alliance des États du Sahel (sortis en 2025)',color:R},{text:'Cameroun et Tchad (lac Tchad)',color:Y}]});
}
if (set === 'afriquedusud') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'za-carte', res:'50m', w:1000, h:780, bbox:[15.5,-35.2,35.5,-21.8], title:'L\'Afrique du Sud : richesses minières et héritages de l\'apartheid', k:1.25,
  fills:[{ids:['710'],color:G,op:0.4},{ids:['426','748'],color:PU,op:0.5},{ids:['516','072','716','508'],color:GR,op:0.3}],
  markers:[
    {at:[28.19,-25.75],label:'Pretoria (capitale administrative)',color:W,r:4.5,dx:7,dy:-6},
    {at:[28.05,-26.2],label:'Johannesburg, Witwatersrand (or)',color:O,r:5,dx:-9,dy:14,anchor:'end'},
    {at:[27.86,-26.27],label:'',color:R,r:0.01},
    {at:[18.42,-33.92],label:'Le Cap (capitale parlementaire)',color:W,r:4.5,dx:7,dy:4},
    {at:[18.37,-33.81],label:'Robben Island',color:R,r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[31.02,-29.86],label:'Durban (1er port d\'Afrique australe)',color:B,r:4.5,dx:-7,dy:18,anchor:'end'},
    {at:[32.04,-28.78],label:'Richards Bay (charbon)',color:B,r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[27.5,-24.8],label:'Complexe du Bushveld (platine)',color:O,r:4.5,dx:-7,dy:-4,anchor:'end'},
    {at:[29.5,-26.3],label:'Mpumalanga (charbon, Eskom)',color:O,r:4,dx:7,dy:16},
    {at:[27.87,-26.67],label:'Sharpeville (1960)',color:R,r:3.5,dx:7,dy:12},
    {at:[27.86,-26.26],label:'Soweto (1976)',color:R,r:3.5,dx:-7,dy:28,anchor:'end'},
    {at:[24.76,-28.74],label:'Kimberley (diamants)',color:O,r:4,dx:7,dy:4},
    {at:[27.45,-25.65],label:'Marikana (2012)',color:R,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[18.43,-33.68],label:'Koeberg (nucléaire)',color:Y,r:3.5,dx:7,dy:-6},
    {at:[25.6,-33.96],label:'Port Elizabeth (Gqeberha)',color:W,r:3.5,dx:7,dy:12},
    {at:[28.2,-29.6],label:'Lesotho',color:PU,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.1, lpos:'tl', legend:[{text:'Afrique du Sud',color:G},{text:'Mines et énergie',color:O},{text:'Lieux de mémoire de l\'apartheid',color:R},{text:'Ports',color:B},{text:'Lesotho et Eswatini (enclavés)',color:PU}]});

const SADC=['710','516','072','716','508','894','454','834','180','024','426','748','450','480','690','174'];
map({ name:'za-afrique', res:'50m', w:1000, h:900, bbox:[10,-36,52,0], title:'L\'Afrique du Sud et l\'Afrique australe (2026)', k:1.3,
  fills:[{ids:SADC,color:B,op:0.35},{ids:['710'],color:G,op:0.75},{ids:['180'],color:R,op:0.4},{ids:['508'],color:O,op:0.45},{ids:['716'],color:Y,op:0.4}],
  markers:[
    {at:[29.22,-1.68],label:'Goma (M23 ; soldats sud-africains tués, 2025)',color:R,r:4.5,dx:7,dy:12},
    {at:[40.5,-12.3],label:'Cabo Delgado (djihadistes, GNL)',color:O,r:4.5,dx:7,dy:4},
    {at:[31.05,-17.83],label:'Harare',color:Y,r:4,dx:7,dy:4},
    {at:[25.9,-24.65],label:'Gaborone (siège de la SADC)',color:B,r:4,dx:-7,dy:4,anchor:'end'},
    {at:[28.19,-25.75],label:'Pretoria',color:W,r:4.5,dx:7,dy:6},
    {at:[28.5,-29.4],label:'Lesotho (eau pour Gauteng)',color:B,r:3.5,dx:7,dy:12},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Afrique du Sud',color:G},{text:'États membres de la SADC',color:B},{text:'RD Congo (guerre à l\'Est)',color:R},{text:'Mozambique (Cabo Delgado)',color:O},{text:'Zimbabwe (migrations)',color:Y}]});
}
if (set === 'ethiopie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'et-carte', res:'50m', w:1000, h:820, bbox:[32.5,3.0,48.5,15.5], title:'L\'Éthiopie : un empire des hauts plateaux, une fédération fracturée', k:1.25,
  fills:[{ids:['231'],color:G,op:0.35},{ids:['232'],color:R,op:0.35},{ids:['262','706','Somaliland'],color:GR,op:0.3}],
  markers:[
    {at:[38.74,9.03],label:'Addis-Abeba (siège de l\'Union africaine)',color:W,r:5,dx:7,dy:4},
    {at:[39.47,13.5],label:'Mekele (prise par l\'armée, oct. 2026)',color:R,r:4.5,dx:7,dy:4},
    {at:[38.72,14.12],label:'Axoum',color:Y,r:3.5,dx:-7,dy:-4,anchor:'end'},
    {at:[39.06,12.03],label:'Lalibela',color:Y,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[37.47,12.6],label:'Gondar',color:Y,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[37.39,11.59],label:'Bahir Dar, lac Tana',color:B,r:4,dx:7,dy:-6},
    {at:[35.09,11.21],label:'GERD (grand barrage de la Renaissance)',color:B,r:5,dx:8,dy:36},
    {at:[38.9,7.5],label:'OROMIA (OLA)',color:PU,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[38.4,11.0],label:'AMHARA (Fano)',color:O,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[38.4,13.25],label:'TIGRAY',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[42.5,6.8],label:'SOMALI (Ogaden)',color:PU,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[40.8,11.8],label:'AFAR',color:O,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[42.75,13.0],label:'Assab',color:R,r:4,dx:7,dy:-4},
    {at:[38.93,15.33],label:'Asmara',color:R,r:4,dx:7,dy:4},
    {at:[43.15,11.59],label:'Djibouti (95 % du commerce éthiopien)',color:W,r:4.5,dx:7,dy:4},
    {at:[45.01,10.44],label:'Berbera (Somaliland)',color:W,r:4,dx:7,dy:4},
    {at:[41.86,9.59],label:'Dire Dawa',color:W,r:3.5,dx:7,dy:4},
    {at:[36.0,14.6],label:'Badmé, Humera',color:R,r:3.5,dx:-7,dy:-4,anchor:'end'},
  ],
  lines:[{coords:[[38.74,9.03],[41.86,9.59],[43.15,11.59]],color:Y,width:2.2,dash:'6 4',label:'Chemin de fer Addis-Djibouti',labelAt:0.35,fs:13}],
  lk:1.1, lpos:'bl', legend:[{text:'Éthiopie',color:G},{text:'Érythrée (rupture diplomatique, oct. 2026)',color:R},{text:'Djibouti, Somaliland, Somalie',color:GR},{text:'Patrimoine de l\'empire',color:Y},{text:'Nil Bleu et barrage',color:B}]});

map({ name:'et-corne', res:'50m', w:1000, h:860, bbox:[22,-3,55,32], title:'La Corne de l\'Afrique, du Nil à la mer Rouge (2026)', k:1.25,
  fills:[{ids:['231'],color:G,op:0.7},{ids:['818','232','729'],color:R,op:0.4},{ids:['706'],color:R,op:0.25},{ids:['Somaliland'],color:Y,op:0.45},{ids:['784','682'],color:O,op:0.3},{ids:['262','404','728'],color:B,op:0.3}],
  lines:[{coords:[[35.09,11.21],[33.0,15.6],[32.5,19.0],[32.9,24.0],[31.2,30.0]],color:B,width:2.4,arrow:true,label:'Nil Bleu puis Nil',labelAt:0.55,fs:13}],
  markers:[
    {at:[35.09,11.21],label:'GERD (inauguré en 2025)',color:B,r:5,dx:-7,dy:16,anchor:'end'},
    {at:[31.23,30.04],label:'Le Caire',color:W,r:4.5,dx:7,dy:4},
    {at:[32.53,15.59],label:'Khartoum',color:W,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[38.74,9.03],label:'Addis-Abeba',color:W,r:5,dx:7,dy:4},
    {at:[43.15,11.59],label:'Djibouti (bases étrangères)',color:W,r:4,dx:7,dy:14},
    {at:[45.01,10.44],label:'Berbera',color:Y,r:4,dx:7,dy:20},
    {at:[42.75,13.0],label:'Assab',color:R,r:4,dx:7,dy:-6},
    {at:[45.34,2.04],label:'Mogadiscio',color:W,r:4,dx:7,dy:4},
    {at:[43.4,12.6],label:'Bab el-Mandeb',color:B,r:0.01,dx:12,dy:0},
    {at:[38.5,20.5],label:'Mer Rouge',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'Éthiopie (sans accès à la mer depuis 1993)',color:G},{text:'Axe Égypte, Érythrée, Soudan, Somalie',color:R},{text:'Somaliland (reconnu par Israël, 2025)',color:Y},{text:'Émirats et Arabie saoudite',color:O},{text:'Djibouti, Kenya, Soudan du Sud',color:B}]});
}
if (set === 'maghreb') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'mg-carte', res:'50m', w:1000, h:760, bbox:[-18,16.8,26,38.5], title:'Le Maghreb : cinq États, un désert et une rivalité', k:1.25,
  fills:[{ids:['504'],color:R,op:0.4},{ids:['012'],color:G,op:0.4},{ids:['788'],color:Y,op:0.45},{ids:['434'],color:O,op:0.35},{ids:['478'],color:PU,op:0.35},{ids:['732'],color:GR,op:0.95}],
  polys:[{coords:[[-17.05,21.33],[-20,21.33],[-20,27.67],[-13.17,27.67],[-8.67,27.67],[-8.67,26.0],[-12.0,26.0],[-12.0,23.45],[-13.1,22.8],[-13.0,21.33],[-17.05,21.33]],color:GR,op:0.95}],
  lines:[
    {coords:[[3.0,33.0],[-1.0,34.9],[-5.9,35.9],[-6.0,37.0]],color:B,width:2,dash:'5 4',label:'Gazoduc Maghreb-Europe (fermé en 2021)',labelAt:0.25,fs:12},
    {coords:[[-1.3,35.3],[-1.9,36.9]],color:B,width:2.4,label:'',labelAt:0.5,fs:12},
    {coords:[[6.0,31.5],[9.5,34.5],[11.0,37.0],[12.6,37.6]],color:B,width:2.4,label:'Transmed vers l\'Italie',labelAt:0.55,fs:12},
  ],
  markers:[
    {at:[-6.84,34.02],label:'Rabat',color:W,r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[-5.5,35.88],label:'Tanger Med',color:W,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[3.06,36.75],label:'Alger',color:W,r:4.5,dx:7,dy:-6},
    {at:[10.18,36.8],label:'Tunis',color:W,r:4.5,dx:7,dy:-4},
    {at:[13.19,32.89],label:'Tripoli (Dbeibah)',color:W,r:4.5,dx:7,dy:4},
    {at:[20.07,32.12],label:'Benghazi (Haftar)',color:W,r:4.5,dx:7,dy:4},
    {at:[22.64,32.77],label:'Derna (inondations 2023)',color:R,r:3.5,dx:-7,dy:-8,anchor:'end'},
    {at:[-15.98,18.08],label:'Nouakchott',color:W,r:4.5,dx:7,dy:4},
    {at:[-8.15,27.67],label:'Tindouf (camps sahraouis)',color:G,r:4,dx:7,dy:4},
    {at:[6.07,31.68],label:'Hassi Messaoud',color:O,r:3.5,dx:7,dy:12},
    {at:[3.27,32.93],label:'Hassi R\'Mel (gaz)',color:O,r:3.5,dx:7,dy:4},
    {at:[-13.2,27.15],label:'Laâyoune',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[-1.2,32.4],label:'Frontière fermée depuis 1994',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'Maroc',color:R},{text:'Algérie',color:G},{text:'Tunisie',color:Y},{text:'Libye',color:O},{text:'Mauritanie',color:PU},{text:'Sahara occidental (statut disputé)',color:GR},{text:'Gazoducs',color:B}]});

map({ name:'mg-sahara', res:'50m', w:900, h:860, bbox:[-18.5,20.3,-4,30.5], title:'Le Sahara occidental : le mur, les camps et la mer', k:1.25,
  polys:[{coords:[[-17.05,21.33],[-20,21.33],[-20,27.67],[-13.17,27.67],[-8.67,27.67],[-8.67,26.0],[-12.0,26.0],[-12.0,23.45],[-13.1,22.8],[-13.0,21.33],[-17.05,21.33]],color:R,op:0.3}],
  fills:[{ids:['012'],color:G,op:0.3},{ids:['478'],color:PU,op:0.3}],
  lines:[{coords:[[-8.67,27.9],[-9.6,27.3],[-10.5,26.6],[-11.3,26.0],[-11.9,25.3],[-12.5,24.3],[-13.0,23.1],[-13.6,22.1],[-15.5,21.4],[-16.95,21.35]],color:Y,width:3,dash:'7 4',label:'Mur des sables (tracé approximatif)',labelAt:0.45,fs:13}],
  markers:[
    {at:[-13.2,27.15],label:'Laâyoune (principale ville)',color:W,r:4.5,dx:-7,dy:-6,anchor:'end'},
    {at:[-15.94,23.7],label:'Dakhla (port atlantique en construction)',color:W,r:4.5,dx:7,dy:4},
    {at:[-12.97,26.13],label:'Boucraa (phosphates)',color:O,r:4,dx:7,dy:4},
    {at:[-16.95,21.35],label:'Guerguerat (crise de 2020)',color:R,r:4.5,dx:7,dy:16},
    {at:[-8.15,27.67],label:'Tindouf (camps de réfugiés, Polisario)',color:G,r:4.5,dx:-7,dy:-10,anchor:'end'},
    {at:[-9.3,26.75],label:'Zone tenue par le Polisario',color:G,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-14.2,25.6],label:'Zone administrée par le Maroc',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-17.04,20.93],label:'Nouadhibou',color:PU,r:3.5,dx:7,dy:10},
    {at:[-7.5,30.2],label:'MAROC',color:W,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'Sahara occidental',color:R},{text:'Algérie',color:G},{text:'Mauritanie',color:PU},{text:'Mur de défense marocain',color:Y}]});
}
if (set === 'sahel') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'sh-carte', res:'50m', w:1000, h:700, bbox:[-17.5,8,24.5,25], title:'Le Sahel central : juntes, djihadistes et rébellions (2026)', k:1.25,
  fills:[{ids:['466','854','562'],color:R,op:0.4},{ids:['148'],color:O,op:0.35},{ids:['478'],color:PU,op:0.3},{ids:['204','768','288','384','566'],color:Y,op:0.25}],
  polys:[{coords:[[-2.5,13.0],[-0.5,16.5],[2.5,16.0],[3.5,14.0],[1.5,12.0],[-1.0,12.0],[-2.5,13.0]],color:R,op:0.35}],
  markers:[
    {at:[-8.0,12.64],label:'Bamako (blocus du JNIM)',color:W,r:5,dx:-7,dy:16,anchor:'end'},
    {at:[-8.18,12.87],label:'Kati (ministre tué, avril 2026)',color:R,r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[1.41,18.44],label:'Kidal (perdue puis reprise, 2026)',color:R,r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[-0.04,16.27],label:'Gao',color:W,r:4,dx:-7,dy:-4,anchor:'end'},
    {at:[-3.0,16.77],label:'Tombouctou',color:W,r:4,dx:-7,dy:-4,anchor:'end'},
    {at:[2.4,15.9],label:'Ménaka (État islamique)',color:R,r:4,dx:7,dy:4},
    {at:[-4.2,14.5],label:'Mopti, Sévaré',color:W,r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[-1.53,12.37],label:'Ouagadougou',color:W,r:4.5,dx:-7,dy:14,anchor:'end'},
    {at:[-1.63,14.1],label:'Djibo (assiégée)',color:R,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[2.11,13.51],label:'Niamey (aéroport attaqué, 2026)',color:W,r:4.5,dx:7,dy:12},
    {at:[7.4,18.74],label:'Arlit (uranium)',color:Y,r:4,dx:7,dy:4},
    {at:[7.99,16.97],label:'Agadez',color:W,r:4,dx:7,dy:4},
    {at:[15.04,12.11],label:'N\'Djamena',color:W,r:4.5,dx:7,dy:12},
    {at:[14.2,13.2],label:'Lac Tchad (Boko Haram, ISWAP)',color:R,r:4,dx:7,dy:-6},
    {at:[0.6,15.1],label:'Liptako-Gourma',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'Alliance des États du Sahel (Mali, Burkina, Niger)',color:R},{text:'Tchad',color:O},{text:'Mauritanie',color:PU},{text:'États côtiers menacés',color:Y},{text:'Zone des « trois frontières »',color:R}]});

map({ name:'sh-puissances', res:'50m', w:1000, h:700, bbox:[-17.5,4,24.5,25], title:'Le Sahel, des soldats français aux mercenaires russes', k:1.25,
  fills:[{ids:['466','854','562'],color:R,op:0.45},{ids:['148','686','384'],color:B,op:0.35},{ids:['478','204','768','288','566','324','694','430','270','624','120','140','012','434'],color:GR,op:0.15}],
  markers:[
    {at:[-8.0,12.64],label:'Mali : départ français août 2022, Wagner puis Africa Corps',color:R,r:5,dx:7,dy:-10},
    {at:[-1.53,12.37],label:'Burkina : départ français février 2023',color:R,r:4.5,dx:7,dy:20},
    {at:[2.11,13.51],label:'Niamey : départ français déc. 2023, Africa Corps',color:R,r:4.5,dx:7,dy:-8},
    {at:[7.99,16.97],label:'Agadez : base américaine quittée en août 2024',color:Y,r:4.5,dx:7,dy:4},
    {at:[15.04,12.11],label:'N\'Djamena : départ français janvier 2025',color:B,r:4.5,dx:0,dy:24,anchor:'middle'},
    {at:[-17.45,14.69],label:'Dakar : bases françaises rendues en 2025',color:B,r:4.5,dx:7,dy:-8},
    {at:[-4.0,5.33],label:'Abidjan : base rendue en 2025',color:B,r:4.5,dx:7,dy:4},
    {at:[2.42,6.37],label:'Bénin : attaques du JNIM au nord',color:GR,r:4,dx:7,dy:4},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'AES : partenariat avec la Russie',color:R},{text:'Anciens pays hôtes des bases françaises',color:B},{text:'Autres États',color:GR}]});
}
if (set === 'corne') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'cr-somalie', res:'50m', w:900, h:900, bbox:[40,-2,52,12.5], title:'La Somalie : un État fédéral fragmenté (2026)', k:1.25,
  fills:[{ids:['706'],color:G,op:0.35},{ids:['Somaliland'],color:Y,op:0.45},{ids:['231'],color:GR,op:0.2},{ids:['404'],color:GR,op:0.2},{ids:['262'],color:B,op:0.35}],
  polys:[{coords:[[42.0,3.8],[45.5,5.5],[46.5,3.5],[45.0,1.6],[42.8,0.2],[41.6,1.2],[42.0,3.8]],color:R,op:0.35}],
  markers:[
    {at:[45.34,2.04],label:'Mogadiscio (capitale fédérale)',color:W,r:5,dx:7,dy:4},
    {at:[44.06,9.56],label:'Hargeisa (Somaliland)',color:Y,r:4.5,dx:-7,dy:-6,anchor:'end'},
    {at:[45.01,10.44],label:'Berbera (port émirati, base israélienne)',color:Y,r:4.5,dx:7,dy:-6},
    {at:[49.18,11.28],label:'Bosaso (Puntland)',color:W,r:4,dx:-7,dy:16,anchor:'end'},
    {at:[47.36,8.48],label:'Las Anod (disputée)',color:R,r:4,dx:7,dy:4},
    {at:[49.82,7.98],label:'Eyl',color:O,r:3.5,dx:7,dy:4},
    {at:[47.9,6.24],label:'Garacad (piraterie)',color:O,r:3.5,dx:7,dy:4},
    {at:[42.55,-0.36],label:'Kismayo (Jubaland)',color:W,r:4,dx:7,dy:4},
    {at:[43.65,3.12],label:'Baidoa',color:W,r:3.5,dx:-7,dy:-4,anchor:'end'},
    {at:[43.15,11.59],label:'Djibouti',color:B,r:4.5,dx:-7,dy:-6,anchor:'end'},
    {at:[48.5,9.6],label:'PUNTLAND',color:W,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[43.9,2.9],label:'Zones du Shebab',color:R,r:0.01,dx:0,dy:22,anchor:'middle'},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'Somalie fédérale',color:G},{text:'Somaliland (indépendance proclamée en 1991)',color:Y},{text:'Principales zones d\'influence du Shebab (approximatif)',color:R},{text:'Foyers de piraterie',color:O}]});

map({ name:'cr-bases', res:'50m', w:1000, h:860, bbox:[30,-3,58,30], title:'La mer Rouge et la Corne, carrefour des bases étrangères', k:1.25,
  fills:[{ids:['262'],color:B,op:0.6},{ids:['Somaliland'],color:Y,op:0.4},{ids:['706','231','232','729','728','404'],color:GR,op:0.2},{ids:['887'],color:R,op:0.3},{ids:['682','784'],color:O,op:0.25},{ids:['818'],color:GR,op:0.2}],
  markers:[
    {at:[43.15,11.59],label:'Djibouti : bases française, américaine, chinoise, japonaise, italienne',color:B,r:5,dx:7,dy:22},
    {at:[45.01,10.44],label:'Berbera : Émirats, Israël',color:Y,r:4.5,dx:7,dy:22},
    {at:[42.75,13.0],label:'Assab : ancienne base émiratie',color:R,r:4,dx:-7,dy:-8,anchor:'end'},
    {at:[37.22,19.61],label:'Port-Soudan : projet de base russe',color:R,r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[37.33,19.11],label:'Suakin : concession turque',color:O,r:3.5,dx:-7,dy:16,anchor:'end'},
    {at:[45.34,2.04],label:'Mogadiscio : base turque Turksom',color:O,r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[49.18,11.28],label:'Bosaso : Émirats',color:O,r:4,dx:7,dy:-6},
    {at:[42.95,14.8],label:'Hodeïda (Houthis)',color:R,r:4,dx:7,dy:4},
    {at:[39.17,21.49],label:'Djeddah',color:W,r:4,dx:7,dy:4},
    {at:[32.55,29.97],label:'Suez',color:W,r:4,dx:7,dy:4},
        {at:[38.0,22.5],label:'Mer Rouge',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[52.5,13.9],label:'Golfe d\'Aden',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'Djibouti',color:B},{text:'Somaliland',color:Y},{text:'Yémen (Houthis au nord)',color:R},{text:'Arabie saoudite et Émirats',color:O}]});
}
if (set === 'asean') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'as-carte', res:'50m', w:1000, h:820, bbox:[91,-11.5,142,28.5], title:'L\'ASEAN : onze États, de la fondation (1967) à l\'élargissement (2025)', k:1.25,
  fills:[{ids:['360','458','608','702','764'],color:G,op:0.45},{ids:['096'],color:B,op:0.5},{ids:['704','418','104','116'],color:Y,op:0.45},{ids:['626'],color:PU,op:0.6},{ids:['156','356'],color:GR,op:0.15}],
  markers:[
    {at:[106.85,-6.2],label:'Jakarta (secrétariat de l\'ASEAN)',color:W,r:5,dx:7,dy:-10},
    {at:[100.5,13.75],label:'Bangkok (déclaration de 1967)',color:W,r:4.5,dx:7,dy:16},
    {at:[103.82,1.35],label:'Singapour',color:W,r:4.5,dx:7,dy:4},
    {at:[101.69,3.14],label:'Kuala Lumpur',color:W,r:4,dx:-7,dy:4,anchor:'end'},
    {at:[120.98,14.6],label:'Manille (présidence 2026)',color:W,r:4.5,dx:7,dy:4},
    {at:[105.85,21.03],label:'Hanoï',color:W,r:4,dx:7,dy:-4},
    {at:[96.13,19.75],label:'Naypyidaw',color:W,r:4,dx:7,dy:4},
    {at:[104.92,11.56],label:'Phnom Penh',color:W,r:4,dx:-7,dy:12,anchor:'end'},
    {at:[102.6,17.97],label:'Vientiane',color:W,r:3.5,dx:7,dy:-4},
    {at:[114.94,4.89],label:'Bandar Seri Begawan',color:W,r:3.5,dx:7,dy:-4},
    {at:[125.57,-8.56],label:'Dili (11e membre, 2025)',color:PU,r:4.5,dx:7,dy:12},
    {at:[101.5,2.5],label:'Détroit de Malacca',color:B,r:0.01,dx:-14,dy:28,anchor:'end'},
    {at:[115.0,16.0],label:'Mer de Chine méridionale',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Membres fondateurs (1967)',color:G},{text:'Brunei (1984)',color:B},{text:'Vietnam (1995), Laos et Birmanie (1997), Cambodge (1999)',color:Y},{text:'Timor oriental (2025)',color:PU}]});

map({ name:'as-conflits', res:'50m', w:1000, h:820, bbox:[91,-1,128,28.5], title:'Conflits et tensions en Asie du Sud-Est (2026)', k:1.25,
  fills:[{ids:['104'],color:R,op:0.4},{ids:['764','116'],color:O,op:0.35},{ids:['608','704'],color:Y,op:0.3},{ids:['458','360','702','096','418'],color:GR,op:0.2},{ids:['156'],color:GR,op:0.12}],
  lines:[{coords:[[109.0,17.5],[109.5,15.5],[110.0,12.0],[109.0,8.0],[110.5,6.0],[112.0,4.0],[114.5,4.5],[116.0,7.5],[117.5,8.5],[118.5,10.5],[119.0,13.0],[119.5,15.5],[120.0,18.5],[121.5,20.5]],color:R,width:2.2,dash:'6 4',label:'« Ligne en neuf traits » (approximative)',labelAt:[109.6,9.5],fs:12}],
  markers:[
    {at:[96.2,25.8],label:'BIRMANIE : guerre civile depuis 2021',color:W,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[93.5,20.5],label:'Rakhine (Armée d\'Arakan, Rohingyas)',color:R,r:4,dx:7,dy:18},
    {at:[97.4,23.5],label:'Lashio (prise en 2024, rendue en 2025)',color:R,r:3.5,dx:7,dy:-4},
    {at:[95.97,21.97],label:'Mandalay (séisme de 2025)',color:Y,r:4,dx:7,dy:4},
    {at:[104.68,14.39],label:'Preah Vihear (guerre frontalière, 2025)',color:O,r:4.5,dx:7,dy:-6},
    {at:[116.1,10.9],label:'Spratleys',color:R,r:4,dx:7,dy:4},
    {at:[112.0,16.5],label:'Paracels',color:R,r:4,dx:7,dy:4},
    {at:[117.75,15.15],label:'Scarborough',color:R,r:4,dx:7,dy:-4},
    {at:[115.53,9.73],label:'Second Thomas Shoal',color:Y,r:3.5,dx:7,dy:12},
    {at:[124.5,7.2],label:'Mindanao (Bangsamoro)',color:O,r:4,dx:-7,dy:18,anchor:'end'},
    {at:[101.3,6.5],label:'Sud de la Thaïlande (insurrection malaise)',color:O,r:3.5,dx:7,dy:14},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Birmanie (guerre civile)',color:R},{text:'Thaïlande et Cambodge (conflit frontalier)',color:O},{text:'Philippines et Vietnam (face à la Chine en mer)',color:Y},{text:'Revendications chinoises',color:R}]});
}
if (set === 'med') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'me-carte', res:'50m', w:1100, h:660, bbox:[-7,29.5,37.5,46.5], title:'La Méditerranée : une mer, trois continents, des fractures (2026)', k:1.2,
  fills:[{ids:['724','250','380','470','705','191','070','499','008','300','196'],color:B,op:0.35},{ids:['504','012','788','434','818'],color:O,op:0.3},{ids:['376','275','422','760','792'],color:Y,op:0.3}],
  lines:[
    {coords:[[13.2,32.9],[12.6,35.5]],color:R,width:2.4,arrow:true},
    {coords:[[11.0,33.2],[12.4,35.4]],color:R,width:2.4,arrow:true},
    {coords:[[22.0,32.8],[24.0,34.9]],color:R,width:2.4,arrow:true},
    {coords:[[-2.0,35.3],[-3.0,36.6]],color:R,width:2.0,arrow:true},
    {coords:[[27.0,38.6],[26.2,39.0]],color:R,width:2.0,arrow:true},
  ],
  labels:[{at:[18.0,34.0],text:'MER MÉDITERRANÉE',fs:14},{at:[25.0,36.2],text:'Mer Égée',fs:11},{at:[16.5,42.3],text:'Adriatique',fs:10},{at:[3.5,39.8],text:'Baléares',fs:10}],
  markers:[
    {at:[-5.6,36.0],label:'Gibraltar',color:B,r:4.5,dx:4,dy:16},
    {at:[32.55,30.6],label:'Canal de Suez',color:B,r:4.5,dx:-7,dy:16,anchor:'end'},
    {at:[29.0,41.1],label:'Bosphore',color:B,r:4.5,dx:7,dy:-4},
    {at:[12.6,35.5],label:'Lampedusa',color:R,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[24.9,35.2],label:'Crète',color:R,r:0.01,dx:0,dy:-14,anchor:'middle'},
    {at:[13.19,32.89],label:'Tripoli',color:W,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[20.07,32.12],label:'Benghazi',color:W,r:3.5,dx:7,dy:14},
    {at:[2.35,41.39],label:'Barcelone (processus, 1995)',color:W,r:4,dx:7,dy:-4},
    {at:[5.37,43.3],label:'Marseille',color:W,r:3.5,dx:7,dy:-4},
    {at:[14.5,35.9],label:'Malte',color:W,r:3.5,dx:7,dy:4},
    {at:[35.95,35.0],label:'Tartous (base russe)',color:PU,r:4.5,dx:-7,dy:-14,anchor:'end'},
    {at:[14.25,40.83],label:'Naples (VIe flotte US)',color:B,r:4,dx:7,dy:4},
    {at:[33.0,35.0],label:'Chypre (divisée)',color:Y,r:0.01,dx:-10,dy:24,anchor:'middle'},
  ],
  lk:1.0, lpos:'tl', legend:[{text:'Rive nord (UE et Balkans)',color:B},{text:'Rive sud (Maghreb, Libye, Égypte)',color:O},{text:'Rive est (Levant, Turquie)',color:Y},{text:'Routes migratoires principales',color:R}]});

map({ name:'me-est', res:'50m', w:1000, h:720, bbox:[22,30.5,36.5,38.5], title:'Méditerranée orientale : gaz, frontières maritimes et câbles (2026)', k:1.2,
  fills:[{ids:['300'],color:B,op:0.35},{ids:['792'],color:R,op:0.3},{ids:['196'],color:B,op:0.5},{ids:['376'],color:G,op:0.45},{ids:['818','434'],color:O,op:0.3},{ids:['422','760','275'],color:GR,op:0.25}],
  polys:[{coords:[[32.27,35.1],[32.7,35.2],[33.4,35.4],[34.6,35.7],[33.9,35.25],[33.9,35.08],[33.0,35.1],[32.27,35.1]],color:R,op:0.45}],
  lines:[
    {coords:[[28.5,36.6],[27.3,34.6],[26.0,33.2],[24.0,32.5]],color:R,width:2.2,dash:'6 4',label:'Mémorandum turco-libyen (2019)',labelAt:[24.6,33.4],fs:11},
    {coords:[[23.8,35.5],[26.5,34.6],[29.5,34.0],[32.5,34.7],[34.6,32.2]],color:Y,width:2.2,dash:'2 4',label:'GSI (câble Crète-Chypre-Israël, en suspens)',labelAt:[25.2,33.85],fs:11},
  ],
  markers:[
    {at:[33.6,32.95],label:'Léviathan',color:G,r:5,dx:-7,dy:16,anchor:'end'},
    {at:[34.1,33.1],label:'Tamar',color:G,r:4,dx:7,dy:4},
    {at:[32.35,32.95],label:'Zohr (Égypte)',color:O,r:5,dx:-7,dy:4,anchor:'end'},
    {at:[33.75,33.45],label:'Aphrodite (Chypre)',color:B,r:4.5,dx:7,dy:4},
    {at:[32.6,34.2],label:'Kronos et Calypso',color:B,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[29.59,36.15],label:'Kastellorizo',color:B,r:4,dx:7,dy:14},
    {at:[29.9,31.2],label:'Damiette / Idku (GNL)',color:O,r:4,dx:-7,dy:16,anchor:'end'},
    {at:[29.4,35.75],label:'Parc marin turc (2026)',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Grèce et Chypre (UE)',color:B},{text:'Turquie et « RTCN »',color:R},{text:'Israël',color:G},{text:'Égypte et Libye',color:O}]});
}
if (set === 'oceanie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
const PJ = () => d3.geoMercator().rotate([-175,0]);
const FIT = {type:'MultiPoint',coordinates:[[128,-47],[-134,26]]};
map({ name:'oc-carte', res:'50m', w:1000, h:700, proj:PJ(), fit:FIT, title:'L\'Océanie : Mélanésie, Micronésie, Polynésie', k:1.2,
  fills:[{ids:['036','554'],color:B,op:0.35},{ids:['598','090','548','242','540'],color:G,op:0.5},{ids:['585','583','584','296','520','316','580'],color:Y,op:0.6},{ids:['882','776','258','184','570','876','016'],color:O,op:0.6}],
  labels:[{at:[158,-14],text:'MÉLANÉSIE',fs:14},{at:[156,9],text:'MICRONÉSIE',fs:14},{at:[-160,-8],text:'POLYNÉSIE',fs:14},{at:[-150,-38],text:'OCÉAN PACIFIQUE',fs:13}],
  markers:[
    {at:[166.45,-22.27],label:'Nouméa',color:W,r:4,dx:7,dy:12},
    {at:[159.95,-9.43],label:'Honiara',color:W,r:4,dx:7,dy:-4},
    {at:[147.18,-9.44],label:'Port Moresby',color:W,r:4,dx:-7,dy:12,anchor:'end'},
    {at:[155.5,-6.2],label:'Bougainville',color:R,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[178.44,-18.14],label:'Suva',color:W,r:4,dx:7,dy:12},
    {at:[179.2,-8.52],label:'Tuvalu',color:W,r:3.5,dx:7,dy:4},
    {at:[173.0,1.33],label:'Tarawa (Kiribati)',color:W,r:3.5,dx:7,dy:4},
    {at:[166.93,-0.52],label:'Nauru',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[165.4,11.6],label:'Bikini (essais américains)',color:R,r:4.5,dx:-7,dy:-6,anchor:'end'},
    {at:[144.8,13.45],label:'Guam (base américaine)',color:B,r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[-157.95,21.35],label:'Hawaï (commandement Indo-Pacifique)',color:B,r:4.5,dx:-7,dy:-8,anchor:'end'},
    {at:[-138.9,-21.83],label:'Moruroa (essais français)',color:R,r:4.5,dx:-7,dy:16,anchor:'end'},
    {at:[-149.57,-17.53],label:'Papeete',color:W,r:4,dx:7,dy:4},
    {at:[-159.78,-21.2],label:'Rarotonga (îles Cook)',color:W,r:3.5,dx:-7,dy:-8,anchor:'end'},
    {at:[-171.76,-13.83],label:'Apia',color:W,r:3.5,dx:7,dy:4},
    {at:[-175.2,-21.14],label:'Nuku\'alofa',color:W,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[134.48,7.5],label:'Palaos',color:W,r:3.5,dx:-7,dy:4,anchor:'end'},
    {at:[151.2,-33.87],label:'Sydney',color:W,r:3.5,dx:7,dy:4},
    {at:[174.78,-41.29],label:'Wellington',color:W,r:3.5,dx:7,dy:4},
  ],
  lk:1.0, lpos:'bl', legend:[{text:'Australie et Nouvelle-Zélande',color:B},{text:'Mélanésie',color:G},{text:'Micronésie',color:Y},{text:'Polynésie',color:O}]});

map({ name:'oc-rivalites', res:'50m', w:1000, h:700, proj:PJ(), fit:FIT, title:'Le Pacifique, entre Chine, États-Unis et Australie (2026)', k:1.2,
  fills:[{ids:['036','554'],color:B,op:0.35},{ids:['585','584'],color:Y,op:0.7},{ids:['090','296','520'],color:R,op:0.6},{ids:['583'],color:PU,op:0.6},{ids:['598'],color:G,op:0.5},{ids:['540','258','876'],color:GR,op:0.5}],
  markers:[
    {at:[159.95,-9.43],label:'Salomon : reconnaît Pékin (2019), pacte de sécurité (2022)',color:R,r:4.5,dx:7,dy:18},
    {at:[173.0,1.33],label:'Kiribati : reconnaît Pékin (2019)',color:R,r:4,dx:7,dy:4},
    {at:[166.93,-0.52],label:'Nauru : reconnaît Pékin (2024), traité avec l\'Australie',color:R,r:4,dx:-7,dy:-10,anchor:'end'},
    {at:[179.2,-8.52],label:'Tuvalu : Taïwan + union Falepili',color:Y,r:4,dx:7,dy:-8},
    {at:[134.48,7.5],label:'Palaos : Taïwan, accord de libre association',color:Y,r:4,dx:7,dy:-8},
    {at:[171.38,7.09],label:'Marshall : Taïwan, Kwajalein',color:Y,r:4,dx:7,dy:4},
    {at:[147.18,-9.44],label:'PNG : traité Pukpuk avec l\'Australie (2026)',color:G,r:4.5,dx:7,dy:36},
    {at:[147.15,-2.05],label:'Manus (Lombrum)',color:B,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[144.8,13.45],label:'Guam',color:B,r:4.5,dx:-7,dy:4,anchor:'end'},
    {at:[-159.78,-21.2],label:'Îles Cook : partenariat avec la Chine (2025)',color:O,r:4,dx:7,dy:4},
    {at:[166.45,-22.27],label:'Nouvelle-Calédonie (France)',color:GR,r:4,dx:7,dy:12},
    {at:[-149.57,-17.53],label:'Polynésie française',color:GR,r:4,dx:7,dy:4},
  ],
  lk:1.0, lpos:'bl', legend:[{text:'Reconnaissent Taïwan',color:Y},{text:'Passés à Pékin depuis 2019',color:R},{text:'Micronésie (libre association avec les États-Unis)',color:PU},{text:'Australie, Nouvelle-Zélande, PNG (Pukpuk)',color:B},{text:'Territoires français',color:GR}]});
}
if (set === 'antarctique') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8', PK='#ff8fd0';
const P = () => d3.geoAzimuthalEqualArea().rotate([0,90]).clipAngle(32);
map({ name:'ant-revendications', res:'50m', w:900, h:900, proj:P(), title:'L\'Antarctique : revendications gelées et bases (2026)', k:1.5,
  polys:[
    {coords:[[-20.0, -60], [-18.38, -60], [-16.77, -60], [-15.15, -60], [-13.54, -60], [-11.92, -60], [-10.31, -60], [-8.69, -60], [-7.07, -60], [-5.46, -60], [-3.84, -60], [-2.23, -60], [-0.61, -60], [1.0, -60], [2.62, -60], [4.24, -60], [5.85, -60], [7.47, -60], [9.08, -60], [10.7, -60], [12.31, -60], [13.93, -60], [15.55, -60], [17.16, -60], [18.78, -60], [20.39, -60], [22.01, -60], [23.63, -60], [25.24, -60], [26.86, -60], [28.47, -60], [30.09, -60], [31.7, -60], [33.32, -60], [34.94, -60], [36.55, -60], [38.17, -60], [39.78, -60], [41.4, -60], [43.01, -60], [44.63, -60], [44.63, -89.9], [-20, -89.9], [-20.0, -60]],color:G,op:0.55},
    {coords:[[44.63, -60], [46.92, -60], [49.21, -60], [51.5, -60], [53.78, -60], [56.07, -60], [58.36, -60], [60.65, -60], [62.94, -60], [65.23, -60], [67.52, -60], [69.81, -60], [72.09, -60], [74.38, -60], [76.67, -60], [78.96, -60], [81.25, -60], [83.54, -60], [85.83, -60], [88.12, -60], [90.4, -60], [92.69, -60], [94.98, -60], [97.27, -60], [99.56, -60], [101.85, -60], [104.14, -60], [106.43, -60], [108.72, -60], [111.0, -60], [113.29, -60], [115.58, -60], [117.87, -60], [120.16, -60], [122.45, -60], [124.74, -60], [127.02, -60], [129.31, -60], [131.6, -60], [133.89, -60], [136.18, -60], [136.18, -89.9], [44.63, -89.9], [44.63, -60]],color:Y,op:0.5},
    {coords:[[136.18, -60], [136.33, -60], [136.47, -60], [136.62, -60], [136.76, -60], [136.91, -60], [137.06, -60], [137.2, -60], [137.35, -60], [137.5, -60], [137.64, -60], [137.79, -60], [137.94, -60], [138.08, -60], [138.23, -60], [138.37, -60], [138.52, -60], [138.67, -60], [138.81, -60], [138.96, -60], [139.11, -60], [139.25, -60], [139.4, -60], [139.54, -60], [139.69, -60], [139.84, -60], [139.98, -60], [140.13, -60], [140.27, -60], [140.42, -60], [140.57, -60], [140.71, -60], [140.86, -60], [141.01, -60], [141.15, -60], [141.3, -60], [141.44, -60], [141.59, -60], [141.74, -60], [141.88, -60], [142.03, -60], [142.03, -89.9], [136.18, -89.9], [136.18, -60]],color:B,op:0.8},
    {coords:[[142.03, -60], [142.48, -60], [142.93, -60], [143.38, -60], [143.83, -60], [144.28, -60], [144.73, -60], [145.17, -60], [145.62, -60], [146.07, -60], [146.52, -60], [146.97, -60], [147.42, -60], [147.87, -60], [148.32, -60], [148.77, -60], [149.22, -60], [149.67, -60], [150.12, -60], [150.57, -60], [151.01, -60], [151.46, -60], [151.91, -60], [152.36, -60], [152.81, -60], [153.26, -60], [153.71, -60], [154.16, -60], [154.61, -60], [155.06, -60], [155.51, -60], [155.96, -60], [156.41, -60], [156.86, -60], [157.3, -60], [157.75, -60], [158.2, -60], [158.65, -60], [159.1, -60], [159.55, -60], [160.0, -60], [160, -89.9], [142.03, -89.9], [142.03, -60]],color:Y,op:0.5},
    {coords:[[160.0, -60], [161.25, -60], [162.5, -60], [163.75, -60], [165.0, -60], [166.25, -60], [167.5, -60], [168.75, -60], [170.0, -60], [171.25, -60], [172.5, -60], [173.75, -60], [175.0, -60], [176.25, -60], [177.5, -60], [178.75, -60], [-180.0, -60], [-178.75, -60], [-177.5, -60], [-176.25, -60], [-175.0, -60], [-173.75, -60], [-172.5, -60], [-171.25, -60], [-170.0, -60], [-168.75, -60], [-167.5, -60], [-166.25, -60], [-165.0, -60], [-163.75, -60], [-162.5, -60], [-161.25, -60], [-160.0, -60], [-158.75, -60], [-157.5, -60], [-156.25, -60], [-155.0, -60], [-153.75, -60], [-152.5, -60], [-151.25, -60], [-150.0, -60], [-150, -89.9], [160, -89.9], [160.0, -60]],color:PU,op:0.55},
    {coords:[[-90.0, -60], [-89.08, -60], [-88.15, -60], [-87.22, -60], [-86.3, -60], [-85.38, -60], [-84.45, -60], [-83.53, -60], [-82.6, -60], [-81.67, -60], [-80.75, -60], [-79.83, -60], [-78.9, -60], [-77.97, -60], [-77.05, -60], [-76.12, -60], [-75.2, -60], [-74.28, -60], [-73.35, -60], [-72.42, -60], [-71.5, -60], [-70.58, -60], [-69.65, -60], [-68.72, -60], [-67.8, -60], [-66.88, -60], [-65.95, -60], [-65.03, -60], [-64.1, -60], [-63.17, -60], [-62.25, -60], [-61.33, -60], [-60.4, -60], [-59.47, -60], [-58.55, -60], [-57.62, -60], [-56.7, -60], [-55.78, -60], [-54.85, -60], [-53.92, -60], [-53.0, -60], [-53, -89.9], [-90, -89.9], [-90.0, -60]],color:R,op:0.4},
    {coords:[[-74.0, -60], [-72.78, -60], [-71.55, -60], [-70.33, -60], [-69.1, -60], [-67.88, -60], [-66.65, -60], [-65.42, -60], [-64.2, -60], [-62.97, -60], [-61.75, -60], [-60.53, -60], [-59.3, -60], [-58.08, -60], [-56.85, -60], [-55.62, -60], [-54.4, -60], [-53.17, -60], [-51.95, -60], [-50.72, -60], [-49.5, -60], [-48.28, -60], [-47.05, -60], [-45.82, -60], [-44.6, -60], [-43.38, -60], [-42.15, -60], [-40.93, -60], [-39.7, -60], [-38.47, -60], [-37.25, -60], [-36.03, -60], [-34.8, -60], [-33.57, -60], [-32.35, -60], [-31.12, -60], [-29.9, -60], [-28.68, -60], [-27.45, -60], [-26.22, -60], [-25.0, -60], [-25, -89.9], [-74, -89.9], [-74.0, -60]],color:O,op:0.4},
    {coords:[[-80.0, -60], [-78.5, -60], [-77.0, -60], [-75.5, -60], [-74.0, -60], [-72.5, -60], [-71.0, -60], [-69.5, -60], [-68.0, -60], [-66.5, -60], [-65.0, -60], [-63.5, -60], [-62.0, -60], [-60.5, -60], [-59.0, -60], [-57.5, -60], [-56.0, -60], [-54.5, -60], [-53.0, -60], [-51.5, -60], [-50.0, -60], [-48.5, -60], [-47.0, -60], [-45.5, -60], [-44.0, -60], [-42.5, -60], [-41.0, -60], [-39.5, -60], [-38.0, -60], [-36.5, -60], [-35.0, -60], [-33.5, -60], [-32.0, -60], [-30.5, -60], [-29.0, -60], [-27.5, -60], [-26.0, -60], [-24.5, -60], [-23.0, -60], [-21.5, -60], [-20.0, -60], [-20, -89.9], [-80, -89.9], [-80.0, -60]],color:PK,op:0.35},
  ],
  markers:[
    {at:[0,-89.99],label:'Amundsen-Scott (États-Unis)',color:W,r:5,dx:8,dy:4},
    {at:[166.67,-77.85],label:'McMurdo (États-Unis)',color:W,r:4.5,dx:8,dy:4},
    {at:[106.8,-78.46],label:'Vostok (Russie)',color:R,r:4.5,dx:8,dy:4},
    {at:[123.35,-75.1],label:'Concordia (France-Italie)',color:B,r:4.5,dx:8,dy:4},
    {at:[140.0,-66.66],label:'Dumont d\'Urville (France)',color:B,r:4.5,dx:8,dy:4},
    {at:[77.1,-80.4],label:'Kunlun (Chine)',color:R,r:4.5,dx:8,dy:4},
    {at:[163.7,-74.9],label:'Qinling (Chine, 2024)',color:R,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[-58.96,-62.2],label:'Great Wall (Chine)',color:R,r:4,dx:10,dy:-8},
    {at:[-56.99,-63.4],label:'Esperanza (Argentine)',color:W,r:4,dx:10,dy:8},
    {at:[-68.1,-67.57],label:'Rothera (R.-U.)',color:W,r:4,dx:-8,dy:16,anchor:'end'},
    {at:[62.87,-67.6],label:'Mawson (Australie)',color:W,r:4,dx:8,dy:4},
  ],
  labels:[{at:[10,-75],text:'TERRE DE LA REINE-MAUD',fs:11,color:'#0e2a47'},{at:[-120,-78],text:'TERRE MARIE BYRD (non revendiquée)',fs:11}],
  lk:1.25, lpos:'bl', legend:[{text:'Norvège',color:G},{text:'Australie',color:Y},{text:'France (Terre Adélie)',color:B},{text:'Nouvelle-Zélande',color:PU},{text:'Chili',color:R},{text:'Argentine',color:O},{text:'Royaume-Uni (chevauchements dans la péninsule)',color:PK}]});

map({ name:'ant-ocean', res:'50m', w:900, h:900, proj:P(), title:'L\'océan Austral : aires marines protégées et krill', k:1.5,
  lines:[
    {coords:[[160.0, -60], [161.92, -60], [163.85, -60], [165.77, -60], [167.69, -60], [169.62, -60], [171.54, -60], [173.46, -60], [175.38, -60], [177.31, -60], [179.23, -60], [-178.85, -60], [-176.92, -60], [-175.0, -60], [-173.08, -60], [-171.15, -60], [-169.23, -60], [-167.31, -60], [-165.38, -60], [-163.46, -60], [-161.54, -60], [-159.62, -60], [-157.69, -60], [-155.77, -60], [-153.85, -60], [-151.92, -60], [-150.0, -60], [-150.0, -77.5], [-151.92, -77.5], [-153.85, -77.5], [-155.77, -77.5], [-157.69, -77.5], [-159.62, -77.5], [-161.54, -77.5], [-163.46, -77.5], [-165.38, -77.5], [-167.31, -77.5], [-169.23, -77.5], [-171.15, -77.5], [-173.08, -77.5], [-175.0, -77.5], [-176.92, -77.5], [-178.85, -77.5], [179.23, -77.5], [177.31, -77.5], [175.38, -77.5], [173.46, -77.5], [171.54, -77.5], [169.62, -77.5], [167.69, -77.5], [165.77, -77.5], [163.85, -77.5], [161.92, -77.5], [160.0, -77.5], [160.0, -60]],color:G,width:2.6,label:'AMP de la mer de Ross (2016)',labelAt:[175,-63],fs:12},
    {coords:[[-46.0, -60], [-44.33, -60], [-42.67, -60], [-41.0, -60], [-41.0, -62], [-42.67, -62], [-44.33, -62], [-46.0, -62], [-46.0, -60]],color:G,width:2.6,label:'AMP des Orcades du Sud (2009)',labelAt:[-40,-58.5],fs:11},
    {coords:[[-70.0, -60], [-68.18, -60], [-66.36, -60], [-64.55, -60], [-62.73, -60], [-60.91, -60], [-59.09, -60], [-57.27, -60], [-55.45, -60], [-53.64, -60], [-51.82, -60], [-50.0, -60], [-50.0, -65.5], [-51.82, -65.5], [-53.64, -65.5], [-55.45, -65.5], [-57.27, -65.5], [-59.09, -65.5], [-60.91, -65.5], [-62.73, -65.5], [-64.55, -65.5], [-66.36, -65.5], [-68.18, -65.5], [-70.0, -65.5], [-70.0, -60]],color:Y,width:2.2,dash:'6 4'},
    {coords:[[-50.0, -64], [-48.06, -64], [-46.11, -64], [-44.17, -64], [-42.22, -64], [-40.28, -64], [-38.33, -64], [-36.39, -64], [-34.44, -64], [-32.5, -64], [-30.56, -64], [-28.61, -64], [-26.67, -64], [-24.72, -64], [-22.78, -64], [-20.83, -64], [-18.89, -64], [-16.94, -64], [-15.0, -64], [-13.06, -64], [-11.11, -64], [-9.17, -64], [-7.22, -64], [-5.28, -64], [-3.33, -64], [-1.39, -64], [0.56, -64], [2.5, -64], [4.44, -64], [6.39, -64], [8.33, -64], [10.28, -64], [12.22, -64], [14.17, -64], [16.11, -64], [18.06, -64], [20.0, -64], [20.0, -76], [18.06, -76], [16.11, -76], [14.17, -76], [12.22, -76], [10.28, -76], [8.33, -76], [6.39, -76], [4.44, -76], [2.5, -76], [0.56, -76], [-1.39, -76], [-3.33, -76], [-5.28, -76], [-7.22, -76], [-9.17, -76], [-11.11, -76], [-13.06, -76], [-15.0, -76], [-16.94, -76], [-18.89, -76], [-20.83, -76], [-22.78, -76], [-24.72, -76], [-26.67, -76], [-28.61, -76], [-30.56, -76], [-32.5, -76], [-34.44, -76], [-36.39, -76], [-38.33, -76], [-40.28, -76], [-42.22, -76], [-44.17, -76], [-46.11, -76], [-48.06, -76], [-50.0, -76], [-50.0, -64]],color:Y,width:2.2,dash:'6 4',label:'Mer de Weddell (proposée)',labelAt:[-20,-66],fs:11},
    {coords:[[60.0, -63], [61.86, -63], [63.71, -63], [65.57, -63], [67.43, -63], [69.29, -63], [71.14, -63], [73.0, -63], [73.0, -67], [71.14, -67], [69.29, -67], [67.43, -67], [65.57, -67], [63.71, -67], [61.86, -67], [60.0, -67], [60.0, -63]],color:Y,width:2.2,dash:'6 4'},
    {coords:[[85.0, -63], [86.67, -63], [88.33, -63], [90.0, -63], [91.67, -63], [93.33, -63], [95.0, -63], [95.0, -66], [93.33, -66], [91.67, -66], [90.0, -66], [88.33, -66], [86.67, -66], [85.0, -66], [85.0, -63]],color:Y,width:2.2,dash:'6 4'},
    {coords:[[136.0, -63], [137.8, -63], [139.6, -63], [141.4, -63], [143.2, -63], [145.0, -63], [145.0, -66.5], [143.2, -66.5], [141.4, -66.5], [139.6, -66.5], [137.8, -66.5], [136.0, -66.5], [136.0, -63]],color:Y,width:2.2,dash:'6 4'},
  ],
  markers:[
    {at:[-61,-63.5],label:'Krill (zone 48)',color:R,r:6,dx:12,dy:4},
    {at:[90,-62.5],label:'Antarctique de l\'Est (proposées)',color:Y,r:0.01,dx:-14,dy:-18,anchor:'end'},
    {at:[-106.5,-75.2],label:'Glacier Thwaites',color:B,r:5,dx:8,dy:16},
    {at:[-61,-68],label:'Larsen',color:B,r:4,dx:8,dy:4},
    {at:[-175,-81.5],label:'Barrière de Ross',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-60,-78.5],label:'Ronne-Filchner',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.25, lpos:'bl', legend:[{text:'Aires marines protégées existantes',color:G},{text:'Aires proposées (Domaine 1, Weddell, Est), bloquées',color:Y},{text:'Principale zone de pêche au krill',color:R},{text:'Glaciers et plateformes',color:B}]});
}
if (set === 'caraibes') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', PU='#b48cf2', W='#fff', GR='#9aa7b8';
map({ name:'cb-carte', res:'50m', w:1100, h:760, bbox:[-93,6,-58,27.5], title:'Caraïbes et Amérique centrale : un archipel d\'États et de territoires', k:1.2,
  fills:[{ids:['320','084','340','222','558','188','591'],color:G,op:0.45},{ids:['192','332','214','388','044','780','052','028','212','308','662','670'],color:Y,op:0.5},{ids:['630','840'],color:B,op:0.45},{ids:['250'],color:PU,op:0.55},{ids:['528','531','533','534'],color:O,op:0.6},{ids:['826','796','092','136','500','660'],color:R,op:0.5},{ids:['328','740'],color:Y,op:0.35},{ids:['484','170','862'],color:GR,op:0.2}],
  labels:[{at:[-75,15],text:'MER DES CARAÏBES',fs:14},{at:[-89,24.6],text:'Golfe du Mexique',fs:11},{at:[-68,24.5],text:'OCÉAN ATLANTIQUE',fs:11}],
  markers:[
    {at:[-82.37,23.13],label:'La Havane',color:W,r:4.5,dx:7,dy:-6},
    {at:[-75.15,19.9],label:'Guantánamo (base américaine)',color:B,r:4,dx:-7,dy:16,anchor:'end'},
    {at:[-72.34,18.54],label:'Port-au-Prince',color:R,r:4.5,dx:-7,dy:14,anchor:'end'},
    {at:[-69.93,18.48],label:'Saint-Domingue',color:W,r:4,dx:7,dy:12},
    {at:[-76.79,17.99],label:'Kingston',color:W,r:4,dx:-7,dy:14,anchor:'end'},
    {at:[-66.1,18.45],label:'San Juan (Porto Rico)',color:B,r:4,dx:7,dy:-6},
    {at:[-61.53,16.24],label:'Guadeloupe',color:PU,r:3.5,dx:7,dy:4},
    {at:[-61.0,14.64],label:'Martinique',color:PU,r:3.5,dx:7,dy:4},
    {at:[-79.52,8.98],label:'Panama',color:W,r:4,dx:7,dy:14},
    {at:[-89.22,13.69],label:'San Salvador',color:W,r:4,dx:-7,dy:14,anchor:'end'},
    {at:[-90.51,14.63],label:'Guatemala',color:W,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[-87.21,14.07],label:'Tegucigalpa',color:W,r:3.5,dx:7,dy:-4},
    {at:[-86.25,12.13],label:'Managua',color:W,r:3.5,dx:7,dy:4},
    {at:[-84.08,9.93],label:'San José',color:W,r:3.5,dx:7,dy:4},
    {at:[-66.9,10.5],label:'Caracas',color:W,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[-58.16,6.8],label:'Georgetown',color:W,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[-69.97,12.52],label:'Aruba (Pays-Bas)',color:O,r:3.5,dx:-7,dy:-6,anchor:'end'},
  ],
  lk:1.0, lpos:'bl', legend:[{text:'Amérique centrale',color:G},{text:'États insulaires (Grandes et Petites Antilles)',color:Y},{text:'États-Unis et Porto Rico',color:B},{text:'France (Antilles, Guyane)',color:PU},{text:'Pays-Bas (Aruba, Curaçao, BES)',color:O},{text:'Territoires britanniques',color:R}]});

map({ name:'cb-crises', res:'50m', w:1100, h:760, bbox:[-93,4,-56,27.5], title:'Crises et rivalités dans le bassin caribéen (2026)', k:1.2,
  fills:[{ids:['192'],color:R,op:0.5},{ids:['332'],color:R,op:0.65},{ids:['862'],color:O,op:0.45},{ids:['328'],color:Y,op:0.5},{ids:['222'],color:PU,op:0.6},{ids:['558'],color:O,op:0.45},{ids:['484','170','320','340','188','591','214','388','044','084','740'],color:GR,op:0.2}],
  polys:[{coords:[[-61.4,8.5],[-60.3,8.6],[-59.0,8.0],[-58.6,7.1],[-58.6,6.3],[-57.9,5.9],[-58.0,4.9],[-58.5,4.0],[-59.8,4.0],[-59.6,4.7],[-60.2,5.2],[-60.7,5.2],[-61.4,5.9],[-61.1,6.7],[-61.4,8.5]],color:O,op:0.55}],
  lines:[
    {coords:[[-74.0,11.2],[-78.5,13.5],[-83.0,15.5],[-86.5,17.0]],color:R,width:2,dash:'5 4',arrow:true},
    {coords:[[-71.5,12.0],[-70.5,15.5],[-70.5,17.5]],color:R,width:2,dash:'5 4',arrow:true},
    {coords:[[-80.5,7.5],[-86.0,10.0],[-91.5,13.0]],color:R,width:2,dash:'5 4',arrow:true},
  ],
  markers:[
    {at:[-79.0,22.0],label:'Cuba : blocus pétrolier américain (2026)',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[-72.34,18.54],label:'Haïti : gangs et force de suppression des gangs',color:R,r:5,dx:7,dy:-10},
    {at:[-66.9,10.5],label:'Venezuela : Maduro capturé (janvier 2026)',color:O,r:5,dx:-7,dy:-8,anchor:'end'},
    {at:[-59.5,6.2],label:'Essequibo revendiqué',color:O,r:0.01,dx:-8,dy:0,anchor:'end'},
    {at:[-58.0,7.6],label:'Champs pétroliers (Stabroek)',color:Y,r:5,dx:-7,dy:-8,anchor:'end'},
    {at:[-89.0,13.5],label:'El Salvador : modèle Bukele, CECOT',color:PU,r:5,dx:-20,dy:24},
    {at:[-86.25,12.13],label:'Nicaragua : coprésidence Ortega-Murillo',color:O,r:4,dx:7,dy:16},
    {at:[-75.15,19.9],label:'Guantánamo',color:B,r:4,dx:-7,dy:16,anchor:'end'},
    {at:[-66.5,18.2],label:'Porto Rico (bases américaines)',color:B,r:4,dx:7,dy:-6},
    {at:[-77.5,18.1],label:'Ouragan Melissa (2025)',color:B,r:0.01,dx:0,dy:28,anchor:'middle'},
    {at:[-84.0,13.0],label:'Routes de la cocaïne',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.0, lpos:'tl', legend:[{text:'Crises humanitaires et politiques (Cuba, Haïti)',color:R},{text:'Régimes autoritaires (Venezuela, Nicaragua)',color:O},{text:'Guyana et ses champs pétroliers',color:Y},{text:'El Salvador',color:PU},{text:'Flux de drogue vers le nord',color:R}]});
}
if (set === 'ukraine') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', GR='#9aa7b8';
map({ name:'ua-front', res:'50m', w:1100, h:760, bbox:[21.5,43.8,41.5,53.2], title:'La guerre en Ukraine : la ligne de front fin 2026', k:1.2,
  fills:[{ids:['804'],color:B,op:0.4},{ids:['643'],color:R,op:0.35},{ids:['112'],color:R,op:0.18},{ids:['616','642','703','348','498'],color:GR,op:0.2}],
  polys:[{coords:[[37.75,50.08],[38.2,50.05],[39.2,49.9],[40.05,49.6],[40.15,49.25],[39.9,48.85],[40.2,48.3],[39.8,47.85],[38.9,47.45],[38.25,47.1],[36.5,46.6],[35.0,46.1],[33.5,45.5],[32.2,45.6],[31.6,46.0],[32.3,46.45],[32.9,46.6],[33.4,46.85],[33.8,47.2],[34.2,47.5],[34.6,47.4],[35.3,47.35],[35.85,47.55],[36.3,47.7],[36.75,47.9],[37.1,48.2],[37.4,48.4],[37.7,48.55],[37.95,48.75],[38.05,49.0],[37.8,49.3],[37.9,49.7],[37.75,50.08]],color:R,op:0.5}],
  markers:[
    {at:[30.52,50.45],label:'Kyiv',color:W,r:5,dx:7,dy:-6},
    {at:[36.23,49.99],label:'Kharkiv',color:W,r:4.5,dx:-7,dy:-8,anchor:'end'},
    {at:[30.73,46.48],label:'Odessa',color:W,r:4.5,dx:-7,dy:14,anchor:'end'},
    {at:[35.14,47.84],label:'Zaporijjia (centrale nucléaire à Enerhodar)',color:Y,r:4.5,dx:-7,dy:18,anchor:'end'},
    {at:[32.62,46.64],label:'Kherson (libérée 2022)',color:W,r:4,dx:-7,dy:-8,anchor:'end'},
    {at:[37.8,48.0],label:'Donetsk',color:R,r:4.5,dx:7,dy:14},
    {at:[39.3,48.57],label:'Louhansk',color:R,r:4,dx:7,dy:4},
    {at:[37.55,47.1],label:'Marioupol (2022)',color:R,r:4,dx:7,dy:12},
    {at:[37.55,48.72],label:'Kramatorsk',color:Y,r:4,dx:-7,dy:-6,anchor:'end'},
    {at:[37.7,48.52],label:'Kostiantynivka',color:Y,r:3.5,dx:-7,dy:12,anchor:'end'},
    {at:[37.18,48.28],label:'Pokrovsk (tombée fin 2025)',color:R,r:3.5,dx:-7,dy:14,anchor:'end'},
    {at:[38.0,48.6],label:'Bakhmout (2023)',color:R,r:3.5,dx:7,dy:-4},
    {at:[33.53,44.6],label:'Sébastopol',color:R,r:4,dx:7,dy:12},
    {at:[34.1,45.3],label:'CRIMÉE (annexée en 2014)',color:R,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[30.3,51.39],label:'Tchornobyl',color:W,r:3.5,dx:7,dy:4},
    {at:[30.2,50.55],label:'Boutcha',color:R,r:3.5,dx:-7,dy:-6,anchor:'end'},
    {at:[36.19,51.73],label:'Koursk (incursion ukrainienne 2024-2025)',color:B,r:4,dx:-7,dy:-8,anchor:'end'},
    {at:[36.6,45.3],label:'Pont de Kertch',color:R,r:3.5,dx:7,dy:12},
    {at:[28.0,52.6],label:'BIÉLORUSSIE',color:W,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[40.3,52.9],label:'RUSSIE',color:W,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Ukraine sous contrôle de Kyiv',color:B},{text:'Territoires occupés par la Russie (approximatif, fin 2026)',color:R},{text:'Villes clés du front de 2026',color:Y}]});
}
if (set === 'palestine') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', GR='#9aa7b8';
map({ name:'pl-terrain', res:'10m', w:820, h:1000, bbox:[33.95,30.95,35.7,32.6], title:'Gaza et Cisjordanie en 2026 : occupation, colonisation, « ligne jaune »', k:1.25,
  fills:[{ids:['376'],color:B,op:0.3},{ids:['275'],color:G,op:0.5},{ids:['400','818','760','422'],color:GR,op:0.2}],
  lines:[{coords:[[34.52,31.585],[34.47,31.52],[34.43,31.46],[34.37,31.39],[34.31,31.33],[34.26,31.27]],color:Y,width:3,dash:'6 4'}],
  labels:[{at:[34.3,31.95],text:'MER MÉDITERRANÉE',fs:11},{at:[35.52,31.45],text:'Mer Morte',fs:10},{at:[35.62,32.35],text:'Jourdain',fs:10}],
  markers:[
    {at:[35.21,31.78],label:'Jérusalem',color:W,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[35.31,31.8],label:'E1 / Maale Adoumim',color:R,r:4.5,dx:8,dy:4},
    {at:[35.2,31.9],label:'Ramallah (Autorité palestinienne)',color:G,r:4.5,dx:8,dy:-4},
    {at:[35.26,32.22],label:'Naplouse',color:G,r:4,dx:8,dy:4},
    {at:[35.3,32.46],label:'Jénine (opération 2025)',color:G,r:4,dx:8,dy:4},
    {at:[35.03,32.31],label:'Tulkarem',color:G,r:3.5,dx:8,dy:-6},
    {at:[35.1,31.53],label:'Hébron',color:G,r:4,dx:8,dy:4},
    {at:[35.17,32.1],label:'Ariel (colonie)',color:R,r:4,dx:8,dy:4},
    {at:[34.78,32.08],label:'Tel-Aviv',color:W,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[34.45,31.52],label:'Gaza',color:G,r:4.5,dx:-8,dy:-4,anchor:'end'},
    {at:[34.3,31.34],label:'Khan Younès',color:G,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[34.25,31.28],label:'Rafah',color:G,r:4,dx:-8,dy:10,anchor:'end'},
    {at:[34.28,31.23],label:'Kerem Shalom',color:W,r:3.5,dx:8,dy:10},
    {at:[34.48,31.42],label:'« Ligne jaune »',color:Y,r:0.01,dx:12,dy:0},
  ],
  lk:1.1, lpos:'tl', legend:[{text:'Territoires palestiniens (Cisjordanie, Gaza)',color:G},{text:'Israël',color:B},{text:'Colonies et projet E1',color:R},{text:'Ligne de retrait à Gaza (approx. ; ~60 % sous contrôle israélien)',color:Y}]});
}
if (set === 'taiwan') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff';
map({ name:'tw-chaines', res:'50m', w:1000, h:900, bbox:[114,17,134,34], title:'Taïwan au cœur de la première chaîne d\'îles', k:1.2,
  fills:[{ids:['158'],color:G,op:0.6},{ids:['156'],color:R,op:0.25},{ids:['392'],color:B,op:0.3},{ids:['608'],color:B,op:0.2},{ids:['410'],color:B,op:0.2}],
  lines:[{coords:[[129.8,33.2],[128.3,30.5],[127.7,26.3],[124.2,24.4],[122.9,24.4],[121.9,22.0],[121.9,20.2],[121.3,18.4]],color:Y,width:2.5,dash:'7 5',label:'Première chaîne d\'îles',labelAt:[126.4,25.0],fs:12}],
  labels:[{at:[119.2,22.9],text:'Détroit de Taïwan',fs:12},{at:[121.0,20.9],text:'Canal de Bashi',fs:11},{at:[128.5,22.5],text:'MER DES PHILIPPINES',fs:12},{at:[124.5,30.5],text:'MER DE CHINE ORIENTALE',fs:12},{at:[117.6,21.3],text:'MER DE CHINE MÉRIDIONALE',fs:11}],
  markers:[
    {at:[121.56,25.04],label:'Taipei',color:W,r:5,dx:8,dy:-6},
    {at:[120.97,24.8],label:'Hsinchu (TSMC)',color:G,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[120.3,22.62],label:'Kaohsiung',color:G,r:4,dx:8,dy:10},
    {at:[118.32,24.44],label:'Kinmen',color:G,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[119.95,26.16],label:'Matsu',color:G,r:4,dx:8,dy:-6},
    {at:[119.58,23.57],label:'Penghu',color:G,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[119.3,26.08],label:'Fuzhou',color:R,r:4,dx:-8,dy:-10,anchor:'end'},
    {at:[118.09,24.48],label:'Xiamen',color:R,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[121.47,31.23],label:'Shanghai',color:R,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[122.99,24.47],label:'Yonaguni (110 km)',color:B,r:4,dx:8,dy:-8},
    {at:[127.77,26.35],label:'Okinawa (bases US)',color:B,r:4.5,dx:8,dy:4},
    {at:[121.97,20.45],label:'Batanes',color:B,r:4,dx:8,dy:4},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Taïwan (République de Chine)',color:G},{text:'République populaire de Chine',color:R},{text:'Alliés des États-Unis',color:B},{text:'Première chaîne d\'îles',color:Y}]});
}
if (set === 'corees') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff';
map({ name:'co-peninsule', res:'50m', w:820, h:1000, bbox:[124.0,33.0,131.0,43.0], title:'La péninsule coréenne : une frontière de guerre froide', k:1.25,
  fills:[{ids:['408'],color:R,op:0.35},{ids:['410'],color:B,op:0.35},{ids:['156'],color:'#888',op:0.2},{ids:['392'],color:'#888',op:0.2}],
  lines:[{coords:[[126.62,37.76],[126.85,37.95],[127.05,38.1],[127.35,38.3],[127.8,38.3],[128.1,38.3],[128.35,38.62]],color:Y,width:3,label:'Zone démilitarisée (DMZ)',labelAt:[127.9,38.05],fs:11},
         {coords:[[126.55,37.68],[126.0,37.6],[125.6,37.62],[125.15,37.65],[124.75,37.85],[124.6,38.05]],color:O,width:2,dash:'5 4',label:'Ligne de limite nord (NLL)',labelAt:[124.9,37.35],fs:10}],
  labels:[{at:[130.2,39.6],text:'MER DE L\'EST / MER DU JAPON',fs:11},{at:[124.6,36.2],text:'MER JAUNE',fs:11}],
  markers:[
    {at:[125.75,39.03],label:'Pyongyang',color:R,r:5.5,dx:-8,dy:-6,anchor:'end'},
    {at:[125.9,39.8],label:'Yongbyon (nucléaire)',color:R,r:4,dx:8,dy:4},
    {at:[129.08,41.28],label:'Punggye-ri (essais)',color:R,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[124.7,39.66],label:'Sohae (lanceur)',color:R,r:4,dx:8,dy:10},
    {at:[126.55,37.97],label:'Kaesong',color:R,r:4,dx:-8,dy:-4,anchor:'end'},
    {at:[126.68,37.96],label:'Panmunjom',color:Y,r:3.5,dx:8,dy:-8},
    {at:[126.98,37.57],label:'Séoul',color:B,r:5.5,dx:8,dy:10},
    {at:[127.03,36.97],label:'Camp Humphreys (US)',color:B,r:4,dx:8,dy:4},
    {at:[125.69,37.66],label:'Yeonpyeong',color:B,r:3.5,dx:-6,dy:14,anchor:'end'},
    {at:[129.07,35.18],label:'Busan',color:B,r:4.5,dx:8,dy:4},
    {at:[128.3,36.14],label:'Seongju (THAAD)',color:B,r:3.5,dx:8,dy:4},
    {at:[130.65,42.42],label:'Rason',color:R,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[124.4,40.1],label:'Dandong / Sinuiju',color:R,r:3.5,dx:8,dy:-8},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Corée du Nord',color:R},{text:'Corée du Sud',color:B},{text:'Ligne de démarcation (1953)',color:Y},{text:'Frontière maritime contestée (NLL)',color:O}]});
}
if (set === 'cachemire') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff';
map({ name:'km-carte', res:'50m', w:1000, h:820, bbox:[71.5,31.0,81.0,37.3], title:'Le Cachemire partagé : Inde, Pakistan, Chine', k:1.2,
  fills:[{ids:['356'],color:O,op:0.35},{ids:['586'],color:G,op:0.35},{ids:['156'],color:R,op:0.3},{ids:['004'],color:'#888',op:0.2}],
  labels:[{at:[79.5,35.2],text:'AKSAI CHIN',fs:12},{at:[75.0,36.2],text:'GILGIT-BALTISTAN',fs:11},{at:[77.3,33.25],text:'LADAKH',fs:12},{at:[73.95,34.8],text:'LoC',fs:12,color:Y},{at:[78.75,32.2],text:'LAC',fs:12,color:R},{at:[75.7,33.45],text:'JAMMU-ET-CACHEMIRE',fs:10}],
  markers:[
    {at:[74.8,34.08],label:'Srinagar',color:O,r:5,dx:8,dy:4},
    {at:[74.86,32.73],label:'Jammu',color:O,r:4.5,dx:8,dy:4},
    {at:[75.32,34.01],label:'Pahalgam (attentat 2025)',color:R,r:4,dx:8,dy:10},
    {at:[77.58,34.16],label:'Leh',color:O,r:4,dx:8,dy:4},
    {at:[76.13,34.55],label:'Kargil (1999)',color:O,r:4,dx:-8,dy:-10,anchor:'end'},
    {at:[77.1,35.4],label:'Glacier de Siachen',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[73.47,34.37],label:'Muzaffarabad',color:G,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[74.31,35.92],label:'Gilgit',color:G,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[73.05,33.69],label:'Islamabad',color:G,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[76.7,36.2],label:'Vallée de Shaksgam (cédée à la Chine, 1963)',color:R,r:3.5,dx:8,dy:-6},
  ],
  lk:1.1, lpos:'bl', legend:[{text:'Administré par l\'Inde',color:O},{text:'Administré par le Pakistan',color:G},{text:'Administré par la Chine',color:R},{text:'Frontières de fait : tracés indicatifs',color:Y}]});
}
if (set === 'syrie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', V='#c39bff';
map({ name:'sy-carte', res:'50m', w:1000, h:860, bbox:[34.5,32.2,42.6,37.4], title:'La Syrie fin 2026 : un État en reconstruction', k:1.2,
  fills:[{ids:['760'],color:G,op:0.35},{ids:['792'],color:'#888',op:0.2},{ids:['368'],color:'#888',op:0.2},{ids:['400'],color:'#888',op:0.2},{ids:['422'],color:'#888',op:0.2},{ids:['376'],color:B,op:0.3}],
  polys:[{coords:[[40.2,36.82],[42.0,37.06],[42.3,37.06],[41.4,36.3],[40.4,36.2],[40.2,36.82]],color:V,op:0.55},
         {coords:[[35.62,33.32],[35.95,33.35],[35.95,32.72],[35.62,32.68],[35.62,33.32]],color:B,op:0.6},
         {coords:[[35.95,33.35],[36.1,33.3],[36.05,32.75],[35.95,32.72],[35.95,33.35]],color:R,op:0.5}],
  labels:[{at:[38.6,34.6],text:'DÉSERT DE SYRIE (BADIA)',fs:11},{at:[39.3,36.35],text:'Euphrate',fs:10},{at:[35.2,35.3],text:'MÉDITERRANÉE',fs:10}],
  markers:[
    {at:[36.29,33.51],label:'Damas',color:W,r:5.5,dx:8,dy:4},
    {at:[37.16,36.2],label:'Alep',color:G,r:5,dx:8,dy:4},
    {at:[36.63,35.93],label:'Idlib',color:G,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[36.72,34.73],label:'Homs',color:G,r:4,dx:8,dy:4},
    {at:[36.75,35.13],label:'Hama',color:G,r:4,dx:8,dy:4},
    {at:[35.78,35.52],label:'Lattaquié / Hmeimim',color:O,r:4,dx:8,dy:-6},
    {at:[35.89,34.89],label:'Tartous',color:O,r:4,dx:8,dy:4},
    {at:[39.0,35.95],label:'Raqqa',color:G,r:4,dx:8,dy:-6},
    {at:[40.14,35.33],label:'Deir ez-Zor',color:G,r:4,dx:8,dy:4},
    {at:[40.75,36.5],label:'Hassaké',color:V,r:4,dx:-8,dy:10,anchor:'end'},
    {at:[41.23,37.05],label:'Qamichli',color:V,r:4,dx:8,dy:10},
    {at:[38.4,36.89],label:'Kobané',color:V,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[41.05,36.38],label:'Camp d\'al-Hol',color:W,r:3.5,dx:8,dy:10},
    {at:[36.57,32.71],label:'Soueïda (Druzes)',color:Y,r:4,dx:8,dy:4},
    {at:[38.28,34.56],label:'Palmyre',color:G,r:4,dx:8,dy:4},
    {at:[38.62,33.5],label:'Al-Tanf (base US)',color:B,r:3.5,dx:8,dy:4},
  ],
  lk:1.1, lpos:'tl', legend:[{text:'Gouvernement de Damas',color:G},{text:'Zone FDS en cours d\'intégration',color:V},{text:'Golan annexé par Israël (1981)',color:B},{text:'Zone tampon occupée par Israël depuis 2024',color:R},{text:'Ports et bases russes',color:O}]});
}
if (set === 'yemen') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', V='#c39bff';
map({ name:'ye-carte', res:'50m', w:1100, h:760, bbox:[41.0,11.2,53.5,19.4], title:'Le Yémen fin 2026 : un pays coupé en deux', k:1.2,
  fills:[{ids:['887'],color:G,op:0.35},{ids:['682'],color:B,op:0.25},{ids:['512'],color:'#888',op:0.2},{ids:['262'],color:'#888',op:0.25},{ids:['232'],color:'#888',op:0.25},{ids:['706'],color:'#888',op:0.2}],
  polys:[{coords:[[42.7,16.38],[43.2,16.65],[43.4,17.3],[44.5,17.38],[45.4,17.3],[45.7,16.3],[45.3,15.3],[45.0,14.5],[44.7,13.9],[44.0,13.65],[43.6,13.0],[43.1,13.0],[42.7,15.0],[42.7,16.38]],color:R,op:0.55}],
  labels:[{at:[47.5,12.6],text:'GOLFE D\'ADEN',fs:12},{at:[41.9,15.6],text:'MER ROUGE',fs:11},{at:[49.5,16.6],text:'HADRAMAOUT',fs:12},{at:[52.0,17.6],text:'MAHRA',fs:11},{at:[46.4,18.6],text:'ARABIE SAOUDITE',fs:12}],
  markers:[
    {at:[44.21,15.35],label:'Sanaa (Houthis)',color:R,r:5.5,dx:-8,dy:-8,anchor:'end'},
    {at:[42.95,14.8],label:'Hodeïda',color:R,r:4.5,dx:-8,dy:4,anchor:'end'},
    {at:[43.25,13.32],label:'Mokha (prise en 2026)',color:R,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[43.42,12.65],label:'Périm / Bab el-Mandeb',color:Y,r:4,dx:8,dy:8},
    {at:[43.75,17.0],label:'Saada',color:R,r:4,dx:8,dy:-6},
    {at:[44.02,13.58],label:'Taëz',color:G,r:4.5,dx:8,dy:4},
    {at:[45.32,15.46],label:'Marib',color:G,r:4.5,dx:8,dy:4},
    {at:[45.03,12.79],label:'Aden (gouvernement)',color:G,r:5.5,dx:8,dy:10},
    {at:[49.12,14.54],label:'Moukalla',color:G,r:4.5,dx:8,dy:10},
    {at:[48.79,15.94],label:'Seyoun',color:G,r:3.5,dx:8,dy:4},
    {at:[43.15,11.59],label:'Djibouti (bases)',color:B,r:4,dx:8,dy:-8},
    {at:[42.72,16.89],label:'Jizan',color:B,r:4,dx:8,dy:-4},
  ],
  lk:1.1, lpos:'tl', legend:[{text:'Zone tenue par les Houthis (approx.)',color:R},{text:'Gouvernement reconnu et alliés',color:G},{text:'Arabie saoudite',color:B},{text:'Détroit de Bab el-Mandeb',color:Y}]});
}
if (set === 'soudan') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff';
map({ name:'sd-carte', res:'50m', w:1000, h:900, bbox:[21.5,8.5,38.8,22.5], title:'Le Soudan fin 2026 : un pays coupé en deux', k:1.2,
  fills:[{ids:['729'],color:G,op:0.35},{ids:['728'],color:'#888',op:0.25},{ids:['818'],color:'#888',op:0.2},{ids:['148'],color:'#888',op:0.2},{ids:['140'],color:'#888',op:0.2},{ids:['231'],color:'#888',op:0.2},{ids:['232'],color:'#888',op:0.2},{ids:['434'],color:'#888',op:0.2},{ids:['682'],color:'#888',op:0.15}],
  polys:[{coords:[[23.9,16.2],[27.8,16.2],[27.9,13.3],[28.6,12.3],[29.3,11.2],[28.8,10.2],[27.5,10.4],[26.2,10.3],[24.5,10.1],[23.7,10.3],[22.8,11.2],[22.4,12.6],[22.35,13.5],[22.9,15.0],[23.9,16.2]],color:R,op:0.55}],
  labels:[{at:[25.0,14.2],text:'DARFOUR',fs:13},{at:[29.5,12.9],text:'KORDOFAN',fs:12},{at:[30.5,19.6],text:'NIL',fs:10},{at:[37.6,20.5],text:'MER ROUGE',fs:11}],
  markers:[
    {at:[32.53,15.6],label:'Khartoum / Omdourman',color:G,r:5.5,dx:8,dy:-6},
    {at:[37.22,19.62],label:'Port-Soudan',color:G,r:5,dx:-8,dy:-6,anchor:'end'},
    {at:[33.52,14.4],label:'Wad Madani',color:G,r:4,dx:8,dy:4},
    {at:[30.22,13.18],label:'El Obeid',color:G,r:4.5,dx:8,dy:4},
    {at:[29.7,11.0],label:'Kadugli',color:G,r:4,dx:8,dy:4},
    {at:[27.95,11.33],label:'Babanusa',color:R,r:4,dx:-8,dy:10,anchor:'end'},
    {at:[25.35,13.63],label:'El Fasher (tombée en oct. 2025)',color:R,r:4.5,dx:8,dy:-8},
    {at:[24.88,12.05],label:'Nyala (gouvernement FSR)',color:R,r:4.5,dx:8,dy:10},
    {at:[22.45,13.45],label:'El Geneina',color:R,r:4,dx:8,dy:4},
    {at:[34.37,11.85],label:'Damazin (Nil Bleu)',color:G,r:4,dx:8,dy:4},
    {at:[29.5,9.85],label:'Heglig (pétrole)',color:Y,r:4,dx:-8,dy:12,anchor:'end'},
  ],
  lk:1.1, lpos:'tl', legend:[{text:'Armée soudanaise (FAS) et alliés',color:G},{text:'Forces de soutien rapide (FSR), approx.',color:R},{text:'Champs pétroliers',color:Y}]});
}
if (set === 'rdc') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'rd-kivu', res:'50m', w:900, h:1000, bbox:[26.4,-4.7,31.4,2.3], title:"L'est de la RDC fin 2026 : Kivu, Ituri et Grands Lacs", k:1.2,
  fills:[{ids:['180'],color:G,op:0.3},{ids:['646'],color:O,op:0.45},{ids:['800'],color:'#888',op:0.3},{ids:['108'],color:B,op:0.35},{ids:['834'],color:'#888',op:0.2}],
  polys:[{coords:[[28.5,-0.7],[29.2,-0.6],[29.5,-1.0],[29.58,-1.35],[29.18,-1.66],[29.0,-1.95],[28.9,-2.2],[28.83,-2.45],[28.85,-2.6],[28.92,-2.8],[28.98,-3.05],[28.75,-3.15],[28.45,-2.85],[28.15,-2.35],[27.9,-1.85],[27.95,-1.3],[28.25,-0.9],[28.5,-0.7]],color:R,op:0.5}],
  labels:[{at:[27.2,-0.3],text:'RÉPUBLIQUE',fs:13},{at:[27.2,-0.55],text:'DÉMOCRATIQUE DU CONGO',fs:13},{at:[30.9,0.6],text:'OUGANDA',fs:12},{at:[30.05,-2.2],text:'RWANDA',fs:11},{at:[30.05,-3.75],text:'BURUNDI',fs:11},{at:[30.6,-4.45],text:'TANZANIE',fs:10},
    {at:[29.0,1.75],text:'ITURI',fs:11},{at:[27.5,-1.3],text:'NORD-KIVU',fs:11},{at:[27.6,-3.5],text:'SUD-KIVU',fs:11}],
  markers:[
    {at:[29.22,-1.68],label:'Goma (M23 depuis janv. 2025)',color:R,r:5.5,dx:-9,dy:16,anchor:'end'},
    {at:[28.86,-2.51],label:'Bukavu (fév. 2025)',color:R,r:5,dx:-9,dy:4,anchor:'end'},
    {at:[29.14,-3.39],label:'Uvira',color:O,r:4.5,dx:-9,dy:10,anchor:'end'},
    {at:[28.88,-1.55],label:'Rubaya (coltan)',color:Y,r:4,dx:8,dy:-8,anchor:'start',anchor:'end'},
    {at:[28.05,-1.42],label:'Walikale',color:G,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[29.29,0.13],label:'Butembo',color:G,r:4,dx:8,dy:4},
    {at:[29.47,0.49],label:'Beni (ADF)',color:G,r:4,dx:8,dy:4},
    {at:[30.25,1.56],label:'Bunia',color:G,r:4,dx:8,dy:4},
    {at:[28.9,-3.62],label:'Minembwe',color:O,r:3.5,dx:-8,dy:10,anchor:'end'},
    {at:[30.06,-1.95],label:'Kigali',color:W,r:5,dx:8,dy:-6},
    {at:[29.36,-3.38],label:'Bujumbura',color:W,r:4.5,dx:8,dy:4},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'Zone FRN/M23 (approx.)',color:R},{text:'Fronts actifs fin 2026',color:O},{text:'Rwanda',color:O},{text:'Burundi (troupes en RDC)',color:B},{text:'Mines',color:Y}]});
}
if (set === 'caucase') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'cz-carte', res:'50m', w:1100, h:760, bbox:[38.5,37.8,51.5,45.0], title:'Le Caucase fin 2026 : conflits gelés, corridors et puissances', k:1.2,
  fills:[{ids:['268'],color:B,op:0.4},{ids:['051'],color:O,op:0.45},{ids:['031'],color:G,op:0.4},{ids:['643'],color:R,op:0.18},{ids:['792'],color:'#888',op:0.25},{ids:['364'],color:'#888',op:0.25}],
  polys:[{coords:[[44.819,39.651],[44.783,39.684],[44.768,39.703],[44.865,39.719],[45.031,39.766],[45.078,39.743],[45.125,39.696],[45.15,39.656],[45.153,39.583],[45.171,39.571],[45.254,39.595],[45.287,39.566],[45.351,39.529],[45.456,39.495],[45.611,39.55],[45.686,39.564],[45.751,39.562],[45.783,39.545],[45.798,39.488],[45.783,39.417],[45.765,39.378],[45.798,39.351],[45.924,39.281],[45.978,39.245],[45.953,39.179],[46.046,39.017],[46.079,38.955],[46.115,38.878],[45.92,38.908],[45.575,38.972],[45.481,39.007],[45.391,39.095],[45.337,39.139],[45.254,39.194],[45.189,39.215],[45.143,39.255],[45.114,39.312],[45.071,39.363],[44.999,39.424],[44.837,39.628],[44.819,39.651]],color:G,op:0.4},{coords:[[40.05,43.38],[40.8,43.3],[41.6,43.15],[42.1,43.0],[42.1,42.6],[41.6,42.6],[41.5,42.75],[41.0,42.95],[40.4,43.2],[40.05,43.38]],color:R,op:0.6},
         {coords:[[43.5,42.6],[44.0,42.62],[44.4,42.55],[44.6,42.35],[44.3,42.05],[43.9,42.1],[43.55,42.25],[43.5,42.6]],color:R,op:0.6}],
  lines:[{coords:[[49.87,40.41],[46.36,40.68],[44.8,41.7],[42.98,41.64],[41.27,39.9],[38.5,38.9]],color:Y,width:2.2,dash:'6 4'},
         {coords:[[45.85,39.02],[46.0,38.97],[46.25,38.88],[46.55,38.87]],color:W,width:3.5}],
  labels:[{at:[44.0,44.4],text:'RUSSIE',fs:14},{at:[40.8,39.0],text:'TURQUIE',fs:13},{at:[48.0,38.3],text:'IRAN',fs:13},{at:[39.6,42.4],text:'MER NOIRE',fs:12},{at:[50.6,42.4],text:'MER',fs:12},{at:[50.6,42.1],text:'CASPIENNE',fs:12},
    {at:[43.2,42.0],text:'GÉORGIE',fs:12},{at:[44.9,40.55],text:'ARMÉNIE',fs:12},{at:[48.0,40.6],text:'AZERBAÏDJAN',fs:12},{at:[45.35,39.3],text:'NAKHITCHEVAN',fs:9},{at:[46.4,43.6],text:'DAGHESTAN',fs:10}],
  markers:[
    {at:[44.8,41.7],label:'Tbilissi',color:W,r:5,dx:8,dy:4},
    {at:[44.51,40.18],label:'Erevan',color:W,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[49.87,40.41],label:'Bakou',color:W,r:5,dx:-8,dy:14,anchor:'end'},
    {at:[46.75,39.82],label:'Khankendi / Stepanakert',color:G,r:4.5,dx:8,dy:4},
    {at:[41.0,43.0],label:'Soukhoumi (Abkhazie)',color:R,r:4,dx:6,dy:-10},
    {at:[43.97,42.23],label:'Tskhinvali (Ossétie du Sud)',color:R,r:4,dx:8,dy:-10},
    {at:[45.7,43.32],label:'Grozny (Tchétchénie)',color:R,r:4,dx:8,dy:4},
    {at:[44.53,43.19],label:'Beslan',color:R,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[41.56,42.4],label:'Anaklia (port en projet)',color:B,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[43.85,40.79],label:'Gyumri (base russe)',color:R,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[46.25,38.88],label:'Route Trump (TRIPP)',color:W,r:0.01,dx:8,dy:16},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Territoires géorgiens occupés par la Russie',color:R},{text:'Oléoduc BTC (Bakou-Tbilissi-Ceyhan)',color:Y},{text:'Route Trump (TRIPP) par le Syunik',color:W}]});
}
if (set === 'chypre') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'cy-ile', res:'50m', w:1100, h:720, bbox:[32.2,34.45,34.65,35.75], title:"Chypre, une île divisée depuis 1974", k:1.2,
  fills:[{ids:['196'],color:B,op:0.45},{ids:['N. Cyprus'],color:R,op:0.45}],
  polys:[{coords:[[32.83,34.66],[33.0,34.66],[33.0,34.56],[32.83,34.56],[32.83,34.66]],color:P,op:0.75},
         {coords:[[33.68,35.05],[33.86,35.05],[33.86,34.98],[33.68,34.98],[33.68,35.05]],color:P,op:0.75}],
  labels:[{at:[33.95,35.68],text:'RÉPUBLIQUE TURQUE DE CHYPRE DU NORD',fs:12},{at:[33.95,35.6],text:'(reconnue par la seule Turquie)',fs:10},{at:[32.75,34.98],text:'RÉPUBLIQUE DE CHYPRE',fs:13},{at:[32.9,34.86],text:'Troodos',fs:10},{at:[34.25,35.5],text:'Péninsule du Karpas',fs:10},{at:[33.6,34.55],text:'MER MÉDITERRANÉE',fs:12}],
  markers:[
    {at:[33.36,35.17],label:'Nicosie (capitale divisée)',color:W,r:5.5,dx:8,dy:-8},
    {at:[33.32,35.34],label:'Kyrenia / Girne',color:R,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[33.94,35.12],label:'Famagouste',color:R,r:4,dx:8,dy:-4},
    {at:[33.97,35.09],label:'Varosha (ville fantôme)',color:R,r:3.5,dx:8,dy:12},
    {at:[32.99,35.2],label:'Morphou / Güzelyurt',color:R,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[33.63,34.92],label:'Larnaca',color:B,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[33.04,34.68],label:'Limassol',color:B,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[32.42,34.77],label:'Paphos',color:B,r:4,dx:8,dy:4},
    {at:[32.92,34.6],label:'Akrotiri (base britannique)',color:P,r:0.01,dx:0,dy:26,anchor:'middle'},
    {at:[33.78,35.0],label:'Dhekelia (base britannique)',color:P,r:0.01,dx:30,dy:18},
    {at:[32.6,35.17],label:'Kokkina',color:R,r:3,dx:-6,dy:-8,anchor:'end'},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'République de Chypre (membre de l\u2019UE)',color:B},{text:'Nord occupé par la Turquie depuis 1974',color:R},{text:'Bases souveraines britanniques',color:P}]});
}
if (set === 'venezuela') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'vz-carte', res:'50m', w:1100, h:820, bbox:[-74.5,0.6,-56.5,13.4], title:'Le Venezuela en 2026 : pétrole, frontières et tutelle américaine', k:1.2,
  fills:[{ids:['862'],color:G,op:0.35},{ids:['328'],color:O,op:0.35},{ids:['170'],color:'#888',op:0.25},{ids:['076'],color:'#888',op:0.2},{ids:['780'],color:B,op:0.4},{ids:['740'],color:'#888',op:0.2}],
  polys:[{coords:[[-67.3,9.0],[-64.5,9.1],[-62.3,8.9],[-62.5,8.2],[-64.5,8.0],[-67.3,7.7],[-67.3,9.0]],color:Y,op:0.35},{coords:[[-66.5,7.3],[-64.0,7.6],[-61.9,7.5],[-61.8,6.0],[-63.0,5.3],[-65.0,5.4],[-66.5,6.2],[-66.5,7.3]],color:O,op:0.3}],
  lines:[{coords:[[-58.55,6.85],[-58.6,6.2],[-58.65,5.4],[-58.8,4.7],[-58.65,4.0],[-58.9,3.3],[-59.3,2.6],[-59.6,2.0],[-59.9,1.3]],color:R,width:2.5,dash:'6 4'}],
  labels:[{at:[-67.0,12.9],text:'MER DES CARAÏBES',fs:12},{at:[-73.0,5.5],text:'COLOMBIE',fs:13},{at:[-63.0,2.0],text:'BRÉSIL',fs:13},{at:[-59.8,5.7],text:'ESSEQUIBO',fs:11},{at:[-59.8,5.35],text:'(revendiqué)',fs:9},{at:[-64.9,8.55],text:'Ceinture de l\u2019Orénoque',fs:10},{at:[-63.5,6.2],text:'Arc minier',fs:10},{at:[-57.3,4.0],text:'GUYANA',fs:11}],
  markers:[
    {at:[-66.9,10.5],label:'Caracas',color:W,r:5.5,dx:8,dy:-6},
    {at:[-71.64,10.65],label:'Maracaibo',color:Y,r:4.5,dx:-8,dy:-6,anchor:'end'},
    {at:[-64.65,10.1],label:'Jose (terminal pétrolier)',color:Y,r:4,dx:8,dy:-6},
    {at:[-62.65,8.3],label:'Ciudad Guayana',color:G,r:4,dx:8,dy:-8},
    {at:[-72.5,7.9],label:'Cúcuta (frontière)',color:W,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[-58.16,6.8],label:'Georgetown',color:O,r:4.5,dx:8,dy:-6},
    {at:[-57.4,8.2],label:'Bloc Stabroek (pétrole)',color:Y,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[-69.0,12.2],label:'Curaçao / Aruba',color:W,r:3.5,dx:8,dy:-4},
    {at:[-61.25,10.45],label:'Trinité-et-Tobago',color:B,r:3.5,dx:8,dy:-8},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Venezuela',color:G},{text:'Pétrole (ceinture de l\u2019Orénoque, gisements)',color:Y},{text:'Arc minier de l\u2019Orénoque (or, coltan)',color:O},{text:'Revendication vénézuélienne sur l\u2019Essequibo',color:R}]});
}
if (set === 'cables') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'sm-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les grandes routes des câbles sous-marins et leurs points de vulnérabilité', k:1.4,
  fills:[],
  lines:[
    {coords:[[-74,40.5],[-40,48],[-5.5,50.8]],color:B,width:2},
    {coords:[[-76,36.8],[-40,42],[-2.9,43.4]],color:B,width:2},
    {coords:[[-73,40],[-40,45],[-2.0,46.7]],color:B,width:2},
    {coords:[[-38.5,-3.7],[-20,15],[-8.9,37.95]],color:B,width:2},
    {coords:[[-38.5,-3.7],[-10,-6],[13.2,-8.8]],color:B,width:1.6},
    {coords:[[5.37,43.3],[12,37.5],[29.9,31.6],[32.4,29.8],[38,20],[43.3,12.6],[52,12],[72.8,19],[80,6],[95,6],[103.8,1.3],[114.2,22.3],[121.5,25.0],[139.8,35]],color:B,width:2.4},
    {coords:[[-120.6,35.3],[-160,40],[150,38],[139.9,35.0]],color:B,width:2},
    {coords:[[-118.4,33.9],[-157.9,21.3],[170,-15],[151.2,-33.9]],color:B,width:1.6},
    {coords:[[-122,45.5],[-170,35],[150,25],[121.6,24.8]],color:B,width:1.6},
    {coords:[[-5.5,50.1],[-10,44],[-11,36],[-13.5,28],[-18,21],[-17.8,14.7],[-15,10],[-8,4],[3.4,5.6],[8.3,3],[8.6,-2],[11,-6],[11.3,-15],[13.5,-25],[17.5,-34.6],[25,-35.4],[33,-30],[36.5,-24],[41,-15],[40.6,-5],[45.5,2],[51.6,11.5],[43.4,11.8]],color:G,width:2},
    {coords:[[140,43],[-165,65],[-100,74],[-40,64],[15,69.5]],color:W,width:1.6,dash:'5 4'},
  ],
  labels:[{at:[-40,32],text:'ATLANTIQUE',fs:11},{at:[-150,8],text:'PACIFIQUE',fs:11},{at:[75,-15],text:'OCÉAN INDIEN',fs:11}],
  markers:[
    {at:[38.5,18],label:'Mer Rouge / Bab el-Mandeb',color:R,r:5,dx:-8,dy:-6,anchor:'end'},
    {at:[31.5,30.5],label:'Égypte (Suez)',color:R,r:5,dx:-8,dy:-12,anchor:'end'},
    {at:[103.8,1.3],label:'Singapour / Malacca',color:R,r:5,dx:8,dy:12},
    {at:[121,20.5],label:'Détroit de Luçon / Taïwan',color:R,r:5,dx:8,dy:4},
    {at:[20,58],label:'Baltique',color:R,r:5,dx:8,dy:-6},
    {at:[5.37,43.3],label:'Marseille',color:W,r:4,dx:-8,dy:-4,anchor:'end'},
    {at:[-5.5,50.1],label:'Cornouailles',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[-76,36.8],label:'Virginia Beach',color:W,r:3.5,dx:-8,dy:8,anchor:'end'},
    {at:[-38.5,-3.7],label:'Fortaleza',color:W,r:3.5,dx:-8,dy:8,anchor:'end'},
    {at:[43.15,11.6],label:'Djibouti',color:W,r:3.5,dx:8,dy:10},
    {at:[139.8,35],label:'Japon',color:W,r:3.5,dx:8,dy:-6},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Grands axes de câbles (schématique)',color:B},{text:'2Africa (Meta et partenaires)',color:G},{text:'Route arctique en projet',color:W},{text:'Points d\u2019étranglement et zones d\u2019incidents',color:R}]});
}
if (set === 'fondsmarins') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'fm-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-170,0]), title:'Les ressources et les enjeux des grands fonds marins', k:1.4,
  fills:[],
  lines:[
    {coords:[[-157,17],[-136,15],[-115,14],[-115,6],[-136,4],[-157,6],[-157,17]],color:Y,width:2.4},
    {coords:[[72,-10],[82,-10],[82,-17],[72,-17],[72,-10]],color:Y,width:2},
    {coords:[[-40,45],[-30,35],[-43,20],[-45,10],[-15,-5],[-13,-25],[-15,-45]],color:O,width:2,dash:'5 4'},
    {coords:[[55,-25],[65,-28],[70,-22],[68,-5],[60,8]],color:O,width:2,dash:'5 4'},
    {coords:[[-5,72],[5,73.5],[15,76],[25,78]],color:O,width:2,dash:'5 4'},
  ],
  labels:[{at:[-136,0],text:'ZONE DE CLARION-CLIPPERTON',fs:10},{at:[-30,-30],text:'ATLANTIQUE',fs:11},{at:[-150,-42],text:'PACIFIQUE',fs:11},{at:[90,-30],text:'OCÉAN INDIEN',fs:11}],
  markers:[
    {at:[153.98,24.3],label:'Minamitorishima (terres rares, Japon)',color:R,r:5,dx:-8,dy:-8,anchor:'end'},
    {at:[142.2,11.35],label:'Fosse des Mariannes (−10 900 m)',color:W,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[-159.8,-21.2],label:'Îles Cook (nodules)',color:R,r:4.5,dx:8,dy:10},
    {at:[166.9,-0.5],label:'Nauru (NORI)',color:R,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[178,-10],label:'Encroûtements cobaltifères',color:Y,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[77,-13.5],label:'Bassin central indien',color:Y,r:0.01,dx:0,dy:-14,anchor:'middle'},
    {at:[8,72.5],label:'Norvège : sulfures (projet suspendu)',color:O,r:4,dx:8,dy:-8},
    {at:[-14,-12],label:'Dorsale médio-atlantique',color:O,r:0.01,dx:-6,dy:0,anchor:'end'},
    {at:[-49.9,41.7],label:'Titanic (−3 800 m)',color:W,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[-178,40],label:'K-129 (projet Azorian)',color:P,r:4,dx:8,dy:-6},
    {at:[-157.9,21.3],label:'Hawaï',color:W,r:3,dx:-8,dy:-8,anchor:'end'},
    {at:[-90.5,-0.5],label:'Galápagos (sources hydrothermales)',color:G,r:4,dx:6,dy:16,anchor:'middle'},
    {at:[150,82],label:'Dorsale de Lomonossov',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Nodules polymétalliques',color:Y},{text:'Sulfures des dorsales',color:O},{text:'Projets et contrats sensibles',color:R},{text:'Sites historiques et scientifiques',color:W}]});
}
if (set === 'gibraltar') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'gd-europe', res:'50m', w:1100, h:820, bbox:[-12,31,42,62], title:'Les détroits européens : passages, enjeux et tensions', k:1.4,
  fills:[{ids:['724'],color:O,op:0.35},{ids:['504'],color:Y,op:0.3},{ids:['826'],color:B,op:0.3},{ids:['208'],color:G,op:0.35},{ids:['792'],color:P,op:0.3}],
  lines:[
    {coords:[[-9,36.2],[-5.6,35.95],[-2,36.6],[3,37.8],[9.5,37.5],[12,37.4],[18,35],[25,35.4],[26.2,40.1]],color:W,width:1.6,dash:'5 4'},
    {coords:[[-5.6,48.4],[-2,49.9],[1.5,50.95],[4,52],[7.8,57.6],[10.7,57.9],[11.6,56.3],[12.6,55.9],[12.9,55.2],[14.5,55],[19,57],[24,59.6],[28.5,60]],color:W,width:1.6,dash:'5 4'},
    {coords:[[29,41],[31,42.5],[33,44],[36.2,45.1],[37.5,47]],color:W,width:1.6,dash:'5 4'},
  ],
  labels:[{at:[-9,45.5],text:'ATLANTIQUE',fs:11},{at:[5,39.5],text:'MÉDITERRANÉE',fs:11},{at:[34,43.2],text:'MER NOIRE',fs:10},{at:[3,55.5],text:'MER DU NORD',fs:10},{at:[19.5,58.6],text:'BALTIQUE',fs:10}],
  markers:[
    {at:[-5.6,35.95],label:'Gibraltar',color:R,r:6,dx:-10,dy:-6,anchor:'end'},
    {at:[-5.32,35.89],label:'Ceuta',color:O,r:3.5,dx:0,dy:20,anchor:'middle'},
    {at:[-2.94,35.29],label:'Melilla',color:O,r:3.5,dx:8,dy:6},
    {at:[1.5,50.95],label:'Pas-de-Calais',color:R,r:6,dx:-8,dy:-8,anchor:'end'},
    {at:[12.6,55.9],label:'Øresund et Belts',color:R,r:6,dx:10,dy:-4},
    {at:[10.6,57.7],label:'Skagerrak',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[26.4,40.2],label:'Dardanelles',color:P,r:5,dx:-8,dy:14,anchor:'end'},
    {at:[29.05,41.1],label:'Bosphore',color:P,r:5,dx:8,dy:-6},
    {at:[36.5,45.3],label:'Kertch',color:R,r:6,dx:8,dy:4},
    {at:[19,40.3],label:'Otrante',color:Y,r:4.5,dx:-8,dy:10,anchor:'end'},
    {at:[11.5,37.2],label:'Canal de Sicile',color:Y,r:4.5,dx:-8,dy:14,anchor:'end'},
    {at:[15.6,38.2],label:'Messine',color:Y,r:3.5,dx:8,dy:2},
    {at:[9.2,41.3],label:'Bonifacio',color:Y,r:3.5,dx:8,dy:2},
    {at:[22.9,60.0],label:'Golfe de Finlande',color:W,r:3.5,dx:-8,dy:-8,anchor:'end'},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'Détroits majeurs sous tension',color:R},{text:'Détroits turcs (convention de Montreux)',color:P},{text:'Détroits secondaires',color:Y},{text:'Grandes routes maritimes (schématique)',color:W}]});
}
if (set === 'ports') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'po-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-30,0]), title:'Les grands ports mondiaux et la géopolitique des terminaux', k:1.4,
  fills:[],
  lines:[],
  labels:[{at:[-40,25],text:'ATLANTIQUE',fs:11},{at:[165,10],text:'PACIFIQUE',fs:11},{at:[78,-20],text:'OCÉAN INDIEN',fs:11}],
  markers:[
    {at:[121.5,31.2],label:'Shanghai (1er mondial)',color:B,r:7,dx:-10,dy:-8,anchor:'end'},
    {at:[121.9,29.9],label:'Ningbo-Zhoushan',color:B,r:6,dx:10,dy:14},
    {at:[114.1,22.5],label:'Shenzhen',color:B,r:5,dx:8,dy:16},
    {at:[103.8,1.3],label:'Singapour',color:B,r:6,dx:-8,dy:10,anchor:'end'},
    {at:[129,35.1],label:'Busan',color:B,r:4.5,dx:8,dy:-8},
    {at:[4.4,51.9],label:'Rotterdam',color:B,r:5.5,dx:-8,dy:-6,anchor:'end'},
    {at:[4.3,51.2],label:'Anvers',color:B,r:4,dx:-8,dy:10,anchor:'end'},
    {at:[10,53.5],label:'Hambourg (COSCO 24,99 %)',color:R,r:4.5,dx:8,dy:-6},
    {at:[55.0,25.0],label:'Jebel Ali (DP World)',color:O,r:5,dx:-6,dy:16,anchor:'end'},
    {at:[23.6,37.9],label:'Le Pirée (COSCO)',color:R,r:5.5,dx:-8,dy:-4,anchor:'end'},
    {at:[-5.5,35.9],label:'Tanger Med',color:O,r:5,dx:-8,dy:4,anchor:'end'},
    {at:[43.1,11.6],label:'Djibouti (Doraleh)',color:R,r:5,dx:-8,dy:12,anchor:'end'},
    {at:[62.3,25.1],label:'Gwadar',color:R,r:5,dx:4,dy:-12,anchor:'middle'},
    {at:[81.1,6.1],label:'Hambantota',color:R,r:5,dx:8,dy:10},
    {at:[35.5,33.9],label:'Beyrouth (2020)',color:W,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[30.7,46.5],label:'Odessa',color:W,r:4,dx:8,dy:-6},
    {at:[-77.3,-11.6],label:'Chancay (COSCO)',color:R,r:5.5,dx:-8,dy:8,anchor:'end'},
    {at:[-79.6,9.0],label:'Balboa et Cristóbal',color:O,r:5,dx:-8,dy:-8,anchor:'end'},
    {at:[-118.2,33.7],label:'Los Angeles / Long Beach',color:B,r:5,dx:6,dy:16},
    {at:[-46.3,-23.9],label:'Santos',color:B,r:4,dx:8,dy:8},
    {at:[3.9,6.4],label:'Lekki (Lagos)',color:R,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[-79.9,-2.2],label:'Guayaquil',color:W,r:3.5,dx:-8,dy:-2,anchor:'end'},
    {at:[93.4,19.4],label:'Kyaukpyu',color:R,r:4,dx:0,dy:18,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Premiers ports à conteneurs',color:B},{text:'Ports et terminaux à participation chinoise',color:R},{text:'Autres enjeux stratégiques (Émirats, Maroc, Panama)',color:O},{text:'Ports dans les crises et trafics',color:W}]});
}
if (set === 'peche') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'pc-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-60,0]), title:'La géopolitique de la pêche : flottes, conflits et zones de pillage', k:1.4,
  fills:[{ids:['156'],color:R,op:0.35},{ids:['352'],color:B,op:0.4},{ids:['578'],color:B,op:0.3},{ids:['604'],color:G,op:0.35},{ids:['392'],color:O,op:0.3}],
  lines:[
    {coords:[[-58,-38],[-55,-42],[-58,-46],[-62,-48]],color:Y,width:3,dash:'4 3'},
    {coords:[[-93,2],[-88,-3],[-86,0],[-93,2]],color:Y,width:2.4},
  ],
  labels:[{at:[-38,28],text:'ATLANTIQUE',fs:11},{at:[-150,-25],text:'PACIFIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11}],
  markers:[
    {at:[-57,-44],label:'Mile 201 (Argentine)',color:Y,r:0.01,dx:12,dy:4},
    {at:[-90,-1],label:'Galápagos',color:Y,r:0.01,dx:-10,dy:-10,anchor:'end'},
    {at:[-80,-12],label:'Pérou (anchois)',color:G,r:4,dx:-8,dy:8,anchor:'end'},
    {at:[-59,-51.7],label:'Malouines',color:O,r:4,dx:8,dy:10},
    {at:[-18,65],label:'Guerres de la morue',color:B,r:5,dx:-8,dy:-8,anchor:'end'},
    {at:[-2.1,49.2],label:'Jersey / Manche',color:O,r:4,dx:-8,dy:10,anchor:'end'},
    {at:[15,78],label:'Svalbard',color:B,r:4,dx:8,dy:4},
    {at:[-17.4,14.7],label:'Sénégal, Mauritanie',color:R,r:5,dx:-8,dy:-4,anchor:'end'},
    {at:[-1,5],label:'Ghana, golfe de Guinée',color:R,r:4.5,dx:-8,dy:12,anchor:'end'},
    {at:[48,7],label:'Somalie (pêche et piraterie)',color:R,r:5,dx:8,dy:12},
    {at:[173,1.5],label:'Kiribati, accord de Nauru (thon)',color:G,r:5,dx:-6,dy:18,anchor:'middle'},
    {at:[114,12],label:'Mer de Chine (milice maritime)',color:R,r:5,dx:10,dy:4},
    {at:[125,30],label:'Mer de Chine orientale',color:R,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[136,40],label:'Japon (chasse baleinière)',color:O,r:4,dx:8,dy:-6},
    {at:[90,-8],label:'Thon de l’océan Indien',color:G,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Chine : première flotte de pêche lointaine',color:R},{text:'Conflits historiques de l\u2019Atlantique Nord',color:B},{text:'Zones de pêche disputées ou pillées',color:Y},{text:'Grandes pêcheries (anchois, thon)',color:G}]});
}
if (set === 'forets') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'fo-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-20,0]), title:'Les forêts du monde : grands massifs et fronts de déforestation', k:1.4,
  fills:[
    {ids:['076','604','170','068','862','218','328','740'],color:G,op:0.45},
    {ids:['180','178','266','120','140','226'],color:G,op:0.45},
    {ids:['360','458','598'],color:G,op:0.45},
    {ids:['124','643'],color:B,op:0.25},
  ],
  lines:[{coords:[[-62,-9],[-56,-10],[-50,-7],[-47,-4]],color:R,width:3,dash:'5 3'}],
  labels:[{at:[-35,20],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-130,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[-48.5,-1.45],label:'Belém (COP30)',color:W,r:4.5,dx:8,dy:4},
    {at:[-47,-9.5],label:'Arc de la déforestation',color:R,r:0.01,dx:6,dy:4},
    {at:[-76,-1],label:'Yasuní',color:Y,r:4,dx:-8,dy:-10,anchor:'end'},
    {at:[-73.5,-2.5],label:'Putumayo (caoutchouc)',color:P,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[-55.1,-3.8],label:'Fordlândia',color:P,r:3.5,dx:0,dy:-12,anchor:'middle'},
    {at:[-63,-17],label:'Bolivie (incendies)',color:R,r:4.5,dx:-8,dy:14,anchor:'end'},
    {at:[22,-1],label:'Bassin du Congo',color:G,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[15.3,-4.3],label:'Kinshasa',color:W,r:3.5,dx:-8,dy:10,anchor:'end'},
    {at:[113.5,0.5],label:'Bornéo (huile de palme)',color:R,r:5,dx:-8,dy:-10,anchor:'end'},
    {at:[116.7,-0.97],label:'Nusantara',color:W,r:3.5,dx:8,dy:10},
    {at:[102,0.5],label:'Sumatra',color:R,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[143,-6],label:'Papouasie',color:G,r:0.01,dx:0,dy:18,anchor:'middle'},
    {at:[-100,56],label:'Forêt boréale (incendies du Canada)',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
    {at:[100,62],label:'Taïga sibérienne',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Grands pays forestiers tropicaux',color:G},{text:'Forêts boréales',color:B},{text:'Fronts de déforestation et d\u2019incendies',color:R},{text:'Lieux historiques du caoutchouc',color:P}]});
}
if (set === 'drogues') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'dg-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-20,0]), title:'La géopolitique des drogues : production, routes et marchés', k:1.4,
  fills:[
    {ids:['170','604','068'],color:G,op:0.5},
    {ids:['004','104'],color:O,op:0.5},
    {ids:['484'],color:R,op:0.4},
    {ids:['760'],color:P,op:0.45},
    {ids:['840'],color:B,op:0.3},
  ],
  lines:[
    {coords:[[-75,5],[-80,10],[-88,15],[-100,22],[-105,30],[-98,36]],color:G,width:2.4},
    {coords:[[-80,-2],[-80,8],[-78,20],[-77,27]],color:G,width:2},
    {coords:[[-74,4],[-60,8],[-40,10],[-17,12],[-5,20],[0,30],[2,40],[4,51]],color:G,width:2.2,dash:'6 3'},
    {coords:[[-75,8],[-50,25],[-20,40],[-9,43],[3,50.5],[4.4,51.2]],color:G,width:2.2},
    {coords:[[66,34],[58,32],[50,35],[40,39],[29,41],[22,43],[15,47],[6,51]],color:O,width:2.2},
    {coords:[[36.5,34],[40,30],[46.7,24.6]],color:P,width:2.2},
  ],
  labels:[{at:[-35,25],text:'ATLANTIQUE',fs:11},{at:[80,-32],text:'OCÉAN INDIEN',fs:11},{at:[-140,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[-74,4.6],label:'Colombie (coca)',color:G,r:5,dx:10,dy:16},
    {at:[-80,-2.2],label:'Guayaquil',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[-103.3,20.7],label:'Mexique (cartels, fentanyl)',color:R,r:5,dx:-30,dy:22,anchor:'middle'},
    {at:[-66.9,10.5],label:'Venezuela',color:W,r:3.5,dx:6,dy:-8},
    {at:[-15.6,11.9],label:'Guinée-Bissau',color:Y,r:4,dx:6,dy:14},
    {at:[4.4,51.2],label:'Anvers, Rotterdam',color:B,r:4.5,dx:8,dy:-6},
    {at:[66,34],label:'Afghanistan (pavot)',color:O,r:5,dx:10,dy:-10},
    {at:[97,21],label:'Myanmar (1er producteur d\u2019opium)',color:O,r:5,dx:8,dy:4},
    {at:[121,31],label:'Chine (précurseurs du fentanyl)',color:R,r:4.5,dx:8,dy:-8},
    {at:[36.5,34],label:'Syrie (captagon)',color:P,r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[46.7,24.6],label:'Golfe',color:P,r:3.5,dx:8,dy:8},
    {at:[-98,38],label:'États-Unis (1er marché)',color:B,r:0.01,dx:0,dy:0,anchor:'middle'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Coca et routes de la cocaïne',color:G},{text:'Pavot et route des Balkans',color:O},{text:'Drogues de synthèse (fentanyl)',color:R},{text:'Captagon',color:P},{text:'Grands marchés',color:B}]});
}
if (set === 'dollar') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'dl-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La géographie monétaire du monde : dollar, euro, yuan et crises de la dette', k:1.4,
  fills:[
    {ids:['840','218','222','591'],color:B,op:0.45},
    {ids:['040','056','191','196','233','246','250','276','300','372','380','428','440','442','470','528','620','703','705','724','100'],color:Y,op:0.4},
    {ids:['204','854','384','624','466','562','686','768','120','140','148','178','226','266'],color:O,op:0.4},
    {ids:['076','643','356','156','710','818','231','364','784','360'],color:R,op:0.3},
  ],
  lines:[],
  labels:[{at:[-40,25],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[-74,40.7],label:'New York (Fed, Wall Street)',color:B,r:5,dx:8,dy:-6},
    {at:[-71.3,44.26],label:'Bretton Woods (1944)',color:W,r:3.5,dx:-8,dy:-10,anchor:'end'},
    {at:[8.7,50.1],label:'Francfort (BCE)',color:Y,r:4.5,dx:-4,dy:20,anchor:'middle'},
    {at:[-0.1,51.5],label:'Londres (City)',color:W,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[121.5,31.2],label:'Shanghai (yuan, CIPS)',color:R,r:4.5,dx:8,dy:4},
    {at:[-58.4,-34.6],label:'Argentine (défauts)',color:P,r:5,dx:8,dy:6},
    {at:[-72.3,18.5],label:'Haïti (dette de 1825)',color:P,r:4,dx:-8,dy:10,anchor:'end'},
    {at:[35.5,33.9],label:'Liban',color:P,r:4,dx:-6,dy:-6,anchor:'end'},
    {at:[80,7],label:'Sri Lanka',color:P,r:4,dx:8,dy:8},
    {at:[28.3,-15.4],label:'Zambie',color:P,r:4,dx:8,dy:6},
    {at:[32.3,30.6],label:'Suez (1956)',color:W,r:3.5,dx:8,dy:10},
    {at:[46.7,24.7],label:'Riyad (pétrodollar)',color:B,r:4,dx:8,dy:8},
    {at:[37.6,55.75],label:'Moscou (réserves gelées)',color:R,r:4.5,dx:8,dy:-8},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Dollar (États-Unis et pays dollarisés)',color:B},{text:'Zone euro (21 pays en 2026)',color:Y},{text:'Zones franc CFA',color:O},{text:'Membres des BRICS',color:R},{text:'Crises de la dette',color:P}]});
}
if (set === 'sanctions') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'sn-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Le monde des sanctions en 2026 : qui sanctionne, qui est sanctionné', k:1.4,
  fills:[
    {ids:['840','124','826','392','036','554','410','578','756'],color:B,op:0.35},
    {ids:['040','056','191','196','233','246','250','276','300','372','380','428','440','442','528','620','703','705','724','100','203','208','348','616','642','752'],color:B,op:0.35},
    {ids:['643','364','408','112'],color:R,op:0.45},
    {ids:['192','104','004','729'],color:O,op:0.45},
    {ids:['862','760'],color:G,op:0.4},
  ],
  lines:[],
  labels:[{at:[-40,25],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[-77,38.9],label:'Washington (OFAC)',color:B,r:5,dx:8,dy:10},
    {at:[4.35,50.85],label:'Bruxelles (UE, Euroclear, SWIFT)',color:B,r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[37.6,55.75],label:'Russie : 21 paquets européens',color:R,r:5,dx:8,dy:-8},
    {at:[51.4,35.7],label:'Iran (snapback 2025)',color:R,r:4.5,dx:8,dy:8},
    {at:[125.7,39],label:'Corée du Nord',color:R,r:4.5,dx:8,dy:-4},
    {at:[-82.4,23.1],label:'Cuba (embargo depuis 1962)',color:O,r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[-66.9,10.5],label:'Venezuela (allègements 2026)',color:G,r:4.5,dx:8,dy:8},
    {at:[36.3,33.5],label:'Syrie (levée 2025)',color:G,r:4.5,dx:-8,dy:12,anchor:'end'},
    {at:[28,-26],label:'Afrique du Sud (apartheid)',color:W,r:4,dx:8,dy:6},
    {at:[44.4,33.3],label:'Irak (1990-2003)',color:W,r:4,dx:6,dy:16},
    {at:[12.5,41.9],label:'Italie (1935)',color:W,r:3.5,dx:4,dy:16},
    {at:[139.7,35.7],label:'Japon (1941)',color:W,r:3.5,dx:8,dy:10},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'États qui sanctionnent (États-Unis, UE, alliés)',color:B},{text:'Sous sanctions maximales',color:R},{text:'Autres régimes de sanctions',color:O},{text:'Sanctions levées ou allégées',color:G},{text:'Cas historiques',color:W}]});
}
if (set === 'otan') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'ot-carte', res:'110m', w:1100, h:860, proj:d3.geoConicConformal().rotate([-12,0]).parallels([40,65]), fit:{type:'MultiPoint',coordinates:[[-38,31],[46,33],[-30,71],[50,71]]}, title:'L\'Alliance atlantique en 2026 : 32 membres et le front oriental', k:1.4,
  fills:[
    {ids:['840','124','826','250','056','528','442','578','208','352','380','620','304'],color:B,op:0.45},
    {ids:['300','792','276','724'],color:G,op:0.45},
    {ids:['616','203','348','100','233','428','440','642','703','705','008','191','499','807'],color:Y,op:0.4},
    {ids:['246','752'],color:P,op:0.5},
    {ids:['643','112'],color:R,op:0.4},
    {ids:['804','498','268'],color:O,op:0.35},
  ],
  lines:[],
  labels:[{at:[-22,45],text:'ATLANTIQUE NORD',fs:12},{at:[-30,52],text:'← États-Unis et Canada (fondateurs)',fs:11}],
  markers:[
    {at:[4.4,50.85],label:'Bruxelles (siège)',color:B,r:4.5,dx:-10,dy:2,anchor:'end'},
    {at:[3.9,50.5],label:'Mons (SHAPE)',color:B,r:3.5,dx:-10,dy:16,anchor:'end'},
    {at:[4.3,52.08],label:'La Haye 2025 (5 %)',color:W,r:3.5,dx:-10,dy:-10,anchor:'end'},
    {at:[32.85,39.93],label:'Ankara 2026',color:W,r:4,dx:6,dy:14},
    {at:[-38,70],label:'Groenland (crise de 2026)',color:O,r:0.01,dx:0,dy:0},
    {at:[20.5,54.7],label:'Kaliningrad',color:R,r:4,dx:-6,dy:14,anchor:'end'},
    {at:[23.5,54.0],label:'Trouée de Suwałki',color:Y,r:3.5,dx:8,dy:10},
    {at:[30.5,50.45],label:'Ukraine',color:O,r:4,dx:8,dy:6},
    {at:[37.6,55.75],label:'Moscou',color:R,r:4.5,dx:8,dy:-4},
    {at:[-14.6,64],label:'Islande (sans armée)',color:B,r:3.5,dx:-8,dy:-8,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Membres fondateurs (1949)',color:B},{text:'Élargissements de guerre froide (1952-1982)',color:G},{text:'Élargissements à l\'Est (1999-2020)',color:Y},{text:'Finlande (2023) et Suède (2024)',color:P},{text:'Russie et Biélorussie',color:R},{text:'Partenaires candidats (Ukraine, Moldavie, Géorgie)',color:O}]});
}
if (set === 'renseignement') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'rs-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les grandes puissances du renseignement et quelques opérations célèbres', k:1.4,
  fills:[
    {ids:['840','826','124','036','554'],color:B,op:0.45},
    {ids:['250','276','528','578','752','246','616','392','410'],color:G,op:0.35},
    {ids:['376'],color:P,op:0.6},
    {ids:['643','156','364','408'],color:R,op:0.4},
  ],
  lines:[],
  labels:[{at:[-40,25],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[-77.15,38.95],label:'Langley (CIA), Fort Meade (NSA)',color:B,r:5,dx:-8,dy:-8,anchor:'end'},
    {at:[-2.1,51.9],label:'Cheltenham (GCHQ), Bletchley Park',color:B,r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[133.7,-23.8],label:'Pine Gap',color:B,r:4,dx:8,dy:4},
    {at:[2.4,48.87],label:'Paris (DGSE)',color:G,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[37.6,55.75],label:'Moscou (FSB, SVR, GRU)',color:R,r:5,dx:8,dy:-6},
    {at:[116.4,39.9],label:'Pékin (MSS)',color:R,r:5,dx:8,dy:-4},
    {at:[34.8,32.1],label:'Tel-Aviv (Mossad)',color:P,r:4.5,dx:-8,dy:-10,anchor:'end'},
    {at:[51.4,35.7],label:'Téhéran 2026',color:R,r:4,dx:8,dy:-8},
    {at:[73.2,34.2],label:'Abbottabad 2011',color:W,r:3.5,dx:2,dy:20},
    {at:[-82.4,22.5],label:'Cuba 1962 (U-2)',color:W,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[-66.9,10.5],label:'Caracas 2026',color:W,r:3.5,dx:8,dy:8},
    {at:[30.5,50.45],label:'Ukraine (Toile d\'araignée 2025)',color:Y,r:4,dx:8,dy:12},
    {at:[35.5,33.9],label:'Liban (bipeurs 2024)',color:W,r:3.5,dx:-8,dy:40,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Five Eyes',color:B},{text:'Autres grands services alliés',color:G},{text:'Israël',color:P},{text:'Grands services adverses',color:R},{text:'Opérations célèbres',color:W}]});
}
if (set === 'armement') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'ar-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Le commerce mondial des armes (2021-2025) : exportateurs et importateurs', k:1.4,
  fills:[
    {ids:['840'],color:B,op:0.5},
    {ids:['250','276','380','826','724','752','528'],color:G,op:0.45},
    {ids:['643'],color:R,op:0.45},
    {ids:['156'],color:O,op:0.45},
    {ids:['376','792','410'],color:P,op:0.5},
  ],
  lines:[],
  labels:[{at:[-40,25],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[-100,33],label:'États-Unis : 42 %',color:B,r:0.01,dx:0,dy:0},
    {at:[2.3,46.5],label:'France : 9,8 %',color:G,r:4.5,dx:-8,dy:6,anchor:'end'},
    {at:[10,51.5],label:'Allemagne : 5,7 %',color:G,r:4,dx:-10,dy:-10,anchor:'end'},
    {at:[60,58],label:'Russie : 6,8 % (−64 %)',color:R,r:0.01,dx:0,dy:0},
    {at:[103,35],label:'Chine',color:O,r:0.01,dx:0,dy:0},
    {at:[31,49],label:'Ukraine : 9,7 % des importations',color:Y,r:5,dx:8,dy:-4},
    {at:[78,22],label:'Inde : 2e importateur',color:Y,r:5,dx:8,dy:-8},
    {at:[45,24],label:'Arabie saoudite : 6,8 %',color:Y,r:5,dx:-8,dy:14,anchor:'end'},
    {at:[51.2,25.3],label:'Qatar : 6,4 %',color:Y,r:4,dx:4,dy:26},
    {at:[69,30],label:'Pakistan',color:Y,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[30,26.5],label:'Égypte',color:Y,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[19.5,52],label:'Pologne',color:Y,r:4,dx:6,dy:-8},
    {at:[139,36],label:'Japon',color:Y,r:4,dx:8,dy:4},
    {at:[134,-25],label:'Australie',color:Y,r:4,dx:8,dy:4},
    {at:[35,31.5],label:'Israël',color:P,r:0.01,dx:-6,dy:-6,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'États-Unis, premier exportateur',color:B},{text:'Exportateurs européens',color:G},{text:'Russie, en net recul',color:R},{text:'Chine',color:O},{text:'Puissances montantes (Israël, Turquie, Corée du Sud)',color:P},{text:'Grands importateurs',color:Y}]});
}
if (set === 'mercenaires') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'mc-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Mercenaires et sociétés militaires privées : des condottieri à l\'Africa Corps', k:1.4,
  fills:[
    {ids:['466','140','434','854','562','729'],color:R,op:0.45},
    {ids:['760','508','450'],color:R,op:0.22},
    {ids:['368','004'],color:B,op:0.45},
    {ids:['332','180','694','024','598'],color:O,op:0.4},
  ],
  lines:[],
  labels:[{at:[-22,-32],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[11.2,43.8],label:'Italie : condottieri (XIVe-XVe s.)',color:W,r:3.5,dx:-8,dy:16,anchor:'end'},
    {at:[8.2,46.8],label:'Suisse : mercenaires (XVe-XIXe s.)',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[9.5,51],label:'Hesse (1776)',color:W,r:3.5,dx:6,dy:-8},
    {at:[39.7,47.2],label:'Rostov : mutinerie de Wagner (2023)',color:R,r:4.5,dx:8,dy:-4},
    {at:[-12,20],label:'Mali : Wagner puis Africa Corps',color:R,r:0.01,dx:0,dy:0},
    {at:[20.9,6.6],label:'Centrafrique',color:R,r:0.01,dx:0,dy:0},
    {at:[17,27],label:'Libye',color:R,r:0.01,dx:0,dy:0},
    {at:[30,15],label:'Soudan : Colombiens pour les FSR',color:R,r:0.01,dx:0,dy:0},
    {at:[44.4,33.3],label:'Irak : Blackwater (2007)',color:B,r:4.5,dx:8,dy:8},
    {at:[-72.3,18.6],label:'Haïti : Vectus Global (2025)',color:O,r:4.5,dx:-8,dy:-6,anchor:'end'},
    {at:[29.2,-1.7],label:'Goma : mercenaires roumains (2025)',color:O,r:4,dx:8,dy:6},
    {at:[-11.8,8.5],label:'Sierra Leone : Executive Outcomes (1995)',color:O,r:0.01,dx:-6,dy:0,anchor:'end'},
    {at:[43.3,-11.7],label:'Comores : Bob Denard',color:Y,r:4,dx:8,dy:8},
    {at:[26,-11],label:'Katanga (1960-1963)',color:Y,r:4,dx:-8,dy:10,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Wagner puis Africa Corps (présence récente)',color:R},{text:'Grands marchés des SMP occidentales',color:B},{text:'Autres interventions de sociétés privées',color:O},{text:'Les « affreux » des années 1960-1990',color:Y},{text:'Mercenariat historique en Europe',color:W}]});
}
if (set === 'drones') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'dn-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les drones militaires : producteurs et grandes frappes (1982-2026)', k:1.4,
  fills:[
    {ids:['840'],color:B,op:0.45},
    {ids:['156'],color:O,op:0.45},
    {ids:['792','376'],color:P,op:0.55},
    {ids:['364','643'],color:R,op:0.4},
    {ids:['804'],color:Y,op:0.55},
  ],
  lines:[],
  labels:[{at:[-40,25],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[35.9,33.8],label:'Bekaa 1982',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[44.4,33.3],label:'Bagdad 2020 (Soleimani)',color:W,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[49.7,25.9],label:'Abqaiq 2019',color:W,r:3.5,dx:8,dy:10},
    {at:[44,15.5],label:'Yémen : 2002, puis Houthis',color:W,r:3.5,dx:-8,dy:22,anchor:'end'},
    {at:[70,33],label:'Zones tribales pakistanaises',color:W,r:3.5,dx:8,dy:4},
    {at:[46.8,39.8],label:'Haut-Karabakh 2020',color:W,r:3.5,dx:8,dy:-8},
    {at:[37.2,19.6],label:'Port-Soudan 2025',color:W,r:3.5,dx:-8,dy:2,anchor:'end'},
    {at:[22.5,52.5],label:'Pologne 2025',color:Y,r:4,dx:-8,dy:10,anchor:'end'},
    {at:[12.6,55.6],label:'Copenhague 2025',color:Y,r:3.5,dx:-8,dy:-14,anchor:'end'},
    {at:[103.1,52.7],label:'Toile d\'araignée 2025',color:Y,r:4,dx:8,dy:-6},
    {at:[121,23.7],label:'Taïwan',color:W,r:3.5,dx:8,dy:6},
    {at:[51.4,35.7],label:'Iran : Shahed',color:R,r:4,dx:8,dy:-6},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'États-Unis (Predator, Reaper)',color:B},{text:'Chine (Wing Loong, essaims)',color:O},{text:'Turquie et Israël (TB2, Heron)',color:P},{text:'Iran et Russie (Shahed, Geran)',color:R},{text:'Ukraine, laboratoire de la guerre des drones',color:Y},{text:'Frappes célèbres',color:W}]});
}
if (set === 'sante') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'sg-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Épidémies et géopolitique de la santé : de la peste noire à Ebola 2026', k:1.4,
  fills:[
    {ids:['840','032'],color:R,op:0.4},
    {ids:['324','694','430'],color:O,op:0.5},
    {ids:['586','004'],color:Y,op:0.45},
  ],
  lines:[],
  labels:[{at:[-40,25],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[6.14,46.2],label:'Genève (OMS)',color:B,r:5,dx:-8,dy:-8,anchor:'end'},
    {at:[35.4,45.0],label:'Caffa 1347 (peste noire)',color:W,r:3.5,dx:8,dy:-6},
    {at:[114.3,30.6],label:'Wuhan 2019 (Covid-19)',color:W,r:4,dx:8,dy:4},
    {at:[114.2,22.3],label:'Hong Kong 2003 (SRAS)',color:W,r:3.5,dx:8,dy:12},
    {at:[-99.1,19.4],label:'Mexico 2009 (H1N1)',color:W,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[-72.3,18.6],label:'Haïti 2010 (choléra)',color:W,r:3.5,dx:8,dy:-4},
    {at:[-35,-8],label:'Brésil 2015 (Zika)',color:W,r:3.5,dx:-8,dy:6,anchor:'end'},
    {at:[15.3,-4.3],label:'Kinshasa (origine du VIH)',color:W,r:3.5,dx:6,dy:16},
    {at:[30.2,1.6],label:'Ituri 2026 (Ebola Bundibugyo)',color:R,r:4.5,dx:8,dy:-6},
    {at:[44.1,1.7],label:'Somalie 1977 (dernier cas de variole)',color:G,r:4,dx:8,dy:18},
    {at:[39.8,21.4],label:'Arabie 2012 (MERS)',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'États sortis de l\'OMS (États-Unis, Argentine)',color:R},{text:'Épidémie d\'Ebola 2014-2016',color:O},{text:'Derniers foyers de polio sauvage',color:Y},{text:'Grandes épidémies et origines',color:W},{text:'Éradication de la variole',color:G}]});
}
if (set === 'democraties') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'dt-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Démocraties et autocraties : la carte des basculements (2020-2026)', k:1.4,
  fills:[
    {ids:['156','643','364','408','112','192','760','784','682','704'],color:R,op:0.45},
    {ids:['466','854','562','324','624','450','266','729','104','148'],color:O,op:0.5},
    {ids:['840','348','222','268','688','356','792'],color:Y,op:0.4},
    {ids:['050','068','072','320','480','144'],color:G,op:0.5},
  ],
  lines:[],
  labels:[{at:[-40,25],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[23.7,37.97],label:'Athènes (Ve s. av. J.-C.)',color:W,r:3.5,dx:6,dy:16},
    {at:[-75.2,39.95],label:'Philadelphie 1787',color:W,r:3.5,dx:8,dy:4},
    {at:[2.35,48.86],label:'Paris 1789',color:W,r:3.5,dx:-8,dy:2,anchor:'end'},
    {at:[13.4,52.5],label:'Berlin 1989',color:W,r:3.5,dx:-4,dy:-10,anchor:'end'},
    {at:[10.2,36.8],label:'Tunis 2011',color:W,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[19.04,47.5],label:'Budapest 2026',color:G,r:4,dx:8,dy:6},
    {at:[116.4,39.9],label:'Pékin 1989',color:R,r:4,dx:8,dy:4},
    {at:[37.6,55.75],label:'Moscou',color:R,r:4,dx:8,dy:-4},
    {at:[-77.0,38.9],label:'Washington 6 janv. 2021',color:Y,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[-15.6,11.86],label:'Bissau 2025',color:O,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[47.5,-18.9],label:'Antananarivo 2025',color:O,r:3.5,dx:8,dy:4},
    {at:[90.4,23.8],label:'Dacca 2024-2026',color:G,r:3.5,dx:8,dy:10},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Autocraties fermées ou hégémoniques',color:R},{text:'Régimes militaires issus de coups d\'État',color:O},{text:'Démocraties en recul (selon V-Dem ou Freedom House)',color:Y},{text:'Transitions ou redressements démocratiques',color:G}]});
}
if (set === 'information') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'gi-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'La guerre de l\'information : propagande, censure et ingérences', k:1.4,
  fills:[
    {ids:['156','643','364','408','112','232'],color:R,op:0.45},
    {ids:['250','276','498','051','348','642','840'],color:Y,op:0.4},
    {ids:['466','854','562','140'],color:O,op:0.5},
  ],
  lines:[],
  labels:[{at:[-5,20],text:'AFRIQUE',fs:11},{at:[75,12],text:'OCÉAN INDIEN',fs:11},{at:[90,52],text:'ASIE',fs:11},{at:[0,56],text:'EUROPE',fs:10}],
  markers:[
    {at:[8.27,50.0],label:'Mayence 1455 (Gutenberg)',color:W,r:3.5,dx:-8,dy:-14,anchor:'end'},
    {at:[12.65,51.87],label:'Wittenberg 1517',color:W,r:3.5,dx:-10,dy:2,anchor:'end'},
    {at:[11.58,48.14],label:'Munich 1951 (Radio Free Europe)',color:B,r:3.5,dx:8,dy:22},
    {at:[30.3,59.94],label:'Saint-Pétersbourg (IRA, 2013)',color:R,r:4,dx:8,dy:-6},
    {at:[37.6,55.75],label:'Moscou (RT, GRU)',color:R,r:4,dx:8,dy:10},
    {at:[116.4,39.9],label:'Pékin (censure)',color:R,r:4,dx:8,dy:4},
    {at:[51.4,35.7],label:'Téhéran (coupures d\'Internet)',color:R,r:4,dx:8,dy:12},
    {at:[51.53,25.29],label:'Doha (Al Jazeera, 1996)',color:B,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[-77.0,38.9],label:'Washington (VOA démantelée 2025)',color:Y,r:4,dx:6,dy:30},
    {at:[-122.1,37.4],label:'Silicon Valley (plateformes)',color:B,r:4,dx:6,dy:-36},
    {at:[-1.5,12.37],label:'Sahel : campagnes prorusses',color:O,r:3.5,dx:-8,dy:16,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Régimes de censure et de propagande d\'État',color:R},{text:'Cibles d\'ingérences récentes (élections)',color:Y},{text:'Espaces des campagnes prorusses en Afrique',color:O},{text:'Médias et plateformes globaux',color:B},{text:'Repères historiques',color:W}]});
}
if (set === 'crime') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'mf-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Mafias, cartels et économies criminelles dans le monde', k:1.4,
  fills:[
    {ids:['484','170','218','332','862','604','068'],color:R,op:0.45},
    {ids:['104','116','418'],color:O,op:0.5},
    {ids:['380','392'],color:P,op:0.45},
    {ids:['784'],color:B,op:0.5},
  ],
  lines:[],
  labels:[{at:[-5,20],text:'AFRIQUE',fs:11},{at:[75,12],text:'OCÉAN INDIEN',fs:11},{at:[90,52],text:'ASIE',fs:11},{at:[0,56],text:'EUROPE',fs:10}],
  markers:[
    {at:[13.36,38.12],label:'Palerme (Cosa Nostra)',color:P,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[16.3,38.6],label:'Calabre (\'Ndrangheta)',color:P,r:3.5,dx:8,dy:12},
    {at:[14.25,40.85],label:'Naples (Camorra)',color:P,r:3.5,dx:8,dy:-4},
    {at:[4.4,51.2],label:'Anvers et Rotterdam (cocaïne)',color:Y,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[-87.6,41.9],label:'Chicago 1920-1931 (Al Capone)',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[-107.4,24.8],label:'Culiacán (Sinaloa)',color:R,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[-79.9,-2.2],label:'Guayaquil',color:R,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[-72.3,18.55],label:'Port-au-Prince (gangs)',color:R,r:4,dx:8,dy:-4},
    {at:[-89.2,13.7],label:'San Salvador (maras)',color:R,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[135.2,34.7],label:'Kobe (Yamaguchi-gumi)',color:P,r:3.5,dx:8,dy:4},
    {at:[114.2,22.3],label:'Hong Kong (triades)',color:W,r:3.5,dx:8,dy:10},
    {at:[98.5,16.7],label:'Myawaddy (centres d\'escroquerie)',color:O,r:4,dx:-8,dy:18,anchor:'end'},
    {at:[103.5,10.6],label:'Sihanoukville',color:O,r:3.5,dx:-8,dy:24,anchor:'end'},
    {at:[55.3,25.2],label:'Dubaï (blanchiment)',color:B,r:4,dx:8,dy:12},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Amériques : cartels, gangs et violence criminelle',color:R},{text:'Mékong : industrie des escroqueries en ligne',color:O},{text:'Mafias historiques (Italie, Japon)',color:P},{text:'Places de blanchiment',color:B},{text:'Ports d\'entrée de la cocaïne en Europe',color:Y}]});
}
if (set === 'sport') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'jo-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Sport et géopolitique : grands événements, boycotts et puissances', k:1.4,
  fills:[
    {ids:['840','124','484'],color:G,op:0.4},
    {ids:['682','634','784'],color:P,op:0.5},
    {ids:['643','112'],color:R,op:0.4},
    {ids:['504','724','620'],color:Y,op:0.45},
  ],
  lines:[],
  labels:[{at:[-5,20],text:'AFRIQUE',fs:11},{at:[75,12],text:'OCÉAN INDIEN',fs:11},{at:[90,52],text:'ASIE',fs:11},{at:[0,56],text:'EUROPE',fs:10}],
  markers:[
    {at:[23.7,37.97],label:'Athènes 1896',color:W,r:3.5,dx:8,dy:6},
    {at:[13.4,52.5],label:'Berlin 1936',color:W,r:3.5,dx:-6,dy:-10,anchor:'end'},
    {at:[11.58,48.14],label:'Munich 1972',color:W,r:3.5,dx:8,dy:10},
    {at:[2.35,48.86],label:'Paris 2024',color:B,r:3.5,dx:-8,dy:-4,anchor:'end'},
    {at:[9.19,45.46],label:'Milan-Cortina 2026',color:B,r:3.5,dx:-8,dy:24,anchor:'end'},
    {at:[37.6,55.75],label:'Moscou 1980',color:R,r:4,dx:8,dy:-4},
    {at:[39.7,43.6],label:'Sotchi 2014',color:R,r:3.5,dx:8,dy:6},
    {at:[116.4,39.9],label:'Pékin 2008 et 2022',color:O,r:4,dx:8,dy:4},
    {at:[-118.24,34.05],label:'Los Angeles 1984 et 2028',color:B,r:4,dx:6,dy:16},
    {at:[-99.1,19.4],label:'Mexico 1968',color:W,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[-74.07,40.8],label:'New York : finale 2026',color:G,r:4,dx:8,dy:-4},
    {at:[-56.2,-34.9],label:'Montevideo 1930',color:W,r:3.5,dx:8,dy:4},
    {at:[51.53,25.29],label:'Doha 2022',color:P,r:3.5,dx:8,dy:12},
    {at:[46.7,24.7],label:'Riyad (Mondial 2034)',color:P,r:4,dx:-8,dy:6,anchor:'end'},
    {at:[28.0,-26.2],label:'Johannesburg 2010',color:W,r:3.5,dx:8,dy:4},
    {at:[153.0,-27.5],label:'Brisbane 2032',color:B,r:3.5,dx:-8,dy:4,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Hôtes de la Coupe du monde 2026',color:G},{text:'Monarchies du Golfe : stratégie sportive',color:P},{text:'Russie et Biélorussie suspendues',color:R},{text:'Hôtes de la Coupe du monde 2030',color:Y},{text:'Grands Jeux olympiques récents ou à venir',color:B}]});
}
if (set === 'diasporas') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'dp-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Diasporas et soft power : des peuples dispersés et des puissances d\'attraction', k:1.4,
  fills:[
    {ids:['356','156','484','608','050','566'],color:O,op:0.45},
    {ids:['051','422','372'],color:P,op:0.45},
    {ids:['840','410','392','250','826'],color:B,op:0.35},
    {ids:['784','682','634'],color:Y,op:0.45},
  ],
  lines:[],
  labels:[{at:[-5,20],text:'AFRIQUE',fs:11},{at:[75,12],text:'OCÉAN INDIEN',fs:11},{at:[90,52],text:'ASIE',fs:11},{at:[0,56],text:'EUROPE',fs:10}],
  markers:[
    {at:[-118.3,34.1],label:'Hollywood',color:B,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[126.98,37.57],label:'Séoul (hallyu)',color:B,r:4,dx:8,dy:-4},
    {at:[72.88,19.08],label:'Bombay (Bollywood)',color:O,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[2.35,48.86],label:'Paris 1883 (Alliance française)',color:B,r:3.5,dx:8,dy:-12},
    {at:[44.5,40.18],label:'Erevan',color:P,r:3.5,dx:8,dy:-6},
    {at:[35.5,33.89],label:'Beyrouth',color:P,r:3.5,dx:-8,dy:12,anchor:'end'},
    {at:[-122.85,49.19],label:'Surrey 2023 (meurtre de Nijjar)',color:R,r:4,dx:8,dy:-6},
    {at:[28.98,41.01],label:'Istanbul (séries turques)',color:W,r:3.5,dx:8,dy:10},
    {at:[55.3,25.2],label:'Dubaï (90 % d\'étrangers)',color:Y,r:4,dx:8,dy:12},
    {at:[120.98,14.6],label:'Manille (travailleurs émigrés)',color:O,r:3.5,dx:-8,dy:18,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Grands pays d\'émigration et de diasporas',color:O},{text:'Nations dont la diaspora dépasse ou égale la population',color:P},{text:'Grandes puissances de soft power',color:B},{text:'Pays d\'immigration de travail du Golfe',color:Y},{text:'Répression transnationale',color:R}]});
}
if (set === 'guerre') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'ag-monde', res:'50m', w:1100, h:640, proj:d3.geoNaturalEarth1().rotate([-55,0]), fit:{type:'MultiPoint',coordinates:[[-22,4],[124,4],[-22,64],[124,64]]}, title:'L\'art de la guerre : grandes batailles et penseurs de la stratégie', k:1.4,
  fills:[],
  lines:[],
  labels:[{at:[-5,20],text:'AFRIQUE',fs:11},{at:[75,12],text:'OCÉAN INDIEN',fs:11},{at:[90,52],text:'ASIE',fs:11},{at:[0,56],text:'EUROPE',fs:10}],
  markers:[
    {at:[23.97,38.12],label:'Marathon (-490)',color:Y,r:4,dx:8,dy:8},
    {at:[16.13,41.3],label:'Cannes (-216)',color:Y,r:4,dx:9,dy:-6},
    {at:[16.76,49.13],label:'Austerlitz 1805',color:O,r:4,dx:4,dy:18,anchor:'middle'},
    {at:[4.4,50.68],label:'Waterloo 1815',color:O,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[5.39,49.16],label:'Verdun 1916',color:R,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[44.5,48.7],label:'Stalingrad 1942-1943',color:R,r:4.5,dx:10,dy:6},
    {at:[36.2,51.7],label:'Koursk 1943',color:R,r:4,dx:8,dy:-8},
    {at:[105.0,21.4],label:'Diên Biên Phu 1954',color:P,r:4.5,dx:-10,dy:4,anchor:'end'},
    {at:[47.0,29.5],label:'Tempête du désert 1991',color:B,r:4,dx:-10,dy:4,anchor:'end'},
    {at:[38.0,48.6],label:'Bakhmout 2023',color:R,r:4,dx:-6,dy:18,anchor:'middle'},
    {at:[56.3,26.6],label:'Ormuz 2026',color:B,r:4.5,dx:10,dy:6},
    {at:[120.6,31.3],label:'Royaume de Wu (Sun Tzu)',color:W,r:4.5,dx:-10,dy:18,anchor:'end'},
    {at:[13.4,52.5],label:'Berlin (Clausewitz)',color:W,r:4,dx:4,dy:-10,anchor:'middle'},
    {at:[-3.7,40.4],label:'Espagne 1808 (guérilla)',color:G,r:4,dx:-6,dy:18,anchor:'middle'},
    {at:[69.2,34.5],label:'Afghanistan 1979-2021',color:P,r:4.5,dx:10,dy:4},
  ],
      lk:1.05, lpos:'bl', legend:[{text:'Batailles antiques',color:Y},{text:'Guerres napoléoniennes',color:O},{text:'Guerres totales et front de l\'Est',color:R},{text:'Guerres modernes et aéronavales',color:B},{text:'Guerres révolutionnaires et insurrections',color:P},{text:'Penseurs de la stratégie',color:W}]});
}
if (set === 'afghanistan') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'af-carte', res:'50m', w:1000, h:760, bbox:[59.5,28.6,76,39.6], title:'L\'Afghanistan : carrefour montagneux entre Asie centrale, Iran et sous-continent', k:1.3,
  fills:[{ids:['004'],color:O,op:0.35},{ids:['586'],color:G,op:0.25},{ids:['364'],color:P,op:0.2},{ids:['762','860','795'],color:B,op:0.2}],
  lines:[],
  labels:[{at:[66,33.6],text:'AFGHANISTAN',fs:15},{at:[70.5,30.0],text:'PAKISTAN',fs:13},{at:[60.4,33.2],text:'IRAN',fs:12},{at:[61.5,38.3],text:'TURKMÉNISTAN',fs:11},{at:[66.5,38.9],text:'OUZBÉKISTAN',fs:11},{at:[70.5,38.6],text:'TADJIKISTAN',fs:11},{at:[66.2,35.5],text:'HINDOU KOUCH',fs:10}],
  markers:[
    {at:[69.17,34.53],label:'Kaboul',color:W,r:5.5,dx:-10,dy:16,anchor:'end'},
    {at:[69.27,34.95],label:'Bagram',color:B,r:4,dx:9,dy:-4},
    {at:[69.7,35.4],label:'Panjshir',color:G,r:4,dx:8,dy:-6},
    {at:[65.71,31.61],label:'Kandahar',color:R,r:5,dx:9,dy:4},
    {at:[62.2,34.35],label:'Hérat',color:W,r:4.5,dx:9,dy:4},
    {at:[67.11,36.71],label:'Mazar-e Charif',color:W,r:4.5,dx:-9,dy:-6,anchor:'end'},
    {at:[70.45,34.43],label:'Jalalabad',color:W,r:4,dx:-4,dy:-10,anchor:'middle'},
    {at:[67.82,34.82],label:'Bamiyan',color:Y,r:4,dx:-9,dy:-6,anchor:'end'},
    {at:[70.18,34.1],label:'Tora Bora',color:R,r:4,dx:-9,dy:12,anchor:'end'},
    {at:[71.1,34.1],label:'Passe de Khyber',color:Y,r:4,dx:6,dy:-10},
    {at:[71.58,34.01],label:'Peshawar',color:W,r:4,dx:-2,dy:20,anchor:'middle'},
    {at:[73.05,33.69],label:'Islamabad',color:W,r:4.5,dx:9,dy:4},
    {at:[67.0,30.18],label:'Quetta',color:W,r:4,dx:9,dy:4},
    {at:[64.36,31.6],label:'Helmand',color:R,r:4,dx:-9,dy:14,anchor:'end'},
    {at:[73.5,37.0],label:'Corridor du Wakhan',color:Y,r:4,dx:-6,dy:-10,anchor:'end'},
    {at:[68.87,36.73],label:'Kunduz',color:W,r:4,dx:9,dy:-4},
    {at:[70.9,34.9],label:'Kounar (séisme 2025)',color:R,r:4,dx:9,dy:-8},
    {at:[62.5,30.9],label:'Nimroz',color:R,r:4,dx:9,dy:4},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Capitales et grandes villes',color:W},{text:'Combats, attentats, frappes',color:R},{text:'Sites historiques et passages',color:Y},{text:'Ancienne base américaine',color:B},{text:'Résistance anti-taliban',color:G}]});
}
if (set === 'brics') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'bx-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les BRICS et le Sud global en 2026 : membres, partenaires et G7', k:1.4,
  fills:[{ids:['076','643','356','156','710'],color:R,op:0.6},{ids:['818','231','364','784','360'],color:O,op:0.55},{ids:['682'],color:Y,op:0.5},{ids:['112','068','398','192','458','764','800','860','566','704'],color:G,op:0.45},{ids:['840','124','826','250','276','380','392'],color:B,op:0.4}],
  lines:[],
  labels:[{at:[-38,12],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[60.6,56.8],label:'Iekaterinbourg 2009',color:W,r:3.5,dx:8,dy:-6},
    {at:[49.1,55.8],label:'Kazan 2024',color:W,r:3.5,dx:-8,dy:-8,anchor:'end'},
    {at:[121.5,31.2],label:'Shanghai (NDB)',color:W,r:4,dx:8,dy:4},
    {at:[77.2,28.6],label:'New Delhi 2026',color:W,r:4.5,dx:-8,dy:-8,anchor:'end'},
    {at:[28.0,-26.2],label:'Johannesburg 2023',color:W,r:3.5,dx:8,dy:4},
    {at:[-43.2,-22.9],label:'Rio 2025',color:W,r:3.5,dx:8,dy:8},
    {at:[-38.5,-3.7],label:'Fortaleza 2014',color:W,r:3.5,dx:8,dy:-4},
    {at:[107.6,-6.9],label:'Bandung 1955',color:Y,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[20.46,44.8],label:'Belgrade 1961',color:Y,r:3.5,dx:-8,dy:4,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Membres fondateurs',color:R},{text:'Nouveaux membres (2024-2025)',color:O},{text:'Arabie saoudite (adhésion ambiguë)',color:Y},{text:'Pays partenaires (2025)',color:G},{text:'G7',color:B},{text:'Sommets et conférences',color:W}]});
}
if (set === 'kurdes') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'kd-carte', res:'50m', w:1000, h:760, bbox:[34.5,30.5,50,41], title:'Le Kurdistan : un peuple partagé entre quatre États', k:1.3,
  fills:[],
  polys:[{coords:[[37.0,37.0],[38.5,38.5],[40,39.6],[42.5,39.8],[44.3,39.4],[45.5,38.2],[46.3,36.5],[47.5,35.0],[46.5,34.0],[45.5,34.3],[44.5,35.2],[43.0,35.8],[41.5,36.3],[40.0,36.6],[38.5,36.6],[37.0,37.0]],color:Y,op:0.3}],
  lines:[],
  labels:[{at:[36.2,39.6],text:'TURQUIE',fs:13},{at:[38.6,34.6],text:'SYRIE',fs:13},{at:[42.6,32.6],text:'IRAK',fs:13},{at:[48.6,33.0],text:'IRAN',fs:13},{at:[43.3,37.9],text:'KURDISTAN',fs:12}],
  markers:[
    {at:[40.23,37.91],label:'Diyarbakır',color:R,r:5,dx:-9,dy:-6,anchor:'end'},
    {at:[44.01,36.19],label:'Erbil',color:B,r:5,dx:9,dy:4},
    {at:[45.43,35.56],label:'Souleimaniye',color:B,r:4.5,dx:9,dy:4},
    {at:[45.99,35.18],label:'Halabja 1988',color:R,r:4.5,dx:9,dy:10},
    {at:[44.39,35.47],label:'Kirkouk',color:Y,r:4.5,dx:-9,dy:10,anchor:'end'},
    {at:[43.13,36.34],label:'Mossoul',color:W,r:4,dx:-9,dy:4,anchor:'end'},
    {at:[41.87,36.32],label:'Sinjar (Yézidis)',color:R,r:4,dx:0,dy:17,anchor:'middle'},
    {at:[38.36,36.89],label:'Kobané 2014-2015',color:G,r:4.5,dx:-9,dy:-8,anchor:'end'},
    {at:[41.23,37.05],label:'Qamichli',color:G,r:4,dx:-2,dy:16,anchor:'middle'},
    {at:[40.75,36.5],label:'Hassaké',color:G,r:4,dx:-9,dy:12,anchor:'end'},
    {at:[39.0,35.95],label:'Raqqa',color:G,r:4,dx:-9,dy:4,anchor:'end'},
    {at:[36.87,36.51],label:'Afrin',color:G,r:4,dx:-9,dy:4,anchor:'end'},
    {at:[43.5,37.4],label:'Monts Qandil',color:Y,r:4,dx:9,dy:-8},
    {at:[45.72,36.76],label:'Mahabad 1946',color:P,r:4.5,dx:9,dy:4},
    {at:[47.0,35.31],label:'Sanandaj',color:P,r:4,dx:9,dy:4},
    {at:[43.38,38.5],label:'Van',color:R,r:4,dx:9,dy:4},
    {at:[44.36,33.31],label:'Bagdad',color:W,r:4.5,dx:9,dy:4},
    {at:[36.29,33.51],label:'Damas',color:W,r:4.5,dx:9,dy:4},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Zone de peuplement kurde (approximative)',color:Y},{text:'Turquie : guerre du PKK, villes kurdes',color:R},{text:'Irak : région autonome du Kurdistan',color:B},{text:'Syrie : Nord-Est (ex-Rojava)',color:G},{text:'Iran : Kurdistan iranien',color:P}]});
}
if (set === 'diplomatie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'gn-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-10,0]), title:'Les grandes négociations de l\'histoire : de Westphalie à Islamabad', k:1.4,
  fills:[],
  lines:[],
  labels:[{at:[-38,12],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-150,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[7.6,52.0],label:'Westphalie 1648',color:Y,r:3.5,dx:-8,dy:-14,anchor:'end'},
    {at:[16.37,48.2],label:'Vienne 1815 et 2015',color:Y,r:3.5,dx:8,dy:-6},
    {at:[2.13,48.8],label:'Versailles 1919, Paris 2015',color:O,r:3.5,dx:-8,dy:4,anchor:'end'},
    {at:[34.16,44.5],label:'Yalta 1945',color:O,r:3.5,dx:8,dy:8},
    {at:[-122.4,37.8],label:'San Francisco 1945',color:O,r:3.5,dx:0,dy:17,anchor:'middle'},
    {at:[-77.5,39.6],label:'Camp David 1978',color:B,r:3.5,dx:-4,dy:-12,anchor:'end'},
    {at:[24.94,60.17],label:'Helsinki 1975',color:B,r:3.5,dx:8,dy:-6},
    {at:[10.75,59.9],label:'Oslo 1993',color:G,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[-84.2,39.76],label:'Dayton 1995',color:G,r:3.5,dx:-6,dy:30,anchor:'middle'},
    {at:[135.77,35.0],label:'Kyoto 1997',color:G,r:3.5,dx:8,dy:4},
    {at:[51.53,25.29],label:'Doha 2020',color:P,r:3.5,dx:-4,dy:-10,anchor:'middle'},
    {at:[34.33,27.9],label:'Charm el-Cheikh 2025',color:P,r:3.5,dx:-8,dy:14,anchor:'end'},
    {at:[73.05,33.69],label:'Islamabad 2026',color:R,r:4,dx:8,dy:-4},
    {at:[54.37,24.45],label:'Abu Dhabi 2026',color:R,r:4,dx:8,dy:12},
    {at:[6.14,46.2],label:'Genève',color:W,r:3.5,dx:4,dy:16,anchor:'middle'},
    {at:[-74.0,40.7],label:'New York (ONU)',color:W,r:3.5,dx:8,dy:4},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Congrès européens (1648-1815)',color:Y},{text:'Conférences des guerres mondiales',color:O},{text:'Guerre froide',color:B},{text:'Après 1990',color:G},{text:'Médiations du Golfe et de l\'Égypte',color:P},{text:'Négociations de 2026',color:R},{text:'Capitales de la diplomatie multilatérale',color:W}]});
}
if (set === 'routessoie') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'nr-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1().rotate([-30,0]), title:'Les nouvelles routes de la soie : corridors terrestres, route maritime et grands projets', k:1.4,
  fills:[{ids:['156'],color:R,op:0.45},{ids:['380','591'],color:P,op:0.5}],
  lines:[
    {coords:[[108.9,34.3],[103.8,36.1],[87.6,43.8],[80.4,44.2],[76.9,43.2],[71.4,51.2],[61.4,55.2],[37.6,55.75],[27.6,53.9],[21.0,52.2],[13.4,52.5],[6.76,51.43]],color:O,width:2.6},
    {coords:[[75.99,39.47],[74.5,36.3],[73.05,33.69],[67.0,30.2],[62.33,25.13]],color:O,width:2.2,dash:'6 4'},
    {coords:[[121.5,31.2],[119.3,26.1],[114.2,22.3],[109,12],[104.0,1.3],[98,5.5],[81.12,6.12],[73,8],[62.33,25.13],[57,20],[50,13],[43.15,11.6],[43,12.8],[38,20],[32.5,29.9],[32.3,31.3],[28,34],[23.6,37.9],[18,40],[12.3,45.4]],color:B,width:2.6,dash:'8 4'},
    {coords:[[43,12.8],[48,4],[39.67,-4.05]],color:B,width:2,dash:'8 4'},
  ],
  labels:[{at:[-25,28],text:'ATLANTIQUE',fs:11},{at:[75,-25],text:'OCÉAN INDIEN',fs:11},{at:[-115,-20],text:'PACIFIQUE',fs:11},{at:[60,47],text:'Ceinture terrestre',fs:10},{at:[68,-4],text:'Route maritime',fs:10}],
  markers:[
    {at:[108.9,34.3],label:'Xi\'an',color:W,r:4,dx:8,dy:10},
    {at:[71.4,51.2],label:'Astana 2013',color:Y,r:4,dx:8,dy:-6},
    {at:[80.4,44.2],label:'Khorgos',color:W,r:3.5,dx:8,dy:12},
    {at:[6.76,51.43],label:'Duisbourg',color:W,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[23.6,37.9],label:'Le Pirée',color:G,r:4,dx:8,dy:10},
    {at:[43.15,11.6],label:'Djibouti',color:G,r:4,dx:8,dy:10},
    {at:[62.33,25.13],label:'Gwadar (CPEC)',color:G,r:4,dx:-8,dy:14,anchor:'end'},
    {at:[81.12,6.12],label:'Hambantota',color:R,r:4,dx:8,dy:12},
    {at:[39.67,-4.05],label:'Mombasa',color:G,r:4,dx:8,dy:4},
    {at:[102.6,17.97],label:'Vientiane',color:G,r:3.5,dx:8,dy:-4},
    {at:[106.8,-6.2],label:'Jakarta-Bandung',color:G,r:3.5,dx:8,dy:10},
    {at:[106.8,-6.2],label:'Jakarta 2013',color:Y,r:0,dx:8,dy:-4},
    {at:[-77.27,-11.58],label:'Chancay',color:G,r:4,dx:8,dy:4},
    {at:[-79.9,9.0],label:'Panama (sortie 2025)',color:P,r:4,dx:8,dy:-6},
    {at:[12.5,41.9],label:'Italie (sortie 2023)',color:P,r:3.5,dx:-8,dy:12,anchor:'end'},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'Chine',color:R},{text:'Ceinture économique terrestre',color:O},{text:'Route maritime de la soie',color:B},{text:'Grands ports et projets',color:G},{text:'Lancement en 2013',color:Y},{text:'Pays sortis de l\'initiative',color:P},{text:'Hambantota, symbole du « piège de la dette »',color:R}]});
}
if (set === 'paradisfiscaux') {
const R='#ff5a5f', O='#ffa24a', Y='#ffd84a', B='#5ec2ff', G='#7bd389', W='#fff', P='#c58cff';
map({ name:'pf-monde', res:'110m', w:1100, h:600, proj:d3.geoNaturalEarth1(), title:'La géographie des paradis fiscaux et des places offshore', k:1.4,
  fills:[{ids:['840'],color:B,op:0.35},{ids:['826'],color:P,op:0.45},{ids:['756','442','528','372'],color:O,op:0.55},{ids:['643'],color:R,op:0.25}],
  labels:[{at:[-35,20],text:'ATLANTIQUE',fs:11},{at:[80,-32],text:'OCÉAN INDIEN',fs:11},{at:[-140,0],text:'PACIFIQUE',fs:11}],
  markers:[
    {at:[-75.5,39.2],label:'Delaware',color:B,r:4,dx:8,dy:4},
    {at:[-100.3,44.4],label:'Dakota du Sud (trusts)',color:B,r:4,dx:-8,dy:-6,anchor:'end'},
    {at:[-81.3,19.3],label:'Îles Caïmans',color:P,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[-64.6,18.4],label:'Îles Vierges britanniques',color:P,r:4,dx:8,dy:10},
    {at:[-64.75,32.3],label:'Bermudes',color:P,r:4,dx:8,dy:-4},
    {at:[-77.35,25.05],label:'Bahamas',color:Y,r:3.5,dx:-8,dy:-6,anchor:'end'},
    {at:[-79.5,9.0],label:'Panama',color:Y,r:4,dx:-8,dy:8,anchor:'end'},
    {at:[-0.09,51.51],label:'City de Londres',color:P,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[8.5,47.4],label:'Suisse',color:O,r:4,dx:10,dy:6},
    {at:[33.4,35.1],label:'Chypre',color:Y,r:3.5,dx:8,dy:-4},
    {at:[55.3,25.2],label:'Dubaï',color:Y,r:4,dx:8,dy:4},
    {at:[57.5,-20.2],label:'Maurice',color:Y,r:3.5,dx:8,dy:4},
    {at:[103.8,1.35],label:'Singapour',color:Y,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[114.2,22.3],label:'Hong Kong',color:Y,r:4,dx:8,dy:4},
    {at:[168.3,-17.7],label:'Vanuatu',color:R,r:4,dx:-8,dy:4,anchor:'end'},
    {at:[-170.7,-14.3],label:'Samoa américaines',color:R,r:4,dx:8,dy:4},
    {at:[134.6,7.5],label:'Palaos',color:R,r:3.5,dx:8,dy:-4},
  ],
  lk:1.05, lpos:'bl', legend:[{text:'États-Unis : Delaware, trusts et FATCA',color:B},{text:'Royaume-Uni et sa « toile » offshore',color:P},{text:'Paradis européens (Suisse, Luxembourg, Pays-Bas, Irlande)',color:O},{text:'Autres places offshore',color:Y},{text:'Liste noire de l\'UE (octobre 2026)',color:R}]});
map({ name:'pf-europe', res:'50m', w:900, h:760, proj:d3.geoConicConformal().rotate([-10,0]).center([0,48]).parallels([40,55]), bbox:[-12,34,36,61], title:'L\'Europe offshore : la toile britannique et les paradis du continent', k:1.3,
  fills:[{ids:['826'],color:P,op:0.4},{ids:['756','442','528','372','438','492','470','196'],color:O,op:0.55}],
  markers:[
    {at:[-0.09,51.51],label:'City de Londres',color:P,r:4.5,dx:-8,dy:16,anchor:'end'},
    {at:[-2.13,49.21],label:'Jersey',color:P,r:4,dx:-8,dy:10,anchor:'end'},
    {at:[-2.58,49.45],label:'Guernesey',color:P,r:4,dx:-8,dy:-4,anchor:'end'},
    {at:[-4.5,54.2],label:'Île de Man',color:P,r:4,dx:8,dy:-4},
    {at:[-5.35,36.14],label:'Gibraltar',color:P,r:4,dx:8,dy:10},
    {at:[-6.26,53.35],label:'Dublin',color:O,r:4,dx:-8,dy:12,anchor:'end'},
    {at:[4.9,52.37],label:'Amsterdam',color:O,r:4,dx:8,dy:-4},
    {at:[6.13,49.61],label:'Luxembourg',color:O,r:4,dx:8,dy:-2},
    {at:[8.54,47.37],label:'Zurich',color:O,r:4,dx:-6,dy:-8,anchor:'end'},
    {at:[6.14,46.2],label:'Genève',color:O,r:4,dx:-8,dy:10,anchor:'end'},
    {at:[9.52,47.14],label:'Liechtenstein',color:O,r:4,dx:8,dy:-6},
    {at:[7.42,43.74],label:'Monaco',color:O,r:4,dx:8,dy:10},
    {at:[1.52,42.51],label:'Andorre',color:Y,r:3.5,dx:-8,dy:10,anchor:'end'},
    {at:[14.51,35.9],label:'Malte',color:O,r:4,dx:8,dy:4},
    {at:[33.4,35.1],label:'Chypre',color:O,r:4,dx:-8,dy:-8,anchor:'end'},
    {at:[24.75,59.43],label:'Tallinn (Danske)',color:R,r:4,dx:8,dy:4},
  ],
  lk:1.05, lpos:'tl', legend:[{text:'Royaume-Uni et dépendances de la Couronne',color:P},{text:'Paradis et places financières de l\'UE et de Suisse',color:O},{text:'Micro-États',color:Y},{text:'Grand scandale de blanchiment',color:R}]});
}
console.log('ok', set);
