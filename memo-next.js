// Memo Ai v111 — next-level hub: visible planner, multi-tool one ask,
// self-test/health auto-fix suggestions, speed metrics, capability map.
// Pure logic, no keys, no network. Mobile-first, free.
(function () {
  'use strict';
  var APPROVAL = /\b(send|post|publish|delete|buy|pay|book|star|fork|push|email|message|share publicly)\b/i;
  // Numbered / bulleted / batch prompts are ONE ask: the model must do
  // every item in order in a single answer. Splitting them into tool
  // parts dropped items and produced "Ask this separately" dead ends.
  function isBatchPrompt(text) {
    var s = String(text || '').trim();
    if (!s) return false;
    var numbered = (s.match(/(?:^|\n|\s)(?:\d{1,2}[.)]|\(\d{1,2}\))\s+\S/g) || []).length;
    var bullets = (s.match(/(?:^|\n)\s*[-*•]\s+\S/g) || []).length;
    if (numbered >= 2 || bullets >= 2) return true;
    if (/^(batch|do all|all of these|these tasks|task list|do these|complete all)\b/i.test(s)) return true;
    if (/\b(all at once|in one go|one by one|step by step|do everything|answer all)\b/i.test(s) && s.length > 60) return true;
    return false;
  }
  function splitMultiAsk(text) {
    var s = String(text || '').trim();
    if (!s) return [];
    if (isBatchPrompt(s)) return [s];
    var parts = s.split(/\s*(?:;|\n+|\s\+\s|,\s*(?:and\s+)?|\s+and\s+(?=(?:what|convert|weather|time|capital|latest|search|remind|add)\b)|\s+and then\s+|\s+then\s+|\s+also\s+)\s*/i)
      .map(function (p) { return p.replace(/^\d+[.)]\s*/, '').trim(); })
      .filter(function (p) { return p.length > 2; });
    return parts.length > 1 ? parts.slice(0, 5) : [s];
  }
  function classify(part) {
    var t = String(part || '').toLowerCase();
    if (/weather|forecast|currency|exchange|usd|inr|capital of|population|time in|latest news|airport|iata/.test(t)) return 'world';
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
      ['Year plan', '12-month small-step plan saved as memo + goal, undoable'],
      ['Agent loop', 'small steps, max 8 tools, approval for external tools, undo local writes'],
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

  // ---- v97 year plan: 12 months, small steps, free, on-device ----
  var MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var PHASES=[
    {name:'Foundation',focus:'learn basics, set up, remove blockers',step:'one 25-minute basics session'},
    {name:'Build',focus:'make first real version, practise weekly',step:'ship one small piece'},
    {name:'Grow',focus:'improve quality, get feedback, repeat what works',step:'one feedback + fix cycle'},
    {name:'Mastery',focus:'polish, prove results, plan next year',step:'one showcase / review piece'}];
  function cleanGoal(g){return String(g||'').replace(/\s+/g,' ').trim().replace(/[.?!]+$/,'').slice(0,120);}
  function parseYearPlanCommand(text){
    var t=String(text||'').trim();
    var m=t.match(/^(?:please\s+)?(?:make\s+|create\s+|build\s+)?(?:a\s+)?(?:year plan|12[ -]?month plan|one[ -]?year plan|plan my year|yearly plan)(?:\s+for|\s+to)?[:\s]+(.+)$/i)
      || t.match(/^(?:please\s+)?plan\s+(.+?)\s+(?:for\s+)?(?:a\s+)?(?:year|12 months)$/i);
    if(!m) return null;
    var goal=cleanGoal(m[1]); return goal.length>=3?{goal:goal}:null;
  }
  function buildYearPlan(goal,opts){
    opts=opts||{}; var g=cleanGoal(goal); if(g.length<3) return null;
    var start=opts.start instanceof Date?opts.start:new Date();
    var months=[];
    for(var i=0;i<12;i++){
      var d=new Date(start.getFullYear(),start.getMonth()+i,1);
      var phase=PHASES[Math.floor(i/3)];
      months.push({n:i+1,label:MONTHS[d.getMonth()]+' '+d.getFullYear(),quarter:Math.floor(i/3)+1,phase:phase.name,
        focus:phase.focus,milestone:'Month '+(i+1)+' milestone for '+g+': visible progress you can show',
        weeklyStep:phase.step+' for '+g+' (small, repeatable)',
        review:'End of month: keep what worked, drop what did not, adjust next month'});
    }
    return {goal:g,startLabel:months[0].label,endLabel:months[11].label,quarters:PHASES.map(function(p,i){return {n:i+1,name:p.name,focus:p.focus};}),months:months,
      rules:['Small steps weekly beat big rare pushes','Review monthly, adjust freely','Free tools first; approval before anything external or paid']};
  }
  function formatYearPlan(plan){
    if(!plan) return 'Tell me the goal, like "year plan for learning Galileo".';
    var lines=['**Year plan: '+plan.goal+'**',''+plan.startLabel+' → '+plan.endLabel+' · small steps, monthly review, free first',''];
    plan.quarters.forEach(function(q){
      lines.push('**Q'+q.n+' '+q.name+'** — '+q.focus);
      plan.months.filter(function(m){return m.quarter===q.n;}).forEach(function(m){
        lines.push('- '+m.label+': '+m.weeklyStep+'. '+m.milestone+'.');
      });
      lines.push('');
    });
    lines.push('Rules: '+plan.rules.join(' · '));
    lines.push('Saved as a memo + goal. Say "undo last agent action" to remove both.');
    return lines.join('\n');
  }
  // ---- v97 agent tool loop: small steps, max 8 tools, approval external, undo ----
  var AGENT_MAX_TOOLS=8;
  var EXTERNAL_TOOLS={web_search:1,read_url:1,github_repo:1};
  var LOCAL_WRITE_TOOLS={create_task:1,remember:1};
  function isExternalTool(tool){return !!EXTERNAL_TOOLS[String(tool||'')];}
  function toolNeedsApproval(tool){return isExternalTool(tool);}
  function capToolCalls(calls,used){
    var left=Math.max(0,AGENT_MAX_TOOLS-Math.max(0,Number(used)||0));
    return (Array.isArray(calls)?calls:[]).slice(0,left);
  }
  function agentLoopState(used){var u=Math.max(0,Number(used)||0);return {used:u,max:AGENT_MAX_TOOLS,left:Math.max(0,AGENT_MAX_TOOLS-u),done:u>=AGENT_MAX_TOOLS};}
  function makeUndo(kind,id,label){return {kind:String(kind||''),id:String(id||''),label:String(label||kind||'action').slice(0,120),at:Date.now()};}
  function pushUndo(stack,entry){var s=(Array.isArray(stack)?stack:[]).filter(function(x){return x&&x.id;});if(entry&&entry.id)s.unshift(entry);return s.slice(0,20);}
  function popUndo(stack){var s=Array.isArray(stack)?stack.slice():[];return {entry:s.shift()||null,stack:s};}
  window.MemoNext = { splitMultiAsk: splitMultiAsk, isBatchPrompt: isBatchPrompt, classify: classify, isComplex: isComplex,
    planSteps: planSteps, capabilityMap: capabilityMap, speedMetrics: speedMetrics,
    selfTest: selfTest, command: command, buildYearPlan: buildYearPlan, formatYearPlan: formatYearPlan,
    parseYearPlanCommand: parseYearPlanCommand, AGENT_MAX_TOOLS: AGENT_MAX_TOOLS, isExternalTool: isExternalTool,
    toolNeedsApproval: toolNeedsApproval, capToolCalls: capToolCalls, agentLoopState: agentLoopState,
    makeUndo: makeUndo, pushUndo: pushUndo, popUndo: popUndo };
})();
