// Service worker : permet de jouer hors-ligne une fois l'app ouverte.
// Stratégie "réseau d'abord" : tes modifications apparaissent dès que tu recharges.
const CACHE = 'blokko-v7';
const ASSETS = ['./', 'index.html', 'style.css', 'config.js', 'logic.js', 'sudoku.js', 'game.js', 'src/storage.js', 'src/haptics.js', 'src/quality.js', 'src/fx.js', 'src/audio.js', 'src/drag.js', 'src/settings-ui.js', 'src/playtime.js', 'src/sudoku-ui.js', 'src/device.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        // Seules les réponses valides sont gardées pour le mode hors ligne (pas les pages d'erreur)
        if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
