const CACHE_VERSION = 'v68';
const CACHE_NAME = `memo-ai-shell-${CACHE_VERSION}`;
const CRITICAL_ASSETS = [
  './index.html',
  `./styles.css?v=${CACHE_VERSION.slice(1)}`,
  `./app.js?v=${CACHE_VERSION.slice(1)}`,
  `./skills-data.js?v=${CACHE_VERSION.slice(1)}`,
  `./web-tools.js?v=${CACHE_VERSION.slice(1)}`,
  `./agent-tools.js?v=${CACHE_VERSION.slice(1)}`,
  `./quality.js?v=${CACHE_VERSION.slice(1)}`,
  `./memo-brain.js?v=${CACHE_VERSION.slice(1)}`,
  `./memo-ops.js?v=${CACHE_VERSION.slice(1)}`,
  `./memo-plus.js?v=${CACHE_VERSION.slice(1)}`,
  `./memo-connect.js?v=${CACHE_VERSION.slice(1)}`,
  `./sherpa-voice.js?v=${CACHE_VERSION.slice(1)}`,
  `./memo-bunny.js?v=${CACHE_VERSION.slice(1)}`,
  `./manifest.webmanifest?v=${CACHE_VERSION.slice(1)}`
];
const OPTIONAL_ASSETS = [
  './',
  `./icons/apple-touch-icon.png?v=${CACHE_VERSION.slice(1)}`,
  `./icons/icon-192.png?v=${CACHE_VERSION.slice(1)}`,
  `./icons/icon-512.png?v=${CACHE_VERSION.slice(1)}`,
  `./icons/favicon-32.png?v=${CACHE_VERSION.slice(1)}`
];

async function cacheAsset(cache, asset, required) {
  const res = await fetch(asset, { cache: 'no-cache' });
  if (!res || !res.ok) {
    if (required) throw new Error(`Failed to cache ${asset}: ${res ? res.status : 'network error'}`);
    return;
  }
  await cache.put(asset, res);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Fail install if core shell assets fail so a broken cache never replaces a working installed app
      await Promise.all(CRITICAL_ASSETS.map((asset) => cacheAsset(cache, asset, true)));
      await Promise.all(
        OPTIONAL_ASSETS.map((asset) => cacheAsset(cache, asset, false).catch(() => null))
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE_NAME && key !== 'memo-sherpa-engine').map((key) => caches.delete(key))
      );
      await self.clients.claim();
      const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        client.postMessage({ type: 'MEMO_AI_SW_UPDATED', version: CACHE_VERSION });
      }
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'GET_VERSION') {
    const reply = { type: 'MEMO_AI_SW_VERSION', version: CACHE_VERSION };
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage(reply);
    } else if (event.source) {
      event.source.postMessage(reply);
    }
  }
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

  // sherpa-onnx engine from CDN: cache-first so repeat loads use no data.
  if (url.origin === 'https://cdn.jsdelivr.net' && url.pathname.includes('/npm/sherpa-onnx@')) {
    event.respondWith(
      caches.open('memo-sherpa-engine').then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const res = await fetch(request);
        if (res && res.ok) cache.put(request, res.clone()).catch(() => {});
        return res;
      })
    );
    return;
  }
  if (
    url.origin !== self.location.origin ||
    url.pathname.includes('/llm/') ||
    url.pathname.endsWith('/sw.js')
  ) {
    return;
  }

  const isAppShell =
    request.mode === 'navigate' ||
    url.pathname.endsWith('/app.js') ||
    url.pathname.endsWith('/skills-data.js') ||
    url.pathname.endsWith('/web-tools.js') ||
    url.pathname.endsWith('/agent-tools.js') ||
    url.pathname.endsWith('/quality.js') ||
    url.pathname.endsWith('/memo-brain.js') ||
    url.pathname.endsWith('/memo-ops.js') ||
    url.pathname.endsWith('/memo-plus.js') ||
    url.pathname.endsWith('/memo-connect.js') ||
    url.pathname.endsWith('/sherpa-voice.js') ||
    url.pathname.endsWith('/memo-bunny.js') ||
    url.pathname.endsWith('/styles.css') ||
    url.pathname.endsWith('/manifest.webmanifest') ||
    url.pathname.endsWith('/index.html');

  if (isAppShell) {
    // Stale-while-revalidate: open instantly from cache, refresh in background.
    // The version check in app.js still prompts/reloads when a new build lands.
    event.respondWith(
      caches.match(request.mode === 'navigate' ? './index.html' : request, { ignoreSearch: true }).then((cached) => {
        const network = fetch(request, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            const cacheKey = request.mode === 'navigate' ? './index.html' : request;
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, clone)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            const rootFallback = await caches.match('./');
            if (rootFallback) return rootFallback;
          }
          return new Response('Offline', { status: 503, statusText: 'Offline' });
        });
        return cached || network;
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

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : '' }; }
  const title = data.title || 'Memo Ai';
  event.waitUntil(self.registration.showNotification(title, {
    body: data.body || 'Reminder',
    tag: data.tag || 'memo-ai',
    data: { url: data.url || './' }
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return clients.openWindow(url);
  }));
});
