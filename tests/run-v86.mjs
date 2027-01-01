// Memo v86 preview injection + anchor regression — node tests/run-v86.mjs
// Live: injected script text leaked / doc truncated; Hotels anchor
// navigated the blob/srcdoc iframe to Memo home.
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
const { fallbackBuild, classifyTask } = await import('../quality.js');
const { buildHtmlPreviewDoc } = await import('../agent-tools.js');
let n = 0; const ok = (c, name) => { assert.ok(c, name); n++; console.log('ok', name); };
const visibleText = (doc) => doc
  .replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// --- Exact SkyTrip doc Memo renders ---
const prompt = 'Build a demo travel website like MakeMyTrip with flights hotels search';
const fb = fallbackBuild(classifyTask(prompt), prompt);
const doc = buildHtmlPreviewDoc(fb.html);
ok(doc.includes('id="hotelBox"') && doc.includes('href="#hotelBox"'), 'SkyTrip Hotels anchor present');
ok(!/postMessage|memo-mobile-guard|sampleCanvas/.test(visibleText(doc)), 'no injected script text visible');
ok(visibleText(doc).includes('Hotels in Dubai') && visibleText(doc).includes('Search hotels'), 'doc not truncated — hotels section visible');
ok((doc.match(/<script(?=[\s>])/g) || []).length === (doc.match(/<\/script>/g) || []).length, 'script tags balanced');
ok(doc.indexOf('memo-mobile-guard') < doc.indexOf('</head>'), 'helpers inside real head');
ok(doc.indexOf('memo-preview-ready') > doc.indexOf('id="hotelBox"') && doc.indexOf('memo-preview-ready') < doc.lastIndexOf('</body>'), 'ready last in body');
ok(/memo-anchor-target/.test(doc) && /closest\('a\[href\]'\)/.test(doc), 'anchor guard injected');

// --- Adversarial injection points ---
const tricky = `<!doctype html><html><head><title>x </body> <head></title><script>var s="</body><head>";</script></head>
<body><header>Head er</header><!-- </body> <head> --><main id="hotelBox">Hotels here, plenty of visible content for the probe.</main>
<script>var t='<head></body>';</script></body></html>`;
const tdoc = buildHtmlPreviewDoc(tricky);
ok(!/postMessage|memo-mobile-guard/.test(visibleText(tdoc)), 'tricky doc: no leaked helper text');
ok(visibleText(tdoc).includes('Hotels here'), 'tricky doc: content intact');
ok(tdoc.indexOf('memo-mobile-guard') < tdoc.indexOf('<body'), 'tricky doc: helpers in head, not script/title/comment');
ok(tdoc.lastIndexOf('memo-preview-ready') > tdoc.indexOf('id="hotelBox"'), 'tricky doc: ready after content, not inside script string');
ok((tdoc.match(/<script(?=[\s>])/g) || []).length === (tdoc.match(/<\/script>/g) || []).length, 'tricky doc: scripts balanced');

// No <head>, only <header>: helpers must not land inside <header>.
const noHead = `<!doctype html><html><body><header>Top</header><main id="hotelBox">Hotels visible content here ok.</main></body></html>`;
const ndoc = buildHtmlPreviewDoc(noHead);
ok(ndoc.indexOf('<head>') > -1 && ndoc.indexOf('memo-mobile-guard') < ndoc.indexOf('<header>'), 'no-head doc: real head created before header');
ok(!/postMessage/.test(visibleText(ndoc)), 'no-head doc: no leak');

// Truncated model output: unclosed script at EOF gets closed, ready runs.
const trunc = `<!doctype html><html><head><title>T</title></head><body><main>Visible build content here.</main><script>var x=1;`;
const rdoc = buildHtmlPreviewDoc(trunc);
ok(rdoc.includes('var x=1;\n</script>'), 'truncated doc: unclosed script closed');
ok(rdoc.indexOf('memo-preview-ready') > rdoc.indexOf('var x=1;'), 'truncated doc: ready after closed script');
ok(!/postMessage/.test(visibleText(rdoc)), 'truncated doc: no leak');

// $-patterns in build code survive insertion literally.
const dollar = `<!doctype html><html><head><title>$& $' $\`</title></head><body><p id="a">Price $& and $' done, visible content.</p></body></html>`;
ok(buildHtmlPreviewDoc(dollar).includes("Price $& and $' done"), '$-patterns literal, no replace expansion');

