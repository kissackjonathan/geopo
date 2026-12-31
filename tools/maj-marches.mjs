// Robot de l'onglet Marchés. Usage : node tools/maj-marches.mjs <dossier>
// Écrit <dossier>/marches.json. Lancé par .github/workflows/donnees.yml. Aucune dépendance, aucune clé.
// Une source en panne ne casse rien : on garde les dernières valeurs, avec leur date, et on le note dans `etat`.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const J = 864e5;
// Plusieurs symboles : le premier qui répond est utilisé, `etf` signale un équivalent affiché comme tel dans l'app.
export const COURS = {
  or: [{ sym: 'GC=F' }],
  cuivre: [{ sym: 'HG=F' }],
  fer: [{ sym: 'TIO=F' }],
  petrole: [{ sym: 'BZ=F' }],
  gaz: [{ sym: 'TTF=F' }],
  tesla: [{ sym: 'TSLA' }],
  apple: [{ sym: 'AAPL' }],
  sp500: [{ sym: '^GSPC' }],
  nasdaq: [{ sym: '^NDX' }],
  dow: [{ sym: '^DJI' }],
  msci: [{ sym: '^990100-USD-STRD' }, { sym: 'URTH', etf: 'ETF iShares MSCI World (URTH)' }],
  // Yahoo cote l'indice MSCI émergents mais sans historique : c'est donc l'ETF qui sert, tant que ça dure.
  emergents: [{ sym: '^891800-USD-STRD' }, { sym: 'EEM', etf: 'ETF iShares MSCI Emerging Markets (EEM)' }],
  shanghai: [{ sym: '000001.SS' }],
  hangseng: [{ sym: '^HSI' }],
  inde: [{ sym: '^NSEI' }],
  bresil: [{ sym: '^BVSP' }],
  stoxx: [{ sym: '^STOXX50E' }],
  cac: [{ sym: '^FCHI' }],
  dax: [{ sym: '^GDAXI' }],
  ftse: [{ sym: '^FTSE' }],
  nikkei: [{ sym: '^N225' }],
  bitcoin: [{ sym: 'BTC-USD' }],
};

async function get(url, essais = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (i >= essais - 1) throw e;
      await new Promise(ok => setTimeout(ok, 5000 * (i + 1)));
    }
  }
}
const net = v => +v.toPrecision(7);

// Un point par jour sur un an, un par semaine avant : assez fin pour un écran de téléphone.
export function alleger(points) {
  const fin = points.at(-1)[0];
  return points.filter(([j], i) => fin - j <= 370 || Math.floor(points[i + 1][0] / 7) !== Math.floor(j / 7));
}

export function lireYahoo(json) {
  const r = json?.chart?.result?.[0], m = r?.meta;
  const clos = r?.indicators?.quote?.[0]?.close;
  if (!m || !clos) throw new Error('réponse illisible');
  const jour = t => Math.floor((t + (m.gmtoffset || 0)) / 86400); // jour de la place de cotation
  const parJour = new Map();
  r.timestamp.forEach((t, i) => { if (clos[i] > 0) parJour.set(jour(t), net(clos[i])); });
  let auj = -Infinity, prix = null, heure = null;
  if (m.regularMarketPrice > 0 && m.regularMarketTime) { auj = jour(m.regularMarketTime); prix = net(m.regularMarketPrice); heure = m.regularMarketTime * 1000; }
  // Pour le minerai de fer, la cotation en direct de Yahoo est absente ou figée en 2021 alors que les clôtures sont à jour :
  // dès qu'une clôture est plus récente que la cotation, c'est elle qui compte, et on n'a que son jour.
  const dernier = Math.max(...parJour.keys());
  if (dernier > auj) { auj = dernier; prix = parJour.get(dernier); heure = null; }
  const avant = [...parJour].filter(([j]) => j < auj).sort((a, b) => a[0] - b[0]);
  if (avant.length < 20) throw new Error('historique trop court');
  return { prix, heure, jour: auj, veille: avant.at(-1)[1], s: alleger([...avant, [auj, prix]]) };
}

export function lireFred(csv) {
  return csv.trim().split('\n').slice(1).map(l => l.split(',')).filter(([d, v]) => /^\d{4}-\d\d-\d\d$/.test(d) && v?.trim() && Number.isFinite(+v))
    .map(([d, v]) => [Date.parse(d) / J, +v]);
}
// La Fed fixe une fourchette : on ne garde que les jours où elle change. Entrée : [jour, borne basse, borne haute].
export function paliers(jours) {
  if (!jours.length) throw new Error('réponse illisible');
  return { s: jours.filter((p, i) => !i || p[2] !== jours[i - 1][2] || p[1] !== jours[i - 1][1]), vu: jours.at(-1)[0] };
}

async function fred(depuis) {
  const [h, b] = await Promise.all(['DFEDTARU', 'DFEDTARL'].map(s => get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${s}&cosd=${depuis}`, 2)));
  const bas = new Map(lireFred(b));
  return { ...paliers(lireFred(h).filter(([j]) => bas.has(j)).map(([j, v]) => [j, bas.get(j), v])), src: 'FRED, Fed de Saint-Louis' };
}
// Secours : la Fed de New York publie la même fourchette chaque jour ouvré.
export function lireNewYork(json) {
  return paliers(json.refRates.filter(r => r.targetRateTo != null).map(r => [Date.parse(r.effectiveDate) / J, r.targetRateFrom, r.targetRateTo]).sort((a, b) => a[0] - b[0]));
}
async function newYork(depuis) {
  const url = `https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=${depuis}&endDate=${new Date().toISOString().slice(0, 10)}`;
  return { ...lireNewYork(JSON.parse(await get(url, 2))), src: 'Fed de New York' };
}

async function main() {
  const dossier = process.argv[2];
  if (!dossier) throw new Error('usage : node tools/maj-marches.mjs <dossier>');
  fs.mkdirSync(dossier, { recursive: true });
  const f = path.join(dossier, 'marches.json');
  let ancien = null;
  try { ancien = JSON.parse(fs.readFileSync(f)); } catch { /* premier passage */ }
  const cours = { ...ancien?.cours }, etat = {};
  let ok = 0;

  await Promise.all(Object.entries(COURS).map(async ([id, sources]) => {
    for (const { sym, etf } of sources) {
      try {
        const v = lireYahoo(JSON.parse(await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5y&interval=1d`)));
        cours[id] = { ...v, sym, ...(etf && { etf }) };
        etat[id] = 'ok'; ok++;
        break;
      } catch (e) { etat[id] = 'erreur : ' + e.message; console.error(id, sym, e.message); }
    }
  }));
  {
    const depuis = new Date(Date.now() - 6 * 365 * J).toISOString().slice(0, 10);
    for (const source of [fred, newYork]) {
      try { cours.fed = await source(depuis); etat.fed = 'ok'; ok++; break; } catch (e) { etat.fed = 'erreur : ' + e.message; console.error('fed', source.name, e.message); }
    }
  }

  console.log(`marchés : ${ok} cours sur ${Object.keys(COURS).length + 1}`, etat);
  if (ok) fs.writeFileSync(f, JSON.stringify({ maj: Date.now(), etat, cours }));
  // Un cours isolé en panne reste noté dans `etat` ; l'échec visible dans l'onglet Actions est pour une vraie panne.
  if (ok < Object.keys(COURS).length / 2 || etat.fed !== 'ok') process.exitCode = 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
