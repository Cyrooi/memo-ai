// Memo v82 plugins + prompt shorthands + SkyTrip fix — node tests/run-v82.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../memo-plugins.js');
const { fallbackBuild } = await import('../quality.js');
const { expandSlashCommand, matchSlashCommands } = await import('../agent-tools.js');
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('FAIL: ' + m); console.log('ok', m); };

// detect
ok(P.detect('https://x.com/jack/status/20')?.kind === 'social-read', 'x link detect');
ok(P.detect('social: AI news')?.kind === 'social', 'social detect');
ok(P.detect('reach: free LLM APIs')?.kind === 'reach', 'reach detect');
ok(P.detect('scout: video editing')?.kind === 'scout', 'scout detect');
ok(P.detect('learn: check airport code first')?.kind === 'learn-save', 'learn detect');
ok(P.detect('my methods')?.kind === 'learn-list', 'methods detect');
ok(P.detect('hello there') === null, 'plain chat untouched');
ok(P.detect('weather in Chennai') === null, 'world hub untouched');

// active learning with fake storage
const mem = new Map();
const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
let r = await P.answer('learn: always check airport code before fare search', { storage });
ok(/Learned/.test(r.content), 'learn saves');
r = await P.answer('learn: my api key is xyz', { storage });
ok(/won't save secrets/.test(r.content), 'secret refused');
r = await P.answer('my methods', { storage });
ok(/airport code/.test(r.content), 'methods list');
ok(/airport code/.test(P.recall('check airport code for this fare', { storage })), 'recall matches');
r = await P.answer('forget method 1', { storage });
ok(/Forgot/.test(r.content) && P.methods({ storage }).length === 0, 'forget works');

// mocked fetch: social read, reach, scout
const fetchFn = async (url) => ({
  ok: true,
  json: async () => {
    if (url.includes('fxtwitter')) return { tweet: { text: 'hello world', likes: 5, author: { screen_name: 'jack', name: 'Jack' }, url: 'https://x.com/jack/status/20' } };
    if (url.includes('api.github.com/search/repositories')) return { items: [
      { full_name: 'a/good-skill', html_url: 'https://github.com/a/good-skill', description: 'Great skill', stargazers_count: 5000, license: { spdx_id: 'MIT' }, pushed_at: new Date().toISOString(), archived: false, fork: false },
      { full_name: 'b/bad', html_url: 'https://github.com/b/bad', description: 'curl | sh free followers', stargazers_count: 2, license: null, pushed_at: '2020-01-01', archived: true, fork: true },
    ] };
    if (url.includes('hn.algolia')) return { hits: [{ title: 'HN story', url: 'https://example.com/hn', objectID: '1' }] };
    if (url.includes('wikipedia')) return ['q', ['Topic'], ['About topic'], ['https://en.wikipedia.org/wiki/Topic']];
    if (url.includes('gdelt')) return { articles: [{ title: 'News item', url: 'https://example.com/news', domain: 'example.com' }] };
    throw new Error('unexpected ' + url);
  },
});
r = await P.answer('https://x.com/jack/status/20', { fetchFn });
ok(/hello world/.test(r.content) && r.sources.length === 1, 'social read + source');
r = await P.answer('reach: free LLM', { fetchFn });
ok(/GitHub/.test(r.content) && /Hacker News/.test(r.content) && /Wikipedia/.test(r.content) && r.sources.length >= 4, 'reach multi-platform');
r = await P.answer('scout: video', { fetchFn });
ok(/good candidate/.test(r.content) && /skip/.test(r.content) && /never install/.test(r.content), 'scout vets, never installs');
ok(P.vetRepo({ stargazers_count: 99999, license: { spdx_id: 'MIT' }, pushed_at: new Date().toISOString(), description: 'x' }).score >= 70, 'vet score high for good repo');

// slash shorthands
for (const c of ['social', 'reach', 'scout', 'learn', 'methods', 'plugins', '8020', 'socrates', 'mindmap', 'lock', 'audit', 'brief', 'inbox'])
  ok(matchSlashCommands('/' + c).some((x) => x.name === c), 'slash /' + c);
ok(/80\/20/.test(expandSlashCommand('/8020 learn Galileo').text), '8020 expands');
ok(/Socratic/.test(expandSlashCommand('/socrates switch jobs').text), 'socrates expands');
ok(/mind map/i.test(expandSlashCommand('/mindmap ticketing').text), 'mindmap expands');
ok(/RULE LOCK/.test(expandSlashCommand('/lock short replies').text), 'lock expands to learn');
ok(/Deep audit/.test(expandSlashCommand('/audit my plan').text), 'audit expands');
ok(/Never send/.test(expandSlashCommand('/inbox').text), 'inbox approval gate');

// SkyTrip rendered structure: inputs inside .wrap before boxes, CSS sibling, no hidden fight
const html = fallbackBuild('travel', 'Build demo travel website like MakeMyTrip flights hotels search').html;
const wrapAt = html.indexOf('<main class="wrap">');
const radioAt = html.indexOf('id="tab-hotels"');
const hotelAt = html.indexOf('id="hotelBox"');
const flightAt = html.indexOf('id="flightBox"');
ok(wrapAt > -1 && radioAt > wrapAt && radioAt < flightAt && radioAt < hotelAt, 'radios inside wrap before boxes');
ok(html.includes('#tab-hotels:checked~#hotelBox{display:block}'), 'hotel CSS sibling shows form');
ok(html.includes('#tab-hotels:checked~#flightBox{display:none}'), 'flight hides on hotels');
ok(!/\.hidden\s*=/.test(html), 'JS never sets hidden (collapsed bar cause)');
ok(html.includes('id="hotelResults"') && html.includes('Search hotels') && html.includes('City Centre Hotel'), 'hotel form+results pre-rendered');
ok(!html.includes('min-height:320px') && html.includes('overflow-y:auto'), 'form not clipped (v84)');

// version + wiring
const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const wf = fs.readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
ok(app.includes("APP_VERSION = 'v84'") && sw.includes("CACHE_VERSION = 'v84'") && idx.includes('app.js?v=84'), 'v82 version consistent');
ok(idx.includes('memo-plugins.js?v=84') && wf.includes('memo-plugins.js'), 'plugins staged in deploy (no 404)');
ok(app.includes('MemoPlugins?.detect') && app.includes('MemoPlugins?.recall'), 'app wired detect+recall');
ok(idx.includes('preconnect" href="https://openrouter.ai"') && idx.includes('api.groq.com') && idx.includes('memo-ai-nvidia-proxy'), 'preconnect free providers');
ok(app.includes('HEDGE_DELAY_MS = 900'), 'hedge race 900ms');
ok(app.includes("task.tier === 'standard' ? 80 : 92"), 'standard no review delay at gate 80');
ok(app.includes("if (task.tier === 'standard') { assistantMsg.content = text;"), 'standard streams first token live');
console.log(`\nv82 plugins: ${n}/${n} pass`);
// speed asserts appended v82
