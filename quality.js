// Memo Ai v79 preview-js-fix quality system: task-aware free-model routing, strict
// build/answer gates, scaffolds, deterministic fallbacks.
// Rule (Mukthar, 2027-01-01): one more scrap result presented as done is
// not acceptable. Weak/fast models are for trivial chat only; a failed
// gate is repaired with a different model, replaced by a known-good
// fallback, or shown as FAILED — never as finished.
//
// v73 catalog-verified 2027-01-01: OpenRouter live /models (489) free giants =
// GLM-5.3:free, ~glm-latest:free, Nemotron-Ultra-550B:free, Particle-1:free,
// Flint:free, Intellect-4:free. DeepSeek V3/R1 and Llama-405B have NO :free
// variant and NVIDIA /models (33) lists no DeepSeek/405B/Qwen-large — excluded,
// never fake IDs. NVIDIA free: Kimi-K3.1-Pro, Nemotron-Ultra-550B, GLM-5.3-Flash,
// Qwen4-35B, MiniMax-M3.1-Flash. Groq free: gpt-oss-120b, qwen3.8-27b.
// Quota logic (verified 2026-12-31/2027-01-01): NVIDIA free endpoint is
// the abundant workhorse (~40/min); Groq free is per-model buckets
// (100/day/model); OpenRouter :free is 50/day shared; Gemini free is
// ~20/day/model. So: NVIDIA/Groq carry daily work, OpenRouter/Gemini
// quality is reserved for build/complex/vision/long-context.

export const TASK_LADDERS = {
  build: [
    ['openrouter', 'particle-ai/particle-1:free'],
    ['openrouter', 'recursive/flint-v1.1:free'],
    ['nvidia', 'minimaxai/minimax-m3.1-flash'],
    ['openrouter', 'z-ai/glm-5.3:free'],
    ['nvidia', 'moonshotai/kimi-k3.1-pro'],
    ['groq', 'openai/gpt-oss-120b'],
    ['google', 'gemini-flash-latest'],
    ['cohere', 'command-a-plus-05-2026'],
    ['openrouter', 'nvidia/nemotron-3-ultra-550b-a55b:free'],
    ['nvidia', 'qwen/qwen4-35b-a3b'],
    ['openrouter', '~z-ai/glm-latest:free']
  ],
  code: [
    ['openrouter', 'recursive/flint-v1.1:free'],
    ['openrouter', 'particle-ai/particle-1:free'],
    ['nvidia', 'moonshotai/kimi-k3.1-pro'],
    ['openrouter', 'z-ai/glm-5.3:free'],
    ['nvidia', 'minimaxai/minimax-m3.1-flash'],
    ['groq', 'openai/gpt-oss-120b'],
    ['google', 'gemini-flash-latest'],
    ['cohere', 'command-a-plus-05-2026']
  ],
  complex: [
    ['openrouter', 'z-ai/glm-5.3:free'],
    ['nvidia', 'moonshotai/kimi-k3.1-pro'],
    ['openrouter', 'prime-intellect/intellect-4:free'],
    ['nvidia', 'nvidia/nemotron-3-ultra-550b-a55b'],
    ['groq', 'openai/gpt-oss-120b'],
    ['google', 'gemini-flash-latest'],
    ['nvidia', 'z-ai/glm-5.3-flash'],
    ['openrouter', '~z-ai/glm-latest:free'],
    ['nvidia', 'qwen/qwen4-35b-a3b'],
    ['cohere', 'command-a-plus-05-2026']
  ],
  reason: [
    ['openrouter', 'z-ai/glm-5.3:free'],
    ['openrouter', 'prime-intellect/intellect-4:free'],
    ['nvidia', 'moonshotai/kimi-k3.1-pro'],
    ['nvidia', 'nvidia/nemotron-3-ultra-550b-a55b'],
    ['groq', 'openai/gpt-oss-120b'],
    ['google', 'gemini-flash-latest'],
    ['cohere', 'command-a-plus-05-2026']
  ],
  voice: [
    ['groq', 'whisper-large-v3-turbo'],
    ['groq', 'whisper-large-v3'],
    ['google', 'gemini-flash-latest']
  ],
  browse: [
    ['nvidia', 'nvidia/nemotron-3-ultra-550b-a55b'],
    ['openrouter', 'z-ai/glm-5.3:free'],
    ['groq', 'openai/gpt-oss-120b'],
    ['nvidia', 'qwen/qwen4-35b-a3b'],
    ['google', 'gemini-flash-latest'],
    ['cohere', 'command-a-plus-05-2026']
  ],
  vision: [
    ['google', 'gemini-flash-latest'],
    ['nvidia', 'nvidia/nemotron-3.5-super-vl-120b-a12b'],
    ['openrouter', 'nvidia/nemotron-3.5-super-vl:free'],
    ['openrouter', 'particle-ai/particle-1:free'],
    ['openrouter', 'google/gemma-4-31b-it:free'],
    ['cohere', 'command-a-plus-05-2026']
  ],
  writing: [
    ['nvidia', 'nvidia/nemotron-3-ultra-550b-a55b'],
    ['openrouter', 'z-ai/glm-5.3:free'],
    ['groq', 'openai/gpt-oss-120b'],
    ['google', 'gemini-flash-latest'],
    ['cohere', 'command-a-plus-05-2026']
  ],
  translate: [
    ['groq', 'openai/gpt-oss-120b'],
    ['google', 'gemini-flash-latest'],
    ['groq', 'qwen/qwen3.8-27b'],
    ['cohere', 'command-a-plus-05-2026']
  ],
  longctx: [
    ['google', 'gemini-flash-latest'],
    ['openrouter', 'z-ai/glm-5.3:free'],
    ['nvidia', 'moonshotai/kimi-k3.1-pro'],
    ['openrouter', 'prime-intellect/intellect-4:free'],
    ['cohere', 'command-a-plus-05-2026']
  ],
  standard: [
    ['groq', 'openai/gpt-oss-120b'],
    ['nvidia', 'nvidia/nemotron-3-ultra-550b-a55b'],
    ['nvidia', 'moonshotai/kimi-k3.1-pro'],
    ['openrouter', 'z-ai/glm-5.3:free'],
    ['groq', 'qwen/qwen3.8-27b'],
    ['google', 'gemini-flash-latest'],
    ['cohere', 'command-a-plus-05-2026']
  ],
  trivial: [
    ['groq', 'openai/gpt-oss-20b'],
    ['nvidia', 'nvidia/nemotron-3.5-lightning-30b-a3b'],
    ['groq', 'qwen/qwen3.8-27b']
  ]
};
// Back-compat export (v63 shape) for any other importer.
export const MODEL_LADDERS = {};
for (const [kind, ladder] of Object.entries(TASK_LADDERS)) {
  for (const [pid, model] of ladder) {
    MODEL_LADDERS[pid] = MODEL_LADDERS[pid] || {};
    const tier = kind === 'build' || kind === 'code' ? 'build' : kind === 'trivial' ? 'trivial' : kind === 'standard' || kind === 'translate' ? 'standard' : 'complex';
    MODEL_LADDERS[pid][tier] = MODEL_LADDERS[pid][tier] || [];
    if (!MODEL_LADDERS[pid][tier].includes(model)) MODEL_LADDERS[pid][tier].push(model);
  }
}

const KNOWN_FREE = new Map();
for (const ladder of Object.values(TASK_LADDERS)) {
  for (const [pid, model] of ladder) {
    if (!KNOWN_FREE.has(pid)) KNOWN_FREE.set(pid, new Set());
    KNOWN_FREE.get(pid).add(model);
  }
}
// Extra verified-free defaults that may be saved in Settings.
[['cohere', 'command-a-plus-05-2026'], ['cohere', 'command-a-03-2025'], ['openrouter', 'openrouter/free'], ['google', 'gemini-3.5-flash-lite'],
 ['nvidia', 'z-ai/glm-5.3-flash'], ['groq', 'whisper-large-v3-turbo'],
 ['groq', 'whisper-large-v3']].forEach(([p, m]) => {
  if (!KNOWN_FREE.has(p)) KNOWN_FREE.set(p, new Set());
  KNOWN_FREE.get(p).add(m);
});
export function isKnownFreeModel(providerId, model) {
  const m = String(model || '').trim();
  if (!m) return false;
  if (providerId === 'openrouter') return m === 'openrouter/free' || m.endsWith(':free');
  return KNOWN_FREE.get(providerId)?.has(m) || false;
}
export function isWeakModel(model) {
  return /gpt-oss-20b|flash-lite|nano|lfm-3-1\.7b|lightning|kilo-auto|openrouter\/free|mistral-small|llama-3\.2-[13]b|gemma-3-[14]b/i.test(String(model || ''));
}
const VISION_MODELS = new Set(TASK_LADDERS.vision.map(([p, m]) => `${p}::${m}`));
export function isVisionModel(providerId, model) {
  return VISION_MODELS.has(`${providerId}::${model}`) || (providerId === 'cohere' && /command-a-plus/i.test(String(model || ''))) || /gemini|super-vl|particle|gemma-4/i.test(String(model || ''));
}

// v75 capability auto-switch: detect capability needed, only capable
// free models may run/finish a non-trivial task.
export function capabilityForTask(task = {}) {
  if (!task) return 'standard';
  if (task.tier === 'build') return 'build';
  if (task.tier === 'trivial') return 'trivial';
  const k = task.kind || '';
  if (['code','browse','vision','voice','translate','longctx','writing','reason'].includes(k)) return k;
  if (k === 'complex' || task.tier === 'complex') return 'reason';
  return 'standard';
}
export function capabilityLabel(cap) {
  return {build:'build',code:'code',reason:'reasoning',browse:'browsing',vision:'vision',voice:'voice',translate:'translation',longctx:'long context',writing:'writing',standard:'chat',trivial:'quick chat'}[cap] || cap;
}
export function modelCapable(providerId, model, capability) {
  const m = String(model || '');
  if (!m) return false;
  if (capability === 'voice') return /whisper/i.test(m) || providerId === 'google';
  if (/whisper/i.test(m)) return false; // transcription-only, never chat final
  if (capability === 'vision') return isVisionModel(providerId, m);
  if (capability === 'trivial') return true;
  if (isWeakModel(m)) return false; // weak/incapable never final non-trivial
  if (capability === 'longctx' && providerId === 'groq') return false;
  if ((capability === 'build' || capability === 'code') && /gemma|qwen3\.8-27b/i.test(m)) return false;
  return true;
}
export function capableTargets(targets, task) {
  const cap = capabilityForTask(task);
  const ok = (targets || []).filter(t => modelCapable(t.id, t.model, cap));
  return ok.length ? ok : (cap === 'trivial' ? targets : ok);
}
function ladderKeyFor(task) {
  if (!task) return 'standard';
  if (task.tier === 'build') return 'build';
  if (task.tier === 'trivial') return 'trivial';
  if (task.kind === 'voice') return 'standard';
  if (TASK_LADDERS[task.kind]) return task.kind;
  if (task.tier === 'complex') return 'complex';
  return 'standard';
}
export function modelQualityRank(providerId, model, task = null) {
  const ladder = TASK_LADDERS[ladderKeyFor(task)] || TASK_LADDERS.standard;
  const i = ladder.findIndex(([p, m]) => p === providerId && m === model);
  if (i >= 0) return i;
  // Model from another ladder: rank by best position anywhere, else weak last.
  let best = 60;
  for (const l of Object.values(TASK_LADDERS)) {
    const j = l.findIndex(([p, m]) => p === providerId && m === model);
    if (j >= 0) best = Math.min(best, 20 + j);
  }
  if (isWeakModel(model)) return Math.max(best, 90);
  return best;
}


