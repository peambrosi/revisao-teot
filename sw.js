// Mude o número abaixo sempre que publicar uma alteração.
const VERSAO = 'teot-v4';
const ARQUIVOS = ['./', 'index.html', 'style.css', 'app.js', 'logic.js', 'stats.js', 'analise.js', 'store.js', 'firebase-config.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];
const SDK = ['app', 'auth', 'firestore'].map(n => `https://www.gstatic.com/firebasejs/13.5.1/firebase-${n}.js`);
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(VERSAO).then(c => c.addAll([...ARQUIVOS, ...SDK]))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => clients.claim())));
// Internet primeiro; sem internet, usa a cópia guardada.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !u.href.startsWith('https://www.gstatic.com/firebasejs/'))) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then(c => c.put(e.request, copia)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
