// Memo Ai service worker — v79 skytrip-preview-fix (kill-switch for caching).
// v71: API keys live in localStorage + IndexedDB vault; SW updates only
// delete Cache Storage, never localStorage/IndexedDB, so keys survive.
// NO fetch handler, NO precache: the browser always loads fresh files from
// the network, so a stale/mixed cache can never hang the app again.
// On activate it deletes every old app cache (sherpa voice engine kept).
// It exists only for push notifications. Chats/keys in localStorage and
// IndexedDB are never touched.
const CACHE_VERSION = 'v132';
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
// v89 offline shell: versioned precache, network-first navigation with
// cache fallback (never stale online), cache-first versioned assets.
const SHELL_CACHE = 'memo-shell-' + CACHE_VERSION; // v132: derived, so stamped live build (v132-<sha>) gets its own cache and old shells are deleted
const SHELL = ['./','./index.html','./styles.css?v=132','./app.js?v=132','./quality.js?v=132','./agent-tools.js?v=132','./web-tools.js?v=132','./skills-data.js?v=132','./memo-theme.js?v=132','./memo-knowledge.js?v=132','./memo-world.js?v=132','./memo-plugins.js?v=132','./memo-next.js?v=132','./memo-max.js?v=132','./memo-heal.js?v=132','./memo-repair.js?v=132','./memo-antigravity.js?v=132','./memo-infinity.js?v=132','./memo-worst.js?v=132','./memo-batch.js?v=132','./memo-mobile.js?v=132','./memo-fresh.js?v=132','./memo-mega.js?v=132','./memo-best.js?v=132','./memo-power.js?v=132','./memo-loop.js?v=132','./memo-brain.js?v=132','./memo-ops.js?v=132','./memo-plus.js?v=132','./memo-connect.js?v=132','./sherpa-voice.js?v=132','./manifest.webmanifest?v=132'];
self.addEventListener('install', (e)=>{ e.waitUntil(caches.open(SHELL_CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'}))))); });
self.addEventListener('activate', (e)=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('memo-shell-')&&k!==SHELL_CACHE).map(k=>caches.delete(k))))); });
self.addEventListener('fetch', (e)=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==self.location.origin) return;
  if(e.request.mode==='navigate'){ e.respondWith(Promise.race([fetch(e.request),new Promise((_,rej)=>setTimeout(rej,2500))]).catch(()=>caches.match('./index.html'))); return; }
  // v132: match stamped live ?v=132-<sha> (and bare ?v=132 local)
  const vParam=new URLSearchParams(u.search).get('v');
  if(vParam===CACHE_VERSION.slice(1)||vParam===CACHE_VERSION.slice(1).split('-')[0]){ e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(res.ok){const c=res.clone();caches.open(SHELL_CACHE).then(x=>x.put(e.request,c));}return res;}))); }
});
