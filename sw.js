// Memo Ai service worker — v79 skytrip-preview-fix (kill-switch for caching).
// v71: API keys live in localStorage + IndexedDB vault; SW updates only
// delete Cache Storage, never localStorage/IndexedDB, so keys survive.
// NO fetch handler, NO precache: the browser always loads fresh files from
// the network, so a stale/mixed cache can never hang the app again.
// On activate it deletes every old app cache (sherpa voice engine kept).
// It exists only for push notifications. Chats/keys in localStorage and
// IndexedDB are never touched.
const CACHE_VERSION = 'v129';
const SHERPA_CACHE = 'memo-sherpa-engine'; // ~44MB voice engine: keep across updates

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== SHERPA_CACHE && key !== 'memo-shell-v129').map((key) => caches.delete(key))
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
  let url = (event.notification.data && event.notification.data.url) || './'; try{const u=new URL(url,self.location.origin); url=u.origin===self.location.origin?u.href:self.location.origin+'/';}catch(e){url='./';}
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return clients.openWindow(url);
  }));
});
// v89 offline shell: versioned precache, network-first navigation with
// cache fallback (never stale online), cache-first versioned assets.
const SHELL_CACHE = 'memo-shell-v129';
const SHELL = ['./','./index.html','./styles.css?v=129','./app.js?v=129','./quality.js?v=129','./agent-tools.js?v=129','./web-tools.js?v=129','./skills-data.js?v=129','./memo-theme.js?v=129','./memo-knowledge.js?v=129','./memo-world.js?v=129','./memo-plugins.js?v=129','./memo-next.js?v=129','./memo-max.js?v=129','./memo-heal.js?v=129','./memo-repair.js?v=129','./memo-antigravity.js?v=129','./memo-infinity.js?v=129','./memo-worst.js?v=129','./memo-batch.js?v=129','./memo-mobile.js?v=129','./memo-fresh.js?v=129','./memo-mega.js?v=129','./memo-best.js?v=129','./memo-power.js?v=129','./memo-loop.js?v=129','./memo-brain.js?v=129','./memo-ops.js?v=129','./memo-plus.js?v=129','./memo-connect.js?v=129','./sherpa-voice.js?v=129','./manifest.webmanifest?v=129'];
self.addEventListener('install', (e)=>{ e.waitUntil(caches.open(SHELL_CACHE).then(c=>Promise.allSettled(SHELL.map(u=>c.add(u))))); });
self.addEventListener('activate', (e)=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('memo-shell-')&&k!==SHELL_CACHE).map(k=>caches.delete(k))))); });
self.addEventListener('fetch', (e)=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin) return;
  if(e.request.mode==='navigate'){ e.respondWith(Promise.race([fetch(e.request),new Promise((_,rej)=>setTimeout(rej,2500))]).catch(()=>caches.match('./index.html'))); return; }
  if(new URLSearchParams(u.search).get('v')===CACHE_VERSION.slice(1).split('-')[0]){ e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok){const c=res.clone();caches.open(SHELL_CACHE).then(x=>x.put(e.request,c));}return res;}))); }
});
