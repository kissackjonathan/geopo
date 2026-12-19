const pages = document.querySelectorAll('.page');
const tabs = document.querySelectorAll('.tabbar a');
const title = document.getElementById('page-title');

function show() {
  const id = (location.hash || '#carte').slice(1);
  const target = document.getElementById(id) || document.getElementById('carte');
  pages.forEach(p => { p.hidden = p !== target; });
  tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === target.id));
  title.textContent = target.dataset.title;
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', show);
show();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}
