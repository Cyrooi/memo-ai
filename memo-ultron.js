// Memo v154 Ultron voice assistant — upgrade of existing voice.
// v154: hands-free wake word — toggle on, say "Memo" / "Hey Memo"
// (+ command, or alone then command) while Memo is open and visible;
// spoken Aria reply, work through Memo routing (Antigravity first).
// "Memo sleep" sleeps, "Memo stop" turns hands-free off. iOS stops
// the mic when the app is closed/background/locked — a web app cannot
// listen in the background, and Ultron says so honestly.
// v153: Aria warm young girl default (pitch 1.05, rate 0.95, female en);
// v152 presets kept, pitch/rate sliders,
// Test voice button; choice persists on device.
// Orb tap -> listen (sherpa on-device if ready, else WebSpeech, else
// record + free Groq/Gemini transcription via app hooks) -> answer
// (local commands instant; everything else through Memo chat routing:
// Antigravity first, free fallback) -> speak (TTS). Hands-free loop
// runs only while this page/panel is open; say "stop" or tap Stop.
// Send/post/delete/spend always ask yes/no first. Phone control
// (other apps, calls, volume, lock...) is honestly impossible from a
// web app — Ultron says so and offers the nearest real alternative.
// Free only. No keys/settings touched here; app hooks own storage.
(function (root) {
  'use strict';
  var HANDSFREE_KEY = 'memo-ai:v1:ultronHandsFree';
  var CITY_KEY = 'memo-ai:v1:ultronCity';
  var VOICE_KEY = 'memo-ai:v1:ultronVoice';
  var WAKE_KEY = 'memo-ai:v1:ultronWake';

  // Voice presets. pitch/rate always apply; the named system voice is
  // picked best-effort from voices the phone actually has (iOS/Android
  // voice lists differ), preferring matching names and avoiding the
  // opposite gender's common voice names.
  var FEMALE_NAMES = ['samantha', 'zira', 'aria', 'jenny', 'veena', 'lekha', 'priya', 'heera', 'kalpana', 'neerja', 'female', 'woman', 'karen', 'moira', 'tessa', 'fiona', 'serena', 'allison', 'ava', 'susan', 'catherine', 'joanna', 'salli', 'kendra', 'kimberly', 'amy', 'emma', 'nicole', 'vicki', 'victoria'];
  var MALE_NAMES = ['daniel', 'david', 'rishi', 'george', 'arthur', 'brian', 'christopher', 'eric', 'guy', 'male', 'man', 'alex', 'fred', 'thomas', 'oliver', 'james', 'ryan', 'matthew', 'justin', 'joey', 'russell', 'prabhat', 'ravi', 'hemant'];
  var VOICE_PRESETS = {
    aria: { id: 'aria', label: 'Aria warm young girl', pitch: 1.05, rate: 0.95, lang: 'en', prefer: ['aria', 'jenny', 'samantha', 'zira'].concat(FEMALE_NAMES), avoid: MALE_NAMES },
    cute: { id: 'cute', label: 'Normal cute girl', pitch: 1.15, rate: 0.92, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    slowSoft: { id: 'slowSoft', label: 'Slow soft girl', pitch: 1.1, rate: 0.78, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    slowSweet: { id: 'slowSweet', label: 'Slow sweet girl', pitch: 1.25, rate: 0.8, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    slowIndian: { id: 'slowIndian', label: 'Slow Indian girl', pitch: 1.12, rate: 0.8, lang: 'en-IN', prefer: ['veena','lekha','priya','heera','kalpana','neerja','en-in','india','indian'].concat(FEMALE_NAMES), avoid: MALE_NAMES },
    slowCalm: { id: 'slowCalm', label: 'Slow calm girl', pitch: 1.0, rate: 0.75, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    deep: { id: 'deep', label: 'Deep male Ultron', pitch: 0.55, rate: 0.88, lang: 'en-IN', prefer: MALE_NAMES, avoid: FEMALE_NAMES },
    soft: { id: 'soft', label: 'Soft female', pitch: 1.15, rate: 0.95, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    indian: { id: 'indian', label: 'Indian English male', pitch: 0.9, rate: 0.98, lang: 'en-IN', prefer: ['rishi', 'prabhat', 'ravi', 'hemant', 'en-in', 'india', 'indian'].concat(MALE_NAMES), avoid: FEMALE_NAMES },
    robot: { id: 'robot', label: 'Fast robot', pitch: 0.45, rate: 1.35, lang: 'en-IN', prefer: MALE_NAMES, avoid: FEMALE_NAMES }
  };
  var PITCH_MIN = 0.3, PITCH_MAX = 1.6, RATE_MIN = 0.6, RATE_MAX = 1.6;
  function clampNum(v, lo, hi, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.min(hi, Math.max(lo, Math.round(n * 100) / 100));
  }
  function defaultVoiceSettings() {
    var p = VOICE_PRESETS.aria;
    return { preset: p.id, pitch: p.pitch, rate: p.rate };
  }
  // Any saved/partial/garbage value -> safe settings; unknown preset
  // falls back to Aria warm young girl (default).
  function normalizeVoiceSettings(raw) {
    var s = raw;
    if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { s = null; } }
    if (!s || typeof s !== 'object') return defaultVoiceSettings();
    if (s.preset === 'deep' && Number(s.pitch) === 0.55 && Number(s.rate) === 0.88) return defaultVoiceSettings();
    if (s.preset === 'cute' && Number(s.pitch) === 1.15 && Number(s.rate) === 0.92) return defaultVoiceSettings();
    var preset = VOICE_PRESETS[s.preset] ? s.preset : 'aria';
    var base = VOICE_PRESETS[preset];
    return {
      preset: preset,
      pitch: clampNum(s.pitch, PITCH_MIN, PITCH_MAX, base.pitch),
      rate: clampNum(s.rate, RATE_MIN, RATE_MAX, base.rate)
    };
  }
  function presetSettings(id) {
    var p = VOICE_PRESETS[id] || VOICE_PRESETS.aria;
    return { preset: p.id, pitch: p.pitch, rate: p.rate };
  }
  // Best system voice for a preset, or null (browser default + pitch/
  // rate still shape the sound). Pure + injectable for tests.
  function pickVoice(voices, presetId) {
    var preset = VOICE_PRESETS[presetId] || VOICE_PRESETS.aria;
    var list = (voices || []).filter(function (v) { return v && v.name; });
    if (!list.length) return null;
    var best = null, bestScore = -Infinity;
    list.forEach(function (v) {
      var name = String(v.name).toLowerCase();
      var lang = String(v.lang || '').toLowerCase().replace('_', '-');
      var score = 0;
      if (lang === preset.lang.toLowerCase()) score += 40;
      else if (lang.indexOf('en-') === 0) score += 18;
      else if (lang === 'en') score += 10;
      else score -= 30;
      preset.prefer.forEach(function (n, i) { if (name.indexOf(n) !== -1) score += Math.max(6, 30 - i); });
      preset.avoid.forEach(function (n) { if (name.indexOf(n) !== -1) score -= 60; });
      if (v.default) score += 2;
      if (score > bestScore) { bestScore = score; best = v; }
    });
    return best;
  }

  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function stripWake(s) {
    return clean(s).replace(/^(hey|hi|hello|ok|okay)?\s*(ultron|memo)\b[,:]?\s*/i, '').trim();
  }
  function parseDurationMs(s) {
    var m = String(s || '').toLowerCase().match(/(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/);
    if (!m) {
      var w = { one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30, sixty: 60 };
      var wm = String(s || '').toLowerCase().match(/\b(one|two|three|four|five|ten|fifteen|twenty|thirty|sixty)\s+(seconds?|minutes?|hours?)\b/);
      if (!wm) return 0;
      m = [wm[0], w[wm[1]], wm[2]];
    }
    var n = Number(m[1]);
    var mult = /^h/.test(m[2]) ? 3600000 : /^m/.test(m[2]) ? 60000 : 1000;
    var ms = Math.round(n * mult);
    return ms >= 1000 && ms <= 12 * 3600000 ? ms : 0;
  }
  // Same shapes app.js reminders accept: "in 30 minutes",
  // "tomorrow at 9am", "today/tonight at 6:30 pm", bare "at 7".
  function parseWhen(text, now) {
    now = now || new Date();
    var lower = String(text || '').toLowerCase();
    var m = lower.match(/\bin\s+(\d{1,4})\s*(minutes?|mins?|hours?|hrs?|days?)\b/);
    if (m) {
      var mult = m[2].indexOf('day') === 0 ? 86400000 : m[2].indexOf('h') === 0 ? 3600000 : 60000;
      return now.getTime() + Number(m[1]) * mult;
    }
    var tm = lower.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/) ||
      lower.match(/\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/) ||
      lower.match(/\b(\d{1,2})\s*(am|pm)\b/);
    var tomorrow = /\btomorrow\b/.test(lower);
    if (tomorrow || /\b(today|tonight|at)\b/.test(lower)) {
      var d = new Date(now);
      if (tomorrow) d.setDate(d.getDate() + 1);
      var hour = tm ? Number(tm[1]) : 9;
      var minute = tm && /^\d{2}$/.test(tm[2] || '') ? Number(tm[2]) : 0;
      var ap = tm ? (tm[3] || (tm[2] === 'am' || tm[2] === 'pm' ? tm[2] : null)) : null;
      if (ap === 'pm' && hour < 12) hour += 12;
      if (ap === 'am' && hour === 12) hour = 0;
      if (!ap && /\b(tonight|evening)\b/.test(lower) && hour < 12) hour += 12;
      if (hour > 23 || minute > 59) return 0;
      d.setHours(hour, minute, 0, 0);
      if (!tomorrow && d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
      return d.getTime();
    }
    return 0;
  }
  function stripWhen(s) {
    return clean(String(s || '')
      .replace(/\bin\s+\d{1,4}\s*(minutes?|mins?|hours?|hrs?|days?)\b/i, '')
      .replace(/\b(tomorrow|today|tonight)\b/gi, '')
      .replace(/\bat\s+\d{1,2}(?::\d{2})?\s*(am|pm)?\b/i, '')
      .replace(/\s+/g, ' ')).replace(/[.]+$/, '');
  }
  var CONFIRM_VERBS = /\b(send|post|publish|delete|remove|spend|pay|buy|purchase|order|book|transfer|share)\b/i;
  var PHONE_CONTROL = /\b(open|launch|start)\s+(whatsapp|instagram|youtube|facebook|twitter|telegram|gmail|chrome|safari|spotify|netflix|the\s+\w+\s+app|\w+\s+app)\b|\b(call|phone|dial)\s+\w|\b(volume|brightness|flashlight|torch|wi-?fi|bluetooth|airplane mode|lock (the )?(phone|screen)|unlock|screenshot|screen shot|turn (on|off) (the )?(phone|screen|data|hotspot))\b/i;

  function parseCommand(raw) {
    var original = clean(raw);
    var s = stripWake(original);
    var low = s.toLowerCase().replace(/[?.!]+$/, '');
    if (!low) return { kind: 'empty' };
    if (/^(stop|quiet|cancel|goodbye|bye|that'?s all|enough|shut up|stop listening)$/.test(low)) return { kind: 'stop' };
    if (/^(yes|yeah|yep|confirm|do it|go ahead|ok|okay|sure)$/.test(low)) return { kind: 'yes' };
    if (/^(no|nope|don'?t|do not|cancel that|never mind|nevermind)$/.test(low)) return { kind: 'no' };
    if (/^(help|what can you do|ultron help|commands)$/.test(low)) return { kind: 'help' };
    if (/^(what('?s| is) the time|time|what time is it)$/.test(low)) return { kind: 'time' };
    if (/^(what('?s| is) (the )?(date|day)|date|today'?s date)$/.test(low)) return { kind: 'date' };
    var m;
    if ((m = low.match(/^(?:what'?s the )?weather(?: in| at| for)?\s*([a-z][a-z .'-]*)?$/)) ||
        (m = low.match(/^weather in ([a-z][a-z .'-]*)$/))) {
      return { kind: 'weather', city: clean(m[1] || '').replace(/\b(now|today|please)$/, '').trim() };
    }
    if (/^(latest |today'?s |top )?(news|headlines)\b/.test(low) || /^what'?s (in the )?news\b/.test(low)) {
      var topic = clean(s.replace(/^(latest|today'?s|top)?\s*(news|headlines)\s*(about|on|for)?\s*/i, '')
        .replace(/^what'?s (in the )?news\s*(about|on)?\s*/i, ''));
      return { kind: 'news', topic: topic };
    }
    if ((m = s.match(/^(?:please\s+)?remind me(?:\s+to)?\s+(.+)$/i))) {
      var dueAt = parseWhen(m[1]);
      return { kind: 'reminder', text: stripWhen(m[1]) || 'Reminder', dueAt: dueAt };
    }
    if (/\b(timer|countdown)\b/i.test(low) && /\b(set|start|for)\b/i.test(low)) {
      var ms = parseDurationMs(low);
      var label = clean(s.replace(/^(please\s+)?(set|start)\s+(a\s+)?(timer|countdown)\s*(for\s+)?/i, '')
        .replace(/\b\d+(?:\.\d+)?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/i, '')
        .replace(/^(for|to)\s+/i, '')) || 'Timer';
      return { kind: 'timer', ms: ms, label: label };
    }
    if ((m = s.match(/^(?:take a note|note down|note|write down)[:\s]+(.+)$/i))) {
      return { kind: 'note', text: clean(m[1]) };
    }
    if (/^(open (the )?camera|take a (photo|picture|selfie)|camera)$/.test(low)) return { kind: 'camera' };
    if (/\b(describe|what('?s| is) in|look at|read)\b.*\b(photo|picture|image|this)\b/i.test(low) ||
        /^(describe this|what is this)$/.test(low)) return { kind: 'photo' };
    if (PHONE_CONTROL.test(low)) return { kind: 'phone', text: s };
    if (CONFIRM_VERBS.test(low) && !/^(how|what|why|when|where|can you explain)\b/i.test(low)) {
      var verb = (low.match(CONFIRM_VERBS) || [])[1] || 'do';
      return { kind: 'confirm', verb: verb.toLowerCase(), text: s };
    }
    return { kind: 'general', text: s };
  }

  function phoneAlternative(text) {
    var low = String(text || '').toLowerCase();
    var alt = 'I can draft it here, set a reminder, or answer questions instead.';
    if (/\b(call|phone|dial)\b/.test(low)) alt = 'I can set a reminder to call, or draft what you want to say.';
    else if (/\bwhatsapp|instagram|telegram|message\b/.test(low)) alt = 'I can draft the message here for you to paste, and ask before anything is sent.';
    else if (/\bvolume|brightness|flashlight|torch|wi-?fi|bluetooth\b/.test(low)) alt = 'That switch lives in your phone settings — one swipe down on iPhone.';
    else if (/\bopen|launch\b/.test(low)) alt = 'I can answer or build things here in Memo instead.';
    return 'I can\'t control your phone or other apps from Memo — no web app can. ' + alt;
  }
  function helpText() {
    return 'Say things like: weather in Chennai, latest news, remind me to call home in 30 minutes, ' +
      'set a timer for 5 minutes, note buy milk, open camera, or ask me anything. ' +
      'With the wake-word toggle on, say Hey Memo then your command. ' +
      'I ask yes or no before send, post, delete or spend. Say Memo sleep or Memo stop anytime.';
  }
  function stripForSpeech(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, ' Code is in the chat. ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[#>*_`|]/g, ' ')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 1500);
  }
  function chunkSpeech(text) {
    var t = stripForSpeech(text);
    if (!t) return [];
    return (t.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [t]).map(function (p) { return p.trim(); }).filter(Boolean);
  }
  function fmtWhen(ts) {
    try {
      return new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(ts));
    } catch (e) { return new Date(ts).toLocaleString(); }
  }
  function fmtDuration(ms) {
    var sec = Math.round(ms / 1000);
    if (sec < 60) return sec + ' seconds';
    var min = Math.round(sec / 60);
    if (min < 60) return min + (min === 1 ? ' minute' : ' minutes');
    var hr = Math.floor(min / 60), rem = min % 60;
    return hr + (hr === 1 ? ' hour' : ' hours') + (rem ? ' ' + rem + ' minutes' : '');
  }

  // Execute one parsed command through app hooks. Returns {say, display}
  // or {confirm:{...}} when yes/no is needed first. hooks:
  // ask(text, displayText)->Promise<string>, weather(city), news(topic),
  // addReminder(text,dueAt), addNote(text), setTimer(ms,label),
  // openCamera(), describePhoto(), now() optional.
  async function execute(cmd, hooks) {
    hooks = hooks || {};
    var now = hooks.now ? hooks.now() : new Date();
    switch (cmd.kind) {
      case 'empty': return { say: 'I didn\'t hear anything. Tap the orb and speak.' };
      case 'help': return { say: helpText() };
      case 'time': return { say: 'It\'s ' + now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.' };
      case 'date': return { say: 'Today is ' + now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '.' };
      case 'weather': {
        var city = cmd.city || hooks.savedCity?.() || 'Chennai';
        if (cmd.city && hooks.saveCity) hooks.saveCity(cmd.city);
        var w = hooks.weather ? await hooks.weather(city) : '';
        return { say: w || ('Weather for ' + city + ' is unavailable right now — check connection and try again.') };
      }
      case 'news': {
        var prompt = 'Latest news' + (cmd.topic ? ' about ' + cmd.topic : '') +
          ' — top 5 headlines, one short line each, plain words for listening.';
        var n = hooks.ask ? await hooks.ask(prompt, 'Latest news' + (cmd.topic ? ' about ' + cmd.topic : '')) : '';
        return { say: n || 'News is unavailable right now — check connection and try again.' };
      }
      case 'reminder': {
        if (!cmd.dueAt) return { say: 'When should I remind you? Say it like: remind me to ' + cmd.text + ' in 30 minutes, or tomorrow at 9 am.' };
        if (hooks.addReminder) hooks.addReminder(cmd.text, cmd.dueAt);
        return { say: 'Reminder set: ' + cmd.text + ', ' + fmtWhen(cmd.dueAt) + '. It fires while Memo is open or installed.' };
      }
      case 'timer': {
        if (!cmd.ms) return { say: 'How long? Say: set a timer for 5 minutes.' };
        if (hooks.setTimer) hooks.setTimer(cmd.ms, cmd.label);
        return { say: 'Timer set for ' + fmtDuration(cmd.ms) + '. Keep Memo open — I\'ll speak when it rings.' };
      }
      case 'note': {
        if (!cmd.text) return { say: 'What should the note say?' };
        if (hooks.addNote) hooks.addNote(cmd.text);
        return { say: 'Noted: ' + cmd.text };
      }
      case 'camera': {
        if (hooks.openCamera) hooks.openCamera();
        return { say: 'Camera opening. Take the photo, then ask me about it.' };
      }
      case 'photo': {
        var p = hooks.describePhoto ? await hooks.describePhoto() : '';
        return { say: p || 'No photo attached yet. Say open camera, take one, then ask again.' };
      }
      case 'phone': return { say: phoneAlternative(cmd.text) };
      case 'confirm':
        return { confirm: cmd, say: 'Before I ' + cmd.verb + ' — you said: ' + cmd.text + '. Say yes to go ahead, or no to cancel.' };
      case 'general': {
        var a = hooks.ask ? await hooks.ask(cmd.text, cmd.text) : '';
        return { say: a || 'I couldn\'t get an answer — check connection or keys in Settings, then try again.' };
      }
      default: return { say: helpText() };
    }
  }
  // After a spoken yes: hand the confirmed action to Memo chat routing.
  // Memo itself never spends/posts directly; chat pipeline keeps its
  // own approvals and the result lands in chat.
  async function executeConfirmed(cmd, hooks) {
    var a = hooks && hooks.ask
      ? await hooks.ask(cmd.text + ' (I confirmed yes by voice. Ask me again in chat before any payment, post, send or delete actually happens.)', cmd.text)
      : '';
    return { say: a || 'Okay, cancelled nothing — it is in your chat to review first.' };
  }


  // Wake word: utterance must START with Memo / Hey Memo (optional
  // hi/hello/ok, optional "Ai") so background talk and words like
  // "memory" never wake it. Returns {woke, command, action} where
  // action is 'wake' | 'sleep' | 'stop' | 'none'.
  function parseWake(raw) {
    var s = clean(raw).replace(/^[.!?,;:\s]+/, '');
    var m = s.match(/^(?:hey|hi|hello|ok|okay)?[,\s]*memo(?:\s+ai)?\b[,:]?\s*(.*)$/i);
    if (!m) return { woke: false, command: '', action: 'none' };
    var command = clean(m[1] || '').replace(/^[,:]\s*/, '');
    var low = command.toLowerCase().replace(/[?.!]+$/, '');
    if (/^(sleep|go to sleep|sleep now|that'?s all|goodbye|bye)$/.test(low)) {
      return { woke: true, command: command, action: 'sleep' };
    }
    if (/^(stop|stop listening|turn off|hands[- ]?free off|shut up)$/.test(low)) {
      return { woke: true, command: command, action: 'stop' };
    }
    return { woke: true, command: command, action: 'wake' };
  }
  function isSleepPhrase(s) {
    return /^(sleep|go to sleep|sleep now|that'?s all|goodbye|bye)$/i.test(clean(s).replace(/[?.!]+$/, ''));
  }
  function isStopPhrase(s) {
    return /^(stop|stop listening|turn off|hands[- ]?free off|shut up|quiet|cancel)$/i.test(clean(s).replace(/[?.!]+$/, ''));
  }

  // Hands-free wake session: listen loop, ignore everything until the
  // wake word, then run one command (same turn or next utterance),
  // speak the reply (Aria preset via io.speak), back to wake listening.
  // Yes/no confirm answers need no wake word. io injected for tests:
  // listen(), speak(text), onState(state, detail), onStop(reason),
  // isVisible() optional, delay(ms) optional.
  function createWakeSession(io, hooks) {
    var session = { state: 'idle', running: false, pendingConfirm: null, lastSay: '', stopReason: '' };
    var delay = io.delay || function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    function set(state, detail) {
      session.state = state;
      if (io.onState) io.onState(state, detail || {});
    }
    async function say(text) {
      session.lastSay = text;
      set('speaking', { say: text });
      await io.speak(text);
    }
    // Run one awake command. Returns 'wake' (keep listening for wake
    // word), 'confirm' (await yes/no), or 'stop' (hands-free off).
    async function runCommand(command) {
      if (isSleepPhrase(command)) { await say('Okay, sleeping. Say Hey Memo to wake me.'); return 'wake'; }
      if (isStopPhrase(command)) { await say('Okay, hands-free off.'); return 'stop'; }
      var cmd = parseCommand(command);
      if (cmd.kind === 'stop') { await say('Okay, sleeping. Say Hey Memo to wake me.'); return 'wake'; }
      if (cmd.kind === 'empty') { await say('I didn\'t hear a command. Say Hey Memo and tell me.'); return 'wake'; }
      set('thinking', { heard: command });
      var out = await execute(cmd, hooks);
      if (!session.running) return 'stop';
      if (out.confirm) { session.pendingConfirm = out.confirm; await say(out.say); return 'confirm'; }
      await say(out.say);
      return 'wake';
    }
    session.start = async function () {
      if (session.running) return;
      session.running = true;
      session.stopReason = '';
      var awaiting = null; // null = wake word, 'command', 'confirm'
      var errors = 0;
      try {
        while (session.running) {
          if (io.isVisible && !io.isVisible()) { session.stopReason = 'hidden'; break; }
          set(awaiting ? 'listening' : 'wake-listening');
          var heard;
          try {
            heard = clean(await io.listen());
            errors = 0;
          } catch (err) {
            if (!session.running) break;
            var msg = err && err.message ? err.message : '';
            if (/permission denied/i.test(msg)) {
              session.stopReason = 'mic-denied';
              set('error', { say: msg + ' Hands-free wake word needs the microphone while Memo is open.' });
              break;
            }
            if (++errors >= 3) {
              session.stopReason = 'error';
              set('error', { say: msg || 'Voice hit a problem — tap the orb to try again.' });
              break;
            }
            await delay(600 * errors);
            continue;
          }
          if (!session.running) break;
          if (!heard) { await delay(250); continue; }
          if (awaiting === 'confirm') {
            var pending = session.pendingConfirm;
            session.pendingConfirm = null;
            awaiting = null;
            var c = parseCommand(heard);
            if (c.kind === 'yes' && pending) {
              set('thinking', { heard: heard });
              var done = await executeConfirmed(pending, hooks);
              if (session.running) await say(done.say);
            } else if (pending) {
              var past = { send: 'sent', post: 'posted', publish: 'published', delete: 'deleted', remove: 'removed', spend: 'spent', pay: 'paid', buy: 'bought', purchase: 'purchased', order: 'ordered', book: 'booked', transfer: 'transferred', share: 'shared' };
              await say('Cancelled. Nothing was ' + (past[pending.verb] || pending.verb + 'ed') + '.');
            }
            continue;
          }
          var command = null;
          if (awaiting === 'command') {
            awaiting = null;
            // A fresh wake word here is fine too ("Memo, weather…").
            var again = parseWake(heard);
            command = again.woke ? again.command : heard;
            if (again.woke && again.action === 'sleep') { await say('Okay, sleeping. Say Hey Memo to wake me.'); continue; }
            if (again.woke && again.action === 'stop') { session.stopReason = 'voice-stop'; await say('Okay, hands-free off.'); break; }
            if (!command) { await say('Yes?'); awaiting = 'command'; continue; }
          } else {
            var w = parseWake(heard);
            if (!w.woke) continue; // background talk: ignored, never run
            set('thinking', { heard: heard });
            if (w.action === 'sleep') { await say('Okay, sleeping. Say Hey Memo to wake me.'); continue; }
            if (w.action === 'stop') { session.stopReason = 'voice-stop'; await say('Okay, hands-free off.'); break; }
            if (!w.command) { await say('Yes?'); awaiting = 'command'; continue; }
            command = w.command;
          }
          var next = await runCommand(command);
          if (!session.running || next === 'stop') {
            if (next === 'stop' && !session.stopReason) session.stopReason = 'voice-stop';
            break;
          }
          awaiting = next === 'confirm' ? 'confirm' : null;
        }
      } finally {
        var wasRunning = session.running;
        session.running = false;
        session.pendingConfirm = null;
        if (session.state !== 'error') set('idle', { reason: session.stopReason });
        if (wasRunning && io.onStop) io.onStop(session.stopReason || 'stopped');
      }
    };
    session.stop = function (reason) {
      session.stopReason = reason || 'stopped';
      session.running = false;
      session.pendingConfirm = null;
      if (io.cancelSpeak) io.cancelSpeak();
      if (io.cancelListen) io.cancelListen();
      set('idle', { reason: session.stopReason });
    };
    return session;
  }

  // Hands-free session state machine, io injected for tests + browser.
  // io: listen()->Promise<string>, speak(text)->Promise, onState(state, detail)
  function createSession(io, hooks) {
    var session = { state: 'idle', running: false, handsFree: false, pendingConfirm: null, lastSay: '' };
    function set(state, detail) {
      session.state = state;
      if (io.onState) io.onState(state, detail || {});
    }
    async function say(text) {
      session.lastSay = text;
      set('speaking', { say: text });
      await io.speak(text);
    }
    async function turn() {
      set('listening');
      var heard = clean(await io.listen());
      if (!session.running) return false;
      set('thinking', { heard: heard });
      var cmd = parseCommand(heard);
      if (cmd.kind === 'stop') { await say('Okay, stopping.'); return false; }
      if (session.pendingConfirm) {
        var pending = session.pendingConfirm;
        session.pendingConfirm = null;
        if (cmd.kind === 'yes') {
          var done = await executeConfirmed(pending, hooks);
          if (session.running) await say(done.say);
          return session.running;
        }
        var past = { send: 'sent', post: 'posted', publish: 'published', delete: 'deleted', remove: 'removed', spend: 'spent', pay: 'paid', buy: 'bought', purchase: 'purchased', order: 'ordered', book: 'booked', transfer: 'transferred', share: 'shared' };
        await say('Cancelled. Nothing was ' + (past[pending.verb] || pending.verb + 'ed') + '.');
        return session.running;
      }
      if (cmd.kind === 'yes' || cmd.kind === 'no') {
        await say('Nothing waiting for a yes or no. Ask me something.');
        return session.running;
      }
      var out = await execute(cmd, hooks);
      if (!session.running) return false;
      if (out.confirm) session.pendingConfirm = out.confirm;
      await say(out.say);
      return session.running;
    }
    session.start = async function (handsFree) {
      if (session.running) return;
      session.running = true;
      session.handsFree = !!handsFree;
      try {
        do { if (!await turn()) break; } while (session.running && session.handsFree);
      } catch (err) {
        if (session.running) {
          try { await say(err && err.message ? err.message : 'Voice hit a problem — tap the orb to try again.'); } catch (e) {}
        }
      } finally {
        session.running = false;
        session.pendingConfirm = null;
        set('idle');
      }
    };
    session.stop = function () {
      session.running = false;
      session.pendingConfirm = null;
      if (io.cancelSpeak) io.cancelSpeak();
      if (io.cancelListen) io.cancelListen();
      set('idle');
    };
    return session;
  }

  root.MemoUltron = {
    parseCommand: parseCommand, parseWhen: parseWhen, parseDurationMs: parseDurationMs,
    execute: execute, executeConfirmed: executeConfirmed, createSession: createSession,
    stripForSpeech: stripForSpeech, chunkSpeech: chunkSpeech, phoneAlternative: phoneAlternative,
    helpText: helpText, HANDSFREE_KEY: HANDSFREE_KEY, CITY_KEY: CITY_KEY, WAKE_KEY: WAKE_KEY,
    parseWake: parseWake, createWakeSession: createWakeSession,
    VOICE_KEY: VOICE_KEY, VOICE_PRESETS: VOICE_PRESETS,
    defaultVoiceSettings: defaultVoiceSettings, normalizeVoiceSettings: normalizeVoiceSettings,
    presetSettings: presetSettings, pickVoice: pickVoice, version: 'v154'
  };

  // ---------- Browser UI (skipped in Node tests) ----------
  if (typeof document === 'undefined' || !document.getElementById) return;
  var hooks = null;
  var session = null;
  var wakeSession = null;
  var wakeWanted = false; // toggle preference; mic only runs visible+open
  var wakeAutoResume = false;
  var activeRecognition = null;
  var activeRecorder = null;

  function el(id) { return document.getElementById(id); }
  var voiceSettings = null;
  var cachedVoices = [];
  function loadVoiceSettings() {
    if (voiceSettings) return voiceSettings;
    var raw = null;
    try { raw = localStorage.getItem(VOICE_KEY); } catch (e) {}
    voiceSettings = normalizeVoiceSettings(raw);
    return voiceSettings;
  }
  function saveVoiceSettings() {
    try { localStorage.setItem(VOICE_KEY, JSON.stringify(voiceSettings)); } catch (e) {}
  }
  function refreshVoices() {
    try { cachedVoices = ('speechSynthesis' in root && speechSynthesis.getVoices) ? speechSynthesis.getVoices() || [] : []; }
    catch (e) { cachedVoices = []; }
    return cachedVoices;
  }
  function syncVoiceUi() {
    var s = loadVoiceSettings();
    var btns = document.querySelectorAll('[data-ultron-voice]');
    btns.forEach(function (b) {
      var on = b.getAttribute('data-ultron-voice') === s.preset;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var pitch = el('ultronPitch'), rate = el('ultronRate');
    if (pitch) pitch.value = String(s.pitch);
    if (rate) rate.value = String(s.rate);
    var pv = el('ultronPitchVal'), rv = el('ultronRateVal');
    if (pv) pv.textContent = s.pitch.toFixed(2);
    if (rv) rv.textContent = s.rate.toFixed(2);
  }
  root.MemoUltron.getVoiceSettings = function () { return Object.assign({}, loadVoiceSettings()); };
  root.MemoUltron.setVoicePreset = function (id) {
    voiceSettings = presetSettings(id);
    saveVoiceSettings(); syncVoiceUi();
    return Object.assign({}, voiceSettings);
  };
  root.MemoUltron.testVoice = function () {
    var s = loadVoiceSettings();
    var label = (VOICE_PRESETS[s.preset] || VOICE_PRESETS.aria).label;
    return speakBrowser('I am Ultron. ' + label + ' voice. Memo is ready.');
  };
  function setUi(state, detail) {
    var orb = el('ultronOrb'), status = el('ultronStatus'), heard = el('ultronHeard'), answer = el('ultronAnswer');
    if (orb && orb.dataset.state !== state) { orb.dataset.state = state; orb.setAttribute('aria-label', 'Ultron voice — ' + state); } // v165 no same-state repaint
    var labels = { idle: 'Tap the orb and speak', listening: 'Listening…', thinking: 'Thinking…', speaking: 'Speaking — say stop or tap Stop',
      'wake-listening': 'Hands-free on — say “Hey Memo”', error: 'Voice problem — see below' };
    if (status) status.textContent = labels[state] || state;
    if (detail && detail.heard && heard) heard.textContent = '“' + detail.heard + '”';
    if (detail && detail.say && answer) answer.textContent = detail.say;
    syncWakePill(state);
  }
  function syncWakePill(state) {
    var pill = el('ultronWakePill'), btn = el('ultronBtn');
    var on = !!(wakeSession && wakeSession.running);
    if (pill) {
      pill.hidden = !on;
      if (on) pill.textContent = state === 'wake-listening' ? '🎙 Say “Hey Memo”'
        : state === 'listening' ? '🎙 Listening…'
        : state === 'thinking' ? '🎙 Memo is working…'
        : state === 'speaking' ? '🎙 Memo is speaking…'
        : '🎙 Hands-free on';
    }
    if (btn) {
      btn.dataset.wake = on ? (state || 'on') : '';
      btn.setAttribute('aria-label', on ? 'Ultron hands-free on — say Hey Memo' : 'Ultron voice assistant');
      btn.title = on ? 'Hands-free on — say Hey Memo' : 'Ultron voice assistant';
    }
  }
  function syncWakeToggle() {
    var t = el('ultronWakeToggle');
    if (t) t.checked = wakeWanted;
  }
  function setWakeWanted(on) {
    wakeWanted = !!on;
    try { localStorage.setItem(WAKE_KEY, wakeWanted ? 'on' : 'off'); } catch (e) {}
    syncWakeToggle();
  }
  function speakBrowser(text) {
    return new Promise(function (resolve) {
      var parts = chunkSpeech(text);
      if (!parts.length || !('speechSynthesis' in root)) { resolve(); return; }
      speechSynthesis.cancel();
      var s = loadVoiceSettings();
      var preset = VOICE_PRESETS[s.preset] || VOICE_PRESETS.aria;
      if (!cachedVoices.length) refreshVoices();
      var voice = pickVoice(cachedVoices, s.preset);
      var i = 0;
      var next = function () {
        if (i >= parts.length) { resolve(); return; }
        var u = new SpeechSynthesisUtterance(parts[i++]);
        u.lang = (voice && voice.lang) || preset.lang;
        u.pitch = s.pitch; u.rate = s.rate;
        if (voice) { try { u.voice = voice; } catch (e) {} }
        u.onend = next; u.onerror = next;
        speechSynthesis.speak(u);
      };
      next();
      // iOS sometimes never fires onend for a cancelled queue; cap wait.
      setTimeout(resolve, Math.min(60000, 4000 + text.length * 90));
    });
  }
  function listenWebSpeech() {
    return new Promise(function (resolve, reject) {
      var SR = root.SpeechRecognition || root.webkitSpeechRecognition;
      if (!SR) { reject(new Error('no-webspeech')); return; }
      var rec = new SR();
      activeRecognition = rec;
      rec.lang = 'en-IN'; rec.interimResults = false; rec.continuous = false; rec.maxAlternatives = 1;
      var settled = false;
      var done = function (fn, v) { if (!settled) { settled = true; activeRecognition = null; fn(v); } };
      rec.onresult = function (e) {
        var t = '';
        for (var i = 0; i < (e.results || []).length; i++) t += e.results[i][0].transcript || '';
        done(resolve, t);
      };
      rec.onerror = function (e) {
        var code = e && e.error || '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          done(reject, new Error('Microphone permission denied — allow microphone for Memo, then tap the orb.'));
        } else if (code === 'no-speech' || code === 'aborted') done(resolve, '');
        else done(reject, new Error('no-webspeech'));
      };
      rec.onend = function () { done(resolve, ''); };
      try { rec.start(); } catch (e) { done(reject, new Error('no-webspeech')); }
    });
  }
  // Record until ~1.2s silence after speech (max 30s), then transcribe
  // through hooks: sherpa on-device if ready, else free Groq/Gemini.
  async function listenRecord() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Voice input is not available in this browser — use your keyboard mic in chat instead.');
    }
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { throw new Error('Microphone permission denied — allow microphone for Memo, then tap the orb.'); }
    var chunks = [];
    var rec = new MediaRecorder(stream);
    activeRecorder = rec;
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    var stopped = new Promise(function (r) { rec.onstop = r; });
    rec.start();
    var AC = root.AudioContext || root.webkitAudioContext;
    var ctx = AC ? new AC() : null;
    var analyser = null, data = null;
    if (ctx) {
      try {
        var src = ctx.createMediaStreamSource(stream);
        analyser = ctx.createAnalyser(); analyser.fftSize = 512;
        src.connect(analyser); data = new Uint8Array(analyser.fftSize);
      } catch (e) { analyser = null; }
    }
    var started = Date.now(), lastLoud = 0, heardSpeech = false;
    await new Promise(function (resolve) {
      var tick = function () {
        var nowMs = Date.now();
        if (!activeRecorder || rec.state !== 'recording') { resolve(); return; }
        if (analyser) {
          analyser.getByteTimeDomainData(data);
          var sum = 0;
          for (var i = 0; i < data.length; i++) { var v = (data[i] - 128) / 128; sum += v * v; }
          if (Math.sqrt(sum / data.length) > 0.03) { heardSpeech = true; lastLoud = nowMs; }
        }
        if ((heardSpeech && nowMs - lastLoud > 1200) || nowMs - started > 30000 ||
            (!heardSpeech && nowMs - started > 8000)) { resolve(); return; }
        setTimeout(tick, 120);
      };
      tick();
    });
    try { if (rec.state === 'recording') rec.stop(); } catch (e) {}
    await stopped;
    stream.getTracks().forEach(function (t) { t.stop(); });
    if (ctx) { try { ctx.close(); } catch (e) {} }
    activeRecorder = null;
    var blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
    if (!blob.size || !heardSpeech && blob.size < 2000) return '';
    if (!hooks || !hooks.transcribeBlob) throw new Error('No transcription available — add a free Groq or Gemini key in Settings, or enable sherpa voice.');
    return clean(await hooks.transcribeBlob(blob));
  }
  async function listenBrowser() {
    var sherpaReady = root.MemoSherpaVoice && root.MemoSherpaVoice.status &&
      root.MemoSherpaVoice.status().status === 'ready';
    if (sherpaReady) return listenRecord();
    try { return await listenWebSpeech(); }
    catch (e) {
      if (e && e.message === 'no-webspeech') return listenRecord();
      throw e;
    }
  }
  function handsFreeOn() {
    var t = el('ultronHandsFree');
    return !!(t && t.checked);
  }
  function ensureSession() {
    if (session) return session;
    session = createSession({
      listen: listenBrowser,
      speak: speakBrowser,
      onState: setUi,
      cancelSpeak: function () { if ('speechSynthesis' in root) speechSynthesis.cancel(); },
      cancelListen: function () {
        try { if (activeRecognition) activeRecognition.stop(); } catch (e) {}
        try { if (activeRecorder && activeRecorder.state === 'recording') activeRecorder.stop(); } catch (e) {}
        activeRecognition = null; activeRecorder = null;
      }
    }, hooks || {});
    return session;
  }
  function ensureWakeSession() {
    if (wakeSession) return wakeSession;
    wakeSession = createWakeSession({
      listen: listenBrowser,
      speak: speakBrowser,
      onState: setUi,
      isVisible: function () { return !document.hidden; },
      cancelSpeak: function () { if ('speechSynthesis' in root) speechSynthesis.cancel(); },
      cancelListen: function () {
        try { if (activeRecognition) activeRecognition.stop(); } catch (e) {}
        try { if (activeRecorder && activeRecorder.state === 'recording') activeRecorder.stop(); } catch (e) {}
        activeRecognition = null; activeRecorder = null;
      },
      onStop: function (reason) {
        syncWakePill('idle');
        if (reason === 'voice-stop') { setWakeWanted(false); setUi('idle'); }
        else if (reason === 'mic-denied' || reason === 'error') {
          if (wakeAutoResume) {
            // iOS may demand a tap after background — keep the toggle
            // on and say so, instead of silently turning hands-free off.
            var st = el('ultronStatus');
            if (st) st.textContent = 'Wake word is on — tap the orb to resume listening.';
          } else setWakeWanted(false);
        } else if (reason === 'hidden') {
          var status = el('ultronStatus');
          if (status) status.textContent = 'Hands-free paused — Memo was hidden. iPhone stops the mic in the background; reopen Memo to resume.';
        }
      }
    }, hooks || {});
    return wakeSession;
  }
  function startWake(autoResume) {
    wakeAutoResume = !!autoResume;
    if (session && session.running) session.stop();
    // Prime TTS inside the tap gesture (iOS requirement).
    if ('speechSynthesis' in root) {
      try { var u = new SpeechSynthesisUtterance(''); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
    }
    setWakeWanted(true);
    ensureWakeSession().start();
    syncWakePill('wake-listening');
  }
  function stopWake(reason) {
    if (wakeSession && wakeSession.running) wakeSession.stop(reason || 'stopped');
    syncWakePill('idle');
  }
  root.MemoUltron.startWake = startWake;
  root.MemoUltron.stopWake = stopWake;
  root.MemoUltron.wakeRunning = function () { return !!(wakeSession && wakeSession.running); };
  function open() {
    var modal = el('ultronModal');
    if (!modal) return;
    var t = el('ultronHandsFree');
    if (t) { try { t.checked = localStorage.getItem(HANDSFREE_KEY) === 'on'; } catch (e) {} }
    try { wakeWanted = localStorage.getItem(WAKE_KEY) === 'on'; } catch (e) {}
    syncWakeToggle();
    refreshVoices();
    syncVoiceUi();
    if (wakeSession && wakeSession.running) setUi(wakeSession.state);
    else if (wakeWanted) {
      setUi('idle');
      var status = el('ultronStatus');
      if (status) status.textContent = 'Wake word is on — tap the orb to start listening (mic needs your tap).';
    } else setUi('idle');
    if (typeof modal.showModal === 'function' && !modal.open) modal.showModal();
    else modal.hidden = false;
  }
  function close() {
    // Wake-word hands-free keeps listening in the main app while Memo
    // stays open and visible; only the normal orb session stops here.
    if (session) session.stop();
    var modal = el('ultronModal');
    if (modal && modal.open && modal.close) modal.close();
    else if (modal) modal.hidden = true;
  }
  function toggle() {
    if (wakeSession && wakeSession.running) { setWakeWanted(false); stopWake('stopped'); setUi('idle'); return; }
    if (wakeWanted) { startWake(); return; }
    var s = ensureSession();
    if (s.running) { s.stop(); return; }
    // Prime TTS inside the tap gesture (iOS requirement).
    if ('speechSynthesis' in root) {
      try { var u = new SpeechSynthesisUtterance(''); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
    }
    s.start(handsFreeOn());
  }
  root.MemoUltron.open = open;
  root.MemoUltron.close = close;
  root.MemoUltron.init = function (appHooks) {
    hooks = appHooks || {};
    session = null;
    wakeSession = null;
    try { wakeWanted = localStorage.getItem(WAKE_KEY) === 'on'; } catch (e) {}
    syncWakeToggle(); syncWakePill('idle');
    var orbBtn = el('ultronBtn');
    if (orbBtn && !orbBtn.dataset.ultronBound) {
      orbBtn.dataset.ultronBound = '1';
      orbBtn.addEventListener('click', open);
    }
    var navBtn = el('openUltronNavBtn');
    if (navBtn && !navBtn.dataset.ultronBound) {
      navBtn.dataset.ultronBound = '1';
      navBtn.addEventListener('click', function () {
        var sheet = el('optionsSheet'); if (sheet) sheet.hidden = true;
        open();
      });
    }
    var orb = el('ultronOrb');
    if (orb && !orb.dataset.ultronBound) {
      orb.dataset.ultronBound = '1';
      orb.addEventListener('click', toggle);
    }
    var stopBtn = el('ultronStopBtn');
    if (stopBtn && !stopBtn.dataset.ultronBound) {
      stopBtn.dataset.ultronBound = '1';
      stopBtn.addEventListener('click', function () { if (session) session.stop(); setWakeWanted(false); stopWake('stopped'); setUi('idle'); });
    }
    var closeBtn = el('closeUltronBtn');
    if (closeBtn && !closeBtn.dataset.ultronBound) {
      closeBtn.dataset.ultronBound = '1';
      closeBtn.addEventListener('click', close);
    }
    var modal = el('ultronModal');
    if (modal && !modal.dataset.ultronBound) {
      modal.dataset.ultronBound = '1';
      modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
      modal.addEventListener('close', function () { if (session) session.stop(); }); // wake keeps running while app visible
    }
    var t = el('ultronHandsFree');
    if (t && !t.dataset.ultronBound) {
      t.dataset.ultronBound = '1';
      t.addEventListener('change', function () {
        try { localStorage.setItem(HANDSFREE_KEY, t.checked ? 'on' : 'off'); } catch (e) {}
        if (session && session.running) session.handsFree = t.checked;
      });
    }
    var wakeToggle = el('ultronWakeToggle');
    if (wakeToggle && !wakeToggle.dataset.ultronBound) {
      wakeToggle.dataset.ultronBound = '1';
      wakeToggle.addEventListener('change', function () {
        if (wakeToggle.checked) startWake();
        else { setWakeWanted(false); stopWake('stopped'); setUi('idle'); }
      });
    }
    var pill = el('ultronWakePill');
    if (pill && !pill.dataset.ultronBound) {
      pill.dataset.ultronBound = '1';
      pill.addEventListener('click', open);
    }
    // v153 voice customise: preset buttons + pitch/rate sliders + test.
    refreshVoices();
    if ('speechSynthesis' in root && speechSynthesis.addEventListener) {
      try { speechSynthesis.addEventListener('voiceschanged', refreshVoices); } catch (e) {}
    }
    syncVoiceUi();
    document.querySelectorAll('[data-ultron-voice]').forEach(function (b) {
      if (b.dataset.ultronBound) return;
      b.dataset.ultronBound = '1';
      b.addEventListener('click', function () {
        root.MemoUltron.setVoicePreset(b.getAttribute('data-ultron-voice'));
      });
    });
    [['ultronPitch', 'pitch'], ['ultronRate', 'rate']].forEach(function (pair) {
      var input = el(pair[0]);
      if (!input || input.dataset.ultronBound) return;
      input.dataset.ultronBound = '1';
      input.addEventListener('input', function () {
        var s = loadVoiceSettings();
        s[pair[1]] = Number(input.value);
        voiceSettings = normalizeVoiceSettings(s);
        saveVoiceSettings(); syncVoiceUi();
      });
    });
    var testBtn = el('ultronTestVoiceBtn');
    if (testBtn && !testBtn.dataset.ultronBound) {
      testBtn.dataset.ultronBound = '1';
      testBtn.addEventListener('click', function () { root.MemoUltron.testVoice(); });
    }
    document.addEventListener('visibilitychange', function () {
      // Hands-free only while the page is open and visible — honest
      // iOS limit: background/locked/closed stops the mic for web apps.
      if (document.hidden) {
        if (session && session.running) session.stop();
        stopWake('hidden');
      } else if (wakeWanted && !(wakeSession && wakeSession.running)) {
        // Back on screen: try to resume; if iOS wants a tap, the
        // error/status says so and the orb restarts it.
        startWake(true);
      }
    });
    root.addEventListener('pagehide', function () { stopWake('hidden'); });
  };
})(typeof window !== 'undefined' ? window : globalThis);
