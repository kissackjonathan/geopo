// Robot de la carte live. Usage : node tools/maj-donnees.mjs <dossier> [--tout]
// Écrit <dossier>/actu.json à chaque passage et <dossier>/pays.json une fois par jour (--tout force).
// Lancé toutes les heures par .github/workflows/donnees.yml. Aucune dépendance, aucune clé.
// Une source en panne ne casse rien : on garde ses dernières valeurs et on le note dans `etat`.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { detecteur } from './lexique-pays.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const { infos } = JSON.parse(fs.readFileSync(path.join(ICI, '..', 'carte', 'monde.json')));
const H = 3600e3;

async function get(url, type = 'text', essais = 2) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'geopo-map/1.0' }, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return type === 'json' ? await r.json() : type === 'buf' ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) {
      if (i >= essais - 1) throw e;
      await new Promise(ok => setTimeout(ok, 4000));
    }
  }
}

/* ---------- Chiffres : Banque mondiale et FMI ---------- */
const BM = { pop: 'SP.POP.TOTL', pib: 'NY.GDP.MKTP.CD', pibh: 'NY.GDP.PCAP.CD', def: 'MS.MIL.XPND.CD', defpib: 'MS.MIL.XPND.GD.ZS', soldats: 'MS.MIL.TOTL.P1', vie: 'SP.DYN.LE00.IN', chomage: 'SL.UEM.TOTL.ZS' };
// Le FMI donne l'année en cours (estimation), la Banque mondiale la dernière année publiée.
const FMI = { pib: ['NGDPD', 1e9], pibh: ['NGDPDPC', 1], croissance: ['NGDP_RPCH', 1], inflation: ['PCPIPCH', 1], dette: ['GGXWDG_NGDP', 1] };
const FMI_ISO = { UVK: 'XKX', WBG: 'PSE' };
const net = v => +(+v).toPrecision(5);

export function lireBM(json) {
  const o = {};
  for (const l of json?.[1] || []) if (infos[l.countryiso3code] && l.value != null) o[l.countryiso3code] = [net(l.value), +l.date, 'BM'];
  return o;
}
export function lireFMI(json, code, mult, annee) {
  const o = {};
  for (const [iso, serie] of Object.entries(json?.values?.[code] || {})) {
    const id = FMI_ISO[iso] || iso;
    if (!infos[id]) continue;
    const an = Object.keys(serie).map(Number).filter(a => a <= annee && serie[a] != null).sort((a, b) => b - a)[0];
    // Une série arrêtée depuis plus de trois ans n'est pas un chiffre actuel.
    if (an && annee - an <= 3) o[id] = [net(serie[an] * mult), an, 'FMI'];
  }
  return o;
}

/* ---------- Dirigeants et capitales : Wikidata ---------- */
// Les pages des pays gardent parfois un ancien dirigeant pendant des mois. On croise donc deux lectures :
// ce que dit la page du pays (P35, P6, P36) et qui occupe la fonction selon les pages des personnes (P39).
// La prise de fonction la plus récente l'emporte. Une requête par lecture, sinon le service refuse.
const FIN = `FILTER(?rank != wikibase:DeprecatedRank)
  FILTER NOT EXISTS { ?s pq:P582 ?fin }`;
