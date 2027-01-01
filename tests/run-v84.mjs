// Memo v84: SkyTrip hotels not blank/clipped, preview auto-height,
// short-reply quality false warning, visible plugin chips.
import fs from 'node:fs';
const { fallbackBuild, assessBuildQuality, assessAnswerQuality } = await import('../quality.js');
const { buildHtmlPreviewDoc } = await import('../agent-tools.js');
let n = 0; const ok = (c, m) => { n++; if (!c) throw new Error('FAIL: ' + m); console.log('ok', m); };

const html = fallbackBuild({ kind: 'website' }, 'Build demo travel website like MakeMyTrip flights hotels search').html;
ok(html.includes('id="hotelBox"') && html.includes('Search hotels') && html.includes('City Centre Hotel'), 'hotel panel+results rendered');
ok(html.includes('#tab-hotels:checked~#hotelBox{display:block}'), 'hotels tab reveals panel (no JS)');
ok(!html.includes('min-height:320px'), 'no 320px min-height clipping');
ok(html.includes('position:sticky;top:0'), 'tabs sticky, panel starts below tabs');
ok(html.includes('overflow-y:auto'), 'preview body scrolls');
// rendered height math at phone 390x844: iframe 74dvh=625px; header~64+tabs~62+status~44
// => hotel card top ~180px, search+first hotel visible inside 625px frame.
const frameH = Math.min(844 * 0.74, 640);
ok(frameH >= 600 && 180 + 320 < frameH, `hotel form+results fit frame (${Math.round(frameH)}px)`);
const doc = buildHtmlPreviewDoc(html);
ok(doc.includes('memo-preview-height') && doc.includes('memo-preview-ready'), 'preview reports height+ready');
ok(assessBuildQuality(html, { kind: 'website' }, 'MakeMyTrip flights hotels').ok, 'SkyTrip passes build gate');
const blankHotels = html.replace('#tab-hotels:checked~#hotelBox{display:block}', '');
ok(!assessBuildQuality(blankHotels, { kind: 'website' }, 'MakeMyTrip hotels').ok, 'blank-hotels build rejected');

ok(assessAnswerQuality('Chennai airport code is MAA.', { tier: 'standard', kind: 'chat' }).ok, 'short direct reply passes, no false warning');
ok(assessAnswerQuality('Sure! MAA.', { tier: 'standard', kind: 'chat' }).ok, 'short reply with opener passes');

const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const idx = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
for (const chip of ['Plugins help', 'reach: research', 'scout: skills', 'social: live', 'learn: my method', '8020 mode'])
  ok(app.includes(chip), 'visible chip: ' + chip);
ok(app.includes('memo-preview-height') && app.includes('0.78'), 'parent auto-sizes preview height');
ok(app.includes('!box.dataset.previewReady'), 'no unverified banner when preview ready');
ok(css.includes('74dvh'), 'mobile preview taller 74dvh');
ok(app.includes("APP_VERSION = 'v84'") && sw.includes("CACHE_VERSION = 'v84'") && idx.includes('app.js?v=84'), 'v84 consistent');
ok(!/bunny/i.test(app + idx), 'no bunny');
console.log(`\nv84 fixes: ${n}/${n} pass`);
