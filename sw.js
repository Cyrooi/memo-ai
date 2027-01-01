// Memo Ai service worker — v69 cache overhaul.
// Network-first for HTML + app shell (never serve a stale mixed-version shell),
// cache-first only for static assets (icons/images/fonts) and the sherpa engine.
// Old caches are deleted on activate. Chats/keys live in localStorage/IndexedDB
// and are never touched by cache cleanup or ?reset=1.
const CACHE_VERSION = 'v69';
const SHELL_CACHE = `memo-ai-shell-${CACHE_VERSION}`;
const STATIC_CACHE = `memo-ai-static-${CACHE_VERSION}`;
const SHERPA_CACHE = 'memo-sherpa-engine'; // ~44MB voice engine: keep across updates
const KEEP_CACHES = [SHELL_CACHE, STATIC_CACHE, SHERPA_CACHE];
const ASSET_V = CACHE_VERSION.slice(1).split('-')[0]; // '69' even after deploy stamps v69-<sha>

const SHELL_ASSETS = [
  './index.html',
  `./styles.css?v=${ASSET_V}`,
  `./app.js?v=${ASSET_V}`,
  `./skills-data.js?v=${ASSET_V}`,
  `./web-tools.js?v=${ASSET_V}`,
  `./agent-tools.js?v=${ASSET_V}`,
  `./quality.js?v=${ASSET_V}`,
  `./memo-brain.js?v=${ASSET_V}`,
  `./memo-ops.js?v=${ASSET_V}`,
  `./memo-plus.js?v=${ASSET_V}`,
  `./memo-connect.js?v=${ASSET_V}`,
  `./sherpa-voice.js?v=${ASSET_V}`,
  `./memo-theme.js?v=${ASSET_V}`,
  `./manifest.webmanifest?v=${ASSET_V}`
];
const STATIC_ASSETS = [
  `./icons/apple-touch-icon.png?v=${ASSET_V}`,
  `./icons/icon-192.png?v=${ASSET_V}`,
  `./icons/icon-512.png?v=${ASSET_V}`,
  `./icons/favicon-32.png?v=${ASSET_V}`
];

const SHELL_FILES = [
  '/app.js', '/skills-data.js', '/web-tools.js', '/agent-tools.js',
  '/quality.js', '/memo-brain.js', '/memo-ops.js', '/memo-plus.js',
  '/memo-connect.js', '/sherpa-voice.js', '/memo-theme.js',
  '/styles.css', '/manifest.webmanifest', '/index.html'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // Best-effort precache: one missing asset must never block the new
      // worker from activating (that froze installed apps on old shells).
      const shell = await caches.open(SHELL_CACHE);
      await Promise.allSettled(
        SHELL_ASSETS.map(async (asset) => {
          const res = await fetch(asset, { cache: 'no-cache' });
          if (res && res.ok) await shell.put(asset, res);
        })
      );
      const statik = await caches.open(STATIC_CACHE);
      await Promise.allSettled(
        STATIC_ASSETS.map(async (asset) => {
          const res = await fetch(asset, { cache: 'no-cache' });
          if (res && res.ok) await statik.put(asset, res);
        })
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
        keys.filter((key) => !KEEP_CACHES.includes(key)).map((key) => caches.delete(key))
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
  if (data.type === 'CLEAR_CACHES') {
    // Cache-only reset: localStorage/IndexedDB (chats, keys) untouched.
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => k !== SHERPA_CACHE).map((k) => caches.delete(k)))
      )
    );
    return;
  }
  if (data.type === 'GET_VERSION') {
    const reply = { type: 'MEMO_AI_SW_VERSION', version: CACHE_VERSION };
    if (event.ports && event.ports[0]) event.ports[0].postMessage(reply);
    else if (event.source) event.source.postMessage(reply);
  }
});

async function networkFirst(request, cacheName, fallbackKey) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request, { cache: 'no-cache' });
    if (res && res.ok) cache.put(fallbackKey || request, res.clone()).catch(() => {});
    return res;
  } catch {
    const cached =
      (await cache.match(fallbackKey || request, { ignoreSearch: true })) ||
      (await caches.match(fallbackKey || request, { ignoreSearch: true }));
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const shell = await caches.match('./index.html', { ignoreSearch: true });
      if (shell) return shell;
      return new Response(
        '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Memo Ai offline</title><body style="font-family:system-ui;padding:24px"><h1>Memo Ai is offline</h1><p>Reconnect and reopen Memo. Your chats and keys are safe on this device.</p>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    }
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const res = await fetch(request);
  if (res && res.ok) cache.put(request, res.clone()).catch(() => {});
  return res;
}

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
    event.respondWith(cacheFirst(request, SHERPA_CACHE));
    return;
  }
  // Cross-origin APIs, LLM calls and sw.js itself: never cache, never intercept.
  if (
    url.origin !== self.location.origin ||
    url.pathname.includes('/llm/') ||
    url.pathname.endsWith('/sw.js')
  ) {
    return;
  }

  // ?reset=1 recovery: always network, never serve the broken cached shell.
  if (url.searchParams.has('reset')) {
    event.respondWith(fetch(request, { cache: 'reload' }).catch(() => networkFirst(request, SHELL_CACHE, './index.html')));
    return;
  }

  const isNavigate = request.mode === 'navigate' || url.pathname.endsWith('/index.html');
  const isShell = SHELL_FILES.some((f) => url.pathname.endsWith(f));
  if (isNavigate || isShell) {
    event.respondWith(networkFirst(request, SHELL_CACHE, isNavigate ? './index.html' : undefined));
    return;
  }

  const isStatic =
    /\.(png|jpe?g|webp|gif|svg|ico|woff2?|ttf)$/i.test(url.pathname) ||
    url.pathname.includes('/icons/');
  if (isStatic) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  event.respondWith(networkFirst(request, SHELL_CACHE));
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
