// MemoOps tests — node tests/run-ops.mjs  (no deps, no network)
// IndexedDB is mocked as ABSENT for the fallback tests (per spec), plus a
// minimal fake IndexedDB to prove the primary path. localStorage is mocked.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MemoOps = require('../memo-ops.js');

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log('ok -', name);
  } catch (err) {
    failures.push(name);
    console.log('FAIL -', name, '\n   ', err.message);
  }
}

/* ---------------- mocks ---------------- */

class MockLocalStorage {
  constructor({ quotaBytes = Infinity } = {}) {
    this.map = new Map();
    this.quotaBytes = quotaBytes;
  }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(String(k)) ? this.map.get(String(k)) : null; }
  setItem(k, v) {
    k = String(k); v = String(v);
    let size = k.length + v.length;
    for (const [ek, ev] of this.map) if (ek !== k) size += ek.length + ev.length;
    if (size > this.quotaBytes) {
      const e = new Error('quota exceeded');
      e.name = 'QuotaExceededError'; e.code = 22;
      throw e;
    }
    this.map.set(k, v);
  }
  removeItem(k) { this.map.delete(String(k)); }
}

// Minimal fake IndexedDB: open/upgrade, transaction, get/put/delete/getAllKeys/getKey
function makeFakeIndexedDB() {
  const stores = new Map(); // storeName -> Map
  function request(produce) {
    const req = { result: undefined, error: null, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      try { req.result = produce(); req.onsuccess && req.onsuccess(); }
      catch (e) { req.error = e; req.onerror && req.onerror(); }
    });
    return req;
  }
  return {
    open() {
      const req = { result: null, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
      const db = {
        objectStoreNames: { contains: (n) => stores.has(n) },
        createObjectStore(n) { if (!stores.has(n)) stores.set(n, new Map()); },
        transaction(storeName) {
          const data = stores.get(storeName) || new Map();
          stores.set(storeName, data);
          const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
          const wrap = (fn) => {
            const req = request(fn);
            // tx completes after the request succeeds
            queueMicrotask(() => queueMicrotask(() => tx.oncomplete && tx.oncomplete()));
            return req;
          };
          tx.objectStore = () => ({
            get: (k) => wrap(() => (data.has(k) ? data.get(k) : undefined)),
            getKey: (k) => wrap(() => (data.has(k) ? k : undefined)),
            put: (v, k) => wrap(() => { data.set(k, v); return k; }),
            delete: (k) => wrap(() => { data.delete(k); return undefined; }),
            getAllKeys: () => wrap(() => [...data.keys()]),
          });
          return tx;
        },
      };
      req.result = db;
      queueMicrotask(() => {
        if (req.onupgradeneeded) req.onupgradeneeded();
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    },
    _stores: stores,
  };
}

/* ---------------- citations ---------------- */

await test('global MemoOps is set', () => {
  assert.equal(globalThis.MemoOps, MemoOps);
});

await test('citations remapped in order of first appearance, unused dropped', () => {
  const sources = [
    { title: 'A', url: 'https://a.example/1' },
    { title: 'B', url: 'https://b.example/2' },
    { title: 'C', url: 'https://c.example/3' },
  ];
  const out = MemoOps.renumberCitations('First [3], then [1], again [3].', sources);
  assert.equal(out.answer, 'First [1], then [2], again [1].');
  assert.deepEqual(out.sources.map((s) => s.title), ['C', 'A']);
});

await test('citations dedupe by URL (case/trailing slash/fragment-insensitive host)', () => {
  const sources = [
    { title: 'A', url: 'https://Example.com/page/' },
    { title: 'A dup', url: 'https://example.com/page' },
    { title: 'B', url: 'https://b.example/' },
  ];
  const out = MemoOps.renumberCitations('x [2] y [1] z [3]', sources);
  assert.equal(out.answer, 'x [1] y [1] z [2]');
  assert.deepEqual(out.sources.map((s) => s.title), ['A', 'B']); // first wins
});

await test('out-of-range citations dropped, spacing tidied', () => {
  const out = MemoOps.renumberCitations(
    'Keep [1] drop [99] and [0]. End [42]',
    [{ title: 'A', url: 'https://a.example' }]
  );
  assert.equal(out.answer, 'Keep [1] drop and. End');
  assert.equal(out.sources.length, 1);
});

await test('comma lists renumbered, deduped, partial drops kept', () => {
  const sources = [
    { title: 'A', url: 'https://a.example' },
    { title: 'B', url: 'https://b.example' },
  ];
  const out = MemoOps.renumberCitations('see [2, 1, 2, 99]', sources);
  assert.equal(out.answer, 'see [1, 2]');
  assert.deepEqual(out.sources.map((s) => s.title), ['B', 'A']);
});

await test('code spans, fences and markdown links untouched', () => {
  const sources = [{ title: 'A', url: 'https://a.example' }];
  const input = 'Real [1], code `[9]`, link [1](https://x.example)\n```\n[7]\n```';
  const out = MemoOps.renumberCitations(input, sources);
  assert.equal(out.answer, input);
  assert.equal(out.sources.length, 1);
});

await test('appendSources appends only used sources', () => {
  const sources = [
    { title: 'A', url: 'https://a.example' },
    { title: 'Unused', url: 'https://u.example' },
  ];
  const out = MemoOps.renumberCitations('hi [1]', sources, { appendSources: true });
  assert.equal(out.answer, 'hi [1]\n\nSources:\n[1] A — https://a.example');
});

await test('citations: empty/null/string sources do not throw', () => {
  assert.deepEqual(MemoOps.renumberCitations(null, null), { answer: '', sources: [] });
  const out = MemoOps.renumberCitations('a [2]', ['https://a.example', 'https://b.example']);
  assert.equal(out.answer, 'a [1]');
  assert.deepEqual(out.sources, ['https://b.example']);
});

/* ---------------- redaction ---------------- */

await test('redactSecrets: email, bearer, api key shapes', () => {
  assert.equal(MemoOps.redactSecrets('mail me at mukthu.j@gmail.com please'),
    'mail me at [redacted-email] please');
  assert.equal(MemoOps.redactSecrets('Authorization: Bearer abcdef1234567890'),
    'Authorization: [redacted]');
  assert.ok(!MemoOps.redactSecrets('key sk-or-v1-1234567890abcdefghij end').includes('1234567890'));
  assert.ok(!MemoOps.redactSecrets('ghp_1234567890abcdefghijklmnopqrstuv').includes('ghp_'));
  assert.ok(!MemoOps.redactSecrets('AIzaSy1234567890abcdefghijklmnopqrstu').includes('AIza'));
});

await test('redactSecrets: key=value, query params, JWT, url password', () => {
  assert.equal(MemoOps.redactSecrets('api_key=supersecret123'), 'api_key=[redacted]');
  assert.equal(MemoOps.redactSecrets('"password": "hunter2"'), '"password": [redacted]');
  assert.equal(
    MemoOps.redactSecrets('https://x.example/?token=abc123&q=cats'),
    'https://x.example/?token=[redacted]&q=cats'
  );
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturepart123';
  assert.ok(!MemoOps.redactSecrets('jwt ' + jwt).includes('eyJ'));
  assert.equal(MemoOps.redactSecrets('postgres://user:p4ssw0rd@db.example/app'),
    'postgres://user:[redacted]@db.example/app');
  // idempotent: redacting already-redacted text changes nothing
  const once = MemoOps.redactSecrets('api_key=supersecret123 token=abc123');
  assert.equal(MemoOps.redactSecrets(once), once);
});

await test('redactSecrets: ordinary text unchanged', () => {
  const s = 'The meeting is at 5, bring 3 cakes [1] and the token of appreciation.';
  assert.equal(MemoOps.redactSecrets(s), s);
  assert.equal(MemoOps.redactSecrets(null), '');
});

/* ---------------- storage: IDB absent -> localStorage fallback ---------------- */

await test('storage falls back to localStorage when IndexedDB absent', async () => {
  MemoOps._resetForTests();
  const ls = new MockLocalStorage();
  const cfg = MemoOps.configureStorage({ indexedDB: null, localStorage: ls });
  assert.equal(cfg.indexedDB, false);
  assert.equal(cfg.localStorage, true);

  const set = await MemoOps.idbSet('profile', { name: 'Mukthar', n: 3 });
  assert.deepEqual(set, { ok: true, backend: 'localstorage', persistent: true, error: undefined });
  assert.deepEqual(await MemoOps.idbGet('profile'), { name: 'Mukthar', n: 3 });

  await MemoOps.idbSet('count', 42);
  await MemoOps.idbSet('note', 'hello');
  await MemoOps.idbSet('nothing', null);
  assert.equal(await MemoOps.idbGet('count'), 42);
  assert.equal(await MemoOps.idbGet('note'), 'hello');
  assert.equal(await MemoOps.idbGet('nothing', 'fallback'), null); // stored null wins
  assert.equal(await MemoOps.idbGet('missing'), null);
  assert.equal(await MemoOps.idbGet('missing', 'fallback'), 'fallback');

  // namespaced in localStorage, plain keys untouched
  assert.ok(ls.getItem('memo-ops:profile') !== null);
  assert.equal(ls.getItem('profile'), null);

  assert.deepEqual(await MemoOps.idbKeys(), ['count', 'note', 'nothing', 'profile']);
  assert.deepEqual(await MemoOps.idbKeys('n'), ['note', 'nothing']);

  const del = await MemoOps.idbDel('note');
  assert.equal(del.ok, true);
  assert.equal(await MemoOps.idbGet('note', 'gone'), 'gone');
  assert.deepEqual(await MemoOps.idbKeys(), ['count', 'nothing', 'profile']);
});

await test('migrateLocalStorage is non-destructive and never overwrites', async () => {
  MemoOps._resetForTests();
  const ls = new MockLocalStorage();
  ls.setItem('memo-settings', '{"theme":"dark"}');
  ls.setItem('memo-name', 'Mukthar');
  MemoOps.configureStorage({ indexedDB: null, localStorage: ls });
  await MemoOps.idbSet('memo-name', 'Already here');

  const res = await MemoOps.migrateLocalStorage(['memo-settings', 'memo-name', 'absent-key']);
  assert.deepEqual(res.migrated, ['memo-settings']);
  assert.deepEqual(res.skipped, ['memo-name', 'absent-key']);
  assert.deepEqual(res.failed, []);
  // originals intact, existing destination not overwritten, raw string preserved
  assert.equal(ls.getItem('memo-settings'), '{"theme":"dark"}');
  assert.equal(ls.getItem('memo-name'), 'Mukthar');
  assert.equal(await MemoOps.idbGet('memo-settings'), '{"theme":"dark"}');
  assert.equal(await MemoOps.idbGet('memo-name'), 'Already here');
});

await test('quota error: ok=false, session copy still readable, no throw', async () => {
  MemoOps._resetForTests();
  const ls = new MockLocalStorage({ quotaBytes: 10 });
  MemoOps.configureStorage({ indexedDB: null, localStorage: ls });
  const set = await MemoOps.idbSet('big', 'x'.repeat(200));
  assert.equal(set.ok, false);
  assert.equal(set.backend, 'memory');
  assert.equal(set.persistent, false);
  assert.match(set.error, /quota/i);
  assert.equal(await MemoOps.idbGet('big'), 'x'.repeat(200));
});

await test('no IDB and no localStorage -> memory backend (Node)', async () => {
  MemoOps._resetForTests();
  MemoOps.configureStorage({ indexedDB: null, localStorage: null });
  const set = await MemoOps.idbSet('k', [1, 2]);
  assert.deepEqual(
    { ok: set.ok, backend: set.backend, persistent: set.persistent },
    { ok: true, backend: 'memory', persistent: false }
  );
  assert.deepEqual(await MemoOps.idbGet('k'), [1, 2]);
  assert.deepEqual(await MemoOps.idbKeys(), ['k']);
  const mig = await MemoOps.migrateLocalStorage(['anything']);
  assert.deepEqual(mig, { migrated: [], skipped: ['anything'], failed: [] });
});

await test('invalid keys handled without throwing', async () => {
  assert.equal((await MemoOps.idbSet('', 1)).ok, false);
  assert.equal((await MemoOps.idbSet(null, 1)).ok, false);
  assert.equal(await MemoOps.idbGet('', 'dflt'), 'dflt');
  assert.equal((await MemoOps.idbDel('')).ok, false);
});

/* ---------------- storage: fake IndexedDB primary path ---------------- */

await test('storage uses IndexedDB when present', async () => {
  MemoOps._resetForTests();
  const ls = new MockLocalStorage();
  MemoOps.configureStorage({ indexedDB: makeFakeIndexedDB(), localStorage: ls });
  const set = await MemoOps.idbSet('chat:1', { msgs: ['hi'] });
  assert.deepEqual(set, { ok: true, backend: 'indexeddb', persistent: true });
  assert.deepEqual(await MemoOps.idbGet('chat:1'), { msgs: ['hi'] });
  assert.equal(ls.length, 0); // nothing leaked into localStorage
  await MemoOps.idbSet('chat:2', 'two');
  assert.deepEqual(await MemoOps.idbKeys('chat:'), ['chat:1', 'chat:2']);
  assert.equal(await MemoOps.idbHas('chat:1'), true);
  await MemoOps.idbDel('chat:1');
  assert.equal(await MemoOps.idbGet('chat:1', 'gone'), 'gone');
});

await test('broken IndexedDB falls back to localStorage, still ok', async () => {
  MemoOps._resetForTests();
  const ls = new MockLocalStorage();
  const brokenIdb = { open() { throw new Error('idb exploded'); } };
  MemoOps.configureStorage({ indexedDB: brokenIdb, localStorage: ls });
  const set = await MemoOps.idbSet('k', 'v');
  assert.equal(set.ok, true);
  assert.equal(set.backend, 'localstorage');
  assert.equal(set.persistent, true);
  assert.match(set.error, /IndexedDB/);
  assert.equal(await MemoOps.idbGet('k'), 'v');
});

/* ---------------- observability log + health ---------------- */

await test('log ring buffer caps at 200, oldest dropped', () => {
  MemoOps._resetForTests();
  for (let i = 0; i < 250; i++) MemoOps.logEvent('tick', { i });
  const events = MemoOps.getLogEvents();
  assert.equal(events.length, 200);
  assert.equal(events[0].i, 50);
  assert.equal(events[199].i, 249);
  MemoOps.clearLog();
  assert.equal(MemoOps.getLogEvents().length, 0);
});

await test('logEvent redacts secrets, keys and emails before storage', () => {
  MemoOps._resetForTests();
  const stored = MemoOps.logEvent({
    type: 'provider_call',
    provider: 'openrouter',
    apiKey: 'sk-or-v1-1234567890abcdefghij',
    email: 'someone@example.com',
    message: 'failed for someone@example.com with token=abc123secret',
    nested: { authorization: 'Bearer abcdef123456', note: 'ok' },
    latencyMs: 120,
    ok: false,
  });
  const blob = JSON.stringify(MemoOps.getLogEvents());
  assert.ok(!blob.includes('sk-or-v1'));
  assert.ok(!blob.includes('someone@example.com'));
  assert.ok(!blob.includes('abc123secret'));
  assert.ok(!blob.includes('abcdef123456'));
  assert.equal(stored.apiKey, '[redacted]');
  assert.equal(stored.nested.note, 'ok');
  assert.equal(typeof stored.ts, 'number');
});

await test('summarizeHealth: provider success/latency/error counts', () => {
  const events = [
    { ts: 1, type: 'provider_call', provider: 'groq', ok: true, latencyMs: 100 },
    { ts: 2, type: 'provider_call', provider: 'groq', ok: true, latencyMs: 300 },
    { ts: 3, type: 'provider_call', provider: 'groq', ok: false, latencyMs: 50, error: 'rate limited for a@b.com' },
    { ts: 4, type: 'provider_call', provider: 'gemini', status: 200, durationMs: 200 },
    { ts: 5, type: 'provider_call', provider: 'gemini', status: 500, error: 'boom' },
    { ts: 6, type: 'app_open' },
  ];
  const h = MemoOps.summarizeHealth(events);
  assert.equal(h.total, 6);
  assert.equal(h.success, 3);
  assert.equal(h.errors, 2);
  assert.equal(h.other, 1);
  assert.equal(h.successRate, 3 / 5);
  assert.equal(h.avgLatencyMs, (100 + 300 + 50 + 200) / 4);
  assert.equal(h.minLatencyMs, 50);
  assert.equal(h.maxLatencyMs, 300);
  assert.equal(h.providers.groq.total, 3);
  assert.equal(h.providers.groq.success, 2);
  assert.equal(h.providers.groq.errors, 1);
  assert.equal(h.providers.groq.successRate, 2 / 3);
  assert.ok(!h.providers.groq.lastError.includes('a@b.com')); // redacted
  assert.equal(h.providers.gemini.errors, 1);
  assert.equal(h.providers.unknown.total, 1);
  assert.equal(h.lastTs, 6);
});

await test('summarizeHealth defaults to ring buffer; empty is safe', () => {
  MemoOps._resetForTests();
  const empty = MemoOps.summarizeHealth();
  assert.equal(empty.total, 0);
  assert.equal(empty.successRate, null);
  assert.equal(empty.avgLatencyMs, null);
  assert.deepEqual(empty.providers, {});
  MemoOps.logEvent('provider_success', { provider: 'groq', latencyMs: 10 });
  MemoOps.logEvent('provider_error', { provider: 'groq', error: 'down' });
  const h = MemoOps.summarizeHealth();
  assert.equal(h.total, 2);
  assert.equal(h.success, 1);
  assert.equal(h.errors, 1);
  assert.equal(h.providers.groq.lastError, 'down');
});

/* ---------------- summary ---------------- */

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
