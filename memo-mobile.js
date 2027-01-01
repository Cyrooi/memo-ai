// Memo Ai v126: code NEVER appears in chat — streaming, final, or old
// messages, even if asked. Chat shows only results/questions; code is
// backend-only (download via More).
(function (global) {
  'use strict';

  // Did the user actually ask to SEE code? Build/make/run requests are not
  // code requests — those get a result card with the code kept backend.
  function wantsCode() { return false; } // v119: never, even if asked

  const RUNNABLE = ['js', 'javascript', 'mjs', 'node', 'py', 'python'];
  const READABLE = ['text', 'txt', 'plain', 'markdown', 'md', ''];

  function looksLikeCode(body) {
    const b = String(body || '');
    if (/<!doctype|<\/?(html|head|body|style|script|div|canvas|header|section|main|button|svg|form|table|p|span|a|input|ul|li)[\s>]/i.test(b)) return true;
    if (/(^|\n)\s*(const|let|var|function|class|import|from|export|def|return|if|for|while|public|private|package|fn|func|using|#include)\b[^\n]*[;{(=:]/.test(b)) return true;
    if (/(^|\n)\s*[A-Za-z_]\w*\s*=\s*[^\n]+/.test(b) && /(print\(|console\.|=>|;\s*$)/m.test(b)) return true;
    if (/(^|\n)\s*(print|console\.log|System\.out|printf|echo|npm|npx|yarn|pip|git|cd|ls|mkdir|rm|curl|wget|sudo|apt|brew|docker|kubectl)\b/.test(b)) return true;
    if (/\b(npm install|git push|git commit|rm -rf|pip install|docker run)\b/i.test(b)) return true;
    if (/(^|\n)\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|DROP|ALTER)\b[\s\S]*\b(FROM|INTO|TABLE|WHERE|SET|VALUES)\b/i.test(b)) return true;
    if (/^\s*[{[]/.test(b) && /"[^"]+"\s*:/.test(b)) return true;
    if (/(^|\n)\s*[\w-]+\s*:\s*\S+\s*(\n|$)/.test(b) && /(^|\n)\s*(-\s+\w|\w+:\s*$)/m.test(b)) return true;
    if (/(^|\n)\s*[.#]?[\w-]+\s*\{[^}]*:[^}]*;/.test(b)) return true;
    if (/(^|\n)\s*[A-Z][A-Z0-9_]{2,}\s*=\S+/.test(b)) return true;
    if (/=>|console\.log|document\.|window\.|THREE\.|<\?xml/.test(b)) return true;
    return false;
  }

  // Central chat sanitizer: only exact result/questions may render.
  // Strips think/tool blocks, process/provider narration, stack traces,
  // config dumps and secrets. Fenced builds stay backend (render layer
  // turns them into preview/result cards, never text).
  function sanitizeForChat(text) {
    let s = String(text || '');
    s = s.replace(/<(think|thinking|reasoning|thought|analysis)>[\s\S]*?(?:<\/(?:think|thinking|reasoning|thought|analysis)>|$)/gi, '');
    s = s.replace(/<(memo-tool|tool[-_]?call|function[-_]?call|antml:[^>]+)>[\s\S]*?(?:<\/(?:memo-tool|tool[-_]?call|function[-_]?call)>|$)/gi, '');
    s = s.replace(/~~~([A-Za-z0-9_-]*)\n/g, '```$1\n').replace(/\n~~~(?=\n|$)/g, '\n```').replace(/^`{4,}([A-Za-z0-9_-]*)$/gm, '```$1');
    s = s.replace(/\(\s*(?:via|using|through)\s+(?:OpenRouter|Groq|NVIDIA|Gemini|Mistral|Cohere|Pollinations|OVH|Kilo|Cerebras)[^)]*\)/gi, '');
    s = s.replace(/\b(?:I am using|I'm using|using|via|switched to)\s+(?:the\s+)?(?:OpenRouter|Groq|NVIDIA|Gemini|Mistral|Cohere|Pollinations|OVH|Kilo|Cerebras)\b[^.\n]*(?:\.|$)/gim, '');
    s = s.replace(/\b(sk-[A-Za-z0-9_-]{12,}|nvapi-[A-Za-z0-9_-]{10,}|gsk_[A-Za-z0-9_-]{10,}|csk-[A-Za-z0-9_-]{10,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{20,}|ya29\.[A-Za-z0-9_-]{10,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|Bearer\s+[A-Za-z0-9._-]{12,})\b/g, '[hidden]');
    const parts = s.split(/(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$))/g);
    s = parts.map((part) => {
      if (/^(```|~~~)/.test(part)) return part;
      return part.split('\n').filter((line) => {
        const l = line.trim().replace(/^[\s>*#-]+/,'').replace(/^\*\*([^*]+)\*\*\s*:?/,'$1:');
        if (!l) return true;
        if (/^(plan|steps?|process|thinking|reasoning|thought|analysis|tool|provider|model|checking|verifying|building with|switching to|quality (gate|check)|free models? (were|are) busy|using (the )?(tool|model|provider))\b/i.test(l)) return false;
        if (/^[✓✔🧠🔧⚙️]\s*(understand|plan|tools?|build|test|verify|repair|result|thinking|using\b)/i.test(l)) return false;
        if (/^(?:\d+[.)]\s*)?(understand|plan|tools? \/ agents|build|test|verify|repair if needed|result)\s*(→|->|:|$)/i.test(l)) return false;
        if (/^\{.*\}$/.test(l) && /"[^"]+"\s*:/.test(l)) return false;
        if (/^[\w.-]+\s*\(\s*\{.*\}\s*\)\s*;?$/.test(l)) return false;
        if (/\b(SELECT|INSERT INTO|UPDATE|DELETE FROM|DROP TABLE)\b[\s\S]*\b(FROM|WHERE|VALUES|SET)\b/i.test(l) && /[=;*]/.test(l)) return false;
        if (/\b(npm install|npx |yarn add|pip install|git (push|commit|clone)|rm -rf|docker (run|build)|kubectl )\b/i.test(l) && !/\b(how|what|why|explain)\b/i.test(l)) return false;
        if (/\b(I used|switched models?|quality gate failed|provider is rate-limited|first I will (search|check|verify))\b/i.test(l)) return false;
        if (/^(step\s*\d+\s*[:.)-]|\d+[.)]\s*(understand|plan|tools?|build|test|verify|repair|result)\b)/i.test(l) && /tool|model|provider|verify|repair|quality/i.test(l)) return false;
        if (/^(at\s+[\w$.]+\s*\(.*:\d+:\d+\)|Traceback|File ".+", line \d+|\w*Error:)/.test(l)) return false;
        if (/^[A-Z][A-Z0-9_]{2,}\s*=\S+$/.test(l)) return false;
        return true;
      }).join('\n');
    }).join('');
    return s.replace(/\n{3,}/g, '\n\n').trim();
  }

  // How a fenced block should appear in chat as a mobile result.
  function resultKind(lang, code) {
    const l = String(lang || '').toLowerCase();
    const body = String(code || '');
    if (l === 'html' || /<!doctype html|<html[\s>]/i.test(body)) return 'preview';
    if (READABLE.includes(l) && body.trim() && !looksLikeCode(body) && !/[{};<>]/.test(body)) return 'readable';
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
    if (kind === 'preview') return 'Tap Open for full screen.';
    if (kind === 'run') return 'Tap Run — the result appears here.';
    if (kind === 'readable') return '';
    return 'Download it from More if you need the file.';
  }

  // Strip coding-data dumps from prose around a result: raw JSON objects,
  // stack traces and file-path dumps never belong in the chat result.
  function hideCodingData(text) {
    let s = String(text || '');
    // v119 raw-code leak guard (unfenced, incl. unfinished streaming HTML):
    const docAt = s.search(/<!doctype\s+html|<html[\s>]|<head[\s>]|<style[\s>]|<script[\s>]|<body[\s>]/i);
    if (docAt >= 0) s = s.slice(0, docAt).trim();
    s = s.split('\n').filter((line) => !looksLikeCode(line)).join('\n');
    s = s.replace(/^\s*\{[\s\S]*\}\s*$/m, (m) => (m.length > 300 ? '' : m));
    s = s.split('\n').filter((line) => {
      const l = line.trim().replace(/^[\s>*#-]+/,'').replace(/^\*\*([^*]+)\*\*\s*:?/,'$1:');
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
    return `**Memo as a mobile app (${r.platform})** · ${r.supported}/${r.total} supported here\n${lines.join('\n')}\n\nResults appear in chat as cards and previews. Only results and questions appear in chat; files download from More.`;
  }

  function command(text) {
    const s = String(text || '').trim().toLowerCase().replace(/[?.!]+$/, '');
    if (['mobile', 'mobile app', 'phone app', 'app support', 'mobile support'].includes(s)) return 'panel';
    return '';
  }

  const api = { wantsCode, looksLikeCode, sanitizeForChat, resultKind, resultTitle, resultHint, hideCodingData, mobileSupport, mobilePanel, command, RUNNABLE };
  global.MemoMobile = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
