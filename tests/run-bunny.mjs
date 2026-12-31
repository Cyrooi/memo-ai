// MemoBunny tests — node tests/run-bunny.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
// mock localStorage before load
const map = new Map();
globalThis.localStorage = { getItem:k=>map.has(k)?map.get(k):null, setItem:(k,v)=>map.set(k,String(v)), removeItem:k=>map.delete(k) };
const B = require('../memo-bunny.js');
let n=0; const ok=(name,fn)=>{fn();n++;console.log('ok -',name)};
ok('moods cover required tasks',()=>{for(const m of ['build','code','browse','chat','voice','vision','map','game','writing','translate','error','success']) assert.ok(B.MOODS[m],m)});
ok('moodForTask routing',()=>{
  assert.equal(B.moodForTask('build-map3d','3D India map'),'map');
  assert.equal(B.moodForTask('game',''),'game');
  assert.equal(B.moodForTask('build-website',''),'build');
  assert.equal(B.moodForTask('code',''),'code');
  assert.equal(B.moodForTask('browse',''),'browse');
  assert.equal(B.moodForTask('vision',''),'vision');
  assert.equal(B.moodForTask('translate',''),'translate');
  assert.equal(B.moodForTask('writing',''),'writing');
  assert.equal(B.moodForTask('chat','hello'),'chat');
});
ok('states complete',()=>{for(const s of ['idle','listening','thinking','building','searching','speaking','success','error','sleep']) assert.ok(B.STATES.includes(s))});
ok('theme lock respected',()=>{B.setThemeLock('build');assert.equal(B.applyMood('browse'),'build');B.setThemeLock('off');assert.equal(B.applyMood('build'),'chat');B.setThemeLock('auto');assert.equal(B.applyMood('browse'),'browse');assert.equal(B.setThemeLock('bogus'),'auto')});
ok('bunny visible + voice toggles persist',()=>{assert.equal(B.setVisible(false),false);assert.equal(B.visible(),false);B.setVisible(true);assert.equal(B.visible(),true);B.setVoiceReply(true);assert.equal(B.voiceReply(),true)});
ok('ideas proactive + contextual',()=>{
  const ideas=B.ideasForYou({hour:9,lastTitle:'India map',openTasks:2,hasBuild:true,usage:{build:3}});
  assert.ok(ideas.length>=4 && ideas.length<=6);
  assert.ok(ideas.some(i=>i.id==='continue'));
  assert.ok(ideas.some(i=>i.id==='briefing'));
  assert.ok(ideas.some(i=>i.id==='tasks'));
  assert.equal(new Set(ideas.map(i=>i.id)).size,ideas.length);
});
ok('quick actions by context',()=>{assert.ok(B.quickActions({lastKind:'build'}).some(a=>/Publish/.test(a.label)))});
console.log(`\n${n}/${n} bunny tests passed`);
