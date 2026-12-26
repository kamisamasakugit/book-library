// Bump VERSION on every release so phones pick up the new files.
const VERSION = 'v11', APP = 'app-' + VERSION, COVERS = 'covers';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'vendor/zxing-reader.js', 'vendor/zxing_reader.wasm', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['app', 'isbn', 'merge', 'csv', 'shoptext', 'install', 'config', 'lookup', 'db', 'drive', 'scanner'].map((n) => `js/${n}.js`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(APP).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('app-') && k !== APP).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin && u.hostname === 'localhost') { // development: always the newest files, cache only when the server is off
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  } else if (u.origin === location.origin) e.respondWith(caches.open(APP).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request)));
  else if (u.hostname === 'covers.openlibrary.org' || (u.hostname === 'kinokuniya.co.th' && u.pathname.startsWith('/cdn/shop/files/'))) e.respondWith(caches.open(COVERS).then(async (c) => {
    const hit = await c.match(u.href); if (hit) return hit;
    const r = await fetch(u.href, { mode: 'cors' }); if (r.ok) e.waitUntil(c.put(u.href, r.clone())); return r;
  }));
});
