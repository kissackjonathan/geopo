// Onglet Podcast : liste des épisodes, lecteur, chapitres et texte synchronisé.
window.GeopoPodcast = (() => {
  const VITESSES = [1, 1.25, 1.5, 0.85];
  const L = GeopoLecteur, temps = L.temps;
  let episodes = null, courant = null, texteCourant = null, repliques = [];

  const $ = id => document.getElementById(id);
  const fichier = (ep, ext) => `podcast/episodes/${ep.id}.${ext}`;
  const piste = ep => ({
    cle: 'podcast/' + ep.id, genre: 'podcast', src: fichier(ep, 'mp3'), titre: ep.titre, album: dateLongue(ep.id),
    duree: ep.duree, memo: 'podcast-position-' + ep.id, lien: '#podcast/' + ep.id,
  });

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function bouton(cls, text, action) {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }
  function dateLongue(id) {
    return new Date(id.slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  async function afficher(id) {
    try {
      const res = await fetch('podcast/episodes.json');
      if (!res.ok) throw new Error(res.status);
      episodes = await res.json();
    } catch {
      if (!episodes) $('podcast-message').textContent = 'Impossible de charger les épisodes. Vérifie ta connexion puis réessaie.';
      return;
    }
    $('podcast-message').textContent = episodes.length ? '' : 'Aucun épisode pour le moment.';
    // L'épisode demandé, sinon celui déjà ouvert, sinon celui en cours de lecture, sinon le dernier paru.
    const ep = episodes.find(e => e.id === id) || courant
      || episodes.find(e => L.est(piste(e))) || episodes[0];
    if (ep && ep !== courant) choisir(ep);
    else dessinerListe();
  }

  function dessinerListe() {
    const autres = episodes.filter(e => e.id !== courant.id);
    $('podcast-autres').hidden = !autres.length;
    $('podcast-liste').replaceChildren(...autres.map(ep => {
      const b = el('a', 'card pod-episode');
      b.href = '#podcast/' + ep.id;
      b.append(el('span', 'cours-card-fam', dateLongue(ep.id)), el('strong', null, ep.titre), el('span', 'small', temps(ep.duree)));
      return b;
    }));
  }

  function choisir(ep) {
    courant = ep;
    texteCourant = null;
    repliques = [];
    $('pod-date').textContent = dateLongue(ep.id);
    $('pod-titre').textContent = ep.titre;
    $('pod-resume').textContent = ep.resume;
    $('pod-barre').max = ep.duree;
    $('pod-chapitres').replaceChildren(...ep.chapitres.map(([t, titre]) => {
      const b = bouton('pod-chapitre', null, () => aller(t, true));
      b.dataset.t = t;
      b.append(el('span', 'pod-temps', temps(t)), el('span', null, titre));
      return b;
    }));
    $('pod-texte').open = false;
    $('pod-texte-corps').textContent = '';
    $('pod-lecteur').hidden = false;
    peindre();
    dessinerListe();
  }

  const aller = (t, lire) => L.aller(piste(courant), t, lire);

  function dernier(liste, t) {
    let i = -1;
    while (i + 1 < liste.length && Number(liste[i + 1].dataset.t) <= t + 0.05) i++;
    return i;
  }
  function peindre() {
    if (!courant) return;
    const p = piste(courant), position = L.positionDe(p), joue = L.joue(p);
    const barre = $('pod-barre');
    barre.value = position;
    barre.setAttribute('aria-valuetext', `${temps(position)} sur ${temps(courant.duree)}`);
    $('pod-ecoule').textContent = temps(position);
    $('pod-reste').textContent = '-' + temps(courant.duree - position);
    $('pod-jouer').textContent = joue ? '❚❚' : '▶';
    $('pod-jouer').setAttribute('aria-label', joue ? 'Pause' : 'Lire');
    $('pod-erreur').textContent = L.erreurDe(p);
    const chapitres = [...$('pod-chapitres').children], actif = dernier(chapitres, position);
    chapitres.forEach((c, i) => c.classList.toggle('actif', i === actif));
    const r = dernier(repliques, position);
    repliques.forEach((x, i) => x.classList.toggle('actif', i === r));
  }

  async function chargerTexte() {
    const ep = courant, corps = $('pod-texte-corps');
    if (texteCourant === ep.id) return;
    texteCourant = ep.id;
    corps.textContent = 'Chargement…';
    try {
      const res = await fetch(fichier(ep, 'json'));
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      if (courant !== ep) return;
      corps.textContent = '';
      data.sections.forEach(s => {
        corps.append(el('h3', null, s.titre));
        s.repliques.forEach(r => {
          const p = el('p', 'pod-replique');
          p.dataset.t = r.t;
          p.append(el('strong', null, r.qui + ' '), r.texte);
          p.addEventListener('click', () => aller(r.t, true));
          corps.append(p);
        });
      });
      repliques = [...corps.querySelectorAll('.pod-replique')];
      corps.append(el('h3', null, 'Sources'));
      data.sources.forEach(g => {
        const ul = el('ul', 'small');
        g.lignes.forEach(l => {
          const li = el('li');
          l.forEach(m => {
            if (typeof m === 'string') { li.append(m); return; }
            const a = el('a', null, m[0]);
            a.href = m[1]; a.target = '_blank'; a.rel = 'noopener';
            li.append(a);
          });
          ul.append(li);
        });
        corps.append(el('h4', null, g.titre), ul);
      });
      peindre();
    } catch {
      if (courant !== ep) return;
      texteCourant = null;
      corps.textContent = 'Impossible de charger le texte. Ferme puis rouvre cette partie pour réessayer.';
    }
  }

  $('pod-jouer').addEventListener('click', () => L.basculer(piste(courant)));
  $('pod-recul').addEventListener('click', () => aller(L.positionDe(piste(courant)) - L.PAS));
  $('pod-avance').addEventListener('click', () => aller(L.positionDe(piste(courant)) + L.PAS));
  $('pod-barre').addEventListener('input', e => aller(Number(e.target.value)));
  $('pod-texte').addEventListener('toggle', e => { if (e.target.open) chargerTexte(); });
  $('pod-vitesse').addEventListener('click', e => {
    const v = VITESSES[(VITESSES.indexOf(L.vitesse('podcast')) + 1) % VITESSES.length];
    L.vitesse('podcast', v);
    e.target.textContent = String(v).replace('.', ',') + '×';
  });

  document.addEventListener('geopo-lecteur', peindre);
  return { afficher };
})();
