const CACHE = 'ijsvonk-2.2.0';
const FILES = [
  './', './index.html', './style.css', './manifest.webmanifest',
  ...['config', 'levels', 'sim', 'tussen', 'baan', 'camera', 'invoer', 'main', 'ui', 'view3d', 'slee', 'decor', 'dieren', 'winkel', 'opslag', 'synth', 'audio', 'versie', 'samen', 'net'].map(n => `./js/${n}.js`),
  './js/vendor/three.module.js', './js/vendor/LICENSE.txt',
  './assets/icons/192.png', './assets/icons/512.png',
];
self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE).then(cache => cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' }))))
));
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting' || event.data?.type === 'skipWaiting') self.skipWaiting();
});
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ijsvonk-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const hit = await cache.match(event.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(event.request); }
    catch (error) {
      if (event.request.mode === 'navigate') {
        const shell = await cache.match('./index.html'); if (shell) return shell;
      }
      throw error;
    }
  }));
});
