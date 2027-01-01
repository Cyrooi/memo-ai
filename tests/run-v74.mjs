import {classifyTask,capabilityForTask,modelCapable,capableTargets,modelsForTask,TASK_LADDERS} from '../quality.js';
import fs from 'node:fs';
let n=0;const ok=(c,m)=>{if(!c)throw new Error(m);n++;console.log('ok',m)};
const cases=[
 ['Build a MakeMyTrip demo website',{},'build'],
 ['Debug this Python function bug',{},'code'],
 ['Solve this logic puzzle step by step',{},'reason'],
 ['Latest Chennai news today',{hasSources:true},'browse'],
 ['What is in this photo',{hasImages:true},'vision'],
 ['Transcribe this voice note',{},'voice'],
 ['Translate this to Tamil: hello',{},'translate'],
 ['Summarize this file',{fileChars:50000},'longctx'],
 ['Write a cover letter',{},'writing'],
 ['Hello',{},'trivial'],
];
for(const [text,opts,cap] of cases){const t=classifyTask(text,opts);ok(capabilityForTask(t)===cap,`${cap} detected: ${text} -> ${t.kind}/${t.tier}`)}
for(const cap of ['build','code','reason','browse','vision','translate','longctx','writing','standard']){
  ok(!modelCapable('groq','openai/gpt-oss-20b',cap),`weak never final ${cap}`);
  ok(!modelCapable('openrouter','openrouter/free',cap),`unknown router never final ${cap}`);
}
ok(modelCapable('groq','whisper-large-v3-turbo','voice'),'whisper voice capable');
ok(!modelCapable('groq','whisper-large-v3-turbo','standard'),'whisper never chat final');
ok(!modelCapable('groq','openai/gpt-oss-120b','longctx'),'groq excluded longctx');
ok(!modelCapable('nvidia','moonshotai/kimi-k3.1-pro','vision'),'text model excluded vision');
ok(modelCapable('google','gemini-flash-latest','vision'),'gemini vision capable');
const targets=[{id:'groq',model:'openai/gpt-oss-20b'},{id:'openrouter',model:'z-ai/glm-5.3:free'},{id:'nvidia',model:'moonshotai/kimi-k3.1-pro'}];
const filtered=capableTargets(targets,classifyTask('Solve this logic puzzle'));
ok(filtered.length===2&&filtered[0].model.includes('glm'),'capableTargets keeps capable order, drops weak');
for(const [pid,task] of [['openrouter',classifyTask('Build a game')],['nvidia',classifyTask('Solve proof')],['groq',classifyTask('Translate hello to Tamil')],['google',classifyTask('photo',{hasImages:true})]]){
  const ms=modelsForTask(pid,task,'openai/gpt-oss-20b','openrouter/free');
  ok(ms.length&&ms.every(m=>modelCapable(pid,m,capabilityForTask(task))),`modelsForTask capable only ${pid}`);
}
ok(TASK_LADDERS.reason.length>=5&&TASK_LADDERS.voice.length>=2,'reason+voice ladders');
const app=fs.readFileSync(new URL('../app.js',import.meta.url),'utf8');
ok(app.includes("APP_VERSION = 'v84'")&&app.includes('quality.js?v=84'),'v74 version');
ok(app.includes('Switching model…')&&app.includes('onSwitch'),'switching status shown');
ok(app.includes('Quality gate failed — switching'),'quality fail switches');
ok(app.includes('previous model slow')&&app.includes('previous model rate-limited'),'slow/429 switch reasons');
ok(app.includes('No capable free'),'no incapable final error');
console.log(`v74 ${n}/${n} pass`);
