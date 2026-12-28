// Onglet Arabe : programme du cours, lecteur et texte synchronisé (arabe vocalisé, prononciation, français).
window.GeopoArabe = (() => {
  const VITESSES = [1, 1.25, 0.8];
  const NOMS = { L: 'Layla', K: 'Karim' };
  const audio = new Audio();
  audio.preload = 'none';
  let cours = null, courant = null, position = 0, lignes = [], sauve = 0;

  const $ = id => document.getElementById(id);
  const deux = n => String(n).padStart(2, '0');
  const memoire = {
    lire(k) { try { return localStorage.getItem('arabe-' + k); } catch { return null; } },
    ecrire(k, v) { try { localStorage.setItem('arabe-' + k, v); } catch { /* stockage plein ou bloqué */ } },
  };
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function temps(s) {
    s = Math.max(0, Math.floor(s || 0));
    return `${Math.floor(s / 60)}:${deux(s % 60)}`;
  }

  // Les leçons ne notent pas les voyelles devant ا, و et ي (كان). On les écrit à l'affichage (كَان).
  function voyelles(ar) {
    const marque = /[\u064b-\u0652]/;
    return ar.replace(/[\u0621-\u0652]+/g, mot => {
      let res = '';
      for (let i = 0; i < mot.length; i++) {
        const c = mot[i], double = mot[i + 1] === 'ّ';
        res += c;
        if (marque.test(c) || 'اىآةؤئ'.includes(c)) continue;
        const j = double ? i + 2 : i + 1, s = mot[j], apres = mot[j + 1] || '';
        if (double) { res += 'ّ'; i++; }
        if (marque.test(s || '')) continue;
        if (c === 'ل' && /^[وبك]?[\u064b-\u0652]?ا$/.test(mot.slice(0, i)) && s !== 'ا') continue; // article ال
        if (c === 'و' && !double && s === 'ا' && j === mot.length - 1) continue; // pluriel en وا
        if (s === 'ا' || s === 'ى' || (double && s === 'أ')) res += 'َ';
        else if (s === 'و' && !marque.test(apres)) res += 'ُ';
        else if (s === 'ي' && !marque.test(apres)) res += 'ِ';
        else if (c === 'أ' && s) res += 'َ';
        else if (c === 'إ') res += 'ِ';
      }
      return res;
    });
  }

  async function afficher(arg) {
    if (!cours) {
      try {
        const res = await fetch('arabe/cours.json');
        if (!res.ok) throw new Error(res.status);
        cours = await res.json();
        $('ar-message').textContent = '';
      } catch {
        $('ar-message').textContent = 'Impossible de charger le cours. Vérifie ta connexion puis réessaie.';
        return;
      }
      dessinerProgramme();
    }
    const ep = cours.find(e => e.num === Number(arg));
    const lexique = arg === 'lexique';
    $('ar-programme').hidden = !!ep || lexique;
    $('ar-lexique').hidden = !lexique;
    $('ar-onglets').hidden = !!ep;
    [...$('ar-onglets').children].forEach(a => {
      if ((a.hash === '#arabe/lexique') === lexique) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (lexique && !$('ar-themes').childElementCount) dessinerLexique();
    $('ar-episode').hidden = !ep;
    if (ep && ep !== courant) await ouvrir(ep);
  }

  function dessinerProgramme() {
    const boite = $('ar-programme'), prets = cours.filter(e => e.duree).length;
    const mots = cours.reduce((n, e) => n + e.mots.length, 0);
    const bandeau = el('div', 'bandeau'), salut = el('p', 'bandeau-mot', 'مرحبا');
    salut.lang = 'ar';
    bandeau.append(salut, el('p', null, `${cours.length} épisodes et ${mots} mots, verbes et expressions du libanais de tous les jours. D'abord les mots, puis les phrases. ${prets} épisodes à écouter, les autres listes sont déjà à lire.`));
    boite.replaceChildren(bandeau);
    let theme = null;
    cours.forEach(ep => {
      if (ep.theme !== theme) boite.append(el('h2', 'ar-theme', theme = ep.theme));
      const a = el('a', 'card ar-episode');
      a.href = '#arabe/' + ep.num;
      a.append(el('strong', null, `${ep.num}. ${ep.titre}`),
        el('span', ep.duree ? 'small pret' : 'small', `${ep.mots.length} mots · ${ep.duree ? '🎧 ' + Math.round(ep.duree / 60) + ' min' : 'audio à venir'}`));
      boite.append(a);
    });
  }

  // Tous les mots du cours, par thème : français, arabe vocalisé, prononciation.
  function dessinerLexique() {
    const themes = new Map();
    cours.forEach(ep => {
      if (!themes.has(ep.theme)) themes.set(ep.theme, new Map());
      ep.mots.forEach(m => { if (!themes.get(ep.theme).has(m.ar)) themes.get(ep.theme).set(m.ar, m); });
    });
    const variantes = (cls, texte) => {
      const td = el('td', cls);
      td.append(...texte.split(' / ').map(v => el('span', null, v)));
      return td;
    };
    themes.forEach((mots, theme) => {
      const bloc = el('section', 'lex-theme'), table = el('table', 'lex'), tete = el('tr'), corps = el('tbody');
      ['Français', 'Arabe', 'Phonétique'].forEach(t => { const th = el('th', null, t); th.scope = 'col'; tete.append(th); });
      mots.forEach(m => {
        const tr = el('tr'), ar = variantes('ar', voyelles(m.ar));
        ar.lang = 'apc';
        tr.dataset.cherche = simple(`${m.fr} ${m.pr} ${m.ar}`);
        tr.append(el('td', 'fr', m.fr), ar, variantes('pr', m.pr));
        corps.append(tr);
      });
      const thead = el('thead');
      thead.append(tete);
      table.append(thead, corps);
      const titre = el('h2', 'ar-theme', theme);
      bloc.append(titre, table);
      $('ar-mots').append(bloc);
      const puce = el('button', null, theme);
      puce.type = 'button';
      puce.addEventListener('click', () => {
        $('ar-cherche').value = '';
        filtrer();
        bloc.scrollIntoView({ block: 'start' });
      });
      $('ar-themes').append(puce);
    });
  }
  // Sans accents ni voyelles arabes, pour chercher « ete » ou « كتاب ».
  const simple = t => t.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0655]/g, '').toLowerCase();
  function filtrer() {
    const q = simple($('ar-cherche').value.trim());
    let trouve = false;
    $('ar-mots').querySelectorAll('.lex-theme').forEach(bloc => {
      let n = 0;
      bloc.querySelectorAll('tbody tr').forEach(tr => { tr.hidden = !tr.dataset.cherche.includes(q); if (!tr.hidden) n++; });
      bloc.hidden = !n;
      trouve = trouve || n > 0;
    });
    $('ar-rien').hidden = trouve;
  }

  function ligne(m, cls, qui) {
    const b = el(m.t == null ? 'div' : 'button', 'ar-ligne ' + cls);
    const ar = el('span', 'ar', voyelles(m.ar));
    ar.lang = 'apc';
    b.append(ar, el('span', 'pr', (qui ? qui + ' : ' : '') + m.pr), el('span', 'fr', m.fr));
    if (m.mots) b.append(el('span', 'mam', m.mots.map(x => `${x.pr} = ${x.fr}`).join(' · ')));
    if (m.t != null) {
      b.type = 'button';
      b.dataset.t = m.t;
      b.addEventListener('click', () => aller(m.t, true));
    }
    return b;
  }

  async function ouvrir(ep) {
    audio.pause();
    courant = ep;
    lignes = [];
    position = 0;
    $('ar-titre').textContent = `${ep.num}. ${ep.titre}`;
    $('ar-theme').textContent = ep.theme;
    $('ar-erreur').textContent = '';
    $('ar-lecteur').hidden = !ep.duree;
    $('ar-chapitres').replaceChildren();
    const liste = $('ar-liste');
    if (!ep.duree) {
      liste.replaceChildren(el('p', 'ar-intro', "L'audio de cet épisode n'est pas encore enregistré. Voici déjà ses mots."), ...ep.mots.map(m => ligne(m, 'mot')));
      return;
    }
    liste.textContent = 'Chargement…';
    audio.src = `arabe/episodes/${deux(ep.num)}.mp3`;
    const reprise = Number(memoire.lire('position-' + ep.num)) || 0;
    position = reprise < ep.duree - 15 ? reprise : 0;
    peindre();
    try {
      const res = await fetch(`arabe/episodes/${deux(ep.num)}.json`);
      if (!res.ok) throw new Error(res.status);
      const d = await res.json();
      if (courant !== ep) return;
      $('ar-chapitres').replaceChildren(...d.chapitres.map(([t, titre]) => {
        const b = el('button', null, titre);
        b.type = 'button';
        b.dataset.t = t;
        b.addEventListener('click', () => aller(t, true));
        return b;
      }));
      const astuce = el('div', 'callout key');
      astuce.append(el('p', 'callout-title', "L'astuce"), el('p', null, d.astuce));
      liste.replaceChildren(el('h3', null, 'Les mots'), ...d.mots.map(m => ligne(m, 'mot')), astuce,
        el('h3', null, 'Les phrases'), ...d.phrases.map(m => ligne(m, 'phrase')),
        el('h3', null, 'Le dialogue'), ...d.dialogue.map(m => ligne(m, 'phrase', NOMS[m.qui])));
      lignes = [...liste.querySelectorAll('.ar-ligne')];
      peindre();
    } catch {
      if (courant !== ep) return;
      courant = null;
      liste.textContent = "Impossible de charger le texte. Reviens au programme puis rouvre l'épisode pour réessayer.";
    }
  }

  // Tant que l'audio n'est pas chargé, `position` garde l'endroit où commencer.
  function aller(t, lire) {
    position = Math.min(Math.max(0, t), courant.duree);
    if (audio.readyState >= 1) audio.currentTime = position;
    peindre();
    if (lire && audio.paused) jouer();
  }
  function jouer() {
    $('ar-erreur').textContent = '';
    audio.play().catch(err => {
      if (err.name !== 'AbortError') $('ar-erreur').textContent = "L'audio n'a pas pu démarrer. Vérifie ta connexion puis réessaie.";
    });
    if ('mediaSession' in navigator) {
      const m = navigator.mediaSession;
      m.metadata = new MediaMetadata({
        title: courant.titre, artist: 'Geopo', album: "Cours d'arabe libanais",
        artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
      });
      [['play', jouer], ['pause', () => audio.pause()], ['seekbackward', () => aller(position - 10)],
        ['seekforward', () => aller(position + 10)], ['seekto', d => aller(d.seekTime)]]
        .forEach(([nom, f]) => { try { m.setActionHandler(nom, f); } catch { /* action non gérée */ } });
    }
  }

  function peindre() {
    if (!courant) return;
    const barre = $('ar-barre');
    barre.max = courant.duree;
    barre.value = position;
    barre.setAttribute('aria-valuetext', `${temps(position)} sur ${temps(courant.duree)}`);
    $('ar-ecoule').textContent = temps(position);
    $('ar-reste').textContent = '-' + temps(courant.duree - position);
    $('ar-jouer').textContent = audio.paused ? '▶' : '❚❚';
    $('ar-jouer').setAttribute('aria-label', audio.paused ? 'Lire' : 'Pause');
    const boutons = [...$('ar-chapitres').children];
    const dernier = liste => liste.filter(b => Number(b.dataset.t) <= position + 0.05).pop();
    const chapitre = dernier(boutons);
    boutons.forEach(b => b.classList.toggle('actif', b === chapitre));
    // Une ligne n'est surlignée que pendant la partie qui la lit (pas pendant l'astuce ou le test).
    const l = dernier(lignes);
    const active = l && chapitre && Number(l.dataset.t) >= Number(chapitre.dataset.t) ? l : null;
    lignes.forEach(x => x.classList.toggle('actif', x === active));
    if (active && active !== peindre.derniere && !audio.paused) active.scrollIntoView({ block: 'center', behavior: 'smooth' });
    peindre.derniere = active;
  }

  $('ar-cherche').addEventListener('input', filtrer);
  $('ar-jouer').addEventListener('click', () => (audio.paused ? jouer() : audio.pause()));
  $('ar-recul').addEventListener('click', () => aller(position - 10));
  $('ar-avance').addEventListener('click', () => aller(position + 10));
  $('ar-barre').addEventListener('input', e => aller(Number(e.target.value)));
  $('ar-vitesse').addEventListener('click', e => {
    const v = VITESSES[(VITESSES.indexOf(audio.playbackRate) + 1) % VITESSES.length];
    audio.defaultPlaybackRate = audio.playbackRate = v;
    e.target.textContent = String(v).replace('.', ',') + '×';
  });

  audio.addEventListener('loadedmetadata', () => { if (position) audio.currentTime = position; });
  audio.addEventListener('timeupdate', () => {
    if (audio.seeking || !courant) return;
    position = audio.currentTime;
    if (Math.abs(position - sauve) > 5) { sauve = position; memoire.ecrire('position-' + courant.num, Math.floor(position)); }
    peindre();
  });
  audio.addEventListener('play', () => { document.dispatchEvent(new CustomEvent('geopo-lecture', { detail: audio })); peindre(); });
  audio.addEventListener('pause', peindre);
  audio.addEventListener('ended', () => { memoire.ecrire('position-' + courant.num, 0); position = 0; peindre(); });
  audio.addEventListener('error', () => { if (courant && courant.duree) { $('ar-erreur').textContent = "L'audio n'a pas pu être chargé. Vérifie ta connexion puis réessaie."; peindre(); } });
  // Un seul lecteur à la fois : le podcast et le cours se coupent l'un l'autre.
  document.addEventListener('geopo-lecture', e => { if (e.detail !== audio) audio.pause(); });

  return { afficher };
})();
