// Memo v77 SkyTrip preview regression — node tests/run-v77.mjs
import assert from 'node:assert';
import fs from 'node:fs';
const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const { fallbackBuild, assessBuildQuality, classifyTask } = await import('../quality.js');
let n = 0; const ok = (c, name) => { assert.ok(c, name); n++; console.log('ok', name); };

const prompt = 'Build a demo travel website like MakeMyTrip with flights hotels search';
const task = classifyTask(prompt);
const fb = fallbackBuild(task, prompt);
ok(fb && /SkyTrip/.test(fb.html), 'SkyTrip built');
const today7 = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
// date baked into HTML (visible even if iframe script never runs)
ok(fb.html.includes(`id="date" type="date" value="${today7}"`), 'departure date default baked in');
ok(fb.html.includes(`id="checkin" type="date" value="${today7}"`), 'check-in date default baked in');
// first results pre-rendered + status visible
ok(/3 flights found/.test(fb.html) && /IndiGo/.test(fb.html) && /₹18,499/.test(fb.html), 'flight results pre-rendered');
// v77: NO inline handlers (live 'showTab is not defined'); bound listeners
ok(!/onclick\s*=/.test(fb.html), 'no inline handlers');
ok(fb.html.includes("addEventListener('click'"), 'bound click listeners');
ok(/#search,#searchH,.searchbtn\{/.test(fb.html), 'hotel search button styled like flight search');
ok(/href="#results"/.test(fb.html) && /#results:target/.test(fb.html) && !/scrollIntoView/.test(fb.html), 'anchor search + :target, no scrollIntoView (v78/v81)');
ok(assessBuildQuality(fb.html, task, 'travel website flights hotels').ok, 'passes build gate');

// Execute the preview script against a fake DOM: tabs + search must change state
const script = fb.html.match(/<script>([\s\S]*?)<\/script>/)[1];
const els = {};
const mk = (id, value = '') => (els[id] = {
  id, value, hidden: id === 'hotelBox', innerHTML: '', textContent: '',
  classList: { _s: new Set(id === 'tabF' ? ['on'] : []),
    toggle(c, force) { force ? this._s.add(c) : this._s.delete(c); },
    contains(c) { return this._s.has(c); } },
  scrollIntoView() { this.scrolled = true; },
  _l: {}, addEventListener(t, fn) { (this._l[t] ||= []).push(fn); },
  click() { (this._l.click || []).forEach(fn => fn({ target: this })); },
});
['from','to','date','pax','results','city','checkin','guests','hotelResults','status','flightBox','hotelBox','tabF','tabH','swap','search','searchH']
  .forEach(id => mk(id, { from:'Chennai (MAA)', to:'Dubai (DXB)', date:today7, pax:'1 adult', city:'Dubai', checkin:today7, guests:'2 guests' }[id] || ''));
const window = { scrollTo() {} };
const clickEl = id => els[id].click();
new Function('document', 'window', script)({ getElementById: id => els[id], addEventListener() {} }, window);
ok((els.tabH._l.click||[]).length===1 && (els.search._l.click||[]).length===1, 'handlers bound');
// Hotels tab click
clickEl('tabH');
ok(els.hotelBox.hidden === false && els.flightBox.hidden === true, 'Hotels tab shows hotel box, hides flights');
ok(els.tabH.classList.contains('on') && !els.tabF.classList.contains('on'), 'Hotels tab highlighted');
ok(/Hotels in Dubai/.test(els.hotelResults.innerHTML) && /Palm View Resort/.test(els.hotelResults.innerHTML), 'hotel results render on tab click');
ok(/3 hotels found/.test(els.status.textContent), 'hotel status visible change');
// Search hotels click with changed city
els.city.value = 'Goa'; clickEl('searchH');
ok(/Hotels in Goa/.test(els.hotelResults.innerHTML), 'Search hotels re-renders for new city');
// Flights tab + search click
clickEl('tabF');
ok(els.flightBox.hidden === false && els.hotelBox.hidden === true, 'Flights tab back');
els.date.value = ''; clickEl('search'); // empty date must self-heal
ok(els.date.value === today7, 'empty date self-heals to default');
ok(/Chennai \(MAA\) → Dubai \(DXB\)/.test(els.results.innerHTML) && /Emirates/.test(els.results.innerHTML), 'flight results render on search click');
ok(/3 flights found/.test(els.status.textContent), 'flight status visible change');
// swap
clickEl('swap');
ok(els.from.value === 'Dubai (DXB)' && /Dubai \(DXB\) → Chennai/.test(els.results.innerHTML), 'swap + re-search works');

// version / preserved
ok(app.includes("APP_VERSION = 'v81'") && sw.includes("CACHE_VERSION = 'v81'") && idx.includes('app.js?v=81'), 'v77 version consistent');
ok(!/bunny/i.test(app + idx), 'no bunny');
console.log(`v77 ${n}/${n} pass`);
