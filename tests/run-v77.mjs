// Memo v77 SkyTrip preview regression — node tests/run-v77.mjs
// Executes the EXACT preview document Memo renders (buildHtmlPreviewDoc of
// the SkyTrip fallback, incl. injected probe/error helpers) in a DOM shim,
// then clicks Hotels / Search / Swap / Flights like a user. Live v76 bug:
// inline onclick="showTab(true)" -> 'showTab is not defined' + quality banner.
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
const doc = buildHtmlPreviewDoc(fb.html); // exact doc set as iframe srcdoc

ok(/SkyTrip/.test(doc), 'SkyTrip preview doc built');
ok(!/onclick\s*=/.test(doc), 'no inline onclick handlers anywhere in preview');
ok(!/window\.showTab|onclick="showTab/.test(doc), 'no global showTab dependency');
ok(/addEventListener\('click'/.test(doc), 'tabs/search bound via addEventListener');
ok(/Hotels in Dubai/.test(doc) && /Palm View Resort/.test(doc), 'hotel results pre-rendered');
ok(assessBuildQuality(fb.html, task, 'travel website flights hotels').ok, 'passes build gate');

// --- DOM shim built from the exact doc markup ---
class El {
  constructor(id, attrs = '') {
    this.id = id; this.hidden = /\bhidden\b/.test(attrs);
    this.value = (attrs.match(/value="([^"]*)"/) || [])[1] || '';
    this.innerHTML = ''; this.textContent = ''; this.style = {};
    this._cls = new Set(((attrs.match(/class="([^"]*)"/) || [])[1] || '').split(/\s+/).filter(Boolean));
    this._listeners = {}; this.scrolled = false;
    const self = this;
    this.classList = {
      toggle(c, force) { force ? self._cls.add(c) : self._cls.delete(c); },
      add(c) { self._cls.add(c); }, contains(c) { return self._cls.has(c); },
    };
  }
  addEventListener(t, fn) { (this._listeners[t] ||= []).push(fn); }
  click() { (this._listeners.click || []).forEach((fn) => fn({ target: this })); }
  scrollIntoView() { this.scrolled = true; }
  querySelectorAll() { return []; }
}
const els = {};
for (const m of doc.matchAll(/<(\w+)([^>]*\bid="([^"]+)"[^>]*)>/g)) els[m[3]] = new El(m[3], m[2]);
// select defaults (first option text)
els.pax.value = '1 adult'; els.guests.value = '2 guests';
const bodyText = doc.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ');
const timers = []; const posted = []; const winListeners = {};
const windowObj = {
  scrollTo() {},
  addEventListener(t, fn) { (winListeners[t] ||= []).push(fn); },
};
const documentObj = {
  getElementById: (id) => els[id] || null,
  createElement: () => new El(''),
  addEventListener() {},
  body: { innerText: bodyText, querySelectorAll: () => new Array(40), appendChild() {} },
  querySelectorAll: () => [],
};
const ctx = vm.createContext({
  window: windowObj, document: documentObj, console,
  parent: { postMessage: (msg) => posted.push(msg) },
  setTimeout: (fn) => { timers.push(fn); return timers.length; },
  clearTimeout() {},
});
windowObj.window = windowObj;
// Execute every script in the exact preview doc, in order (probe, error
// banner helper, then SkyTrip IIFE) — a parse/runtime throw fails here.
const scripts = [...doc.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => m[2]);
ok(scripts.length >= 3, 'preview scripts present (probe + helpers + SkyTrip)');
scripts.forEach((code, i) => new vm.Script(code, { filename: `preview-script-${i}.js` }).runInContext(ctx));
ok(true, 'all preview scripts execute without error');
ok((els.tabH._listeners.click || []).length === 1, 'Hotels tab listener bound');
ok((els.search._listeners.click || []).length === 1, 'Search flights listener bound');

// Hotels tab click (the live broken tap)
els.tabH.click();
ok(els.hotelBox.hidden === false && els.flightBox.hidden === true, 'Hotels tab shows hotels, hides flights');
ok(els.tabH.classList.contains('on') && !els.tabF.classList.contains('on'), 'Hotels tab highlighted');
ok(/Hotels in Dubai/.test(els.hotelResults.innerHTML) && /Palm View Resort/.test(els.hotelResults.innerHTML), 'hotel results render');
ok(/3 hotels found/.test(els.status.textContent), 'hotel status updates');
// Search hotels with changed city
els.city.value = 'Goa'; els.searchH.click();
ok(/Hotels in Goa/.test(els.hotelResults.innerHTML), 'Search hotels re-renders');
// Flights tab + search + swap
els.tabF.click();
ok(els.flightBox.hidden === false && els.hotelBox.hidden === true, 'Flights tab back');
els.search.click();
ok(/Chennai \(MAA\) → Dubai \(DXB\)/.test(els.results.innerHTML) && /Emirates/.test(els.results.innerHTML), 'flight results render on search');
els.swap.click();
ok(els.from.value === 'Dubai (DXB)' && /Dubai \(DXB\) → Chennai/.test(els.results.innerHTML), 'swap + re-search works');
// Quality probe: run its timers, must report ok (no banner)
timers.forEach((fn) => fn());
ok(posted.some((m) => m.type === 'memo-preview-quality' && m.ok === true), 'quality probe ok — no banner');

ok(app.includes("APP_VERSION = 'v81'") && sw.includes("CACHE_VERSION = 'v81'") && idx.includes('app.js?v=81'), 'v77 version consistent');
ok(!/bunny/i.test(app + idx), 'no bunny');
console.log(`v77 ${n}/${n} pass`);
