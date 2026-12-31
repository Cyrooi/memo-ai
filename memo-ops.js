/*
 * MemoOps — citations, storage, health log, secret redaction (Memo Ai v65)
 *
 * Browser:  <script src="memo-ops.js"></script>  ->  window.MemoOps
 * Node/CJS: const MemoOps = require('./memo-ops.js')
 *
 * No dependencies. Storage prefers IndexedDB, falls back to localStorage,
 * then to an in-memory Map (non-persistent; useful in Node / private mode).
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) root.MemoOps = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var MAX_LOG_EVENTS = 200;
  var MAX_LOG_STRING = 500;

  /* ------------------------------------------------------------------ */
  /* Secret redaction                                                    */
  /* ------------------------------------------------------------------ */

  var SENSITIVE_KEY_RE =
    /^(api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|id[_-]?token|token|secret|client[_-]?secret|password|passwd|pwd|authorization|auth|credential|private[_-]?key|session|cookie|email|e-mail)$/i;

  function redactSecrets(text) {
    if (text == null) return '';
    if (typeof text !== 'string') text = String(text);
    var out = text;

    // PEM private key blocks
    out = out.replace(
      /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
      '[redacted-private-key]'
    );

    // Authorization headers / bearer tokens (before generic key=value)
    out = out.replace(
      /\b(authorization\s*[:=]\s*)(?:bearer\s+|basic\s+)?[^\s"',;]+/gi,
      '$1[redacted]'
    );
    out = out.replace(/\bbearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [redacted]');

    // URL userinfo: scheme://user:password@host
    out = out.replace(
      /([a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:)[^\s/@]+(@)/gi,
      '$1[redacted]$2'
    );

    // Sensitive query parameters: ?api_key=...&token=...
    out = out.replace(
      /([?&](?:api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|token|secret|password|passwd|auth|key)=)[^&\s"'#]+/gi,
      '$1[redacted]'
    );

    // key=value / key: value / "key": "value" for sensitive keys
    out = out.replace(
      /(["']?(?:api[_-]?key|apikey|access[_-]?token|refresh[_-]?token|id[_-]?token|client[_-]?secret|secret|password|passwd|pwd|token|credential|private[_-]?key)["']?\s*[:=]\s*)(?:\[redacted[^\]]*\]|"[^"]*"|'[^']*'|[^\s"',;}\]]+)/gi,
      '$1[redacted]'
    );

    // Well-known token shapes
    out = out.replace(/\bsk-(?:or-v1-|ant-|proj-)?[A-Za-z0-9_-]{16,}\b/g, '[redacted-key]');
    out = out.replace(/\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, '[redacted-key]');
    out = out.replace(/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, '[redacted-key]');
    out = out.replace(/\bAKIA[0-9A-Z]{16}\b/g, '[redacted-key]');
    out = out.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[redacted-key]');
    out = out.replace(/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, '[redacted-key]');
    out = out.replace(/\bglpat-[A-Za-z0-9_-]{16,}\b/g, '[redacted-key]');
    // JWTs
    out = out.replace(
      /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
      '[redacted-token]'
    );

    // Email addresses
    out = out.replace(
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      '[redacted-email]'
    );

    // Long standalone opaque tokens (mixed letters+digits, >= 40 chars).
    // Runs last so structured cases above keep their labels. Plain words,
    // short ids and ordinary sentences are untouched.
    out = out.replace(/\b[A-Za-z0-9_-]{40,}\b/g, function (m) {
      return /[A-Za-z]/.test(m) && /[0-9]/.test(m) ? '[redacted-token]' : m;
    });

    return out;
  }

  // Deep-redact a value for logging: sensitive keys wholesale, strings via
  // redactSecrets, long strings truncated, depth/array size capped.
  function redactValue(value, depth) {
    depth = depth || 0;
    if (value == null) return value;
    if (typeof value === 'string') {
      var s = redactSecrets(value);
      return s.length > MAX_LOG_STRING ? s.slice(0, MAX_LOG_STRING) + '…' : s;
    }
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (value instanceof Error) {
      return {
        name: value.name,
        message: redactValue(String(value.message || value), depth + 1)
      };
    }
    if (depth >= 4) return '[truncated]';
    if (Array.isArray(value)) {
      return value.slice(0, 20).map(function (v) {
        return redactValue(v, depth + 1);
      });
    }
    if (typeof value === 'object') {
      var out = {};
      Object.keys(value).slice(0, 40).forEach(function (k) {
        out[k] = SENSITIVE_KEY_RE.test(k)
          ? '[redacted]'
          : redactValue(value[k], depth + 1);
      });
      return out;
    }
    return redactSecrets(String(value));
  }

  /* ------------------------------------------------------------------ */
  /* Citation renumbering                                                */
  /* ------------------------------------------------------------------ */

  function normalizeUrlKey(url) {
    var raw = String(url == null ? '' : url).trim();
    if (!raw) return '';
    try {
      var u = new URL(raw);
      var path = u.pathname.replace(/\/+$/, '') || '/';
      return (
        u.protocol.toLowerCase() + '//' + u.host.toLowerCase() + path + u.search
      );
    } catch (e) {
      return raw.replace(/\/+$/, '').toLowerCase();
    }
  }

  function sourceKey(source, index) {
    if (typeof source === 'string') {
      return 'url:' + normalizeUrlKey(source);
    }
    if (source && typeof source === 'object') {
      var url = source.url || source.href || source.link;
      if (url) return 'url:' + normalizeUrlKey(url);
      if (source.title) return 'title:' + String(source.title).trim().toLowerCase();
    }
    return 'index:' + index; // no identity: never dedupe against others
  }

  function copySource(source) {
    if (source && typeof source === 'object') {
      var out = {};
      Object.keys(source).forEach(function (k) {
        out[k] = source[k];
      });
      return out;
    }
    return source;
  }

  /*
   * renumberCitations(answer, sources[, options]) -> { answer, sources }
   *
   * - Citations are [n] (1-based into `sources`); [1, 3] lists also work.
   * - Sources deduped by URL (first occurrence wins); two old numbers that
   *   point at the same URL collapse to one new number.
   * - New numbers assigned in order of first appearance in the answer.
   * - Out-of-range numbers ([0], [99], non-numeric) are dropped; a bracket
   *   left empty is removed and surrounding spacing tidied.
   * - Returned `sources` contains only cited sources, in new-number order.
   * - Citations inside `code spans`, ``` fenced blocks ``` and markdown
   *   link text ([1](url)) are left untouched.
   * - options.appendSources === true appends a "Sources:" list to the
   *   answer text. Default false (caller renders `sources` itself).
   */
  function renumberCitations(answer, sources, options) {
    var text = answer == null ? '' : String(answer);
    var list = Array.isArray(sources) ? sources : [];
    var opts = options || {};

    // old index (0-based) -> dedupe key; key -> first source object
    var keyByOldIndex = [];
    var firstSourceByKey = {};
    list.forEach(function (source, i) {
      var key = sourceKey(source, i);
      keyByOldIndex[i] = key;
      if (!Object.prototype.hasOwnProperty.call(firstSourceByKey, key)) {
        firstSourceByKey[key] = source;
      }
    });

    var newNumberByKey = {}; // key -> 1-based new number
    var usedSources = []; // in new-number order

    function mapOldNumber(n) {
      if (!Number.isInteger(n) || n < 1 || n > list.length) return null;
      var key = keyByOldIndex[n - 1];
      if (!Object.prototype.hasOwnProperty.call(newNumberByKey, key)) {
        usedSources.push(copySource(firstSourceByKey[key]));
        newNumberByKey[key] = usedSources.length;
      }
      return newNumberByKey[key];
    }

    function rewriteSegment(segment) {
      return segment.replace(
        /\[(\d+(?:\s*,\s*\d+)*)\](?!\()/g,
        function (match, inner) {
          var mapped = [];
          inner.split(',').forEach(function (part) {
            var num = mapOldNumber(parseInt(part.trim(), 10));
            if (num != null && mapped.indexOf(num) === -1) mapped.push(num);
          });
          if (!mapped.length) return '\u0001'; // marker: dropped citation
          return '[' + mapped.join(', ') + ']';
        }
      );
    }

    // Split out fenced code blocks and inline code spans; rewrite the rest.
    var parts = text.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g);
    var rewritten = parts
      .map(function (part, i) {
        return i % 2 === 1 ? part : rewriteSegment(part);
      })
      .join('');

    // Tidy spacing left by dropped citations (outside code this is safe:
    // the marker only appears where a citation was removed).
    rewritten = rewritten
      .replace(/[ \t]*\u0001[ \t]*(?=[.,;:!?)\]])/g, '')
      .replace(/[ \t]+\u0001[ \t]+/g, ' ')
      .replace(/\u0001[ \t]+/g, '')
      .replace(/[ \t]+\u0001/g, '')
      .replace(/\u0001/g, '');

    if (opts.appendSources && usedSources.length) {
      var lines = usedSources.map(function (source, i) {
        if (typeof source === 'string') return '[' + (i + 1) + '] ' + source;
        var title = source.title || source.name || '';
        var url = source.url || source.href || source.link || '';
        var label = title && url ? title + ' — ' + url : title || url;
        return '[' + (i + 1) + '] ' + label;
      });
      rewritten =
        rewritten.replace(/\s+$/, '') + '\n\nSources:\n' + lines.join('\n');
    }

    return { answer: rewritten, sources: usedSources };
  }

  /* ------------------------------------------------------------------ */
  /* Storage: IndexedDB with localStorage (+ memory) fallback            */
  /* ------------------------------------------------------------------ */

  var config = {
    indexedDB: undefined, // undefined = auto-detect, null = disabled
    localStorage: undefined,
    dbName: 'memo-ai',
    storeName: 'kv',
    lsPrefix: 'memo-ops:'
  };
  var memoryStore = new Map();
  var dbPromise = null;
  var idbBroken = false;

  /*
   * configureStorage({ indexedDB, localStorage, dbName, storeName, lsPrefix })
   * Pass null for indexedDB/localStorage to disable that backend (tests,
   * forced fallback). Returns the effective config summary. Resets the
   * cached DB connection / failure flag.
   */
  function configureStorage(next) {
    next = next || {};
    ['indexedDB', 'localStorage', 'dbName', 'storeName', 'lsPrefix'].forEach(
      function (k) {
        if (Object.prototype.hasOwnProperty.call(next, k)) config[k] = next[k];
      }
    );
    dbPromise = null;
    idbBroken = false;
    return {
      dbName: config.dbName,
      storeName: config.storeName,
      lsPrefix: config.lsPrefix,
      indexedDB: !!resolveIndexedDB(),
      localStorage: !!resolveLocalStorage()
    };
  }

  function resolveIndexedDB() {
    if (config.indexedDB !== undefined) return config.indexedDB || null;
    try {
      return root && root.indexedDB ? root.indexedDB : null;
    } catch (e) {
      return null;
    }
  }

  function resolveLocalStorage() {
    if (config.localStorage !== undefined) return config.localStorage || null;
    try {
      var ls = root && root.localStorage;
      if (!ls) return null;
      // Probe: access can throw / be unusable in private modes.
      var probe = config.lsPrefix + '__probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    } catch (e) {
      return null;
    }
  }

  function isQuotaError(err) {
    return !!(
      err &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22 ||
        err.code === 1014)
    );
  }

  function errInfo(err) {
    if (!err) return 'unknown error';
    return redactSecrets(String(err.name ? err.name + ': ' : '') + (err.message || err));
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    var idb = resolveIndexedDB();
    if (!idb) return Promise.reject(new Error('IndexedDB unavailable'));
    dbPromise = new Promise(function (resolve, reject) {
      var req;
      try {
        req = idb.open(config.dbName, 1);
      } catch (e) {
        reject(e);
        return;
      }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(config.storeName)) {
          db.createObjectStore(config.storeName);
        }
      };
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error || new Error('IndexedDB open failed'));
      };
      req.onblocked = function () {
        reject(new Error('IndexedDB open blocked'));
      };
    });
    // A failed open should not poison later attempts after reconfigure,
    // but within a session mark IDB broken so fallbacks are used directly.
    dbPromise.catch(function () {
      idbBroken = true;
      dbPromise = null;
    });
    return dbPromise;
  }

  // Run one IDB request; resolves with request result.
  function idbRequest(mode, run) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx;
        try {
          tx = db.transaction(config.storeName, mode);
        } catch (e) {
          reject(e);
          return;
        }
        var req;
        try {
          req = run(tx.objectStore(config.storeName));
        } catch (e) {
          reject(e);
          return;
        }
        var settled = false;
        if (req) {
          req.onsuccess = function () {
            if (mode === 'readonly') {
              settled = true;
              resolve(req.result);
            }
          };
          req.onerror = function () {
            if (!settled) {
              settled = true;
              reject(req.error || new Error('IndexedDB request failed'));
            }
          };
        }
        tx.oncomplete = function () {
          if (!settled) {
            settled = true;
            resolve(req ? req.result : undefined);
          }
        };
        tx.onerror = function () {
          if (!settled) {
            settled = true;
            reject(tx.error || new Error('IndexedDB transaction failed'));
          }
        };
        tx.onabort = function () {
          if (!settled) {
            settled = true;
            reject(tx.error || new Error('IndexedDB transaction aborted'));
          }
        };
      });
    });
  }

  function lsGetRaw(ls, key) {
    var raw = ls.getItem(config.lsPrefix + key);
    if (raw == null) return { found: false };
    try {
      return { found: true, value: JSON.parse(raw) };
    } catch (e) {
      return { found: true, value: raw }; // tolerate foreign raw values
    }
  }

  function validKey(key) {
    return typeof key === 'string' && key.length > 0;
  }

  /*
   * idbSet(key, value) -> Promise<{ ok, backend, persistent, error? }>
   * Never rejects. ok=false means the value is NOT durably stored (it may
   * still be readable this session from memory). backend is one of
   * 'indexeddb' | 'localstorage' | 'memory'.
   */
  function idbSet(key, value) {
    if (!validKey(key)) {
      return Promise.resolve({
        ok: false,
        backend: 'none',
        persistent: false,
        error: 'invalid key'
      });
    }
    var failures = [];

    function tryLocalStorage() {
      var ls = resolveLocalStorage();
      if (!ls) return null;
      try {
        ls.setItem(config.lsPrefix + key, JSON.stringify(value === undefined ? null : value));
        memoryStore.delete(key);
        return {
          // Durably stored in localStorage counts as ok even if IndexedDB
          // failed first; `error` then carries that earlier failure as a
          // warning for the caller / health log.
          ok: true,
          backend: 'localstorage',
          persistent: true,
          error: failures.length ? failures.join('; ') : undefined
        };
      } catch (e) {
        failures.push(
          (isQuotaError(e) ? 'localStorage quota exceeded' : 'localStorage: ' + errInfo(e))
        );
        return null;
      }
    }

    function finishWithMemory() {
      memoryStore.set(key, value);
      var hadPersistentBackend = !!resolveIndexedDB() || !!resolveLocalStorage();
      return {
        ok: !hadPersistentBackend && failures.length === 0,
        backend: 'memory',
        persistent: false,
        error: failures.length ? failures.join('; ') : undefined
      };
    }

    if (resolveIndexedDB() && !idbBroken) {
      return idbRequest('readwrite', function (store) {
        return store.put(value === undefined ? null : value, key);
      })
        .then(function () {
          // Clear stale fallback copies so they cannot shadow later.
          memoryStore.delete(key);
          var ls = resolveLocalStorage();
          if (ls) {
            try {
              ls.removeItem(config.lsPrefix + key);
            } catch (e) {
              /* ignore */
            }
          }
          return { ok: true, backend: 'indexeddb', persistent: true };
        })
        .catch(function (e) {
          idbBroken = true;
          failures.push(
            isQuotaError(e) ? 'IndexedDB quota exceeded' : 'IndexedDB: ' + errInfo(e)
          );
          return tryLocalStorage() || finishWithMemory();
        });
    }
    // No IDB (or known broken): localStorage is the intended backend here,
    // so a successful LS write is a clean ok even if IDB failed earlier.
    failures = [];
    return Promise.resolve(tryLocalStorage() || finishWithMemory());
  }

  /*
   * idbGet(key[, defaultValue]) -> Promise<value | defaultValue>
   * Checks IndexedDB, then localStorage, then memory. Never rejects.
   */
  function idbGet(key, defaultValue) {
    var fallback = arguments.length > 1 ? defaultValue : null;
    if (!validKey(key)) return Promise.resolve(fallback);

    function fromFallbacks() {
      var ls = resolveLocalStorage();
      if (ls) {
        try {
          var hit = lsGetRaw(ls, key);
          if (hit.found) return hit.value;
        } catch (e) {
          /* fall through to memory */
        }
      }
      return memoryStore.has(key) ? memoryStore.get(key) : fallback;
    }

    if (resolveIndexedDB() && !idbBroken) {
      return idbRequest('readonly', function (store) {
        return store.get(key);
      })
        .then(function (value) {
          return value === undefined ? fromFallbacks() : value;
        })
        .catch(function () {
          idbBroken = true;
          return fromFallbacks();
        });
    }
    return Promise.resolve(fromFallbacks());
  }

  // Existence check that distinguishes stored null from missing.
  function idbHas(key) {
    if (!validKey(key)) return Promise.resolve(false);
    function fromFallbacks() {
      var ls = resolveLocalStorage();
      if (ls) {
        try {
          if (ls.getItem(config.lsPrefix + key) != null) return true;
        } catch (e) {
          /* ignore */
        }
      }
      return memoryStore.has(key);
    }
    if (resolveIndexedDB() && !idbBroken) {
      return idbRequest('readonly', function (store) {
        return store.getKey ? store.getKey(key) : store.get(key);
      })
        .then(function (value) {
          return value !== undefined || fromFallbacks();
        })
        .catch(function () {
          idbBroken = true;
          return fromFallbacks();
        });
    }
    return Promise.resolve(fromFallbacks());
  }

  /* idbDel(key) -> Promise<{ ok, backend, persistent, error? }> (all layers) */
  function idbDel(key) {
    if (!validKey(key)) {
      return Promise.resolve({
        ok: false,
        backend: 'none',
        persistent: false,
        error: 'invalid key'
      });
    }
    memoryStore.delete(key);
    var ls = resolveLocalStorage();
    if (ls) {
      try {
        ls.removeItem(config.lsPrefix + key);
      } catch (e) {
        /* ignore */
      }
    }
    if (resolveIndexedDB() && !idbBroken) {
      return idbRequest('readwrite', function (store) {
        return store.delete(key);
      })
        .then(function () {
          return { ok: true, backend: 'indexeddb', persistent: true };
        })
        .catch(function (e) {
          idbBroken = true;
          return {
            ok: false,
            backend: ls ? 'localstorage' : 'memory',
            persistent: !!ls,
            error: 'IndexedDB: ' + errInfo(e)
          };
        });
    }
    return Promise.resolve({
      ok: true,
      backend: ls ? 'localstorage' : 'memory',
      persistent: !!ls
    });
  }

  /* idbKeys([prefix]) -> Promise<string[]> union across layers, sorted. */
  function idbKeys(prefix) {
    var wanted = typeof prefix === 'string' ? prefix : '';
    var found = {};
    memoryStore.forEach(function (_v, k) {
      found[k] = true;
    });
    var ls = resolveLocalStorage();
    if (ls) {
      try {
        for (var i = 0; i < ls.length; i++) {
          var rawKey = ls.key(i);
          if (rawKey && rawKey.indexOf(config.lsPrefix) === 0) {
            found[rawKey.slice(config.lsPrefix.length)] = true;
          }
        }
      } catch (e) {
        /* ignore */
      }
    }
    function finish() {
      return Object.keys(found)
        .filter(function (k) {
          return k.indexOf(wanted) === 0;
        })
        .sort();
    }
    if (resolveIndexedDB() && !idbBroken) {
      return idbRequest('readonly', function (store) {
        return store.getAllKeys();
      })
        .then(function (keys) {
          (keys || []).forEach(function (k) {
            found[String(k)] = true;
          });
          return finish();
        })
        .catch(function () {
          idbBroken = true;
          return finish();
        });
    }
    return Promise.resolve(finish());
  }

  /*
   * migrateLocalStorage(keys) -> Promise<{ migrated, skipped, failed }>
   * Copies plain (unprefixed) localStorage entries into MemoOps storage.
   * Non-destructive: originals are never removed, and a key that already
   * exists in the destination is skipped, never overwritten. Values are
   * preserved as their raw string form (callers JSON.parse if needed).
   */
  function migrateLocalStorage(keys) {
    var list = Array.isArray(keys) ? keys : [];
    var result = { migrated: [], skipped: [], failed: [] };
    var ls = resolveLocalStorage();
    if (!ls) {
      result.skipped = list.slice();
      return Promise.resolve(result);
    }
    var chain = Promise.resolve();
    list.forEach(function (key) {
      chain = chain.then(function () {
        if (!validKey(key)) {
          result.skipped.push(key);
          return null;
        }
        var raw;
        try {
          raw = ls.getItem(key);
        } catch (e) {
          result.failed.push(key);
          return null;
        }
        if (raw == null) {
          result.skipped.push(key);
          return null;
        }
        return idbHas(key).then(function (exists) {
          if (exists) {
            result.skipped.push(key);
            return null;
          }
          return idbSet(key, raw).then(function (res) {
            if (res.ok || res.backend === 'localstorage' || res.backend === 'indexeddb') {
              result.migrated.push(key);
            } else {
              result.failed.push(key);
            }
          });
        });
      });
    });
    return chain.then(function () {
      return result;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Observability log (ring buffer) + health summary                    */
  /* ------------------------------------------------------------------ */

  var logBuffer = [];

  function normalizeEvent(input, details) {
    var raw = {};
    if (typeof input === 'string') {
      raw.type = input;
      if (details && typeof details === 'object') {
        Object.keys(details).forEach(function (k) {
          raw[k] = details[k];
        });
      }
    } else if (input && typeof input === 'object') {
      Object.keys(input).forEach(function (k) {
        raw[k] = input[k];
      });
    }
    var ts =
      typeof raw.ts === 'number'
        ? raw.ts
        : typeof raw.timestamp === 'number'
          ? raw.timestamp
          : Date.now();
    var event = {
      ts: ts,
      type: redactSecrets(String(raw.type || raw.event || raw.name || 'event')),
      provider: raw.provider ? redactSecrets(String(raw.provider)) : undefined
    };
    // Copy remaining fields redacted (skip ones already normalised).
    Object.keys(raw).forEach(function (k) {
      if (['ts', 'timestamp', 'type', 'event', 'name', 'provider'].indexOf(k) !== -1) return;
      event[k] = SENSITIVE_KEY_RE.test(k) ? '[redacted]' : redactValue(raw[k], 0);
    });
    if (event.provider === undefined) delete event.provider;
    return event;
  }

  /*
   * logEvent(event) or logEvent(type, details) -> stored event (redacted).
   * Ring buffer capped at MAX_LOG_EVENTS (200); oldest dropped first.
   * Secrets / keys / emails are redacted before storage.
   */
  function logEvent(input, details) {
    var event = normalizeEvent(input, details);
    logBuffer.push(event);
    if (logBuffer.length > MAX_LOG_EVENTS) {
      logBuffer.splice(0, logBuffer.length - MAX_LOG_EVENTS);
    }
    return copyEvent(event);
  }

  function copyEvent(event) {
    var out = {};
    Object.keys(event).forEach(function (k) {
      out[k] = event[k];
    });
    return out;
  }

  function getLogEvents() {
    return logBuffer.map(copyEvent);
  }

  function clearLog() {
    logBuffer = [];
  }

  function eventLatency(event) {
    var candidates = [event.latencyMs, event.durationMs, event.latency, event.duration];
    for (var i = 0; i < candidates.length; i++) {
      var n = candidates[i];
      if (typeof n === 'number' && isFinite(n) && n >= 0) return n;
    }
    return null;
  }

  // 'success' | 'error' | 'other'
  function eventOutcome(event) {
    if (event.ok === true || event.success === true) return 'success';
    if (event.ok === false || event.success === false) return 'error';
    var status = typeof event.status === 'number' ? event.status : null;
    if (status != null) {
      if (status >= 200 && status < 300) return 'success';
      if (status >= 400) return 'error';
    }
    if (event.error) return 'error';
    var type = String(event.type || event.event || '').toLowerCase();
    if (/(error|fail|timeout|denied)/.test(type)) return 'error';
    if (/(success|ok|complete|done)/.test(type)) return 'success';
    return 'other';
  }

  function percentile(sorted, p) {
    if (!sorted.length) return null;
    var idx = Math.min(
      sorted.length - 1,
      Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
    );
    return sorted[idx];
  }

  function emptyBucket() {
    return {
      total: 0,
      success: 0,
      errors: 0,
      other: 0,
      successRate: null,
      avgLatencyMs: null,
      p95LatencyMs: null,
      minLatencyMs: null,
      maxLatencyMs: null,
      lastError: null,
      lastTs: null,
      _latencies: []
    };
  }

  function finalizeBucket(bucket) {
    var lat = bucket._latencies.slice().sort(function (a, b) {
      return a - b;
    });
    delete bucket._latencies;
    var decided = bucket.success + bucket.errors;
    bucket.successRate = decided ? bucket.success / decided : null;
    if (lat.length) {
      var sum = lat.reduce(function (a, b) {
        return a + b;
      }, 0);
      bucket.avgLatencyMs = Math.round((sum / lat.length) * 10) / 10;
      bucket.p95LatencyMs = percentile(lat, 95);
      bucket.minLatencyMs = lat[0];
      bucket.maxLatencyMs = lat[lat.length - 1];
    }
    return bucket;
  }

  /*
   * summarizeHealth([events]) -> {
   *   total, success, errors, other, successRate,
   *   avgLatencyMs, p95LatencyMs, minLatencyMs, maxLatencyMs,
   *   lastError, lastTs, providers: { <name>: same-shape bucket },
   *   generatedAt
   * }
   * Defaults to the current ring buffer. successRate is success/(success+
   * errors), or null when no decided outcomes. lastError is redacted.
   */
  function summarizeHealth(events) {
    var list = Array.isArray(events) ? events : logBuffer;
    var overall = emptyBucket();
    var providers = {};

    list.forEach(function (raw) {
      if (!raw || typeof raw !== 'object') return;
      var providerName = raw.provider ? String(raw.provider) : 'unknown';
      if (!providers[providerName]) providers[providerName] = emptyBucket();
      var outcome = eventOutcome(raw);
      var latency = eventLatency(raw);
      var ts =
        typeof raw.ts === 'number'
          ? raw.ts
          : typeof raw.timestamp === 'number'
            ? raw.timestamp
            : null;
      [overall, providers[providerName]].forEach(function (bucket) {
        bucket.total += 1;
        if (outcome === 'success') bucket.success += 1;
        else if (outcome === 'error') bucket.errors += 1;
        else bucket.other += 1;
        if (latency != null) bucket._latencies.push(latency);
        if (ts != null && (bucket.lastTs == null || ts >= bucket.lastTs)) {
          bucket.lastTs = ts;
          if (outcome === 'error') {
            bucket.lastError = raw.error
              ? redactSecrets(
                  String(
                    raw.error && raw.error.message ? raw.error.message : raw.error
                  )
                ).slice(0, MAX_LOG_STRING)
              : redactSecrets(String(raw.type || 'error'));
          }
        }
      });
    });

    var summary = finalizeBucket(overall);
    summary.providers = {};
    Object.keys(providers)
      .sort()
      .forEach(function (name) {
        summary.providers[name] = finalizeBucket(providers[name]);
      });
    summary.generatedAt = new Date().toISOString();
    return summary;
  }

  /* ------------------------------------------------------------------ */

  return {
    // citations
    renumberCitations: renumberCitations,
    // storage
    configureStorage: configureStorage,
    idbSet: idbSet,
    idbGet: idbGet,
    idbDel: idbDel,
    idbKeys: idbKeys,
    idbHas: idbHas,
    migrateLocalStorage: migrateLocalStorage,
    // observability
    logEvent: logEvent,
    getLogEvents: getLogEvents,
    clearLog: clearLog,
    summarizeHealth: summarizeHealth,
    MAX_LOG_EVENTS: MAX_LOG_EVENTS,
    // redaction
    redactSecrets: redactSecrets,
    redactValue: redactValue,
    // test hooks
    _resetForTests: function () {
      logBuffer = [];
      memoryStore.clear();
      dbPromise = null;
      idbBroken = false;
      config = {
        indexedDB: undefined,
        localStorage: undefined,
        dbName: 'memo-ai',
        storeName: 'kv',
        lsPrefix: 'memo-ops:'
      };
    }
  };
});
