/* Wortkarten offline support.
   The page itself: network first (you always get the newest version when online), cached copy when offline.
   Icons, Firebase library and fonts: served from the cache, refreshed in the background.
   Firebase data calls are never cached. */
const CACHE = 'wortkarten-v4';
const CORE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // live data (Firestore, sign-in) always goes to the network
  if (/firestore\.googleapis\.com|identitytoolkit|securetoken|accounts\.google\.com/.test(url.host)) return;

  // the page: network first, fall back to the cached copy
  if (req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('.html'))) {
    e.respondWith(
      // 'no-cache' = always ask GitHub for the newest file (it otherwise keeps an old copy for up to 10 minutes)
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // icons, Firebase library, fonts: cache first, refresh in the background
  const cacheable = url.origin === location.origin || /gstatic\.com|fonts\.googleapis\.com/.test(url.host);
  if (!cacheable) return;
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) caches.open(CACHE).then(c => c.put(req, res.clone()));
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
