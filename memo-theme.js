// Memo Ai v96 — task-adaptive colours + proactive "Ideas for you".
// No mascot/overlay. Works in browser (window.MemoTheme) and Node tests.
(function (root) {
  'use strict';
  var MOODS = {
    chat:    { label: 'Chat',    accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',  tint: '#0A1024', tintDark: '#050914', caption: 'Here with you' },
    build:   { label: 'Build',   accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',   tint: '#0A1024', tintDark: '#050914', caption: 'Building it for you…' },
    code:    { label: 'Code',    accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',  tint: '#0A1024', tintDark: '#050914', caption: 'Coding carefully…' },
    browse:  { label: 'Search',  accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',  tint: '#0A1024', tintDark: '#050914', caption: 'Searching the web…' },
    voice:   { label: 'Voice',   accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',  tint: '#0A1024', tintDark: '#050914', caption: 'Listening…' },
    vision:  { label: 'Vision',  accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',  tint: '#0A1024', tintDark: '#050914', caption: 'Looking at that…' },
    map:     { label: 'Map',     accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',   tint: '#0A1024', tintDark: '#050914', caption: 'Finding places…' },
    game:    { label: 'Game',    accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',  tint: '#0A1024', tintDark: '#050914', caption: 'Game on!' },
    writing: { label: 'Writing', accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',   tint: '#0A1024', tintDark: '#050914', caption: 'Writing it nicely…' },
    translate:{ label: 'Translate', accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)', tint: '#0A1024', tintDark: '#050914', caption: 'Translating…' },
    success: { label: 'Done',    accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',   tint: '#0A1024', tintDark: '#050914', caption: 'Done!' },
    error:   { label: 'Oops',    accent: '#8B5CF6', soft: 'rgba(139,92,246,.14)',   tint: '#0A1024', tintDark: '#050914', caption: 'Oops — let me fix that' }
  };
  var KEYS = { lock: 'memo-ai:v66:themeLock', usage: 'memo-ai:v66:usage', lastKind: 'memo-ai:v66:lastKind' };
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
  var onIdeaCb = null;
  function isDark() {
    try { var a=document.documentElement.getAttribute('data-theme'); if(a) return a==='dark'; return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; }
  }
  function applyMood(mood, opts) {
    opts = opts || {};
    if (!MOODS[mood]) mood = 'chat';
    var lock = get(KEYS.lock, 'auto');
    if (!opts.force && lock !== 'auto') {
      if (lock === 'off') mood = 'chat';
      else if (MOODS[lock]) mood = lock;
    }
    if (typeof document !== 'undefined' && mood === currentMood && document.documentElement.getAttribute('data-mood') === mood && applyMood._dark === isDark()) return mood; // v163 no repaint
    currentMood = mood;
    if (typeof document === 'undefined') return mood;
    applyMood._dark = isDark();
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


  function taskStarted(kind, text) {
    var mood = moodForTask(kind, text);
    applyMood(mood); set(KEYS.lastKind, mood); bumpUsage(mood);
    return mood;
  }
  function taskDone(ok) {
    applyMood(ok ? 'success' : 'error');
    setTimeout(function () { applyMood(get(KEYS.lastKind, 'chat')); }, 4200);
  }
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
      // v67: lightweight metadata only — never parse full chat history at startup.
      var meta = JSON.parse(get('memo-ai:v67:ideasMeta', '{}') || '{}');
      ctx.chats = meta.chats || 0;
      ctx.lastTitle = meta.lastTitle ? String(meta.lastTitle).slice(0, 60) : '';
      ctx.hasBuild = !!meta.hasBuild;
      ctx.openTasks = meta.openTasks || 0;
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
      { label: 'Make it better', prompt: 'Make that even better — top quality, check it, fix anything weak.' },
      { label: 'Explain simply', prompt: 'Explain that simply with a short real-world example.' },
      { label: 'Shorter', prompt: 'Give me the same answer, much shorter.' }
    ];
    if (kind === 'build' || kind === 'game' || kind === 'map') base.push({ label: 'Publish it', prompt: 'How do I publish this build? Give me the steps in Memo.' });
    if (kind === 'browse') base.push({ label: 'Search deeper', prompt: 'Search deeper on that and give me only the proper result with sources.' });
    return base;
  }

  function healthStatus() {
    var status = 'ok';
    try {
      var health = JSON.parse(get('memo-ai:v1:poolHealth', '{}') || '{}');
      if (Object.values(health || {}).some(function (v) { return v && (v.status === 'error' || v.ok === false); })) status = 'warn';
    } catch (e) {}
    if (typeof navigator !== 'undefined' && navigator.onLine === false) status = 'off';
    try { document.documentElement.setAttribute('data-model-health', status); } catch (e) {}
    return status;
  }
  function renderIdeas(container, ctx) {
    if (!container) return [];
    var ideas = ideasForYou(ctx || readContext());
    container.innerHTML = '<div class="ideas-head">Ideas for you</div><div class="ideas-row">' +
      ideas.map(function (i, n) { return '<button class="idea-chip" type="button" data-idea="' + n + '">' + escapeHtml(i.label) + '</button>'; }).join('') + '</div>';
    container.querySelectorAll('[data-idea]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idea = ideas[Number(btn.getAttribute('data-idea'))];
        if (idea && onIdeaCb) onIdeaCb(idea);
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
    applyMood(get(KEYS.lastKind, 'chat') || 'chat');
    var panel = typeof document !== 'undefined' && document.getElementById('ideasForYou');
    if (panel) renderIdeas(panel, opts.context || readContext());
    healthStatus();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', healthStatus);
      window.addEventListener('offline', healthStatus);
    }
    return api;
  }
  var api = {
    MOODS: MOODS, moodForTask: moodForTask, applyMood: applyMood,
    setThemeLock: setThemeLock, themeLock: themeLock,
    taskStarted: taskStarted, taskDone: taskDone,
    ideasForYou: ideasForYou, quickActions: quickActions, renderIdeas: renderIdeas,
    healthStatus: healthStatus, usage: usage, init: init,
    current: function () { return { mood: currentMood }; }
  };
  root.MemoTheme = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
