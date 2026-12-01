const CACHE_NAME = 'ouruhk-fanchants-v3';
const CORE_ASSETS = [
  './',
  './index.html',
  './editor.html',
  './manifest.webmanifest',
  './assets/css/styles.css',
  './assets/css/editor.css',
  './assets/js/romanize-kr.js',
  './assets/js/parser.js',
  './assets/js/app.js',
  './assets/js/editor.js',
  './assets/img/ouruhk.ico',
  './assets/img/ouruhk_logo_1.png',
  './assets/img/ouruhk_logo.png',
  './songs/index.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(CORE_ASSETS);
      try {
        const res = await fetch('./songs/index.json');
        if (res.ok) {
          const catalog = await res.json();
          if (Array.isArray(catalog.songs)) {
            await Promise.allSettled(catalog.songs.map((s) => cache.add(`./${s.file}`)));
          }
        }
      } catch (_) {}
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('youtube.com') || url.hostname.includes('ytimg.com') || url.hostname.includes('googlevideo.com')) {
    return;
  }
  event.respondWith(
    (async () => {
      try {
        const networkRes = await fetch(req);
        if (networkRes && networkRes.ok && (url.origin === self.location.origin || url.hostname.includes('fonts.g'))) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(req, networkRes.clone());
        }
        return networkRes;
      } catch (_) {
        const cached = await caches.match(req, { ignoreSearch: false });
        if (cached) return cached;
        if (req.mode === 'navigate') {
          const fallbackIndex = await caches.match('./index.html');
          if (fallbackIndex) return fallbackIndex;
        }
        throw new Error('Offline');
      }
    })()
  );
});
