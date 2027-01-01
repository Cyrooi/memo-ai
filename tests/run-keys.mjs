// Memo v75 key-vault tests — node tests/run-keys.mjs
// Simulates: v70 keys -> v75 update -> SW/reset/safe/quarantine -> LS wipe.
// Keys must survive all of it; NVIDIA must be ready with only its own key.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const app = read('app.js'), idx = read('index.html'), sw = read('sw.js'), css = read('styles.css');
let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log('ok -', name); };
const okAsync = async (name, fn) => { await fn(); passed++; console.log('ok -', name); };

// Extract the pure KEY VAULT block from app.js and run it for real.
const block = app.split('// === KEY VAULT (v71) START ===')[1].split('// === KEY VAULT (v71) END ===')[0];
assert.ok(block && block.length > 500, 'vault block found');
const V = new Function(block + `; return { KEY_VAULT_LS_KEY, PROTECTED_STORAGE_KEYS,
  isProtectedStorageKey, vaultParseKeys, normalizeVault, vaultHasKeys, buildVault,
  mergeVaultIntoSettings, pickNewerVault, isStaleNvidiaHealth, providerReady,
  nvidiaProxyRequest, formatSavedTime, idbVaultPut, idbVaultGet };`)();

// Minimal fake localStorage + IndexedDB (request/transaction shape).
function fakeLS() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
           removeItem: (k) => m.delete(k), clear: () => m.clear(), _map: m };
}
function fakeIDB() {
  const stores = new Map();
  const req = (fn) => { const r = {}; queueMicrotask(() => { try { r.result = fn(); r.onsuccess?.(); } catch (e) { r.error = e; r.onerror?.(); } }); return r; };
  return { open() {
    const r = {};
    queueMicrotask(() => {
      const db = {
        createObjectStore: (n) => { if (!stores.has(n)) stores.set(n, new Map()); },
        transaction: (n) => { const store = stores.get(n) || stores.set(n, new Map()).get(n);
          const tx = { objectStore: () => ({
            put: (v, k) => req(() => { store.set(k, structuredClone(v)); queueMicrotask(() => tx.oncomplete?.()); }),
            get: (k) => req(() => structuredClone(store.get(k)))
          }) }; return tx; },
        close() {}
      };
      r.result = db; if (!stores.has('vault')) r.onupgradeneeded?.(); r.onsuccess?.();
    });
    return r;
  } };
}

const KEYS = { openrouter: 'sk-or-test-1', nvidia: 'nvapi-test-2', groq: 'gsk_test3', google: 'AIzaTest4' };
const ls = fakeLS(); const idb = fakeIDB();
let vault;

await okAsync('v70 keys seed the vault (LS + IndexedDB) on v75 load', async () => {
  const settings = { directKeys: { ...KEYS }, gatewayKey: '' };
  ls.setItem('memo-ai:v1:settings', JSON.stringify(settings));
  vault = V.buildVault({ directKeys: settings.directKeys, savedAtByProvider: { nvidia: 1700000000000 } });
  ls.setItem(V.KEY_VAULT_LS_KEY, JSON.stringify(vault));
  assert.equal(await V.idbVaultPut(vault, idb), true);
  assert.deepEqual(Object.keys(vault.providers).sort(), ['google', 'groq', 'nvidia', 'openrouter']);
  assert.equal(V.formatSavedTime(1700000000000).length > 0, true);
});

ok('simulated update: version bumped, storage key names unchanged, keys intact', () => {
  assert.match(app, /APP_VERSION = 'v75'/);
  assert.match(sw, /CACHE_VERSION = 'v75'/);
  for (const f of ['index.html', 'app.js', 'manifest.webmanifest']) {
    const refs = read(f).match(/\?v=[0-9a-z-]+/g) || [];
    assert.ok(refs.length && refs.every((r) => r === '?v=75'), f + ' ' + refs.join(','));
  }
  // Same storage names as v70 => an update reads the same saved keys.
  for (const name of ['memo-ai:v1:settings', 'memo-ai:v1:worker', 'memo-ai:v1:githubToken', 'memo-ai:v1:keyVault'])
    assert.ok(app.includes(`'${name}'`), name);
  const settings = JSON.parse(ls.getItem('memo-ai:v1:settings'));
  assert.deepEqual(settings.directKeys, KEYS);
});

ok('SW update / cache reset / safe mode never touch key storage', () => {
  for (const [name, src] of [['app.js', app], ['index.html', idx], ['sw.js', sw]]) {
    assert.ok(!/localStorage\.clear|sessionStorage\.clear|indexedDB\.deleteDatabase/.test(src), name);
  }
  assert.ok(!/localStorage|indexedDB/.test(sw.replace(/\/\/[^\n]*/g, '')), 'SW code touches no key storage');
  // No removeItem may target settings/keyVault; worker/github only explicit.
  for (const line of app.split('\n').filter((l) => l.includes('localStorage.removeItem'))) {
    assert.ok(!/STORAGE_KEYS\.(settings|keyVault)/.test(line), line.trim());
  }
  assert.match(app, /if \(!isProtectedStorageKey\(key\)\) localStorage\.removeItem\(key\)/);
  for (const k of V.PROTECTED_STORAGE_KEYS) assert.equal(V.isProtectedStorageKey(k), true, k);
  assert.equal(V.isProtectedStorageKey('memo-ai:v1:chats'), false);
});

