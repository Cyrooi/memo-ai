import assert from 'node:assert'; import fs from 'node:fs';
import {classifyTask,modelsForTask,assessAnswerQuality,isWeakModel,TASK_LADDERS} from '../quality.js';
const prompts=[
['hi','trivial'],['thanks','trivial'],['what is a black hole?','standard'],['capital of Japan?','standard'],
['explain gravity simply','complex'],['compare iPhone and Samsung','complex'],['write email to manager for leave','complex'],
['fix this python bug function','complex'],['translate hello to Tamil','standard'],['build a snake game','build'],
['make 3d india map','build'],['plan 5 day Japan trip','complex'],['should i buy gold now','complex'],
['summarize this article','complex'],['who is president of India?','standard'],['how does wifi work','complex'],
['give me business ideas','complex'],['write a poem about rain','complex'],['chennai airport code?','standard'],
['best phone under 20000','complex'],['how to lose weight','complex'],['what is AI?','standard'],
['debug sql query error','complex'],['make a calculator','build'],['create portfolio website','build'],
['why is sky blue','complex'],['tell me a joke','standard'],['recipe for dosa','complex'],
['loan EMI calculation explain','complex'],['difference between RAM and ROM','complex']];
assert.equal(prompts.length,30);
for(const [q,tier] of prompts) assert.equal(classifyTask(q).tier,tier,q+' -> '+classifyTask(q).tier);
// weak never non-trivial
for(const [kind,ladder] of Object.entries(TASK_LADDERS)) if(kind!=='trivial')
 for(const [p,m] of ladder) assert.ok(!isWeakModel(m),kind+' weak '+m);
for(const pid of ['openrouter','nvidia','groq','google'])
 for(const tier of ['standard','complex','build']){
  const ms=modelsForTask(pid,{tier,kind:'chat'},'openai/gpt-oss-20b','nvidia/nemotron-3.5-lightning-30b-a3b');
  assert.ok(ms.every(m=>!isWeakModel(m)),pid+tier+ms);
 }
// gate rejects filler/vague/placeholder, accepts direct
assert.ok(!assessAnswerQuality('Sure! Great question. In conclusion, various factors matter. I hope this helps!',{tier:'standard',kind:'chat'}).ok);
assert.ok(!assessAnswerQuality('Use [insert name] here for your detailed plan with many steps and concrete actions to follow every single day carefully.',{tier:'complex',kind:'complex'}).ok);
assert.ok(assessAnswerQuality('Chennai airport code is MAA. It is in Meenambakkam, about 7 km from the city centre.',{tier:'standard',kind:'chat'}).score>=92);
// app wiring
const app=fs.readFileSync('app.js','utf8'),idx=fs.readFileSync('index.html','utf8'),wf=fs.readFileSync('.github/workflows/pages.yml','utf8');
for(const x of ['MemoKnowledge','answerCache','quality ✓','FreeLLMAPI (laptop)','localhost','taskInfo.tier !== \'trivial\'']) assert.ok(app.includes(x),x);
assert.ok(idx.includes('memo-knowledge.js?v=72')); assert.ok(wf.includes('memo-knowledge.js'));
assert.ok(!/bunny/i.test(app+idx));
console.log('v72 30 prompts + routing/gate/knowledge/freellmapi OK');
