// Bump this version each time the app files change, so phones pick up the update.
const CACHE = 'geopo-v88';
const ASSETS = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'cours/catalogue.js',
  'cours/mers.html',
  'cours/petrole.html',
  'cours/img/petrole-reserves.svg',
  'cours/img/petrole-russie.svg',
  'cours/theories.html',
  'cours/img/grece-431.svg',
  'cours/img/otan-elargissements.svg',
  'cours/img/cuba-1962.svg',
  'cours/geopolitique.html',
  'cours/img/heartland-rimland.svg',
  'cours/img/grand-jeu.svg',
  'cours/img/chine-voisinage.svg',
  'cours/westphalie.html',
  'cours/img/europe-traites.svg',
  'cours/img/afrique-1914.svg',
  'cours/guerrefroide.html',
  'cours/img/monde-blocs.svg',
  'cours/img/rideau-de-fer.svg',
  'cours/colonisation.html',
  'cours/img/empires-1914.svg',
  'cours/img/traite-atlantique.svg',
  'cours/decolonisation.html',
  'cours/img/independances.svg',
  'cours/img/partition-inde.svg',
  'cours/neocolonialisme.html',
  'cours/img/zone-cfa.svg',
  'cours/img/routes-soie-afrique.svg',
  'cours/outremer.html',
  'cours/img/outremer-monde.svg',
  'cours/img/mayotte-comores.svg',
  'cours/monde1991.html',
  'cours/img/ex-yougoslavie.svg',
  'cours/img/conflits-1991.svg',
  'cours/etatsunis.html',
  'cours/img/usa-monde.svg',
  'cours/img/usa-expansion.svg',
  'cours/chine.html',
  'cours/img/chine-taiwan.svg',
  'cours/russie.html',
  'cours/img/russie-voisinage.svg',
  'cours/img/russie-expansion.svg',
  'cours/ue.html',
  'cours/img/ue-elargissements.svg',
  'cours/img/ue-cercles.svg',
  'cours/inde.html',
  'cours/img/inde-voisinage.svg',
  'cours/img/inde-ocean.svg',
  'cours/moyenorient.html',
  'cours/img/mo-carte.svg',
  'cours/img/mo-sykespicot.svg',
  'cours/img/mo-israel.svg',
  'cours/img/mo-iran2026.svg',
  'cours/afrique.html',
  'cours/img/afr-carte.svg',
  'cours/img/afr-ressources.svg',
  'cours/indopacifique.html', 'cours/img/ip-carte.svg', 'cours/img/ip-nordest.svg',
  'cours/ameriquelatine.html', 'cours/img/amlat-carte.svg', 'cours/img/amlat-ressources.svg',
  'cours/asiecentrale.html', 'cours/img/ac-carte.svg', 'cours/img/ac-caucase.svg',
  'cours/arctique.html', 'cours/img/arc-carte.svg', 'cours/img/arc-ressources.svg',
  'cours/energie.html', 'cours/img/en-gaz.svg', 'cours/img/en-transition.svg',
  'cours/metaux.html', 'cours/img/met-carte.svg', 'cours/img/met-blocs.svg',
  'cours/eau.html', 'cours/img/eau-carte.svg', 'cours/img/eau-nil.svg',
  'cours/alimentation.html', 'cours/img/alim-carte.svg', 'cours/img/alim-flux.svg',
  'cours/nucleaire.html', 'cours/img/nuc-carte.svg', 'cours/img/nuc-essais.svg',
  'cours/hybride.html', 'cours/img/hyb-europe.svg', 'cours/img/hyb-cyber.svg',
  'cours/terrorisme.html', 'cours/img/ter-carte.svg', 'cours/img/ter-sahel.svg',
  'cours/mondialisation.html', 'cours/img/mond-blocs.svg', 'cours/img/mond-chaines.svg',
  'cours/onu.html', 'cours/img/onu-carte.svg', 'cours/img/onu-europe.svg',
  'cours/climat.html', 'cours/img/clim-emetteurs.svg', 'cours/img/clim-risques.svg',
  'cours/migrations.html', 'cours/img/mig-carte.svg', 'cours/img/mig-routes.svg',
  'cours/espace.html', 'cours/img/esp-blocs.svg', 'cours/img/esp-bases.svg',
  'cours/technologies.html', 'cours/img/tech-puces.svg', 'cours/img/tech-asie.svg',
  'cours/europeest.html', 'cours/img/eo-carte.svg', 'cours/img/eo-mernoire.svg',
  'cours/iran.html', 'cours/img/ir-carte.svg', 'cours/img/ir-energie.svg',
  'cours/turquie.html', 'cours/img/tr-carte.svg', 'cours/img/tr-influence.svg',
  'cours/israel.html', 'cours/img/is-region.svg', 'cours/img/is-nord.svg',
  'cours/arabie.html', 'cours/img/sa-carte.svg', 'cours/img/sa-golfe.svg',
  'cours/japon.html', 'cours/img/jp-carte.svg', 'cours/img/jp-empire.svg',
  'cours/bresil.html', 'cours/img/br-carte.svg',
  'cours/pakistan.html', 'cours/img/pk-carte.svg', 'cours/img/pk-monde.svg',
  'cours/ormuz.html', 'cours/img/oz-carte.svg', 'cours/img/oz-flux.svg',
  'cours/malacca.html', 'cours/img/ml-carte.svg', 'cours/img/ml-routes.svg',
  'cours/suez.html', 'cours/img/sz-canal.svg', 'cours/img/sz-merrouge.svg',
  'cours/panama.html', 'cours/img/pa-canal.svg', 'cours/img/pa-region.svg',
  'cours/bosphore.html', 'cours/img/bs-detroits.svg', 'cours/img/bs-flux.svg',
  'cours/frontieres.html', 'cours/img/fn-monde.svg', 'cours/img/fn-europe.svg',
  'cours/droit.html', 'cours/img/dr-cpi.svg',
  'cours/religions.html', 'cours/img/rl-monde.svg', 'cours/img/rl-islam.svg',
  'cours/demographie.html', 'cours/img/dm-fecondite.svg', 'cours/img/dm-2050.svg',
  'cours/risque.html', 'cours/img/rk-carte.svg', 'cours/img/rk-expropriations.svg',
  'cours/guerresmondiales.html', 'cours/img/gm-front.svg', 'cours/img/gm-monde.svg',
  'cours/empires.html', 'cours/img/em-mediterranee.svg', 'cours/img/em-mongols.svg',
  'cours/france.html', 'cours/img/fr-monde.svg', 'cours/img/fr-afrique.svg',
  'cours/royaumeuni.html', 'cours/img/uk-monde.svg', 'cours/img/uk-iles.svg',
  'cours/allemagne.html', 'cours/img/de-division.svg', 'cours/img/de-europe.svg',
  'cours/coreedusud.html', 'cours/img/ks-carte.svg', 'cours/img/ks-defense.svg',
  'cours/indonesie.html', 'cours/img/id-carte.svg', 'cours/img/id-histoire.svg',
  'cours/australie.html', 'cours/img/au-carte.svg', 'cours/img/au-pacifique.svg',
  'cours/canada.html', 'cours/img/ca-carte.svg', 'cours/img/ca-commerce.svg',
  'cours/mexique.html', 'cours/img/mx-carte.svg', 'cours/img/mx-flux.svg',
  'cours/egypte.html', 'cours/img/eg-carte.svg', 'cours/img/eg-region.svg',
  'cours/nigeria.html', 'cours/img/ng-carte.svg', 'cours/img/ng-afrique.svg',
  'cours/afriquedusud.html', 'cours/img/za-carte.svg', 'cours/img/za-afrique.svg',
  'cours/ethiopie.html', 'cours/img/et-carte.svg', 'cours/img/et-corne.svg',
  'cours/maghreb.html', 'cours/img/mg-carte.svg', 'cours/img/mg-sahara.svg',
  'cours/sahel.html', 'cours/img/sh-carte.svg', 'cours/img/sh-puissances.svg',
  'cours/corne.html', 'cours/img/cr-somalie.svg', 'cours/img/cr-bases.svg',
  'cours/asean.html', 'cours/img/as-carte.svg', 'cours/img/as-conflits.svg',
  'cours/mediterranee.html', 'cours/img/me-carte.svg', 'cours/img/me-est.svg',
  'cours/oceanie.html', 'cours/img/oc-carte.svg', 'cours/img/oc-rivalites.svg',
  'cours/antarctique.html', 'cours/img/ant-revendications.svg', 'cours/img/ant-ocean.svg',
  'cours/caraibes.html', 'cours/img/cb-carte.svg', 'cours/img/cb-crises.svg',
  'cours/ukraine.html', 'cours/img/ua-front.svg',
  'cours/palestine.html', 'cours/img/pl-terrain.svg',
  'cours/taiwan.html', 'cours/img/tw-chaines.svg',
  'cours/corees.html', 'cours/img/co-peninsule.svg',
  'cours/cachemire.html', 'cours/img/km-carte.svg',
  'cours/syrie.html', 'cours/img/sy-carte.svg',
  'cours/yemen.html', 'cours/img/ye-carte.svg',
  'cours/soudan.html', 'cours/img/sd-carte.svg',
  'cours/rdc.html', 'cours/img/rd-kivu.svg',
  'cours/caucase.html', 'cours/img/cz-carte.svg',
  'cours/chypre.html', 'cours/img/cy-ile.svg',
  'cours/img/monde-detroits.svg',
  'cours/img/moyen-orient-routes.svg',
  'cours/img/ormuz-zoom.svg',
  'cours/img/mer-de-chine.svg',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

// Network first (so live data stays fresh), cache as fallback when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok && new URL(e.request.url).origin === location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./')))
  );
});
