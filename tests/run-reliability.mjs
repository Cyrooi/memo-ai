// Memo v70 reliability tests — node tests/run-reliability.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok -', name); };
const idx = read('index.html'), app = read('app.js'), sw = read('sw.js');

ok('kill-switch SW: no fetch, no precache, clears caches, push kept', () => {
  assert.ok(!/addEventListener\('fetch'/.test(sw));
  assert.ok(!/caches\.open|SHELL_ASSETS|networkFirst|cacheFirst/.test(sw));
  assert.match(sw, /CACHE_VERSION = 'v70'/);
  assert.match(sw, /caches\.delete/);
  assert.match(sw, /addEventListener\('push'/);
});
ok('no auto-reload paths in app', () => {
  assert.ok(!/controllerchange/.test(app));
  assert.ok(!/MEMO_AI_SW_UPDATED/.test(app));
  assert.match(app, /updates never force-reload/);
});
ok('instant chat init: ready before deferred work', () => {
  const init = app.slice(app.indexOf('function init() {'), app.indexOf('\ninit();'));
  assert.ok(init.indexOf('renderMessages()') < init.indexOf('window.__memoReady = true'));
  assert.ok(init.indexOf('window.__memoReady = true') < init.indexOf('afterFirstPaint'));
  assert.ok(init.indexOf('loadLazyModules()') > init.indexOf('whenIdle'));
  assert.ok(!/checkForAppUpdate\(\{ manual: false \}\)/.test(init));
});
ok('heavy modules lazy, theme colours stay blocking', () => {
  for (const f of ['memo-brain.js','memo-ops.js','memo-plus.js','memo-connect.js','sherpa-voice.js'])
    assert.ok(!idx.includes(`src="./${f}`), f + ' not blocking');
  assert.ok(idx.includes('src="./memo-theme.js?v=70"'), 'colours kept');
  assert.match(app, /LAZY_MODULES/);
  for (const f of ['memo-brain.js','memo-ops.js','memo-plus.js','memo-connect.js','sherpa-voice.js'])
    assert.ok(app.includes(f + '?v=70'), f + ' lazy-loaded');
});
ok('exact-error banner + watchdog with error text', () => {
  assert.match(idx, /__memoShowError/);
  assert.match(idx, /memo-ai:last-error/);
  assert.match(idx, /Open Safe Mode/);
  assert.match(idx, /\},5000\);/);
});
ok('render caps for large local data', () => {
  assert.match(app, /MESSAGE_RENDER_WINDOW = 30/);
  assert.match(app, /allRows\.slice\(0, 50\)/);
  assert.match(app, /mountedPreviewCount >= 1/);
});
ok('fonts never block paint', () => {
  assert.match(idx, /media="print" onload="this\.media='all'"/);
});
ok('version v70 consistent, no bunny', () => {
  for (const f of ['index.html','app.js','manifest.webmanifest']) {
    const refs = read(f).match(/\?v=[0-9a-z-]+/g) || [];
    assert.ok(refs.every(r => r === '?v=70'), f + ' ' + refs.join(','));
  }
  assert.match(app, /APP_VERSION = 'v70'/);
  assert.ok(!/bunny/i.test(idx + app + sw));
});
ok('deploy stages lazy modules too', () => {
  const wf = read('.github/workflows/pages.yml');
  for (const f of ['memo-brain.js','memo-ops.js','memo-plus.js','memo-connect.js','sherpa-voice.js','memo-theme.js','quality.js'])
    assert.ok(wf.includes(f), f);
});

ok('phone recovery: hang flag -> auto safe + SW/cache clear, chats kept', () => {
  assert.match(idx, /memo-ai:boot-incomplete/);
  assert.match(idx, /memo-ai:auto-safe/);
  assert.match(idx, /unregister/);
  assert.ok(!/localStorage\.clear|indexedDB\.deleteDatabase/.test(idx));
  assert.match(app, /sessionStorage\.getItem\('memo-ai:auto-safe'\)/);
  assert.match(app, /localStorage\.removeItem\('memo-ai:boot-incomplete'\)/);
});
ok('corrupt/large localStorage quarantined, malformed chats dropped', () => {
  assert.match(app, /:quarantine:/);
  assert.match(app, /__memoQuarantined/);
  assert.match(app, /Array\.isArray\(c\.messages\)/);
  assert.match(app, /chats = good\.slice\(0, 300\)/);
  assert.match(app, /Saved chat could not render/);
});

console.log(`\n${n}/${n} reliability tests passed`);
