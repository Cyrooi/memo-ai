const CACHE_NAME = 'memo-ai-shell-v11';
const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=11',
  './app.js?v=11',
  './skills-data.js?v=11',
  './manifest.webmanifest?v=11',
  './icons/apple-touch-icon.png?v=11',
  './icons/icon-192.png?v=11',
  './icons/icon-512.png?v=11',
  './icons/favicon-32.png?v=11'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        SHELL_ASSETS.map((asset) =>
          fetch(asset, { cache: 'no-cache' })
            .then((res) => (res && res.ok ? cache.put(asset, res) : null))
            .catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin || url.pathname.includes('/llm/')) {
    return;
  }

  const isAppShell =
    request.mode === 'navigate' ||
    url.pathname.endsWith('/app.js') ||
    url.pathname.endsWith('/skills-data.js') ||
    url.pathname.endsWith('/styles.css') ||
    url.pathname.endsWith('/index.html');

  if (isAppShell) {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            const cacheKey = request.mode === 'navigate' ? './index.html' : request;
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, clone)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const fallback = await caches.match(request.mode === 'navigate' ? './index.html' : request);
          return fallback || new Response('Offline', { status: 503, statusText: 'Offline' });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => new Response('Offline', { status: 503, statusText: 'Offline' }));
    })
  );
});
