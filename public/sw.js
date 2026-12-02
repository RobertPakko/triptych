// Triptych service worker: makes the game installable and lets it open offline.
//
// - Pages (navigations): network first, so a new deploy is picked up right away; the cached
//   copy is the offline fallback.
// - Our own files: cache first. Vite fingerprints the bundles, so a cached file never goes stale.
// - Artwork from Wikimedia Commons: cache first, capped, so a game started online can be
//   finished on a flaky connection without refetching big images.

const SHELL = 'triptych-shell-v1';
const ART = 'triptych-art-v1';
const ART_LIMIT = 200; // Room for the Learn wall as well as a few days of games.

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './favicon.svg', './manifest.webmanifest'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== ART).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cacheName, limit) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((k) => cache.delete(k)));
}

async function cacheFirst(request, cacheName, limit) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone()).catch(() => {});
    if (limit) trim(cacheName, limit);
  }
  return response;
}

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) (await caches.open(SHELL)).put('./', response.clone());
    return response;
  } catch {
    return (await caches.match('./')) ?? Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate' && url.origin === location.origin) {
    event.respondWith(networkFirst(request));
  } else if (url.origin === location.origin || url.hostname.startsWith('fonts.g')) {
    // Our bundles, plus Google Fonts (its CSS and font files are versioned by URL too).
    event.respondWith(cacheFirst(request, SHELL));
  } else if (url.hostname.endsWith('wikimedia.org') && request.destination === 'image') {
    event.respondWith(cacheFirst(request, ART, ART_LIMIT));
  }
});
