// Onglet Podcast : liste des épisodes, lecteur, chapitres et texte synchronisé.
window.GeopoPodcast = (() => {
  const VITESSES = [1, 1.25, 1.5, 0.85];
  const audio = new Audio();
  audio.preload = 'none';
  let episodes = null, courant = null, texteCourant = null, repliques = [];

  const $ = id => document.getElementById(id);
  const fichier = (ep, ext) => `podcast/episodes/${ep.id}.${ext}`;
  const memoire = {
    lire(k) { try { return localStorage.getItem('podcast-' + k); } catch { return null; } },
    ecrire(k, v) { try { localStorage.setItem('podcast-' + k, v); } catch { /* stockage plein ou bloqué */ } },
  };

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
  function temps(s) {
    s = Math.max(0, Math.floor(s || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  function dateLongue(id) {
    return new Date(id.slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  async function afficher() {
    try {
      const res = await fetch('podcast/episodes.json');
      if (!res.ok) throw new Error(res.status);
      episodes = await res.json();
    } catch {
      if (!episodes) $('podcast-message').textContent = 'Impossible de charger les épisodes. Vérifie ta connexion puis réessaie.';
      return;
    }
    $('podcast-message').textContent = episodes.length ? '' : 'Aucun épisode pour le moment.';
    if (!courant && episodes.length) choisir(episodes[0]);
    else dessinerListe();
  }

  function dessinerListe() {
    const autres = episodes.filter(e => e.id !== courant.id);
    $('podcast-autres').hidden = !autres.length;
    $('podcast-liste').replaceChildren(...autres.map(ep => {
      const b = bouton('card pod-episode', null, () => { choisir(ep); window.scrollTo({ top: 0, behavior: 'smooth' }); });
      b.append(el('span', 'cours-card-fam', dateLongue(ep.id)), el('strong', null, ep.titre), el('span', 'small', temps(ep.duree)));
      return b;
    }));
  }

  function choisir(ep) {
    audio.pause();
    courant = ep;
    texteCourant = null;
    repliques = [];
    audio.src = fichier(ep, 'mp3');
    $('pod-date').textContent = dateLongue(ep.id);
    $('pod-titre').textContent = ep.titre;
    $('pod-resume').textContent = ep.resume;
    $('pod-barre').max = ep.duree;
    $('pod-erreur').textContent = '';
    $('pod-chapitres').replaceChildren(...ep.chapitres.map(([t, titre]) => {
      const b = bouton('pod-chapitre', null, () => aller(t, true));
      b.dataset.t = t;
      b.append(el('span', 'pod-temps', temps(t)), el('span', null, titre));
      return b;
    }));
    $('pod-texte').open = false;
    $('pod-texte-corps').textContent = '';
    $('pod-lecteur').hidden = false;
    const reprise = Number(memoire.lire('position-' + ep.id)) || 0;
    position = reprise < ep.duree - 15 ? reprise : 0;
    peindre();
    dessinerListe();
  }

  // Tant que l'audio n'est pas chargé, `position` garde l'endroit où commencer.
  let position = 0;
  function aller(t, lire) {
    position = Math.min(Math.max(0, t), courant.duree);
    if (audio.readyState >= 1) audio.currentTime = position;
    peindre();
    if (lire && audio.paused) jouer();
  }
  function jouer() {
    $('pod-erreur').textContent = '';
    audio.play().catch(err => {
      if (err.name !== 'AbortError') $('pod-erreur').textContent = "L'audio n'a pas pu démarrer. Vérifie ta connexion puis réessaie.";
    });
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: courant.titre, artist: 'Geopo', album: dateLongue(courant.id),
        artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
      });
    }
  }

  // Repris à chaque lecture : l'onglet Arabe utilise aussi les commandes de l'écran verrouillé.
  function commandes() {
    if (!('mediaSession' in navigator)) return;
    const m = navigator.mediaSession;
    [['play', jouer], ['pause', () => audio.pause()], ['seekbackward', () => aller(position - 15)],
      ['seekforward', () => aller(position + 30)], ['seekto', d => aller(d.seekTime)]]
      .forEach(([nom, f]) => { try { m.setActionHandler(nom, f); } catch { /* action non gérée */ } });
  }

  function dernier(liste, t) {
    let i = -1;
    while (i + 1 < liste.length && Number(liste[i + 1].dataset.t) <= t + 0.05) i++;
    return i;
  }
  function peindre() {
    if (!courant) return;
    const barre = $('pod-barre');
    barre.value = position;
    barre.setAttribute('aria-valuetext', `${temps(position)} sur ${temps(courant.duree)}`);
    $('pod-ecoule').textContent = temps(position);
    $('pod-reste').textContent = '-' + temps(courant.duree - position);
    $('pod-jouer').textContent = audio.paused ? '▶' : '❚❚';
    $('pod-jouer').setAttribute('aria-label', audio.paused ? 'Lire' : 'Pause');
    const chapitres = [...$('pod-chapitres').children], actif = dernier(chapitres, position);
    chapitres.forEach((c, i) => c.classList.toggle('actif', i === actif));
    const r = dernier(repliques, position);
    repliques.forEach((p, i) => p.classList.toggle('actif', i === r));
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

  $('pod-jouer').addEventListener('click', () => (audio.paused ? jouer() : audio.pause()));
  $('pod-recul').addEventListener('click', () => aller(position - 15));
  $('pod-avance').addEventListener('click', () => aller(position + 30));
  $('pod-barre').addEventListener('input', e => aller(Number(e.target.value)));
  $('pod-texte').addEventListener('toggle', e => { if (e.target.open) chargerTexte(); });
  $('pod-vitesse').addEventListener('click', e => {
    const v = VITESSES[(VITESSES.indexOf(audio.playbackRate) + 1) % VITESSES.length];
    audio.defaultPlaybackRate = audio.playbackRate = v;
    e.target.textContent = String(v).replace('.', ',') + '×';
  });

  audio.addEventListener('loadedmetadata', () => { if (position) audio.currentTime = position; });
  let sauve = 0;
  audio.addEventListener('timeupdate', () => {
    if (audio.seeking) return;
    position = audio.currentTime;
    if (Math.abs(position - sauve) > 5) { sauve = position; memoire.ecrire('position-' + courant.id, Math.floor(position)); }
    peindre();
  });
  audio.addEventListener('play', () => { document.dispatchEvent(new CustomEvent('geopo-lecture', { detail: audio })); commandes(); peindre(); });
  document.addEventListener('geopo-lecture', e => { if (e.detail !== audio) audio.pause(); });
  audio.addEventListener('pause', () => { if (position) memoire.ecrire('position-' + courant.id, Math.floor(position)); peindre(); });
  audio.addEventListener('ended', () => { memoire.ecrire('position-' + courant.id, 0); position = 0; peindre(); });
  audio.addEventListener('error', () => { if (courant) { $('pod-erreur').textContent = "L'audio n'a pas pu être chargé. Vérifie ta connexion puis réessaie."; peindre(); } });
  return { afficher };
})();
