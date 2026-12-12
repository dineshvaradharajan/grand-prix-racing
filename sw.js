// Keeps the big, rarely changing files (car models, three.js and its Draco decoder) in the browser after the
// first visit, so later visits load them from the device instead of downloading ~50 MB again. Everything
// else (the page, scripts, styles) still comes from the network, so updates arrive as usual.
// Bump CACHE when a car model file is replaced: the old cache is then thrown away.
const CACHE = 'gp-assets-v1';
const KEEP = /\/assets\/cars\/[^/]+\.glb$|\/node_modules\/three\//;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('gp-assets-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !KEEP.test(u.pathname)) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request);
    if (hit) return hit;
    const r = await fetch(e.request);
    if (r.ok && r.status === 200) c.put(e.request, r.clone());
    return r;
  }));
});
