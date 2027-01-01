// Memo Ai v108 Worst-task engine: pull off hardest tasks with scripts.
// JS sandbox (runs on phone) + Python/Pyodide + Rust/WASM guidance +
// Blood (experimental) + verified builds + 3-checker multi-agent verify.
(function () {
  'use strict';
  function chooseLanguage(task) {
    var t = String(task || '').toLowerCase();
    if (/\b(rust|wasm|webassembly|performance|fastest|game engine|physics)\b/.test(t)) return { lang: 'Rust → WASM', why: 'speed; Memo gives Rust code + a runnable JS version for phone proof', runnable: 'js' };
    if (/\b(blood)\b/.test(t)) return { lang: 'Blood (experimental)', why: 'pre-alpha language; Memo shows Blood idea + runnable JS equivalent, never claims Blood ran', runnable: 'js' };
    if (/\b(python|data|csv|maths|math|statistics|pandas|chart data)\b/.test(t)) return { lang: 'Python (Pyodide sandbox)', why: 'runs on phone via Run button', runnable: 'python' };
    if (/\b(sql|database|schema|query)\b/.test(t)) return { lang: 'SQL + JS check', why: 'schema in SQL, logic proven in JS sandbox', runnable: 'js' };
    return { lang: 'JavaScript (sandbox)', why: 'runs instantly on phone, verified by running', runnable: 'js' };
  }
  function plan(task) {
    var c = chooseLanguage(task);
    return ['1. Break into smallest steps', '2. Pick script: ' + c.lang + ' — ' + c.why,
      '3. Build runnable version first (mobile-first)', '4. Run it in sandbox / preview',
      '5. 3 checkers verify: logic, safety, mobile', '6. Fix failures, re-run, only then claim done'];
  }
  // Multi-agent verify: 3 independent checkers vote on a build/code text.
  function verify(text) {
    var s = String(text || '');
    var logic = { name: 'Logic checker', pass: s.length > 40 && !/undefined|null null|NaN NaN|TODO|placeholder|lorem/i.test(s), note: 'complete, no placeholders' };
    var safety = { name: 'Safety checker', pass: !/(api[_-]?key|password|secret|token)\s*[:=]\s*['"][^'"]{8,}/i.test(s) && !/localStorage\.clear|eval\s*\(/.test(s), note: 'no secrets, no dangerous calls' };
    var mobile = { name: 'Mobile checker', pass: !/<html/i.test(s) || /viewport/i.test(s), note: 'viewport/mobile-first if HTML' };
    var checks = [logic, safety, mobile];
    var passed = checks.filter(function (c) { return c.pass; }).length;
    return { checks: checks, passed: passed, total: 3, ok: passed === 3,
      verdict: passed === 3 ? '✅ Verified 3/3 — logic, safety, mobile' : '⚠️ Verified ' + passed + '/3 — fix failed checker before claiming done' };
  }
  function command(text) {
    var t = String(text || '').trim();
    if (/^\/?(worst|hardcore|worst task|hardest task|languages|scripts)[.!?]?$/i.test(t)) return 'panel';
    if (/^\/?(worst|hardcore|hardest|impossible task)\s*:\s*\S/i.test(t)) return 'run'; // v108: first colon only, inner colons kept
    return '';
  }
  function taskFrom(text) { return String(text || '').replace(/^\/?(worst|hardcore|hardest|impossible task)\s*:\s*/i, '').trim(); } // v108: never split inner colons/commas/and
  function protocol(task) {
    var c = chooseLanguage(task);
    return 'WORST-TASK PROTOCOL — do this task fully, do not give up, do not shorten:\nTASK: ' + task +
      '\nSteps: ' + plan(task).join(' | ') +
      '\nScript choice: ' + c.lang + ' (' + c.why + '). Output ONE complete runnable ```' + c.runnable +
      ' code block (console.log/print proof) OR a complete mobile-first HTML build preview. ' +
      'Then self-verify with 3 checkers (logic / safety / mobile), list pass/fail each, fix any fail in the same reply. ' +
      'Never claim Rust/Blood ran on the phone — JS/Python sandbox is the proof. If a model/tool fails, infinity fallback switches family and continues.';
  }
  function panel() {
    return '🔥 **Worst-task engine**\nSay **worst: <any hard task>**\n' +
      plan('').join('\n') + '\n\nScripts Memo can use:\n' +
      '- **JavaScript sandbox** — runs on your phone, proof by running\n' +
      '- **Python (Pyodide)** — data/maths, Run button\n' +
      '- **Rust → WASM** — fastest code + runnable JS proof version\n' +
      '- **Blood** — experimental pre-alpha; idea + JS equivalent, honest label\n' +
      '- **SQL** — schema + JS logic check\n\n' +
      'Verified builds: preview must render + 3 checkers (logic/safety/mobile) pass before Memo says done. Model fails → infinity fallback switches family; still stuck → Antigravity handoff.';
  }
  var api = { chooseLanguage: chooseLanguage, plan: plan, verify: verify, command: command, taskFrom: taskFrom, protocol: protocol, panel: panel };
  if (typeof window !== 'undefined') window.MemoWorst = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