// --- Execute exact doc: Hotels anchor must not navigate ---
class El {
  constructor(id, attrs = '') {
    this.id = id; this.value = (attrs.match(/value="([^"]*)"/) || [])[1] || '';
    this.innerHTML = ''; this.textContent = ''; this.style = {}; this._listeners = {};
    this._href = (attrs.match(/href="([^"]*)"/) || [])[1] || '';
    const self = this; this._cls = new Set();
    this.classList = { add(c) { self._cls.add(c); }, remove(c) { self._cls.delete(c); }, toggle(c, f) { f ? self._cls.add(c) : self._cls.delete(c); }, contains(c) { return self._cls.has(c); } };
  }
  addEventListener(t, fn) { (this._listeners[t] ||= []).push(fn); }
  getAttribute(k) { return k === 'href' ? this._href : null; }
  closest(sel) { return sel === 'a[href]' && this._href ? this : (sel === 'button' ? this : null); }
  getBoundingClientRect() { return { top: 900, width: 300, height: 200 }; }
  querySelectorAll() { return []; }
}
const els = {};
for (const m of doc.matchAll(/<(\w+)([^>]*\bid="([^"]+)"[^>]*)>/g)) els[m[3]] = new El(m[3], m[2]);
els.pax.value = '1 adult'; els.guests.value = '2 guests';
const timers = []; const posted = []; const docListeners = {}; const winListeners = {}; const scrolls = [];
const windowObj = {
  innerWidth: 390, devicePixelRatio: 3, scrollY: 0,
  scrollTo(o) { scrolls.push(o); },
  addEventListener(t, fn) { (winListeners[t] ||= []).push(fn); },
  requestAnimationFrame: (cb) => { cb(0); return 1; },
};
const documentObj = {
  hidden: false, title: 'SkyTrip',
  getElementById: (id) => els[id] || null,
  getElementsByName: () => [],
  createElement: () => new El(''),
  addEventListener(t, fn, capture) { (docListeners[t] ||= []).push({ fn, capture: !!capture }); },
  body: { innerText: visibleText(doc), scrollHeight: 1600, querySelectorAll: () => new Array(40), appendChild() {} },
  documentElement: { scrollHeight: 1600 },
  querySelectorAll: (sel) => sel === '.memo-anchor-target' ? Object.values(els).filter((e) => e._cls.has('memo-anchor-target')) : [],
};
const ctx = vm.createContext({ window: windowObj, document: documentObj, console, navigator: { maxTouchPoints: 5 }, parent: { postMessage: (m) => posted.push(m) }, setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout() {} });
windowObj.window = windowObj;
const scripts = [...doc.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)].map((m) => m[2]).filter((s) => s.trim());
scripts.forEach((code, i) => new vm.Script(code, { filename: `preview-${i}.js` }).runInContext(ctx));
ok(posted.some((m) => m.type === 'memo-preview-ready'), 'exact doc scripts execute, ready fired');

const tap = (el) => {
  const ev = { target: el, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} };
  // capture handlers first (anchor guard), then bubble (build handlers)
  [...(docListeners.click || [])].sort((a, b) => (b.capture ? 1 : 0) - (a.capture ? 1 : 0)).forEach(({ fn }) => fn(ev));
  return ev;
};
const hotelsEv = tap(els.tabH);
ok(hotelsEv.defaultPrevented, 'Hotels anchor default navigation prevented (no iframe -> home)');
ok(els.hotelBox._cls.has('memo-anchor-target'), 'Hotels section highlighted (:target emulation)');
ok(scrolls.length && scrolls[scrolls.length - 1].top > 0, 'preview scrolled inside itself to Hotels');
ok(/Hotels in Dubai/.test(els.hotelResults.innerHTML), 'build Hotels handler still ran');
const searchEv = tap(els.searchH);
ok(searchEv.defaultPrevented && els.hotelResults._cls.has('memo-anchor-target'), 'Search hotels anchor stays in preview');
const ext = new El('ext', 'href="https://example.com/x"');
ok(tap(ext).defaultPrevented, 'external link cannot navigate preview away');

const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
ok(app.includes("APP_VERSION = 'v86'") && sw.includes("CACHE_VERSION = 'v86'") && idx.includes('app.js?v=86'), 'v86 consistent');
ok(!/bunny/i.test(app + idx), 'no bunny');
fs.writeFileSync('/tmp/skytrip-v86-preview.html', doc);
console.log(`\nv86: ${n}/${n} pass`);
