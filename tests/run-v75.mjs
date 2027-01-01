// Memo v75 live-error regression tests — node tests/run-v75.mjs
import assert from 'node:assert';
import fs from 'node:fs';
const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const { fallbackBuild, assessBuildQuality, classifyTask } = await import('../quality.js');
let n = 0; const ok = (c, name) => { assert.ok(c, name); n++; console.log('ok', name); };

// 1 black holes 5 lines: knowledge must not swallow format asks
ok(/formatAsk/.test(app) && /lines\?\|words/.test(app), 'knowledge format gate present');
ok(!/hit\.score >= 10/.test(app) || app.indexOf('formatAsk') < app.indexOf('MemoKnowledge'), 'format gate before knowledge lookup');

// 2 Chennai airport code local
ok(app.includes("chennai:'MAA'") && app.includes('lookupAirportCode'), 'airport codes local incl MAA');
ok(app.includes("delhi:'DEL'") && app.includes("dubai:'DXB'"), 'airport DEL/DXB local');

// 3 Free Instant prompt trim <1000 + more providers
ok(/900 - sys\.length/.test(app) && /\^ovh-/.test(app), 'OVH prompt trimmed under 1000');
ok(app.includes("'pollinations': 2") && !app.includes("p.id === 'ovh-llama' || p.id === 'ovh-qwen'"), 'instant includes pollinations/kilo fallbacks');

// 4 MakeMyTrip demo deterministic fallback + provider failure fallback
const task = classifyTask('Build a demo travel website like MakeMyTrip with flights hotels search');
ok(task.tier === 'build', 'travel demo classified build');
const fb = fallbackBuild(task, 'Build a demo travel website like MakeMyTrip with flights hotels search');
ok(fb && /SkyTrip/.test(fb.html) && /Search flights/.test(fb.html) && /Search hotels/.test(fb.html), 'travel fallback flights+hotels search');
ok(/Chennai \(MAA\)/.test(fb.html) && /Dubai \(DXB\)/.test(fb.html), 'travel fallback MAA-DXB');
const gate = assessBuildQuality(fb.html, task, 'travel website flights hotels');
console.log('travel gate', gate.score, gate.issues);
ok(gate.ok, 'travel fallback passes build gate');
ok(/free models were busy/.test(app), 'provider failure uses built-in fallback not error');

// version / preserved
ok(app.includes("APP_VERSION = 'v82'") && sw.includes("CACHE_VERSION = 'v82'") && idx.includes('app.js?v=82'), 'v75 version consistent');
ok(!/bunny/i.test(app + idx), 'no bunny');
ok(app.includes('refreshOrCatalog')&&app.includes('openrouter.ai/api/v1/models'),'dynamic OpenRouter free catalog');
ok(app.includes("endsWith(':free')")&&app.includes('Number(v)===0'),'catalog $0 only');
ok(app.includes('catalogModelsForTask'),'catalog giants in rotation');
// P0 audit: inline scripts parse, watchdog quote, init ready guard, stop race
const inline=[...idx.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
ok(inline.length>=4,'inline scripts present');
for(const s of inline) new Function(s);
ok(true,'all inline scripts parse');
ok(!idx.includes(":'')+<div"),'watchdog quote fixed');
ok(app.includes('bindOk && renderOk'),'ready only if bind+render ok');
ok(app.includes('activeAbortController === controller'),'stop race guard');
console.log(`v75 ${n}/${n} pass`);
// FreeLLMAPI aggregation asserts (appended)
