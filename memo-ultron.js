// Memo v169 natural voice — Gemini free-key TTS first (Aoede), Groq
// Orpheus second, fixed phone voice last. Full script spoken, chunked
// with human pauses, prefetched, cached; stop interrupts instantly.
// Sherpa/Kokoro WASM rejected: 60-100MB+ model, CSP script-src blocks
// CDN glue, slow first load on iPhone. Unofficial Edge/Google TTS
// endpoints rejected: terms/CORS/reliability risk.
// v167: gesture unlock, no cancel-before-
// speak (iOS drops it), voiceschanged wait, compact-voice rejection,
// natural pitch/rate, chunk watchdog + resume, recognition-service
// fallback to record+transcribe, mic error steps, visible self-test.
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
  var MALE_NAMES = ['daniel', 'david', 'rishi', 'george', 'arthur', 'brian', 'christopher', 'eric', 'guy', 'male', 'man', 'alex', 'fred', 'thomas', 'tom', 'tim', 'oliver', 'james', 'ryan', 'matthew', 'justin', 'joey', 'russell', 'prabhat', 'ravi', 'hemant', 'albert', 'aaron', 'bruce', 'gordon', 'jamie', 'junior', 'lee', 'malcolm', 'martin', 'nicky', 'ralph', 'xander', 'yannick', 'luca', 'diego', 'jorge', 'juan', 'pierre', 'hans', 'ivan'];
  // Apple novelty / robotic voices: never a human assistant voice.
  var NOVELTY_NAMES = ['albert', 'bad news', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'deranged', 'good news', 'hysterical', 'pipe organ', 'trinoids', 'whisper', 'zarvox', 'fred', 'junior', 'ralph', 'kathy', 'princess', 'vicki', 'bruce'];
  var FEMALE_PRESETS = { aria: 1, cute: 1, slowSoft: 1, slowSweet: 1, slowIndian: 1, slowCalm: 1, soft: 1 };
  var VOICE_PRESETS = {
    aria: { id: 'aria', label: 'Aria warm young girl', pitch: 1.0, rate: 0.98, lang: 'en-IN', prefer: ['samantha', 'karen', 'moira', 'tessa', 'veena', 'serena', 'fiona', 'aria', 'jenny', 'zira'].concat(FEMALE_NAMES), avoid: MALE_NAMES },
    cute: { id: 'cute', label: 'Normal cute girl', pitch: 1.08, rate: 0.96, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    slowSoft: { id: 'slowSoft', label: 'Slow soft girl', pitch: 1.05, rate: 0.85, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    slowSweet: { id: 'slowSweet', label: 'Slow sweet girl', pitch: 1.12, rate: 0.88, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    slowIndian: { id: 'slowIndian', label: 'Slow Indian girl', pitch: 1.05, rate: 0.88, lang: 'en-IN', prefer: ['veena','lekha','priya','heera','kalpana','neerja','en-in','india','indian'].concat(FEMALE_NAMES), avoid: MALE_NAMES },
    slowCalm: { id: 'slowCalm', label: 'Slow calm girl', pitch: 1.0, rate: 0.85, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    deep: { id: 'deep', label: 'Deep male Ultron', pitch: 0.72, rate: 0.92, lang: 'en-IN', prefer: MALE_NAMES, avoid: FEMALE_NAMES },
    soft: { id: 'soft', label: 'Soft female', pitch: 1.05, rate: 0.98, lang: 'en-IN', prefer: FEMALE_NAMES, avoid: MALE_NAMES },
    indian: { id: 'indian', label: 'Indian English male', pitch: 0.95, rate: 0.98, lang: 'en-IN', prefer: ['rishi', 'prabhat', 'ravi', 'hemant', 'en-in', 'india', 'indian'].concat(MALE_NAMES), avoid: FEMALE_NAMES },
    robot: { id: 'robot', label: 'Fast robot', pitch: 0.6, rate: 1.15, lang: 'en-IN', prefer: MALE_NAMES, avoid: FEMALE_NAMES }
  };
  // Exact untouched defaults from older versions migrate to the natural
  // v167 tuning; any customised pitch/rate is preserved as-is.
  var LEGACY_PRESET_VALUES = {
    aria: [1.05, 0.95], cute: [1.15, 0.92], slowSoft: [1.1, 0.78],
    slowSweet: [1.25, 0.8], slowIndian: [1.12, 0.8], slowCalm: [1.0, 0.75],
    deep: [0.55, 0.88], soft: [1.15, 0.95], indian: [0.9, 0.98], robot: [0.45, 1.35]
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
    var legacy = LEGACY_PRESET_VALUES[s.preset];
    if (legacy && Number(s.pitch) === legacy[0] && Number(s.rate) === legacy[1]) return presetSettings(s.preset);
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
  // Word-boundary name match: substring matching made "Samantha" hit
  // the male avoid word "man" and "female" hit "male", so iPhone's
  // best voice was penalised and a robotic compact voice could win.
  function nameHas(name, word) {
    var esc = String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('(^|[^a-z])' + esc + '([^a-z]|$)').test(name);
  }
  // Hard exclusion (v169): for Aria/female presets a novelty, robotic
  // or male voice can NEVER win — device diag showed "Albert en-US"
  // because Albert was missing from the avoid list and scored as a
  // plain local en-US voice. Matching checks name AND voiceURI tokens.
  function isExcludedVoice(v, presetId) {
    var preset = VOICE_PRESETS[presetId] || VOICE_PRESETS.aria;
    var hay = String((v && v.name) || '').toLowerCase() + ' ' +
      String((v && v.voiceURI) || '').toLowerCase().replace(/[^a-z]+/g, ' ');
    var hit = function (list) {
      return list.some(function (n) { return nameHas(hay, n); });
    };
    if (FEMALE_PRESETS[preset.id]) return hit(NOVELTY_NAMES) || hit(MALE_NAMES);
    if (preset.id === 'robot') return false; // robotic is the point there
    return hit(NOVELTY_NAMES); // deep/indian male: human male, not novelty
  }
  function scoreVoice(v, presetId) {
    var preset = VOICE_PRESETS[presetId] || VOICE_PRESETS.aria;
    if (isExcludedVoice(v, presetId)) return -1000;
    var name = String((v && v.name) || '').toLowerCase();
    var uri = String((v && v.voiceURI) || '').toLowerCase();
    var lang = String((v && v.lang) || '').toLowerCase().replace('_', '-');
    var score = 0;
    if (lang === preset.lang.toLowerCase()) score += 30;
    else if (lang.indexOf('en-') === 0) score += 22;
    else if (lang === 'en') score += 14;
    else score -= 70;
    preset.prefer.forEach(function (n, i) { if (nameHas(name, n) || nameHas(lang, n)) score += Math.max(4, 60 - i * 4); });
    preset.avoid.forEach(function (n) { if (nameHas(name, n)) score -= 80; });
    // iOS "compact" voices are the robotic ones; enhanced/premium are
    // the natural downloads. Quality beats accent.
    if (/compact/.test(name) || /compact/.test(uri)) score -= 90;
    if (/enhanced|premium|neural|natural/.test(name) || /enhanced|premium|neural|natural/.test(uri)) score += 40;
    if (/siri/.test(name) || /siri/.test(uri)) score += 18;
    if (v && v.localService) score += 8;
    if (v && v.default) score += 3;
    return score;
  }
  function pickVoice(voices, presetId) {
    var list = (voices || []).filter(function (v) { return v && v.name; });
    if (!list.length) return null;
    // Excluded voices are removed before scoring, not just penalised:
    // Albert/Fred/Daniel/Alex/Tom can never be Aria, however the
    // accent/quality bonuses fall.
    var eligible = list.filter(function (v) { return !isExcludedVoice(v, presetId); });
    if (!eligible.length) return null; // only bad voices: phone default, diag says so
    var best = null, bestScore = -Infinity;
    eligible.forEach(function (v) {
      var score = scoreVoice(v, presetId);
      if (score > bestScore) { bestScore = score; best = v; }
    });
    var bestLang = String((best && best.lang) || '').toLowerCase().replace('_', '-');
    // Least-bad English female/default still beats forcing Albert;
    // only non-English voices -> null so the browser en default speaks.
    if (bestScore > -20 || bestLang.indexOf('en') === 0) return best;
    return null;
  }
  function hasUsableVoice(voices, presetId) {
    return !!pickVoice(voices, presetId);
  }
  // Mic / recognition error mapping. Pure + injectable for tests.
  // action: 'denied' (show exact fix steps), 'fallback' (record +
  // transcribe instead), 'retry' (nothing heard), 'unavailable'.
  function mapRecognitionError(code) {
    code = String(code || '').toLowerCase();
    if (code === 'not-allowed') return { action: 'denied', message: 'Microphone is blocked for Memo. On iPhone: Settings, Privacy and Security, Microphone, turn Memo or Safari on. In Safari also tap aA, Website Settings, Microphone, Allow. Then reopen Memo and tap the orb.' };
    if (code === 'service-not-allowed' || code === 'network' || code === 'audio-capture' ||
        code === 'language-not-supported' || code === 'no-webspeech' || code === 'invalid-state') {
      return { action: 'fallback', message: 'Built-in speech recognition is unavailable here, so Memo will record and transcribe instead.' };
    }
    if (code === 'no-speech' || code === 'aborted') return { action: 'retry', message: '' };
    return { action: 'fallback', message: 'Speech recognition hit a problem, so Memo will record and transcribe instead.' };
  }
  function mapMicError(err) {
    var name = String((err && err.name) || err || '');
    if (/NotAllowed|PermissionDenied|Security/i.test(name)) return mapRecognitionError('not-allowed');
    if (/NotFound|DevicesNotFound/i.test(name)) return { action: 'unavailable', message: 'No microphone was found on this device. Check nothing is covering it, disconnect wired headsets, then tap the orb again.' };
    if (/NotReadable|TrackStart|Abort/i.test(name)) return { action: 'retry', message: 'The microphone is busy in another app or call. Close that, then tap the orb again.' };
    if (/Overconstrained/i.test(name)) return { action: 'fallback', message: 'Microphone settings were rejected, so Memo will try plain recording.' };
    return { action: 'retry', message: 'Microphone could not start. Tap the orb to try again, or use your keyboard mic in chat.' };
  }
  function estimateSpeechMs(text, rate) {
    var chars = String(text || '').length;
    var r = Number(rate) > 0 ? Number(rate) : 1;
    return Math.round(600 + (chars / (14 * r)) * 1000);
  }
  // Small explicit voice state machine (orb/status sync + tests).
  var VOICE_TRANSITIONS = {
    idle: ['listening', 'wake-listening', 'thinking', 'speaking', 'error', 'idle'],
    listening: ['thinking', 'speaking', 'idle', 'error', 'wake-listening'],
    'wake-listening': ['listening', 'thinking', 'speaking', 'idle', 'error', 'wake-listening'],
    thinking: ['speaking', 'listening', 'wake-listening', 'idle', 'error'],
    speaking: ['listening', 'wake-listening', 'idle', 'error', 'speaking', 'thinking'],
    error: ['idle', 'listening', 'wake-listening', 'speaking', 'error']
  };
  function voiceTransition(from, to) {
    var allowed = VOICE_TRANSITIONS[from] || VOICE_TRANSITIONS.idle;
    return allowed.indexOf(to) !== -1 ? to : from;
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
    var t = String(text || '')
      .replace(/```[\s\S]*?```/g, ' Code is in the chat. ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/https?:\/\/\S+/g, ' link in chat ')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/^\s*\d+[.)]\s+/gm, '')
      .replace(/\|/g, ', ')
      .replace(/[*_~#]/g, '')
      .replace(/₹\s?(\d{1,3}(?:,\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)/g, '$1 rupees')
      .replace(/\$\s?(\d{1,3}(?:,\d{2,3})*(?:\.\d+)?|\d+(?:\.\d+)?)/g, '$1 dollars')
      .replace(/(\d+(?:\.\d+)?)\s*%/g, '$1 percent')
      .replace(/(\d+)\s*°\s*C\b/g, '$1 degrees Celsius')
      .replace(/\s&\s/g, ' and ')
      .replace(/\be\.g\./gi, 'for example')
      .replace(/\bi\.e\./gi, 'that is')
      .replace(/\betc\./gi, 'etcetera')
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}]/gu, ' ')
      .replace(/\n\s*\n+/g, '\u0001')
      .replace(/\s+/g, ' ')
      .replace(/\s*\u0001\s*/g, '\u0001')
      .replace(/\s+([,.!?;:])/g, '$1')
      .replace(/([.!?;:])([A-Za-z])/g, '$1 $2')
      .replace(/(,)([A-Za-z])/g, '$1 $2')
      .replace(/([.!?]){2,}/g, '$1')
      .trim();
    return t; // v169 full script: never truncate the spoken answer
  }
  // Sentence chunks capped by length: one giant utterance pauses or
  // truncates on iOS; clause splits keep pauses natural.
  function chunkSpeech(text, maxLen) {
    var cap = Number(maxLen) > 40 ? Number(maxLen) : 170;
    var t = stripForSpeech(text);
    if (!t) return [];
    var sentences = t.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [t];
    var out = [];
    sentences.forEach(function (sentence) {
      var rest = sentence.trim();
      while (rest.length > cap) {
        var cut = -1;
        var windowText = rest.slice(0, cap + 1);
        [', ', '; ', ': ', ' — ', ' - '].forEach(function (sep) {
          var idx = windowText.lastIndexOf(sep);
          if (idx > cap * 0.45 && idx > cut) cut = idx + sep.trim().length;
        });
        if (cut < 0) cut = windowText.lastIndexOf(' ');
        if (cut < cap * 0.3) cut = cap;
        out.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) out.push(rest);
    });
    return out.filter(Boolean);
  }

  // ---- Natural TTS (v169) pure helpers ----
  var NATURAL_VOICES = {
    aria:{gemini:'Aoede',groq:'hannah',style:'warm, friendly young woman, natural conversational Indian-English pacing'},
    cute:{gemini:'Leda',groq:'autumn',style:'bright, friendly young woman, natural conversational pacing'},
    slowSoft:{gemini:'Aoede',groq:'hannah',style:'soft, calm young woman, slow natural pacing with gentle pauses'},
    slowSweet:{gemini:'Leda',groq:'autumn',style:'sweet, warm young woman, slow natural pacing'},
    slowIndian:{gemini:'Aoede',groq:'diana',style:'warm Indian-English young woman, slow clear natural pacing'},
    slowCalm:{gemini:'Aoede',groq:'hannah',style:'calm, soothing young woman, slow natural pacing'},
    soft:{gemini:'Aoede',groq:'hannah',style:'soft, warm woman, natural conversational pacing'},
    deep:{gemini:'Charon',groq:'daniel',style:'deep, calm man, natural conversational pacing'},
    indian:{gemini:'Charon',groq:'daniel',style:'warm Indian-English man, natural conversational pacing'},
    robot:{gemini:'Puck',groq:'troy',style:'upbeat, clear voice, natural pacing'}
  };
  function naturalVoiceFor(presetId){ return NATURAL_VOICES[presetId]||NATURAL_VOICES.aria; }
  // Full-script chunks with human pauses: paragraph 650ms, sentence
  // 280ms, clause 140ms. Gemini cap ~450 chars, Groq Orpheus 190.
  function chunkScript(text, maxLen){
    var cap=Number(maxLen)>40?Number(maxLen):450;
    var t=stripForSpeech(text); if(!t) return [];
    var paras=t.split('\u0001').map(function(x){return x.trim();}).filter(Boolean);
    var out=[];
    paras.forEach(function(para,pi){
      // Pack whole sentences up to cap: fewer API calls, natural flow.
      var units=[];
      // v170: first chunk small (<=160) so natural voice starts fast;
      // remaining chunks pack to cap for fewer API calls.
      var firstCap=(pi===0)?Math.min(cap,160):cap;
      chunkSpeech(para,cap).forEach(function(u){
        var last=units[units.length-1];
        var lim=(pi===0&&units.length<=1)?firstCap:cap;
        if(last&&(last+' '+u).length<=lim)units[units.length-1]=last+' '+u;
        else if(pi===0&&!units.length&&u.length>firstCap){ var head=chunkSpeech(u,firstCap); units.push(head[0]); var rest=u.slice(head[0].length).trim(); if(rest)units.push(rest); }
        else units.push(u);
      });
      units.forEach(function(part,i){
        var lastPara=pi===paras.length-1, lastPart=i===units.length-1;
        var pause=lastPara&&lastPart?0:lastPart?650:/[.!?]$/.test(part)?280:140;
        out.push({text:part,pauseMs:pause});
      });
    });
    return out;
  }
  function geminiTtsRequest(text,presetId){
    var v=naturalVoiceFor(presetId);
    return { url:'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent',
      body:{ contents:[{parts:[{text:'Say this in a '+v.style+'. Speak the full text exactly, naturally, like a real conversation. Do not add or skip words:\n\n'+text}]}],
        generationConfig:{ responseModalities:['AUDIO'],
          speechConfig:{ voiceConfig:{ prebuiltVoiceConfig:{ voiceName:v.gemini } } } } } };
  }
  function groqTtsRequest(text,presetId){
    var v=naturalVoiceFor(presetId);
    return { url:'https://api.groq.com/openai/v1/audio/speech',
      body:{ model:'canopylabs/orpheus-v1-english', voice:v.groq, input:text, response_format:'mp3' } };
  }
  function extractGeminiAudio(json){
    try{ var part=json.candidates[0].content.parts.find(function(x){return x.inlineData&&x.inlineData.data;});
      return part?{data:part.inlineData.data,mime:part.inlineData.mimeType||''}:null; }catch(e){ return null; }
  }
  // Gemini returns raw PCM s16le 24kHz mono; wrap as WAV for iOS <audio>.
  function pcmToWavBytes(pcm,sampleRate){
    var rate=sampleRate||24000, buf=new ArrayBuffer(44+pcm.length), v=new DataView(buf), u=new Uint8Array(buf);
    function wstr(o,str){for(var i=0;i<str.length;i++)v.setUint8(o+i,str.charCodeAt(i));}
    wstr(0,'RIFF');v.setUint32(4,36+pcm.length,true);wstr(8,'WAVEfmt ');v.setUint32(16,16,true);
    v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);
    v.setUint16(32,2,true);v.setUint16(34,16,true);wstr(36,'data');v.setUint32(40,pcm.length,true);
    u.set(pcm,44); return u;
  }
  function ttsCacheKey(provider,voice,text){
    var h=5381,str=provider+'|'+voice+'|'+text;
    for(var i=0;i<str.length;i++)h=((h<<5)+h+str.charCodeAt(i))>>>0;
    return 'memo-tts/'+provider+'/'+h.toString(36)+'/'+text.length;
  }
  function ttsErrorAction(status){
    if(status===429)return 'cooldown'; if(status===401||status===403)return 'bad-key';
    if(status>=500)return 'retry'; return 'fallback';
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
            if (/microphone is blocked|permission denied/i.test(msg)) {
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
          var msg = err && err.message ? err.message : 'Voice hit a problem — tap the orb to try again.';
          set('error', { say: msg }); // visible even if TTS itself is broken
          try { await say(msg); } catch (e) {}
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
    presetSettings: presetSettings, pickVoice: pickVoice, scoreVoice: scoreVoice,
    isExcludedVoice: isExcludedVoice, hasUsableVoice: hasUsableVoice,
    mapRecognitionError: mapRecognitionError, mapMicError: mapMicError,
    estimateSpeechMs: estimateSpeechMs, voiceTransition: voiceTransition, chunkScript: chunkScript,
    naturalVoiceFor: naturalVoiceFor, geminiTtsRequest: geminiTtsRequest, groqTtsRequest: groqTtsRequest,
    extractGeminiAudio: extractGeminiAudio, pcmToWavBytes: pcmToWavBytes, ttsCacheKey: ttsCacheKey,
    ttsErrorAction: ttsErrorAction, version: 'v170'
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
  var activeStream = null;
  var sharedAudioCtx = null;
  var speechGeneration = 0;
  var lastSpokenVoice = '';
  var micPermissionState = 'unknown';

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
  function setDiag(text) {
    var d = el('ultronDiag');
    if (d && d.textContent !== text) d.textContent = text;
  }
  function syncMicRecheck() {
    var b = el('ultronMicRecheckBtn');
    if (!b) return;
    var show = micPermissionState === 'denied';
    if (b.hidden === show) b.hidden = !show; // toggle only on change (no flicker)
  }
  function renderDiag() {
    var s = loadVoiceSettings();
    var voice = pickVoice(cachedVoices, s.preset);
    // Always the CURRENT pick: a stale last-spoken name (Albert from
    // v167) must never stay in the diag after the fix/preset change.
    var nat = (typeof naturalAvailable === 'function') ? naturalAvailable() : '';
    var nv = naturalVoiceFor(s.preset);
    var voiceText = nat ? ('Natural ' + (nat === 'gemini' ? 'Gemini ' + nv.gemini : 'Groq ' + nv.groq) + ' · full script') :
      voice ? voice.name + ' (' + (voice.lang || '') + ')' :
      (cachedVoices.length ? 'phone default (no good ' + s.preset + ' voice found)' : 'loading phone voices…');
    var micText = micPermissionState === 'granted' ? 'mic allowed' :
      micPermissionState === 'denied' ? 'mic blocked — allow it in iPhone Settings, then tap Recheck microphone' : 'mic not asked yet';
    var listenText = (root.SpeechRecognition || root.webkitSpeechRecognition) ?
      'built-in listening' : 'record + transcribe listening';
    setDiag('Voice: ' + voiceText + ' · ' + micText + ' · ' + listenText);
    syncMicRecheck();
  }
  function updateDiag() {
    renderDiag();
    try {
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'microphone' }).then(function (st) {
          if (!st) return;
          // 'prompt' must never erase a real denied/granted result
          // from an actual mic attempt (Chromium reports prompt).
          if (st.state !== 'prompt' && st.state !== micPermissionState) {
            micPermissionState = st.state; renderDiag();
          }
          if (!st.__memoBound) {
            st.__memoBound = true;
            try { st.onchange = function () {
              if (st.state !== 'prompt') { micPermissionState = st.state; renderDiag(); }
            }; } catch (e) {}
          }
        }).catch(function () {});
      }
    } catch (e) {}
  }
  // One-tap mic recheck after the user allows it in iPhone Settings:
  // actually requests the mic, releases it immediately, updates diag.
  root.MemoUltron.recheckMic = async function () {
    unlockAudio(true);
    var answer = el('ultronAnswer');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (answer) answer.textContent = 'Microphone is not available in this browser. Open Memo in Safari on iPhone.';
      return false;
    }
    try {
      var stream = await navigator.mediaDevices.getUserMedia(
        { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      micPermissionState = 'granted';
      renderDiag();
      setUi('idle', { say: 'Microphone allowed ✓ Tap the orb and speak.' });
      return true;
    } catch (e) {
      micPermissionState = 'denied';
      renderDiag();
      setUi('error', { say: mapRecognitionError('not-allowed').message + ' Then tap Recheck microphone.' });
      return false;
    }
  };
  root.MemoUltron.voiceDiag = function () {
    var s = loadVoiceSettings();
    var voice = pickVoice(cachedVoices, s.preset);
    return { voiceName: voice ? voice.name : '', voiceLang: voice ? voice.lang : '',
      voicesLoaded: cachedVoices.length, mic: micPermissionState,
      recognition: !!(root.SpeechRecognition || root.webkitSpeechRecognition),
      preset: s.preset, pitch: s.pitch, rate: s.rate };
  };
  root.MemoUltron.getVoiceSettings = function () { return Object.assign({}, loadVoiceSettings()); };
  root.MemoUltron.setVoicePreset = function (id) {
    voiceSettings = presetSettings(id);
    lastSpokenVoice = '';
    saveVoiceSettings(); syncVoiceUi(); updateDiag();
    return Object.assign({}, voiceSettings);
  };
  root.MemoUltron.testVoice = async function () {
    unlockAudio(true); // inside the tap: iOS requirement
    var s = loadVoiceSettings();
    var label = (VOICE_PRESETS[s.preset] || VOICE_PRESETS.aria).label;
    setUi('speaking', { say: 'Testing ' + label + ' voice…' });
    var result = await speakBrowser('Hello Mukthar. I am Memo. This is the ' + label + ' voice, speaking clearly and naturally.');
    if (result && result.ok) {
      setUi('idle', { say: 'Voice test done — ' + result.voiceName + '. Tap the orb and speak.' });
    } else {
      setUi('error', { say: 'No sound came out. On iPhone turn the silent switch off, raise volume, then tap Test voice again. Voice tried: ' + ((result && result.voiceName) || 'phone default') + '.' });
    }
    updateDiag();
    return result;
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
  function delayMs(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // iOS unlock: must run inside the tap handler. Resumes the shared
  // AudioContext and primes speechSynthesis with a near-silent short
  // utterance; without this, speech after async work is silently dropped.
  function unlockAudio(fromGesture) {
    try {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (AC) {
        if (!sharedAudioCtx) sharedAudioCtx = new AC();
        if (sharedAudioCtx.state === 'suspended' || sharedAudioCtx.state === 'interrupted') {
          var pr = sharedAudioCtx.resume(); if (pr && pr.catch) pr.catch(function () {});
        }
      }
    } catch (e) {}
    try {
      if ('speechSynthesis' in root) {
        speechSynthesis.resume();
        if (fromGesture && !speechSynthesis.speaking && !speechSynthesis.pending) {
          var u = new SpeechSynthesisUtterance(' ');
          u.volume = 0; u.rate = 1;
          speechSynthesis.speak(u);
        }
      }
    } catch (e) {}
    refreshVoices();
  }
  root.MemoUltron.unlockAudio = unlockAudio;
  // getVoices() is empty on first call on iOS; wait for voiceschanged
  // (with poll + timeout) instead of speaking with the robotic default.
  function ensureVoices(timeoutMs) {
    var presetId = loadVoiceSettings().preset;
    var voices = refreshVoices();
    // A partial iOS list can contain only Albert at first; settling
    // for "any voice" picked him. Wait (bounded) for a usable voice
    // for the current preset before giving up to phone default.
    if (hasUsableVoice(voices, presetId) || !('speechSynthesis' in root)) return Promise.resolve(voices);
    return new Promise(function (resolve) {
      var done = false;
      var finish = function () { if (!done) { done = true; resolve(refreshVoices()); } };
      var check = function () { if (hasUsableVoice(refreshVoices(), presetId)) finish(); };
      try { speechSynthesis.addEventListener('voiceschanged', check); } catch (e) {}
      var waited = 0;
      var poll = setInterval(function () {
        waited += 100;
        check();
        if (done || waited >= (timeoutMs || 1200)) { clearInterval(poll); finish(); }
      }, 100);
      setTimeout(finish, (timeoutMs || 1200) + 200);
    });
  }
  root.MemoUltron.ensureVoices = ensureVoices;
  function cancelSpeech() {
    speechGeneration++;
    if (typeof stopAudio === 'function') stopAudio();
    try { if ('speechSynthesis' in root) speechSynthesis.cancel(); } catch (e) {}
  }
  root.MemoUltron.cancelSpeech = cancelSpeech;
  function speakOneChunk(part, voice, preset, settings, generation) {
    return new Promise(function (resolve) {
      var attempt = 0;
      var trySpeak = function () {
        if (generation !== speechGeneration) { resolve(false); return; }
        attempt++;
        var u = new SpeechSynthesisUtterance(part);
        u.lang = (voice && voice.lang) || preset.lang || 'en-IN';
        u.pitch = settings.pitch; u.rate = settings.rate; u.volume = 1;
        if (voice) { try { u.voice = voice; } catch (e) {} }
        var started = false, settled = false;
        var finish = function (ok) { if (!settled) { settled = true; clearInterval(resumeTimer); clearTimeout(watchdog); clearTimeout(startTimer); resolve(ok); } };
        // iOS/Chrome pause long utterances; periodic resume keeps going.
        var resumeTimer = setInterval(function () {
          try { if (speechSynthesis.paused) speechSynthesis.resume(); } catch (e) {}
        }, 4000);
        // Watchdog: onend sometimes never fires on iOS. Cancel the stuck
        // chunk so the next one (or listening) is not blocked forever.
        var watchdog = setTimeout(function () {
          try { speechSynthesis.cancel(); } catch (e) {}
          finish(false);
        }, estimateSpeechMs(part, settings.rate) + 5000);
        // Dropped-utterance retry: if nothing started shortly after
        // speak(), iOS swallowed it (classic cancel-then-speak bug).
        var startTimer = setTimeout(function () {
          if (!started && !speechSynthesis.speaking && !speechSynthesis.pending && attempt < 2 &&
              generation === speechGeneration) {
            clearInterval(resumeTimer); clearTimeout(watchdog);
            setTimeout(trySpeak, 120);
          }
        }, 1400);
        u.onstart = function () { started = true; };
        u.onend = function () { finish(true); };
        u.onerror = function (e) {
          var code = e && e.error || '';
          if ((code === 'interrupted' || code === 'canceled' || code === 'cancelled') &&
              generation !== speechGeneration) { finish(false); return; }
          if (!started && attempt < 2 && generation === speechGeneration) {
            clearInterval(resumeTimer); clearTimeout(watchdog); clearTimeout(startTimer);
            setTimeout(trySpeak, 150); return;
          }
          finish(false);
        };
        try { speechSynthesis.resume(); } catch (e) {}
        speechSynthesis.speak(u);
      };
      trySpeak();
    });
  }
  async function speakSystem(text) {
    var parts = chunkSpeech(text);
    if (!parts.length) return { ok: false, reason: 'empty', voiceName: '' };
    if (!('speechSynthesis' in root)) {
      setDiag('Voice output is not supported in this browser. Open Memo in Safari on iPhone.');
      return { ok: false, reason: 'unsupported', voiceName: '' };
    }
    var generation = ++speechGeneration;
    // Never cancel() in the same tick as speak() on iOS — it drops the
    // new utterance. Only cancel a real queue, then wait a beat.
    if (speechSynthesis.speaking || speechSynthesis.pending) {
      try { speechSynthesis.cancel(); } catch (e) {}
      await delayMs(90);
      if (generation !== speechGeneration) return { ok: false, reason: 'cancelled', voiceName: '' };
    }
    var s = loadVoiceSettings();
    var preset = VOICE_PRESETS[s.preset] || VOICE_PRESETS.aria;
    var voices = await ensureVoices(1200);
    if (generation !== speechGeneration) return { ok: false, reason: 'cancelled', voiceName: '' };
    var voice = pickVoice(voices, s.preset);
    lastSpokenVoice = voice ? (voice.name + ' (' + (voice.lang || '') + ')') : 'phone default (' + preset.lang + ')';
    updateDiag();
    var okAny = false;
    for (var i = 0; i < parts.length; i++) {
      if (generation !== speechGeneration) break;
      var ok = await speakOneChunk(parts[i], voice, preset, s, generation);
      if (ok) okAny = true;
      if (i < parts.length - 1) await delayMs(60); // natural sentence pause
    }
    return { ok: okAny, reason: okAny ? '' : 'dropped', voiceName: lastSpokenVoice, chunks: parts.length };
  }

  // ---- Natural voice playback (Gemini -> Groq -> phone) ----
  var activeAudio=null, ttsCooldown={gemini:0,groq:0}, lastNaturalVoice='';
  function ttsKeys(){ try{ return (hooks&&hooks.ttsKeys&&hooks.ttsKeys())||{}; }catch(e){ return {}; } }
  function naturalAvailable(){
    var k=ttsKeys(), now=Date.now();
    if(k.gemini&&k.gemini.length&&now>ttsCooldown.gemini)return 'gemini';
    if(k.groq&&k.groq.length&&now>ttsCooldown.groq)return 'groq';
    return '';
  }
  function stopAudio(){
    if(activeAudio){ try{activeAudio.pause();activeAudio.removeAttribute('src');activeAudio.load();}catch(e){} activeAudio=null; }
  }
  async function cacheGet(key){
    try{ if(!root.caches)return null; var c=await caches.open('memo-tts-cache');
      var r=await c.match(key); return r?await r.blob():null; }catch(e){return null;}
  }
  async function cachePut(key,blob){
    try{ if(!root.caches)return; var c=await caches.open('memo-tts-cache');
      await c.put(key,new Response(blob,{headers:{'Content-Type':blob.type||'audio/wav'}}));
      var keys=await c.keys(); if(keys.length>60)await c.delete(keys[0]); }catch(e){}
  }
  function b64Bytes(b64){ var bin=atob(b64),u=new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i); return u; }
  async function fetchTtsChunk(provider,text,presetId){
    var keys=ttsKeys()[provider]||[], v=naturalVoiceFor(presetId);
    var cacheKey=ttsCacheKey(provider,provider==='gemini'?v.gemini:v.groq,text);
    var cached=await cacheGet(cacheKey); if(cached&&cached.size>200)return cached;
    var lastErr=null;
    for(var ki=0;ki<Math.min(keys.length,3);ki++){
      var req=provider==='gemini'?geminiTtsRequest(text,presetId):groqTtsRequest(text,presetId);
      var ctrl=(typeof AbortController!=='undefined')?new AbortController():null;
      var timer=ctrl?setTimeout(function(){ctrl.abort();},20000):null;
      try{
        var headers={'Content-Type':'application/json'};
        if(provider==='gemini')headers['x-goog-api-key']=keys[ki];
        else headers['Authorization']='Bearer '+keys[ki];
        var res=await fetch(req.url,{method:'POST',headers:headers,body:JSON.stringify(req.body),signal:ctrl?ctrl.signal:undefined});
        if(timer)clearTimeout(timer);
        if(!res.ok){ var act=ttsErrorAction(res.status);
          if(act==='cooldown')ttsCooldown[provider]=Date.now()+10*60*1000;
          lastErr=new Error(provider+' tts '+res.status);
          if(act==='bad-key'||act==='cooldown')continue; throw lastErr; }
        var blob;
        if(provider==='gemini'){
          var audio=extractGeminiAudio(await res.json());
          if(!audio)throw new Error('gemini tts empty');
          var rate=24000,m=/rate=(\d+)/.exec(audio.mime||''); if(m)rate=Number(m[1]);
          blob=/wav|mpeg|mp3/i.test(audio.mime)?new Blob([b64Bytes(audio.data)],{type:audio.mime}):
            new Blob([pcmToWavBytes(b64Bytes(audio.data),rate)],{type:'audio/wav'});
        } else blob=await res.blob();
        if(!blob||blob.size<200)throw new Error(provider+' tts empty audio');
        cachePut(cacheKey,blob); return blob;
      }catch(e){ if(timer)clearTimeout(timer); lastErr=e;
        if(e&&e.name==='AbortError')break; }
    }
    throw lastErr||new Error(provider+' tts unavailable');
  }
  function playBlob(blob,generation){
    return new Promise(function(resolve){
      if(generation!==speechGeneration){resolve(false);return;}
      var url=URL.createObjectURL(blob), audio=new Audio(url); activeAudio=audio;
      audio.preload='auto'; var done=false;
      var finish=function(ok){ if(done)return; done=true;
        if(activeAudio===audio)activeAudio=null;
        try{URL.revokeObjectURL(url);}catch(e){} resolve(ok); };
      audio.onended=function(){finish(true);};
      audio.onerror=function(){finish(false);};
      var pr=audio.play();
      if(pr&&pr.catch)pr.catch(function(){finish(false);});
      setTimeout(function(){ if(!done&&audio.paused&&audio.currentTime===0)finish(false); },4000);
    });
  }
  async function speakNatural(text,provider){
    var s=loadVoiceSettings(), v=naturalVoiceFor(s.preset);
    var chunks=chunkScript(text,provider==='groq'?190:450);
    if(!chunks.length)return {ok:false,reason:'empty',voiceName:''};
    var generation=++speechGeneration;
    stopAudio();
    try{ if('speechSynthesis' in root)speechSynthesis.cancel(); }catch(e){}
    var voiceName=(provider==='gemini'?'Natural Gemini ':'Natural Groq ')+(provider==='gemini'?v.gemini:v.groq);
    // Fetch first chunk before claiming speaking; failure -> fallback
    // with nothing half-spoken. Later chunks prefetch while playing.
    var pending=fetchTtsChunk(provider,chunks[0].text,s.preset);
    var first=await pending;
    if(generation!==speechGeneration)return {ok:false,reason:'cancelled',voiceName:voiceName};
    lastNaturalVoice=voiceName; lastSpokenVoice=voiceName; updateDiag();
    var okAny=false;
    for(var i=0;i<chunks.length;i++){
      if(generation!==speechGeneration)break;
      var blob=i===0?first:await pending;
      if(i+1<chunks.length)pending=fetchTtsChunk(provider,chunks[i+1].text,s.preset).catch(function(){return null;});
      if(!blob){ // mid-script provider failure: finish remainder on phone voice
        var rest=chunks.slice(i).map(function(c){return c.text;}).join(' ');
        var sys=await speakSystem(rest); return {ok:okAny||sys.ok,reason:'mixed-fallback',voiceName:voiceName+' + phone',chunks:chunks.length};
      }
      var ok=await playBlob(blob,generation); if(ok)okAny=true;
      if(generation!==speechGeneration)break;
      if(chunks[i].pauseMs)await delayMs(chunks[i].pauseMs);
    }
    if(generation!==speechGeneration)return {ok:false,reason:'cancelled',voiceName:voiceName,chunks:chunks.length};
    return {ok:okAny,reason:okAny?'':'dropped',voiceName:voiceName,chunks:chunks.length};
  }
  async function speakBrowser(text){
    var provider=naturalAvailable();
    if(provider){
      try{ var r=await speakNatural(text,provider); if(r.ok||r.reason==='cancelled')return r; }
      catch(e){ /* fall through to next provider / phone */ }
      var other=provider==='gemini'?'groq':'gemini';
      var k=ttsKeys();
      if(k[other]&&k[other].length&&Date.now()>ttsCooldown[other]){
        try{ var r2=await speakNatural(text,other); if(r2.ok||r2.reason==='cancelled')return r2; }catch(e){}
      }
    }
    return speakSystem(text);
  }
  root.MemoUltron.speakNatural=speakNatural;
  root.MemoUltron.naturalAvailable=naturalAvailable;
  root.MemoUltron.speakText = speakBrowser;
  function recognitionCtor() { return root.SpeechRecognition || root.webkitSpeechRecognition || null; }
  function listenWebSpeech() {
    return new Promise(function (resolve, reject) {
      var SR = recognitionCtor();
      if (!SR) { var e0 = new Error('no-webspeech'); e0.code = 'no-webspeech'; reject(e0); return; }
      var rec;
      try { rec = new SR(); } catch (e) { var e1 = new Error('no-webspeech'); e1.code = 'no-webspeech'; reject(e1); return; }
      activeRecognition = rec;
      rec.lang = 'en-IN'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      var settled = false, best = '';
      var timer = setTimeout(function () { finish(resolve, best); try { rec.stop(); } catch (e) {} }, 15000);
      var finish = function (fn, v) {
        if (settled) return; settled = true; clearTimeout(timer);
        if (activeRecognition === rec) activeRecognition = null;
        fn(v);
      };
      rec.onresult = function (e) {
        var finalText = '', interimText = '';
        var results = e.results || [];
        for (var i = 0; i < results.length; i++) {
          var t = (results[i][0] && results[i][0].transcript) || '';
          if (results[i].isFinal) finalText += t; else interimText += t;
        }
        best = clean(finalText || interimText);
        if (finalText) finish(resolve, clean(finalText));
      };
      rec.onerror = function (e) {
        var code = (e && e.error) || '';
        var mapped = mapRecognitionError(code);
        if (mapped.action === 'retry') { finish(resolve, best); return; }
        if (mapped.action === 'denied') { micPermissionState = 'denied'; updateDiag(); finish(reject, new Error(mapped.message)); return; }
        var err = new Error(code || 'no-webspeech'); err.code = code || 'no-webspeech';
        finish(reject, err); // caller falls back to record + transcribe
      };
      rec.onend = function () { finish(resolve, best); };
      try { rec.start(); micPermissionState = micPermissionState === 'denied' ? 'denied' : 'granted'; }
      catch (e) { var e2 = new Error('invalid-state'); e2.code = 'invalid-state'; finish(reject, e2); }
    });
  }
  function stopActiveStream() {
    if (activeStream) {
      try { activeStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      activeStream = null;
    }
  }
  // Record until ~1.1s silence after speech (max 30s), then transcribe
  // through hooks: sherpa on-device if ready, else free Groq/Gemini.
  async function listenRecord() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Voice input is not available in this browser. Use your keyboard mic in chat instead.');
    }
    var constraints = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };
    var stream;
    try { stream = await navigator.mediaDevices.getUserMedia(constraints); }
    catch (e) {
      var mapped = mapMicError(e);
      if (mapped.action === 'fallback') {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
        catch (e2) { micPermissionState = 'denied'; updateDiag(); throw new Error(mapMicError(e2).message); }
      } else {
        if (mapped.action === 'denied') micPermissionState = 'denied';
        updateDiag();
        throw new Error(mapped.message);
      }
    }
    micPermissionState = 'granted'; updateDiag();
    activeStream = stream;
    var mime = '';
    ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm'].forEach(function (m) {
      if (!mime && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) mime = m;
    });
    var chunks = [], rec;
    try { rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
    catch (e) { rec = new MediaRecorder(stream); }
    activeRecorder = rec;
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    var stopped = new Promise(function (r) { rec.onstop = r; });
    try { rec.start(250); } catch (e) { rec.start(); }
    // Analyser must use the gesture-unlocked context and be resumed,
    // otherwise iOS leaves it suspended, levels read zero, and every
    // recording looks like silence.
    unlockAudio(false);
    var ctx = sharedAudioCtx, analyser = null, data = null;
    if (ctx) {
      try {
        if (ctx.state === 'suspended' || ctx.state === 'interrupted') await ctx.resume();
        var src = ctx.createMediaStreamSource(stream);
        analyser = ctx.createAnalyser(); analyser.fftSize = 512;
        src.connect(analyser); data = new Uint8Array(analyser.fftSize);
      } catch (e) { analyser = null; }
    }
    var started = Date.now(), lastLoud = 0, heardSpeech = false, noiseFloor = 0.012;
    await new Promise(function (resolve) {
      var tick = function () {
        var nowMs = Date.now();
        if (!activeRecorder || rec.state !== 'recording') { resolve(); return; }
        if (analyser) {
          analyser.getByteTimeDomainData(data);
          var sum = 0;
          for (var i = 0; i < data.length; i++) { var v = (data[i] - 128) / 128; sum += v * v; }
          var rms = Math.sqrt(sum / data.length);
          if (!heardSpeech && nowMs - started < 700) noiseFloor = Math.max(0.008, Math.min(0.04, rms * 1.8));
          if (rms > Math.max(0.025, noiseFloor)) { heardSpeech = true; lastLoud = nowMs; }
        } else { heardSpeech = true; lastLoud = nowMs; }
        if ((heardSpeech && analyser && nowMs - lastLoud > 1100) || nowMs - started > 30000 ||
            (!heardSpeech && nowMs - started > 7000)) { resolve(); return; }
        setTimeout(tick, 110);
      };
      tick();
    });
    try { if (rec.state === 'recording') rec.stop(); } catch (e) {}
    await stopped;
    stopActiveStream();
    if (activeRecorder === rec) activeRecorder = null;
    var blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/mp4' });
    if (!blob.size || !heardSpeech) return '';
    if (!hooks || !hooks.transcribeBlob) {
      throw new Error('I heard you, but no transcription is set up. Add a free Groq or Gemini key in Settings, or use your keyboard mic in chat.');
    }
    try { return clean(await hooks.transcribeBlob(blob)); }
    catch (e) {
      throw new Error((e && e.message) || 'Transcription failed. Check connection or your free Groq/Gemini key in Settings, then tap the orb again.');
    }
  }
  async function listenBrowser() {
    await delayMs(200); // let spoken reply finish echoing before mic opens
    var sherpaReady = root.MemoSherpaVoice && root.MemoSherpaVoice.status &&
      root.MemoSherpaVoice.status().status === 'ready';
    if (sherpaReady) return listenRecord();
    if (!recognitionCtor()) return listenRecord();
    try { return await listenWebSpeech(); }
    catch (e) {
      var mapped = mapRecognitionError(e && (e.code || e.message));
      if (mapped.action === 'fallback') return listenRecord();
      throw e;
    }
  }
  function handsFreeOn() {
    var t = el('ultronHandsFree');
    return !!(t && t.checked);
  }
  function cancelListen() {
    try { if (activeRecognition) activeRecognition.abort(); } catch (e) {
      try { if (activeRecognition) activeRecognition.stop(); } catch (e2) {}
    }
    try { if (activeRecorder && activeRecorder.state === 'recording') activeRecorder.stop(); } catch (e) {}
    activeRecognition = null; activeRecorder = null;
    stopActiveStream();
  }
  function ensureSession() {
    if (session) return session;
    session = createSession({
      listen: listenBrowser,
      speak: speakBrowser,
      onState: setUi,
      cancelSpeak: cancelSpeech,
      cancelListen: cancelListen,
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
      cancelSpeak: cancelSpeech,
      cancelListen: cancelListen,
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
    unlockAudio(true); // inside the tap gesture (iOS requirement)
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
    syncVoiceUi(); updateDiag();
    ensureVoices(1200).then(updateDiag);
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
    unlockAudio(true); // inside the tap gesture (iOS requirement)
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
      stopBtn.addEventListener('click', function () { cancelSpeech(); cancelListen(); if (session) session.stop(); setWakeWanted(false); stopWake('stopped'); setUi('idle'); });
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
      try { speechSynthesis.addEventListener('voiceschanged', function () { refreshVoices(); updateDiag(); }); } catch (e) {}
    }
    syncVoiceUi();
    document.querySelectorAll('[data-ultron-voice]').forEach(function (b) {
      if (b.dataset.ultronBound) return;
      b.dataset.ultronBound = '1';
      b.addEventListener('click', function () {
        unlockAudio(true); root.MemoUltron.setVoicePreset(b.getAttribute('data-ultron-voice')); updateDiag();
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
    var recheckBtn = el('ultronMicRecheckBtn');
    if (recheckBtn && !recheckBtn.dataset.ultronBound) {
      recheckBtn.dataset.ultronBound = '1';
      recheckBtn.addEventListener('click', function () { root.MemoUltron.recheckMic(); });
    }
    syncMicRecheck();
    document.addEventListener('visibilitychange', function () {
      // Hands-free only while the page is open and visible — honest
      // iOS limit: background/locked/closed stops the mic for web apps.
      if (document.hidden) {
        cancelSpeech(); // avoid stuck utterance while backgrounded
        if (session && session.running) session.stop();
        stopWake('hidden');
      } else if (wakeWanted && !(wakeSession && wakeSession.running)) {
        // Back on screen: try to resume; if iOS wants a tap, the
        // error/status says so and the orb restarts it.
        startWake(true);
      }
    });
    root.addEventListener('pagehide', function () { cancelSpeech(); stopWake('hidden'); });
    root.addEventListener('pageshow', function () {
      refreshVoices(); updateDiag();
      try { if (sharedAudioCtx && sharedAudioCtx.state !== 'running') sharedAudioCtx.resume(); } catch (e) {}
      try { if ('speechSynthesis' in root) speechSynthesis.resume(); } catch (e) {}
      if (wakeWanted && !document.hidden && !(wakeSession && wakeSession.running)) startWake(true);
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
