// Panel Edén's service worker: keeps the app shell (the page, its code, fonts and images) so the installed app opens
// at once and without connection. It handles only same-origin GETs under /panel/, so API calls (/api/) and Supabase
// (another origin) always go to the network and their responses are never stored.
const CACHE = 'eden-shell-v1';
const PAGE = '/panel/';
const SHELL = [PAGE, '/panel/manifest.webmanifest', '/panel/icon-192.png', '/panel/icon-512.png', '/panel/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Keeps a good, final answer (never a redirect, such as the one to sign in). */
const keep = (key, response) => {
  if (response.ok && !response.redirected) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(key, copy));
  }
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(PAGE)) return;
  if (request.mode === 'navigate') {
    // Network first, so a new version shows at once; every panel route is the same page, kept for offline.
    event.respondWith(fetch(request).then((response) => keep(PAGE, response)).catch(() => caches.match(PAGE)));
  } else if (url.pathname.startsWith('/panel/assets/')) {
    // Built files carry a content hash in their name, so a stored copy is never stale.
    event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((response) => keep(request, response))));
  }
});
