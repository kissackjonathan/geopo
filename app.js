const pages = document.querySelectorAll('.page');
const tabs = document.querySelectorAll('.tabbar a');
const title = document.getElementById('page-title');
const COURS = window.GEOPO_COURS || [];
const FAMILLES = window.GEOPO_FAMILLES || [];
const familleDe = cours => FAMILLES.find(f => f.famille === cours.famille);

// Routes: #carte, #carte/<pays>, #marches, #base, #base/<catégorie>, #podcast, #podcast/<épisode>, #arabe, #arabe/<épisode>, #arabe/lexique, #arabe/cours, #arabe/regles-<n>, #arabe/algerien, #arabe/dz-<page>, #cours/<id>
function show() {
  const hash = (location.hash || '#carte').slice(1);
  const [route, arg] = hash.split('/');
  const pageId = route === 'cours' ? 'base' : route;
  const target = document.getElementById(pageId) || document.getElementById('carte');
  pages.forEach(p => { p.hidden = p !== target; });
  tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === target.id));
  title.textContent = target.dataset.title;
  document.body.dataset.page = target.id;
  document.body.classList.toggle('sur-carte', target.id === 'carte');
  if (target.id === 'carte') GeopoCarte.afficher(route === 'carte' ? arg : null);
  if (target.id === 'marches') GeopoMarches.afficher();
  if (target.id === 'podcast') GeopoPodcast.afficher(arg);
  if (target.id === 'arabe') GeopoArabe.afficher(arg);
  if (target.id === 'base') showBase(route === 'cours' ? arg : null, route === 'base' ? arg : null);
  // Retour à une liste de cours : on retrouve l'endroit où on l'avait laissée.
  window.scrollTo(0, route === 'base' ? defilements[hash] || 0 : 0);
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function dessin(famille) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '20 0 180 150');
  svg.setAttribute('class', 'dessin');
  svg.setAttribute('aria-hidden', 'true');
  // Dessins écrits dans cours/familles.js, contenu statique de ce dépôt.
  svg.innerHTML = famille.dessin;
  return svg;
}

const nombre = n => n + ' cours';
const coursDe = famille => COURS.filter(c => c.famille === famille.famille);

function renderTuiles() {
  const box = document.getElementById('base-tuiles');
  if (box.childElementCount) return;
  FAMILLES.forEach(f => {
    const a = el('a', 'tuile');
    a.href = '#base/' + f.id;
    a.style.setProperty('--c', f.couleur);
    const texte = el('span', 'tuile-texte');
    texte.append(el('strong', null, f.nom), el('span', null, nombre(coursDe(f).length)));
    a.append(dessin(f), texte);
    box.append(a);
  });
}

function rangCours(c) {
  const a = el('a', 'rang');
  a.href = '#cours/' + c.id;
  a.style.setProperty('--c', familleDe(c)?.couleur || '');
  const texte = el('span', 'rang-texte');
  texte.append(el('strong', null, c.titre.split(' : ')[0]), el('span', null, c.resume));
  a.append(texte);
  return a;
}

function renderFamille(f) {
  const box = document.getElementById('base-famille');
  if (box.dataset.famille === f.id) return;
  box.dataset.famille = f.id;
  const cours = coursDe(f);
  const tete = el('header', 'famille-tete');
  const retour = el('a', 'back', '‹ Toutes les catégories');
  retour.href = '#base';
  tete.append(retour, el('h2', null, f.nom), el('p', null, nombre(cours.length)), dessin(f));
  const liste = el('div', 'rangs');
  liste.append(...cours.map(rangCours));
  box.replaceChildren(tete, liste);
}

// Recherche dans tous les cours, sans tenir compte des accents ni des majuscules.
const simplifier = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'").toLowerCase();
const champ = document.getElementById('base-q');
champ.addEventListener('input', () => {
  const mots = simplifier(champ.value).split(/\s+/).filter(Boolean);
  const box = document.getElementById('base-trouves');
  document.getElementById('base-tuiles').hidden = mots.length > 0;
  box.hidden = !mots.length;
  window.scrollTo(0, 0);
  if (!mots.length) return;
  const note = c => mots.every(m => simplifier(c.titre.split(' : ')[0]).includes(m)) ? 3 : mots.every(m => simplifier(c.titre).includes(m)) ? 2 : mots.every(m => simplifier(`${c.titre} ${c.resume} ${c.famille}`).includes(m)) ? 1 : 0;
  const trouves = COURS.map(c => [note(c), c]).filter(([n]) => n).sort((a, b) => b[0] - a[0]);
  box.replaceChildren(...(trouves.length ? trouves.map(([, c]) => rangCours(c)) : [el('p', 'base-intro', 'Aucun cours trouvé.')]));
});

