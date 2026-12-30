// Lecteur commun aux épisodes (podcast et arabe) : un seul son, une barre en bas de toutes les pages,
// et les commandes de l'écran verrouillé. Les pages décrivent un épisode par une « piste » :
// { cle, genre, src, titre, album, duree, memo, lien } et se redessinent à l'événement « geopo-lecteur ».
window.GeopoLecteur = (() => {
  const PAS = 10;
  const audio = new Audio();
  audio.preload = 'none';
  const positions = new Map(), vitesses = {};
  // Tant que l'audio n'est pas chargé, `position` garde l'endroit où commencer.
  let piste = null, position = 0, sauve = 0, erreur = '';

  const $ = id => document.getElementById(id);
  const est = p => Boolean(piste && p && piste.cle === p.cle);
  function temps(s) {
    s = Math.max(0, Math.floor(s || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  function memoriser(p, t) {
    positions.set(p.cle, t);
    try { localStorage.setItem(p.memo, Math.floor(t)); } catch { /* stockage plein ou bloqué */ }
  }
  function positionDe(p) {
    if (est(p)) return position;
    if (positions.has(p.cle)) return positions.get(p.cle);
    let t = 0;
    try { t = Number(localStorage.getItem(p.memo)) || 0; } catch { /* stockage bloqué */ }
    return t < p.duree - 15 ? t : 0;
  }

  function jouer(p = piste) {
    if (!p) return;
    erreur = '';
    if (!est(p)) {
      const debut = positionDe(p);
      if (piste) memoriser(piste, position);
      piste = p;
      position = sauve = debut;
      audio.src = p.src;
      regler();
    } else if (audio.error) audio.load();
    audio.play().catch(err => {
      if (err.name !== 'AbortError' && est(p)) signaler("L'audio n'a pas pu démarrer. Vérifie ta connexion puis réessaie.");
    });
    changer();
  }
  const pause = () => audio.pause();
  const basculer = p => (est(p) && !audio.paused ? pause() : jouer(p));
  function aller(p, t, lire) {
    t = Math.min(Math.max(0, t), p.duree);
    if (est(p)) {
      position = t;
      if (audio.readyState >= 1) audio.currentTime = t;
      if (audio.paused) memoriser(p, t);
    } else memoriser(p, t);
    changer();
    if (lire && !(est(p) && !audio.paused)) jouer(p);
  }
  const decaler = d => { if (piste) aller(piste, position + d); };
  function fermer() {
    if (!piste) return;
    memoriser(piste, position);
    piste = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
    changer();
  }

  // Chaque genre (podcast, arabe) garde sa vitesse.
  function regler() { audio.defaultPlaybackRate = audio.playbackRate = vitesses[piste.genre] || 1; }
  function vitesse(genre, v) {
    if (v) {
      vitesses[genre] = v;
      if (piste && piste.genre === genre) regler();
    }
    return vitesses[genre] || 1;
  }

  // Après un échec, le navigateur se croit encore en lecture : on le remet en pause pour que ▶ relance.
  function signaler(texte) { audio.pause(); erreur = texte; changer(); }
  function changer() {
    peindre();
    document.dispatchEvent(new CustomEvent('geopo-lecteur'));
  }

  // Écran verrouillé et centre de contrôle. Sans actions « piste suivante », l'iPhone y met les boutons ±10 s.
  function ecranVerrouille() {
    if (!('mediaSession' in navigator)) return;
    const m = navigator.mediaSession;
    m.metadata = new MediaMetadata({
      title: piste.titre, artist: 'Geopo', album: piste.album,
      artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
    [['play', () => jouer()], ['pause', pause], ['seekbackward', d => decaler(-(d.seekOffset || PAS))],
      ['seekforward', d => decaler(d.seekOffset || PAS)], ['seekto', d => { if (piste) aller(piste, d.seekTime); }]]
      .forEach(([nom, f]) => { try { m.setActionHandler(nom, f); } catch { /* action non gérée */ } });
  }
  function situer() {
    if (!piste || !('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
    if (!Number.isFinite(audio.duration)) return;
    try {
      navigator.mediaSession.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: audio.playbackRate });
    } catch { /* valeurs refusées */ }
  }

  function peindre() {
    const barre = $('lecteur');
    barre.hidden = !piste;
    document.body.classList.toggle('avec-lecteur', Boolean(piste));
    if (!piste) return;
    barre.dataset.genre = piste.genre;
    barre.classList.toggle('joue', !audio.paused);
    $('lecteur-lien').href = piste.lien;
    $('lecteur-titre').textContent = piste.titre;
    $('lecteur-temps').textContent = erreur ? 'Lecture impossible, réessaie' : `${temps(position)} / ${temps(piste.duree)}`;
    $('lecteur-avancee').style.transform = `scaleX(${Math.min(1, position / piste.duree)})`;
    $('lecteur-jouer').setAttribute('aria-label', audio.paused ? 'Lire' : 'Pause');
  }

  $('lecteur-jouer').addEventListener('click', () => basculer(piste));
  $('lecteur-recul').addEventListener('click', () => decaler(-PAS));
  $('lecteur-avance').addEventListener('click', () => decaler(PAS));
  $('lecteur-fermer').addEventListener('click', fermer);
  $('lecteur-lien').addEventListener('click', e => {
    if (e.currentTarget.hash === location.hash) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  });

  audio.addEventListener('loadedmetadata', () => { if (position) audio.currentTime = position; situer(); });
  audio.addEventListener('timeupdate', () => {
    if (!piste || audio.seeking || audio.readyState < 1) return;
    position = audio.currentTime;
    if (Math.abs(position - sauve) > 5) { sauve = position; memoriser(piste, position); }
    changer();
  });
  audio.addEventListener('play', () => {
    if (!piste) return;
    document.dispatchEvent(new CustomEvent('geopo-lecture', { detail: audio }));
    ecranVerrouille();
    changer();
  });
  audio.addEventListener('pause', () => { if (piste) { memoriser(piste, position); changer(); } });
  audio.addEventListener('ended', () => { position = 0; memoriser(piste, 0); changer(); });
  audio.addEventListener('error', () => { if (piste) signaler("L'audio n'a pas pu être chargé. Vérifie ta connexion puis réessaie."); });
  ['playing', 'seeked', 'ratechange'].forEach(nom => audio.addEventListener(nom, situer));
  // Un mot d'arabe touché dans le lexique met l'épisode en pause.
  document.addEventListener('geopo-lecture', e => { if (e.detail !== audio) audio.pause(); });

  return {
    PAS, est, temps, positionDe, jouer, pause, basculer, aller, vitesse,
    joue: p => est(p) && !audio.paused,
    erreurDe: p => (est(p) ? erreur : ''),
    get piste() { return piste; },
  };
})();