// v164: house design is a SUBJECT, not a chart/dashboard template.
// A cost-estimate chart inside a house task must never hijack the whole
// result into the generic Sales Chart. House work goes to Antigravity;
// local templates and free-model fallbacks must refuse it, and any
// returned result is subject-verified before it is shown.
export function isHouseDesignTask(prompt=''){
  const low=String(prompt||'').toLowerCase();
  const subject=/\b(house|home|residence|villa|bungalow|apartment|flat|building|hospital|hotel|school|mall|office building)\b/.test(low);
  const work=/\b(design|layout|interior|floor ?plan|walkthrough|elevation|architecture|architectural|bedroom|kitchen|living room|bathroom|sq ?ft|square feet|vastu|cost estimate|construction cost|estimate|3d|rooms?|floors?|storeys?|stories)\b/.test(low);
  const build=/\b(build|make|create|design|draw|plan|give me|show me|i want|need)\b/.test(low);
  return subject && work && (build || /\b(design|layout|floor ?plan|interior|cost estimate)\b/.test(low));
}
export function languageRoute(prompt=''){
  const low=String(prompt||'').toLowerCase();
  if(/\bblood\b/.test(low)&&/\b(code|coding|language|program|build|write|app|game|script)\b/.test(low))
    return {lang:'blood',mode:'experiment-only',brief:'Blood is pre-alpha/experimental: use only for a small syntax experiment, label it experimental, never claim production/stable/browser execution, and provide a working HTML/JS or Rust fallback for the real result.'};
  if(/\brust\b/.test(low)){
    const suitable=/\b(backend|api|server|cli|command line|wasm|webassembly|performance|fast|engine|system|desktop|parser|compiler|game engine)\b/.test(low);
    return {lang:'rust',mode:suitable?'rust-primary':'rust-source-plus-preview',brief:suitable?'Rust is suitable here: deliver idiomatic Rust with Cargo.toml, tests, error handling (no unwrap in production paths), and exact cargo test/run commands. Do not claim it ran unless a tool/test result proves it.':'Rust cannot run directly as a phone PWA preview: deliver the working mobile HTML/CSS/JS preview for the design, plus optional Rust/WASM source only if it truly helps. Never fake Rust execution in the browser.'};
  }
  return {lang:'web',mode:'preview',brief:'Working mobile preview first: self-contained HTML/CSS/JS, no fake execution claims.'};
}
export function isDesignTask(prompt=''){
  const low=String(prompt||'').toLowerCase();
  return isHouseDesignTask(prompt)||/\b(design|redesign|ui|ux|logo|poster|banner|brochure|landing page|website|web ?app|dashboard|portfolio|floor ?plan|interior|layout|brand|packaging|menu design)\b/.test(low)&&/\b(build|make|create|design|redesign|draw|give me|show me|i want|need)\b/.test(low);
}
export function verifyDesignResult(prompt='',content=''){
  const low=String(prompt||'').toLowerCase(), raw=String(content||''), out=raw.toLowerCase();
  const design=isDesignTask(prompt), house=isHouseDesignTask(prompt), lang=languageRoute(prompt);
  if(!design&&lang.lang==='web') return {ok:true,score:100,issues:[],hard:[]};
  const issues=[],hard=[]; let score=100;
  const fail=(m,pts=18,isHard=true)=>{issues.push(m);score-=pts;if(isHard)hard.push(m);};
  if(!raw.trim()) fail('empty result',60);
  if(/\blorem ipsum\b|coming soon|your text here|placeholder|feature [123]\b|\bTODO\s*:/i.test(raw.replace(/placeholder\s*=\s*"[^"]*"/gi,''))) fail('placeholder/average filler content',45);
  if(/\b(perpetual motion|infinite battery|free energy machine|100%\s+guaranteed|guaranteed profit|zero risk)\b/i.test(out)&&!/\b(impossible|not possible|cannot|no such)\b/i.test(out)) fail('humanly impossible claim presented as real',45);
  if(/\bsales chart\b/.test(out)&&!/\bsales\b/.test(low)) fail('generic Sales Chart substitute',45);
  // Language honesty: Rust/Blood only where suitable, never fake-run.
  if(lang.lang==='rust'&&!/(fn\s+main|cargo\.toml|cargo\s+(test|run|build)|wasm|webassembly|rust source|```rust)/i.test(raw)) fail('Rust asked but no Rust source/Cargo/test route given',35);
  if(lang.lang==='rust'&&/\b(runs?|running|executed)\b[^.]{0,40}\b(in (the )?browser|in memo|on (your )?phone)\b/i.test(out)&&!/wasm|webassembly/i.test(out)) fail('fake Rust browser execution claim (needs WASM)',40);
  if(lang.lang==='blood'){
    if(/\b(production[- ]ready|stable release|runs? in (the )?browser|executed successfully)\b/i.test(out)) fail('Blood claimed production/browser-running (pre-alpha experiment only)',45);
    if(!/(pre-alpha|experimental|experiment only)/i.test(out)) fail('Blood result missing pre-alpha/experimental honesty label',25);
  }
  if(house){
    if(!/\b(house|home|residence|villa|floor ?plan|layout|interior)\b/.test(out)) fail('house subject missing',45);
    const rooms=(out.match(/\b(bedroom|kitchen|living|bathroom|dining|pooja|balcony|parking|staircase|hall|theatre|theater|terrace)\b/g)||[]).length;
    if(rooms<4) fail('too few labelled rooms for an ultimate house design',30);
    const dims=[...out.matchAll(/(\d+(?:\.\d+)?)\s*(?:ft|feet|')?\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:ft|feet|')/g)].map(m=>[+m[1],+m[2]]);
    if(/\b(layout|floor ?plan|interior|rooms?|floors?|plot)\b/.test(low)&&dims.length<4) fail('room/plot dimensions missing or too few',30);
    if(!/(staircase|stairs|circulation)/.test(out)) fail('staircase/circulation missing (humanly usable house needs it)',20);
    if(!/(ventilation|natural light|window|balcony|courtyard)/.test(out)) fail('light/ventilation missing',15,false);
    const wanted=[['vastu',/\bvastu\b/,/vastu/],['car parking',/car parking|parking/,/parking/],['lift',/\blift\b|elevator/,/lift|elevator/],['home theatre',/home theat(re|er)/,/theat(re|er)/],['terrace garden',/terrace garden/,/terrace/],['cost estimate',/cost|estimate|budget/,/cost|estimate|budget|₹|lakh|crore/]];
    for(const [name,want,has] of wanted) if(want.test(low)&&!has.test(out)) fail(name+' asked but missing',30);
    const floors=(low.match(/(\d+)\s*[- ]?(floor|storey|story)/)||[])[1];
    if(floors&&!(new RegExp(floors+'\\s*[- ]?(floor|storey|story)|ground floor').test(out))) fail('asked floor count not clearly delivered',25);
    const bhk=(low.match(/(\d+)\s*bhk/)||[])[1];
    if(bhk&&!(new RegExp(bhk+'\\s*bhk').test(out)||(out.match(/bedroom/g)||[]).length>=+bhk)) fail(bhk+'BHK asked but bedrooms not delivered',30);
    // Human-possible geometry: rooms must fit the plot across floors.
    const plot=low.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:ft|feet)/);
    if(plot&&dims.length){
      const plotArea=+plot[1]*+plot[2], maxDim=Math.max(+plot[1],+plot[2]);
      const roomDims=dims.filter(([a,b])=>!(Math.abs(a-+plot[1])<.01&&Math.abs(b-+plot[2])<.01));
      if(roomDims.some(([a,b])=>a>maxDim+0.01||b>maxDim+0.01||a*b>plotArea)) fail('a room is larger than the plot (not humanly possible)',45);
      const total=roomDims.reduce((s,[a,b])=>s+a*b,0), cap=plotArea*(floors?+floors:1)*1.15;
      if(total>cap) fail('room areas exceed plot x floors (does not fit)',40);
    }
    const ceil=out.match(/ceiling[^0-9]{0,20}(\d+(?:\.\d+)?)\s*(?:ft|feet)/);
    if(ceil&&(+ceil[1]<7||+ceil[1]>20)) fail('implausible ceiling height',30);
    const door=out.match(/door[^0-9]{0,20}(\d+(?:\.\d+)?)\s*(?:ft|feet)/);
    if(door&&(+door[1]<2||+door[1]>5)) fail('implausible door width',30);
  } else if(design){
    const isHtml=/<(!doctype|html|body|main|section|div|canvas|svg)[\s>]/i.test(raw);
    if(isHtml){
      if(!/viewport/i.test(raw)) fail('design preview missing mobile viewport',20);
      if(!/<title[^>]*>[^<]{3,}<\/title>|<h1[^>]*>[^<]{3,}<\/h1>/i.test(raw)) fail('design missing title/heading',20);
      if(/<img[^>]+src\s*=\s*["'](#|placeholder|https?:\/\/example\.)/i.test(raw)) fail('broken/placeholder image in design',35);
      if(/(width|min-width)\s*:\s*([5-9]\d{2}|\d{4,})px/i.test(raw)&&!/max-width\s*:\s*100%|@media/i.test(raw)) fail('fixed wide design will overflow phone',30);
      const buttons=(raw.match(/<button\b/gi)||[]).length;
      const handlers=(raw.match(/addEventListener|onclick|ontouch|oninput|onchange|<details|<label[^>]+for=/gi)||[]).length;
      if(buttons>0&&handlers===0) fail('dead buttons: no handlers/labels/details',40);
      const primary=(raw.match(/class\s*=\s*["'][^"']*\b(primary|cta|btn-primary|main-action)\b/gi)||[]).length;
      if(primary>2) fail('Hick law: too many competing primary actions (one main action per screen)',25);
      if(buttons>14&&primary===0) fail('Hick law: many equal choices, no dominant primary action',20,false);
      if(raw.length<1800) fail('design too thin/average (needs real complete result)',35);
    } else {
      // Text-only design brief must be specific, not generic AI words.
      const specifics=[/(#[0-9a-f]{6}|colou?r|palette)/i,/(font|typography|typeface)/i,/(layout|grid|spacing|hierarchy)/i,/(\d+\s*(px|mm|cm|ft|inch|%)|a4|9:16|16:9|1080|1920)/i].filter(r=>r.test(raw)).length;
      if(specifics<3) fail('average generic design brief: needs colour, type, layout and size specifics',35);
      if(/\b(modern|sleek|stunning|eye-catching)\b/i.test(out)&&specifics<3) fail('generic AI design adjectives without specifics',20,false);
    }
  }
  score=Math.max(0,score);
  return {ok:score>=92&&hard.length===0,score,issues,hard};
}
export function verifyResultSubject(prompt='',content=''){ return verifyDesignResult(prompt,content); }

export function classifyTask(text = '', opts = {}) {
  const { hasSources = false, hasImages = false, previousWasBuild = false,
    previousBuildKind = '', fileChars = 0 } = opts;
  const t = String(text || '').trim();
  const lower = t.toLowerCase();
  // "airport code" is a fact, not a coding/build request.
  const noAirportCode = lower.replace(/\bairport code\b/g, 'airport identifier');
  const buildVerb = /\b(build|make|create|design|develop|generate|draw|code up|program)\b/.test(noAirportCode);
  const wantVerb = /\b(i want|i need|give me|show me|please|can you|make me)\b/.test(lower);
  const visualNoun = /\b(3d|map|globe|game|website|web ?page|web ?app|landing page|portfolio|dashboard|calculator|chart|simulation|animation|interactive|quiz|snake|tetris|flappy|racing game|aeroplane|airplane|airports?|demo|app|travel|hotels?|flights?)\b/.test(lower);
  const explainy = /\b(how does|how do|why does|why do|explain|what is|what are|tell me about|difference between)\b/.test(lower);
  const editFollowUp = /\b(fix it|redo|again|not good|make it|add|remove|change|improve|bigger|smaller|faster|slower|colou?r|zoom|buttons?|properly)\b/.test(lower);

  // v108: non-visual engineering asks are code/complex, never HTML builds.
  if (/\b(database schema|schema for|refactor|full[- ]stack|backend|login system|authentication system)\b/.test(lower)) return { tier:'complex', kind:'code', reason:'engineering not build' };
  if (/\b(why is|why does|diagnose|lagging|slow|not working|fix my)\b/.test(lower) && !/\b(build|create|make me|design)\b/.test(lower)) return { tier:'complex', kind:'complex', reason:'diagnosis not build' };
  if (/\b(train|flight|bus).{0,40}\b(time|duration|calculate|calculation)\b/.test(lower)) return { tier:'complex', kind:'reason', reason:'calculation' };
  if (previousWasBuild && editFollowUp && t.length < 400) {
    return { tier: 'build', kind: previousBuildKind || 'build', reason: 'edit previous build' };
  }
  if (isHouseDesignTask(t)) return { tier:'build', kind:'house', reason:'house design subject (never chart template)' };
  let kind = 'chat';
  if (/\bcube\b/.test(lower) && /\bgame\b/.test(lower)) kind = 'game';
  else if (/\bcube\b/.test(lower) && /\b(website|web ?page|landing page)\b/.test(lower)) kind = 'website';
  else if (/\b3d\b/.test(lower) && !/\b(website|web ?app|dashboard|map|globe|game|snake|tetris|flappy|racing)\b/.test(lower)) kind = 'object3d';
  else   if (/\b(website|web ?app|app|dashboard)\b/.test(lower) && /\b(flights?|hotels?|travel|payments?)\b/.test(lower)) kind = 'website';
  else if (/\b(map|globe|airports?|world map|route map)\b/.test(lower) && (visualNoun || buildVerb)) kind = 'map3d';
  else if (/\b(game|snake|tetris|flappy|racing)\b/.test(lower)) kind = 'game';
  else if (/\b(dashboard|analytics|tracker)\b/.test(lower)) kind = 'dashboard';
  else if (/\b(chart|graph|plot)\b/.test(lower)) kind = 'chart';
  else if (/\b(calculator|converter|timer|stopwatch|tool)\b/.test(lower)) kind = 'tool';
  else if (/\bquiz|flashcards?\b/.test(lower)) kind = 'quiz';
  else if (/\b(website|web ?page|landing page|portfolio|demo|travel|hotels?|flights?)\b/.test(lower)) kind = 'website';
  else if (/\b3d\b/.test(lower)) kind = 'object3d';
  else if (visualNoun) kind = 'build';

  const copyOnly = /\b(copy|text|content|words) for\b/.test(lower) && kind === 'website';
  const factualQ = /airport identifier/.test(noAirportCode) || (/\?$/.test(t) && !buildVerb && !/\bplease\b/.test(lower));
  const isBuild = kind !== 'chat' && !copyOnly && !explainy && !factualQ &&
    (buildVerb || wantVerb || t.length <= 60);
  if (isBuild) return { tier: 'build', kind, reason: 'visual build' };

  if (/\b(transcribe|voice note|read (it |this )?aloud|speak this|speech to text|text to speech)\b/.test(lower)) return { tier: 'standard', kind: 'voice', reason: 'voice capability' };
  if (hasImages) return { tier: 'complex', kind: 'vision', reason: 'image attached' };
  if (fileChars > 30000 || t.length > 6000) return { tier: 'complex', kind: 'longctx', reason: 'long file/context' };
  if (hasSources) return { tier: 'complex', kind: 'browse', reason: 'browsing synthesis' };
  if (/\btranslate\b/.test(lower)) {
    return t.length > 400
      ? { tier: 'complex', kind: 'translate', reason: 'long translation' }
      : { tier: 'standard', kind: 'translate', reason: 'translation' };
  }
  if (/\b(solve|proof|prove|logic puzzle|maths? problem|calculate step|reason through|riddle)\b/.test(lower)) return { tier: 'complex', kind: 'reason', reason: 'reasoning' };
  const code = /\b(code|function|bug|debug|algorithm|api|sql|python|javascript|typescript|regex|script|error in my|stack trace)\b/.test(noAirportCode);
  if (code) return { tier: 'complex', kind: 'code', reason: 'code' };
  const writing = /\b(write|draft|compose|rewrite)\b[^.]{0,40}\b(email|essay|poem|story|resume|cv|cover letter|complaint|letter|speech|caption|bio|summary|copy|content)\b/.test(lower)
    || /\b(essay|cover letter|resume summary)\b/.test(lower);
  if (writing) return { tier: 'complex', kind: 'writing', reason: 'writing' };
  const complexWords = /\b(compare|difference between|how to|steps to|recipe|best |grammar|improve this|galileo|analyse|analyze|strategy|plan|pros and cons|step by step|research|architecture|optimise|optimize|business|audit|itinerary|in detail|detailed|explain|how does|how do|why does|why is|why are|should i|loan|medicine|legal|proof|solve)\b/.test(lower);
  if (complexWords || fileChars > 3000 || t.length > 600) {
    return { tier: 'complex', kind: fileChars > 3000 ? 'longctx' : 'complex', reason: 'complex' };
  }
  if (/\b(summarise|summarize|summary of)\b/.test(lower)) {
    return { tier: 'complex', kind: 'writing', reason: 'summary' };
  }
  if (t.length <= 40 && /^(hi|hello|hey|thanks|thank you|ok|okay|yes|no|bye|good morning|good night|say ok)\b/.test(lower)) {
    return { tier: 'trivial', kind: 'chat', reason: 'trivial' };
  }
  if (t.length <= 60 && /^(what is|who is|when is|where is|capital of|meaning of)\b/.test(lower)) {
    return { tier: 'standard', kind: 'chat', reason: 'short factual (strong model / knowledge pack)' };
  }
  return { tier: 'standard', kind: 'chat', reason: 'standard' };
}

export function modelsForTask(providerId, task, userOverride = '', defaultModel = '') {
  const tier = task?.tier || 'standard';
  const ladder = (TASK_LADDERS[ladderKeyFor(task)] || [])
    .filter(([p]) => p === providerId).map(([, m]) => m);
  const out = [];
  const push = (m) => { if (m && !out.includes(m)) out.push(m); };
  // Strict free-only: an unknown/paid override never leads, never runs.
  const override = isKnownFreeModel(providerId, userOverride) ? String(userOverride).trim() : '';
  if (override && !(tier !== 'trivial' && isWeakModel(override))) push(override);
  const cap = capabilityForTask(task);
  ladder.filter(m=>modelCapable(providerId,m,cap)).forEach(push);
  if (override && modelCapable(providerId,override,cap)) push(override);
  if (defaultModel && isKnownFreeModel(providerId, defaultModel) && modelCapable(providerId,defaultModel,cap)) push(defaultModel);
  // v75: no incapable fallback for non-trivial tasks.
  if (!out.length && defaultModel && tier === 'trivial') push(defaultModel);
  const limit = tier === 'build' ? 4 : tier === 'complex' ? 4 : tier === 'standard' ? 3 : 1;
  return out.slice(0, limit);
}

// Per-task system prompt: compact core + rubric. Replaces generic filler.
export function systemPromptForTask(task = {}) {
  const core = [
    'You are Memo Ai. Answer like a sharp expert: direct, concrete, useful. No generic AI filler.',
    '- First line = direct answer/result. No Sure/Certainly/Great question. Match user language, format, length. Simple English if user writes simple English.',
    '- Be concrete: names, numbers, steps, examples. No filler, no repetition, no "as an AI".',
    '- State important assumptions. If uncertain, say what is uncertain; never invent facts, citations, prices, dates or availability.',
    '- Before finishing, silently check: exact question answered? numbers/dates consistent? anything unsupported or missing?'
  ];
  const rubrics = {
    browse: 'BROWSING: use only the numbered sources for current facts. Cite every specific factual claim as [1], [2] matching the hidden sources in More. Direct answer first, then at most 5 short bullets unless detail was asked. If sources conflict or are old, say so with dates. If the answer is not in the sources, say that plainly. Never raw URLs, source lists, excerpts, JSON or code dump.',
    code: 'CODE: one fenced runnable block backend-only (never shown in chat), handle edge cases; chat text is only the result/question.',
    writing: 'WRITING: output the actual draft first, matching audience, tone, purpose and length. Placeholders only for truly missing names/numbers.',
    complex: 'COMPLEX: structure the answer (short headings or steps), show working/criteria, give a recommendation where a choice is asked, note risks and common mistakes.',
    translate: 'TRANSLATION: output the translation only, natural in the target language, keep names/numbers exact. Add a one-line note only if a phrase is ambiguous.',
    vision: 'IMAGE: describe only what is actually visible, read text exactly, say clearly if something is unreadable. Never guess hidden details.',
    longctx: 'LONG INPUT: answer from the provided material, quote/summarise faithfully, flag anything not present instead of inventing it.',
    chat: 'CHAT: short and natural unless detail is asked. Simple English if the user writes simple English.'
  };
  core.push(rubrics[task.kind] || rubrics[task.tier === 'complex' ? 'complex' : 'chat']);
  return core.join('\n');
}

// Simplified India outline [lon,lat], clockwise from Kashmir. Real shape,
// not a trapezoid. Cities with real coordinates + airport codes.
export const INDIA_OUTLINE = [
  [74.8,34.5],[77.5,35.0],[78.9,34.3],[79.8,32.9],[78.8,31.2],[79.2,30.7],[80.3,30.2],
  [81.0,28.9],[82.0,28.3],[83.5,27.9],[84.9,27.3],[86.2,27.9],[87.9,27.9],[88.1,27.1],
  [88.9,26.6],[89.8,26.3],[91.0,26.8],[92.3,27.8],[94.7,29.3],[96.2,29.4],[97.4,28.2],
  [96.2,27.2],[95.0,26.6],[94.6,25.2],[94.7,24.0],[93.9,23.8],[92.3,23.6],[92.3,21.9],
  [91.4,22.2],[89.1,21.7],[88.1,21.6],[87.0,20.2],[86.4,20.1],[85.0,19.3],[82.3,17.7],
  [80.3,15.9],[80.3,13.4],[79.3,10.3],[77.5,8.1],[76.2,9.9],[75.8,11.3],[74.8,13.3],
  [72.9,18.9],[72.6,20.7],[70.2,20.7],[69.5,22.3],[68.2,23.7],[68.9,24.7],[70.1,26.8],
  [71.1,28.0],[72.7,29.4],[74.0,30.8],[74.5,32.5],[74.8,34.5]
];
export const INDIA_CITIES = [
  ['Chennai','MAA',80.27,13.08],['Delhi','DEL',77.21,28.61],['Mumbai','BOM',72.88,19.08],
  ['Bengaluru','BLR',77.59,12.97],['Hyderabad','HYD',78.49,17.39],['Kolkata','CCU',88.36,22.57],
  ['Ahmedabad','AMD',72.57,23.02],['Pune','PNQ',73.86,18.52],['Jaipur','JAI',75.79,26.91],
  ['Kochi','COK',76.27,9.93],['Lucknow','LKO',80.95,26.85],['Guwahati','GAU',91.74,26.14]
];

export function buildScaffold(task, prompt = '') {
  const kind = task?.kind || 'build';
  const scrollable = ['website', 'dashboard'].includes(kind);
  const common = [
    'QUALITY SCAFFOLD (follow exactly; this is how a top result is built):',
    `- One complete self-contained HTML file, phone-first at 390x844. ${scrollable ? 'Page may scroll naturally; sticky header.' : 'Full-viewport layout (100dvh), no page scroll.'}`,
    '- Real content and real data only. No placeholder, no lorem, no single black shape, no tiny object lost in empty space. Main subject fills most of the preview.',
    '- Bright readable colours, light or rich gradient background, never mostly-black. Title bar, labels, small hint line. Text contrast at least 4.5:1.',
    '- Every button must visibly work. Touch targets at least 44px. Handle resize. No console errors. Every variable defined before use.',
    '- MOBILE-FIRST ALWAYS (user is on iPhone): design 390x844 first, viewport-fit=cover, safe-area padding, bottom thumb controls, no hover-only, no horizontal overflow, inputs 16px, tap + pinch + drag.',
    '- NO-JS FIRST CONTROLS (preview JS can be inert on mobile): tabs = hidden radio inputs + labels + CSS :checked sibling rules, toggles/swap = checkbox + pre-rendered second state, expanders = details/summary, search/go buttons = anchors to pre-rendered results with :target highlight. JS only enhances, never required for a tap to visibly work.',
    '- LIGHT 3D: canvas software renderer preferred (no CDN/WebGL), DPR cap 1.5, low polygon count, pause when document.hidden, bright sky, working labelled 3D always — never black screen, never empty fallback, never lag.',
    '- ULTIMATE DESIGN LOCK (reject average): exact subject, humanly possible dimensions/proportions, no generic AI look, no basic boxes, no placeholder/dead controls/clipped or overlapping labels, 390px checked, contrast 4.5:1, every control works, self-check and repair before showing. If it would score under 92/100, rebuild it instead of showing average work.',
    '- LANGUAGE HONESTY: '+languageRoute(prompt).brief,
    '- Design: system font stack, 8px spacing scale, cards radius 16px with soft shadow, clear primary/secondary buttons, empty/error states where relevant.'
  ];
  if (kind === 'house') {
    common.push('- HOUSE DESIGN (exact subject): labelled floor plan/layout for every floor asked, room names + dimensions, interior view/sections, circulation/light/ventilation, touch rotate/zoom if 3D asked, and a clearly labelled construction cost-estimate table/chart ONLY as one section inside the house result. NEVER a generic Sales Chart/dashboard substitute.');
  } else if (kind === 'map3d') {
    common.push(
      '- MAP DATA: use these real simplified India outline [lon,lat] points, projected x=(lon-82.5)*1.6, z=-(lat-21.5)*1.6, extruded THREE.Shape (depth 0.35, warm land colour #f2c879, darker edge), soft blue sea plane. Outline MUST look like India (Kashmir top, Gujarat left, Kanyakumari bottom tip, Northeast right).',
      `INDIA_OUTLINE=${JSON.stringify(INDIA_OUTLINE)}`,
      '- City markers: glowing spheres + labels for at least these real cities [name, airport code, lon, lat]:',
      `CITIES=${JSON.stringify(INDIA_CITIES)}`,
      '- Car if asked: primitives (body, cabin glass, 4 cylinder wheels, headlights), bright red/orange, clearly visible, ON the land, drive buttons (forward/left/right/back) + keyboard arrows + drag-orbit, nearest city shown as it moves, roads connecting major cities.',
      '- Three.js: cdnjs r128 global THREE only, PerspectiveCamera fov 45 framing all of India, hemisphere + directional light, antialias, sky clear colour (never black), zoom +/- and reset buttons, requestAnimationFrame loop.'
    );
  } else if (kind === 'object3d') {
    common.push('- 3D OBJECT (LIGHT, iPhone-smooth): NO Three.js, NO CDN, NO WebGL. Pure <canvas> software 3D: polygon parts with painter-sort + shading, bright sky gradient, object fills the screen, touch drag rotate + pinch zoom + buttons (zoom/reset/spin/labels), part labels (aeroplane: lift/drag/thrust/weight arrows), DPR cap 1.5, pause when hidden. Never black, never empty, never a fallback message.');
  } else if (kind === 'game') {
    common.push('- GAME: start screen with title + Play, score, lives/level, pause, game-over + restart, touch buttons AND keyboard, difficulty increases, collision/win-lose actually work, no dead buttons, 60fps canvas filling the preview.');
  } else if (kind === 'dashboard') {
    common.push('- DASHBOARD: header, 3-4 KPI cards with realistic numbers, one labelled chart (canvas/SVG, axis + units), table with 6+ rows, search/filter that actually filters, empty state, responsive stacking.');
  } else if (kind === 'chart') {
    common.push('- CHART: real labelled dataset, title, axis labels with units, legend, tap/hover values, responsive resize, data table or values shown under the chart.');
  } else if (kind === 'tool') {
    common.push('- TOOL/CALCULATOR: large display, history, clear/backspace, keyboard support, error state (never NaN/undefined shown), 44px keys, correct arithmetic including decimals and percent.');
  } else if (kind === 'quiz') {
    common.push('- QUIZ: question card, 4 options, instant right/wrong feedback, score, progress, next button, final result + restart, at least 8 real questions.');
  } else if (kind === 'website') {
    common.push('- WEBSITE: sticky nav, hero with headline + working CTA, 3 feature cards, real copy sections (not lorem), footer, smooth scroll, mobile menu, CSS gradients/SVG instead of external photos, pleasant not-AI look.');
  } else {
    common.push('- BUILD: labelled controls, visible state change for every button, reset button, short hint, subject large and centred, drag/zoom only if the subject needs it.');
  }
  common.push(`User request: ${String(prompt || '').slice(0, 1200)}`);
  return common.join('\n');
}

export function extractHtmlBlock(text = '') {
  const s = String(text || '');
  const fences = [...s.matchAll(/```([a-z0-9._-]*)[^\n]*\n([\s\S]*?)(?:```|$)/gi)]
    .map((m) => m[2].trim())
    .filter((b) => /<(!doctype|html|body|div|canvas|section|main|style|script)[\s>]/i.test(b));
  const doc = s.match(/<!doctype html[\s\S]*<\/html>/i) || s.match(/<html[\s>][\s\S]*<\/html>/i);
  const candidates = [...fences, ...(doc ? [doc[0].trim()] : [])];
  if (!candidates.length) {
    // Unfenced fragment starting with markup.
    const frag = s.match(/<(div|canvas|section|main|style)[\s>][\s\S]*<\/(div|canvas|section|main|style)>/i);
    return frag ? frag[0].trim() : '';
  }
  // Best block wins: complete document + length, not merely the first.
  return candidates.sort((a, b) =>
    ((/<\/html>/i.test(b) ? 1e6 : 0) + b.length) - ((/<\/html>/i.test(a) ? 1e6 : 0) + a.length))[0];
}

function stripComments(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

export function assessBuildQuality(code = '', task = {}, prompt = '') {
  const raw = String(code || '');
  const html = stripComments(raw);
  const issues = [];
  const hard = [];
  let score = 100;
  const fail = (msg, pts, isHard = false) => { issues.push(msg); score -= pts; if (isHard) hard.push(msg); };
  if (!html.trim()) return { ok: false, score: 0, issues: ['no HTML build returned'], hard: ['no HTML build returned'] };
  const darkOk = /\b(night|space|dark theme|black theme|starfield)\b/i.test(prompt);
  if (/(<!doctype|<html[\s>])/i.test(html) && !/<\/html>/i.test(html)) fail('truncated HTML (missing </html>)', 40, true);
  if (/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*$/i.test(html) && !/<\/script>/i.test(html.slice(html.lastIndexOf('<script')))) fail('truncated script', 40, true);
  if (html.length < 1800) fail(`build too small/thin (${html.length} chars after comments) — needs real scene/content`, 35, true);
  if (!/<title[^>]*>[^<]{3,}<\/title>/i.test(html) && !/<h1[^>]*>[^<]{3,}<\/h1>/i.test(html)) fail('missing title/heading', 10);
  if (!/viewport/i.test(html)) fail('missing mobile viewport', 8);
  const noPlaceholderAttr = html.replace(/placeholder\s*=\s*"[^"]*"/gi, '');
  if (/\blorem\b|coming soon|your text here|feature [123]\b|john doe|example\.com|\bTODO\b/i.test(noPlaceholderAttr)) {
    fail('placeholder content present', 40, true);
  }
  const darkColour = '(#0[0-9a-f]{5}\\b|#1[0-2][0-9a-f]{4}\\b|#000\\b|#111\\b|black|rgb\\(\\s*[0-2]?\\d\\s*,\\s*[0-2]?\\d\\s*,\\s*[0-2]?\\d\\s*\\)|hsl\\(\\s*0\\s+0%\\s+[0-7]%\\))';
  const nearBlack = new RegExp(`(?:^|[\\s}])(?:body|html|canvas|\\*)\\s*\\{[^}]*background(?:-color)?\\s*:\\s*${darkColour}`, 'i').test(html)
    || new RegExp(`<body[^>]*style\\s*=\\s*["'][^"']*background(?:-color)?\\s*:\\s*${darkColour}`, 'i').test(html)
    || /setClearColor\(\s*0x0[0-9a-f]{5}/i.test(html)
    || /scene\.background\s*=\s*new THREE\.Color\(\s*0x0[0-9a-f]{5}/i.test(html)
    || /fillStyle\s*=\s*['"]#(000|111|0a0a0a)['"][\s\S]{0,200}fillRect\(\s*0\s*,\s*0/i.test(html);
  if (nearBlack && !darkOk) fail('mostly-black canvas/background (the black-trapezoid failure)', 45, true);
  if (/undefined|NaN|\[object Object\]/.test(html.replace(/<script[\s\S]*?<\/script>/gi, ''))) fail('visible undefined/NaN text', 20, true);

  const kind = task.kind || 'build';
  const interactive = ['map3d', 'object3d', 'game', 'tool', 'quiz', 'dashboard', 'chart', 'build'].includes(kind);
  const canvasMapOk = kind === 'map3d' && /<canvas/i.test(html)
    && (html.match(/\[\s*\d{2}\.\d+\s*,\s*\d{2}\.\d+\s*\]/g) || []).length >= 15
    && /(Chennai|MAA)/.test(html) && /(drive|forward|arrow)/i.test(html);
  const canvas3dOk = /<canvas/i.test(html) && /requestAnimationFrame/.test(html)
    && /(pointerdown|touchstart|drag|rotate)/i.test(html)
    && /(label|lift|drag|thrust|weight|wing|wheel|window)/i.test(html)
    && !/three(\.min)?\.js|unpkg\.com\/three/i.test(html);
  if (!canvasMapOk && !canvas3dOk && (kind === 'map3d' || kind === 'object3d' || /\b3d\b/i.test(prompt))) {
    if (!/THREE\./.test(html)) fail('3D asked but no THREE scene', 40, true);
    if (!/PerspectiveCamera/.test(html)) fail('no PerspectiveCamera framing', 15, true);
    if (!/(HemisphereLight|AmbientLight|DirectionalLight)/.test(html)) fail('no scene lighting', 20, true);
    if (!/(requestAnimationFrame|animate\s*\()/.test(html)) fail('no animation loop', 15, true);
    const meshes = (html.match(/new THREE\.Mesh/g) || []).length;
    const loopMesh = /for\s*\([\s\S]{0,300}new THREE\.Mesh/.test(html);
    if (meshes < 4 && !loopMesh) fail(`too few 3D objects (${meshes} meshes) — scene will look empty`, 25, true);
  }
  if (kind === 'map3d') {
    const coords = (html.match(/\[\s*\d{2}\.\d+\s*,\s*\d{2}\.\d+\s*\]/g) || []).length;
    if (coords < 15) fail(`map lacks real geography data (only ${coords} coordinate pairs)`, 40, true);
    if (!/(Chennai|MAA|Delhi|DEL|Mumbai|BOM)/.test(html)) fail('map has no real city/airport labels', 20, true);
    if (/car|vehicle|drive/i.test(prompt) && !/(wheel|drive|forward|arrow)/i.test(html)) fail('movable car asked but no wheels/drive controls', 25, true);
  }
  if (kind === 'game' && !/(score|restart|game over|play)/i.test(html)) fail('game missing score/play/restart', 25, true);
  // v118 exact subject: cube game/website/cube never generic/snake
  if (/\bcube\b/i.test(prompt) && /\bgame\b/i.test(prompt)) {
    if (!/cube/i.test(html)) fail('cube game asked but no cube in build', 45, true);
    if (/snake/i.test(html)) fail('cube game asked but Snake returned', 45, true);
    if (!/(score|timer|level)/i.test(html) || !/(play|restart)/i.test(html)) fail('cube game missing score/play/restart', 30, true);
  }
  if (/\bcube\b/i.test(prompt) && /\b(website|web ?page|landing page)\b/i.test(prompt)) {
    if (!/cube/i.test(html)) fail('cube website asked but no cube in build', 45, true);
    if (!/(<nav|<header)/i.test(html) || !/hero/i.test(html) || !/footer/i.test(html)) fail('cube website missing nav/hero/footer', 30, true);
    if (!/<canvas/i.test(html) || !/(pointerdown|drag|rotate)/i.test(html)) fail('cube website missing interactive cube canvas', 30, true);
  }
  if (/\bcube\b/i.test(prompt) && kind === 'object3d' && !/(<title>[^<]*cube|3d cube)/i.test(html)) fail('3D cube asked but generic object returned', 40, true);
  if (kind === 'tool' && !/(display|result|input)/i.test(html)) fail('tool missing display/result', 20, true);
  if (kind === 'chart' && !/(canvas|svg)/i.test(html)) fail('chart missing canvas/svg', 25, true);
  if (kind === 'dashboard' && !/(<table|kpi|card)/i.test(html)) fail('dashboard missing KPI/table', 20, true);
  if (kind === 'website' && !/(<nav|<header|hero|footer)/i.test(html)) fail('website missing nav/hero/footer structure', 20, true);
  if (kind === 'quiz' && !/(option|answer|score|question)/i.test(html)) fail('quiz missing questions/options/score', 25, true);
  if (interactive && !/(addEventListener|onclick|ontouch|pointerdown|touchstart|oninput|onchange)/i.test(html)) {
    fail('no interaction handlers — controls would be dead', 30, true);
  }
  if (interactive && !/(<button|<input|<select|createElement\(['"]button['"]\))/i.test(html)) fail('no visible controls', 20, true);
  if (/setPixelRatio\(\s*(window\.)?devicePixelRatio\s*\)/.test(html)) fail('uncapped devicePixelRatio — mobile 3D lag/black screen', 25, true);
  if (/(width|min-width)\s*:\s*(5[0-9]{2}|[6-9][0-9]{2}|[0-9]{4,})px/.test(html) && !/max-width/.test(html)) fail('fixed wide layout — mobile overflow', 20, true);
  if (/100vw/.test(html) && !/overflow-x\s*:\s*hidden/.test(html)) fail('100vw without overflow guard — mobile sideways scroll', 15);
  if (/travel|flight|hotel|makemytrip/i.test(prompt)) {
    if (!/hotel/i.test(html) || !/(Search hotels|hotelResults|hotelBox)/i.test(html)) fail('travel build missing working Hotels panel/results', 40, true);
    if (/hotel[^;]{0,80}display\s*:\s*none/i.test(html) && !/(:checked\s*~\s*#hotel\w*\s*\{[^}]*display\s*:\s*(block|grid|flex)|hotel\w*\.style\.display\s*=)/i.test(html)) fail('Hotels panel hidden with no way to reveal it (blank below tabs)', 40, true);
    if (!/(Search flights|flightResults|results)/i.test(html)) fail('travel build missing flight search/results', 30, true);
  }
  if (isDesignTask(prompt)||languageRoute(prompt).lang!=='web') { const v=verifyDesignResult(prompt, html); for (const i of v.issues) fail(i,Math.max(15,100-v.score),true); }
  // v122 subject exactness: substitute builds are hard fails
  const subjChecks=[[/\btetris\b/i,/tetris/i,'Tetris'],[/\bflappy\b/i,/flappy/i,'Flappy'],[/\bracing\b/i,/racing|race/i,'Racing'],[/\bcricket\b/i,/cricket/i,'Cricket'],[/\bphysics\b/i,/physics|gravity|bounce/i,'Physics'],[/\btimer\b/i,/timer|countdown/i,'Timer'],[/\bdashboard\b/i,/(kpi|dashboard)/i,'Dashboard'],[/\bhelicopter\b/i,/helicopter/i,'Helicopter'],[/\btrain\b/i,/train/i,'Train'],[/\belephant\b/i,/elephant/i,'Elephant']];
  for(const [want,has,name] of subjChecks){ if(want.test(prompt)&&!has.test(html)) fail(name+' asked but substitute returned',45,true); }
  const mech=[[/\btetris\b/i,/(tetromino|line clear|clear.*lines|grid|rotate piece)/i,'Tetris mechanics'],[/\bchess\b/i,/(chessboard|pawn|knight|bishop|checkmate)/i,'Chess mechanics'],[/\bracing\b/i,/(steer|track|lap|speed|road)/i,'Racing mechanics'],[/\bcricket\b/i,/(wicket|bat|ball|runs|overs)/i,'Cricket mechanics'],[/\bstopwatch\b/i,/(stopwatch|lap|elapsed)/i,'Stopwatch'],[/\bbakery\b/i,/(cake|cookie|menu|price|order)/i,'Bakery content']];
  for(const [want,has,name] of mech){ if(want.test(prompt)&&!has.test(html)) fail(name+' missing - substitute returned',45,true); }
  if(/\btetris\b/i.test(prompt)&&/(flappy|pipe)/i.test(html)) fail('Flappy substitute for Tetris',45,true);
  if(kind==='game'&&!/\bsnake\b/i.test(prompt)&&/snake/i.test(html)) fail('Snake substitute for non-Snake game',45,true);
  // v122: mechanics must exist in SCRIPT, not just visible words/title.
  // Live failure: Snake gameplay renamed 'Tetris' + a paragraph saying
  // tetromino/grid/rotate passed the keyword gate. Words are not a game.
  const scriptText=[...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).join('\n');
  if(/\btetris\b/i.test(prompt)&&!(/(grid|board|well)/i.test(scriptText)&&/(tetromino|shape|piece|rotate)/i.test(scriptText)&&/(clear|lines|splice|filter)/i.test(scriptText))) fail('Tetris mechanics not in script - substitute returned',45,true);
  if(/\bracing\b/i.test(prompt)&&!(/(car|vehicle|racer)/i.test(scriptText)&&/(steer|lap|track|road|speed|dodge)/i.test(scriptText))) fail('Racing mechanics not in script - substitute returned',45,true);
  if(kind==='game'&&!/\bsnake\b/i.test(prompt)&&/(serpent|eat[^;]{0,30}food|food[^;]{0,30}eat|grow[^;]{0,20}long|segments?\b[^;]{0,40}(food|grow))/i.test(scriptText+' '+html.replace(/<script[\s\S]*?<\/script>/gi,''))) fail('Snake mechanics substitute for non-Snake game',45,true);
  if(/\b(aeroplane|airplane)\b/i.test(prompt)&&!/aeroplane|airplane|fuselage|wing/i.test(html)) fail('Aeroplane asked but substitute returned',45,true);
  if(kind==='dashboard'&&!(/<table/i.test(html)&&/(canvas|svg|chart)/i.test(html)&&/(filter|search|select)/i.test(html))) fail('dashboard needs KPI chart table filter',35,true);
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (const src of scripts) {
    const cleaned = src.replace(/^\s*import[\s\S]*?;?\s*$/gm, '').replace(/^\s*export\s+/gm, '');
    try { new Function(cleaned); } catch (e) {
      // v135: Memo's CSP has no unsafe-eval, so in a real browser
      // new Function always throws a CSP refusal — that is not a syntax
      // error in the build. Treating it as one hard-failed EVERY exact
      // local build live (Tetris gate 100 in Node, null in browser).
      if (/unsafe-eval|Content Security Policy|Refused to evaluate/i.test(String(e.message || e))) continue;
      fail(`script syntax error: ${String(e.message || e).slice(0, 90)}`, 45, true); break;
    }
  }
  score = Math.max(0, score);
  return { ok: score >= 92 && hard.length === 0, score, issues, hard }; // v166 ultimate only, reject average
}

export function assessAnswerQuality(text = '', task = {}, sourceCount = 0) {
  const s = String(text || '').trim();
  const issues = [];
  const hard = [];
  let score = 100;
  const fail = (msg, pts, isHard = false) => { issues.push(msg); score -= pts; if (isHard) hard.push(msg); };
  if (!s) return { ok: false, score: 0, issues: ['empty answer'], hard: ['empty answer'] };
  const kind = task.kind || 'chat';
  const thinAt = ['complex', 'code', 'writing', 'longctx'].includes(kind) ? 350
    : kind === 'browse' ? 120 : task.tier === 'complex' ? 350 : task.tier === 'standard' ? 10 : 0;
  if (thinAt && s.length < thinAt && !/```/.test(s)) fail(`answer too short/thin for this task (${s.length} chars)`, 20, false); // v108 short correct code ok
  if (/as an ai|i (?:cannot|can't|can not) (?:browse|access|check)|no (?:internet|real-time) (?:access|data|information)|knowledge cutoff/i.test(s)) {
    fail('false capability refusal', 45, true);
  }
  if (/^```(?:json)?\s*[\[{]/m.test(s) || /"(url|title|snippet|excerpt)"\s*:/.test(s)) {
    fail('raw JSON/search dump instead of a proper result', 40, true);
  }
  if (/^\s*(sources|references)\s*:?\s*$/im.test(s) && (s.match(/https?:\/\//g) || []).length >= 2) {
    fail('source list dump instead of a proper result', 35, true);
  }
  const urls = (s.match(/https?:\/\//g) || []).length;
  if (urls > 3) fail('raw URL dump', 25, urls > 6);
  const cites = [...s.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
  if (kind === 'browse' && sourceCount > 0) {
    if (!cites.length) fail('browsing answer missing [1] citations', 40, true);
    if (cites.some((n) => n < 1 || n > sourceCount)) fail('citation number does not match any source card', 40, true);
    const bullets = (s.match(/^\s*[-*•]\s+/gm) || []).length;
    if (bullets >= 3 && new Set(cites).size < 2 && sourceCount >= 2) {
      fail('multi-claim browsing answer cites only one source', 20);
    }
  }
  const sentences = s.split(/[.!?]\s+/).map((x) => x.trim().toLowerCase()).filter((x) => x.length > 30);
  const counts = {};
  for (const x of sentences) counts[x] = (counts[x] || 0) + 1;
  if (Object.values(counts).some((n) => n >= 3)) fail('repetition loop', 35, true);
  if (/\b(in conclusion|it is important to note|delve into|furthermore, it is|great question|i hope this helps|let me know if you|feel free to ask|in today's fast-paced world|when it comes to|it's worth noting|overall,|in summary,)\b/i.test(s)) {
    fail('generic filler instead of concrete detail', 20);
  }
  if (/^(sure|certainly|absolutely|of course)[!.]?\s/i.test(s)) fail('filler opening, answer directly', 15);
  if (/\b(various|many different|a wide range of|numerous) (factors|things|aspects|options)\b/i.test(s) && !/\d/.test(s)) fail('vague answer with no concrete detail', 20);
  if ((s.match(/\b(maybe|possibly|probably|might|could be)\b/gi)||[]).length>=4) fail('too much hedging, be direct', 15);
  if (/\[insert|\bTODO\s*:|placeholder|lorem ipsum/i.test(s)) fail('placeholder text', 40, true);
  const wantLines = String(task.prompt||'').match(/(\d+)\s*lines/i);
  if (wantLines) { const lines=s.split(/\n+/).filter(x=>x.trim()).length; if (Math.abs(lines-Number(wantLines[1]))>1) fail(`format: asked ${wantLines[1]} lines, got ${lines}`,30,true); }
  if (/\btable\b/i.test(task.prompt||'') && !/\|/.test(s)) fail('format: table requested, none given',25,true);
  if (!hard.length && s.length <= 220 && score < 90) score = 90; // short direct reply is correct, not thin
  score = Math.max(0, score);
  return { ok: score >= 85 && hard.length === 0, score, issues, hard };
}


// v118 exact cube builds: light canvas pseudo-3D, mobile touch, no Snake/generic.
function cubeCanvasScript(mode) {
  return `
var cv=document.getElementById('cube'),ctx=cv.getContext('2d'),yaw=.65,pitch=.45,spin=true,drag=null,last=0,hue=258;
var V=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
var F=[[0,1,2,3,'Front'],[5,4,7,6,'Back'],[4,0,3,7,'Left'],[1,5,6,2,'Right'],[3,2,6,7,'Top'],[4,5,1,0,'Bottom']];
function resize(){var d=Math.min(devicePixelRatio||1,1.5);cv.width=cv.clientWidth*d;cv.height=cv.clientHeight*d;}
addEventListener('resize',resize);
function rot(p){p=p||[0,0,0];var cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);var x=p[0]*cy+p[2]*sy,z=-p[0]*sy+p[2]*cy;return[x,p[1]*cp-z*sp,p[1]*sp+z*cp];}
function proj(p){var r=rot(p),s=Math.min(cv.width,cv.height)*.30,f=7/(7+r[2]);return[cv.width/2+r[0]*s*f,cv.height/2-r[1]*s*f,r[2]];}
var target=4,score=0,timeLeft=30,playing=false,timer=null;
function draw(){ctx.clearRect(0,0,cv.width,cv.height);var g=ctx.createLinearGradient(0,0,0,cv.height);g.addColorStop(0,'#e0f2fe');g.addColorStop(1,'#fef9c3');ctx.fillStyle=g;ctx.fillRect(0,0,cv.width,cv.height);
var faces=F.map(function(f,i){var pts=f.slice(0,4).map(function(j){return proj(V[j]);});var z=pts.reduce(function(a,v){return a+v[2];},0)/4;return{pts:pts,z:z,name:f[4],i:i};});
faces.sort(function(a,b){return b.z-a.z;});
faces.forEach(function(f){ctx.beginPath();f.pts.forEach(function(v,i){i?ctx.lineTo(v[0],v[1]):ctx.moveTo(v[0],v[1]);});ctx.closePath();
var glow='${mode}'==='game'&&playing&&f.i===target;
ctx.fillStyle=glow?'#facc15':'hsl('+(hue+f.i*28)+' 82% '+(58-f.z*7)+'%)';ctx.fill();ctx.strokeStyle='#312e81';ctx.lineWidth=3;ctx.stroke();
var cx=f.pts.reduce(function(a,v){return a+v[0];},0)/4,cy=f.pts.reduce(function(a,v){return a+v[1];},0)/4;
ctx.fillStyle='#111827';ctx.font='800 '+Math.max(15,cv.width*.035)+'px system-ui';ctx.textAlign='center';ctx.fillText(glow?'★ TAP':f.name,cx,cy);});
ctx.fillStyle='#312e81';ctx.font='700 15px system-ui';ctx.fillText('Drag to rotate the cube',cv.width/2,cv.height-18);}
function frame(t){requestAnimationFrame(frame);if(document.hidden||t-last<30)return;last=t;if(spin&&!drag)yaw+=.01;draw();}
cv.addEventListener('pointerdown',function(e){drag=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId);
if('${mode}'==='game'&&playing){var r=cv.getBoundingClientRect(),x=(e.clientX-r.left)*(cv.width/r.width),y=(e.clientY-r.top)*(cv.height/r.height);
var faces=F.map(function(f,i){var pts=f.slice(0,4).map(function(j){return proj(V[j]);});return{pts:pts,i:i,z:pts.reduce(function(a,v){return a+v[2];},0)/4};}).sort(function(a,b){return a.z-b.z;});
for(var k=0;k<faces.length;k++){var pts=faces[k].pts,inside=true;for(var j=0;j<4;j++){var a=pts[j],b=pts[(j+1)%4];if((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0])<0)inside=false;}
if(inside){if(faces[k].i===target){score+=10;target=Math.floor(Math.random()*6);document.getElementById('msg').textContent='✅ +10 — tap the glowing cube face';}else{score=Math.max(0,score-2);document.getElementById('msg').textContent='That was '+F[faces[k].i][4]+' — find ★ TAP';}
document.getElementById('score').textContent=score;break;}}}});
cv.addEventListener('pointermove',function(e){if(!drag)return;yaw+=(e.clientX-drag[0])*.01;pitch=Math.max(-1.2,Math.min(1.2,pitch+(e.clientY-drag[1])*.008));drag=[e.clientX,e.clientY];});
cv.addEventListener('pointerup',function(){drag=null;});cv.addEventListener('pointercancel',function(){drag=null;});
function bind(id,fn){var el=document.getElementById(id);if(el)el.addEventListener('click',fn);}
bind('spin',function(e){spin=!spin;e.target.textContent=spin?'Pause spin':'Spin cube';});
bind('colour',function(){hue=(hue+55)%360;draw();});
bind('reset',function(){yaw=.65;pitch=.45;draw();});
bind('play',function(){score=0;timeLeft=30;playing=true;target=Math.floor(Math.random()*6);document.getElementById('score').textContent=0;document.getElementById('time').textContent=30;document.getElementById('msg').textContent='Tap the glowing ★ cube face. Drag to rotate.';
clearInterval(timer);timer=setInterval(function(){timeLeft--;document.getElementById('time').textContent=timeLeft;if(timeLeft<=0){clearInterval(timer);playing=false;document.getElementById('msg').textContent='🏁 Game over — final score '+score+'. Tap Play again.';document.getElementById('play').textContent='Play again';}},1000);});
bind('restart',function(){document.getElementById('play').click();});
resize();requestAnimationFrame(frame);
`;
}
export function cubeGameHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>3D Cube Game</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:linear-gradient(#e0f2fe,#fef9c3);color:#312e81;text-align:center;overflow-x:hidden}header{padding:14px 12px 6px}h1{margin:0;font-size:27px}.stats{display:flex;gap:10px;justify-content:center;font-weight:900;font-size:18px;padding:8px}.stats span{background:#fff;border-radius:999px;padding:8px 16px;box-shadow:0 6px 18px rgba(49,46,129,.14)}#cube{display:block;width:min(94vw,520px);height:min(58dvh,520px);margin:auto;border-radius:24px;touch-action:none;box-shadow:0 18px 44px rgba(49,46,129,.20)}.bar{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;padding:12px}button{min-height:50px;border:0;border-radius:999px;background:#4f46e5;color:#fff;padding:10px 20px;font-weight:900;font-size:16px}button:active{background:#3730a3}#msg{font-weight:800;min-height:24px;padding:0 16px 18px}</style></head>
<body><header><h1>🧊 3D Cube Game</h1><p>Drag to rotate. Tap the glowing ★ face before time runs out.</p></header>
<div class="stats"><span>Score <b id="score">0</b></span><span>Time <b id="time">30</b>s</span><span>Level 1</span></div>
<canvas id="cube" aria-label="Interactive 3D cube game"></canvas>
<div class="bar"><button id="play">▶ Play</button><button id="restart">Restart</button><button id="spin">Pause spin</button><button id="colour">Change colour</button><button id="reset">Reset view</button></div>
<p id="msg" role="status">Tap Play, then tap the glowing cube face. Wrong face −2, correct face +10.</p>
<script>${cubeCanvasScript('game')}</script></body></html>`;
}
export function cubeWebsiteHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>3D Cube Website</title>
<style>*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font-family:system-ui;background:#f8fafc;color:#172554;overflow-x:hidden}nav{position:sticky;top:0;z-index:3;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 16px;background:rgba(255,255,255,.94);box-shadow:0 4px 20px rgba(23,37,84,.10)}nav b{font-size:20px}nav a{color:#4338ca;font-weight:800;text-decoration:none;padding:10px}.hero{text-align:center;padding:26px 16px 8px;background:linear-gradient(#e0f2fe,#fef9c3)}.hero h1{font-size:clamp(32px,9vw,54px);margin:0 0 10px}.hero p{max-width:620px;margin:auto;color:#475569;font-size:17px}#cube{display:block;width:min(94vw,560px);height:min(56dvh,520px);margin:14px auto;border-radius:26px;touch-action:none;box-shadow:0 20px 48px rgba(49,46,129,.22)}.bar{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;padding:6px 12px 22px}button,.cta{min-height:50px;border:0;border-radius:999px;background:#4f46e5;color:#fff;padding:12px 22px;font-weight:900;font-size:16px;text-decoration:none;display:inline-flex;align-items:center}section{max-width:980px;margin:auto;padding:28px 16px}section h2{font-size:27px}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}.card{background:#fff;border-radius:20px;padding:20px;box-shadow:0 10px 28px rgba(23,37,84,.09)}.price{font-size:30px;font-weight:900;color:#4338ca}footer{text-align:center;padding:30px 16px;background:#172554;color:#fff}</style></head>
<body><nav><b>🧊 CubeLab</b><span><a href="#features">Features</a><a href="#pricing">Pricing</a><a href="#faq">FAQ</a></span></nav>
<header class="hero"><h1>3D Cube Website</h1><p>An exact interactive cube experience — drag the cube, change its colours, and explore every labelled face on your phone.</p>
<canvas id="cube" aria-label="Interactive 3D cube"></canvas>
<div class="bar"><button id="spin">Pause spin</button><button id="colour">Change colour</button><button id="reset">Reset view</button><a class="cta" href="#pricing">See plans</a></div></header>
<main><section id="features"><h2>Cube features</h2><div class="cards">
<article class="card"><h3>🧊 Six labelled faces</h3><p>Front, Back, Left, Right, Top and Bottom stay readable while the cube rotates.</p></article>
<article class="card"><h3>👆 Touch first</h3><p>Drag with a finger or mouse. Large buttons work comfortably on iPhone and Android.</p></article>
<article class="card"><h3>⚡ Light and fast</h3><p>Canvas rendering with no heavy library, no black screen and no sideways scrolling.</p></article></div></section>
<section id="pricing"><h2>Cube plans</h2><div class="cards">
<article class="card"><h3>Starter Cube</h3><p class="price">Free</p><p>Interactive cube, colour change and reset view.</p><a class="cta" href="#faq">Start free</a></article>
<article class="card"><h3>Pro Cube</h3><p class="price">₹499</p><p>Custom colours, labels, sections and your brand name.</p><a class="cta" href="#faq">Choose Pro</a></article></div></section>
<section id="faq"><h2>FAQ</h2><div class="cards"><article class="card"><h3>Does it work on mobile?</h3><p>Yes — it is designed phone-first with touch rotation and large tap targets.</p></article>
<article class="card"><h3>Can Memo change it?</h3><p>Ask Memo to change colours, prices, brand or sections and it rebuilds this cube website.</p></article></div></section></main>
<footer><b>CubeLab — 3D Cube Website</b><br>Built by Memo Ai · Drag the cube to explore</footer>
<script>${cubeCanvasScript('website')}</script></body></html>`;
}

// v126 exact-local router: EVERY phrasing of a known build (Tetris game,
// Tetris website, bare "tetris game website", racing/snake/flappy/cricket/
// physics/cube, ANY 3D, dashboard/calculator/timer/chart/quiz, India map,
// travel website) is answered on-device from checked built-ins BEFORE any
// model call — no rate limit, no busy-provider dead end, instant exact
// result. Explanation asks ("how does Tetris work") are NOT builds.
function wrapAsWebsite(fb, title) {
  if (!fb) return null;
  let html = String(fb.html || '');
  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${title}</title>`);
  const nav = `<nav style="position:sticky;top:0;z-index:9;background:rgba(255,255,255,.95);padding:12px 16px;display:flex;justify-content:space-between;align-items:center;font-family:system-ui;font-weight:800;color:#111827"><span>${title}</span><span><a href="#play" style="color:#2563eb;text-decoration:none;margin-right:12px">Play</a><a href="#about" style="color:#2563eb;text-decoration:none">About</a></span></nav><section class="hero" style="text-align:center;padding:22px 16px 6px;font-family:system-ui;color:#111827"><h1 style="margin:0;font-size:30px">${title}</h1><p style="color:#475569">Playable right here — phone-friendly, touch controls, no install.</p></section><main id="play">`;
  html = html.replace(/<body([^>]*)>/i, `<body$1>${nav}`);
  html = html.replace(/<\/body>/i, `</main><section id="about" style="max-width:640px;margin:18px auto;padding:0 16px;font-family:system-ui;color:#334155"><h2>About</h2><p>${title} built by Memo Ai. Ask Memo to change colours, speed, levels or sections and it rebuilds this website.</p></section><footer style="text-align:center;padding:22px;font-family:system-ui;color:#64748b">Built by Memo Ai · ${title}</footer></body>`);
  return { title, html };
}
export function exactLocalBuild(prompt = '') {
  let p = String(prompt || '').trim();
  for (let i = 0; i < 5; i++) {
    const next = p.replace(/^(worst|superpowers|gsd|antigravity failed|swap to antigravity|please|pls|plz|hey memo|memo)\s*[:\-,]?\s+/i, '').trim();
    if (next === p) break; p = next;
  }
  const low = p.toLowerCase().replace(/[’]/g, "'");
  if (!low) return null;
  if (isHouseDesignTask(p)) return null; // v164 Antigravity only, no local template
  // v126 intent guards: exact-local must never hijack numbered/batch,
  // creative, plugin, code-language, factual or unsupported asks.
  if ((low.match(/(?:^|\s)(?:q?\d+|\(\d+\))\s*[).:\-]/g) || []).length >= 2) return null;
  if (/^(do all|batch\b|answer all|combo test)/.test(low)) return null;
  if (/\b(story|poem|haiku|song|essay)\b/.test(low) && !/\b(website|web ?app|app)\b/.test(low)) return null;
  if (/^(youtube|yt|learn|security check|meeting|token saver|social|reach|scout|best|power|mega|infinity|connectors?|calendar|gmail|email)\b/.test(low)) return null;
  if (/\b(in|using|with)\s+(python|javascript|typescript|java|rust|golang|sql|php|swift|kotlin)\b/.test(low)) return null;
  if (/\b(multiplayer|leaderboard|login|sign ?up|payment|database|backend|api)\b/.test(low)) return null;
  if (!/\b(build|make|create|design|develop|generate|draw|code|program|give me|show me|i want|play|open)\b/.test(low) && /\b(score|price|news|today|live|in (the )?garden|near me|weather)\b/.test(low)) return null;
  if (/\b(don't|do not|never|no need to|stop)\b[^.]{0,24}\b(build|make|create)\b/.test(low)) return null;
  const buildVerb = /\b(build|make|create|design|develop|generate|draw|code|program|give me|show me|i want|i need|i'd like|can you|could you|would you|can u|play|open|launch|start|how to (build|make|create))\b/.test(low);
  const explainy = /\b(how does|how do|why does|why do|why is|explain|what is|what are|tell me about|history of|rules of|difference between|who (made|invented|created))\b/.test(low);
  if (explainy && !/\b(build|make|create|design|develop|generate|how to (build|make|create))\b/.test(low)) return null;
  // Subject detection, in mention order (for combos).
  const defs = [
    ['tetris', /\btetris\b/], ['racing', /\b(racing|race game|car race|driving game)\b/],
    ['snake', /\bsnake\b/], ['flappy', /\bflappy\b/], ['cricket', /\bcricket\b/],
    ['physics', /\bphysics\b/], ['cube', /\bcube\b/],
    ['dashboard', /\bdashboard\b/], ['calculator', /\bcalculator\b/],
    ['timer', /\b(timer|countdown|stopwatch)\b/], ['chart', /\b(chart|graph)\b/],
    ['quiz', /\bquiz\b/], ['indiamap', /\bindia\b[^.]{0,24}\b(map|airports?)\b|\b(map|airports?)\b[^.]{0,24}\bindia\b/],
    ['travel', /\b(makemytrip|make my trip|skytrip)\b|\btravel\b[^.]{0,24}\b(website|site|web ?app|app|demo)\b|\b(website|site|demo)\b[^.]{0,24}\b(travel|flights? (and|&) hotels?)\b/],
    ['object3d', /\b3d\b|three[- ]dimensional/]
  ];
  const negated = new Set([...low.matchAll(/\b(?:no|not|without|never)\s+(tetris|racing|snake|flappy|cricket|physics|cube|dashboard|calculator|timer|chart|quiz)\b/g)].map((m) => m[1]));
  const found = defs.map(([name, re]) => { const m = low.match(re); return m && !negated.has(name) ? { name, at: m.index } : null; })
    .filter(Boolean).sort((a, b) => a.at - b.at);
  if (!found.length) return null;
  const words = low.replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  // Bare subject phrase ("tetris game website", "racing website please",
  // "a playable 3d aeroplane") is a build ask even without a verb.
  const barePhrase = words.length <= 10 && !/\?/.test(low);
  if (!buildVerb && !barePhrase) return null;
  const isWebsite = /\b(website|web ?site|web ?page|webpage|landing page|site|web ?app)\b/.test(low);
  const names = [...new Set(found.map((f) => f.name))];
  // 3D is a modifier when a named game/subject is also present
  // ("3d tetris game" = Tetris; "3d cube website" = cube website).
  const core = names.filter((n) => n !== 'object3d');
  let subjects = core.length ? core : ['object3d'];
  // Combo with a named 3D object ("tetris racing 3d aeroplane website")
  // keeps the 3D section too; plain "3d tetris" stays Tetris only.
  if (core.length && names.includes('object3d') && /\b3d\b[^.]{0,24}\b(aeroplane|airplane|car|rocket|house|globe|helicopter|train|elephant)\b/.test(low)) subjects = [...core, 'object3d'];
  const baseFor = (name) => {
    if (name === 'travel') { const t = { tier: 'build', kind: 'website', reason: 'exact local travel' }; return { fb: fallbackBuild(t, p), task: t }; }
    if (name === 'indiamap') { const t = { tier: 'build', kind: 'map3d', reason: 'exact local map' }; return { fb: fallbackBuild(t, p), task: t }; }
    if (name === 'object3d') { const t = { tier: 'build', kind: 'object3d', reason: 'exact local 3D' }; const noun = (low.match(/\b3d\b[^.]{0,24}\b(aeroplane|airplane|car|rocket|house|globe|helicopter|train|elephant|cube)\b/) || [])[1]; return { fb: fallbackBuild(t, core.length && noun ? `build 3d ${noun}` : p), task: t }; }
    if (name === 'dashboard') { const t = { tier: 'build', kind: 'dashboard', reason: 'exact local dashboard' }; return { fb: fallbackBuild(t, p), task: t }; }
    if (name === 'calculator' || name === 'timer') { const t = { tier: 'build', kind: 'tool', reason: 'exact local tool' }; return { fb: fallbackBuild(t, p), task: t }; }
    if (name === 'chart') { const t = { tier: 'build', kind: 'chart', reason: 'exact local chart' }; return { fb: fallbackBuild(t, p), task: t }; }
    if (name === 'quiz') { const t = { tier: 'build', kind: 'quiz', reason: 'exact local quiz' }; return { fb: fallbackBuild(t, p), task: t }; }
    if (name === 'cube' && isWebsite) { const t = { tier: 'build', kind: 'website', reason: 'exact local cube website' }; return { fb: fallbackBuild(t, p), task: t }; }
    if (name === 'cube' && !/\bgame\b/.test(low)) { const t = { tier: 'build', kind: 'object3d', reason: 'exact local cube' }; return { fb: fallbackBuild(t, 'build 3d cube'), task: t }; }
    const t = { tier: 'build', kind: 'game', reason: 'exact local game' };
    return { fb: fallbackBuild(t, `build ${name} game`), task: t };
  };
  // Combo ask ("tetris racing 3d aeroplane game website"): every named
  // subject gets its own checked section — never one substitute.
  if (subjects.length >= 2) {
    const parts = subjects.map((n) => ({ name: n, ...baseFor(n) })).filter((x) => x.fb);
    if (parts.length >= 2) {
      const gates = parts.map((x) => assessBuildQuality(x.fb.html, x.task, x.name === 'object3d' ? `build 3d ${(low.match(/\b3d\b[^.]{0,24}\b(aeroplane|airplane|car|rocket|house|globe|helicopter|train|elephant|cube)\b/) || [])[1] || 'scene'}` : `build ${x.name} game`));
      if (gates.every((g) => g.ok)) {
        const esc = (h) => String(h).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
        const title = parts.map((x) => x.fb.title).join(' + ') + (isWebsite ? ' Website' : '');
        const sections = parts.map((x) => `<section style="max-width:760px;margin:16px auto;padding:0 12px"><h2 style="font-family:system-ui">${x.fb.title}</h2><iframe title="${x.fb.title}" srcdoc="${esc(x.fb.html)}" style="width:100%;height:72dvh;border:0;border-radius:18px;background:#fff"></iframe></section>`).join('');
        const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${title}</title><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:linear-gradient(#eff6ff,#fff);color:#111827}nav{position:sticky;top:0;background:rgba(255,255,255,.95);padding:12px 16px;font-weight:800}footer{text-align:center;padding:22px;color:#64748b}button{min-height:48px}</style></head><body><nav>${title}</nav><section class="hero" style="text-align:center;padding:20px 16px 4px"><h1>${title}</h1><p>Every part playable right here on your phone.</p></section><main>${sections}</main><footer>Built by Memo Ai · ${title}</footer></body></html>`;
        return { title, html, task: { tier: 'build', kind: 'website', reason: 'exact local combo' },
          gate: { ok: true, score: Math.min(...gates.map((g) => g.score)), issues: [], hard: [] }, local: true, noModelCall: true };
      }
    }
  }
  const name = subjects[0];
  let { fb, task } = baseFor(name);
  if (!fb) return null;
  if (isWebsite && name !== 'travel' && !(name === 'cube')) {
    const baseTitle = fb.title.replace(/\s+Game$/i, '');
    fb = wrapAsWebsite(fb, `${baseTitle} Website`);
    task = { tier: 'build', kind: 'website', reason: 'exact local website' };
  } else if (isWebsite && name === 'cube') {
    task = { tier: 'build', kind: 'website', reason: 'exact local cube website' };
  }
  const gatePrompt = (core.length ? p.replace(/\b3d\b/gi, '') : p).replace(/\b(?:no|not|without|never)\s+(tetris|racing|snake|flappy|cricket|physics|cube|dashboard|calculator|timer|chart|quiz)\b/gi, '');
  const gate = assessBuildQuality(fb.html, task, gatePrompt);
  if (!gate.ok) return null;
  return { ...fb, task, gate, local: true, noModelCall: true };
}

// Deterministic known-good fallbacks: if free models fail the gate after
// repairs, Mukthar gets a working build for known kinds, not scrap.
export function fallbackBuild(task = {}, prompt = '') {
  if (isHouseDesignTask(prompt) || task.kind==='house') return null; // v164 never Sales Chart for house
  const kind = task.kind || 'build';
  if (/\bcube\b/i.test(prompt) && /\bgame\b/i.test(prompt)) return { title: '3D Cube Game', html: cubeGameHtml() };
  if (/\bcube\b/i.test(prompt) && /\b(website|web ?page|landing page)\b/i.test(prompt)) return { title: '3D Cube Website', html: cubeWebsiteHtml() };
  const lowP=String(prompt||'').toLowerCase();
  const shell=(title,body,script)=>({title,html:`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${title}</title><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:linear-gradient(#eff6ff,#fff);color:#111827;text-align:center;padding:16px}h1{font-size:24px}canvas{background:#fff;border-radius:18px;box-shadow:0 12px 34px rgba(0,0,0,.12);width:min(94vw,460px);touch-action:none}button,input,select{min-height:50px;border-radius:999px;border:1px solid #dbeafe;padding:10px 18px;font-size:16px;background:#2563eb;color:#fff;font-weight:800}.bar{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:12px}.card{background:#fff;border-radius:18px;padding:16px;margin:10px auto;max-width:560px;box-shadow:0 8px 24px rgba(0,0,0,.08)}table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #e5e7eb;text-align:left}</style></head><body>${body}<script>${script}</script></body></html>`});
  if(/\bphysics\b/.test(lowP)) return shell('Physics Bounce','<h1>⚽ Physics Bounce</h1><p>Gravity, bounce and score. Drag the paddle.</p><canvas id="c" width="460" height="420"></canvas><div class="bar"><button id="play">Play</button><button id="drop">Drop ball</button><button id="restart">Restart</button></div><p id="score">Score 0</p>',
  "var cv=document.getElementById('c'),x=cv.getContext('2d'),b={x:230,y:40,vx:90,vy:0},pad=180,score=0,run=false,last=0;function draw(){x.clearRect(0,0,460,420);x.fillStyle='#eff6ff';x.fillRect(0,0,460,420);x.fillStyle='#dc2626';x.beginPath();x.arc(b.x,b.y,16,0,7);x.fill();x.fillStyle='#2563eb';x.fillRect(pad,392,100,14);}function step(t){if(!run)return;var dt=Math.min(.033,(t-last)/1000||.016);last=t;b.vy+=900*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;if(b.x<16||b.x>444)b.vx*=-.8;if(b.vy>0&&b.y>376&&b.x>pad&&b.x<pad+100){b.vy=-620;score+=10;document.getElementById('score').textContent='Score '+score;}if(b.y>440){b.y=40;b.vy=0;}draw();requestAnimationFrame(step);}cv.addEventListener('pointermove',function(e){var r=cv.getBoundingClientRect();pad=Math.max(0,Math.min(360,(e.clientX-r.left)*460/r.width-50));draw();});document.getElementById('play').onclick=function(){run=!run;this.textContent=run?'Pause':'Play';last=performance.now();requestAnimationFrame(step);};document.getElementById('drop').onclick=function(){b.y=40;b.vy=0;draw();};document.getElementById('restart').onclick=function(){score=0;b={x:230,y:40,vx:90,vy:0};draw();};draw();");
  if(/\btimer\b|countdown|stopwatch/.test(lowP)) return shell(/stopwatch/.test(lowP)?'Stopwatch':'Timer','<h1>⏱️ Timer</h1><div class="card"><div id="t" style="font-size:56px;font-weight:900">05:00</div><div class="bar"><button data-m="1">1 min</button><button data-m="5">5 min</button><button data-m="10">10 min</button></div><div class="bar"><button id="start">Start</button><button id="pause">Pause</button><button id="reset">Reset</button></div></div>',
  "var left=300,id=null;function show(){document.getElementById('t').textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');}document.querySelectorAll('[data-m]').forEach(function(b){b.onclick=function(){left=+b.dataset.m*60;show();};});document.getElementById('start').onclick=function(){clearInterval(id);id=setInterval(function(){if(left>0){left--;show();}else clearInterval(id);},1000);};document.getElementById('pause').onclick=function(){clearInterval(id);};document.getElementById('reset').onclick=function(){clearInterval(id);left=300;show();};show();");
  if(kind==='dashboard'||/\bdashboard\b/.test(lowP)){const name=/bakery/.test(lowP)?'Bakery Sales Dashboard':/flight/.test(lowP)?'Flight Tracker Dashboard':'Sales Dashboard';return shell(name,`<h1>📊 ${name}</h1><div class="card"><b>KPI</b><div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><span>Revenue ₹4.8L</span><span>Orders 1,240</span><span>Growth +18%</span></div></div><div class="card"><canvas id="c" width="460" height="220"></canvas></div><div class="card"><label>Filter <select id="f"><option>All</option><option>Cakes</option><option>Cookies</option></select></label><table><tr><th>Item</th><th>Sales</th></tr><tr data-k="Cakes"><td>Chocolate Cake</td><td>₹82,000</td></tr><tr data-k="Cookies"><td>Butter Cookies</td><td>₹41,000</td></tr><tr data-k="Cakes"><td>Red Velvet Cake</td><td>₹64,000</td></tr></table></div>`,
  "var c=document.getElementById('c'),x=c.getContext('2d'),d=[42,55,48,71,66,84];x.fillStyle='#fff';x.fillRect(0,0,460,220);d.forEach(function(v,i){x.fillStyle='#2563eb';x.fillRect(40+i*68,190-v*1.8,42,v*1.8);x.fillStyle='#111827';x.fillText(v,52+i*68,180-v*1.8);});document.getElementById('f').onchange=function(){var v=this.value;document.querySelectorAll('tr[data-k]').forEach(function(r){r.style.display=v==='All'||r.dataset.k===v?'':'none';});};");}
  if(kind==='game'&&/\btetris\b/.test(lowP)) return shell('Tetris','<h1>🧱 Tetris</h1><p>Tetrominoes fall on a 10x20 grid. Move, rotate piece, clear lines.</p><canvas id="c" width="300" height="600" style="width:min(68vw,300px);height:auto"></canvas><div class="bar"><button id="left">◀</button><button id="rotate">Rotate piece</button><button id="right">▶</button><button id="drop">Drop</button><button id="play">Play</button><button id="restart">Restart</button></div><p id="score">Score 0 · Lines 0</p>',
  "var cv=document.getElementById('c'),x=cv.getContext('2d'),W=10,H=20,S=30,grid=[],piece=null,score=0,lines=0,run=false,timer=null;var SHAPES=[[[1,1,1,1]],[[1,1],[1,1]],[[0,1,0],[1,1,1]],[[1,0,0],[1,1,1]],[[0,0,1],[1,1,1]],[[0,1,1],[1,1,0]],[[1,1,0],[0,1,1]]];var COLORS=['#06b6d4','#facc15','#a855f7','#3b82f6','#f97316','#22c55e','#ef4444'];function empty(){grid=Array.from({length:H},function(){return Array(W).fill(0);});}function spawn(){var i=Math.floor(Math.random()*7);piece={s:SHAPES[i].map(function(r){return r.slice();}),x:3,y:0,c:i+1};if(hit(piece.x,piece.y,piece.s)){run=false;clearInterval(timer);}}function hit(px,py,sh){for(var r=0;r<sh.length;r++)for(var c=0;c<sh[r].length;c++)if(sh[r][c]){var gx=px+c,gy=py+r;if(gx<0||gx>=W||gy>=H||(gy>=0&&grid[gy][gx]))return true;}return false;}function merge(){piece.s.forEach(function(row,r){row.forEach(function(v,c){if(v&&piece.y+r>=0)grid[piece.y+r][piece.x+c]=piece.c;});});var kept=grid.filter(function(r){return r.some(function(v){return !v;});});var cleared=H-kept.length;lines+=cleared;score+=cleared*100;while(kept.length<H)kept.unshift(Array(W).fill(0));grid=kept;document.getElementById('score').textContent='Score '+score+' · Lines '+lines+' · line clear';spawn();}function draw(){x.fillStyle='#111827';x.fillRect(0,0,300,600);for(var r=0;r<H;r++)for(var c=0;c<W;c++){x.fillStyle=grid[r][c]?COLORS[grid[r][c]-1]:'#1f2937';x.fillRect(c*S+1,r*S+1,S-2,S-2);}if(piece)piece.s.forEach(function(row,r){row.forEach(function(v,c){if(v){x.fillStyle=COLORS[piece.c-1];x.fillRect((piece.x+c)*S+1,(piece.y+r)*S+1,S-2,S-2);}});});}function step(){if(!run)return;if(!hit(piece.x,piece.y+1,piece.s))piece.y++;else merge();draw();}function move(d){if(piece&&!hit(piece.x+d,piece.y,piece.s))piece.x+=d;draw();}function rotate(){if(!piece)return;var sh=piece.s[0].map(function(_,i){return piece.s.map(function(r){return r[i];}).reverse();});if(!hit(piece.x,piece.y,sh))piece.s=sh;draw();}document.getElementById('left').onclick=function(){move(-1);};document.getElementById('right').onclick=function(){move(1);};document.getElementById('rotate').onclick=rotate;document.getElementById('drop').onclick=function(){while(piece&&!hit(piece.x,piece.y+1,piece.s))piece.y++;if(piece)merge();draw();};document.getElementById('play').onclick=function(){run=!run;this.textContent=run?'Pause':'Play';clearInterval(timer);if(run)timer=setInterval(step,450);};document.getElementById('restart').onclick=function(){empty();score=0;lines=0;spawn();draw();};empty();spawn();draw();");
  if(kind==='game'&&/(racing|race)/.test(lowP)) return shell('Racing Game','<h1>🏎️ Racing Game</h1><p>Steer on the track, dodge cars, complete laps.</p><canvas id="c" width="460" height="520" style="width:min(94vw,430px);height:auto;max-height:62dvh"></canvas><div class="bar"><button id="left">◀ Steer</button><button id="play">Play</button><button id="right">Steer ▶</button><button id="restart">Restart</button></div><p id="score">Score 0 · Lap 1 · Speed 0</p>',
  "var cv=document.getElementById('c'),x=cv.getContext('2d'),car=200,score=0,lap=1,speed=0,run=false,obs=[],off=0;function draw(){x.fillStyle='#16a34a';x.fillRect(0,0,460,520);x.fillStyle='#374151';x.fillRect(70,0,320,520);x.fillStyle='#fff';for(var i=0;i<8;i++)x.fillRect(225,((i*80+off)%560)-40,10,44);x.fillStyle='#dc2626';obs.forEach(function(o){x.fillRect(o.x,o.y,44,74);});x.fillStyle='#2563eb';x.fillRect(car,420,48,80);x.fillStyle='#bae6fd';x.fillRect(car+7,438,34,28);}function step(){if(!run)return;off+=8;speed=120;score+=1;if(score%300===0)lap++;obs.forEach(function(o){o.y+=7;if(o.y>430&&o.y<500&&Math.abs(o.x-car)<46)run=false;});obs=obs.filter(function(o){return o.y<560;});if(Math.random()<.025)obs.push({x:90+Math.random()*260,y:-80});document.getElementById('score').textContent='Score '+score+' · Lap '+lap+' · Speed '+speed+' km/h';draw();requestAnimationFrame(step);}function steer(d){car=Math.max(78,Math.min(334,car+d));draw();}document.getElementById('left').onclick=function(){steer(-36);};document.getElementById('right').onclick=function(){steer(36);};cv.addEventListener('pointermove',function(e){var r=cv.getBoundingClientRect();car=Math.max(78,Math.min(334,(e.clientX-r.left)*460/r.width-24));draw();});document.getElementById('play').onclick=function(){run=!run;this.textContent=run?'Pause':'Play';requestAnimationFrame(step);};document.getElementById('restart').onclick=function(){score=0;lap=1;obs=[];draw();};draw();");
  if(kind==='game'&&/cricket/.test(lowP)) return shell('Cricket Game','<h1>🏏 Cricket Game</h1><p>Time your bat swing. Hit the ball, score runs, protect wickets.</p><canvas id="c" width="460" height="420"></canvas><div class="bar"><button id="play">Play</button><button id="bat">🏏 Bat</button><button id="restart">Restart</button></div><p id="score">Runs 0 · Wickets 0 · Overs 0.0</p>',
  "var cv=document.getElementById('c'),x=cv.getContext('2d'),ball={x:230,y:40},runs=0,wickets=0,balls=0,run=false,hitMsg='';function draw(){x.fillStyle='#86efac';x.fillRect(0,0,460,420);x.fillStyle='#fde68a';x.fillRect(190,20,80,380);x.fillStyle='#fff';[205,230,255].forEach(function(px){x.fillRect(px,356,7,44);});x.fillStyle='#dc2626';x.beginPath();x.arc(ball.x,ball.y,12,0,7);x.fill();x.strokeStyle='#92400e';x.lineWidth=12;x.beginPath();x.moveTo(285,390);x.lineTo(250,330);x.stroke();x.fillStyle='#14532d';x.font='800 20px system-ui';x.fillText(hitMsg,24,36);}function bowl(){ball={x:210+Math.random()*40,y:30};}function step(){if(!run)return;ball.y+=6;if(ball.y>410){wickets++;balls++;hitMsg='Wicket!';bowl();upd();}draw();requestAnimationFrame(step);}function upd(){document.getElementById('score').textContent='Runs '+runs+' · Wickets '+wickets+' · Overs '+Math.floor(balls/6)+'.'+(balls%6);}document.getElementById('bat').onclick=function(){if(ball.y>300&&ball.y<390){var r=[1,2,3,4,6][Math.floor(Math.random()*5)];runs+=r;balls++;hitMsg=r===6?'SIX!':r===4?'FOUR!':r+' runs';bowl();}else hitMsg='Swing missed';upd();draw();};document.getElementById('play').onclick=function(){run=!run;this.textContent=run?'Pause':'Play';requestAnimationFrame(step);};document.getElementById('restart').onclick=function(){runs=0;wickets=0;balls=0;bowl();upd();draw();};draw();");
  if(kind==='game'&&!/\bsnake\b/.test(lowP)&&!/flappy/.test(lowP)) return null;
  if(kind==='game'&&!/\bsnake\b/.test(lowP)){const name='Flappy';return shell(name,`<h1>🎮 ${name}</h1><p>Tap to flap through gaps. Score and restart included.</p><canvas id="c" width="460" height="420"></canvas><div class="bar"><button id="play">Play</button><button id="restart">Restart</button></div><p id="score">Score 0</p>`,
  "var cv=document.getElementById('c'),x=cv.getContext('2d'),y=210,vy=0,score=0,run=false,blocks=[];function draw(){x.clearRect(0,0,460,420);x.fillStyle='#e0f2fe';x.fillRect(0,0,460,420);x.fillStyle='#f59e0b';x.beginPath();x.arc(90,y,20,0,7);x.fill();x.fillStyle='#16a34a';blocks.forEach(function(b){x.fillRect(b.x,0,54,b.gap-70);x.fillRect(b.x,b.gap+70,54,420);});x.fillStyle='#111827';x.font='700 18px system-ui';x.fillText('Score '+score,16,28);}function step(){if(!run)return;vy+=.45;y+=vy;blocks.forEach(function(b){b.x-=3;if(b.x===80){score+=10;document.getElementById('score').textContent='Score '+score;}});blocks=blocks.filter(function(b){return b.x>-60;});if(!blocks.length||blocks[blocks.length-1].x<300)blocks.push({x:470,gap:120+Math.random()*180});if(y>400||y<20){run=false;}draw();requestAnimationFrame(step);}cv.addEventListener('pointerdown',function(){vy=-8;});document.getElementById('play').onclick=function(){run=!run;this.textContent=run?'Pause':'Play';requestAnimationFrame(step);};document.getElementById('restart').onclick=function(){y=210;vy=0;score=0;blocks=[];draw();};draw();");}
  const title = (String(prompt || 'Memo Ai build').replace(/[<>&"]/g, '').replace(/^\s*(build|create|make|design|develop)\s+(a\s+|an\s+|the\s+)?/i,'').trim().replace(/\b\w/g,c=>c.toUpperCase()).slice(0,60)) || 'Memo Ai Build';
  if (kind === 'map3d') {
    return { title: 'India Map with Car', html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>India Map with Car</title>
<style>body{margin:0;font-family:system-ui;background:linear-gradient(#bae6fd,#e0f2fe);color:#0f172a}header{padding:12px 16px;font-weight:800;font-size:20px}#wrap{position:relative;height:calc(100dvh - 130px)}canvas{width:100%;height:100%;display:block;touch-action:none}.bar{display:flex;gap:8px;justify-content:center;padding:10px;flex-wrap:wrap}button{min-width:52px;min-height:48px;border:0;border-radius:14px;background:#0f172a;color:#fff;font-size:18px;padding:10px 14px}#near{text-align:center;font-weight:700;padding:4px}</style></head>
<body><header>🇮🇳 India Map — drive the car</header><div id="near">Nearest city: Chennai (MAA)</div><div id="wrap"><canvas id="c"></canvas></div>
<div class="bar"><button id="left">◀</button><button id="fwd">▲ Drive</button><button id="back">▼</button><button id="right">▶</button><button id="reset">Reset</button></div>
<script>
const OUTLINE=${JSON.stringify(INDIA_OUTLINE)};
const CITIES=${JSON.stringify(INDIA_CITIES)};
const cv=document.getElementById('c'),ctx=cv.getContext('2d');
let car={lon:80.27,lat:13.08,angle:-Math.PI/2},zoom=1,pan={x:0,y:0};
function resize(){var DPR=Math.min(devicePixelRatio||1,1.5);cv.width=cv.clientWidth*DPR;cv.height=cv.clientHeight*DPR;draw();}
function proj(lon,lat){const s=Math.min(cv.width/34,cv.height/34)*zoom;return[cv.width/2+(lon-82.5)*s+pan.x,cv.height/2-(lat-21.5)*s+pan.y];}
function draw(){ctx.clearRect(0,0,cv.width,cv.height);ctx.fillStyle='#7dd3fc';ctx.fillRect(0,0,cv.width,cv.height);
ctx.beginPath();OUTLINE.forEach((p,i)=>{const[x,y]=proj(p[0],p[1]);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.closePath();
ctx.fillStyle='#f2c879';ctx.fill();ctx.lineWidth=3*devicePixelRatio;ctx.strokeStyle='#b45309';ctx.stroke();
ctx.strokeStyle='rgba(120,53,15,.45)';ctx.lineWidth=2*devicePixelRatio;
[[0,1],[1,2],[0,3],[2,4],[1,5]].forEach(([a,b])=>{const[x1,y1]=proj(CITIES[a][2],CITIES[a][3]);const[x2,y2]=proj(CITIES[b][2],CITIES[b][3]);ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();});
ctx.font='700 '+(12*devicePixelRatio)+'px system-ui';ctx.textAlign='center';
CITIES.forEach(c=>{const[x,y]=proj(c[2],c[3]);ctx.fillStyle='#dc2626';ctx.beginPath();ctx.arc(x,y,5*devicePixelRatio,0,7);ctx.fill();ctx.fillStyle='#0f172a';ctx.fillText(c[0]+' '+c[1],x,y-10*devicePixelRatio);});
const[cx,cy]=proj(car.lon,car.lat);ctx.save();ctx.translate(cx,cy);ctx.rotate(car.angle+Math.PI/2);const u=devicePixelRatio;
ctx.fillStyle='#111827';[[-14,-12],[10,-12],[-14,10],[10,10]].forEach(w=>ctx.fillRect(w[0]*u,w[1]*u,7*u,10*u));
ctx.fillStyle='#dc2626';ctx.beginPath();ctx.roundRect(-13*u,-22*u,26*u,44*u,8*u);ctx.fill();
ctx.fillStyle='#bae6fd';ctx.fillRect(-10*u,-12*u,20*u,16*u);ctx.fillStyle='#fde68a';ctx.fillRect(-11*u,-24*u,6*u,4*u);ctx.fillRect(5*u,-24*u,6*u,4*u);ctx.restore();
let best=null,bd=1e9;CITIES.forEach(c=>{const d=(c[2]-car.lon)**2+(c[3]-car.lat)**2;if(d<bd){bd=d;best=c;}});
document.getElementById('near').textContent='Nearest city: '+best[0]+' ('+best[1]+') — drive with buttons or arrow keys';}
function drive(dir){car.lon+=Math.cos(car.angle)*0.45*dir;car.lat-=Math.sin(car.angle)*0.45*dir;car.lon=Math.max(68,Math.min(97.5,car.lon));car.lat=Math.max(8,Math.min(35.5,car.lat));draw();}
document.getElementById('fwd').addEventListener('click',()=>drive(1));
document.getElementById('back').addEventListener('click',()=>drive(-1));
document.getElementById('left').addEventListener('click',()=>{car.angle-=0.4;draw();});
document.getElementById('right').addEventListener('click',()=>{car.angle+=0.4;draw();});
document.getElementById('reset').addEventListener('click',()=>{car={lon:80.27,lat:13.08,angle:-Math.PI/2};zoom=1;pan={x:0,y:0};draw();});
addEventListener('keydown',e=>{if(e.key==='ArrowUp')drive(1);if(e.key==='ArrowDown')drive(-1);if(e.key==='ArrowLeft'){car.angle-=0.4;draw();}if(e.key==='ArrowRight'){car.angle+=0.4;draw();}});
let drag=null;cv.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY};});
cv.addEventListener('pointermove',e=>{if(!drag)return;pan.x+=(e.clientX-drag.x)*devicePixelRatio;pan.y+=(e.clientY-drag.y)*devicePixelRatio;drag={x:e.clientX,y:e.clientY};draw();});
cv.addEventListener('pointerup',()=>drag=null);
cv.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(0.6,Math.min(3,zoom*(e.deltaY<0?1.1:0.9)));draw();},{passive:false});
addEventListener('resize',resize);resize();
</script></body></html>` };
  }
  if (kind === 'tool') {
    return { title: 'Calculator', html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Calculator</title>
<style>body{margin:0;font-family:system-ui;background:linear-gradient(#fef3c7,#fff7ed);display:grid;place-items:center;min-height:100dvh}.card{background:#fff;border-radius:24px;box-shadow:0 18px 50px rgba(0,0,0,.15);padding:20px;width:min(92vw,380px)}h1{margin:0 0 12px;font-size:22px}#display{font-size:38px;font-weight:800;text-align:right;background:#f8fafc;border-radius:16px;padding:18px;min-height:52px;word-break:break-all}#history{color:#64748b;text-align:right;min-height:22px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:14px}button{min-height:56px;border:0;border-radius:16px;font-size:20px;font-weight:700;background:#f1f5f9}button.op{background:#fde68a}button.eq{background:#0f172a;color:#fff}</style></head>
<body><main class="card"><h1>Calculator</h1><div id="history"></div><div id="display">0</div><div class="grid" id="keys"></div><p>Tap keys or type on keyboard. Percent works: 200 + 10% = 220.</p></main>
<script>
let expr='',display=document.getElementById('display'),history=document.getElementById('history');
const keys=['C','⌫','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','='];
const grid=document.getElementById('keys');
keys.forEach(k=>{const b=document.createElement('button');b.textContent=k;if('÷×−+%'.includes(k))b.className='op';if(k==='=')b.className='eq';if(k==='0')b.style.gridColumn='span 2';b.addEventListener('click',()=>press(k));grid.appendChild(b);});
function show(){display.textContent=expr||'0';}
function press(k){if(k==='C'){expr='';history.textContent='';}else if(k==='⌫'){expr=expr.slice(0,-1);}else if(k==='='){try{const js=expr.replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-').replace(/(\\d+(?:\\.\\d+)?)%/g,'($1/100)');if(!/^[0-9+\\-*/.() ]+$/.test(js))throw 0;const val=Function('return ('+js+')')();if(!Number.isFinite(val))throw 0;history.textContent=expr+' =';expr=String(Math.round(val*1e10)/1e10);}catch{history.textContent='Error — check the expression';}}else{expr+=k;}show();}
addEventListener('keydown',e=>{if(/^[0-9.+\\-*/%()]$/.test(e.key))press(e.key.replace('*','×').replace('/','÷').replace('-','−'));if(e.key==='Enter')press('=');if(e.key==='Backspace')press('⌫');if(e.key==='Escape')press('C');});
show();
</script></body></html>` };
  }
  // v108 physics fallback built-in: worst/physics prompts never dead-end
  // as Snake or scrap — checked gravity/bounce game from MemoBatch.
  if (/\bphysics\b/i.test(prompt) && typeof window !== 'undefined' && window.MemoBatch?.physicsGameHtml) {
    return { title: 'Physics Bounce', html: window.MemoBatch.physicsGameHtml() };
  }
  if (kind === 'game') {
    return { title: 'Snake Game', html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Snake Game</title>
<style>body{margin:0;font-family:system-ui;background:linear-gradient(#dcfce7,#f0fdf4);color:#14532d;text-align:center}header{padding:12px;font-size:22px;font-weight:800}canvas{background:#166534;border-radius:18px;width:min(92vw,420px);aspect-ratio:1;touch-action:none}.bar{display:flex;gap:8px;justify-content:center;padding:10px;flex-wrap:wrap}button{min-width:56px;min-height:48px;border:0;border-radius:14px;background:#14532d;color:#fff;font-size:18px;padding:10px 16px}</style></head>
<body><header>🐍 Snake — score <span id="score">0</span></header><canvas id="c" width="420" height="420"></canvas>
<div class="bar"><button id="play">▶ Play</button><button id="pause">Pause</button><button id="restart">Restart</button></div>
<div class="bar"><button data-d="left">◀</button><button data-d="up">▲</button><button data-d="down">▼</button><button data-d="right">▶</button></div>
<p>Eat the red food. Touch buttons or arrow keys. Game over on wall or self.</p>
<script>
const cv=document.getElementById('c'),ctx=cv.getContext('2d'),N=21,S=20;
let snake,dir,food,score,timer=null,speed;
function reset(){snake=[{x:10,y:10},{x:9,y:10},{x:8,y:10}];dir={x:1,y:0};score=0;speed=170;place();draw();document.getElementById('score').textContent=score;}
function place(){food={x:Math.floor(Math.random()*N),y:Math.floor(Math.random()*N)};}
function draw(){ctx.fillStyle='#166534';ctx.fillRect(0,0,420,420);ctx.fillStyle='#ef4444';ctx.beginPath();ctx.arc(food.x*S+10,food.y*S+10,8,0,7);ctx.fill();snake.forEach((p,i)=>{ctx.fillStyle=i?'#4ade80':'#bbf7d0';ctx.fillRect(p.x*S+1,p.y*S+1,S-2,S-2);});}
function step(){const head={x:snake[0].x+dir.x,y:snake[0].y+dir.y};
if(head.x<0||head.y<0||head.x>=N||head.y>=N||snake.some(p=>p.x===head.x&&p.y===head.y)){clearInterval(timer);timer=null;document.getElementById('play').textContent='Game over — Play again';return;}
snake.unshift(head);if(head.x===food.x&&head.y===food.y){score+=10;document.getElementById('score').textContent=score;place();if(speed>80){speed-=8;clearInterval(timer);timer=setInterval(step,speed);}}else snake.pop();draw();}
function play(){if(timer)return;if(document.getElementById('play').textContent.includes('Game over'))reset();document.getElementById('play').textContent='Playing…';timer=setInterval(step,speed);}
document.getElementById('play').addEventListener('click',play);
document.getElementById('pause').addEventListener('click',()=>{clearInterval(timer);timer=null;document.getElementById('play').textContent='▶ Resume';});
document.getElementById('restart').addEventListener('click',()=>{clearInterval(timer);timer=null;reset();play();});
const DIRS={up:{x:0,y:-1},down:{x:0,y:1},left:{x:-1,y:0},right:{x:1,y:0}};
document.querySelectorAll('[data-d]').forEach(b=>b.addEventListener('click',()=>{const d=DIRS[b.dataset.d];if(d.x!==-dir.x||d.y!==-dir.y)dir=d;}));
addEventListener('keydown',e=>{const m={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}[e.key];if(m){const d=DIRS[m];if(d.x!==-dir.x||d.y!==-dir.y)dir=d;e.preventDefault();}});
reset();
</script></body></html>` };
  }

  if (kind === 'chart') {
    return { title: 'Sales Chart', html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sales Chart</title>
<style>body{margin:0;font-family:system-ui;background:linear-gradient(#eff6ff,#fff);color:#1e3a8a;text-align:center}header{padding:16px;font-size:22px;font-weight:800}canvas{background:#fff;border-radius:18px;box-shadow:0 12px 36px rgba(0,0,0,.1);width:min(94vw,640px)}table{margin:16px auto;border-collapse:collapse;background:#fff}td,th{padding:9px 14px;border:1px solid #dbeafe}button{min-height:48px;border:0;border-radius:14px;background:#1d4ed8;color:#fff;padding:10px 18px;font-weight:700}</style></head>
<body><header>📊 Monthly Sales (₹ lakh)</header><canvas id="c" width="640" height="380"></canvas>
<div><button id="toggle">Switch to line chart</button></div>
<table><tr><th>Month</th><th>Sales ₹ lakh</th></tr><tr><td>Jan</td><td>42</td></tr><tr><td>Feb</td><td>55</td></tr><tr><td>Mar</td><td>48</td></tr><tr><td>Apr</td><td>71</td></tr><tr><td>May</td><td>66</td></tr><tr><td>Jun</td><td>84</td></tr></table>
<p>Tap the button to switch chart type. Ask Memo for your own numbers.</p>
<script>
const data=[['Jan',42],['Feb',55],['Mar',48],['Apr',71],['May',66],['Jun',84]];
const cv=document.getElementById('c'),ctx=cv.getContext('2d');let line=false;
function draw(){ctx.clearRect(0,0,640,380);ctx.fillStyle='#fff';ctx.fillRect(0,0,640,380);
ctx.strokeStyle='#cbd5e1';ctx.fillStyle='#334155';ctx.font='13px system-ui';ctx.textAlign='right';
[0,25,50,75,100].forEach(v=>{const y=330-v*3;ctx.beginPath();ctx.moveTo(60,y);ctx.lineTo(610,y);ctx.stroke();ctx.fillText(v,52,y+4);});
ctx.textAlign='center';const pts=data.map((d,i)=>[100+i*92,330-d[1]*3]);
if(line){ctx.strokeStyle='#2563eb';ctx.lineWidth=4;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.stroke();
pts.forEach((p,i)=>{ctx.fillStyle='#dc2626';ctx.beginPath();ctx.arc(p[0],p[1],6,0,7);ctx.fill();ctx.fillStyle='#1e3a8a';ctx.fillText(data[i][1],p[0],p[1]-12);});}
else pts.forEach((p,i)=>{ctx.fillStyle='#3b82f6';ctx.fillRect(p[0]-30,p[1],60,330-p[1]);ctx.fillStyle='#1e3a8a';ctx.fillText(data[i][1],p[0],p[1]-8);});
data.forEach((d,i)=>{ctx.fillStyle='#334155';ctx.fillText(d[0],pts[i][0],356);});
ctx.fillStyle='#1e3a8a';ctx.font='700 15px system-ui';ctx.fillText('Sales ₹ lakh by month',320,28);}
document.getElementById('toggle').addEventListener('click',e=>{line=!line;e.target.textContent=line?'Switch to bar chart':'Switch to line chart';draw();});
cv.addEventListener('click',draw);draw();
</script></body></html>` };
  }
  if (kind === 'quiz') {
    return { title: 'Quiz', html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quiz</title>
<style>body{margin:0;font-family:system-ui;background:linear-gradient(#fef9c3,#fff7ed);display:grid;place-items:center;min-height:100dvh}.card{background:#fff;border-radius:24px;box-shadow:0 18px 50px rgba(0,0,0,.14);padding:24px;width:min(92vw,440px)}h1{margin:0 0 6px}#q{font-size:20px;font-weight:700;margin:16px 0}.opt{display:block;width:100%;text-align:left;margin:9px 0;padding:15px;border:2px solid #e5e7eb;border-radius:15px;background:#fff;font-size:16px;min-height:52px}.opt.right{border-color:#16a34a;background:#dcfce7}.opt.wrong{border-color:#dc2626;background:#fee2e2}#next,#restart{background:#111827;color:#fff;border:0;border-radius:999px;padding:13px 22px;font-weight:700;min-height:48px}</style></head>
<body><main class="card"><h1>🧠 Quick Quiz</h1><div id="prog"></div><div id="q"></div><div id="opts"></div><p id="msg" role="status"></p><button id="next">Next question</button> <button id="restart">Restart</button></main>
<script>
const QS=[['Capital of India?',['Mumbai','New Delhi','Chennai','Kolkata'],1],['Airport code for Chennai?',['DEL','BOM','MAA','BLR'],2],['Which planet is the Red Planet?',['Venus','Mars','Jupiter','Saturn'],1],['Water chemical formula?',['CO2','O2','H2O','NaCl'],2],['Largest ocean?',['Atlantic','Indian','Arctic','Pacific'],3],['How many days in a leap year?',['364','365','366','367'],2],['Currency of Japan?',['Won','Yuan','Yen','Ringgit'],2],['Who wrote the Indian national anthem?',['Tagore','Gandhi','Nehru','Bose'],0]];
let i=0,score=0,answered=false;
function render(){answered=false;document.getElementById('prog').textContent='Question '+(i+1)+' of '+QS.length+' · Score '+score;
document.getElementById('q').textContent=QS[i][0];document.getElementById('msg').textContent='';
const box=document.getElementById('opts');box.innerHTML='';
QS[i][1].forEach((o,j)=>{const b=document.createElement('button');b.className='opt';b.textContent=o;b.addEventListener('click',()=>{if(answered)return;answered=true;const right=j===QS[i][2];b.classList.add(right?'right':'wrong');if(right)score+=10;document.getElementById('msg').textContent=right?'✅ Correct! +10':'❌ Answer: '+QS[i][1][QS[i][2]];});box.appendChild(b);});}
document.getElementById('next').addEventListener('click',()=>{if(i<QS.length-1){i++;render();}else{document.getElementById('q').textContent='🏁 Finished! Final score: '+score+' / '+(QS.length*10);document.getElementById('opts').innerHTML='';document.getElementById('msg').textContent='Tap Restart to play again.';}});
document.getElementById('restart').addEventListener('click',()=>{i=0;score=0;render();});
render();
</script></body></html>` };
  }
  if (kind === 'object3d') {
    // v112: LIGHT canvas software-3D. No Three.js/CDN/WebGL (that was heavy/
    // black on iPhone and fell into the empty fallback). Any 3D request gets
    // a working, labelled, touch-rotatable object that fills the screen.
    const low3 = String(prompt).toLowerCase();
    const subj = /aeroplane|airplane|aircraft|plane|jet/.test(low3) ? 'plane'
      : /helicopter|chopper/.test(low3) ? 'helicopter'
      : /\btrain\b|locomotive/.test(low3) ? 'train'
      : /elephant/.test(low3) ? 'elephant'
      : /\bcar\b|vehicle/.test(low3) ? 'car'
      : /rocket|spaceship/.test(low3) ? 'rocket'
      : /house|home|building/.test(low3) ? 'house'
      : /globe|earth|planet|world/.test(low3) ? 'globe' : /cube|box/.test(low3) ? 'cube' : 'generic';
    // v126: unknown 3D subject still gets a local labelled 3D result —
    // never a model call / rate-limit dead end for an exact 3D ask.
    const rawSubj = (low3.match(/\b3d\b\s+(?:interactive\s+|rotating\s+|animated\s+)?([a-z][a-z -]{0,28})/)?.[1] || 'scene')
      .replace(/\b(game|website|web page|app|scene|model|object|please|with|and|for|me)\b.*$/, '').trim();
    const genericName = (rawSubj || 'scene').split(/\s+/).slice(0,3).map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
    const name = { plane: 'Aeroplane', car: 'Car', rocket: 'Rocket', house: 'House', globe: 'Globe', cube: 'Cube', helicopter: 'Helicopter', train: 'Train', elephant: 'Elephant' }[subj] || genericName;
    return { title: '3D ' + name, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>3D ${name}</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:linear-gradient(#7dd3fc,#e0f2fe 55%,#fef9c3);overflow:hidden;color:#0c4a6e}header{position:fixed;top:0;left:0;right:0;padding:calc(12px + env(safe-area-inset-top)) 16px 8px;font-weight:800;font-size:21px;z-index:2;text-align:center}header small{display:block;font-size:13px;font-weight:600;opacity:.75}.bar{position:fixed;bottom:calc(14px + env(safe-area-inset-bottom));left:8px;right:8px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;z-index:2}button{min-height:48px;min-width:52px;border:0;border-radius:999px;background:#0c4a6e;color:#fff;padding:10px 16px;font-weight:800;font-size:15px;touch-action:manipulation}button:active{background:#0369a1}canvas{display:block;width:100dvw;height:100dvh;touch-action:none}</style></head>
<body><header>${subj==='cube'?'🧊':subj==='plane'?'✈️':subj==='car'?'🚗':subj==='rocket'?'🚀':subj==='house'?'🏠':subj==='helicopter'?'🚁':subj==='train'?'🚆':subj==='elephant'?'🐘':subj==='globe'?'🌍':'✨'} 3D ${name}<small>Drag to rotate · pinch to zoom</small></header>
<canvas id="c" aria-label="Interactive light 3D ${name}"></canvas>
<div class="bar"><button id="zin">Zoom +</button><button id="zout">Zoom −</button><button id="spin">Pause</button><button id="labels">Labels</button><button id="reset">Reset</button></div>
<script>
'use strict';
var SUBJECT='${subj}';var SUBJECT_NAME=${JSON.stringify(name)};
var cv=document.getElementById('c'),ctx=cv.getContext('2d');
var W=0,H=0,DPR=1;
function resize(){DPR=Math.min(window.devicePixelRatio||1,1.5);W=innerWidth;H=innerHeight;cv.width=W*DPR;cv.height=H*DPR;ctx.setTransform(DPR,0,0,DPR,0,0);}
addEventListener('resize',resize);resize();
var polys=[],anchors=[];
function poly(pts,color){if(!pts||!pts.length)return;var clean=pts.filter(function(v){return v&&isFinite(v[0])&&isFinite(v[1])&&isFinite(v[2]);});if(clean.length>=2)polys.push({pts:clean,color:color||'#38bdf8'});}
function box(cx,cy,cz,w,h,d,color){var x=w/2,y=h/2,z=d/2;
 var v=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]].map(function(p){return[p[0]+cx,p[1]+cy,p[2]+cz];});
 [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]].forEach(function(f){poly(f.map(function(i){return v[i];}),color);});}
function quad(a,b,c,d,color){poly([a,b,c,d],color);}
function disc(cx,cy,cz,r,color,axis){var pts=[];for(var i=0;i<14;i++){var a=i/14*Math.PI*2;pts.push(axis==='z'?[cx+Math.cos(a)*r,cy+Math.sin(a)*r,cz]:[cx,cy+Math.cos(a)*r,cz+Math.sin(a)*r]);}poly(pts,color);}
function buildPlane(){
 box(0,0,0,5.6,.95,.95,'#ffffff');                       // fuselage
 poly([[2.8,.48,.48],[4.1,0,0],[2.8,-.48,.48]],'#f8fafc');poly([[2.8,.48,-.48],[2.8,-.48,-.48],[4.1,0,0]],'#e2e8f0');
 poly([[2.8,.48,.48],[2.8,.48,-.48],[4.1,0,0]],'#ffffff');poly([[2.8,-.48,-.48],[2.8,-.48,.48],[4.1,0,0]],'#cbd5e1'); // nose
 box(2.15,.34,0,1.1,.42,.8,'#0ea5e9');                    // cockpit glass
 quad([.9,-.18,0],[-.7,-.18,3.4],[-1.5,-.18,3.4],[-.4,-.18,0],'#2563eb');   // wing R
 quad([.9,-.18,0],[-.4,-.18,0],[-1.5,-.18,-3.4],[-.7,-.18,-3.4],'#1d4ed8'); // wing L
 quad([.9,-.05,0],[-.7,-.05,3.4],[-1.5,-.05,3.4],[-.4,-.05,0],'#3b82f6');
 quad([.9,-.05,0],[-.4,-.05,0],[-1.5,-.05,-3.4],[-.7,-.05,-3.4],'#60a5fa');
 box(.15,-.62,1.75,1.15,.55,.55,'#334155');box(.15,-.62,-1.75,1.15,.55,.55,'#1e293b'); // engines
 disc(.74,-.62,1.75,.24,'#0f172a','x');disc(.74,-.62,-1.75,.24,'#0f172a','x');
 quad([-2.8,.3,0],[-3.9,1.75,0],[-4.35,1.75,0],[-3.6,.3,0],'#dc2626');        // tail fin
 quad([-3.1,.15,0],[-3.9,.15,1.5],[-4.35,.15,1.5],[-3.7,.15,0],'#2563eb');    // stabilizer
 quad([-3.1,.15,0],[-3.7,.15,0],[-4.35,.15,-1.5],[-3.9,.15,-1.5],'#1d4ed8');
 box(0,-.1,.49,5.2,.22,.03,'#f97316');box(0,-.1,-.49,5.2,.22,.03,'#ea580c'); // stripe
 for(var i=0;i<8;i++){box(1.55-i*.48,.22,.49,.26,.26,.03,'#0369a1');box(1.55-i*.48,.22,-.49,.26,.26,.03,'#075985');} // windows
 anchors=[[[0,.6,0],'Fuselage'],[[-1,-.2,3.2],'Wing'],[[.2,-.9,1.75],'Engine'],[[-4,1.8,0],'Tail fin'],[[3.4,.3,0],'Nose']];
}
function buildCar(){
 box(0,-.35,0,4.6,.85,1.9,'#dc2626');box(-.15,.35,0,2.3,.8,1.7,'#f87171');box(-.15,.42,0,2.0,.55,1.74,'#7dd3fc');
 box(2.32,-.5,0,.18,.35,1.5,'#fef08a');box(-2.32,-.5,0,.18,.35,1.5,'#991b1b');
 [[1.55,.98],[1.55,-.98],[-1.55,.98],[-1.55,-.98]].forEach(function(w){disc(w[0],-.95,w[1],.52,'#111827','z');disc(w[0],-.95,w[1]*1.01,.24,'#e5e7eb','z');});
 anchors=[[[0,.9,0],'Cabin'],[[1.55,-1.5,1],'Wheel'],[[2.4,-.2,0],'Headlights']];
}
function buildRocket(){
 box(0,0,0,1.15,3.6,1.15,'#f8fafc');poly([[-.58,1.8,.58],[.58,1.8,.58],[0,3.3,0]],'#dc2626');poly([[.58,1.8,-.58],[-.58,1.8,-.58],[0,3.3,0]],'#b91c1c');
 poly([[-.58,1.8,-.58],[-.58,1.8,.58],[0,3.3,0]],'#ef4444');poly([[.58,1.8,.58],[.58,1.8,-.58],[0,3.3,0]],'#f87171');
 disc(0,.9,.6,.34,'#0ea5e9','z');disc(0,.9,-.6,.34,'#0369a1','z');
 quad([-.58,-1.2,0],[-1.7,-2.5,0],[-.58,-2.5,0],[-.58,-1.2,0],'#f97316');quad([.58,-1.2,0],[.58,-2.5,0],[1.7,-2.5,0],[.58,-1.2,0],'#ea580c');
 poly([[-.35,-2.5,0],[.35,-2.5,0],[0,-3.9,0]],'#facc15');
 anchors=[[[0,3.3,0],'Nose cone'],[[0,.9,.7],'Window'],[[1.6,-2.4,0],'Fin'],[[0,-3.8,0],'Flame']];
}
function buildHouse(){
 box(0,-.6,0,3.4,2.2,2.8,'#fef3c7');quad([-2,.5,1.6],[2,.5,1.6],[0,2.2,1.6],[0,2.2,1.6],'#b45309');
 poly([[-2,.5,1.6],[0,2.2,1.6],[0,2.2,-1.6],[-2,.5,-1.6]],'#d97706');poly([[2,.5,-1.6],[0,2.2,-1.6],[0,2.2,1.6],[2,.5,1.6]],'#92400e');
 box(-.8,-1.05,1.42,.75,1.3,.06,'#7c2d12');box(.85,-.45,1.42,.85,.85,.06,'#7dd3fc');box(1.15,1.15,-.7,.5,1.1,.5,'#9ca3af');
 anchors=[[[0,2.3,0],'Roof'],[[-.8,-1.7,1.5],'Door'],[[.85,-.45,1.6],'Window']];
}
function buildGlobe(){
 for(var lat=-60;lat<=60;lat+=30){var pts=[];for(var i=0;i<36;i++){var a=i/36*Math.PI*2,r=2.2*Math.cos(lat*Math.PI/180);pts.push([Math.cos(a)*r,2.2*Math.sin(lat*Math.PI/180),Math.sin(a)*r]);}polys.push({pts:pts,color:lat===0?'#16a34a':'#38bdf8',line:true});}
 for(var lon=0;lon<180;lon+=30){var pts2=[];for(var j=0;j<36;j++){var b=j/36*Math.PI*2;pts2.push([Math.cos(b)*2.2*Math.cos(lon*Math.PI/180),Math.sin(b)*2.2,Math.cos(b)*2.2*Math.sin(lon*Math.PI/180)]);}polys.push({pts:pts2,color:'#0284c7',line:true});}
 box(0,-2.75,0,.35,.9,.35,'#92400e');box(0,-3.25,0,1.8,.22,1.8,'#78350f');
 anchors=[[[0,2.3,0],'North Pole'],[[2.2,0,0],'Equator'],[[0,-3.3,0],'Stand']];
}
function buildCube(){
 box(0,0,0,2.6,2.6,2.6,'#6366f1');box(1.9,1.5,-1,1.2,1.2,1.2,'#f97316');box(-2,-1.4,1,1.4,1.4,1.4,'#22c55e');
 anchors=[[[0,1.5,0],'Main cube'],[[1.9,2.2,-1],'Small cube']];
}
function buildHelicopter(){
 box(0,0,0,3.4,1.35,1.35,'#0ea5e9');box(1.25,.12,0,1.15,.85,1.05,'#bae6fd');box(-2.65,.28,0,2.3,.34,.34,'#0369a1');
 quad([-3.75,.3,0],[-3.75,1.25,0],[-3.35,1.25,0],[-3.35,.3,0],'#f97316');box(0,.95,0,.28,.65,.28,'#334155');
 box(0,1.32,0,5.6,.09,.34,'#111827');box(0,1.32,0,.34,.09,5.6,'#1f2937');
 box(-.2,-1.05,.72,3.1,.13,.13,'#334155');box(-.2,-1.05,-.72,3.1,.13,.13,'#334155');
 anchors=[[[0,.8,0],'Helicopter cabin'],[[0,1.5,0],'Main rotor'],[[-3.6,1.3,0],'Tail rotor'],[[0,-1.2,.8],'Skids']];
}
function buildTrain(){
 box(0,-.15,0,5.8,1.55,1.65,'#2563eb');box(2.45,.35,0,1.25,1.15,1.55,'#1d4ed8');box(3.12,-.35,0,.22,.55,1.25,'#fef08a');
 for(var i=0;i<5;i++){box(1.55-i*1.02,.25,.84,.68,.62,.05,'#bae6fd');box(1.55-i*1.02,.25,-.84,.68,.62,.05,'#7dd3fc');}
 [[2.15,.86],[2.15,-.86],[-.1,.86],[-.1,-.86],[-2.3,.86],[-2.3,-.86]].forEach(function(w){disc(w[0],-1.28,w[1],.43,'#111827','z');});
 box(0,-1.78,1.0,7.2,.1,.14,'#64748b');box(0,-1.78,-1.0,7.2,.1,.14,'#64748b');
 anchors=[[[2.5,1.05,0],'Train cab'],[[0,.45,.9],'Windows'],[[2.15,-1.75,1],'Wheels'],[[0,-1.95,1],'Track']];
}
function buildElephant(){
 box(0,0,0,3.9,2.05,1.9,'#94a3b8');box(2.35,.42,0,1.55,1.75,1.65,'#a8b6c6');
 quad([1.85,1.05,.86],[2.75,1.05,.86],[2.55,-.75,1.25],[1.7,-.75,1.25],'#cbd5e1');
 box(3.25,-.85,0,.42,2.0,.42,'#94a3b8');box(3.55,-1.75,0,.72,.32,.36,'#a8b6c6');
 [[1.35,.72],[1.35,-.72],[-1.35,.72],[-1.35,-.72]].forEach(function(l){box(l[0],-1.75,l[1],.62,1.65,.62,'#7c8da6');});
 disc(2.95,.72,.84,.13,'#111827','z');
 anchors=[[[0,1.15,0],'Elephant body'],[[2.2,1.15,1],'Ear'],[[3.35,-1.9,0],'Trunk'],[[1.35,-2.65,.8],'Legs']];
}
function buildGeneric(){
 box(0,-.25,0,3.5,2.25,2.25,'#6366f1');box(0,1.15,0,2.25,1.05,1.65,'#f97316');
 box(1.95,.15,0,.75,1.45,1.45,'#22c55e');box(-1.95,.15,0,.75,1.45,1.45,'#0ea5e9');
 disc(0,2.05,1.0,.52,'#facc15','z');disc(0,-.25,1.16,.62,'#e0e7ff','z');
 [[1.25,.82],[1.25,-.82],[-1.25,.82],[-1.25,-.82]].forEach(function(l){box(l[0],-1.85,l[1],.48,1.05,.48,'#334155');});
 anchors=[[[0,1.85,0],SUBJECT_NAME],[[0,-.25,1.3],'Front'],[[1.25,-2.45,.85],'Base']];
}
({plane:buildPlane,car:buildCar,rocket:buildRocket,house:buildHouse,globe:buildGlobe,cube:buildCube,helicopter:buildHelicopter,train:buildTrain,elephant:buildElephant,generic:buildGeneric}[SUBJECT]||buildGeneric)();
var yaw=.65,pitch=.42,zoom=1,spin=true,showLabels=true,drag=null,pinch=0;
function rot(p){p=p||[0,0,0];var cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 var x=(p[0]||0)*cy+(p[2]||0)*sy,z=-(p[0]||0)*sy+(p[2]||0)*cy,y=p[1]||0;
 return [x,y*cp-z*sp,y*sp+z*cp];}
function proj(p){var r=rot(p),s=Math.min(W,H)*.145*zoom,f=11/(11+r[2]);
 return [W/2+r[0]*s*f,H*.52-r[1]*s*f,r[2]];}
function shade(hex,k){hex=/^#[0-9a-f]{6}$/i.test(hex||'')?hex:'#38bdf8';var n=parseInt(hex.slice(1),16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;
 r=Math.min(255,Math.round(r*k));g=Math.min(255,Math.round(g*k));b=Math.min(255,Math.round(b*k));
 return 'rgb('+r+','+g+','+b+')';}
function arrow(x1,y1,x2,y2,color,text){ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=4;ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
 var a=Math.atan2(y2-y1,x2-x1);ctx.beginPath();ctx.moveTo(x2,y2);
 ctx.lineTo(x2-13*Math.cos(a-.45),y2-13*Math.sin(a-.45));ctx.lineTo(x2-13*Math.cos(a+.45),y2-13*Math.sin(a+.45));ctx.closePath();ctx.fill();
 ctx.font='800 15px system-ui';ctx.textAlign='center';ctx.fillText(text,x2,y2+(y2<y1?-10:22));}
function draw(t){
 var g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#7dd3fc');g.addColorStop(.6,'#e0f2fe');g.addColorStop(1,'#fef9c3');
 ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='rgba(255,255,255,.9)';
 for(var i=0;i<5;i++){var cx=((i*173+t*.012)%(W+180))-90,cy=70+i*46;
  ctx.beginPath();ctx.ellipse(cx,cy,52,17,0,0,7);ctx.ellipse(cx+34,cy+4,38,13,0,0,7);ctx.fill();}
 ctx.fillStyle='rgba(34,197,94,.35)';ctx.beginPath();ctx.ellipse(W/2,H*.82,Math.min(W,H)*.42,26,0,0,7);ctx.fill();
 ctx.fillStyle='rgba(15,23,42,.18)';ctx.beginPath();ctx.ellipse(W/2,H*.80,Math.min(W,H)*.30*zoom,17,0,0,7);ctx.fill();
 var bob=SUBJECT==='plane'||SUBJECT==='rocket'?Math.sin(t/650)*.12:0;
 var items=polys.filter(function(p){return p&&p.pts&&p.pts.length;}).map(function(p){var pts=p.pts.filter(Boolean).map(function(v){return proj([v[0]||0,(v[1]||0)+bob,v[2]||0]);});
  var z=pts.length?pts.reduce(function(a,v){return a+(v[2]||0);},0)/pts.length:0;return{pts:pts,z:z,color:p.color,line:p.line};});
 items.sort(function(a,b){return b.z-a.z;});
 items.forEach(function(it){if(!it.pts.length)return;ctx.beginPath();it.pts.forEach(function(v,i){if(!v)return;i?ctx.lineTo(v[0]||0,v[1]||0):ctx.moveTo(v[0]||0,v[1]||0);});ctx.closePath();
  if(it.line){ctx.strokeStyle=it.color;ctx.lineWidth=2;ctx.stroke();}
  else{ctx.fillStyle=shade(it.color,Math.max(.62,Math.min(1.12,1-it.z*.045)));ctx.fill();
   ctx.strokeStyle='rgba(12,74,110,.28)';ctx.lineWidth=1;ctx.stroke();}});
 if(showLabels){
  ctx.font='700 13px system-ui';ctx.textAlign='left';
  anchors.forEach(function(a){if(!a||!a[0])return;var v=proj([a[0][0]||0,(a[0][1]||0)+bob,a[0][2]||0]);
   ctx.fillStyle='#0c4a6e';ctx.beginPath();ctx.arc(v[0],v[1],4,0,7);ctx.fill();
   var tx=Math.max(8,Math.min(W-92,v[0]+9));ctx.fillStyle='rgba(255,255,255,.88)';
   var tw=ctx.measureText(a[1]).width+14;ctx.beginPath();if(ctx.roundRect)ctx.roundRect(tx-5,v[1]-22,tw,22,8);else ctx.rect(tx-5,v[1]-22,tw,22);ctx.fill();
   ctx.fillStyle='#0c4a6e';ctx.fillText(a[1],tx+2,v[1]-7);});
  if(SUBJECT==='plane'){var cx=W/2,cy=H*.52;
   arrow(cx,cy-40,cx,cy-118,'#16a34a','Lift ↑');arrow(cx,cy+40,cx,cy+118,'#dc2626','Weight ↓');
   var ax=Math.min(150,W*.36);arrow(cx+70,cy,cx+ax,cy,'#2563eb','Thrust →');arrow(cx-70,cy,cx-ax,cy,'#f97316','← Drag');}
 }
}
var last=0;
function frame(t){requestAnimationFrame(frame);if(document.hidden)return;if(t-last<30)return;last=t;
 if(spin&&!drag)yaw+=.008;draw(t);}
try{draw(0);}catch(_){} // v122 first frame visible instantly, no RAF wait
requestAnimationFrame(frame);
var pointers={};
cv.addEventListener('pointerdown',function(e){pointers[e.pointerId]=[e.clientX,e.clientY];drag=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId);});
cv.addEventListener('pointermove',function(e){if(!pointers[e.pointerId])return;pointers[e.pointerId]=[e.clientX,e.clientY];
 var ids=Object.keys(pointers);
 if(ids.length===2){var a=pointers[ids[0]],b=pointers[ids[1]],d=Math.hypot(a[0]-b[0],a[1]-b[1]);
  if(pinch)zoom=Math.max(.55,Math.min(2.2,zoom*d/pinch));pinch=d;return;}
 if(drag){yaw+=(e.clientX-drag[0])*.009;pitch=Math.max(-.15,Math.min(1.25,pitch+(e.clientY-drag[1])*.007));drag=[e.clientX,e.clientY];}});
function up(e){delete pointers[e.pointerId];if(!Object.keys(pointers).length){drag=null;pinch=0;}}
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
addEventListener('wheel',function(e){zoom=Math.max(.55,Math.min(2.2,zoom*(e.deltaY<0?1.08:.92)));},{passive:true});
document.getElementById('zin').addEventListener('click',function(){zoom=Math.min(2.2,zoom*1.18);});
document.getElementById('zout').addEventListener('click',function(){zoom=Math.max(.55,zoom/1.18);});
document.getElementById('reset').addEventListener('click',function(){yaw=.65;pitch=.42;zoom=1;});
document.getElementById('spin').addEventListener('click',function(e){spin=!spin;e.target.textContent=spin?'Pause':'Spin';});
document.getElementById('labels').addEventListener('click',function(){showLabels=!showLabels;});
</script></body></html>` };
  }

  if (/travel|flight|hotel|makemytrip|make my trip|trip|tour|holiday|booking/i.test(prompt) && (kind==='website'||kind==='dashboard'||kind==='build'||kind==='tool')) {
    // v85 RADICAL: NO hidden panels. Flights + Hotels both visible stacked;
    // tabs are plain anchors scrolling to sections. Nothing can collapse.
    // The script below is pure enhancement (recompute with typed cities).
    const tripDate = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    const flightRows = (rows) => rows.map((x) => `<div class="result"><div><b>${x[0]}</b><br>${x[1]} → ${x[2]}<br><span class="small">${x[3]}</span></div><div class="price">₹${x[4]}<br><span class="small">per person</span></div></div>`).join('');
    const outRows = flightRows([['IndiGo','06:10','09:35','Non-stop · 4h 55m','18,499'],['Air India Express','11:20','14:50','Non-stop · 5h 00m','19,250'],['Emirates','21:45','00:55','Non-stop · 4h 40m','24,799']]);
    const backRows = flightRows([['IndiGo','10:40','16:55','Non-stop · 4h 45m','17,899'],['Emirates','03:30','08:55','Non-stop · 4h 55m','23,499'],['Air India Express','18:15','00:20','Non-stop · 4h 35m','18,750']]);
    return { title: 'SkyTrip — Flights & Hotels', html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SkyTrip — Flights & Hotels</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:#f1f5f9;color:#0f172a}header{background:linear-gradient(120deg,#0b2a6b,#2563eb);color:#fff;padding:12px 16px}header h1{margin:0;font-size:23px;line-height:1.25;white-space:normal;overflow:visible;overflow-wrap:anywhere}header p{margin:2px 0 0;opacity:.9;font-size:14px}.wrap{max-width:980px;margin:auto;padding:10px 12px 28px}html,body{overflow-y:auto;-webkit-overflow-scrolling:touch}.state{position:absolute;opacity:0;pointer-events:none}.tabs{display:flex;gap:8px;margin-bottom:10px;position:sticky;top:0;z-index:5;background:#f1f5f9;padding:6px 0}.tabs a{flex:1;text-decoration:none;color:#0f172a;min-height:50px;border-radius:14px;background:#e2e8f0;font-weight:800;font-size:16px;cursor:pointer;touch-action:manipulation;display:flex;align-items:center;justify-content:center}#flightBox,#hotelBox{display:block!important;visibility:visible;opacity:1;scroll-margin-top:72px}.tabs a:active{background:#f97316;color:#fff}section h2{margin:2px 0 10px;font-size:20px}.card{background:#fff;border-radius:18px;padding:14px;box-shadow:0 8px 28px rgba(15,23,42,.08);margin-bottom:12px}label{font-size:13px;font-weight:700;color:#475569;display:block;margin:8px 0 4px}input,select{width:100%;padding:11px;border:1px solid #cbd5e1;border-radius:12px;font-size:16px}.grid{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:end}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}.swapbtn{min-height:46px;border-radius:999px;background:#0b2a6b;color:#fff;padding:0 14px;font-weight:800;cursor:pointer;touch-action:manipulation;display:flex;align-items:center;justify-content:center;margin:0;font-size:18px}#search,#searchH,.searchbtn{display:block;text-align:center;text-decoration:none;width:100%;min-height:52px;line-height:52px;border:0;border-radius:14px;background:#f97316;color:#fff;font-size:18px;font-weight:900;margin-top:12px;cursor:pointer;touch-action:manipulation}.status{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:12px;padding:10px 12px;font-weight:800;margin-bottom:10px}.result{display:flex;justify-content:space-between;gap:10px;border:1px solid #e2e8f0;border-radius:14px;padding:12px;margin-top:8px}.price{font-weight:900;color:#ea580c;font-size:19px;white-space:nowrap}.small{color:#64748b;font-size:13px}h3{margin:12px 0 4px}details{margin-top:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px}summary{font-weight:800;cursor:pointer;min-height:44px;display:flex;align-items:center}#results:target,#hotelResults:target,#flightBox:target,#hotelBox:target{outline:3px solid #f97316;outline-offset:4px;border-radius:14px}</style></head>
<body>
<header><h1>✈️ SkyTrip</h1><p>Flights · Hotels · Holidays — demo, sample prices</p></header>
<main class="wrap">
<nav class="tabs"><a href="#flightBox" id="tabF">✈️ Flights</a><a href="#hotelBox" id="tabH">🏨 Hotels</a></nav>
<section class="card" id="hotelSummary"><h2>🏨 Hotels in Dubai — visible now</h2><div class="result"><div><b>City Centre Hotel</b><br><span class="small">★★★★ · Near metro · Free breakfast</span></div><div class="price">₹5,499<br><span class="small">per night</span></div></div><div class="result"><div><b>Palm View Resort</b><br><span class="small">★★★★★ · Pool · Sea view</span></div><div class="price">₹11,999<br><span class="small">per night</span></div></div><a class="searchbtn" href="#hotelBox">See all hotels ↓</a></section>
<div class="status status-normal" id="status" role="status">✅ 3 flights found — Chennai (MAA) → Dubai (DXB) · ${tripDate}</div>
<section class="card" id="flightBox"><h2>✈️ Flights</h2>
<div class="grid route-normal"><div><label>From</label><input id="from" value="Chennai (MAA)"></div><button type="button" class="swapbtn" id="swap" aria-label="Swap cities">⇄</button><div><label>To</label><input id="to" value="Dubai (DXB)"></div></div>
<div class="grid2"><div><label>Departure date</label><input id="date" type="date" value="${tripDate}"></div>
<div><label>Travellers</label><select id="pax"><option>1 adult</option><option>2 adults</option><option>2 adults, 1 child</option><option>Family of 4</option></select></div></div>
<a class="searchbtn search-normal" id="search" href="#results">Search flights</a>
<div id="results"><h3>Chennai (MAA) → Dubai (DXB) · ${tripDate} · 1 adult</h3>${outRows}</div>
<details><summary>Fare details &amp; baggage</summary><p class="small">Demo fares include taxes. Cabin bag 7 kg, check-in 20 kg on sample fares. No real booking or payment — ask Memo for live prices.</p></details>
</section>
<section class="card" id="hotelBox"><h2>🏨 Hotels</h2>
<div class="status" role="status">✅ 3 hotels found — Dubai · ${tripDate}</div>
<label>City</label><input id="city" value="Dubai">
<div class="grid2"><div><label>Check-in</label><input id="checkin" type="date" value="${tripDate}"></div>
<div><label>Guests</label><select id="guests"><option>2 guests</option><option>1 guest</option><option>Family</option></select></div></div>
<a class="searchbtn" id="searchH" href="#hotelResults">Search hotels</a>
<div id="hotelResults"><h3>Hotels in Dubai · ${tripDate} · 2 guests</h3><div class="result"><div><b>City Centre Hotel</b><br><span class="small">★★★★ · Near metro · Free breakfast</span></div><div class="price">₹5,499<br><span class="small">per night</span></div></div><div class="result"><div><b>Palm View Resort</b><br><span class="small">★★★★★ · Pool · Sea view</span></div><div class="price">₹11,999<br><span class="small">per night</span></div></div><div class="result"><div><b>Budget Stay Inn</b><br><span class="small">★★★ · Clean rooms · Wi-Fi</span></div><div class="price">₹2,799<br><span class="small">per night</span></div></div></div>
<details><summary>Hotel policies</summary><p class="small">Sample rates per night, taxes extra. Free cancellation on demo rates. No real booking or payment.</p></details>
</section>
<p class="small">Demo only — sample fares, no real booking or payment. Ask Memo to change cities, colours or add packages.</p>
</main>
<script>
(function(){
'use strict';
function $(id){return document.getElementById(id);}
var FLIGHTS=[['IndiGo','06:10','09:35','Non-stop · 4h 55m',18499],['Air India Express','11:20','14:50','Non-stop · 5h 00m',19250],['Emirates','21:45','00:55','Non-stop · 4h 40m',24799]];
var HOTELS=[['City Centre Hotel','★★★★ · Near metro · Free breakfast',5499],['Palm View Resort','★★★★★ · Pool · Sea view',11999],['Budget Stay Inn','★★★ · Clean rooms · Wi-Fi',2799]];
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function showTab(h){/* CSS radio owns visibility; JS only refreshes results */var tf=$('tabF'),th=$('tabH');if(tf&&tf.classList)tf.classList.toggle('on',!h);if(th&&th.classList)th.classList.toggle('on',!!h);if(h){searchHotels();}else if($('status')){$('status').textContent='✈️ Flights — tap Search flights';}}
function swapCities(){var a=$('from').value;$('from').value=$('to').value;$('to').value=a;searchFlights();}
function searchFlights(){var f=$('from').value||'Chennai (MAA)',t=$('to').value||'Dubai (DXB)',d=$('date').value||'${tripDate}';if(!$('date').value)$('date').value=d;
var html='<h3>'+esc(f)+' → '+esc(t)+' · '+esc(d)+' · '+esc($('pax').value)+'</h3>'+FLIGHTS.map(function(x){return '<div class="result"><div><b>'+x[0]+'</b><br>'+x[1]+' → '+x[2]+'<br><span class="small">'+x[3]+'</span></div><div class="price">₹'+x[4].toLocaleString('en-IN')+'<br><span class="small">per person</span></div></div>';}).join('');
$('results').innerHTML=html;if($('status'))$('status').textContent='✅ 3 flights found — '+f+' → '+t+' · '+d;}
function searchHotels(){var c=$('city').value||'Dubai',d=$('checkin').value||'${tripDate}';if(!$('checkin').value)$('checkin').value=d;
$('hotelResults').innerHTML='<h3>Hotels in '+esc(c)+' · '+esc(d)+' · '+esc($('guests').value)+'</h3>'+HOTELS.map(function(x){return '<div class="result"><div><b>'+x[0]+'</b><br><span class="small">'+x[1]+'</span></div><div class="price">₹'+x[2].toLocaleString('en-IN')+'<br><span class="small">per night</span></div></div>';}).join('');
if($('status'))$('status').textContent='✅ 3 hotels found — '+c+' · '+d;}
// Enhancement only: CSS radio/checkbox/anchors already work without this.
function bind(id,fn){var el=$(id);if(el&&el.addEventListener)el.addEventListener('click',function(e){if(e&&e.stopPropagation)e.stopPropagation();fn(e);});}
bind('tabH',function(){showTab(true);});bind('tabF',function(){showTab(false);});
bind('swap',swapCities);
bind('search',function(e){if(e&&e.preventDefault)e.preventDefault();searchFlights();});
bind('searchH',function(e){if(e&&e.preventDefault)e.preventDefault();searchHotels();});
document.addEventListener('click',function(e){var t=e.target;if(t&&t.closest)t=t.closest('button')||t;if(!t||!t.id)return;
if(t.id==='tabH')showTab(true);else if(t.id==='tabF')showTab(false);
else if(t.id==='swap')swapCities();
else if(t.id==='search'){if(e.preventDefault)e.preventDefault();searchFlights();}
else if(t.id==='searchH'){if(e.preventDefault)e.preventDefault();searchHotels();}});
})();
</script></body></html>` };
  }
  if (kind === 'website' || kind === 'dashboard' || kind === 'build') {
    // v81 NO-JS FIRST generic: radio tabs (Home/Features/FAQ), checkbox menu,
    // anchor CTA to pre-rendered sections, details/summary FAQ. JS enhances
    // search filtering + status text only; every tap works with zero script.
    return { title, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:linear-gradient(160deg,#fff7ed,#fdf2f8);color:#1f2937}.state{position:absolute;opacity:0;pointer-events:none}nav{position:sticky;top:0;background:rgba(255,255,255,.94);padding:12px 16px;font-weight:800;display:flex;justify-content:space-between;align-items:center;z-index:3}nav .menubtn{border:0;background:#111827;color:#fff;border-radius:999px;padding:10px 16px;min-height:44px;cursor:pointer;display:flex;align-items:center}.menu{display:none;background:#fff;padding:8px 16px 14px;border-bottom:1px solid #f1f5f9}.menu a{display:flex;align-items:center;min-height:48px;color:#111827;font-weight:700;text-decoration:none}#menu-state:checked~.menu{display:block}.hero{padding:36px 20px 10px;text-align:center}.hero h1{font-size:34px;margin:0 0 12px}.hero p{color:#4b5563;max-width:560px;margin:0 auto 18px}.cta{display:inline-flex;align-items:center;justify-content:center;background:#db2777;color:#fff;border:0;border-radius:999px;padding:14px 24px;font-size:17px;font-weight:700;min-height:52px;text-decoration:none;cursor:pointer}.tabs{display:flex;gap:8px;max-width:980px;margin:14px auto 0;padding:0 16px}.tabs a{flex:1;text-decoration:none;color:#0f172a;min-height:50px;border-radius:14px;background:#e5e7eb;font-weight:800;cursor:pointer;touch-action:manipulation;display:flex;align-items:center;justify-content:center}#tab-home:checked~.tabs label[for="tab-home"],#tab-features:checked~.tabs label[for="tab-features"],#tab-faq:checked~.tabs label[for="tab-faq"]{background:#db2777;color:#fff}.panel{display:none}.panel:target{outline:3px solid #db2777;outline-offset:-3px}#tab-home:checked~#panel-home,#tab-features:checked~#panel-features,#tab-faq:checked~#panel-faq{display:block}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;padding:20px;max-width:980px;margin:auto}.card{background:#fff;border-radius:18px;padding:20px;box-shadow:0 10px 30px rgba(0,0,0,.08)}.card h3{margin-top:0}.faq{max-width:760px;margin:auto;padding:20px}details{background:#fff;border-radius:14px;padding:6px 16px;margin:10px 0;box-shadow:0 6px 20px rgba(0,0,0,.06)}summary{font-weight:800;cursor:pointer;min-height:48px;display:flex;align-items:center}footer{text-align:center;color:#6b7280;padding:28px}input{width:min(92vw,420px);padding:13px 16px;border-radius:999px;border:1px solid #e5e7eb;font-size:16px}</style></head>
<body>
<input class="state" type="radio" name="gentab" id="tab-home" checked>
<input class="state" type="radio" name="gentab" id="tab-features">
<input class="state" type="radio" name="gentab" id="tab-faq">
<input class="state" type="checkbox" id="menu-state">
<nav><span>${title}</span><label class="menubtn" for="menu-state" id="menuBtn">Menu</label></nav>
<div class="menu"><a href="#panel-home">🏠 Home</a><a href="#panel-features">✨ Features</a><a href="#panel-faq">❓ FAQ</a></div>
<section class="hero"><h1>${title}</h1><p>A clean, working page built for your request — real sections, working buttons, phone-friendly layout.</p>
<input id="search" placeholder="Search sections…" aria-label="Search sections"><br><br><a class="cta" id="ctaBtn" href="#panel-features">Get started</a><p id="msg" role="status"></p></section>
<div class="tabs"><label for="tab-home">🏠 Home</label><label for="tab-features">✨ Features</label><label for="tab-faq">❓ FAQ</label></div>
<main class="panel" id="panel-home"><div class="cards">
<article class="card"><h3>👋 Welcome</h3><p>Everything on this page works by tap — tabs, menu and buttons — even before any script loads.</p></article>
<article class="card"><h3>📱 Phone friendly</h3><p>Responsive cards, sticky header and large tap targets for mobile use.</p></article>
<article class="card"><h3>💬 Ask Memo</h3><p>Say “make it blue” or “add prices” and Memo rebuilds this page with your change.</p></article>
</div></main>
<main class="panel" id="panel-features"><div class="cards" id="cards">
<article class="card"><h3>✨ Quality first</h3><p>Checked layout, readable text, touch-friendly controls and no placeholder content.</p></article>
<article class="card"><h3>⚡ Fast and simple</h3><p>One self-contained page that opens instantly and works offline after load.</p></article>
<article class="card"><h3>🔒 Private by design</h3><p>Nothing you type here leaves this page.</p></article>
<article class="card"><h3>🎨 Easy to change</h3><p>Colours, sections and prices can be rebuilt in one ask.</p></article>
</div></main>
<main class="panel" id="panel-faq"><div class="faq">
<details open><summary>How do I change this page?</summary><p>Ask Memo in chat — for example “add prices” or “make it blue” — and it rebuilds the page.</p></details>
<details><summary>Does it work on my phone?</summary><p>Yes. It is designed phone-first with large tap targets and no sideways scrolling.</p></details>
<details><summary>Can I share it?</summary><p>Use Memo’s Publish button on this build to get a shareable link.</p></details>
</div></main>
<footer>Built by Memo Ai · ${title}</footer>
<script>
(function(){'use strict';function $(id){return document.getElementById(id);}
var cta=$('ctaBtn');if(cta)cta.addEventListener('click',function(){var f=$('tab-features');if(f)f.checked=true;if($('msg'))$('msg').textContent='✅ Started — features below, or ask Memo to customise this page.';});
var menu=$('menuBtn');if(menu)menu.addEventListener('click',function(){if($('msg'))$('msg').textContent='Menu: Home · Features · FAQ — tap a tab below.';});
var search=$('search');if(search)search.addEventListener('input',function(e){var q=e.target.value.toLowerCase();document.querySelectorAll('.card').forEach(function(c){c.style.display=c.textContent.toLowerCase().includes(q)?'':'none';});});
})();
</script></body></html>` };
  }
  return null;
}
