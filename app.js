const pages = document.querySelectorAll('.page');
const tabs = document.querySelectorAll('.tabbar a');
const title = document.getElementById('page-title');
const COURS = window.GEOPO_COURS || [];

// Routes: #carte, #carte/<pays>, #marches, #base, #podcast, #arabe, #arabe/<épisode>, #arabe/lexique, #cours/<id>
function show() {
  const hash = (location.hash || '#carte').slice(1);
  const [route, arg] = hash.split('/');
  const pageId = route === 'cours' ? 'base' : route;
  const target = document.getElementById(pageId) || document.getElementById('carte');
  pages.forEach(p => { p.hidden = p !== target; });
  tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === target.id));
  title.textContent = target.dataset.title;
  document.body.classList.toggle('sur-carte', target.id === 'carte');
  if (target.id === 'carte') GeopoCarte.afficher(route === 'carte' ? arg : null);
  if (target.id === 'marches') GeopoMarches.afficher();
  if (target.id === 'podcast') GeopoPodcast.afficher();
  if (target.id === 'arabe') GeopoArabe.afficher(arg);
  if (target.id === 'base') showBase(route === 'cours' ? arg : null);
  window.scrollTo(0, 0);
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function renderCards() {
  const box = document.getElementById('base-cards');
  if (box.childElementCount) return;
  COURS.forEach(c => {
    const a = el('a', 'card cours-card');
    a.href = '#cours/' + c.id;
    a.append(el('span', 'cours-card-fam', c.famille), el('h2', null, c.titre), el('p', null, c.resume), el('span', 'badge', 'Mis à jour le ' + c.maj));
    box.append(a);
  });
}

const loaded = {};
async function showBase(id) {
  const list = document.getElementById('base-list');
  const view = document.getElementById('base-cours');
  const cours = COURS.find(c => c.id === id);
  if (!cours) { renderCards(); list.hidden = false; view.hidden = true; return; }
  list.hidden = true; view.hidden = false;
  title.textContent = 'Cours';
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