// Position de chaque liste au moment où on ouvre un de ses éléments.
const defilements = {};
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
document.getElementById('base').addEventListener('click', e => {
  if (e.target.closest('.rang, .tuile')) defilements[(location.hash || '#carte').slice(1)] = window.scrollY;
  else if (e.target.closest('.famille-tete .back')) defilements[location.hash.slice(1)] = 0;
});

const loaded = {};
async function showBase(id, idFamille) {
  const list = document.getElementById('base-list');
  const vueFamille = document.getElementById('base-famille');
  const view = document.getElementById('base-cours');
  const cours = COURS.find(c => c.id === id);
  const famille = cours ? familleDe(cours) : FAMILLES.find(f => f.id === idFamille);
  document.getElementById('base').style.setProperty('--c', famille ? famille.couleur : '');
  list.hidden = Boolean(cours || famille);
  vueFamille.hidden = Boolean(cours) || !famille;
  view.hidden = !cours;
  if (!cours) { if (famille) renderFamille(famille); else renderTuiles(); return; }
  const retour = document.getElementById('base-retour');
  retour.textContent = '‹ ' + (famille ? famille.nom : 'Tous les cours');
  retour.href = famille ? '#base/' + famille.id : '#base';
  const body = document.getElementById('base-cours-body');
  if (body.dataset.cours === id) return;
  body.dataset.cours = id;
  body.textContent = 'Chargement…';
  try {
    if (!loaded[id]) {
      const res = await fetch(cours.fichier);
      if (!res.ok) throw new Error(res.status);
      loaded[id] = await res.text();
    }
    // Course files are our own static content from this repo.
    body.innerHTML = loaded[id];
    const tete = body.querySelector('.cours-head');
    if (tete && famille) tete.append(dessin(famille));
    if (cours.quiz) buildQuiz(cours);
  } catch (err) {
    body.textContent = "Impossible de charger le cours. Vérifie ta connexion puis réessaie.";
    delete body.dataset.cours;
  }
}

function buildQuiz(cours) {
  const box = document.querySelector(`[data-quiz="${cours.id}"]`);
  const scoreEl = document.getElementById('quiz-score-' + cours.id);
  if (!box) return;
  let answered = 0, good = 0;
  const total = cours.quiz.length;
  const updateScore = () => {
    scoreEl.textContent = answered === total
      ? `Score final : ${good} / ${total}`
      : `Score : ${good} / ${answered} (${total - answered} questions restantes)`;
  };
  box.textContent = '';
  cours.quiz.forEach((item, i) => {
    const q = el('div', 'q');
    q.append(el('p', 'q-text', `${i + 1}. ${item.q}`));
    const opts = el('div', 'q-opts');
    const expl = el('p', 'q-expl', item.e);
    expl.hidden = true;
    // Shuffle the answers so the right one is not always in the same place.
    const order = item.r.map((_, j) => j);
    for (let k = order.length - 1; k > 0; k--) { const m = Math.floor(Math.random() * (k + 1)); [order[k], order[m]] = [order[m], order[k]]; }
    order.forEach(j => {
      const txt = item.r[j];
      const b = el('button', 'q-opt', txt);
      b.dataset.idx = j;
      b.type = 'button';
      b.addEventListener('click', () => {
        if (q.dataset.done) return;
        q.dataset.done = '1';
        answered++;
        if (j === item.ok) good++;
        opts.querySelectorAll('button').forEach(x => {
          const k = Number(x.dataset.idx);
          x.disabled = true;
          if (k === item.ok) x.classList.add('right');
          else if (k === j) x.classList.add('wrong');
        });
        expl.hidden = false;
        updateScore();
      });
      opts.append(b);
    });
    q.append(opts, expl);
    box.append(q);
  });
  scoreEl.textContent = '';
  const reset = document.querySelector(`[data-quiz-reset="${cours.id}"]`);
  if (reset) reset.onclick = () => { buildQuiz(cours); box.scrollIntoView({ behavior: 'smooth' }); };
}

// In-page anchors inside a course (sommaire) scroll instead of changing the route.
document.addEventListener('click', e => {
  const a = e.target.closest('#base-cours-body a[href^="#"]');
  if (!a) return;
  const t = document.getElementById(a.getAttribute('href').slice(1));
  if (t) { e.preventDefault(); t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
});

window.addEventListener('hashchange', show);
show();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}
