// Memo Ai v104 Infinity fallback: never dead-end.
// Error -> switch to a DIFFERENT model family/provider -> backoff -> next
// round (families rotated) -> local tools / cached answer -> Antigravity
// handoff last. Honest limit: free quota is finite, so rounds are capped
// (user can stop anytime / say retry); Memo never claims literal infinity.
(function () {
  'use strict';
  var MAX_ROUNDS = 6;
  function familyOf(id, model) {
    var s = (String(id || '') + ' ' + String(model || '')).toLowerCase();
    if (/gemini|google|gemma/.test(s)) return 'Gemini';
    if (/llama|meta/.test(s)) return 'Llama';
    if (/qwen/.test(s)) return 'Qwen';
    if (/deepseek/.test(s)) return 'DeepSeek';
    if (/kimi|moonshot/.test(s)) return 'Kimi';
    if (/glm|zhipu/.test(s)) return 'GLM';
    if (/nemotron|nvidia/.test(s)) return 'Nemotron';
    if (/gpt|openai|oss/.test(s)) return 'GPT-OSS';
    if (/mistral|mixtral/.test(s)) return 'Mistral';
    if (/claude|anthropic/.test(s)) return 'Claude';
    if (/pollinations/.test(s)) return 'Pollinations';
    if (/groq/.test(s)) return 'Groq';
    if (/openrouter/.test(s)) return 'OpenRouter';
    if (/ovh/.test(s)) return 'OVH';
    if (/kilo/.test(s)) return 'Kilo';
    return String(id || 'other');
  }
  // Interleave so consecutive attempts are different families/providers.
  function interleaveFamilies(targets) {
    var list = Array.isArray(targets) ? targets.slice() : [];
    var buckets = {}, order = [];
    list.forEach(function (t) {
      var f = familyOf(t.id, t.model) + '|' + (t.id || '');
      if (!buckets[f]) { buckets[f] = []; order.push(f); }
      buckets[f].push(t);
    });
    var out = [], left = list.length;
    while (left > 0) {
      for (var i = 0; i < order.length && left > 0; i++) {
        var b = buckets[order[i]];
        if (b.length) { out.push(b.shift()); left--; }
      }
    }
    return out;
  }
  function backoffMs(round) { return Math.min(15000, 800 * Math.pow(2, Math.max(0, round - 1))); }
  function shouldRetry(round, aborted, emitted) {
    return !aborted && !emitted && round < MAX_ROUNDS;
  }
  function progress(round, familiesTried) {
    var fams = (familiesTried || []).filter(Boolean);
    return '♾️ Infinity fallback round ' + round + '/' + MAX_ROUNDS +
      (fams.length ? ' — tried ' + fams.join(' → ') : '') +
      ' — switching to a different model family… (tap Stop anytime)';
  }
  function command(text) {
    return /^\/?(infinity|never fail|fallback status|infinity fallback)[.!?]?$/i.test(String(text || '').trim()) ? 'panel' : '';
  }
  function panel() {
    return '♾️ **Infinity fallback** (never dead-end)\n' +
      '1. Model error/slow/rate-limit → switch to a **different family** (Gemini → Llama → Qwen → DeepSeek → Kimi → GLM → Nemotron…)\n' +
      '2. All fail → wait (backoff 0.8s→15s) → next round, families rotated, up to **' + MAX_ROUNDS + ' rounds**\n' +
      '3. Still failing → local tools / cached answer if available\n' +
      '4. Last → **Antigravity handoff** (Free or Pro) prepared for you\n\n' +
      'Honest limit: free quota is finite — no app can retry literally forever without burning quota/battery. Memo keeps switching until one answers, you tap Stop, or rounds end with a useful next step — never a dead error.';
  }
  function deadEndAnswer(task, errorText, cachedText) {
    if (cachedText) return '♾️ All live models are busy right now — here is your cached answer:\n\n' + cachedText;
    return '♾️ **Infinity fallback tried ' + MAX_ROUNDS + ' rounds across different model families** and every free provider is rate-limited/down right now' +
      (errorText ? ' (' + String(errorText).slice(0, 140) + ')' : '') + '.\n' +
      'Free quota is finite, so Memo pauses instead of burning it forever. Next steps, pick one:\n' +
      '- Say **retry** in a few minutes (cooldowns clear automatically)\n' +
      '- Say **swap to antigravity: ' + String(task || '').slice(0, 120) + '** — hand it off to Antigravity (Free or Pro)\n' +
      '- Ask a local question (weather, currency, airport, tasks, memos) — those work offline.';
  }
  var api = { MAX_ROUNDS: MAX_ROUNDS, familyOf: familyOf, interleaveFamilies: interleaveFamilies,
    backoffMs: backoffMs, shouldRetry: shouldRetry, progress: progress,
    command: command, panel: panel, deadEndAnswer: deadEndAnswer };
  if (typeof window !== 'undefined') window.MemoInfinity = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
