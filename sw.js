// Memo Ai service worker — v74 capability-auto-switch (kill-switch for caching).
// v71: API keys live in localStorage + IndexedDB vault; SW updates only
// delete Cache Storage, never localStorage/IndexedDB, so keys survive.
// NO fetch handler, NO precache: the browser always loads fresh files from
// the network, so a stale/mixed cache can never hang the app again.
// On activate it deletes every old app cache (sherpa voice engine kept).
// It exists only for push notifications. Chats/keys in localStorage and
// IndexedDB are never touched.
const CACHE_VERSION = 'v74';
const SHERPA_CACHE = 'memo-sherpa-engine'; // ~44MB voice engine: keep across updates

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== SHERPA_CACHE).map((key) => caches.delete(key))
      );
      await self.clients.claim();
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

// Deliberately NO 'fetch' listener: zero cache interception, zero stale shell.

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
