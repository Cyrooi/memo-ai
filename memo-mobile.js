// Memo Ai v109 mobile-app results: code stays backend-only, chat shows
// the result (card / preview / run output). Code appears only when the
// user asks for it ("show code") or taps Show code on a result card.
(function (global) {
  'use strict';

  // Did the user actually ask to SEE code? Build/make/run requests are not
  // code requests — those get a result card with the code kept backend.
  function wantsCode(text) {
    const s = String(text || '').toLowerCase().trim();
    if (!s) return false;
    if (/\b(show|give|send|share|paste|print|display|reveal|see)\b[^.?!]{0,30}\b(code|source|script|html|css|javascript|python)\b/.test(s)) return true;
    if (/\b(code|source code)\b[^.?!]{0,20}\b(please|only|for (this|it|that))\b/.test(s)) return true;
    if (/^(write|create|generate)\b[^.?!]{0,40}\b(code|script|function|program)\b/.test(s)) return true;
    if (/\b(python|javascript|java|c\+\+|sql|bash|html|css|rust|php|swift|kotlin)\s+(code|script|function|program)\b/.test(s)) return true;
    if (/\bcode\s+(for|to)\b/.test(s)) return true;
    if (/^show code\b/.test(s) || s === 'code' || s === 'code please') return true;
    return false;
  }

  const RUNNABLE = ['js', 'javascript', 'mjs', 'node', 'py', 'python'];
  const READABLE = ['text', 'txt', 'plain', 'markdown', 'md', ''];

  // How a fenced block should appear in chat as a mobile result.
  function resultKind(lang, code) {
    const l = String(lang || '').toLowerCase();
    const body = String(code || '');
    if (l === 'html' || /<!doctype html|<html[\s>]/i.test(body)) return 'preview';
    if (READABLE.includes(l) && !/[{};]\s*$|function\s*\(|=>|import\s|def\s+\w+\(/.test(body)) return 'readable';
    if (RUNNABLE.includes(l)) return 'run';
    return 'result';
  }

  function resultTitle(lang, code) {
    const kind = resultKind(lang, code);
    const t = String(code || '').match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
    if (t) return t.slice(0, 60);
    if (kind === 'preview') return 'Built for you';
    if (kind === 'run') return 'Ready to run';
    if (kind === 'readable') return 'Result';
    const l = String(lang || '').toLowerCase();
    const names = { json: 'Data ready', sql: 'Query ready', css: 'Style ready', csv: 'Table ready', xml: 'Data ready', yaml: 'Settings ready', yml: 'Settings ready', sh: 'Command ready', bash: 'Command ready', rust: 'Program ready', blood: 'Program ready' };
    return names[l] || 'Result ready';
  }

  function resultHint(lang, code) {
    const kind = resultKind(lang, code);
    if (kind === 'preview') return 'Tap Open for full screen. Code stays hidden unless you ask.';
    if (kind === 'run') return 'Tap Run — the result appears here. Code stays hidden unless you ask.';
    if (kind === 'readable') return '';
    return 'Saved behind this card. Tap Show code only if you want to see it.';
  }

  // Strip coding-data dumps from prose around a result: raw JSON objects,
  // stack traces and file-path dumps never belong in the chat result.
  function hideCodingData(text) {
    let s = String(text || '');
    s = s.replace(/^\s*\{[\s\S]*\}\s*$/m, (m) => (m.length > 300 ? '' : m));
    s = s.split('\n').filter((line) => {
      const l = line.trim();
      if (/^at\s+[\w$.]+\s*\(.*:\d+:\d+\)$/.test(l)) return false; // stack frame
      if (/^(Traceback|File ".*", line \d+)/.test(l)) return false;
      return true;
    }).join('\n');
    return s.replace(/\n{3,}/g, '\n\n').trim();
  }

  // Mobile support check (pure — caller passes detected capabilities).
  function mobileSupport(ua, caps) {
    const s = String(ua || '');
    const ios = /iPhone|iPad|iPod/.test(s);
    const android = /Android/.test(s);
    const c = caps || {};
    const features = [
      { name: 'Install to Home Screen', ok: ios || android || !!c.standalone, note: ios ? 'Share → Add to Home Screen' : android ? 'Menu → Install app' : 'Browser install' },
      { name: 'Offline shell + saved chats', ok: !!c.serviceWorker, note: c.serviceWorker ? 'Works offline' : 'Needs a modern browser' },
      { name: 'Voice typing', ok: !!c.speech, note: c.speech ? 'Mic in composer' : 'Use voice note instead' },
      { name: 'Notifications', ok: !!c.notification, note: c.notification ? 'Allow when asked' : 'Install the app first' },
      { name: 'Camera / photo attach', ok: !!c.file, note: 'Attach from + menu' },
      { name: 'Touch previews & games', ok: true, note: 'Results run inside chat' }
    ];
    return { platform: ios ? 'iOS' : android ? 'Android' : 'Web', features, supported: features.filter((f) => f.ok).length, total: features.length };
  }

  function mobilePanel(ua, caps) {
    const r = mobileSupport(ua, caps);
    const lines = r.features.map((f) => `- ${f.ok ? '✅' : '⚠️'} **${f.name}** — ${f.note}`);
    return `**Memo as a mobile app (${r.platform})** · ${r.supported}/${r.total} supported here\n${lines.join('\n')}\n\nResults appear in chat as cards and previews. Coding data stays backend-only — say **show code** any time you want to see it.`;
  }

  function command(text) {
    const s = String(text || '').trim().toLowerCase().replace(/[?.!]+$/, '');
    if (['mobile', 'mobile app', 'phone app', 'app support', 'mobile support'].includes(s)) return 'panel';
    return '';
  }

  const api = { wantsCode, resultKind, resultTitle, resultHint, hideCodingData, mobileSupport, mobilePanel, command, RUNNABLE };
  global.MemoMobile = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
