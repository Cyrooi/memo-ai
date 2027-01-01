// v68 navigation tests — static + logic checks for side panel / Settings taps
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const idx=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8');
const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
let n=0;const ok=(name,fn)=>{fn();n++;console.log('ok -',name)};
ok('early nav script before module',()=>{assert.ok(idx.indexOf('__memoEarlyShow')<idx.indexOf('type="module"'));assert.ok(idx.includes("closest('[data-view]')"))});
ok('all views + nav buttons exist',()=>{for(const v of ['chat','memos','tasks','settings']){assert.ok(idx.includes(`data-view="${v}"`),v)}for(const id of ['viewChat','viewMemos','viewTasks','viewSettings','openDrawerBtn','closeDrawerBtn','drawerBackdrop','backToChatBtn'])assert.ok(idx.includes(`id="${id}"`),id)});
ok('app delegated nav first',()=>{const b=app.indexOf('function bindEvents');assert.ok(app.slice(b,b+900).includes("closest?.('[data-view]')"))});
ok('switchView guards renders',()=>{const s=app.slice(app.indexOf('function switchView'),app.indexOf('function switchView')+3200);assert.ok(s.includes('try { renderSettingsForm(); }'));assert.ok(s.includes('try { persistDraftInputs(); }'))});
ok('drawer above overlays, no bunny overlay',()=>{assert.ok(css.includes('.sidebar{z-index:90'));assert.ok(css.includes('.drawer-backdrop{z-index:85'));assert.ok(!/bunny/i.test(css+idx+app))});
ok('version v75 consistent',()=>{assert.ok(app.includes("APP_VERSION = 'v82'"));assert.ok(sw.includes("CACHE_VERSION = 'v82'"));assert.ok(idx.includes('app.js?v=82'));assert.ok(!app.includes('?v=68'));assert.ok(!/addEventListener\('fetch'/.test(sw))});
console.log(`\n${n}/${n} nav tests passed`);
