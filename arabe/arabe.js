// Onglet Arabe : programme du cours, lecteur et texte synchronisé (arabe vocalisé, prononciation, français).
window.GeopoArabe = (() => {
  const VITESSES = [1, 1.25, 0.8];
  const NOMS = { L: 'Layla', K: 'Karim' };
  const L = GeopoLecteur, temps = L.temps;
  // Deux dialectes, avec les mêmes pages : #arabe/lexique pour le libanais, #arabe/dz-lexique pour l'algérien.
  const DIALECTES = {
    libanais: { nom: 'Libanais', du: 'du libanais', prefixe: '', dossier: 'arabe/', memo: 'arabe-', langue: 'apc', salut: 'مرحبا' },
    algerien: { nom: 'Algérien', du: "de l'algérien", prefixe: 'dz-', dossier: 'arabe/algerien/', memo: 'arabe-dz-', langue: 'arq', salut: 'واش راك؟' },
  };
  let D = null; // dialecte affiché
  let cours = null, demande = null, courant = null, lignes = [];

  const $ = id => document.getElementById(id);
  const deux = n => String(n).padStart(2, '0');
  const memoire = {
    lire(k) { try { return localStorage.getItem(D.memo + k); } catch { return null; } },
    ecrire(k, v) { try { localStorage.setItem(D.memo + k, v); } catch { /* stockage plein ou bloqué */ } },
  };
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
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

  // Lexique en plus, cours de règles, lecture et écoute : chargés à la première visite du lexique ou des cours.
  let exercices = null;
  async function charger(d, nom) {
    if (d[nom]) return d[nom];
    try {
      const res = await fetch(`${d.dossier}${nom}.json`);
      if (!res.ok) throw new Error(res.status);
      return (d[nom] = await res.json());
    } catch {
      return null;
    }
  }

  // Le choix est gardé : « #arabe » seul rouvre le dernier dialecte, toute autre adresse dit le sien.
  function dialecteDe(arg) {
    if (arg) return arg === 'algerien' || arg.startsWith('dz-') ? DIALECTES.algerien : DIALECTES.libanais;
    let garde = null;
    try { garde = localStorage.getItem('arabe-dialecte'); } catch { /* stockage bloqué */ }
    return DIALECTES[garde] || DIALECTES.libanais;
  }
  const adresse = (page, d = D) => '#arabe/' + (page ? d.prefixe + page : Object.keys(DIALECTES).find(k => DIALECTES[k] === d));
  function choisirDialecte(d) {
    if (d === D) return;
    D = d;
    try { localStorage.setItem('arabe-dialecte', adresse('').slice(7)); } catch { /* stockage plein ou bloqué */ }
    cours = exercices = courant = null;
    lignes = [];
    lexiqueComplet = false;
    $('ar-programme').replaceChildren();
    $('ar-mots').replaceChildren();
    $('ar-cours').replaceChildren();
    $('ar-cherche').value = '';
    $('ar-rien').hidden = true;
    $('ar-episode').querySelector('.back').href = adresse('');
  }

  async function afficher(adr) {
    demande = adr;
    taire();
    choisirDialecte(dialecteDe(adr));
    const arg = (adr || '').slice(D.prefixe.length);
    if (!cours) {
      const lu = await charger(D, 'cours');
      if (demande !== adr) return;
      $('ar-message').textContent = lu ? '' : 'Impossible de charger le cours. Vérifie ta connexion puis réessaie.';
      if (!lu) return;
      cours = lu;
      dessinerProgramme();
    }
    const ep = cours.find(e => e.num === Number(arg));
    const vue = ep ? 'episode' : arg === 'lexique' ? 'lexique' : GeopoExercices.connait(arg) ? 'cours' : 'programme';
    ['programme', 'lexique', 'cours', 'episode'].forEach(v => { $('ar-' + v).hidden = v !== vue; });
    // Dans un cours ou un exercice, comme dans un épisode, le lien de retour remplace les onglets.
    $('ar-onglets').hidden = !!ep || (vue === 'cours' && arg !== 'cours');
    $('ar-dialecte').hidden = $('ar-onglets').hidden;
    [...$('ar-dialecte').children].forEach(a => {
      const d = DIALECTES[a.dataset.dialecte];
      a.href = adresse(vue === 'programme' ? '' : vue, d); // on reste sur le même onglet
      if (d === D) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    [...$('ar-onglets').children].forEach(a => {
      a.href = adresse(a.dataset.vue === 'programme' ? '' : a.dataset.vue);
      if (a.dataset.vue === vue) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    if (vue === 'lexique' || vue === 'cours') {
      const charge = exercices = await charger(D, 'exercices');
      if (demande !== adr) return;
      $('ar-message').textContent = charge ? '' : 'Impossible de charger la suite. Vérifie ta connexion puis réessaie.';
      if (vue === 'cours') charge ? GeopoExercices.dessiner($('ar-cours'), exercices, arg) : $('ar-cours').replaceChildren();
      if (vue === 'lexique' && (charge ? !lexiqueComplet : !$('ar-mots').childElementCount)) dessinerLexique();
    }
    if (ep && ep !== courant) await ouvrir(ep);
  }

  function dessinerProgramme() {
    const boite = $('ar-programme'), prets = cours.filter(e => e.duree).length;
    const mots = cours.reduce((n, e) => n + e.mots.length, 0);
    const bandeau = el('div', 'bandeau'), salut = el('p', 'bandeau-mot', D.salut);
    salut.lang = D.langue;
    salut.classList.toggle('long', D.salut.length > 6);
    bandeau.append(salut, el('p', null, `${cours.length} épisodes et ${mots} mots, verbes et expressions ${D.du} de tous les jours. D'abord les mots, puis les phrases.` + (prets < cours.length ? ` ${prets} épisodes à écouter, les autres listes sont déjà à lire.` : '')));
    boite.replaceChildren(bandeau);
    let theme = null;
    cours.forEach(ep => {
      if (ep.theme !== theme) boite.append(el('h2', 'ar-theme', theme = ep.theme));
      const a = el('a', 'card ar-episode');
      a.href = adresse(ep.num);
      a.append(el('strong', null, `${ep.num}. ${ep.titre}`),
        el('span', ep.duree ? 'small pret' : 'small', `${ep.mots.length} mots · ${ep.duree ? '🎧 ' + Math.round(ep.duree / 60) + ' min' : 'audio à venir'}`));
      boite.append(a);
    });
  }

  // Tous les mots, dans des thèmes à ouvrir : français, arabe vocalisé (à toucher pour l'écouter), prononciation.
  let lexiqueComplet = false;
  function dessinerLexique() {
    const themes = new Map();
    cours.forEach(ep => {
      if (!themes.has(ep.theme)) themes.set(ep.theme, []);
      const sons = (m, i) => m.ar.split(' / ').map((_, k) => (ep.duree ? `mots/${deux(ep.num)}-${i}-${k}` : null));
      themes.get(ep.theme).push({ titre: ep.titre, mots: ep.mots.map((m, i) => ({ ...m, s: sons(m, i) })) });
    });
    $('ar-mots').replaceChildren(...[...themes].map(([theme, groupes]) => themeLexique(theme, groupes)));
    if (exercices) {
      if (exercices.lexique.length) $('ar-mots').append(el('h2', 'ar-theme', 'Encore plus de mots'), ...exercices.lexique.map(t => themeLexique(t.theme, [t])));
      lexiqueComplet = true;
    }
    if ($('ar-cherche').value) filtrer();
  }
  function themeLexique(theme, groupes) {
    const bloc = el('details', 'card lex-theme'), titre = el('summary'), table = tableMots(groupes);
    titre.append(el('strong', null, theme), el('span', 'small', `${table.querySelectorAll('.lex-mot').length} mots`));
    bloc.append(titre, table);
    return bloc;
  }
  function tableMots(groupes) {
    const table = el('table', 'lex'), tete = el('tr'), thead = el('thead'), vus = new Set();
    ['Français', 'Arabe', 'Phonétique'].forEach(t => { const th = el('th', null, t); th.scope = 'col'; tete.append(th); });
    thead.append(tete);
    table.append(thead);
    groupes.forEach(g => {
      const corps = el('tbody');
      if (g.titre) {
        const sousTitre = el('tr', 'lex-titre'), th = el('th', null, g.titre);
        th.colSpan = 3;
        th.scope = 'rowgroup';
        sousTitre.append(th);
        corps.append(sousTitre);
      }
      g.mots.forEach(m => {
        if (vus.has(m.ar)) return;
        vus.add(m.ar);
        const tr = el('tr', 'lex-mot'), ar = el('td', 'ar'), pr = el('td', 'pr');
        ar.lang = D.langue;
        m.ar.split(' / ').forEach((v, k) => ar.append(motParle(v, m.s[k])));
        pr.append(...m.pr.split(' / ').map(v => el('span', null, v)));
        tr.dataset.cherche = simple(`${m.fr} ${m.pr} ${m.ar}`);
        tr.append(el('td', 'fr', m.fr), ar, pr);
        corps.append(tr);
      });
      table.append(corps);
    });
    return table;
  }

  // Mots et phrases à la suite. Un seul lecteur : un nouveau bouton coupe le précédent, le même bouton arrête.
  const voix = new Audio();
  let boutonActif = null, file = [];
  function taire() {
    file = [];
    voix.pause();
    if (boutonActif) boutonActif.classList.remove('actif');
    boutonActif = null;
  }
  function suivant() {
    if (!file.length) return taire();
    voix.src = `${D.dossier}${file.shift()}.mp3`;
    if (file.length) fetch(`${D.dossier}${file[0]}.mp3`).catch(() => {});
    voix.play().catch(err => {
      if (err.name === 'AbortError') return;
      taire();
      $('ar-son-erreur').textContent = "Le son n'a pas pu être lu. Vérifie ta connexion puis réessaie.";
    });
  }
  function lire(sons, bouton, vitesse = 1) {
    const arret = bouton === boutonActif;
    taire();
    $('ar-son-erreur').textContent = '';
    if (arret) return;
    file = [...sons];
    boutonActif = bouton;
    bouton.classList.add('actif');
    voix.defaultPlaybackRate = voix.playbackRate = vitesse;
    suivant();
  }
  // Texte arabe à toucher pour l'entendre ; simple texte tant que le son n'est pas enregistré.
  function motParle(texte, son) {
    if (!son) return el('span', null, voyelles(texte));
    const b = el('button', null, voyelles(texte));
    b.type = 'button';
    b.addEventListener('click', () => lire([son], b));
    return b;
  }
  voix.addEventListener('ended', suivant);
  voix.addEventListener('play', () => document.dispatchEvent(new CustomEvent('geopo-lecture', { detail: voix })));
  document.addEventListener('geopo-lecture', e => { if (e.detail !== voix) taire(); });

  // Sans accents ni voyelles arabes, pour chercher « ete » ou « كتاب ».
  const simple = t => t.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0655]/g, '').toLowerCase();
  // Pendant une recherche, les thèmes qui contiennent le mot s'ouvrent ; ils se referment quand on l'efface.
  function filtrer() {
    const q = simple($('ar-cherche').value.trim());
    let trouve = false;
    $('ar-mots').querySelectorAll('.lex-theme').forEach(bloc => {
      let n = 0;
      bloc.querySelectorAll('tbody').forEach(corps => {
        let ici = 0;
        corps.querySelectorAll('.lex-mot').forEach(tr => { tr.hidden = !tr.dataset.cherche.includes(q); if (!tr.hidden) ici++; });
        corps.hidden = !ici;
        n += ici;
      });
      bloc.hidden = !n;
      bloc.open = q !== '' && n > 0;
      trouve = trouve || n > 0;
    });
    $('ar-mots').querySelectorAll('.ar-theme').forEach(h => { h.hidden = q !== ''; });
    $('ar-rien').hidden = trouve;
  }

  function ligne(m, cls, qui) {
    const b = el(m.t == null ? 'div' : 'button', 'ar-ligne ' + cls);
    const ar = el('span', 'ar', voyelles(m.ar));
    ar.lang = D.langue;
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
    courant = ep;
    lignes = [];
    $('ar-titre').textContent = `${ep.num}. ${ep.titre}`;
    $('ar-theme').textContent = ep.theme;
    $('ar-lecteur').hidden = !ep.duree;
    $('ar-chapitres').replaceChildren();
    const liste = $('ar-liste');
    if (!ep.duree) {
      liste.replaceChildren(el('p', 'ar-intro', "L'audio de cet épisode n'est pas encore enregistré. Voici déjà ses mots."), ...ep.mots.map(m => ligne(m, 'mot')));
      return;
    }
    liste.textContent = 'Chargement…';
    peindre();
    try {
      const res = await fetch(`${D.dossier}episodes/${deux(ep.num)}.json`);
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

  // Le son et la barre du bas sont dans lecteur/lecteur.js : ouvrir un autre épisode ne coupe pas celui qui joue.
  const piste = ep => ({
    cle: 'arabe/' + D.prefixe + ep.num, genre: 'arabe', src: `${D.dossier}episodes/${deux(ep.num)}.mp3`, titre: `${ep.num}. ${ep.titre}`,
    album: `Arabe ${D.nom.toLowerCase()}`, duree: ep.duree, memo: `${D.memo}position-${ep.num}`, lien: adresse(ep.num),
  });
  const aller = (t, lire) => L.aller(piste(courant), t, lire);

  function peindre() {
    if (!courant || !courant.duree) return;
    const p = piste(courant), position = L.positionDe(p), joue = L.joue(p);
    const barre = $('ar-barre');
    barre.max = courant.duree;
    barre.value = position;
    barre.setAttribute('aria-valuetext', `${temps(position)} sur ${temps(courant.duree)}`);
    $('ar-ecoule').textContent = temps(position);
    $('ar-reste').textContent = '-' + temps(courant.duree - position);
    $('ar-jouer').textContent = joue ? '❚❚' : '▶';
    $('ar-jouer').setAttribute('aria-label', joue ? 'Pause' : 'Lire');
    $('ar-erreur').textContent = L.erreurDe(p);
    const boutons = [...$('ar-chapitres').children];
    const dernier = liste => liste.filter(b => Number(b.dataset.t) <= position + 0.05).pop();
    const chapitre = dernier(boutons);
    boutons.forEach(b => b.classList.toggle('actif', b === chapitre));
    // Une ligne n'est surlignée que pendant la partie qui la lit (pas pendant l'astuce ou le test).
    const l = dernier(lignes);
    const active = l && chapitre && Number(l.dataset.t) >= Number(chapitre.dataset.t) ? l : null;
    lignes.forEach(x => x.classList.toggle('actif', x === active));
    if (active && active !== peindre.derniere && joue) active.scrollIntoView({ block: 'center', behavior: 'smooth' });
    peindre.derniere = active;
  }

  $('ar-cherche').addEventListener('input', filtrer);
  $('ar-jouer').addEventListener('click', () => L.basculer(piste(courant)));
  $('ar-recul').addEventListener('click', () => aller(L.positionDe(piste(courant)) - L.PAS));
  $('ar-avance').addEventListener('click', () => aller(L.positionDe(piste(courant)) + L.PAS));
  $('ar-barre').addEventListener('input', e => aller(Number(e.target.value)));
  $('ar-vitesse').addEventListener('click', e => {
    const v = VITESSES[(VITESSES.indexOf(L.vitesse('arabe')) + 1) % VITESSES.length];
    L.vitesse('arabe', v);
    e.target.textContent = String(v).replace('.', ',') + '×';
  });

  document.addEventListener('geopo-lecteur', peindre);

  return { afficher, adresse, dialecte: () => D, el, memoire, voyelles, tableMots, motParle, lire, NOMS };
})();
