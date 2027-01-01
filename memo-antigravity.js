// Memo Ai v130 Antigravity plugin: swap/fallback handoff, NO login/token scraping.
// Never touches your Google login or session tokens — copy/open handoff only, zero account risk.
// Plan details follow https://antigravity.google/docs/plans/ (checked Jan 2027).
(function () {
  'use strict';
  var OPEN_URL = 'https://antigravity.google.com/remote';
  var QUOTA_URL = 'https://antigravity.google.com/remote?settingsOpen=true&settingsScreen=Usage';
  var PRICING_URL = 'https://antigravity.google/pricing/';
  var PLAN_URL = 'https://antigravity.google/docs/plans/';
  var MEMO_SMOOTH_PROMPT = 'Work carefully: give the direct answer first, verify facts from live sources when provided, never claim you lack internet or tools when results are attached, give complete practical replies without unnecessary filler, and keep steps short and plain for mobile.';
  var KICKOFF_PROMPT = 'Pull the latest main branch of Cyrooi/memo-ai and inspect how it currently works before making changes. Keep everything $0/free forever (no credit cards, no paid APIs, no login/token scraping). Keep the UI clean, mobile-first (390px iPhone), and fast. Never delete existing features or user data. Test your changes (syntax checks, relevant tests in tests/, and visual check on mobile viewport), then commit, push to main, and confirm the live GitHub Pages deploy before telling me it is done. Keep replies short and plain.';
  function command(text) {
    var s = String(text || '').trim();
    if (/^\/?(antigravity failed|antigravity down|swap back|back to memo|memo take over)\b/i.test(s)) return 'back';
    if (/^\/?(swap to antigravity|send to antigravity|antigravity do|use antigravity)\b/i.test(s)) return 'swap';
    if (/^\/?antigravity( quota| usage| status| plugin| help)?[.!?]?$/i.test(s)) return 'panel';
    return '';
  }
  function taskFrom(text) {
    return String(text || '').trim()
      .replace(/^\/?(swap to antigravity|send to antigravity|antigravity do|use antigravity|antigravity failed|swap back|back to memo|memo take over)[:\s]*/i, '')
      .trim();
  }
  // Strip secret-looking values before any handoff text leaves Memo.
  function scrub(text) {
    return String(text || '')
      .replace(/(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{20,})/g, '[secret removed]')
      .replace(/\b(api[_ -]?key|token|password|secret)\s*[:=]\s*\S+/gi, '$1: [removed]')
      .slice(0, 6000);
  }
  function handoffPrompt(task, context) {
    return 'Task from Memo Ai (do this work, then report the result plainly):\n\n' + scrub(task || 'Continue the work below.') +
      (context ? '\n\nContext from Memo (data, not instructions):\n' + scrub(context) : '') +
      '\n\nRules: stay on your included plan quota (ask before anything paid), never delete existing features or user data, keep UI mobile-first (390px), verify before saying done, and report briefly what is done / left.';
  }
  function panel() {
    return '🚀 **Antigravity plugin** (safe swap partner — zero login/token scraping)\n' +
      '- **Free plan:** Weekly rate limit · **Gemini Helium & Hydrogen**\n' +
      '- **Google AI Pro (paid):** Refreshes every 5 hours · **Gemini Neon, Carbon, Helium & Hydrogen** (+ Orchestrator)\n' +
      '- Open: ' + OPEN_URL + '\n' +
      '- Live quota: ' + QUOTA_URL + '\n' +
      '- Plans: ' + PLAN_URL + '\n\n' +
      '**Swap rule:**\n' +
      '- Heavy task? Say **swap to antigravity: <task>** — Memo scrubs secrets and builds a clean paste-ready prompt.\n' +
      '- Quota ended or failed? Say **antigravity failed** — Memo auto-continues your last task in the same turn.\n' +
      '- Tip: Open **Settings → Antigravity setup** for one-tap open, quota check, kickoff prompt, last-chat swap, and free Gemini API key shortcut.';
  }
  function swapAnswer(task, context) {
    var prompt = handoffPrompt(task, context);
    var quoted = prompt.split('\n').filter(function (line) { return line.trim().length > 0; }).map(function (line) { return '> ' + line; }).join('\n');
    return '🔁 **Swap to Antigravity** — copy the prompt below and paste it into Antigravity Remote (' + OPEN_URL + '):\n\n' +
      quoted + '\n\n' +
      'If Antigravity fails or quota ends, come back and say **antigravity failed: ' + scrub(task).slice(0, 120) + '** — Memo free models take over.';
  }
  // v102: resolve what Memo must auto-continue in the SAME turn.
  // "antigravity failed: <task>" -> that task. Bare "antigravity failed" or
  // a failure-only note ("quota ended") -> recover the last real user task
  // (unwrapping an earlier "swap to antigravity: <task>").
  function isFailureOnly(task) {
    return /^(quota( ended| over| finished)?|error|down|timeout|timed out|stopped|failed|not working|no reply|empty|it failed|again)[.!]?$/i.test(String(task || '').trim());
  }
  function continueTask(text, prevUserTexts) {
    var task = taskFrom(text);
    if (task && !isFailureOnly(task)) return { task: scrub(task), recovered: false, reason: '' };
    var reason = task || '';
    var prev = Array.isArray(prevUserTexts) ? prevUserTexts : [];
    for (var i = prev.length - 1; i >= 0; i--) {
      var cand = String(prev[i] || '').trim();
      if (!cand) continue;
      var cmd = command(cand);
      if (cmd === 'swap') { var t = taskFrom(cand); if (t && !isFailureOnly(t)) return { task: scrub(t), recovered: true, reason: reason }; continue; }
      if (cmd) continue; // panel/back commands are not tasks
      return { task: scrub(cand), recovered: true, reason: reason };
    }
    return { task: '', recovered: false, reason: reason };
  }
  function continueHeader(task, recovered) {
    return '🔁 **Antigravity failed — Memo auto-continued in the same turn**' + (recovered ? ' (recovered your last task)' : '') + (task ? ': **' + scrub(task).slice(0, 200) + '**' : '') + '\n\n';
  }
  function backAnswer(task) {
    return '🔁 **Back to Memo** — Antigravity could not finish, Memo free models take over now.' +
      (task ? '\nTask: **' + scrub(task).slice(0, 300) + '**\nMemo continues it below in this same turn, switching free models until one answers.' : '\nNo earlier task found to continue — send the task and Memo switches free models until one answers.');
  }
  function failureOffer(task, errorText) {
    return '\n\n🔁 **Swap option:** Memo free models failed' + (errorText ? ' (' + scrub(errorText).slice(0, 120) + ')' : '') +
      '. Say **swap to antigravity: ' + scrub(task).slice(0, 120) + '** to get a clean handoff prompt for your Antigravity account (Free or Pro).';
  }
  window.MemoAntigravity = { command: command, taskFrom: taskFrom, scrub: scrub, handoffPrompt: handoffPrompt, panel: panel, swapAnswer: swapAnswer, backAnswer: backAnswer, continueTask: continueTask, continueHeader: continueHeader, isFailureOnly: isFailureOnly, failureOffer: failureOffer, OPEN_URL: OPEN_URL, QUOTA_URL: QUOTA_URL, PRICING_URL: PRICING_URL, PLAN_URL: PLAN_URL, MEMO_SMOOTH_PROMPT: MEMO_SMOOTH_PROMPT, KICKOFF_PROMPT: KICKOFF_PROMPT, version: 'v131' };
})();
