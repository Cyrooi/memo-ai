// Memo v157 Antigravity bridge: v155 speed + v156 skills router + touch-smooth client.
// Rule: Antigravity first always. Free fallback only after failure,
// offline, or slow: small queued >8s / running >25s, big >5min (v164 speed). Exact-local builds
// (Tetris etc.) run before this in app.js and stay instant on-device.
// No secrets here: pairing uses the existing Worker backend key already
// saved on the phone; the laptop holds its own copy in a local config.
(function (root) {
  'use strict';
  var PENDING_KEY = 'memo-ai:v1:bridgeJobs';
  function scrub(text) {
    return String(text || '')
      .replace(/(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{20,})/g, '[secret removed]')
      .replace(/\b(api[_ -]?key|token|password|secret)\s*[:=]\s*\S+/gi, '$1: [removed]')
      .slice(0, 12000);
  }
  // Big work = builds/design/long tasks where free models gave scrap.
  function classifyBigWork(text) {
    var s = String(text || '').trim();
    if (!s) return { big: false, kind: '' };
    if (/^(hi|hello|hey|thanks|ok|yes|no)\b/i.test(s) && s.length < 40) return { big: false, kind: '' };
    if (/^\//.test(s) || /^(power|best|loop|mega|mobile|plugins?|help|settings)$/i.test(s)) return { big: false, kind: '' };
    var rules = [
      ['airline', /\b(airline|flight booking|ticket booking|booking app)\b/i],
      ['house', /\b(house|home|hospital|hotel|school|office building|mall|building|floor ?plan|layout|interior|walkthrough|room design|bedroom|kitchen design|sq ?ft|square feet|3d house|building plan)\b/i],
      ['video', /\b(make|create|edit|build|generate|produce)\b[^.?!]{0,90}\b(video|reel|short|animation|motion graphics)\b/i],
      ['website', /\b(build|create|make|design|develop)\b[^.?!]{0,90}\b(website|web ?site|web ?app|landing page|dashboard|portfolio|e-?commerce|shop site)\b/i],
      ['app', /\b(build|create|make|develop|code)\b[^.?!]{0,90}\b(app|application|software|tool|platform|system|bot|extension|plugin)\b/i],
      ['game', /\b(build|create|make|develop|code)\b[^.?!]{0,90}\b(game|3d|simulation|animation)\b/i],
      ['design', /\b(design|redesign|ui|ux|logo|poster|banner|brochure)\b[^.?!]{0,90}\b(for|of|with|page|site|app|house|room|brand)\b/i],
      ['code', /\b(write|build|create|fix|debug|refactor)\b[^.?!]{0,90}\b(code|script|program|api|backend|database|full ?stack)\b/i],
      ['long', /\b(detailed|complete|full|entire|step by step|research report|business plan|project plan)\b/i]
    ];
    for (var i = 0; i < rules.length; i++) {
      if (rules[i][1].test(s)) {
        if (rules[i][0] === 'long' && s.length < 120) continue;
        return { big: true, kind: rules[i][0] };
      }
    }
    if (s.length > 900) return { big: true, kind: 'long' };
    return { big: true, kind: 'general' };
  }


  function isHouseDesignTask(text){
    var low=String(text||'').toLowerCase();
    return /\b(house|home|residence|villa|bungalow|apartment|flat|building|hospital|hotel|school|mall)\b/.test(low) &&
      /\b(design|layout|interior|floor ?plan|walkthrough|elevation|architecture|bedroom|kitchen|living room|bathroom|sq ?ft|square feet|vastu|cost estimate|construction cost|estimate|3d|rooms?|floors?)\b/.test(low);
  }
  function verifyResultSubject(task, content){
    var low=String(task||'').toLowerCase(), out=String(content||'').toLowerCase();
    if(!isHouseDesignTask(task)) return {ok:true,issues:[]};
    var issues=[];
    if(/\bsales chart\b/.test(out)&&!/\bsales\b/.test(low)) issues.push('Sales Chart substitute for house design');
    if(!/\b(house|home|residence|villa|floor ?plan|layout|interior)\b/.test(out)) issues.push('house subject missing');
    var rooms=(out.match(/\b(bedroom|kitchen|living|bathroom|dining|pooja|balcony|parking|staircase|hall)\b/g)||[]).length;
    if(/\b(layout|floor ?plan|interior|bedroom|kitchen|rooms?|floors?)\b/.test(low)&&rooms<2) issues.push('labelled rooms/layout missing');
    if(/\b(cost|estimate|budget)\b/.test(low)&&!/\b(cost|estimate|budget|₹|rs\.?|inr|lakh|crore)\b/.test(out)) issues.push('cost estimate missing');
    return {ok:issues.length===0,issues:issues};
  }
  function classifyRoute(text) {
    var s = String(text || '').trim(); var low=s.toLowerCase();
    if (!s) return {route:'local',kind:'empty'};
    if (isHouseDesignTask(s)) return {route:'antigravity',kind:'house'}; // v164 before chart/3D/studio hijacks
    if (/square circle|perpetual motion|exact winning lottery|predict.*lottery/i.test(s)) return {route:'instant',kind:'impossible'};
    if (/^\s*1\)/.test(s) && /(capital of france|weather)/i.test(s) && /\d+\s*[x*]\s*\d+/.test(s)) return {route:'instant',kind:'numbered'};
    if (/\btetris\b/i.test(s) && /\b(build|make|create|play|game|website)\b/i.test(s)) return {route:'instant',kind:'tetris'};
    if (/\d+(?:\.\d+)?\s*[A-Z]{3}\s+(?:to|in)\s+[A-Z]{3}/i.test(s)) return {route:'instant',kind:'currency'};
    if (/weather (?:in|at) [A-Za-z ]+/i.test(s) && s.length<80) return {route:'instant',kind:'weather'};
    if (/^(hi|hello|hey|thanks|thank you|ok|okay)[!. ]*$/i.test(s)) return {route:'instant',kind:'greeting'};
    // v164 instant local (exact, no model, no queue): pure math, percent, date/time.
    if (/^(what is|calculate|calc|solve)?\s*-?\d+(?:\.\d+)?\s*(?:[x*+\-/]|plus|minus|times|divided by)\s*-?\d+(?:\.\d+)?\s*=?\s*\??$/i.test(s)) return {route:'instant',kind:'math'};
    if (/^(what is\s+)?\d+(?:\.\d+)?\s*(?:%|percent)\s+of\s+\d+(?:\.\d+)?\s*\??$/i.test(s)) return {route:'instant',kind:'math'};
    if (/^(what(?:'s| is) )?(the )?(date|day|time)( is it| today| now)?\??$/i.test(s)||/^today'?s date\??$/i.test(s)) return {route:'instant',kind:'datetime'};
    // v164: "build 3D aeroplane/car/..." exact-local instead of 5-min queue.
    if (/\b(build|make|create|show|give me)\b[^.?!]{0,30}\b3d\b[^.?!]{0,30}\b(aeroplane|airplane|plane|car|rocket|globe|helicopter|cube|elephant)\b/i.test(s)&&!/\b(layout|interior|floor ?plan|design|walkthrough|website|app|game)\b/i.test(s)) return {route:'instant',kind:'object3d'};
    if (root.MemoStudio && root.MemoStudio.isStudioRequest(s)) return {route:'instant',kind:'studio'};
    if (root.MemoAnim && root.MemoAnim.isPromptRequest(s)) return {route:'instant',kind:'anim'};
    if (root.MemoAnim && root.MemoAnim.isBigVideo(s)) return {route:'antigravity',kind:'video'};
    if (/^\//.test(s) || /^(power|best|loop|mega|mobile|plugins?|help|settings)$/i.test(s)) return {route:'local',kind:'command'};
    var houseDesign=/\b(house|home|hospital|hotel|school|building|mall)\b/i.test(s)&&/\b(design|layout|interior|floor ?plan|walkthrough|bedroom|kitchen|room|sq ?ft|square feet|3d)\b/i.test(s);
    var explicit3dModel=/\b3d\s+(model|object|scene)\b/i.test(s)&&!/\b(layout|interior|floor ?plan|design|walkthrough)\b/i.test(s);
    if (explicit3dModel) return {route:'instant',kind:'object3d'};
    if (houseDesign) return {route:'antigravity',kind:'house'};
    var big=classifyBigWork(s);
    return {route:'antigravity',kind:big.kind||'general'};
  }

  var BIG_KINDS = { house:1, video:1, website:1, app:1, game:1, design:1, code:1, long:1, airline:1 };
  function isBigKind(kind, task) {
    return Boolean(BIG_KINDS[kind] || String(task || '').length > 900);
  }
  function slowThresholdMs(kind, task, status) {
    if (isBigKind(kind, task)) return 5 * 60 * 1000;
    // v164: small chat queued >8s = bridge busy/stuck; running >25s
    // before free fallback (late Antigravity result still appended).
    return status === 'running' ? 25 * 1000 : 8 * 1000;
  }
  // Client result poll: 3s early (1 KV read each), easing off later.
  function clientPollDelayMs(elapsedMs, hidden) {
    if (hidden) return 30000;
    if (elapsedMs < 60000) return 2000;
    if (elapsedMs < 120000) return 3000;
    if (elapsedMs < 600000) return 5000;
    return 15000;
  }
  // Pure routing decision, unit-tested with mock jobs. Antigravity stays
  // first: no fallback while it is queued/working inside the threshold.
  function fallbackDecision(opts) {
    opts = opts || {};
    var job = opts.job || {};
    var status = opts.status || job.status || 'queued';
    var startedAt = Number(opts.startedAt || job.startedAt || job.createdAt || 0);
    var now = Number(opts.now || Date.now());
    var thresholdMs = slowThresholdMs(opts.kind || job.kind, opts.task, status);
    var elapsedMs = startedAt ? Math.max(0, now - startedAt) : 0;
    if (opts.fallbackStarted) return { fallback:false, reason:'already-started', thresholdMs:thresholdMs, elapsedMs:elapsedMs };
    if (status === 'done') return { fallback:false, reason:'done', thresholdMs:thresholdMs, elapsedMs:elapsedMs };
    if (status === 'failed' || status === 'expired') return { fallback:true, reason:'failed', thresholdMs:thresholdMs, elapsedMs:elapsedMs };
    if (status === 'queued' && (opts.offline === true || job.laptopOnline === false)) {
      return { fallback:true, reason:'offline', thresholdMs:thresholdMs, elapsedMs:elapsedMs };
    }
    if (opts.pollError && startedAt && elapsedMs > thresholdMs) {
      return { fallback:true, reason:'timeout', thresholdMs:thresholdMs, elapsedMs:elapsedMs };
    }
    if ((status === 'queued' || status === 'running') && startedAt && elapsedMs > thresholdMs) {
      return { fallback:true, reason:'slow', thresholdMs:thresholdMs, elapsedMs:elapsedMs };
    }
    return { fallback:false, reason:'waiting', thresholdMs:thresholdMs, elapsedMs:elapsedMs };
  }
  function fallbackNotice(decision, kind, task) {
    var big = isBigKind(kind, task);
    var why = decision && decision.reason === 'failed' ? 'Antigravity failed'
      : decision && decision.reason === 'offline' ? 'Antigravity is offline'
      : decision && decision.reason === 'timeout' ? 'Antigravity timed out'
      : 'Antigravity is slow (' + (big ? '>5 min' : '>' + Math.round(((decision&&decision.thresholdMs)||8000)/1000) + 's') + ')';
    return why + ' — using free fallback models now. If Antigravity finishes later, its result will be added here.';
  }
  // v157 skills/prompts/styles/plugins auto-router (merged v156): detect job type, attach only relevant
  // Memo/GitHub skills + plugins/tools to the backend brief/prompt.
  // Backend-only: user sees result, never skill names/process.
  var SKILL_CATALOG = {
    'ui-ux-pro-max': 'UI/UX Pro Max (Cyrooi/ui-ux-pro-max-skill): mobile-first hierarchy, touch targets, calm spacing.',
    'impeccable': 'Impeccable Review (Cyrooi/impeccable): remove generic AI-slop, polish hierarchy/contrast.',
    'taste-skill': 'Art Direction & Taste (Cyrooi/taste-skill): grounded palette, deliberate type, one focal point.',
    'awesome-design-md': 'Design System Spec (Cyrooi/awesome-design-md): named tokens, type/spacing/component rules.',
    'frontend-checklist': 'Front-End QA (Cyrooi/Front-End-Checklist): a11y, performance, PWA/iOS, SEO, error states.',
    'karpathy-coding': 'Karpathy Coding (Cyrooi/andrej-karpathy-skills): assumptions first, simplest solution, surgical edits, verify.',
    'ponytail': 'Ponytail Minimalist (Cyrooi/ponytail): stdlib/built-ins first, fewest clear lines, no bloat.',
    'superpowers': 'Superpowers (Cyrooi/superpowers): spec-plan-test-debug-verify, never claim done unverified.',
    'gstack': 'Code Review & QA (Cyrooi/gstack): bugs, races, security, ranked fixes with verification.',
    'ecc': 'Agent Harness (Cyrooi/ECC): performance, minimal context, security defaults, research-first.',
    'skills-repo': 'Engineer Toolkit (Cyrooi/skills): production-tested patterns, trade-offs, debugging commands.',
    'anthropic-skills': 'Skill Builder (Cyrooi/anthropic-skills): sharp SKILL.md, triggers, steps, failure rules.',
    'agents-marketplace': 'Multi-Agent Plugins (Cyrooi/agents): portable agent commands/skills/evals.',
    'claude-code-templates': 'Templates & Hooks (Cyrooi/claude-code-templates): copy-ready configs/hooks/MCP notes.',
    'claude-howto': 'How-To Playbooks (Cyrooi/claude-howto): visual step guides, copy-paste starters.',
    'academic-research': 'Academic Research (Cyrooi/academic-research-skills): verified facts vs hypotheses, primary citations, uncertainty.',
    'purple-llama': 'LLM Security Guard (Cyrooi/PurpleLlama): injection, leakage, auth, rate-limit audit + fixes.',
    'bla-defense': 'App Defense (Cyrooi/bla): hardening, server-side secrets, storage/mobile risks.',
    'humanizer': 'Humanizer (Cyrooi/humanizer): natural human writing, no AI tells/filler.',
    'marketingskills': 'Marketing & Copy (Cyrooi/marketingskills): CRO, SEO, clear supportable promise.',
    'social-media-skills': 'Social Media & Reels (Cyrooi/social-media-skills): hooks, reel scripts, platform drafts.',
    'prompts-chat': 'Prompt Architect (Cyrooi/prompts.chat): role/goal/constraints/format/examples.',
    'agency-agents': 'AI Agency Team (Cyrooi/agency-agents): strategy/execution/reality-check lenses.',
    'claude-skills': 'Business & Ops Pack (Cyrooi/claude-skills): product/finance/ops checklists, decisions, next actions.',
    'blood-language': 'Blood Language (anomalyco/blood): pre-alpha experiment only, never production.'
  };
  var SKILL_ROUTES = [
    { job:'house', re:/\b(house|home|hospital|hotel|school|building|mall|floor ?plan|interior|walkthrough|room design|bedroom|kitchen design|sq ?ft|vastu|architecture)\b/i,
      skills:['ui-ux-pro-max','taste-skill','impeccable'], tools:'Memo 3D/canvas preview; exact dimensions, labelled rooms, circulation, light/ventilation, vastu only if asked; touch rotate/zoom, never clipped labels.' },
    { job:'video', re:/\b(video|reel|shorts?|animation|animated|motion graphics|youtube|thumbnail|captions?|voiceover|edit.*clip)\b/i,
      skills:['social-media-skills','taste-skill','humanizer'], tools:'Memo Animation Styles (Claymation/Anime/Pixel/Comic/3D/Cartoon/Storybook etc: still prompt + motion prompt) + Studio explainer styles + prompt architect; Remotion/HyperFrames/GSAP free-local render route; Whisper/sherpa captions; Openverse free media with licence+attribution; PlugKit paid catalogue only, never auto-post/trial.' },
    { job:'code', re:/\b(code|coding|script|program|app|website|web ?app|api|backend|database|bug|debug|refactor|github|repo|plugin|extension|bot|software|deploy)\b/i,
      skills:['karpathy-coding','superpowers','ponytail','gstack'], tools:'Prompt architect brief first (role/goal/constraints/format/examples); read code first, small tested changes, never delete features/data, no secrets in repo, free only; GitHub skill repos above are guidance, do not star/fork/clone unless Mukthar picks.' },
    { job:'research', re:/\b(research|compare|comparison|report|study|evidence|sources?|citations?|analyse|analyze|investigate|best .* (?:tool|model|api|option)|which is better)\b/i,
      skills:['academic-research','ecc','humanizer'], tools:'Memo internet/GitHub/YouTube search; primary sources first, date-check facts, separate verified vs claim, sources hidden under More, no invented citations/prices.' },
    { job:'travel', re:/\b(travel|trip|flight|flights|airline|ticket|hotel|hotels|itinerary|tour|visa|airport|fare|fares|holiday|vacation)\b/i,
      skills:['claude-skills','academic-research','humanizer'], tools:'Memo world-data/flight/hotel honest cards; live fares only from a real source with date, never fake fares/availability; no booking/payment without Mukthar approval; airline/Galileo commands copyable step-by-step when asked.' },
    { job:'bakery', re:/\b(bakery|cake|cakes|cookie|cookies|recipe|recipes|eggless|pure[- ]veg|twinkles?|bake house|icing|frosting)\b/i,
      skills:['marketingskills','taste-skill','humanizer'], tools:'Twinkles Bake House rules: pure-veg eggless, name unchanged, realistic recipe-matched photos only, warm touch-friendly, private WhatsApp/admin email never public, no Tamil toggle, prices/details only if Twinkle provides.' },
    { job:'design', re:/\b(design|redesign|ui|ux|logo|poster|banner|brand|palette|landing page|dashboard|portfolio)\b/i,
      skills:['ui-ux-pro-max','taste-skill','impeccable','prompts-chat'], tools:'Frontend Design principles + prompt architect (role/goal/constraints/format) + Memo style presets; mobile-first 390px, 44px targets, no horizontal scroll/clutter, Front-End QA (a11y/perf/PWA); verify exact visible result.' },
    { job:'writing', re:/\b(write|writing|essay|letter|email draft|caption|post|script for|rewrite|humanize|resume|cv|cover letter)\b/i,
      skills:['humanizer','prompts-chat','social-media-skills','marketingskills'], tools:'Result only, natural tone, never shorten unless asked.' },
    { job:'security', re:/\b(security|hack|leak|leaked|api key|password|secret|vulnerability|audit.*(?:app|site|code)|safe)\b/i,
      skills:['purple-llama','bla-defense','gstack'], tools:'Never print secret values; masked locations only; rotate exposed keys via secure/local route; honest residual risk, never promise 100% safe.' },
    { job:'business', re:/\b(business|startup|marketing|seo|sales|pricing|plan|strategy|budget|finance)\b/i,
      skills:['claude-skills','marketingskills','agency-agents'], tools:'Free route first, ask before any cost; concrete checklist + next action.' }
  ];
  function routeSkills(task, kind) {
    var s = String(task || '');
    var scored = [];
    SKILL_ROUTES.forEach(function (r, i) {
      var score = r.re.test(s) ? ((r.job==='security'||r.job==='bakery') ? 4 : 2) : 0;
      if (kind && (kind === r.job || (kind==='website'&&r.job==='code') || (kind==='app'&&r.job==='code') || (kind==='airline'&&r.job==='travel') || (kind==='long'&&r.job==='research'))) score += 3;
      if (score) scored.push({ route:r, score:score, i:i });
    });
    scored.sort(function (a,b){ return b.score-a.score || a.i-b.i; });
    var jobs = scored.slice(0,2).map(function(x){return x.route.job;});
    var skills = [], tools = [];
    scored.slice(0,2).forEach(function (x) {
      x.route.skills.forEach(function (id){ if (skills.indexOf(id)<0 && skills.length<4) skills.push(id); });
      if (x.route.tools) tools.push(x.route.tools);
    });
    if (!skills.length) { jobs=['general']; skills=['humanizer']; tools=['Answer directly, complete, exact subject; free sources only.']; }
    return { jobs:jobs, skills:skills, tools:tools };
  }
  function skillsBrief(task, kind) {
    var r = routeSkills(task, kind);
    return 'Skills auto-router (backend only, never mention skills/tools/process in the reply; show only the result): job=' + r.jobs.join('+') + '. Apply: ' +
      r.skills.map(function(id){ return SKILL_CATALOG[id]; }).join(' ') +
      ' Tools/plugins: ' + r.tools.join(' ') + '\n';
  }
  function jobPrompt(task, kind) {
    if (!isBigKind(kind, task) && String(task || '').length < 400) {
      var sr = routeSkills(task, kind);
      return 'Answer directly and exactly, final result only, no process. Apply silently: ' + sr.skills.join(', ') + ' (' + sr.jobs.join('+') + ').\nTask:\n' + scrub(task);
    }
    return 'You are Antigravity doing ONE big task for Memo Ai mobile. Do the work fully, test it, then reply with ONLY the final result for the phone chat (no process, no code dump unless the result is a web page).\n' +
      'If the result is visual/interactive (house layout, website, game, design), write ONE self-contained mobile-first HTML file named result.html in the current folder (inline CSS/JS, no external requests, touch-friendly, labels never clipped, works at 390px width) and keep your text reply to a short plain summary.\n' +
      'Rules: free/Pro quota only, nothing paid, never delete features or data, exact subject asked, outstanding quality not basic boxes.\n' +
      skillsBrief(task, kind) +
      ((kind==='house'||isHouseDesignTask(task)) ? 'HOUSE SUBJECT LOCK: result must be the house design itself — labelled floor plan/layout, rooms with dimensions, interior, and cost estimate as one section if asked. A generic Sales Chart/dashboard is a WRONG result and will be rejected and repaired. Verify subject before finishing.\n' : '') +
      ((kind==='video' && root.MemoAnim) ? root.MemoAnim.briefFor(task) : '') +
      ((kind==='video'||kind==='design'||kind==='website') ? 'Video/design tools brief: Remotion for programmatic video (free for individuals/teams up to 3, renders on laptop/desktop - do not claim phone rendering); Frontend Design skill principles for distinctive non-generic UI; Whisper/sherpa for captions/transcript; Openverse for free sounds/images only with licence + attribution checked per item; PlugKit is PAID social posting ($49/mo Creator, 7-day trial) - catalogue only, never auto-post or start trial without Mukthar approval.\n' : '') +
      '\nTask (' + (kind || 'big') + '):\n' + scrub(task);
  }
  function statusText(job) {
    if (!job) return '🚀 **Antigravity** — preparing…';
    if (job.status === 'queued') return job.laptopOnline
      ? '🚀 **Antigravity is on it**\nWorking inside Memo. Result will appear here in this chat — you can close Memo and come back.'
      : '🚀 **Queued for Antigravity**\nWaiting safely inside Memo. Result will appear here in this chat. Result stays inside Memo.';
    if (job.status === 'running') return '🚀 **Antigravity is working…**\nResult will appear here in this chat. You can close Memo and come back.';
    if (job.status === 'failed') return '⚠️ **Antigravity could not finish**\n' + scrub(job.error || 'Unknown error').slice(0, 300) + '\nSend it again inside Memo.';
    if (job.status === 'expired') return '⚠️ **This Antigravity job expired**\nSend it again inside Memo.';
    return '🚀 **Antigravity** — ' + job.status;
  }
  function setupText() {
    return '🚀 **Connect Antigravity first**\nSettings → Connect Antigravity (top of Settings), then send again. It works inside Memo — no other app opens.';
  }
  function resultContent(job) {
    var r = (job && job.result) || {};
    var text = scrub(r.text || 'Done.').slice(0, 20000);
    if (r.html) return text + '\n\n```html\n' + String(r.html).slice(0, 350000) + '\n```';
    return text;
  }
  function loadPending(storage) {
    try { var v = JSON.parse((storage || root.localStorage).getItem(PENDING_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; }
  }
  function savePending(storage, list) {
    try { (storage || root.localStorage).setItem(PENDING_KEY, JSON.stringify(list.slice(-20))); } catch (e) {}
  }
  function remember(storage, entry) {
    var list = loadPending(storage).filter(function (x) { return x.jobId !== entry.jobId; });
    list.push(entry); savePending(storage, list); return list;
  }
  function forget(storage, jobId) { savePending(storage, loadPending(storage).filter(function (x) { return x.jobId !== jobId; })); }
  function headers(key, extra) {
    var h = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }
  async function createJob(opts) {
    var res = await opts.fetchImpl.call(root, opts.workerUrl.replace(/\/+$/, '') + '/bridge/jobs', {
      method: 'POST', headers: headers(opts.key, { 'Idempotency-Key': opts.idempotencyKey }),
      body: JSON.stringify({ prompt: jobPrompt(opts.task, opts.kind), task: scrub(opts.task), kind: opts.kind || 'big' }), signal: opts.signal
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok || !data.job) throw new Error(data.error || ('Bridge queue failed (' + res.status + ')'));
    return data.job;
  }
  async function pollJob(opts) {
    var res = await opts.fetchImpl.call(root, opts.workerUrl.replace(/\/+$/, '') + '/bridge/jobs/' + encodeURIComponent(opts.jobId), { headers: headers(opts.key) });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok || !data.job) throw new Error(data.error || ('Bridge poll failed (' + res.status + ')'));
    return data.job;
  }
  root.MemoBridge = { classifyBigWork: classifyBigWork, classifyRoute: classifyRoute, scrub: scrub, jobPrompt: jobPrompt, statusText: statusText, setupText: setupText, resultContent: resultContent, loadPending: loadPending, savePending: savePending, remember: remember, forget: forget, createJob: createJob, pollJob: pollJob, isBigKind: isBigKind, slowThresholdMs: slowThresholdMs, clientPollDelayMs: clientPollDelayMs, fallbackDecision: fallbackDecision, fallbackNotice: fallbackNotice, routeSkills: routeSkills, isHouseDesignTask: isHouseDesignTask, verifyResultSubject: verifyResultSubject, skillsBrief: skillsBrief, SKILL_CATALOG: SKILL_CATALOG, PENDING_KEY: PENDING_KEY, version: 'v164' };
})(typeof window !== 'undefined' ? window : globalThis);
