// Offline support for every list (one worker covers the whole site): serve the app from cache instantly, refresh the cache in the background.
// Bump VERSION after changing any file so phones pick up the update.
const VERSION = 'v2';
const CACHE = `checklist-${VERSION}`;
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './groceries/', './groceries/index.html', './groceries/manifest.webmanifest',
  './shows/', './shows/index.html', './shows/manifest.webmanifest',
  './app.js', './app.css',
  ...['', 'groceries-', 'shows-'].flatMap((p) =>
    ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png'].map((f) => `./icons/${p}${f}`)),
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req)
        .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});
