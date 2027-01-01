// Memo v150 Antigravity inside Memo bridge.
// Rule: Antigravity first always for model work. Other/free models only
// after failure, explicit offline, queue timeout, or slow threshold:
// small queued/working >90s, big queued/working >5min. Exact-local builds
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

  function classifyRoute(text) {
    var s = String(text || '').trim(); var low=s.toLowerCase();
    if (!s) return {route:'local',kind:'empty'};
    if (/square circle|perpetual motion|exact winning lottery|predict.*lottery/i.test(s)) return {route:'instant',kind:'impossible'};
    if (/^\s*1\)/.test(s) && /(capital of france|weather)/i.test(s) && /\d+\s*[x*]\s*\d+/.test(s)) return {route:'instant',kind:'numbered'};
    if (/\btetris\b/i.test(s) && /\b(build|make|create|play|game|website)\b/i.test(s)) return {route:'instant',kind:'tetris'};
    if (/\d+(?:\.\d+)?\s*[A-Z]{3}\s+(?:to|in)\s+[A-Z]{3}/i.test(s)) return {route:'instant',kind:'currency'};
    if (/weather (?:in|at) [A-Za-z ]+/i.test(s) && s.length<80) return {route:'instant',kind:'weather'};
    if (/^(hi|hello|hey|thanks|thank you|ok|okay)[!. ]*$/i.test(s)) return {route:'instant',kind:'greeting'};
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
  function slowThresholdMs(kind, task) {
    return isBigKind(kind, task) ? 5 * 60 * 1000 : 90 * 1000;
  }
  // Pure routing decision, unit-tested with mock jobs. Antigravity stays
  // first: no fallback while it is queued/working inside the threshold.
  function fallbackDecision(opts) {
    opts = opts || {};
    var job = opts.job || {};
    var status = opts.status || job.status || 'queued';
    var startedAt = Number(opts.startedAt || job.startedAt || job.createdAt || 0);
    var now = Number(opts.now || Date.now());
    var thresholdMs = slowThresholdMs(opts.kind || job.kind, opts.task);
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
      : 'Antigravity is slow (' + (big ? '>5 min' : '>90s') + ')';
    return why + ' — using free fallback models now. If Antigravity finishes later, its result will be added here.';
  }
  function jobPrompt(task, kind) {
    return 'You are Antigravity doing ONE big task for Memo Ai mobile. Do the work fully, test it, then reply with ONLY the final result for the phone chat (no process, no code dump unless the result is a web page).\n' +
      'If the result is visual/interactive (house layout, website, game, design), write ONE self-contained mobile-first HTML file named result.html in the current folder (inline CSS/JS, no external requests, touch-friendly, labels never clipped, works at 390px width) and keep your text reply to a short plain summary.\n' +
      'Rules: free/Pro quota only, nothing paid, never delete features or data, exact subject asked, outstanding quality not basic boxes.\n' +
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
  root.MemoBridge = { classifyBigWork: classifyBigWork, classifyRoute: classifyRoute, scrub: scrub, jobPrompt: jobPrompt, statusText: statusText, setupText: setupText, resultContent: resultContent, loadPending: loadPending, savePending: savePending, remember: remember, forget: forget, createJob: createJob, pollJob: pollJob, isBigKind: isBigKind, slowThresholdMs: slowThresholdMs, fallbackDecision: fallbackDecision, fallbackNotice: fallbackNotice, PENDING_KEY: PENDING_KEY, version: 'v150' };
})(typeof window !== 'undefined' ? window : globalThis);
