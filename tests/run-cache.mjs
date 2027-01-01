// Memo v69 cache + theme tests — node tests/run-cache.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const map = new Map();
globalThis.localStorage = { getItem: k => map.has(k) ? map.get(k) : null, setItem: (k, v) => map.set(k, String(v)), removeItem: k => map.delete(k) };
const T = require('../memo-theme.js');
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };

ok('task colours kept, routing works', () => {
  for (const m of ['build','code','browse','chat','voice','vision','map','game','writing','translate','error','success']) assert.ok(T.MOODS[m], m);
  assert.equal(T.moodForTask('build-map3d', '3D India map'), 'map');
  assert.equal(T.moodForTask('browse', ''), 'browse');
  assert.equal(T.moodForTask('chat', 'hello'), 'chat');
});
ok('theme lock respected', () => {
  T.setThemeLock('build'); assert.equal(T.applyMood('browse'), 'build');
  T.setThemeLock('off'); assert.equal(T.applyMood('build'), 'chat');
  T.setThemeLock('auto'); assert.equal(T.applyMood('browse'), 'browse');
});
ok('ideas kept', () => {
  const ideas = T.ideasForYou({ hour: 9, lastTitle: 'India map', openTasks: 2, hasBuild: true, usage: { build: 3 } });
  assert.ok(ideas.length >= 4 && ideas.length <= 6);
  assert.ok(ideas.some(i => i.id === 'continue'));
});
ok('no bunny anywhere in shell', () => {
  for (const f of ['index.html','app.js','styles.css','sw.js','memo-theme.js','manifest.webmanifest','.github/workflows/pages.yml'])
    assert.ok(!/bunny/i.test(read(f)), f);
  assert.ok(!fs.existsSync(new URL('../memo-bunny.js', import.meta.url)));
});
ok('sw network-first shell, cache-first static only', () => {
  const sw = read('sw.js');
  assert.match(sw, /CACHE_VERSION = 'v69'/);
  assert.match(sw, /networkFirst\(request, SHELL_CACHE/);
  assert.match(sw, /cacheFirst\(request, STATIC_CACHE\)/);
  assert.ok(!/stale-while-revalidate/i.test(sw));
  assert.match(sw, /Promise\.allSettled/); // precache miss never blocks activation
  assert.match(sw, /skipWaiting/);
  assert.match(sw, /clients\.claim/);
  assert.match(sw, /KEEP_CACHES\.includes/); // old caches deleted on activate
  assert.match(sw, /searchParams\.has\('reset'\)/);
  assert.match(sw, /Offline/); // offline fallback
});
ok('reset preserves chats/keys', () => {
  const idx = read('index.html');
  assert.match(idx, /reset.*1/);
  assert.match(idx, /caches\.delete/);
  assert.match(idx, /unregister/);
  assert.ok(!/localStorage\.clear|indexedDB\.deleteDatabase/.test(idx));
  assert.match(read('app.js'), /\?reset=1/);
});
ok('version consistent ?v=69 everywhere', () => {
  for (const f of ['index.html','app.js','manifest.webmanifest']) {
    const refs = read(f).match(/\?v=[0-9a-z-]+/g) || [];
    assert.ok(refs.length > 0, f);
    assert.ok(refs.every(r => r === '?v=69'), f + ' ' + refs.join(','));
  }
  assert.match(read('app.js'), /APP_VERSION = 'v69'/);
});
ok('deploy stages every shell file', () => {
  const wf = read('.github/workflows/pages.yml');
  for (const f of ['quality.js','memo-brain.js','memo-ops.js','memo-plus.js','memo-connect.js','sherpa-voice.js','memo-theme.js'])
    assert.ok(wf.includes(f), f);
});
ok('reload guard once per version', () => {
  assert.match(read('app.js'), /localStorage\.getItem\(SW_RELOAD_GUARD_KEY\)/);
  assert.match(read('app.js'), /localStorage\.setItem\(SW_RELOAD_GUARD_KEY/);
});
console.log(`\n${n}/${n} cache+theme tests passed`);
