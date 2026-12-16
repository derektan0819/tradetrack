// TradeLog service worker: network first so updates show up right away; the cached copy keeps the app opening offline.
const CACHE = 'tradelog-v3';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'fonts/sora-latin-400-normal.woff2', 'fonts/sora-latin-500-normal.woff2', 'fonts/sora-latin-600-normal.woff2', 'fonts/sora-latin-700-normal.woff2'];
// On a weak signal the network can hang for a long time: after this many ms, open the saved copy instead.
const NETWORK_TIMEOUT = 4000;

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    // Only touch this app's own caches: other apps on the same github.io domain share this cache storage.
    .then(keys => Promise.all(keys.filter(k => k.startsWith('tradelog-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // The page itself skips the browser's HTTP cache (GitHub Pages keeps it for 10 minutes), so updates appear on the next open.
  const network = fetch(req, req.mode === 'navigate' ? { cache: 'no-cache' } : undefined)
    .then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
      return res;
    });
  // Opening the app with ?quick=1 (home-screen shortcut) uses the same saved page.
  const opts = req.mode === 'navigate' ? { ignoreSearch: true } : undefined;
  const fallback = () => caches.match(req, opts).then(hit => hit || caches.match('index.html')).then(r => r || Response.error());
  event.respondWith(new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done) { done = true; resolve(r); } };
    // Slow network: use the cached copy if there is one, otherwise keep waiting for the network.
    const timer = setTimeout(() => caches.match(req, opts).then(hit => { if (hit) finish(hit); }), NETWORK_TIMEOUT);
    network.then(r => { clearTimeout(timer); finish(r); })
      .catch(() => { clearTimeout(timer); fallback().then(finish); });
  }));
});
