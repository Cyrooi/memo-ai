// Memo Ai v99 self-healing: detect -> fix automatically -> verify -> log.
// Never deletes chats, keys, tasks, memories or memos. Only disposable
// caches/logs/answer-cache are pruned. Reloads are loop-guarded.
(function () {
  'use strict';
  var LOG_KEY = 'memo-ai:heal-log';
  var GUARD_KEY = 'memo-ai:heal-guard';
  var MAX_LOG = 30;
  var DISPOSABLE = [/^memo-ai:.*answerCache/, /^memo-ai:answer-cache/, /^memo-ai:cache:/, /^memo-ai:heal-log$/, /^memo-ai:last-error$/, /^memo-ai:ops-log/, /^memo-ai:health-log/, /:probe$/];
  var PROTECTED = /(chat|key|vault|task|memor|memo-ai:v1:|settings|reminder|goal|checklist)/i;

  function now() { return Date.now(); }
  function classify(msg) {
    var m = String(msg || '').toLowerCase();
    if (/quota|storage.*full|exceeded/.test(m)) return 'storage';
    if (/failed to fetch dynamically|importing a module|chunk|loading css|script error|mime type/.test(m)) return 'module';
    if (/network|failed to fetch|offline|load failed|timeout|timed out/.test(m)) return 'network';
    if (/json|unexpected token|parse/.test(m)) return 'data';
    if (/service ?worker|cache/.test(m)) return 'cache';
    return 'code';
  }
  function readLog() {
    try { var v = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); return Array.isArray(v) ? v : []; }
    catch (e) { try { localStorage.setItem(LOG_KEY + ':corrupt-backup', localStorage.getItem(LOG_KEY) || ''); localStorage.removeItem(LOG_KEY); } catch (_) {} return []; }
  }
  function log(kind, detail, action) {
    try {
      var rows = readLog();
      var sig = kind + '|' + String(detail || '').slice(0, 120);
      var last = rows[rows.length - 1];
      if (last && last.sig === sig && now() - last.at < 60000) { last.count = (last.count || 1) + 1; last.at = now(); }
      else rows.push({ at: now(), kind: kind, detail: String(detail || '').slice(0, 200), action: action || '', count: 1, sig: sig });
      localStorage.setItem(LOG_KEY, JSON.stringify(rows.slice(-MAX_LOG)));
    } catch (e) { pruneDisposable(); }
  }
  function isDisposable(key) {
    if (PROTECTED.test(key) && !/^memo-ai:heal-log$/.test(key)) return false;
    return DISPOSABLE.some(function (re) { return re.test(key); });
  }
  function pruneDisposable() {
    var freed = 0;
    try {
      Object.keys(localStorage).forEach(function (k) {
        if (isDisposable(k)) { freed += (localStorage.getItem(k) || '').length; localStorage.removeItem(k); }
      });
    } catch (e) {}
    return freed;
  }
  function guardAllows(action) {
    // Max 2 auto-reloads per action per 10 minutes: fixes loops, no reload storm.
    try {
      var g = JSON.parse(sessionStorage.getItem(GUARD_KEY) || '{}');
      var rows = (g[action] || []).filter(function (t) { return now() - t < 600000; });
      if (rows.length >= 2) { g[action] = rows; sessionStorage.setItem(GUARD_KEY, JSON.stringify(g)); return false; }
      rows.push(now()); g[action] = rows; sessionStorage.setItem(GUARD_KEY, JSON.stringify(g));
      return true;
    } catch (e) { return false; }
  }
  function clearShellCaches() {
    if (!window.caches) return Promise.resolve(0);
    return caches.keys().then(function (ks) {
      var old = ks.filter(function (k) { return k !== 'memo-sherpa-engine'; });
      return Promise.all(old.map(function (k) { return caches.delete(k); })).then(function () { return old.length; });
    }).catch(function () { return 0; });
  }
  function toast(text) {
    try {
      if (!document.body || document.getElementById('memoHealToast')) return;
      var d = document.createElement('div'); d.id = 'memoHealToast'; d.textContent = text;
      d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:10001;background:#14532d;color:#fff;padding:12px 14px;border-radius:14px;font:14px system-ui;box-shadow:0 8px 30px rgba(0,0,0,.35)';
      document.body.appendChild(d); setTimeout(function () { d.remove(); }, 5000);
    } catch (e) {}
  }
  function healReload(reason, safe) {
    if (!guardAllows(safe ? 'safe-reload' : 'fresh-reload')) { log('code', reason, 'reload blocked by loop guard — manual safe mode needed'); return false; }
    log(classify(reason), reason, safe ? 'auto safe-mode reload' : 'auto fresh reload after cache clear');
    clearShellCaches().then(function () {
      location.replace(location.pathname + (safe ? '?safe=1&heal=1' : '?heal=' + now()));
    });
    return true;
  }
  var seen = {};
  function handleError(msg) {
    var kind = classify(msg);
    seen[msg] = (seen[msg] || 0) + 1;
    if (kind === 'storage') { var freed = pruneDisposable(); log(kind, msg, 'pruned disposable data (' + freed + ' chars), chats/keys kept'); toast('Memo freed space automatically. Chats and keys kept.'); return 'pruned'; }
    if (kind === 'module' || kind === 'cache') {
      if (!window.__memoReady) return healReload(msg, false) ? 'reloading' : 'guarded';
      clearShellCaches().then(function (n) { log(kind, msg, 'cleared ' + n + ' caches, no reload needed'); });
      return 'cache-cleared';
    }
    if (kind === 'network') { log(kind, msg, 'provider/network fallback handles this'); return 'fallback'; }
    log(kind, msg, seen[msg] >= 3 && !window.__memoReady ? 'repeated boot error' : 'logged; app kept running');
    if (seen[msg] >= 3 && !window.__memoReady) return healReload(msg, true) ? 'safe-reloading' : 'guarded';
    if (window.__memoReady) toast('Memo caught an error and kept going. Say “fix yourself” for details.');
    return 'logged';
  }
  function safeParse(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); }
    catch (e) {
      try { localStorage.setItem(key + ':corrupt-backup', localStorage.getItem(key) || ''); } catch (_) {}
      log('data', 'Corrupt saved data at ' + key, 'backed up corrupt copy, used safe fallback');
      return fallback;
    }
  }
  function checks() {
    var out = [];
    var storageOk = true;
    try { localStorage.setItem('memo-ai:heal-probe', '1'); localStorage.removeItem('memo-ai:heal-probe'); } catch (e) { storageOk = false; }
    out.push({ name: 'Storage', ok: storageOk, fix: storageOk ? '' : 'pruned disposable data' });
    if (!storageOk) pruneDisposable();
    out.push({ name: 'App started', ok: Boolean(window.__memoReady), fix: window.__memoReady ? '' : 'auto fresh/safe reload will run' });
    out.push({ name: 'Online', ok: navigator.onLine !== false, fix: navigator.onLine === false ? 'offline tools still work; live models wait for data' : '' });
    out.push({ name: 'Service worker', ok: 'serviceWorker' in navigator, fix: 'serviceWorker' in navigator ? '' : 'unsupported here; app still works online' });
    return out;
  }
  function runHeal() {
    var rows = checks();
    return clearShellCachesOldOnly().then(function (cleared) {
      var logRows = readLog().slice(-5).reverse();
      var lines = ['🩹 **Self-heal check**'];
      rows.forEach(function (r) { lines.push((r.ok ? '✅ ' : '⚠️ ') + r.name + (r.fix ? ' — ' + r.fix : '')); });
      lines.push(cleared ? '🧹 Removed ' + cleared + ' old cache(s). Chats and keys untouched.' : '🧹 Caches already clean. Chats and keys untouched.');
      if (logRows.length) {
        lines.push('', '**Recent auto-fixes/errors:**');
        logRows.forEach(function (r) { lines.push('- ' + r.kind + ': ' + r.detail.slice(0, 90) + (r.action ? ' → ' + r.action : '') + ((r.count || 1) > 1 ? ' (×' + r.count + ')' : '')); });
      } else lines.push('', 'No errors logged. Memo is healthy.');
      lines.push('', 'Memo auto-fixes: slow/dead model → next free model, bad answer → repair, broken cache/module → clear + fresh reload (loop-guarded), storage full → prune disposable data only, repeated boot crash → safe mode. A true code bug still needs a new version from Muse — this log shows exactly what happened.');
      log('check', 'manual fix yourself', 'checks run, old caches cleared: ' + cleared);
      return lines.join('\n');
    });
  }
  function clearShellCachesOldOnly() {
    if (!window.caches) return Promise.resolve(0);
    return caches.keys().then(function (ks) {
      var current = ks.filter(function (k) { return /^memo-shell-/.test(k); }).sort(function(a,b){return (parseInt((a.match(/v(\d+)/)||[])[1]||0)-parseInt((b.match(/v(\d+)/)||[])[1]||0))}).pop();
      var old = ks.filter(function (k) { return /^memo-shell-/.test(k) && k !== current; });
      return Promise.all(old.map(function (k) { return caches.delete(k); })).then(function () { return old.length; });
    }).catch(function () { return 0; });
  }
  function command(text) {
    return /^\/?(fix yourself|self[ -]?heal|heal status|heal|auto[ -]?fix)$/i.test(String(text || '').trim()) ? 'heal' : '';
  }
  // Boot watchdog: not ready in 7s -> fresh reload once, then safe mode.
  setTimeout(function () {
    if (window.__memoReady) return;
    var q = new URLSearchParams(location.search);
    if (q.has('safe')) { log('code', 'still not ready in safe mode', 'manual reset banner shown'); return; }
    healReload('App did not finish starting in 7s', q.has('heal'));
  }, 7000);
  // Update check when returning to the app (free, no polling storm).
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !navigator.serviceWorker) return;
    navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update().catch(function () {}); }).catch(function () {});
  });
  window.MemoHeal = { classify: classify, handleError: handleError, safeParse: safeParse, pruneDisposable: pruneDisposable, isDisposable: isDisposable, guardAllows: guardAllows, checks: checks, runHeal: runHeal, command: command, log: log, readLog: readLog, version: 'v99' };
})();
