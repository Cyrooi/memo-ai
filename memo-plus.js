/*
 * MemoPlus — standalone frontend helpers for Memo Ai.
 * Self-contained IIFE, no dependencies, free services only.
 * Load with a classic <script> tag BEFORE the app.js module script;
 * everything is exposed as window.MemoPlus.
 * No API keys are stored in this file: callers pass keys in at call time.
 */
(function (global) {
  'use strict';

  var VERSION = '1.0.0';

  /* ------------------------------------------------------------------ */
  /* Small utilities                                                     */
  /* ------------------------------------------------------------------ */

  function toText(value) {
    return value == null ? '' : String(value);
  }

  function bytesToBase64(bytes) {
    var binary = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    if (typeof global.btoa === 'function') return global.btoa(binary);
    return Buffer.from(binary, 'binary').toString('base64'); // Node fallback
  }

  function base64ToBytes(b64) {
    var binary;
    if (typeof global.atob === 'function') binary = global.atob(b64);
    else binary = Buffer.from(b64, 'base64').toString('binary');
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function blobToBase64(blob) {
    var buf = await blob.arrayBuffer();
    return bytesToBase64(new Uint8Array(buf));
  }

  /* ------------------------------------------------------------------ */
  /* 4. Secret redaction                                                 */
  /* ------------------------------------------------------------------ */

  // Order matters: specific token shapes first, then labelled values.
  var REDACTION_RULES = [
    // PEM private key blocks
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED PRIVATE KEY]'],
    // Authorization: Bearer <token> / Bearer <token>
    [/\b(Bearer)\s+[A-Za-z0-9\-._~+/=]{8,}/gi, '$1 [REDACTED]'],
    // JWTs
    [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g, '[REDACTED]'],
    // OpenAI / Anthropic style: sk-..., sk-ant-..., sk-proj-...
    [/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}\b/g, '[REDACTED]'],
    // Groq
    [/\bgsk_[A-Za-z0-9]{16,}\b/g, '[REDACTED]'],
    // Google API keys
    [/\bAIza[A-Za-z0-9_-]{20,}\b/g, '[REDACTED]'],
    // GitHub tokens (classic + fine-grained)
    [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, '[REDACTED]'],
    [/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, '[REDACTED]'],
    // Slack tokens
    [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, '[REDACTED]'],
    // AWS access key ids
    [/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED]'],
    // Labelled values: api_key=..., "password": "...", token: ...
    [
      /((?:api[_-]?key|apikey|access[_-]?token|auth[_-]?token|refresh[_-]?token|token|secret|client[_-]?secret|password|passwd|pwd|authorization)\s*["']?\s*[:=]\s*["']?)([^\s"',;}&]{4,})/gi,
      '$1[REDACTED]'
    ],
    // Keys in URL query strings: ?key=... &api_key=... &access_token=...
    [/([?&](?:key|api[_-]?key|access[_-]?token|token|auth)=)[^&\s"']+/gi, '$1[REDACTED]']
  ];

  function redactSecrets(text) {
    var out = toText(text);
    for (var i = 0; i < REDACTION_RULES.length; i++) {
      out = out.replace(REDACTION_RULES[i][0], REDACTION_RULES[i][1]);
    }
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* 1. Voice notes: record + transcribe (Groq Whisper, Gemini fallback) */
  /* ------------------------------------------------------------------ */

  var VOICE_MIME_CANDIDATES = [
    'audio/mp4', // Safari / iPhone first
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    ''
  ];

  function pickVoiceMimeType() {
    if (typeof global.MediaRecorder === 'undefined') return '';
    for (var i = 0; i < VOICE_MIME_CANDIDATES.length; i++) {
      var candidate = VOICE_MIME_CANDIDATES[i];
      if (!candidate) return '';
      try {
        if (global.MediaRecorder.isTypeSupported(candidate)) return candidate;
      } catch (e) { /* keep trying */ }
    }
    return '';
  }

  function voiceFileExtension(mimeType) {
    var mime = toText(mimeType).toLowerCase();
    if (mime.indexOf('mp4') !== -1 || mime.indexOf('m4a') !== -1) return 'm4a';
    if (mime.indexOf('ogg') !== -1) return 'ogg';
    if (mime.indexOf('wav') !== -1) return 'wav';
    if (mime.indexOf('mpeg') !== -1 || mime.indexOf('mp3') !== -1) return 'mp3';
    return 'webm';
  }

  /**
   * Start recording. Resolves to a controller:
   *   { mimeType, stop(): Promise<Blob>, cancel(): void, isRecording() }
   * Throws a plain-language Error if the mic is unavailable/denied.
   */
  async function startVoiceRecording(options) {
    options = options || {};
    if (!global.navigator || !global.navigator.mediaDevices ||
        typeof global.navigator.mediaDevices.getUserMedia !== 'function' ||
        typeof global.MediaRecorder === 'undefined') {
      throw new Error('Voice recording is not supported in this browser.');
    }
    var stream;
    try {
      stream = await global.navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      throw new Error('Microphone permission was denied or no microphone was found.');
    }
    var mimeType = pickVoiceMimeType();
    var recorder = mimeType
      ? new global.MediaRecorder(stream, { mimeType: mimeType })
      : new global.MediaRecorder(stream);
    var chunks = [];
    var cancelled = false;
    var settled = false;
    var resolveStop = null;
    var rejectStop = null;

    recorder.ondataavailable = function (event) {
      if (event.data && event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = function () {
      cleanup();
      if (!settled && rejectStop) {
        settled = true;
        rejectStop(new Error('Voice recording failed. Please try again.'));
      }
    };
    recorder.onstop = function () {
      cleanup();
      if (settled) return;
      settled = true;
      if (cancelled) {
        if (rejectStop) rejectStop(new Error('Voice recording cancelled.'));
        return;
      }
      var type = recorder.mimeType || mimeType || 'audio/webm';
      var blob = new Blob(chunks, { type: type });
      if (resolveStop) resolveStop(blob);
    };

    function cleanup() {
      stream.getTracks().forEach(function (track) { track.stop(); });
      if (typeof options.onState === 'function') options.onState('idle');
    }

    recorder.start(250);
    if (typeof options.onState === 'function') options.onState('recording');

    return {
      mimeType: recorder.mimeType || mimeType,
      isRecording: function () { return recorder.state === 'recording'; },
      stop: function () {
        return new Promise(function (resolve, reject) {
          resolveStop = resolve;
          rejectStop = reject;
          if (recorder.state === 'inactive') {
            // Already stopped (e.g. error): settle with what we have.
            recorder.onstop && recorder.onstop();
          } else {
            recorder.stop();
          }
        });
      },
      cancel: function () {
        cancelled = true;
        chunks = [];
        if (recorder.state !== 'inactive') recorder.stop();
        else cleanup();
      }
    };
  }

  async function transcribeWithGroq(blob, options) {
    var fetchImpl = options.fetchImpl || global.fetch;
    var form = new FormData();
    var ext = voiceFileExtension(blob.type);
    form.append('file', blob, 'voice-note.' + ext);
    form.append('model', options.groqModel || 'whisper-large-v3-turbo');
    form.append('response_format', 'json');
    if (options.language) form.append('language', options.language);
    var response = await fetchImpl('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + options.groqKey },
      body: form
    });
    if (!response.ok) {
      throw new Error('Groq transcription failed (HTTP ' + response.status + ').');
    }
    var data = await response.json();
    var text = toText(data && data.text).trim();
    if (!text) throw new Error('Groq returned an empty transcript.');
    return text;
  }

  async function transcribeWithGemini(blob, options) {
    var fetchImpl = options.fetchImpl || global.fetch;
    var model = options.geminiModel || 'gemini-flash-lite-latest';
    var base64 = await blobToBase64(blob);
    var mimeType = (blob.type || 'audio/webm').split(';')[0];
    var response = await fetchImpl(
      'https://generativelanguage.googleapis.com/v1beta/models/' +
        encodeURIComponent(model) + ':generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': options.geminiKey
        },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: 'Transcribe this audio exactly as spoken. Reply with only the transcript text, no extra words.' },
              { inlineData: { mimeType: mimeType, data: base64 } }
            ]
          }]
        })
      }
    );
    if (!response.ok) {
      throw new Error('Gemini transcription failed (HTTP ' + response.status + ').');
    }
    var data = await response.json();
    var parts = data && data.candidates && data.candidates[0] &&
      data.candidates[0].content && data.candidates[0].content.parts;
    var text = (parts || []).map(function (p) { return toText(p && p.text); }).join('').trim();
    if (!text) throw new Error('Gemini returned an empty transcript.');
    return text;
  }

  /**
   * Transcribe a recorded Blob. Tries Groq Whisper first (if a key is
   * passed in), then Gemini audio (if a key is passed in).
   * options: { groqKey, geminiKey, language, groqModel, geminiModel, fetchImpl }
   * Resolves to { text, provider: 'groq' | 'gemini' }.
   */
  async function transcribeVoiceDetailed(blob, options) {
    options = options || {};
    if (!blob || !blob.size) throw new Error('No audio was recorded.');
    var failures = [];
    if (options.groqKey) {
      try {
        return { text: await transcribeWithGroq(blob, options), provider: 'groq' };
      } catch (e) { failures.push(toText(e && e.message)); }
    }
    if (options.geminiKey) {
      try {
        return { text: await transcribeWithGemini(blob, options), provider: 'gemini' };
      } catch (e) { failures.push(toText(e && e.message)); }
    }
    if (!options.groqKey && !options.geminiKey) {
      throw new Error('Voice transcription needs a free Groq or Gemini API key. Add one in Settings first.');
    }
    throw new Error(redactSecrets(
      'Voice transcription failed. ' + failures.join(' ') +
      ' Check your connection and API key, then try again.'
    ));
  }

  /** Same as transcribeVoiceDetailed but resolves to just the transcript text. */
  async function transcribeVoice(blob, options) {
    var result = await transcribeVoiceDetailed(blob, options);
    return result.text;
  }

  /**
   * Drop-in record / stop / cancel UI. Renders plain buttons into
   * `container` (style them via .memo-plus-voice CSS in the app).
   * options: { getKeys(): {groqKey, geminiKey} | Promise<...>,
   *            onTranscript(text, provider), onError(message), language }
   * Returns { destroy() }.
   */
  function mountVoiceUI(container, options) {
    options = options || {};
    if (!container || typeof document === 'undefined') {
      throw new Error('mountVoiceUI needs a DOM element.');
    }
    container.classList.add('memo-plus-voice');
    container.innerHTML =
      '<button type="button" class="memo-plus-voice-record">Record voice note</button>' +
      '<button type="button" class="memo-plus-voice-stop" hidden>Stop &amp; transcribe</button>' +
      '<button type="button" class="memo-plus-voice-cancel" hidden>Cancel</button>' +
      '<span class="memo-plus-voice-status" role="status" aria-live="polite"></span>';
    var recordBtn = container.querySelector('.memo-plus-voice-record');
    var stopBtn = container.querySelector('.memo-plus-voice-stop');
    var cancelBtn = container.querySelector('.memo-plus-voice-cancel');
    var status = container.querySelector('.memo-plus-voice-status');
    var controller = null;
    var timer = null;
    var startedAt = 0;

    function setStatus(text) { status.textContent = text; }
    function setRecordingUI(recording) {
      recordBtn.hidden = recording;
      stopBtn.hidden = !recording;
      cancelBtn.hidden = !recording;
      if (timer) { clearInterval(timer); timer = null; }
      if (recording) {
        startedAt = Date.now();
        setStatus('Recording… 0s');
        timer = setInterval(function () {
          setStatus('Recording… ' + Math.floor((Date.now() - startedAt) / 1000) + 's');
        }, 500);
      }
    }
    function reportError(err) {
      var message = redactSecrets(toText(err && err.message) || 'Voice note failed.');
      setStatus(message);
      if (typeof options.onError === 'function') options.onError(message);
    }

    recordBtn.addEventListener('click', async function () {
      try {
        controller = await startVoiceRecording();
        setRecordingUI(true);
      } catch (e) { reportError(e); }
    });
    cancelBtn.addEventListener('click', function () {
      if (controller) controller.cancel();
      controller = null;
      setRecordingUI(false);
      setStatus('Cancelled.');
    });
    stopBtn.addEventListener('click', async function () {
      if (!controller) return;
      var active = controller;
      controller = null;
      setRecordingUI(false);
      stopBtn.disabled = true;
      setStatus('Transcribing…');
      try {
        var blob = await active.stop();
        var keys = typeof options.getKeys === 'function' ? await options.getKeys() : {};
        var result = await transcribeVoiceDetailed(blob, {
          groqKey: keys && keys.groqKey,
          geminiKey: keys && keys.geminiKey,
          language: options.language
        });
        setStatus('Done (' + result.provider + ').');
        if (typeof options.onTranscript === 'function') {
          options.onTranscript(result.text, result.provider);
        }
      } catch (e) {
        reportError(e);
      } finally {
        stopBtn.disabled = false;
      }
    });

    return {
      destroy: function () {
        if (controller) controller.cancel();
        if (timer) clearInterval(timer);
        container.innerHTML = '';
      }
    };
  }

  /* ------------------------------------------------------------------ */
  /* 2. Build self-check for generated preview HTML                      */
  /* ------------------------------------------------------------------ */

  var BALANCED_TAGS = [
    'html', 'head', 'body', 'div', 'section', 'main', 'header', 'footer',
    'nav', 'article', 'aside', 'form', 'button', 'a', 'p', 'span', 'ul',
    'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'select',
    'textarea', 'label', 'h1', 'h2', 'h3', 'h4', 'script', 'style',
    'canvas', 'svg'
  ];

  var SCRIPT_ERROR_PATTERNS = [
    { re: /ReferenceError|TypeError|SyntaxError|is not defined|is not a function|Cannot read propert/i,
      code: 'error-text', message: 'The page contains JavaScript error text.' },
    { re: /\[object Object\]/, code: 'object-object',
      message: 'The page shows "[object Object]" instead of real content.' },
    { re: /\bNaN\b/, code: 'nan', message: 'The page shows "NaN" (a broken number calculation).' },
    { re: /\bundefined\b/, code: 'undefined-text',
      message: 'The page shows the word "undefined", which usually means missing data.' },
    { re: /lorem ipsum/i, code: 'placeholder',
      message: 'The page still contains lorem ipsum placeholder text.' },
    { re: /\bTODO\b|placeholder text|your text here/i, code: 'placeholder',
      message: 'The page still contains TODO/placeholder text.' }
  ];

  /**
   * Static sanity checks on generated preview HTML.
   * Returns { ok, issues: [{level:'error'|'warning', code, message}] }.
   * `ok` is false only when there is at least one error-level issue.
   */
  function checkPreviewDoc(html) {
    var issues = [];
    function add(level, code, message) { issues.push({ level: level, code: code, message: message }); }
    var doc = toText(html);

    if (!doc.trim()) {
      add('error', 'empty', 'The generated page is empty.');
      return { ok: false, issues: issues };
    }
    if (doc.trim().length < 60) {
      add('error', 'too-short', 'The generated page is too short to be a real page.');
    }

    // Visible body content (rough: strip script/style/tags).
    var bodyMatch = doc.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    var bodyHtml = bodyMatch ? bodyMatch[1] : doc;
    var visibleText = bodyHtml
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    var hasMedia = /<(img|canvas|svg|video|button|input)\b/i.test(bodyHtml);
    if (!visibleText && !hasMedia) {
      add('error', 'empty-body', 'The page body has no visible content.');
    }

    if (!/<\/html\s*>/i.test(doc)) {
      add('warning', 'no-closing-html', 'The page is missing a closing </html> tag (it may be cut off).');
    }
    if (!/<\/body\s*>/i.test(doc)) {
      add('warning', 'no-closing-body', 'The page is missing a closing </body> tag (it may be cut off).');
    }

    // Rough tag balance (ignores self-closing forms like <div/>).
    BALANCED_TAGS.forEach(function (tag) {
      var opens = (doc.match(new RegExp('<' + tag + '(\\s[^>]*)?>', 'gi')) || [])
        .filter(function (m) { return !/\/>$/.test(m); }).length;
      var closes = (doc.match(new RegExp('</' + tag + '\\s*>', 'gi')) || []).length;
      if (opens !== closes) {
        add(opens > closes ? 'error' : 'warning', 'unbalanced-' + tag,
          'Unbalanced <' + tag + '> tags: ' + opens + ' opening vs ' + closes + ' closing.');
      }
    });

    // Unclosed <script> is a common truncation symptom.
    var scriptOpens = (doc.match(/<script(\s[^>]*)?>/gi) || []).length;
    var scriptCloses = (doc.match(/<\/script\s*>/gi) || []).length;
    if (scriptOpens > scriptCloses) {
      add('error', 'unclosed-script', 'A <script> block is not closed; the code may be cut off.');
    }

    // THREE used but never loaded.
    if (/\bTHREE\s*\./.test(doc) &&
        !/three(\.min)?\.js|three@|from\s+['"]three['"]|importmap/i.test(doc)) {
      add('error', 'missing-three',
        'The code uses THREE but never loads the Three.js library.');
    }

    // Mixed content: http:// resources on an https page get blocked.
    if (/(?:src|href)\s*=\s*["']http:\/\//i.test(doc)) {
      add('warning', 'mixed-content',
        'The page loads http:// resources, which browsers block on https pages.');
    }

    // Duplicate ids break getElementById lookups.
    var ids = {};
    var idRe = /\bid\s*=\s*["']([^"']+)["']/gi;
    var m;
    while ((m = idRe.exec(doc)) !== null) {
      if (ids[m[1]]) {
        add('warning', 'duplicate-id', 'Duplicate element id "' + m[1] + '".');
        break;
      }
      ids[m[1]] = true;
    }

    SCRIPT_ERROR_PATTERNS.forEach(function (pattern) {
      // Only flag visible text for these, not code that legitimately
      // mentions e.g. `undefined` in a comparison.
      if (pattern.re.test(visibleText)) {
        add('warning', pattern.code, pattern.message);
      }
    });

    var hasError = issues.some(function (issue) { return issue.level === 'error'; });
    return { ok: !hasError, issues: issues };
  }

  /** Prompt that asks the model to fix a broken preview, keeping the request. */
  function autoRetryPrompt(originalRequest, errorText) {
    return [
      'The page you generated for this request has a problem. Fix it and return the COMPLETE corrected HTML document only (no explanation, no markdown fences).',
      '',
      'Original request:',
      toText(originalRequest).trim(),
      '',
      'Problem found:',
      redactSecrets(toText(errorText).trim() || 'The page did not render correctly.'),
      '',
      'Rules for the fix:',
      '- Keep everything that already worked; change only what is needed to fix the problem.',
      '- Every tag must be opened and closed properly; do not cut the code off.',
      '- If the code uses a library (for example THREE), load it from a free CDN before using it.',
      '- No placeholder text, no "undefined", no "NaN", no "[object Object]" visible on the page.',
      '- The page must show real visible content in the body and work offline of any backend.'
    ].join('\n');
  }

  /**
   * Snippet the parent can inject at the top of a preview srcdoc so runtime
   * errors are reported to the parent window as 'memo-preview-error'.
   * (srcdoc iframes have a null origin, hence targetOrigin '*'; the listener
   * below still checks event.source is the expected iframe.)
   */
  function previewErrorReporterSnippet() {
    return '<script>(function(){function send(m,s){try{parent.postMessage(' +
      '{type:"memo-preview-error",message:String(m||"Unknown preview error"),' +
      'stack:s?String(s):""},"*");}catch(e){}}' +
      'window.addEventListener("error",function(e){send(e.message,e.error&&e.error.stack);});' +
      'window.addEventListener("unhandledrejection",function(e){' +
      'send(e.reason&&e.reason.message||e.reason,e.reason&&e.reason.stack);});})();<\/script>';
  }

  /**
   * Listen for preview runtime errors posted by previewErrorReporterSnippet().
   * callback({ message, stack }). Returns an unsubscribe function.
   */
  function listenForPreviewErrors(iframe, callback) {
    if (typeof global.addEventListener !== 'function' || typeof callback !== 'function') {
      return function () {};
    }
    function handler(event) {
      var data = event && event.data;
      if (!data || data.type !== 'memo-preview-error') return;
      if (iframe && iframe.contentWindow && event.source !== iframe.contentWindow) return;
      callback({
        message: redactSecrets(toText(data.message) || 'Unknown preview error'),
        stack: redactSecrets(toText(data.stack))
      });
    }
    global.addEventListener('message', handler);
    return function unsubscribe() {
      global.removeEventListener('message', handler);
    };
  }

  /* ------------------------------------------------------------------ */
  /* 3. Encrypted backup (WebCrypto PBKDF2 + AES-GCM)                   */
  /* ------------------------------------------------------------------ */

  var BACKUP_FORMAT = 'memo-ai-encrypted-backup';
  var BACKUP_ITERATIONS = 210000;

  function requireSubtle() {
    var subtle = global.crypto && global.crypto.subtle;
    if (!subtle) {
      throw new Error('Encryption is not available in this browser (WebCrypto missing).');
    }
    return subtle;
  }

  async function deriveBackupKey(password, salt, iterations) {
    var subtle = requireSubtle();
    var material = await subtle.importKey(
      'raw', new TextEncoder().encode(toText(password)), 'PBKDF2', false, ['deriveKey']
    );
    return subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /**
   * Encrypt backup JSON text with a password.
   * Resolves to a JSON envelope string safe to save/share as a file.
   */
  async function encryptBackup(jsonText, password) {
    if (!toText(password)) throw new Error('A backup password is required.');
    var subtle = requireSubtle();
    var salt = global.crypto.getRandomValues(new Uint8Array(16));
    var iv = global.crypto.getRandomValues(new Uint8Array(12));
    var key = await deriveBackupKey(password, salt, BACKUP_ITERATIONS);
    var ciphertext = await subtle.encrypt(
      { name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(toText(jsonText))
    );
    return JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      kdf: 'PBKDF2',
      hash: 'SHA-256',
      iterations: BACKUP_ITERATIONS,
      cipher: 'AES-GCM',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
      createdAt: new Date().toISOString()
    }, null, 2);
  }

  /** Decrypt an envelope produced by encryptBackup. Resolves to the JSON text. */
  async function decryptBackup(blobText, password) {
    if (!toText(password)) throw new Error('A backup password is required.');
    var envelope;
    try {
      envelope = JSON.parse(toText(blobText));
    } catch (e) {
      throw new Error('This file is not a Memo Ai encrypted backup.');
    }
    if (!envelope || envelope.format !== BACKUP_FORMAT ||
        !envelope.salt || !envelope.iv || !envelope.ciphertext) {
      throw new Error('This file is not a Memo Ai encrypted backup.');
    }
    var subtle = requireSubtle();
    var key = await deriveBackupKey(
      password, base64ToBytes(envelope.salt), envelope.iterations || BACKUP_ITERATIONS
    );
    var plaintext;
    try {
      plaintext = await subtle.decrypt(
        { name: 'AES-GCM', iv: base64ToBytes(envelope.iv) },
        key,
        base64ToBytes(envelope.ciphertext)
      );
    } catch (e) {
      throw new Error('Could not decrypt this backup. The password is wrong or the file is damaged.');
    }
    return new TextDecoder().decode(plaintext);
  }

  /* ------------------------------------------------------------------ */
  /* 5. Agent planner helpers                                            */
  /* ------------------------------------------------------------------ */

  var APPROVAL_ACTIONS = [
    'external', 'write', 'publish', 'deploy', 'send', 'email', 'message',
    'delete', 'remove', 'star', 'fork', 'push', 'upload', 'share',
    'post', 'pay', 'purchase', 'buy', 'schedule', 'invite', 'unsubscribe'
  ];
  var NO_APPROVAL_ACTIONS = [
    'read', 'search', 'build', 'preview', 'plan', 'check', 'list',
    'summarize', 'summarise', 'explain', 'draft', 'analyse', 'analyze',
    'local', 'download'
  ];

  /**
   * Policy: anything that leaves the device or changes outside state
   * (external/write/publish/send/delete/star/fork/…) needs the user's
   * approval first. Read/search/local build/preview do not.
   * Unknown actions fail safe: approval needed.
   */
  function approvalNeeded(actionType) {
    var action = toText(actionType).toLowerCase().trim();
    if (!action) return true;
    var words = action.split(/[^a-z]+/).filter(Boolean);
    var needs = words.some(function (w) { return APPROVAL_ACTIONS.indexOf(w) !== -1; });
    if (needs) return true;
    var safe = words.some(function (w) { return NO_APPROVAL_ACTIONS.indexOf(w) !== -1; });
    if (safe) return false;
    return true; // unknown -> ask first
  }

  function approvalPolicy(actionType) {
    var needed = approvalNeeded(actionType);
    return {
      needed: needed,
      reason: needed
        ? 'This changes something outside Memo Ai, so it needs your approval first.'
        : 'This only reads or builds locally, so no approval is needed.'
    };
  }

  var TOOL_STATUS_LABELS = {
    idle: 'Ready',
    queued: 'Waiting…',
    pending: 'Waiting…',
    running: 'Working…',
    'waiting-approval': 'Waiting for your approval',
    approval: 'Waiting for your approval',
    success: 'Done',
    done: 'Done',
    completed: 'Done',
    error: 'Failed',
    failed: 'Failed',
    cancelled: 'Cancelled',
    canceled: 'Cancelled',
    skipped: 'Skipped',
    cooldown: 'Paused (rate limit) — will retry later',
    blocked: 'Blocked'
  };

  function toolStatusLabel(state) {
    var key = toText(state && typeof state === 'object' ? state.state || state.status : state)
      .toLowerCase().trim();
    return TOOL_STATUS_LABELS[key] || 'Working…';
  }

  /**
   * Heuristic checklist for a request. Returns steps:
   * [{ id, title, detail, actionType, needsApproval }]
   * This is a local heuristic, not an AI plan — label it as such in the UI.
   */
  function planSteps(request) {
    var text = toText(request);
    var lower = text.toLowerCase();
    var steps = [];
    function add(title, detail, actionType) {
      steps.push({
        id: 'step-' + (steps.length + 1),
        title: title,
        detail: detail,
        actionType: actionType,
        needsApproval: approvalNeeded(actionType)
      });
    }

    add('Understand the request',
      'Re-read the request and note any missing details before starting.', 'read');

    var wantsBuild = /\b(build|create|make|website|web ?site|page|app|game|tool|calculator|portfolio|landing)\b/.test(lower);
    var wantsResearch = /\b(search|find|research|compare|latest|news|price|best)\b/.test(lower);
    var wantsFix = /\b(fix|bug|error|broken|not working|debug)\b/.test(lower);
    var wantsData = /\b(csv|excel|spreadsheet|table|chart|data)\b/.test(lower);
    var wantsSend = /\b(send|email|mail|message|whatsapp)\b/.test(lower);
    var wantsPublish = /\b(publish|deploy|go live|share (the )?link|host)\b/.test(lower);
    var wantsDelete = /\b(delete|remove|clear|erase)\b/.test(lower);
    var wantsGithub = /\b(star|fork|github|repo)\b/.test(lower);

    if (wantsResearch) {
      add('Search for information',
        'Look up current sources and keep the links for the final answer.', 'search');
    }
    if (wantsFix) {
      add('Reproduce the problem',
        'Check the current version and confirm exactly what is broken.', 'check');
    }
    if (wantsData) {
      add('Prepare the data',
        'Clean the data into rows and columns before making tables or files.', 'build');
    }
    if (wantsBuild || wantsFix) {
      add(wantsFix ? 'Apply the fix locally' : 'Build it locally',
        'Create the page/app inside Memo Ai first — nothing goes public yet.', 'build');
      add('Self-check the result',
        'Run the preview checks and fix any errors before showing it.', 'check');
    }
    if (!wantsBuild && !wantsFix && !wantsResearch && !wantsData) {
      add('Do the work',
        'Complete the task step by step and keep notes of what changed.', 'build');
    }
    if (wantsGithub) {
      add('Confirm GitHub action',
        'Starring/forking changes your GitHub account, so confirm the exact repos first.', 'star');
    }
    if (wantsSend) {
      add('Show the draft and get approval',
        'Sending is external: show the exact text and recipient, then wait for approval.', 'send');
    }
    if (wantsPublish) {
      add('Get approval to publish',
        'Publishing makes it public: show the preview and wait for approval.', 'publish');
    }
    if (wantsDelete) {
      add('Confirm before deleting',
        'Deletion cannot always be undone: confirm exactly what will be removed.', 'delete');
    }

    add('Verify and report',
      'Check the final result and report plainly what is done and what is not.', 'check');
    return steps;
  }

  /* ------------------------------------------------------------------ */
  /* 6. Docs helpers: CSV <-> Markdown table, download, store-only ZIP   */
  /* ------------------------------------------------------------------ */

  function parseCsv(csvText) {
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var text = toText(csvText).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field); field = '';
      } else if (ch === '\n') {
        row.push(field); field = '';
        rows.push(row); row = [];
      } else field += ch;
    }
    if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return !(r.length === 1 && r[0].trim() === '');
    });
  }

  function escapeMarkdownCell(value) {
    return toText(value).replace(/\|/g, '\\|').replace(/\n/g, '<br>').trim();
  }

  /** First CSV row becomes the header. Returns a Markdown table string. */
  function csvToMarkdownTable(csvText) {
    var rows = parseCsv(csvText);
    if (rows.length === 0) return '';
    var width = Math.max.apply(null, rows.map(function (r) { return r.length; }));
    function renderRow(cells) {
      var padded = cells.slice();
      while (padded.length < width) padded.push('');
      return '| ' + padded.map(escapeMarkdownCell).join(' | ') + ' |';
    }
    var lines = [renderRow(rows[0])];
    lines.push('| ' + new Array(width).fill('---').join(' | ') + ' |');
    for (var i = 1; i < rows.length; i++) lines.push(renderRow(rows[i]));
    return lines.join('\n');
  }

  function csvEscape(value) {
    var text = toText(value);
    if (/[",\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  /** Parse a Markdown table back to CSV text. */
  function markdownTableToCsv(markdown) {
    var lines = toText(markdown).split('\n')
      .map(function (l) { return l.trim(); })
      .filter(function (l) { return l.indexOf('|') !== -1; });
    var rows = [];
    lines.forEach(function (line) {
      // Hide escaped pipes before splitting (no regex lookbehind:
      // older Safari cannot even parse it).
      var cells = line.replace(/^\|/, '').replace(/\|$/, '')
        .replace(/\\\|/g, '\u0001')
        .split('|')
        .map(function (c) {
          return c.trim().replace(/\u0001/g, '|').replace(/<br\s*\/?>/gi, '\n');
        });
      var isSeparator = cells.every(function (c) { return /^:?-{2,}:?$/.test(c); });
      if (!isSeparator && cells.length > 0) rows.push(cells);
    });
    return rows.map(function (r) { return r.map(csvEscape).join(','); }).join('\n');
  }

  /** Trigger a browser download for a Blob. Returns false outside a browser. */
  function downloadBlob(blob, filename) {
    if (typeof document === 'undefined' || !global.URL ||
        typeof global.URL.createObjectURL !== 'function') {
      return false;
    }
    var url = global.URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename || 'download';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { global.URL.revokeObjectURL(url); }, 4000);
    return true;
  }

  // CRC-32 (IEEE) table for ZIP entries.
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) {
      CRC_TABLE = new Int32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        CRC_TABLE[n] = c;
      }
    }
    var crc = -1;
    for (var i = 0; i < bytes.length; i++) {
      crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xFF];
    }
    return (crc ^ -1) >>> 0;
  }

  function dosDateTime(date) {
    var d = date || new Date();
    var dosTime = ((d.getHours() & 31) << 11) |
      ((d.getMinutes() & 63) << 5) | ((Math.floor(d.getSeconds() / 2)) & 31);
    var dosDate = (((Math.max(1980, d.getFullYear()) - 1980) & 127) << 9) |
      (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    return { time: dosTime, date: dosDate };
  }

  /**
   * Minimal store-only (no compression) ZIP builder.
   * files: [{ name, text }] — `data` (Uint8Array/ArrayBuffer) also accepted.
   * Returns the ZIP as a Uint8Array; zipStore() wraps it in a Blob.
   */
  function zipStoreBytes(files) {
    var encoder = new TextEncoder();
    var chunks = [];
    var central = [];
    var offset = 0;
    var stamp = dosDateTime(new Date());

    (files || []).forEach(function (file) {
      var name = toText(file && file.name) || 'file.txt';
      var data;
      if (file && file.data instanceof Uint8Array) data = file.data;
      else if (file && file.data instanceof ArrayBuffer) data = new Uint8Array(file.data);
      else data = encoder.encode(toText(file && file.text));
      var nameBytes = encoder.encode(name);
      var crc = crc32(data);

      var local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);   // local file header
      local.setUint16(4, 20, true);           // version needed
      local.setUint16(6, 0x0800, true);       // UTF-8 filename flag
      local.setUint16(8, 0, true);            // method 0 = store
      local.setUint16(10, stamp.time, true);
      local.setUint16(12, stamp.date, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true); // compressed size
      local.setUint32(22, data.length, true); // uncompressed size
      local.setUint16(26, nameBytes.length, true);
      local.setUint16(28, 0, true);           // extra length
      chunks.push(new Uint8Array(local.buffer), nameBytes, data);

      var header = new DataView(new ArrayBuffer(46));
      header.setUint32(0, 0x02014b50, true);  // central directory header
      header.setUint16(4, 20, true);          // version made by
      header.setUint16(6, 20, true);          // version needed
      header.setUint16(8, 0x0800, true);
      header.setUint16(10, 0, true);
      header.setUint16(12, stamp.time, true);
      header.setUint16(14, stamp.date, true);
      header.setUint32(16, crc, true);
      header.setUint32(20, data.length, true);
      header.setUint32(24, data.length, true);
      header.setUint16(28, nameBytes.length, true);
      // extra/comment/disk/attrs stay 0
      header.setUint32(42, offset, true);     // local header offset
      central.push(new Uint8Array(header.buffer), nameBytes);

      offset += 30 + nameBytes.length + data.length;
    });

    var centralSize = central.reduce(function (sum, c) { return sum + c.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);       // end of central directory
    end.setUint16(8, (files || []).length, true);
    end.setUint16(10, (files || []).length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);

    var all = chunks.concat(central, [new Uint8Array(end.buffer)]);
    var total = all.reduce(function (sum, c) { return sum + c.length; }, 0);
    var out = new Uint8Array(total);
    var pos = 0;
    all.forEach(function (c) { out.set(c, pos); pos += c.length; });
    return out;
  }

  /** Store-only ZIP as a Blob, ready for downloadBlob(). */
  function zipStore(files) {
    return new Blob([zipStoreBytes(files)], { type: 'application/zip' });
  }

  /* ------------------------------------------------------------------ */
  /* 7. IndexedDB wrapper (large chats/artifacts), memory fallback       */
  /* ------------------------------------------------------------------ */

  var IDB_NAME = 'memo-ai-plus';
  var IDB_STORE = 'kv';
  var memoryFallback = new Map();
  var dbPromise = null;

  function idbAvailable() {
    return typeof global.indexedDB !== 'undefined' && !!global.indexedDB;
  }

  function openDb() {
    if (!idbAvailable()) return Promise.reject(new Error('IndexedDB unavailable'));
    if (!dbPromise) {
      dbPromise = new Promise(function (resolve, reject) {
        var request = global.indexedDB.open(IDB_NAME, 1);
        request.onupgradeneeded = function () {
          var db = request.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        request.onsuccess = function () { resolve(request.result); };
        request.onerror = function () { reject(request.error || new Error('IndexedDB open failed')); };
      }).catch(function (err) {
        dbPromise = null; // allow a later retry
        throw err;
      });
    }
    return dbPromise;
  }

  function idbRequest(mode, run) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, mode);
        var request = run(tx.objectStore(IDB_STORE));
        request.onsuccess = function () { resolve(request.result); };
        request.onerror = function () { reject(request.error || new Error('IndexedDB request failed')); };
        tx.onerror = function () { reject(tx.error || new Error('IndexedDB transaction failed')); };
      });
    });
  }

  // Each operation falls back to an in-memory Map when IndexedDB is
  // unavailable (private mode, old browser, Node) so callers never crash;
  // memory data does not survive a reload — check idbAvailable() to warn.
  async function idbPut(key, value) {
    try {
      await idbRequest('readwrite', function (store) { return store.put(value, toText(key)); });
    } catch (e) { memoryFallback.set(toText(key), value); }
    return true;
  }

  async function idbGet(key) {
    try {
      var value = await idbRequest('readonly', function (store) { return store.get(toText(key)); });
      return value === undefined ? null : value;
    } catch (e) {
      return memoryFallback.has(toText(key)) ? memoryFallback.get(toText(key)) : null;
    }
  }

  async function idbDelete(key) {
    try {
      await idbRequest('readwrite', function (store) { return store.delete(toText(key)); });
    } catch (e) { /* fall through to memory delete */ }
    memoryFallback.delete(toText(key));
    return true;
  }

  async function idbKeys() {
    try {
      return await idbRequest('readonly', function (store) { return store.getAllKeys(); });
    } catch (e) {
      return Array.from(memoryFallback.keys());
    }
  }

  /* ------------------------------------------------------------------ */
  /* 8. Provider speed ordering (success + latency EMA)                  */
  /* ------------------------------------------------------------------ */

  function ema(previous, sample, alpha) {
    var a = typeof alpha === 'number' ? alpha : 0.3;
    if (typeof previous !== 'number' || !isFinite(previous)) return sample;
    return previous + a * (sample - previous);
  }

  /**
   * Fold one call result into a stats record (returns a new object).
   * result: { ok: boolean, latencyMs: number }
   */
  function updateProviderStats(stats, result) {
    var s = Object.assign({}, stats || {});
    s.calls = (s.calls || 0) + 1;
    if (result && result.ok) s.successes = (s.successes || 0) + 1;
    else s.failures = (s.failures || 0) + 1;
    if (result && typeof result.latencyMs === 'number' && isFinite(result.latencyMs)) {
      s.emaLatencyMs = ema(s.emaLatencyMs, result.latencyMs, 0.3);
    }
    return s;
  }

  function providerScore(entry) {
    var successes = entry.successes || 0;
    var failures = entry.failures || 0;
    var calls = entry.calls || (successes + failures);
    var successRate;
    if (typeof entry.successRate === 'number') successRate = entry.successRate;
    else if (calls > 0) successRate = successes / calls;
    else successRate = 0.5; // unknown provider: neutral, gets a chance
    var latency = entry.emaLatencyMs != null ? entry.emaLatencyMs
      : entry.latencyMs != null ? entry.latencyMs : 3000;
    // Reliability dominates; speed breaks ties between reliable providers.
    return successRate * 1000 - Math.min(Math.max(latency, 0), 10000) / 10;
  }

  /**
   * Order providers best-first. Accepts an array of
   * { id|name|provider, successes, failures, calls, emaLatencyMs|latencyMs,
   *   successRate } or an object map { providerId: stats }.
   * Returns a new array (input not mutated) with `score` added.
   */
  function orderProviders(stats) {
    var list;
    if (Array.isArray(stats)) {
      list = stats.map(function (entry) { return Object.assign({}, entry); });
    } else if (stats && typeof stats === 'object') {
      list = Object.keys(stats).map(function (id) {
        return Object.assign({ id: id }, stats[id]);
      });
    } else {
      return [];
    }
    list.forEach(function (entry) {
      if (!entry.id) entry.id = entry.name || entry.provider || '';
      entry.score = providerScore(entry);
    });
    return list.sort(function (a, b) { return b.score - a.score; });
  }

  /* ------------------------------------------------------------------ */
  /* Export                                                              */
  /* ------------------------------------------------------------------ */

  var MemoPlus = {
    version: VERSION,
    // Voice
    pickVoiceMimeType: pickVoiceMimeType,
    startVoiceRecording: startVoiceRecording,
    transcribeVoice: transcribeVoice,
    transcribeVoiceDetailed: transcribeVoiceDetailed,
    mountVoiceUI: mountVoiceUI,
    // Build self-check
    checkPreviewDoc: checkPreviewDoc,
    autoRetryPrompt: autoRetryPrompt,
    previewErrorReporterSnippet: previewErrorReporterSnippet,
    listenForPreviewErrors: listenForPreviewErrors,
    // Encrypted backup
    encryptBackup: encryptBackup,
    decryptBackup: decryptBackup,
    // Redaction
    redactSecrets: redactSecrets,
    // Planner
    planSteps: planSteps,
    toolStatusLabel: toolStatusLabel,
    approvalNeeded: approvalNeeded,
    approvalPolicy: approvalPolicy,
    // Docs
    parseCsv: parseCsv,
    csvToMarkdownTable: csvToMarkdownTable,
    markdownTableToCsv: markdownTableToCsv,
    downloadBlob: downloadBlob,
    zipStore: zipStore,
    zipStoreBytes: zipStoreBytes,
    crc32: crc32,
    // IndexedDB
    idbAvailable: idbAvailable,
    idbPut: idbPut,
    idbGet: idbGet,
    idbDelete: idbDelete,
    idbKeys: idbKeys,
    // Provider ordering
    ema: ema,
    updateProviderStats: updateProviderStats,
    orderProviders: orderProviders
  };

  global.MemoPlus = MemoPlus;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MemoPlus; // Node test harness only; harmless in browser
  }
})(typeof window !== 'undefined' ? window : globalThis);
