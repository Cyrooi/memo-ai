// Memo Ai service worker — v79 skytrip-preview-fix (kill-switch for caching).
// v71: API keys live in localStorage + IndexedDB vault; SW updates only
// delete Cache Storage, never localStorage/IndexedDB, so keys survive.
// NO fetch handler, NO precache: the browser always loads fresh files from
// the network, so a stale/mixed cache can never hang the app again.
// On activate it deletes every old app cache (sherpa voice engine kept).
// It exists only for push notifications. Chats/keys in localStorage and
// IndexedDB are never touched.
const CACHE_VERSION = 'v161';
const SHERPA_CACHE = 'memo-sherpa-engine'; // ~44MB voice engine: keep across updates

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith('memo-shell-') && key !== 'memo-shell-' + CACHE_VERSION).map((key) => caches.delete(key))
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
        Promise.all(keys.filter((k) => k.startsWith('memo-shell-')).map((k) => caches.delete(k)))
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

// Fetch interception is defined with the offline shell below (v132: version match fixed).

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
  let url = (event.notification.data && event.notification.data.url) || './'; try{const u=new URL(url,self.location.origin); url=u.origin===self.location.origin?u.href:self.location.origin+'/';}catch(e){url='./';}
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return clients.openWindow(url);
  }));
});
// v135: network-first for ALL same-origin GETs. Cache-first versioned
// assets locked in stale/mixed app.js+quality.js precached during deploy
// propagation, so live kept routing Tetris to free models despite the
// exact-local intercept. Cache is now offline fallback only.
const SHELL_CACHE = 'memo-shell-' + CACHE_VERSION;
self.addEventListener('fetch', (e)=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin) return;
  e.respondWith(fetch(e.request).then(res=>{
    if(res.ok){const c=res.clone();caches.open(SHELL_CACHE).then(x=>x.put(e.request,c)).catch(()=>{});}
    return res;
  }).catch(()=>caches.match(e.request).then(r=>r||caches.match('./index.html'))));
});