const NOM = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,mul,en" . }';
// Le Kosovo n'a pas de code ISO officiel : on l'ajoute par son identifiant.
const PAYS = '{ ?c wdt:P298 ?iso } UNION { VALUES (?c ?iso) { (wd:Q1246 "XKX") } }';
const duPays = prop => `SELECT ?iso ?pLabel ?rank ?debut WHERE { ${PAYS} ?c p:${prop} ?s . ?s ps:${prop} ?p ; wikibase:rank ?rank . ${FIN} OPTIONAL { ?s pq:P580 ?debut } ${NOM} }`;
const desPersonnes = prop => `SELECT ?iso ?pLabel ?rank ?debut WHERE { ${PAYS} ?c wdt:${prop} ?o . ?p p:P39 ?s . ?s ps:P39 ?o ; pq:P580 ?debut ; wikibase:rank ?rank . FILTER(?debut > "1965-01-01T00:00:00Z"^^xsd:dateTime) ${FIN} FILTER NOT EXISTS { ?p wdt:P570 ?mort } ${NOM} }`;
async function wikidata() {
  const bindings = [];
  for (const [role, req] of [['etat', duPays('P35')], ['gouv', duPays('P6')], ['cap', duPays('P36')], ['etat', desPersonnes('P1906')], ['gouv', desPersonnes('P1313')]]) {
    const r = await get('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(req), 'json', 3);
    if (!r.results.bindings.length) throw new Error('réponse vide pour ' + role);
    for (const l of r.results.bindings) bindings.push({ ...l, role: { value: role } });
  }
  return { results: { bindings } };
}
export function lireWikidata(json, maintenant = Date.now()) {
  const o = {};
  for (const l of json?.results?.bindings || []) {
    const id = l.iso.value, role = l.role.value, nom = l.pLabel?.value;
    if (!infos[id] || !nom || /^Q\d+$/.test(nom)) continue;
    const d = l.debut?.value?.slice(0, 10) || '';
    if (d && Date.parse(d) > maintenant) continue; // élu mais pas encore en fonction
    const pref = l.rank.value.endsWith('PreferredRank') ? '1' : '0';
    // Pour une capitale, c'est le rang choisi par Wikidata qui compte, pas la date.
    const note = role === 'cap' ? pref + d : d + pref;
    const cur = (o[id] ||= {})[role];
    if (!cur || note > cur.note) o[id][role] = { nom, depuis: d, note };
    // Directions collégiales (Bosnie, Saint-Marin) : même jour, même rang.
    else if (role === 'etat' && d && note === cur.note && !cur.nom.includes(nom) && cur.nom.split(', ').length < 3) cur.nom += ', ' + nom;
  }
  for (const p of Object.values(o)) for (const r of Object.values(p)) delete r.note;
  return o;
}

async function majPays(ancien, etat) {
  const pays = structuredClone(ancien?.pays || {});
  const poser = (champ, vals, ecrase = true) => { for (const [id, v] of Object.entries(vals)) { const k = (pays[id] ||= {}).k ||= {}; if (ecrase || !k[champ] || k[champ][1] < v[1]) k[champ] = v; } };
  let ok = 0;
  const suivre = async (nom, f) => { try { const n = await f(); if (!n) throw new Error('réponse vide'); etat[nom] = 'ok'; ok++; } catch (e) { etat[nom] = 'erreur : ' + e.message; console.error(nom, e.message); } };
  await suivre('Banque mondiale', async () => {
    let n = 0;
    for (const [champ, code] of Object.entries(BM)) {
      const v = lireBM(await get(`https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&mrnev=1&per_page=400`, 'json'));
      n += Object.keys(v).length;
      poser(champ, v, !FMI[champ]);
    }
    return n;
  });
  await suivre('FMI', async () => {
    let n = 0;
    for (const [champ, [code, mult]] of Object.entries(FMI)) {
      const v = lireFMI(await get(`https://www.imf.org/external/datamapper/api/v1/${code}`, 'json'), code, mult, new Date().getUTCFullYear());
      n += Object.keys(v).length;
      poser(champ, v);
    }
    // Taïwan n'est pas dans la Banque mondiale : sa population vient du FMI.
    for (const [id, v] of Object.entries(lireFMI(await get('https://www.imf.org/external/datamapper/api/v1/LP', 'json'), 'LP', 1e6, new Date().getUTCFullYear()))) if (!pays[id]?.k?.pop) poser('pop', { [id]: v });
    return n;
  });
  await suivre('Wikidata', async () => {
    const v = lireWikidata(await wikidata());
    // Un résultat partiel ne doit pas effacer les dirigeants du monde entier.
    if (Object.values(v).filter(p => p.etat || p.gouv).length < 150) throw new Error('trop peu de dirigeants');
    for (const [id, p] of Object.entries(v)) (pays[id] ||= {}).d = p;
    return Object.keys(v).length;
  });
  return ok ? { pays, ok } : null;
}

/* ---------- Actualité : flux RSS ---------- */
export const FLUX = [
  ['France 24', 'https://www.france24.com/fr/rss'],
  ['France 24', 'https://www.france24.com/fr/moyen-orient/rss'],
  ['France 24', 'https://www.france24.com/fr/afrique/rss'],
  ['France 24', 'https://www.france24.com/fr/ameriques/rss'],
  ['France 24', 'https://www.france24.com/fr/asie-pacifique/rss'],
  ['France 24', 'https://www.france24.com/fr/europe/rss'],
  ['ONU Info', 'https://news.un.org/feed/subscribe/fr/news/all/rss.xml'],
];
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', rsquo: '’', laquo: '«', raquo: '»' };
const ent = s => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, c) => { if (c[0] !== '#') return ENT[c] ?? m; const n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : +c.slice(1); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''; });
const champ = (x, n) => { const m = x.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i')); return m ? ent(ent(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim() : ''; };

const THEMES = [
  ['conflit', /(?<!\p{L})(guerre|frappe|attaque|offensive|missile|drone|bombard|combat|cessez-le-feu|trêve|soldat|armée|militaire|attentat|rebelle|djihad|jihad|tué|morts|otage|nucléaire|front|milice|explosion|terroris)/iu],
  ['diplomatie', /(?<!\p{L})(sommet|accord|négoci|diplomat|ambassad|traité|onu(?!\p{L})|otan(?!\p{L})|g7(?!\p{L})|g20(?!\p{L})|brics(?!\p{L})|union européenne|alliance|visite|pourparler|médiation|résolution|conseil de sécurité|paix)/iu],
  ['economie', /(?<!\p{L})(droits de douane|sanction|pétrole|gaz(?!\p{L})|commerce|économi|inflation|dette|banque|baril|embargo|export|import|marché|terres rares|lithium|minerai|détroit)/iu],
  ['politique', /(?<!\p{L})(élection|président|premier ministre|gouvernement|parlement|coup d'état|putsch|manifest|opposition|référendum|vote|junte|démission|scrutin|loi(?!\p{L}))/iu],
];
const HORS = /(?<!\p{L})(football|handball|basket|ligue 1|ligue des champions|tennis|rugby|cyclisme|mercato|psg(?!\p{L})|jo(?!\p{L})|coupe du monde|coupe d'afrique|can 20\d\d|festival|chanteur|chanteuse|acteur|actrice|cinéma|musique|recette|horoscope|people|en images|en direct du)/iu;
const HORS_URL = /\/(sports?|culture|musique|cinema|vid[ée]o|podcasts?|emissions?|livres|mode|gastronomie)\//i;

export function lireRSS(xml, source, detecte, maintenant = Date.now()) {
  const res = [];
  for (const [bloc] of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const t = champ(bloc, 'title'), u = champ(bloc, 'link').replace(/[?#](utm|at_|xtor).*$/, ''), resume = champ(bloc, 'description');
    const d = Date.parse(champ(bloc, 'pubDate') || champ(bloc, 'dc:date'));
    if (!t || !/^https:\/\//.test(u) || !(d <= maintenant + H) || HORS.test(t) || HORS_URL.test(u)) continue;
    // Le titre décide ; le résumé ne sert que si le titre ne nomme aucun pays.
    let p = detecte(t);
    const cites = detecte(resume);
    if (!p.length) p = cites.slice(0, 2);
    const m = cites.filter(c => !p.includes(c)); // simplement évoqués : visibles dans la fiche du pays, pas en étiquette
    const g = THEMES.filter(([, re]) => re.test(t)).map(x => x[0]);
    const g2 = g.length ? g : THEMES.filter(([, re]) => re.test(resume)).map(x => x[0]);
    if (!p.length && !g.length) continue;
    if (!g2.length) continue; // ni conflit, ni diplomatie, ni économie, ni politique
    // La France seule, sans enjeu extérieur, relève surtout de la politique intérieure.
    const x = g.length * 2 + (g.includes('conflit') ? 2 : 0) + Math.min(p.length, 3) - (p.length === 1 && p[0] === 'FRA' ? 3 : 0);
    if (x < 0) continue;
    res.push({ t: t.slice(0, 220), u, s: source, d: Math.min(d, maintenant), p, ...(m.length && { m }), g: g2[0], x });
  }
  return res;
}

const cle = t => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').split(' ').filter(w => w.length > 3).slice(0, 7).join(' ');
export function fusion(anciens, nouveaux, maintenant = Date.now()) {
  const vus = new Set(), liens = new Set();
  return [...nouveaux, ...anciens].filter(a => maintenant - a.d < 7 * 24 * H).sort((a, b) => b.d - a.d)
    .filter(a => { const k = cle(a.t); if (liens.has(a.u) || (k && vus.has(k))) return false; liens.add(a.u); vus.add(k); return true; }).slice(0, 700);
}

/* ---------- Zones chaudes : GDELT, 24 dernières heures ---------- */
// Un zip GDELT contient un seul fichier : on lit l'en-tête local puis on décompresse.
export function dezip(b) {
  if (b.readUInt32LE(0) !== 0x04034b50) throw new Error('zip invalide');
  const debut = 30 + b.readUInt16LE(26) + b.readUInt16LE(28);
  const taille = b.readUInt32LE(18);
  const corps = taille ? b.subarray(debut, debut + taille) : b.subarray(debut);
  return (b.readUInt16LE(8) === 0 ? corps : zlib.inflateRawSync(corps, { maxOutputLength: 64e6 })).toString('utf8');
}
// Combats, tirs, frappes, attentats, violences de masse (codes CAMEO).
const VIOLENCES = /^(19[03456]|183|186|20)/;
// La presse locale de ces pays remplit GDELT de faits divers : on les écarte de cette couche.
const FAITS_DIVERS = new Set(['US', 'CA', 'AS', 'UK', 'EI', 'NZ', 'IC']);
export function pointsGDELT(tsvs, maintenant = Date.now()) {
  const jourMin = +new Date(maintenant - 3 * 24 * H).toISOString().slice(0, 10).replace(/-/g, '');
  const lieux = new Map();
  for (const tsv of tsvs) for (const l of tsv.split('\n')) {
    const c = l.split('\t');
    if (c.length < 61 || !['3', '4'].includes(c[51]) || +c[1] < jourMin || FAITS_DIVERS.has(c[53])) continue; // ville précise, fait récent
    const la = +c[56], lo = +c[57];
    if (!c[56] || !c[57] || !(Math.abs(la) <= 90) || !(Math.abs(lo) <= 180)) continue;
    let site;
    try { site = new URL(c[60].trim()).hostname; } catch { continue; }
    const k = la.toFixed(1) + ',' + lo.toFixed(1);
    const z = lieux.get(k) || { la: +la.toFixed(2), lo: +lo.toFixed(2), n: c[52].split(',')[0].trim().slice(0, 60), cc: c[53], tous: new Set(), viol: new Set() };
    z.tous.add(site);
    if (VIOLENCES.test(c[26])) z.viol.add(site);
    lieux.set(k, z);
  }
  const parPays = {};
  // Une capitale fait toujours parler d'elle : on ne garde que les lieux dont une bonne part des articles parle de violences.
  return [...lieux.values()].map(z => ({ ...z, m: z.viol.size })).filter(z => z.m >= 4 && z.m / z.tous.size >= 0.25).sort((a, b) => b.m - a.m)
    .filter(z => (parPays[z.cc] = (parPays[z.cc] || 0) + 1) <= 6).slice(0, 50)
    .map(({ la, lo, n, m }) => ({ la, lo, n, m }));
}
async function gdelt(maintenant) {
  const quart = 15 * 60e3, fin = Math.floor((maintenant - 5 * 60e3) / quart) * quart;
  const noms = Array.from({ length: 96 }, (_, i) => new Date(fin - i * quart).toISOString().replace(/\D/g, '').slice(0, 14));
  const tsvs = [];
  const suivant = async () => { while (noms.length) { const n = noms.shift(); try { tsvs.push(dezip(await get(`https://data.gdeltproject.org/gdeltv2/${n}.export.CSV.zip`, 'buf', 1))); } catch { /* un quart d'heure manquant n'est pas grave */ } } };
  await Promise.all(Array.from({ length: 6 }, suivant));
  if (tsvs.length < 48) throw new Error(`seulement ${tsvs.length} fichiers sur 96`);
  return pointsGDELT(tsvs, maintenant);
}

async function majActu(ancien) {
  const maintenant = Date.now(), etat = {}, detecte = detecteur(infos);
  const nouveaux = [];
  await Promise.all(FLUX.map(async ([source, url]) => {
    try {
      const a = lireRSS(await get(url), source, detecte, maintenant);
      nouveaux.push(...a);
      if (!a.length) throw new Error('aucun article lu');
      etat[source] = 'ok';
    } catch (e) { etat[source] ??= 'erreur : ' + e.message; console.error(source, url, e.message); }
  }));
  let points = ancien?.points || [], majPoints = ancien?.majPoints || null;
  try { points = await gdelt(maintenant); majPoints = maintenant; etat.GDELT = 'ok'; } catch (e) { etat.GDELT = 'erreur : ' + e.message; console.error('GDELT', e.message); }
  if (!Object.values(etat).includes('ok')) return null;
  return { maj: nouveaux.length ? maintenant : ancien?.maj || null, majPoints, etat, articles: fusion(ancien?.articles || [], nouveaux, maintenant), points };
}

async function main() {
  const dossier = process.argv[2];
  if (!dossier) throw new Error('usage : node tools/maj-donnees.mjs <dossier> [--tout]');
  fs.mkdirSync(dossier, { recursive: true });
  const lire = f => { try { return JSON.parse(fs.readFileSync(path.join(dossier, f))); } catch { return null; } };
  const ecrire = (f, o) => fs.writeFileSync(path.join(dossier, f), JSON.stringify(o));
  let echec = false;

  const actu = await majActu(lire('actu.json'));
  if (actu) { ecrire('actu.json', actu); console.log(`actu : ${actu.articles.length} articles, ${actu.points.length} points`, actu.etat); } else echec = true;

  const avant = lire('pays.json');
  const incomplet = avant && Object.values(avant.etat || {}).some(v => v !== 'ok');
  if (process.argv.includes('--tout') || !avant || Date.now() - avant.maj > (incomplet ? 3 : 20) * H) {
    const etat = {}, r = await majPays(avant, etat);
    if (r) { ecrire('pays.json', { maj: Date.now(), etat, pays: r.pays }); console.log(`pays : ${Object.keys(r.pays).length}`, etat); } else echec = true;
  }
  if (echec) process.exitCode = 1; // visible dans l'onglet Actions ; les anciens fichiers restent en place
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
