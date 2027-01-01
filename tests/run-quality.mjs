// Memo Ai quality harness (Tier 0, zero cost, run every version):
//   node tests/run-quality.mjs
// Hard scrap rule: any scrap fixture ACCEPTED = suite FAIL, any total.
import { classifyTask, modelsForTask, assessBuildQuality, assessAnswerQuality, fallbackBuild, extractHtmlBlock, isVisionModel, isKnownFreeModel } from '../quality.js';

let pass = 0, fail = 0; const failures = [];
const check = (name, cond, detail = '') => {
  if (cond) pass++; else { fail++; failures.push(`${name} ${detail}`); }
};

// Routing: [prompt, opts, expectedTier, expectedKind?]
const routing = [
  ['hi', {}, 'trivial'], ['thanks!', {}, 'trivial'], ['what is MAA airport code', {}, 'standard'],
  ['Chennai airport code?', {}, 'standard'], ['capital of Japan?', {}, 'standard'],
  ['Build a 3D India map with a movable car', {}, 'build', 'map3d'],
  ['3D India map please', {}, 'build', 'map3d'], ['India map with car', {}, 'build'],
  ['I want a website', {}, 'build', 'website'], ['game please', {}, 'build', 'game'],
  ['make a snake game', {}, 'build', 'game'], ['build a calculator app', {}, 'build', 'tool'],
  ['make a chart of sales', {}, 'build', 'chart'], ['dashboard for ticket sales', {}, 'build', 'dashboard'],
  ['build a quiz about India', {}, 'build', 'quiz'], ['build a 3D aeroplane', {}, 'build', 'object3d'],
  ['make it red', { previousWasBuild: true, previousBuildKind: 'map3d' }, 'build', 'map3d'],
  ['fix it', { previousWasBuild: true, previousBuildKind: 'game' }, 'build', 'game'],
  ['not good, again', { previousWasBuild: true, previousBuildKind: 'website' }, 'build'],
  ['show me how a car engine works', {}, 'standard'],
  ['explain quantum entanglement in detail', {}, 'complex'],
  ['compare IndiGo and Air India', {}, 'complex'],
  ['plan a 7 day Japan itinerary', {}, 'complex'],
  ['write a polite email to my manager', {}, 'complex', 'writing'],
  ['write a poem about rain', {}, 'complex', 'writing'],
  ['summarize this PDF', {}, 'complex'],
  ['fix this python bug', {}, 'complex', 'code'],
  ['debug my javascript function', {}, 'complex', 'code'],
  ['translate hello to Tamil', {}, 'standard', 'translate'],
  ['latest Chennai weather today', { hasSources: true }, 'complex', 'browse'],
  ['what is in this photo', { hasImages: true }, 'complex', 'vision'],
  ['analyse this big file', { fileChars: 50000 }, 'complex', 'longctx'],
  ['should I take this loan', {}, 'complex'],
  ['write landing page copy for a bakery', {}, 'complex'],
];
for (const [prompt, opts, tier, kind] of routing) {
  const t = classifyTask(prompt, opts);
  check(`route:${prompt}`, t.tier === tier && (!kind || t.kind === kind), `got ${t.tier}/${t.kind} want ${tier}/${kind || ''}`);
}
// Model ladders: weak never first for hard tasks; paid override never runs
for (const pid of ['openrouter', 'nvidia', 'groq', 'google']) {
  const models = modelsForTask(pid, { tier: 'build', kind: 'map3d' }, 'openai/gpt-oss-20b', '');
  check(`ladder:${pid} weak-not-first`, !/gpt-oss-20b|flash-lite/.test(models[0] || ''), models.join(','));
  const paid = modelsForTask(pid, { tier: 'build', kind: 'map3d' }, 'some/paid-model', '');
  check(`ladder:${pid} paid-blocked`, !paid.includes('some/paid-model'), paid.join(','));
}
check('vision:gemini', isVisionModel('google', 'gemini-flash-latest'));
check('vision:glm-text-only', !isVisionModel('openrouter', 'z-ai/glm-5.3:free'));
check('free:or-free', isKnownFreeModel('openrouter', 'z-ai/glm-5.3:free'));
check('free:or-paid', !isKnownFreeModel('openrouter', 'openai/gpt-5'));

