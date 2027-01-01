// Memo v76 SkyTrip preview regression — node tests/run-v76.mjs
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
// inline handlers (work in sandboxed iframe, no listener timing)
ok(fb.html.includes('onclick="showTab(true)"') && fb.html.includes('onclick="showTab(false)"'), 'tabs inline handlers');
ok(fb.html.includes('onclick="searchFlights()"') && fb.html.includes('onclick="searchHotels()"'), 'search inline handlers');
ok(/#search,#searchH\{/.test(fb.html), 'hotel search button styled like flight search');
ok(/scrollIntoView/.test(fb.html), 'results scroll into view in short preview frame');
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
});
['from','to','date','pax','results','city','checkin','guests','hotelResults','status','flightBox','hotelBox','tabF','tabH']
  .forEach(id => mk(id, { from:'Chennai (MAA)', to:'Dubai (DXB)', date:today7, pax:'1 adult', city:'Dubai', checkin:today7, guests:'2 guests' }[id] || ''));
const window = { scrollTo() {} };
new Function('document', 'window', script)({ getElementById: id => els[id] }, window);
ok(typeof window.showTab === 'function' && typeof window.searchFlights === 'function', 'handlers exposed');
// Hotels tab click
window.showTab(true);
ok(els.hotelBox.hidden === false && els.flightBox.hidden === true, 'Hotels tab shows hotel box, hides flights');
ok(els.tabH.classList.contains('on') && !els.tabF.classList.contains('on'), 'Hotels tab highlighted');
ok(/Hotels in Dubai/.test(els.hotelResults.innerHTML) && /Palm View Resort/.test(els.hotelResults.innerHTML), 'hotel results render on tab click');
ok(/3 hotels found/.test(els.status.textContent) && els.hotelResults.scrolled, 'hotel status + scroll visible change');
// Search hotels click with changed city
els.city.value = 'Goa'; window.searchHotels();
ok(/Hotels in Goa/.test(els.hotelResults.innerHTML), 'Search hotels re-renders for new city');
// Flights tab + search click
window.showTab(false);
ok(els.flightBox.hidden === false && els.hotelBox.hidden === true, 'Flights tab back');
els.date.value = ''; window.searchFlights(); // empty date must self-heal
ok(els.date.value === today7, 'empty date self-heals to default');
ok(/Chennai \(MAA\) → Dubai \(DXB\)/.test(els.results.innerHTML) && /Emirates/.test(els.results.innerHTML), 'flight results render on search click');
ok(/3 flights found/.test(els.status.textContent) && els.results.scrolled, 'flight status + scroll visible change');
// swap
window.swapCities();
ok(els.from.value === 'Dubai (DXB)' && /Dubai \(DXB\) → Chennai/.test(els.results.innerHTML), 'swap + re-search works');

// version / preserved
ok(app.includes("APP_VERSION = 'v76'") && sw.includes("CACHE_VERSION = 'v76'") && idx.includes('app.js?v=76'), 'v76 version consistent');
ok(!/bunny/i.test(app + idx), 'no bunny');
console.log(`v76 ${n}/${n} pass`);
