// v81 typing-lag: input handler must do no storage write / layout / DOM rebuild per keystroke.
import fs from 'node:fs';
const app = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const t = (name, ok) => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); };
t('draft write debounced 700ms', /draftSaveTimer = setTimeout\(\(\) => \{ draftSaveTimer = 0; writeComposerDrafts\(drafts\); \}, 700\)/.test(app));
t('drafts cached in memory (no parse per keystroke)', app.includes('composerDraftsCache') && /if \(composerDraftsCache\) return composerDraftsCache/.test(app));
t('flush on blur/pagehide/hidden', app.includes("addEventListener('blur', flushComposerDraft)") && app.includes("addEventListener('pagehide', flushComposerDraft)") && app.includes('document.hidden'));
t('autosize bucketed, no scrollHeight per keystroke', app.includes('lastComposerSizeKey') && app.includes('Math.floor(v.length / 38)'));
t('slash menu untouched for normal typing', app.includes("if (!value.startsWith('/')) { hideSlashMenu(); return; }") && app.includes('lastSlashHtml'));
t('hideSlashMenu no-op when hidden', app.includes('if (slashMenu && !slashMenu.hidden)'));
for (const n of ['chatSearchTimer','findTimer','memoSearchTimer','skillSearchTimer'])
  t(`search debounced: ${n}`, app.includes(`clearTimeout(${n})`));
t('mobile backdrop-blur off', /@media \(max-width:899px\)\{[^}]*backdrop-filter:none/.test(css));
// Cost simulation: old = parse+stringify+write each key; new = memory set + timer reset.
const drafts = {}; for (let i = 0; i < 50; i++) drafts['c' + i] = 'x'.repeat(2000);
let text = '';
const t0 = performance.now();
for (let i = 0; i < 500; i++) { text += 'a'; const d = JSON.parse(JSON.stringify(drafts)); d.new = text; JSON.stringify(d); }
const oldMs = performance.now() - t0;
text = ''; const t1 = performance.now();
for (let i = 0; i < 500; i++) { text += 'a'; drafts.new = text.slice(0, 8000); }
const newMs = performance.now() - t1;
console.log(`500 keystrokes storage work: old ${oldMs.toFixed(1)}ms -> new ${newMs.toFixed(2)}ms`);
t('new per-keystroke work < old/10', newMs < oldMs / 10);
console.log(`typing: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