// Fallbacks must pass their own gate
for (const kind of ['map3d', 'tool', 'game', 'website', 'dashboard', 'chart', 'quiz', 'object3d']) {
  const fb = fallbackBuild({ kind }, `build a ${kind}`);
  const gate = fb && assessBuildQuality(fb.html, { kind }, `build a ${kind}`);
  check(`fallback:${kind}`, Boolean(gate?.ok), JSON.stringify(gate?.issues || []));
}
// Scrap fixtures must ALL reject (hard rule)
const pad = '<p>real words for length padding in this page body content today now</p>'.repeat(40);
const scrap = {
  black: `<html><head><title>Map</title><meta name=viewport></head><body style="background:#000"><button>Go</button><script>addEventListener("click",()=>{})</script>${pad}</body></html>`,
  blackLight: `<html><head><title>Map</title><meta name=viewport></head><body style="background:#111"><button>Go</button><script>const l=new THREE.HemisphereLight();addEventListener("click",()=>{})</script>${pad}</body></html>`,
  blank: `<html><head><title>App</title><meta name=viewport></head><body><button>Go</button><script>addEventListener("click",()=>{})</script>${'<div></div>'.repeat(300)}</body></html>`,
  commentPad: `<html><head><title>Game</title><meta name=viewport></head><body><!--${'gradient button onclick Chennai '.repeat(200)}--><button>Play</button><script>addEventListener("click",()=>{})</script></body></html>`,
  placeholder: `<html><head><title>Site</title><meta name=viewport></head><body><h1>Lorem ipsum coming soon</h1><button>x</button><script>addEventListener("click",()=>{})</script>${pad}</body></html>`,
  truncated: `<html><head><title>App</title><meta name=viewport></head><body><button>x</button><script>addEventListener("click",()=>{})`,
  syntax: `<html><head><title>App</title><meta name=viewport></head><body><button>x</button><script>const a=;addEventListener("click",()=>{})</script>${pad}</body></html>`,
  tiny: `<div>hi</div>`,
  noControls: `<html><head><title>Game</title><meta name=viewport></head><body><h1>Snake score</h1><canvas></canvas>${pad}</body></html>`,
  wrongTopic: fallbackBuild({ kind: 'tool' }, 'calculator').html,
};
for (const [name, html] of Object.entries(scrap)) {
  const gate = assessBuildQuality(html, { kind: 'map3d' }, 'build a 3d india map with movable car');
  check(`scrap-reject:${name}`, !gate.ok, `score=${gate.score}`);
}
// Answer gate
const answers = [
  ['thin', 'Yes.', { kind: 'complex', tier: 'complex' }, 0, false],
  ['refusal', 'As an AI I cannot browse the internet for that information at all today, sorry about that.', { kind: 'browse' }, 3, false],
  ['json-dump', '```json\n[{"url":"https://x.example","title":"T","snippet":"S"}]\n```', { kind: 'browse' }, 3, false],
  ['cite99', 'Chennai airport is MAA [99]. '.repeat(8), { kind: 'browse' }, 3, false],
  ['no-cite', 'Chennai is hot and humid today with rain likely this evening near the airport area.', { kind: 'browse' }, 3, false],
  ['repeat', 'This is a repeated sentence for testing purposes only. '.repeat(6), { kind: 'complex', tier: 'complex' }, 0, false],
  ['good-browse', 'Chennai is 31°C and humid today [1]. Rain is likely this evening [2], so carry an umbrella and expect slower traffic near the airport [1].', { kind: 'browse' }, 3, true],
  ['good-complex', 'Galileo EMD issuance, step by step:\n1. Retrieve the group PNR and check the deposit amount and tour code from the airline.\n2. Create the EMD-S for the group deposit before names are added, using the carrier EMD entry for your PCC.\n3. Put the tour code inside the endorsement (ER-) field, not as a separate /TC entry.\n4. Issue, then verify the EMD number and status on the PNR before telling the client.\nCommon mistakes: issuing per-passenger EMDs for a group deposit, and forgetting the endorsement tour code.', { kind: 'complex', tier: 'complex' }, 0, true],
];
for (const [name, text, task, src, wantOk] of answers) {
  const gate = assessAnswerQuality(text, task, src);
  check(`answer:${name}`, gate.ok === wantOk, `score=${gate.score} ${gate.issues.join(';')}`);
}
// Extract best block
check('extract:best-block', extractHtmlBlock('```js\nconst a=1;\n```\n```html\n<html><body>hi</body></html>\n```').startsWith('<html>'));
check('extract:fragment', extractHtmlBlock('<div><canvas></canvas><button>Go</button></div>').startsWith('<div>'));


// Extra routing/scrap variants (suite breadth, still zero-cost)
for (const [prompt, tier] of [
  ['make a website for my bakery','build'],['create a dashboard','build'],['draw a 3d car','build'],
  ['generate a landing page','build'],['build an interactive chart','build'],['make flashcards app','build'],
  ['what is the capital of France','standard'],['who is the president of India','standard'],
  ['explain photosynthesis','complex'],['how does GPS work','complex'],['why is the sky blue','complex'],
  ['draft a complaint email','complex'],['solve this maths proof','complex'],['analyse my expenses','complex'],
  ['translate this paragraph to Hindi please','standard'],['hello','trivial'],['good morning','trivial'],
]) check(`route2:${prompt}`, classifyTask(prompt).tier === tier, classifyTask(prompt).tier);
for (const bg of ['#000000','#0a0a0a','#111111','rgb(0,0,0)','black']) {
  const html = `<html><head><title>Map</title><meta name=viewport></head><body style="background:${bg}"><button>Go</button><script>addEventListener("click",()=>{})</script>${pad}</body></html>`;
  check(`scrap-bg:${bg}`, !assessBuildQuality(html, {kind:'map3d'}, 'build 3d india map car').ok);
}
for (const kind of ['map3d','game','tool','website']) {
  check(`fallback-again:${kind}`, assessBuildQuality(fallbackBuild({kind},'x').html,{kind},'build '+kind).ok);
}

console.log(`quality harness: ${pass} pass, ${fail} fail, ${pass + fail} checks`);
if (failures.length) { console.log('FAILURES:\n- ' + failures.join('\n- ')); process.exit(1); }
console.log('SCRAP RULE OK: zero scrap fixtures accepted');