ok('quarantine: corrupt settings heal from vault, keys restored', () => {
  ls.setItem('memo-ai:v1:settings', '{corrupt!!');
  const fresh = { directKeys: {}, gatewayKey: '' }; // loadJson fallback
  const changed = V.mergeVaultIntoSettings(fresh, V.normalizeVault(JSON.parse(ls.getItem(V.KEY_VAULT_LS_KEY))));
  assert.equal(changed, true);
  assert.deepEqual(fresh.directKeys, KEYS);
});

await okAsync('localStorage wiped: IndexedDB backup restores all 4 keys', async () => {
  ls.clear();
  assert.equal(ls.getItem('memo-ai:v1:settings'), null);
  const fromIdb = await V.idbVaultGet(idb);
  assert.ok(V.vaultHasKeys(fromIdb));
  const fresh = { directKeys: {}, gatewayKey: '' };
  V.mergeVaultIntoSettings(fresh, fromIdb);
  assert.deepEqual(fresh.directKeys, KEYS);
});

ok('explicit clear is honoured; newer vault wins (no resurrection)', () => {
  const cleared = V.buildVault({ directKeys: { ...KEYS, nvidia: '' }, now: Date.now() + 1000 });
  assert.equal(cleared.providers.nvidia, undefined);
  assert.deepEqual(V.pickNewerVault(vault, cleared), cleared);
  assert.deepEqual(V.pickNewerVault(cleared, vault), cleared);
});

ok('NVIDIA ready with only NVIDIA key: default proxy, no backend Authorization', () => {
  const req = V.nvidiaProxyRequest(KEYS.nvidia, '', 'https://memo-ai-nvidia-proxy.mukthu-j.workers.dev');
  assert.equal(req.baseUrl, 'https://memo-ai-nvidia-proxy.mukthu-j.workers.dev/nvidia/v1');
  assert.deepEqual(req.headers, { 'X-Nvidia-Api-Key': KEYS.nvidia });
  assert.ok(!('Authorization' in req.headers));
  const custom = V.nvidiaProxyRequest(KEYS.nvidia, 'https://my-worker.example/', 'https://default.example');
  assert.equal(custom.baseUrl, 'https://my-worker.example/nvidia/v1');
  assert.match(app, /return nvidiaProxyRequest\(apiKey, getWorkerConfig\(\)\.url, DEFAULT_NVIDIA_PROXY_URL\)/);
  assert.match(app, /function nvidiaProxyMissing\(\) \{\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*return getProviderKeys\('nvidia'\)\.length === 0;/);
  assert.ok(!app.includes('needs your free Worker proxy'), 'old backend-key error gone');
  assert.ok(!/Authorization: `Bearer \$\{w\.key\}`, 'X-Nvidia-Api-Key'/.test(app), 'no backend auth on NVIDIA route');
});

ok('readyCount 4/4: stale NVIDIA proxy health cleared, others ready', () => {
  const stale = { ok: false, reason: 'needs your free Worker proxy — see Backend sync + NVIDIA proxy below', at: 1 };
  assert.equal(V.isStaleNvidiaHealth(stale), true);
  assert.equal(V.isStaleNvidiaHealth({ ok: false, reason: 'invalid key' }), false);
  const health = { openrouter: { ok: true }, nvidia: stale, groq: { ok: true }, google: null };
  const ready = Object.keys(KEYS).filter((pid) =>
    V.providerReady({ providerId: pid, keyCount: 1, health: health[pid], coolSec: 0 })).length;
  assert.equal(ready, 4);
  assert.equal(V.providerReady({ providerId: 'nvidia', keyCount: 0, health: null, coolSec: 0 }), false);
  assert.match(app, /delete poolHealth\.nvidia/);
});

ok('autosave on paste/input + Saved indicator + persist + dirty guard', () => {
  assert.match(app, /viewSettings\.addEventListener\('input'/);
  assert.match(app, /viewSettings\.addEventListener\('paste'/);
  assert.match(app, /delay = 250/);
  assert.match(app, /navigator\.storage\?\.\persist/);
  assert.match(app, /restoreKeysFromIdb\(\)/);
  assert.match(app, /data-saved-indicator/);
  assert.match(app, /Saved ✓/);
  assert.match(css, /\.key-saved-indicator/);
  assert.match(app, /if \(!dirtyKeyProviders\.has\(p\.id\)\) return;/);
  assert.match(app, /idbVaultPut\(keyVault\)/);
  assert.match(app, /flushKeyAutosaves\(\)/);
});

ok('copy: no backend key for NVIDIA; backend only sync/publish/push', () => {
  assert.match(idx, /NVIDIA needs no backend key/);
  assert.match(idx, /only for sync, publish and push/);
  assert.match(idx, /autosaves on this device/);
  assert.match(app, /No backend key needed for NVIDIA/);
  assert.ok(!idx.includes('Just paste your backend key once and tap Save on device'));
});

console.log(`\n${passed} key-vault tests passed`);
