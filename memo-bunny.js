// Memo Ai v66 — task-adaptive colours + original anime bunny mascot +
// proactive "Ideas for you". No copyrighted character: bunny is hand-drawn SVG.
// Works in browser (window.MemoBunny) and Node tests (module.exports).
(function (root) {
  'use strict';

  var MOODS = {
    chat:    { label: 'Chat',    accent: '#7C5CFC', soft: 'rgba(124,92,252,.12)',  tint: '#F4F1FF', tintDark: '#141126', caption: 'Here with you' },
    build:   { label: 'Build',   accent: '#E8590C', soft: 'rgba(232,89,12,.12)',   tint: '#FFF4EC', tintDark: '#1D120A', caption: 'Building it for you…' },
    code:    { label: 'Code',    accent: '#0B7285', soft: 'rgba(11,114,133,.12)',  tint: '#EAF7F9', tintDark: '#0A1A1E', caption: 'Coding carefully…' },
    browse:  { label: 'Search',  accent: '#1971C2', soft: 'rgba(25,113,194,.12)',  tint: '#EDF4FC', tintDark: '#0B1622', caption: 'Searching the web…' },
    voice:   { label: 'Voice',   accent: '#D6336C', soft: 'rgba(214,51,108,.12)',  tint: '#FDF0F5', tintDark: '#200E17', caption: 'Listening…' },
    vision:  { label: 'Vision',  accent: '#862E9C', soft: 'rgba(134,46,156,.12)',  tint: '#F8EFFB', tintDark: '#1A0F20', caption: 'Looking at that…' },
    map:     { label: 'Map',     accent: '#2B8A3E', soft: 'rgba(43,138,62,.12)',   tint: '#EEF8F0', tintDark: '#0D1C11', caption: 'Finding places…' },
    game:    { label: 'Game',    accent: '#E64980', soft: 'rgba(230,73,128,.14)',  tint: '#FDF0F5', tintDark: '#200E17', caption: 'Game on!' },
    writing: { label: 'Writing', accent: '#B08900', soft: 'rgba(176,137,0,.13)',   tint: '#FBF6E3', tintDark: '#1E1908', caption: 'Writing it nicely…' },
    translate:{ label: 'Translate', accent: '#0CA678', soft: 'rgba(12,166,120,.12)', tint: '#EAFBF4', tintDark: '#0A1E17', caption: 'Translating…' },
    success: { label: 'Done',    accent: '#2F9E44', soft: 'rgba(47,158,68,.13)',   tint: '#EEF9F0', tintDark: '#0D1C11', caption: 'Done!' },
    error:   { label: 'Oops',    accent: '#E03131', soft: 'rgba(224,49,49,.12)',   tint: '#FDF0F0', tintDark: '#210E0E', caption: 'Oops — let me fix that' }
  };
  var STATES = ['idle', 'listening', 'thinking', 'building', 'searching', 'speaking', 'success', 'error', 'sleep'];
  var STATE_CAPTIONS = {
    idle: 'Tap me anytime', listening: 'Listening…', thinking: 'Thinking…',
    building: 'Building + checking…', searching: 'Searching…', speaking: 'Speaking…',
    success: 'Done!', error: 'Oops — try again', sleep: 'Zzz… tap to wake'
  };
  var KEYS = {
    lock: 'memo-ai:v66:themeLock', visible: 'memo-ai:v66:bunnyVisible',
    voiceReply: 'memo-ai:v66:bunnyVoiceReply', usage: 'memo-ai:v66:usage',
    lastKind: 'memo-ai:v66:lastKind'
  };

  function store() { try { return root.localStorage || null; } catch (e) { return null; } }
  function get(key, fallback) { var s = store(); if (!s) return fallback; try { var v = s.getItem(key); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function set(key, value) { var s = store(); if (!s) return; try { s.setItem(key, String(value)); } catch (e) {} }

  // Map classifyTask kind/tier (quality.js) or free text -> mood name.
  function moodForTask(kind, text) {
    var k = String(kind || '').toLowerCase();
    var t = String(text || '').toLowerCase();
    if (/map|airport|route|globe|india|city|travel|flight/.test(k + ' ' + t) && /map|airport|globe|route/.test(k + ' ' + t)) return 'map';
    if (/game|quiz|play/.test(k)) return 'game';
    if (/build|website|app|dashboard|chart|tool|3d|object/.test(k)) return 'build';
    if (/code|debug|script|python|javascript/.test(k)) return 'code';
    if (/browse|search|news|weather|research/.test(k)) return 'browse';
    if (/vision|image|photo|ocr/.test(k)) return 'vision';
    if (/translat/.test(k) || /\btranslate\b/.test(t)) return 'translate';
    if (/writ|draft|email|letter|essay|poem/.test(k)) return 'writing';
    if (/voice|speak|listen/.test(k)) return 'voice';
    return 'chat';
  }
  function stateForMood(mood) {
    if (mood === 'build' || mood === 'game' || mood === 'map') return 'building';
    if (mood === 'browse') return 'searching';
    if (mood === 'voice') return 'listening';
    return 'thinking';
  }

  var currentMood = 'chat';
  var currentState = 'idle';
  var els = null;
  var sleepTimer = 0;
  var captionTimer = 0;
  var onIdeaCb = null;

  function isDark() {
    try { return document.documentElement.getAttribute('data-theme') === 'dark'; } catch (e) { return false; }
  }
  function applyMood(mood, opts) {
    opts = opts || {};
    if (!MOODS[mood]) mood = 'chat';
    var lock = get(KEYS.lock, 'auto');
    if (!opts.force && lock !== 'auto') {
      if (lock === 'off') mood = 'chat';
      else if (MOODS[lock]) mood = lock;
    }
    currentMood = mood;
    if (typeof document === 'undefined') return mood;
    var m = MOODS[mood];
    var rootEl = document.documentElement;
    rootEl.setAttribute('data-mood', mood);
    rootEl.style.setProperty('--mood-accent', m.accent);
    rootEl.style.setProperty('--mood-soft', m.soft);
    rootEl.style.setProperty('--mood-tint', isDark() ? m.tintDark : m.tint);
    try {
      document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
        meta.setAttribute('content', isDark() ? m.tintDark : m.tint);
      });
    } catch (e) {}
    return mood;
  }
  function setThemeLock(lock) {
    if (lock !== 'auto' && lock !== 'off' && !MOODS[lock]) lock = 'auto';
    set(KEYS.lock, lock);
    applyMood(currentMood, { force: false });
    return lock;
  }
  function themeLock() { return get(KEYS.lock, 'auto'); }

  function bunnySvg() {
    return '<svg class="bunny-svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
      '<g class="bunny-ear bunny-ear-l"><ellipse cx="42" cy="26" rx="10" ry="24" fill="#FFF7FA" stroke="#F3C6D8" stroke-width="3"/><ellipse cx="42" cy="30" rx="5" ry="16" fill="#FFC9DC"/></g>' +
      '<g class="bunny-ear bunny-ear-r"><ellipse cx="78" cy="26" rx="10" ry="24" fill="#FFF7FA" stroke="#F3C6D8" stroke-width="3"/><ellipse cx="78" cy="30" rx="5" ry="16" fill="#FFC9DC"/></g>' +
      '<ellipse cx="60" cy="76" rx="36" ry="32" fill="#FFFDFE" stroke="#F3C6D8" stroke-width="3"/>' +
      '<circle class="bunny-blush" cx="38" cy="82" r="6" fill="#FFB3CD" opacity=".75"/>' +
      '<circle class="bunny-blush" cx="82" cy="82" r="6" fill="#FFB3CD" opacity=".75"/>' +
      '<g class="bunny-eyes-open"><ellipse cx="48" cy="72" rx="4.5" ry="6" fill="#2B2230"/><ellipse cx="72" cy="72" rx="4.5" ry="6" fill="#2B2230"/>' +
      '<circle cx="49.5" cy="69.5" r="1.6" fill="#fff"/><circle cx="73.5" cy="69.5" r="1.6" fill="#fff"/></g>' +
      '<g class="bunny-eyes-happy" fill="none" stroke="#2B2230" stroke-width="3" stroke-linecap="round"><path d="M42 74q6-7 12 0"/><path d="M66 74q6-7 12 0"/></g>' +
      '<g class="bunny-eyes-closed" fill="none" stroke="#2B2230" stroke-width="3" stroke-linecap="round"><path d="M42 72h12"/><path d="M66 72h12"/></g>' +
      '<path class="bunny-nose" d="M57 80h6l-3 4z" fill="#FF8FAB"/>' +
      '<path class="bunny-mouth bunny-mouth-smile" d="M52 88q8 6 16 0" fill="none" stroke="#2B2230" stroke-width="3" stroke-linecap="round"/>' +
      '<ellipse class="bunny-mouth bunny-mouth-open" cx="60" cy="90" rx="6" ry="7" fill="#8A3B52"/>' +
      '<path class="bunny-mouth bunny-mouth-oops" d="M52 92q8-6 16 0" fill="none" stroke="#2B2230" stroke-width="3" stroke-linecap="round"/>' +
      '<path class="bunny-bow" d="M84 46l14-8v16zM84 46L70 38v16z" fill="var(--mood-accent,#7C5CFC)"/><circle cx="84" cy="46" r="4.5" fill="var(--mood-accent,#7C5CFC)"/>' +
      '<text class="bunny-zzz" x="92" y="34" font-size="16" fill="var(--mood-accent,#7C5CFC)" font-weight="700">z</text>' +
      '</svg>';
  }

  function ensureDom() {
    if (typeof document === 'undefined') return null;
    if (els && document.body.contains(els.wrap)) return els;
    var wrap = document.createElement('div');
    wrap.className = 'memo-bunny';
    wrap.id = 'memoBunny';
    wrap.innerHTML =
      '<div class="bunny-bubble" id="bunnyBubble" role="status" aria-live="polite" hidden></div>' +
      '<button class="bunny-btn" id="bunnyBtn" type="button" aria-label="Memo bunny — tap for ideas">' + bunnySvg() +
      '<span class="bunny-health" id="bunnyHealth" title="Model health"></span></button>';
    document.body.appendChild(wrap);
    els = { wrap: wrap, btn: wrap.querySelector('#bunnyBtn'), bubble: wrap.querySelector('#bunnyBubble'), health: wrap.querySelector('#bunnyHealth') };
    els.btn.addEventListener('click', function () {
      wake();
      var ideas = ideasForYou(readContext());
      showCaption(ideas.length ? 'Idea: ' + ideas[0].label + ' — see Ideas for you ✨' : 'Hi Mukthar! Ask me anything ✨', 4200);
      setState('success');
      setTimeout(function () { if (currentState === 'success') setState('idle'); }, 1600);
      var panel = document.getElementById('ideasForYou');
      if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    applyVisibility();
    updateHealthDot();
    return els;
  }
  function applyVisibility() {
    if (!els) return;
    els.wrap.hidden = get(KEYS.visible, 'on') === 'off';
  }
  function setVisible(on) { set(KEYS.visible, on ? 'on' : 'off'); ensureDom(); applyVisibility(); return on; }
  function visible() { return get(KEYS.visible, 'on') !== 'off'; }
  function setVoiceReply(on) { set(KEYS.voiceReply, on ? 'on' : 'off'); return on; }
  function voiceReply() { return get(KEYS.voiceReply, 'off') === 'on'; }

  function showCaption(text, ms) {
    ensureDom(); if (!els) return;
    els.bubble.textContent = String(text || '').slice(0, 140);
    els.bubble.hidden = !text;
    if (captionTimer) clearTimeout(captionTimer);
    if (ms) captionTimer = setTimeout(function () { if (els) els.bubble.hidden = true; }, ms);
  }
  function wake() {
    if (sleepTimer) clearTimeout(sleepTimer);
    sleepTimer = setTimeout(function () { setState('sleep'); }, 90000);
  }
  function setState(state, caption) {
    if (STATES.indexOf(state) < 0) state = 'idle';
    currentState = state;
    ensureDom();
    if (els) {
      els.wrap.setAttribute('data-state', state);
      els.btn.setAttribute('aria-label', 'Memo bunny: ' + (STATE_CAPTIONS[state] || state));
    }
    if (caption !== null) showCaption(caption || STATE_CAPTIONS[state], state === 'speaking' || state === 'listening' ? 0 : 3600);
    if (state !== 'sleep') wake();
    return state;
  }
  function taskStarted(kind, text) {
    var mood = moodForTask(kind, text);
    applyMood(mood);
    set(KEYS.lastKind, mood);
    bumpUsage(mood);
    setState(stateForMood(mood), MOODS[mood].caption);
    return mood;
  }
  function taskDone(ok, caption) {
    if (ok) { applyMood('success'); setState('success', caption || 'Done! ✨'); }
    else { applyMood('error'); setState('error', caption || 'Oops — try again'); }
    setTimeout(function () { applyMood(get(KEYS.lastKind, 'chat')); if (currentState === 'success' || currentState === 'error') setState('idle', null); if (els) els.bubble.hidden = true; }, 4200);
  }
  function speakStart(text) {
    applyMood('voice');
    setState('speaking', text ? '“' + String(text).replace(/\s+/g, ' ').slice(0, 90) + '…”' : 'Speaking…');
  }
  function speakEnd() { setState('idle', null); if (els) els.bubble.hidden = true; }

  function bumpUsage(mood) {
    try {
      var u = JSON.parse(get(KEYS.usage, '{}') || '{}');
      u[mood] = (u[mood] || 0) + 1;
      set(KEYS.usage, JSON.stringify(u));
    } catch (e) {}
  }
  function usage() { try { return JSON.parse(get(KEYS.usage, '{}') || '{}'); } catch (e) { return {}; } }

  function readContext() {
    var ctx = { hour: new Date().getHours(), usage: usage(), lastKind: get(KEYS.lastKind, '') };
    try {
      var chats = JSON.parse(get('memo-ai:v1:chats', '[]') || '[]');
      ctx.chats = Array.isArray(chats) ? chats.length : 0;
      var last = Array.isArray(chats) && chats.slice().sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); })[0];
      ctx.lastTitle = last && last.title ? String(last.title).slice(0, 60) : '';
      ctx.hasBuild = !!(last && (last.messages || []).some(function (m) { return m.role === 'assistant' && /```html/.test(m.content || ''); }));
      var tasks = JSON.parse(get('memo-ai:v1:tasks', '[]') || '[]');
      ctx.openTasks = Array.isArray(tasks) ? tasks.filter(function (t) { return !t.done; }).length : 0;
    } catch (e) {}
    return ctx;
  }

  // Proactive ideas: usage + time + context aware. Pure + testable.
  function ideasForYou(ctx) {
    ctx = ctx || {};
    var hour = typeof ctx.hour === 'number' ? ctx.hour : 12;
    var u = ctx.usage || {};
    var ideas = [];
    if (ctx.lastTitle) ideas.push({ id: 'continue', label: 'Continue: ' + ctx.lastTitle, prompt: 'Continue our last task (' + ctx.lastTitle + ') — make it even better and tell me the next step.' });
    ideas.push({ id: 'briefing', label: hour < 12 ? 'Morning briefing' : hour < 18 ? 'Day check-in' : 'Evening wrap-up', prompt: '/briefing' });
    if (ctx.openTasks > 0) ideas.push({ id: 'tasks', label: ctx.openTasks + ' open task' + (ctx.openTasks === 1 ? '' : 's') + ' — plan them', prompt: 'Look at my open tasks and give me a simple plan for today, most important first.' });
    if (ctx.hasBuild || (u.build || 0) >= (u.browse || 0) && (u.build || 0) > 0) {
      ideas.push({ id: 'build-better', label: 'Make my last build better', prompt: 'Make the last build even better: more beautiful, smooth on mobile, check it properly and rebuild it fully.' });
      ideas.push({ id: 'build-new', label: 'Build something new', prompt: 'Build me a beautiful 3D India map with movable car, city labels and smooth touch controls.' });
    }
    if ((u.browse || 0) > 0) ideas.push({ id: 'latest', label: 'Latest news for me', prompt: 'Search the latest important news today for Chennai and India, short bullets with sources.' });
    ideas.push({ id: 'voice', label: 'Talk to Memo', prompt: '', action: 'voice' });
    ideas.push({ id: 'learn', label: 'Teach me one useful thing', prompt: 'Teach me one useful thing for my airline ticketing work today, simple and practical, with an example.' });
    ideas.push({ id: 'plan', label: 'Plan my week', prompt: 'Help me organize my week into 3 clear priorities.' });
    // De-dupe + cap.
    var seen = {}; var out = [];
    ideas.forEach(function (i) { if (!seen[i.id]) { seen[i.id] = 1; out.push(i); } });
    return out.slice(0, 6);
  }
  function quickActions(ctx) {
    var kind = (ctx && ctx.lastKind) || get(KEYS.lastKind, 'chat');
    var base = [
      { label: 'Make it better ✨', prompt: 'Make that even better — top quality, check it, fix anything weak.' },
      { label: 'Explain simply', prompt: 'Explain that simply with a short real-world example.' },
      { label: 'Shorter', prompt: 'Give me the same answer, much shorter.' }
    ];
    if (kind === 'build' || kind === 'game' || kind === 'map') base.push({ label: 'Publish it', prompt: 'How do I publish this build? Give me the steps in Memo.' });
    if (kind === 'browse') base.push({ label: 'Search deeper', prompt: 'Search deeper on that and give me only the proper result with sources.' });
    return base;
  }

  function updateHealthDot() {
    ensureDom(); if (!els || !els.health) return 'unknown';
    var status = 'ok';
    try {
      var health = JSON.parse(get('memo-ai:v1:poolHealth', '{}') || '{}');
      var vals = Object.values(health || {});
      if (vals.some(function (v) { return v && (v.status === 'error' || v.ok === false); })) status = 'warn';
    } catch (e) {}
    if (typeof navigator !== 'undefined' && navigator.onLine === false) status = 'off';
    els.health.setAttribute('data-health', status);
    els.health.title = status === 'ok' ? 'Free models ready' : status === 'warn' ? 'A free model needs attention — Memo will switch automatically' : 'Offline';
    return status;
  }

  function renderIdeas(container, ctx) {
    if (!container) return [];
    var ideas = ideasForYou(ctx || readContext());
    container.innerHTML = '<div class="ideas-head">✨ Ideas for you</div><div class="ideas-row">' +
      ideas.map(function (i, n) {
        return '<button class="idea-chip" type="button" data-idea="' + n + '">' + escapeHtml(i.label) + '</button>';
      }).join('') + '</div>';
    container.querySelectorAll('[data-idea]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idea = ideas[Number(btn.getAttribute('data-idea'))];
        if (!idea) return;
        setState('thinking', idea.label);
        if (onIdeaCb) onIdeaCb(idea);
      });
    });
    return ideas;
  }
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function init(opts) {
    opts = opts || {};
    onIdeaCb = opts.onIdea || null;
    ensureDom();
    applyMood(get(KEYS.lastKind, 'chat') || 'chat');
    setState('idle', null);
    if (els) els.bubble.hidden = true;
    var panel = typeof document !== 'undefined' && document.getElementById('ideasForYou');
    if (panel) renderIdeas(panel, opts.context || readContext());
    if (typeof window !== 'undefined') {
      window.addEventListener('online', updateHealthDot);
      window.addEventListener('offline', updateHealthDot);
    }
    return api;
  }

  var api = {
    MOODS: MOODS, STATES: STATES, STATE_CAPTIONS: STATE_CAPTIONS,
    moodForTask: moodForTask, stateForMood: stateForMood,
    applyMood: applyMood, setThemeLock: setThemeLock, themeLock: themeLock,
    setState: setState, taskStarted: taskStarted, taskDone: taskDone,
    speakStart: speakStart, speakEnd: speakEnd, showCaption: showCaption,
    setVisible: setVisible, visible: visible, setVoiceReply: setVoiceReply, voiceReply: voiceReply,
    ideasForYou: ideasForYou, quickActions: quickActions, renderIdeas: renderIdeas,
    updateHealthDot: updateHealthDot, usage: usage, init: init,
    current: function () { return { mood: currentMood, state: currentState }; }
  };
  root.MemoBunny = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
