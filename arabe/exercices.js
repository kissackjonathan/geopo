// Onglet « Cours » de la page Arabe : règles du dialecte, lecture et écoute, chacune avec ses tests.
// Adresses : #arabe/cours, puis #arabe/regles (liste) et #arabe/regles-3 (un cours) ; pareil pour lecture et ecoute. En algérien : #arabe/dz-cours…
window.GeopoExercices = (() => {
  const { adresse, dialecte, el, memoire, voyelles, tableMots, motParle, lire, NOMS } = GeopoArabe;
  const RUBRIQUES = {
    regles: { titre: 'Cours', arabe: 'قَواعِد', texte: 'Les règles, une par une : les verbes, le passé, le futur, je, tu, il… Un test à la fin de chaque cours.', unite: 'cours' },
    lecture: { titre: 'Lecture', arabe: 'قِرايِة', texte: "Des textes en lettres arabes. D'abord une phrase, puis des histoires avec des questions précises.", unite: 'exercices' },
    ecoute: { titre: 'Listening', arabe: 'سَمَع', texte: "La même chose à l'oreille : tu écoutes, puis tu réponds. Le texte apparaît après.", unite: 'exercices' },
  };
  const MOTIF = /^(regles|lecture|ecoute)(?:-(\d+))?$/;
  const connait = arg => arg === 'cours' || MOTIF.test(arg || '');
  const nombreDe = x => (x.q ? x.q.length : x.blocs.reduce((n, b) => n + b.q.length, 0));
  const score = (rub, n) => memoire.lire(`score-${rub}-${n}`);

  function lien(href, cls, titre, ...suite) {
    const a = el('a', cls);
    a.href = href;
    a.append(el('strong', null, titre), ...suite);
    return a;
  }
  function bouton(cls, texte, action) {
    const b = el('button', cls, texte);
    b.type = 'button';
    b.addEventListener('click', () => action(b));
    return b;
  }
  // Texte où le français et l'arabe se mélangent : chaque passage arabe garde son sens de lecture.
  function mixte(parent, texte) {
    texte = texte.replace(/ ([?!:;»])/g, '\u00a0$1');
    texte.split(/([\u0621-\u0652]+(?:[ ،]+[\u0621-\u0652]+)*[؟!.]?)/).forEach((bout, i) => {
      if (!bout) return;
      if (i % 2) { const b = el('bdi', 'ar-dans', voyelles(bout)); b.lang = dialecte().langue; parent.append(b); } else parent.append(bout);
    });
    if (/^[\u0621-\u0652]/.test(texte) && !/[a-zà-ÿ]/i.test(texte)) parent.dir = 'rtl';
    return parent;
  }

  function dessiner(boite, donnees, arg) {
    const [, rub, n] = MOTIF.exec(arg) || [];
    const element = n && donnees[rub][n - 1];
    boite.replaceChildren(...(!rub ? accueil(donnees) : element ? page(donnees, rub, Number(n), element) : liste(donnees, rub)));
  }

  function accueil(donnees) {
    return Object.entries(RUBRIQUES).map(([rub, r]) => {
      const faits = donnees[rub].filter((_, i) => score(rub, i + 1)).length;
      const mot = el('span', 'ex-mot', voyelles(r.arabe));
      mot.lang = dialecte().langue;
      const a = lien(adresse(rub), 'ex-rubrique', r.titre, el('span', 'ex-texte', r.texte),
        el('span', 'ex-compte', `${donnees[rub].length} ${r.unite}` + (faits ? ` · ${faits} faits` : '')));
      a.dataset.rubrique = rub;
      a.prepend(mot);
      return a;
    });
  }

  function retour(href, texte) {
    const a = el('a', 'back', '‹ ' + texte);
    a.href = href;
    return a;
  }

  function liste(donnees, rub) {
    const r = RUBRIQUES[rub], noeuds = [retour(adresse('cours'), 'Retour'), el('h2', 'ex-titre', r.titre)];
    let niveau = null;
    donnees[rub].forEach((x, i) => {
      if (x.niveau && x.niveau !== niveau) noeuds.push(el('h3', 'ar-theme', niveau = x.niveau));
      const fait = score(rub, i + 1), nb = nombreDe(x);
      const detail = el('span', fait ? 'small pret' : 'small', fait ? `Meilleur score : ${fait} sur ${nb}` : `${nb} questions`);
      noeuds.push(lien(adresse(`${rub}-${i + 1}`), 'card ar-episode', '', ...(x.resume ? [el('span', 'small ex-resume', x.resume)] : []), detail));
      mixte(noeuds.at(-1).firstChild, `${i + 1}. ${x.titre}`);
    });
    return noeuds;
  }

  function page(donnees, rub, n, x) {
    const r = RUBRIQUES[rub], corps = el('div', 'ex-corps'), pied = el('div', 'ex-pied');
    const titre = mixte(el('h2', 'ex-titre'), x.titre);
    const commencer = () => {
      const total = nombreDe(x);
      let bon = 0, reste = total;
      const surReponse = juste => {
        if (juste) bon++;
        if (--reste) return;
        if (bon >= Number(score(rub, n) || 0)) memoire.ecrire(`score-${rub}-${n}`, bon);
        const suivant = donnees[rub][n];
        const res = el('p', 'quiz-score', `${bon} sur ${total}` + (bon === total ? ' : parfait !' : ''));
        res.setAttribute('role', 'status');
        pied.append(res, bouton('ex-recommencer', 'Recommencer', () => { commencer(); corps.scrollIntoView({ block: 'start' }); }));
        if (suivant) { const a = mixte(el('a', 'ex-suivant'), `Suivant : ${suivant.titre}`); a.href = adresse(`${rub}-${n + 1}`); a.dir = 'ltr'; pied.append(a); }
      };
      pied.replaceChildren();
      corps.replaceChildren(...(rub === 'regles'
        ? [...regle(x), el('h3', null, 'Le test'), ...x.q.map((q, i) => question(q, i + 1, surReponse))]
        : x.blocs.map((b, i) => bloc(b, rub, x.blocs.length > 1 ? i + 1 : 0, surReponse))));
    };
    commencer();
    return [retour(adresse(rub), r.titre), titre, corps, pied];
  }

  function regle(x) {
    const noeuds = [el('p', 'ar-intro', x.resume)];
    let puces = null;
    x.blocs.forEach(b => {
      if (!b.li) puces = null;
      if (b.h) noeuds.push(el('h3', null, b.h));
      if (b.mots) noeuds.push(tableMots([b]));
      if (b.p) noeuds.push(riche(el('p'), b.p));
      if (b.li) {
        if (!puces) noeuds.push(puces = el('ul'));
        puces.append(riche(el('li'), b.li));
      }
    });
    return noeuds;
  }
  function riche(parent, bouts) {
    bouts.forEach(b => {
      if (typeof b === 'string') return mixte(parent, b);
      const ar = el('bdi', 'ex-exemple');
      ar.lang = dialecte().langue;
      ar.append(motParle(b.ar, b.s));
      parent.append(ar, ' ', el('span', 'ex-pr', b.pr));
    });
    parent.removeAttribute('dir');
    return parent;
  }

  // Un texte ou un son, ses questions, puis la correction (arabe, prononciation, français) quand tout est répondu.
  function bloc(b, rub, num, surReponse) {
    const boite = el('section', 'ex-bloc'), seul = b.lignes.length === 1;
    if (num) boite.append(el('h3', null, `Phrase ${num}`));
    if (rub === 'lecture') {
      const t = el('p', 'ex-lecture card', b.lignes.map(l => voyelles(l.ar)).join(' '));
      t.lang = dialecte().langue;
      t.dir = 'rtl';
      boite.append(t);
    } else {
      const sons = b.lignes.map(l => l.s), barre = el('div', 'ex-ecoute');
      if (sons.every(Boolean)) {
        barre.append(bouton('ex-jouer', '▶ Écouter', x => lire(sons, x)), bouton('ex-jouer lent', '🐢 Lentement', x => lire(sons, x, .75)));
      } else barre.append(el('p', 'ar-intro', 'Audio à venir.'));
      boite.append(barre);
    }
    const correction = el('div', 'ar-liste ex-correction');
    correction.hidden = true;
    correction.append(...(seul ? [] : [el('h3', null, 'Le texte, ligne par ligne')]), ...b.lignes.map(l => {
      const d = el('div', 'ar-ligne phrase'), ar = el('span', 'ar');
      ar.lang = dialecte().langue;
      ar.append(motParle(l.ar, l.s));
      d.append(ar, el('span', 'pr', (rub === 'ecoute' && !seul ? NOMS[l.qui] + ' : ' : '') + l.pr), el('span', 'fr', l.fr));
      return d;
    }));
    let reste = b.q.length;
    boite.append(...b.q.map((q, i) => question(q, b.q.length > 1 ? i + 1 : 0, juste => {
      if (!--reste) correction.hidden = false;
      surReponse(juste);
    })), correction);
    return boite;
  }

  function question(item, num, surReponse) {
    const q = el('div', 'q'), opts = el('div', 'q-opts'), expl = mixte(el('p', 'q-expl'), item.e);
    expl.hidden = true;
    const texte = mixte(el('p', 'q-text'), item.q);
    if (num) texte.prepend(`${num}. `);
    // La bonne réponse est la première dans les données : on mélange à l'affichage.
    const ordre = item.r.map((_, j) => j);
    for (let k = ordre.length - 1; k > 0; k--) { const m = Math.floor(Math.random() * (k + 1)); [ordre[k], ordre[m]] = [ordre[m], ordre[k]]; }
    const boutons = ordre.map(j => mixte(bouton('q-opt', '', b => {
      boutons.forEach(x => { x.disabled = true; });
      boutons[ordre.indexOf(0)].classList.add('right');
      if (j) b.classList.add('wrong');
      expl.hidden = false;
      surReponse(j === 0);
    }), item.r[j]));
    opts.append(...boutons);
    q.append(texte, opts, expl);
    return q;
  }

  return { connait, dessiner };
})();
