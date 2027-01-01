// Memo Ai v85 — next-level hub: visible planner, multi-tool one ask,
// self-test/health auto-fix suggestions, speed metrics, capability map.
// Pure logic, no keys, no network. Mobile-first, free.
(function () {
  'use strict';
  var APPROVAL = /\b(send|post|publish|delete|buy|pay|book|star|fork|push|email|message|share publicly)\b/i;
  function splitMultiAsk(text) {
    var s = String(text || '').trim();
    if (!s) return [];
    var parts = s.split(/\s*(?:;|\n+|\s\+\s|,\s*(?:and\s+)?|\s+and\s+(?=(?:what|convert|weather|time|capital|latest|search|remind|add)\b)|\s+and then\s+|\s+then\s+|\s+also\s+)\s*/i)
      .map(function (p) { return p.replace(/^\d+[.)]\s*/, '').trim(); })
      .filter(function (p) { return p.length > 2; });
    return parts.length > 1 ? parts.slice(0, 5) : [s];
  }
  function classify(part) {
    var t = String(part || '').toLowerCase();
    if (/weather|forecast|currency|exchange|usd|inr|capital of|population|time in|latest news|airport code/.test(t)) return 'world';
    if (/remind|task|todo|add bill|expense|checklist|countdown|focus/.test(t)) return 'local';
    if (/remember|forget|my memory|what do you remember/.test(t)) return 'memory';
    if (/github|repo|skill scout|social|research|trending/.test(t)) return 'plugin';
    if (/build|website|game|app|dashboard|map|3d|code|script/.test(t)) return 'build';
    if (/image|photo|picture|draw|voice|speak|listen/.test(t)) return 'media';
    if (/search|latest|news|price|who won|today/.test(t)) return 'browse';
    if (/sheet|excel|csv|table|doc|slides|presentation|pdf/.test(t)) return 'files';
    return 'chat';
  }
  function isComplex(text) {
    var s = String(text || '');
    return splitMultiAsk(s).length > 1 || s.length > 140 ||
      /\b(build|plan|research|compare|analyse|analyze|step by step|website|dashboard|report|itinerary)\b/i.test(s);
  }
  function planSteps(text, ctx) {
    ctx = ctx || {};
    var parts = splitMultiAsk(text);
    var steps = [{ kind: 'plan', label: 'Plan: ' + parts.length + ' part' + (parts.length > 1 ? 's' : '') + ', pick best free tool/model for each', status: 'running' }];
    parts.forEach(function (p, i) {
      var tool = classify(p);
      steps.push({ kind: 'tool', label: 'Step ' + (i + 1) + ' · ' + tool + ': ' + p.slice(0, 64), status: 'running', tool: tool, needsApproval: APPROVAL.test(p) });
    });
    if (ctx.hasFiles) steps.push({ kind: 'tool', label: 'Read attached file/photo first', status: 'running', tool: 'files' });
    steps.push({ kind: 'check', label: 'Check: quality, format, sources before showing', status: 'running' });
    return steps;
  }
  function capabilityMap() {
    return [
      ['Chat & reasoning', 'best free model auto-switch, reviewed answers'],
      ['Build', 'mobile websites, games, dashboards, maps, 3D previews'],
      ['Browse & world', 'live search, source cards, weather, currency, news, airports'],
      ['Files & docs', 'PDF/text/photo OCR, tables to CSV/Excel, Word/Slides, zip'],
      ['Image & voice', 'free image generation, vision, dictation, voice notes, sherpa offline'],
      ['Memory & projects', 'approval-first memory, projects with instructions, people, goals'],
      ['Automations', 'tasks, reminders, push, daily briefing, bills, habits, focus'],
      ['Connect', 'GitHub star/fork/Actions, Google Gmail/Calendar read-only, publish/share link'],
      ['Offline & speed', 'knowledge pack, airport codes, cached answers, local tools, speed report'],
      ['Self-test', 'health check with fix suggestions, provider speed/error log']
    ];
  }
  function speedMetrics(samples) {
    var rows = (samples || []).filter(function (x) { return x && Number(x.ms) > 0; });
    if (!rows.length) return { count: 0, avgMs: 0, p50Ms: 0, fastest: null, text: 'No replies timed yet. Ask anything, then say "speed report".' };
    var sorted = rows.slice().sort(function (a, b) { return a.ms - b.ms; });
    var avg = Math.round(rows.reduce(function (a, x) { return a + Number(x.ms); }, 0) / rows.length);
    var p50 = Math.round(sorted[Math.floor(sorted.length / 2)].ms);
    var fast = sorted[0];
    return { count: rows.length, avgMs: avg, p50Ms: p50, fastest: fast,
      text: rows.length + ' replies timed · average ' + (avg / 1000).toFixed(1) + 's · typical ' + (p50 / 1000).toFixed(1) + 's · fastest ' + (fast.ms / 1000).toFixed(1) + 's (' + (fast.provider || 'Memo') + ')' };
  }
  function selfTest(state) {
    state = state || {};
    var checks = [];
    function add(name, ok, fix, action, optional) { checks.push({ name: name, ok: !!ok, optional: !!optional, fix: ok ? '' : fix, action: ok ? '' : (action || '') }); }
    add('Online', state.online !== false, 'You are offline — local tools, knowledge and cached answers still work.', 'offline');
    add('Free keys saved (' + (state.keysReady || 0) + '/4)', (state.keysReady || 0) >= 1, 'Add one free key in Settings → AI connection for best models. Free Instant still works without.', 'keys');
    add('All 4 providers ready', (state.keysReady || 0) >= 4, 'Add missing free keys so Memo can auto-switch when one is busy.', 'keys', true);
    add('Storage healthy', state.storageOk !== false, 'Storage is full/blocked — export a backup, then clear old chats.', 'storage');
    add('Push reminders', !!state.pushReady, 'Install Memo to home screen, then Settings → Enable push reminders.', 'push', true);
    add('GitHub connected', !!state.github, 'Optional: add GitHub token in Settings for star/fork/Actions (approval each time).', 'github', true);
    add('Google connected', !!state.google, 'Optional: add Google client ID + Connect for read-only Gmail/Calendar.', 'google', true);
    add('Backend publish/sync', !!state.backend, 'Optional: backend key only for publish/share, sync and push. NVIDIA does not need it.', 'backend', true);
    add('Memory approvals clear', !(state.pendingMemory > 0), (state.pendingMemory || 0) + ' memory suggestion(s) waiting — approve/reject in Settings → Memory.', 'memory');
    add('No recent provider errors', !(state.recentErrors > 2), 'Providers erroring — Memo auto-switches; check Health & logs, retry in a minute.', 'health');
    var core = checks.filter(function(c){return !c.optional;}); var passed = core.filter(function (c) { return c.ok; }).length;
    return { score: Math.round(passed / Math.max(1,core.length) * 100), passed: passed, total: core.length, checks: checks,
      fixes: checks.filter(function (c) { return !c.ok; }) };
  }
  function command(text) {
    var t = String(text || '').trim().toLowerCase().replace(/[?.!]+$/, '');
    if (/^(self ?test|health check|check yourself|diagnose|fix yourself)$/.test(t)) return 'selftest';
    if (/^(what can you do|next level|capabilities|all features|show capabilities)$/.test(t)) return 'capabilities';
    if (/^(speed report|how fast|speed test)$/.test(t)) return 'speed';
    if (/^(connect status|connection status|what is connected)$/.test(t)) return 'connect';
    if (/^(offline status|am i offline|offline mode)$/.test(t)) return 'offline';
    return '';
  }
  window.MemoNext = { splitMultiAsk: splitMultiAsk, classify: classify, isComplex: isComplex,
    planSteps: planSteps, capabilityMap: capabilityMap, speedMetrics: speedMetrics,
    selfTest: selfTest, command: command };
})();
