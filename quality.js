// Memo Ai v63 quality routing + build gate. Pure helpers, unit-testable.
// Free models only. Weak/fast models are for trivial chat, never first
// choice for builds, code, 3D, maps, games or complex reasoning.

export const MODEL_LADDERS = {
  openrouter: {
    build: ['z-ai/glm-5.3:free', 'recursive/flint-v1.1:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'prime-intellect/intellect-4:free', 'openrouter/free'],
    complex: ['z-ai/glm-5.3:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'prime-intellect/intellect-4:free', 'openrouter/free'],
    standard: ['openrouter/free', 'google/gemma-4-31b-it:free'],
    trivial: ['openrouter/free']
  },
  nvidia: {
    build: ['z-ai/glm-5.3-flash', 'nvidia/nemotron-3.5-lightning-30b-a3b'],
    complex: ['z-ai/glm-5.3-flash', 'nvidia/nemotron-3.5-lightning-30b-a3b'],
    standard: ['nvidia/nemotron-3.5-lightning-30b-a3b'],
    trivial: ['nvidia/nemotron-3.5-lightning-30b-a3b']
  },
  google: {
    build: ['gemini-flash-latest', 'gemini-flash-lite-latest'],
    complex: ['gemini-flash-latest', 'gemini-flash-lite-latest'],
    standard: ['gemini-flash-lite-latest', 'gemini-flash-latest'],
    trivial: ['gemini-flash-lite-latest']
  },
  groq: {
    build: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    complex: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    standard: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
    trivial: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b']
  },
  cerebras: { build: ['llama-3.3-70b'], complex: ['llama-3.3-70b'], standard: ['llama-3.3-70b'], trivial: ['llama-3.3-70b'] },
  mistral: { build: ['mistral-small-latest'], complex: ['mistral-small-latest'], standard: ['mistral-small-latest'], trivial: ['mistral-small-latest'] },
  cohere: { build: ['command-a-plus-05-2026'], complex: ['command-a-plus-05-2026'], standard: ['command-a-plus-05-2026'], trivial: ['command-a-plus-05-2026'] },
  llm7: { build: ['gemma4:31b'], complex: ['gemma4:31b'], standard: ['gemma4:31b'], trivial: ['gemma4:31b'] }
};

// Global quality rank (lower = try first) for build/complex tasks.
const RANK = [
  ['openrouter', 'z-ai/glm-5.3:free'],
  ['openrouter', 'recursive/flint-v1.1:free'],
  ['nvidia', 'z-ai/glm-5.3-flash'],
  ['google', 'gemini-flash-latest'],
  ['groq', 'openai/gpt-oss-120b'],
  ['openrouter', 'nvidia/nemotron-3-ultra-550b-a55b:free'],
  ['openrouter', 'prime-intellect/intellect-4:free'],
  ['cerebras', 'llama-3.3-70b'],
  ['cohere', 'command-a-plus-05-2026'],
  ['nvidia', 'nvidia/nemotron-3.5-lightning-30b-a3b'],
  ['openrouter', 'openrouter/free'],
  ['mistral', 'mistral-small-latest'],
  ['llm7', 'gemma4:31b'],
  ['google', 'gemini-flash-lite-latest'],
  ['groq', 'openai/gpt-oss-20b']
];
export function modelQualityRank(providerId, model) {
  const i = RANK.findIndex(([p, m]) => p === providerId && m === model);
  if (i >= 0) return i;
  if (/20b|lite|nano|1\.7b|small/i.test(String(model || ''))) return 90;
  return 50;
}
export function isWeakModel(model) {
  return /gpt-oss-20b|flash-lite|nano|lfm-3-1\.7b/i.test(String(model || ''));
}

export function classifyTask(text = '', { hasSources = false, hasImages = false } = {}) {
  const t = String(text || '').trim();
  const lower = t.toLowerCase();
  const buildVerb = /\b(build|make|create|design|develop|code|generate|draw|show me|give me)\b/.test(lower);
  const visual = /\b(3d|map|globe|game|website|web ?page|web ?app|app ui|dashboard|calculator|tool|chart|simulation|animation|interactive|landing page|portfolio|snake|tetris|car|airports?)\b/.test(lower);
  const editBuild = /\b(fix|improve|change|add|make it|update)\b/.test(lower) && /\b(build|map|game|website|page|app|3d|car|preview|it)\b/.test(lower);
  let kind = 'chat';
  if (/\b(map|globe|airports?|india|world|route)\b/.test(lower) && (visual || buildVerb)) kind = 'map3d';
  else if (/\bgame|snake|tetris|flappy|racing\b/.test(lower)) kind = 'game';
  else if (/\bdashboard|chart|analytics|tracker\b/.test(lower)) kind = 'dashboard';
  else if (/\bwebsite|web ?page|landing page|portfolio\b/.test(lower)) kind = 'website';
  else if (visual && buildVerb) kind = 'build';
  if ((buildVerb && visual) || editBuild && visual || kind !== 'chat' && buildVerb) {
    return { tier: 'build', kind: kind === 'chat' ? 'build' : kind, reason: 'visual build' };
  }
  const code = /\b(code|function|bug|debug|algorithm|api|sql|python|javascript|typescript|regex|script)\b/.test(lower);
  const complexWords = /\b(compare|analyse|analyze|strategy|plan|explain in detail|pros and cons|step by step|research|why does|how does|architecture|optimise|optimize|business|itinerary)\b/.test(lower);
  if (code || complexWords || hasSources || hasImages || t.length > 600) {
    return { tier: 'complex', kind: hasSources ? 'browse' : code ? 'code' : 'complex', reason: hasSources ? 'browsing synthesis' : 'complex/code' };
  }
  if (t.length <= 80 && !/\?/.test(t.slice(0, -1)) && /\b(hi|hello|hey|thanks|thank you|ok|okay|yes|no|bye|good morning|good night)\b/.test(lower)) {
    return { tier: 'trivial', kind: 'chat', reason: 'trivial' };
  }
  if (t.length <= 60 && /^(what is|who is|when is|translate|meaning of)\b/.test(lower)) {
    return { tier: 'trivial', kind: 'chat', reason: 'short factual' };
  }
  return { tier: 'standard', kind: 'chat', reason: 'standard' };
}

export function modelsForTask(providerId, task, userOverride = '', defaultModel = '') {
  const tier = task?.tier || 'standard';
  const ladder = MODEL_LADDERS[providerId]?.[tier] || [defaultModel].filter(Boolean);
  const out = [];
  const push = (m) => { if (m && !out.includes(m)) out.push(m); };
  // A user override is respected, but a weak saved model must not lead a
  // build/complex task — quality ladder goes first, override stays as fallback.
  if (userOverride && !(tier !== 'trivial' && isWeakModel(userOverride))) push(userOverride);
  ladder.forEach(push);
  if (userOverride) push(userOverride);
  if (defaultModel) push(defaultModel);
  const cap = tier === 'build' ? 4 : tier === 'complex' ? 3 : tier === 'standard' ? 2 : 1;
  return out.slice(0, cap);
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
  const common = [
    'QUALITY SCAFFOLD (follow exactly; this is how a top result is built):',
    '- One complete self-contained HTML file. Full-viewport layout (100dvh), no page scroll, works at 390x844 phone size first.',
    '- Real content and real data only. No placeholder, no lorem, no single black shape, no tiny object lost in empty space. Main subject fills 70-90% of the preview.',
    '- Bright readable colours on a light or rich gradient background. Never a mostly-black canvas. Add a title bar, labels, and a small hint line.',
    '- Touch + mouse controls that visibly work: drag to rotate/pan, pinch or buttons to zoom, tap targets at least 44px.',
    '- Handle resize. requestAnimationFrame loop. No console errors. Test every variable is defined before use.',
    '- For Three.js: exactly the cdnjs r128 global THREE script, PerspectiveCamera fov 45 positioned to frame the subject, hemisphere + directional light with shadows off, antialias true, renderer clear colour a sky/gradient tone (never black), fog optional.'
  ];
  if (kind === 'map3d') {
    common.push(
      '- MAP DATA: use these real simplified India outline [lon,lat] points, projected x=(lon-82.5)*1.6, z=-(lat-21.5)*1.6, drawn as an extruded THREE.Shape (depth 0.35, warm land colour like #f2c879 with darker edge), on a soft blue ground/sea plane. The outline MUST look like India (Kashmir top, Gujarat left, Kanyakumari bottom tip, Northeast right).',
      `INDIA_OUTLINE=${JSON.stringify(INDIA_OUTLINE)}`,
      '- City markers: glowing spheres + text sprites/labels for at least these real cities [name, airport code, lon, lat]:',
      `CITIES=${JSON.stringify(INDIA_CITIES)}`,
      '- If a car/vehicle is asked: build it from primitives (rounded body box, cabin box with glass material, 4 cylinder wheels rotated z 90deg, headlights), bright colour (red/orange), scale so it is clearly visible (about 1.2 units long), place it ON the land, add on-screen drive buttons (forward/left/right/back) plus keyboard arrows and drag-to-orbit; show nearest city name as it moves. Roads: draw 3-4 curved lines connecting major cities.',
      '- Camera starts framing all of India. Add zoom +/- and reset buttons.'
    );
  } else if (kind === 'game') {
    common.push('- GAME: start screen with title + Play, score, lives/level, game-over + restart, touch buttons AND keyboard, sound-free, 60fps canvas, difficulty increases, no dead buttons.');
  } else if (kind === 'dashboard') {
    common.push('- DASHBOARD: header, 3-4 KPI cards with real-looking numbers, one chart drawn on canvas/SVG with axis labels, a table with 6+ rows, filter/search that actually filters, responsive cards stack on phone.');
  } else if (kind === 'website') {
    common.push('- WEBSITE: hero with headline + CTA, 3 feature cards, a section with real copy (not lorem), footer, sticky nav, smooth scroll, buttons that respond, pleasant not-AI look, no broken images (use CSS gradients/SVG, not external photo URLs).');
  } else {
    common.push('- BUILD: labelled controls, visible state changes for every button, a reset button, and a short hint. Subject large and centred.');
  }
  common.push(`User request: ${String(prompt || '').slice(0, 600)}`);
  return common.join('\n');
}

export function extractHtmlBlock(text = '') {
  const s = String(text || '');
  const fence = s.match(/```(?:html|htm|web|javascript|js)?[^\n]*\n([\s\S]*?)```/i);
  if (fence && /<(!doctype|html|body|div|canvas|section|main|style|script)[\s>]/i.test(fence[1])) return fence[1].trim();
  const doc = s.match(/<!doctype html[\s\S]*<\/html>/i) || s.match(/<html[\s>][\s\S]*<\/html>/i);
  return doc ? doc[0].trim() : '';
}

export function assessBuildQuality(code = '', task = {}, prompt = '') {
  const html = String(code || '');
  const issues = [];
  let score = 100;
  const fail = (msg, pts) => { issues.push(msg); score -= pts; };
  if (!html) return { ok: false, score: 0, issues: ['no HTML build returned'] };
  if (html.length < 2500) fail(`build too small/thin (${html.length} chars) — needs real scene/content`, 30);
  if (!/<title[^>]*>[^<]{3,}<\/title>/i.test(html)) fail('missing <title>', 8);
  if (!/viewport/i.test(html)) fail('missing mobile viewport', 8);
  if (/lorem|placeholder|coming soon|TODO/i.test(html)) fail('placeholder content present', 25);
  const blackBg = /(background(?:-color)?\s*:\s*(#000\b|#000000|black|rgb\(0,\s*0,\s*0\))|setClearColor\(\s*0x000000|scene\.background\s*=\s*new THREE\.Color\(0x000000\))/i.test(html);
  const lightScene = /(HemisphereLight|AmbientLight|DirectionalLight|linear-gradient|#(?:87ceeb|e0f2fe|bae6fd|fef3c7|fff7ed|f8fafc))/i.test(html);
  if (blackBg && !lightScene) fail('mostly-black canvas/background (the black-trapezoid failure)', 35);
  if ((task.kind === 'map3d' || /3d|three/i.test(prompt))) {
    if (!/THREE\./.test(html)) fail('3D asked but no THREE scene', 30);
    if (!/(PerspectiveCamera)/.test(html)) fail('no PerspectiveCamera framing', 12);
    if (!/(HemisphereLight|AmbientLight|DirectionalLight)/.test(html)) fail('no scene lighting', 15);
    if (!/(requestAnimationFrame|animate\s*\()/.test(html)) fail('no animation loop', 12);
    const meshes = (html.match(/new THREE\.Mesh/g) || []).length;
    if (meshes < 4) fail(`too few 3D objects (${meshes} meshes) — scene will look empty`, 20);
  }
  if (task.kind === 'map3d') {
    const coords = (html.match(/\[\s*\d{2}\.\d+\s*,\s*\d{2}\.\d+\s*\]/g) || []).length;
    if (coords < 15) fail(`map lacks real geography data (only ${coords} coordinate pairs)`, 30);
    if (!/(Chennai|MAA|Delhi|DEL|Mumbai|BOM)/.test(html)) fail('map has no real city/airport labels', 15);
    if (/car|vehicle|drive/i.test(prompt) && !/(wheel|drive|forward|arrow)/i.test(html)) fail('movable car asked but no wheels/drive controls', 20);
  }
  if (!/(addEventListener|onclick|ontouch|pointerdown|touchstart)/i.test(html)) fail('no interaction handlers', 18);
  if (!/(button|input|select)/i.test(html)) fail('no visible controls', 10);
  // Syntax-check inline scripts (strip module imports/exports first).
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (const src of scripts) {
    const cleaned = src.replace(/^\s*import[\s\S]*?;?\s*$/gm, '').replace(/^\s*export\s+/gm, '');
    try { new Function(cleaned); } catch (e) { fail(`script syntax error: ${String(e.message || e).slice(0, 90)}`, 35); break; }
  }
  score = Math.max(0, score);
  return { ok: score >= 70 && !issues.some((i) => /black|no HTML|syntax|geography/.test(i)), score, issues };
}

export function assessAnswerQuality(text = '', task = {}, sourceCount = 0) {
  const s = String(text || '').trim();
  const issues = [];
  if (s.length < 120) issues.push('answer too short/thin for a complex question');
  if (/as an ai|i (?:cannot|can't) (?:browse|access)|no internet/i.test(s)) issues.push('false capability refusal');
  if (task.kind === 'browse' && sourceCount > 0 && !/\[\d+\]/.test(s)) issues.push('browsing answer missing [1] citations');
  if (/^```(?:json)?\s*[\[{]/m.test(s)) issues.push('raw JSON/code dump instead of a proper result');
  if ((s.match(/https?:\/\//g) || []).length > 3) issues.push('raw URL dump');
  return { ok: issues.length === 0, issues };
}
