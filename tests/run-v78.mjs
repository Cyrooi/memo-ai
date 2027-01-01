// Memo v78 preview-JS regression — node tests/run-v78.mjs
// Live v77: SkyTrip controls inert, no error. Causes fixed: srcdoc-only
// mount, scrollIntoView -> parent scroll -> IO unmount/remount reset,
// direct-only binding. Executes EXACT preview doc in DOM shim, clicks via
// delegated document handler like a real tap.
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const { fallbackBuild, assessBuildQuality, classifyTask } = await import('../quality.js');
const { buildHtmlPreviewDoc } = await import('../agent-tools.js');
let n = 0; const ok = (c, name) => { assert.ok(c, name); n++; console.log('ok', name); };

const prompt = 'Build a demo travel website like MakeMyTrip with flights hotels search';
const task = classifyTask(prompt);
const fb = fallbackBuild(task, prompt);
const doc = buildHtmlPreviewDoc(fb.html);

ok(/SkyTrip/.test(doc), 'SkyTrip preview doc built');
ok(!/onclick\s*=/.test(doc), 'no inline onclick');
ok(!/scrollIntoView|window\.scrollTo/.test(fb.html), 'SkyTrip never scrolls parent (no IO remount reset)');
ok(/document\.addEventListener\('click'/.test(doc), 'delegated document click binding');
ok(/memo-preview-ready/.test(doc), 'ready signal present in preview doc');
ok(assessBuildQuality(fb.html, task, 'travel website flights hotels').ok, 'passes build gate');
ok(/setPreviewFrameSrc\(frame, code \|\| box\._memoCode/.test(app) && /createObjectURL\(new Blob/.test(app), 'preview mounts via Blob URL');
ok(/memo-preview-ready/.test(app) && /srcdocRetried/.test(app), 'ready watchdog + srcdoc fallback');
ok(/NEVER unmount a light interactive preview/.test(app), 'light previews never unmount on scroll');
ok(!/frame\.srcdoc = buildHtmlPreviewDoc/.test(app), 'no srcdoc-only preview mounts left');

class El {
  constructor(id, attrs = '') {
    this.id = id; this.hidden = /\bhidden\b/.test(attrs);
    this.value = (attrs.match(/value="([^"]*)"/) || [])[1] || '';
    this.innerHTML = ''; this.textContent = ''; this.style = {};
    this._cls = new Set(((attrs.match(/class="([^"]*)"/) || [])[1] || '').split(/\s+/).filter(Boolean));
    this._listeners = {};
    const self = this;
    this.classList = { toggle(c, f) { f ? self._cls.add(c) : self._cls.delete(c); }, add(c) { self._cls.add(c); }, contains(c) { return self._cls.has(c); } };
  }
  addEventListener(t, fn) { (this._listeners[t] ||= []).push(fn); }
  closest(sel) { return sel === 'button' ? this : null; }
  scrollIntoView() { throw new Error('scrollIntoView must not be called'); }
  querySelectorAll() { return []; }
}
const els = {};
for (const m of doc.matchAll(/<(\w+)([^>]*\bid="([^"]+)"[^>]*)>/g)) els[m[3]] = new El(m[3], m[2]);
els.pax.value = '1 adult'; els.guests.value = '2 guests';
const bodyText = doc.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ');
const timers = []; const posted = []; const docListeners = {}; const winListeners = {};
const windowObj = { scrollTo() { throw new Error('window.scrollTo must not be called'); }, addEventListener(t, fn) { (winListeners[t] ||= []).push(fn); } };
const documentObj = {
  getElementById: (id) => els[id] || null,
  createElement: () => new El(''),
  addEventListener(t, fn) { (docListeners[t] ||= []).push(fn); },
  body: { innerText: bodyText, querySelectorAll: () => new Array(40), appendChild() {} },
  querySelectorAll: () => [],
};
const ctx = vm.createContext({ window: windowObj, document: documentObj, console, parent: { postMessage: (m) => posted.push(m) }, setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout() {} });
windowObj.window = windowObj;
const scripts = [...doc.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => m[2]);
ok(scripts.length >= 4, 'preview scripts present (probe+error+SkyTrip+ready)');
scripts.forEach((code, i) => new vm.Script(code, { filename: `preview-${i}.js` }).runInContext(ctx));
ok(true, 'all preview scripts execute without error');
ok(posted.some((m) => m.type === 'memo-preview-ready'), 'ready signal fired — JS truly ran');
ok((docListeners.click || []).length === 1, 'delegated click handler bound');

const tap = (el) => (docListeners.click || []).forEach((fn) => fn({ target: el }));
tap(els.tabH);
ok(els.hotelBox.hidden === false && els.flightBox.hidden === true, 'Hotels tap shows hotels');
ok(/Hotels in Dubai/.test(els.hotelResults.innerHTML), 'hotel results render');
ok(/3 hotels found/.test(els.status.textContent), 'hotel status updates');
els.city.value = 'Goa'; tap(els.searchH);
ok(/Hotels in Goa/.test(els.hotelResults.innerHTML), 'Search hotels re-renders');
tap(els.tabF);
ok(els.flightBox.hidden === false && els.hotelBox.hidden === true, 'Flights tap back');
tap(els.search);
ok(/Chennai \(MAA\) → Dubai \(DXB\)/.test(els.results.innerHTML) && /Emirates/.test(els.results.innerHTML), 'flight results on search');
tap(els.swap);
ok(els.from.value === 'Dubai (DXB)' && /Dubai \(DXB\) → Chennai/.test(els.results.innerHTML), 'swap + re-search works');
timers.forEach((fn) => fn());
ok(posted.some((m) => m.type === 'memo-preview-quality' && m.ok === true), 'quality probe ok — no banner');

ok(app.includes("APP_VERSION = 'v81'") && sw.includes("CACHE_VERSION = 'v81'") && idx.includes('app.js?v=81'), 'v78 version consistent');
ok(!/bunny/i.test(app + idx), 'no bunny');
console.log(`v78 ${n}/${n} pass`);
