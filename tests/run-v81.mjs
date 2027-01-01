// Memo v81 no-JS-first fallback builds — node tests/run-v81.mjs
// Live: SkyTrip controls inert despite JS. Fix: controls work with ZERO
// script (radio tabs, checkbox swap + pre-rendered 2nd state, anchor search
// to pre-rendered results, details/summary). This test strips ALL scripts
// and verifies the tap paths exist in pure HTML/CSS.
import assert from 'node:assert';
import fs from 'node:fs';
const { fallbackBuild, assessBuildQuality, classifyTask, buildScaffold } = await import('../quality.js');
let n = 0; const ok = (c, name) => { assert.ok(c, name); n++; console.log('ok', name); };
const stripScripts = (h) => h.replace(/<script[\s\S]*?<\/script>/gi, '');

const prompt = 'Build a demo travel website like MakeMyTrip with flights hotels search';
const task = classifyTask(prompt);
const fb = fallbackBuild(task, prompt);
const noJs = stripScripts(fb.html);
ok(!/<script/i.test(noJs), 'scripts fully stripped for no-JS test');
// Radio tabs: inputs precede .wrap (sibling selector reach), labels point at them
ok(/<input[^>]*type="radio"[^>]*id="tab-flights"[^>]*checked/.test(noJs), 'flights radio checked by default');
ok(/<input[^>]*type="radio"[^>]*id="tab-hotels"/.test(noJs), 'hotels radio present');
ok(noJs.indexOf('class="wrap"') < noJs.indexOf('id="tab-hotels"') && noJs.indexOf('id="tab-hotels"') < noJs.indexOf('id="hotelBox"'), 'tab radios inside .wrap before boxes (v82)');
ok(/<label for="tab-flights" id="tabF">/.test(noJs) && /<label for="tab-hotels" id="tabH">/.test(noJs), 'tab labels tap the radios');
ok(/#tab-hotels:checked~#hotelBox\{display:block\}/.test(noJs), 'CSS: hotels radio shows hotel box');
ok(/#tab-hotels:checked~#flightBox\{display:none\}/.test(noJs), 'CSS: hotels radio hides flight box');
ok(/#hotelBox\{display:none;min-height:320px\}/.test(noJs), 'hotel box hidden until tab, cannot collapse');
ok(/label\[for="tab-hotels"\]\{background:#f97316/.test(noJs), 'active tab highlighted by CSS');
// Checkbox swap with pre-rendered second state
ok(/<input[^>]*type="checkbox" id="swap-state">/.test(noJs), 'swap checkbox present');
ok(/<label class="swapbtn" for="swap-state" id="swap"/.test(noJs) && /for="swap-state" id="swap2"/.test(noJs), 'both swap labels toggle checkbox');
ok(/route-swapped/.test(noJs) && /value="Dubai \(DXB\)"/.test(noJs) && /value="Chennai \(MAA\)"/.test(noJs), 'swapped route pre-rendered DXB->MAA');
ok(/#swap-state:checked~#flightBox \.route-swapped\{display:grid\}/.test(noJs), 'CSS: swap shows swapped route');
ok(/#swap-state:checked~#flightBox #results-swapped/.test(noJs) && /Dubai \(DXB\) → Chennai \(MAA\)/.test(noJs), 'swapped results pre-rendered');
ok(/status-swapped/.test(noJs), 'swapped status line pre-rendered');
// Anchor search to pre-rendered results + :target highlight
ok(/<a class="searchbtn search-normal" id="search" href="#results">Search flights<\/a>/.test(noJs), 'search flights is anchor to results');
ok(/href="#results-swapped">Search flights<\/a>/.test(noJs), 'swapped search anchor to swapped results');
ok(/<a class="searchbtn" id="searchH" href="#hotelResults">Search hotels<\/a>/.test(noJs), 'search hotels anchor');
ok(/#results:target/.test(noJs) && /#hotelResults:target/.test(noJs), ':target highlight on search landing');
ok((noJs.match(/class="result"/g) || []).length >= 9, 'flights+return+hotels results all pre-rendered (' + (noJs.match(/class="result"/g) || []).length + ')');
ok(/<details><summary>Fare details/.test(noJs) && /<details><summary>Hotel policies/.test(noJs), 'details/summary expanders no-JS');
ok(!/onclick\s*=/.test(fb.html), 'no inline onclick');
ok(/document\.addEventListener\('click'/.test(fb.html), 'JS enhancement still bound');
ok(assessBuildQuality(fb.html, task, 'travel website flights hotels').ok, 'SkyTrip passes build gate');

// Generic fallback pattern
const g = fallbackBuild({ kind: 'website' }, 'bakery website');
const gNoJs = stripScripts(g.html);
ok(/type="radio"[^>]*id="tab-home"[^>]*checked/.test(gNoJs) && /id="tab-features"/.test(gNoJs) && /id="tab-faq"/.test(gNoJs), 'generic radio tabs home/features/faq');
ok(/#tab-features:checked~#panel-features/.test(gNoJs) && /#panel-faq\{display:block\}/.test(gNoJs), 'generic CSS tab panels');
ok(/type="checkbox" id="menu-state"/.test(gNoJs) && /#menu-state:checked~\.menu\{display:block\}/.test(gNoJs), 'generic checkbox menu');
ok(/<a class="cta" id="ctaBtn" href="#panel-features">/.test(gNoJs), 'generic CTA anchor');
ok((gNoJs.match(/<details/g) || []).length >= 3, 'generic FAQ details/summary');
ok(assessBuildQuality(g.html, { kind: 'website' }, 'bakery website').ok, 'generic passes build gate');
ok(/NO-JS FIRST CONTROLS/.test(buildScaffold(task, prompt)), 'scaffold teaches no-JS pattern to model builds');

// Combined v79 mobile + v80 world + v81 version
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
ok(app.includes("APP_VERSION = 'v82'") && sw.includes("CACHE_VERSION = 'v82'") && idx.includes('app.js?v=82'), 'v81 version consistent');
ok(idx.includes('memo-world.js?v=82') && fs.existsSync(new URL('../memo-world.js', import.meta.url)), 'v80 world hub included');
ok(/62dvh/.test(fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8')), 'v79 mobile dvh preview included');
console.log(`\nv81 no-JS: ${n}/${n} pass`);
