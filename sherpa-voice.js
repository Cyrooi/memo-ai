// Memo Ai sherpa-onnx voice (v62) — mobile-data friendly, no Wi-Fi needed.
// Voice works immediately through Groq/Gemini/browser fallback (app.js).
// This module only downloads the on-device engine in the background:
// smallest English streaming model (Zipformer EN 20M int8, ~44 MB once),
// in 2 MB Range chunks stored in IndexedDB, so a dropped mobile
// connection resumes where it stopped instead of restarting. After the
// one-time download it is cached on-device and works offline.
// Nothing downloads at startup unless the user already enabled it, and
// even then only after idle, so there is no startup lag.
(function () {
  'use strict';
  var CDN = 'https://cdn.jsdelivr.net/npm/sherpa-onnx@2.0.4/';
  var MODEL_BASE = 'https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-20M-2023-02-17/resolve/main/';
  var MODEL_FILES = {
    encoder: { name: 'encoder-epoch-99-avg-1.int8.onnx', size: 42845182 },
    decoder: { name: 'decoder-epoch-99-avg-1.int8.onnx', size: 539499 },
    joiner: { name: 'joiner-epoch-99-avg-1.int8.onnx', size: 259572 },
    tokens: { name: 'tokens.txt', size: 5048 }
  };
  var TOTAL_BYTES = Object.keys(MODEL_FILES).reduce(function (s, k) { return s + MODEL_FILES[k].size; }, 0);
  var CHUNK = 2 * 1024 * 1024;
  var state = { status: 'off', error: '', module: null, recognizer: null, loading: null, downloaded: 0, listeners: [] };

  function mb(n) { return (n / 1048576).toFixed(1); }
  function connLabel() {
    try {
      var c = navigator.connection;
      if (!c) return 'mobile data';
      var t = c.effectiveType ? String(c.effectiveType).toUpperCase() : '';
      return (t ? t + ' ' : '') + 'connection' + (c.saveData ? ' (data saver on)' : '');
    } catch (e) { return 'mobile data'; }
  }
  function emit(msg) {
    state.listeners.slice().forEach(function (fn) { try { fn(msg, state); } catch (e) {} });
  }
  function progressMsg() {
    var pct = Math.min(100, Math.floor(state.downloaded * 100 / TOTAL_BYTES));
    return 'Voice works now via instant fallback. sherpa downloading in background on ' + connLabel() +
      ': ' + mb(state.downloaded) + ' / ' + mb(TOTAL_BYTES) + ' MB (' + pct + '%) — resumable, then offline.';
  }

  // ---- IndexedDB chunk cache (resumable across reloads / dropped data) ----
  function idb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('IndexedDB unavailable')); return; }
      var req = indexedDB.open('memo-sherpa-voice', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('chunks'); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function idbOp(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('chunks', mode);
        var store = tx.objectStore('chunks');
        var req = fn(store);
        tx.oncomplete = function () { db.close(); resolve(req && req.result); };
        tx.onerror = function () { db.close(); reject(tx.error); };
      });
    }).catch(function () { return undefined; });
  }
  function chunkKey(file, i) { return file + ':' + i; }
  function getChunk(file, i) { return idbOp('readonly', function (s) { return s.get(chunkKey(file, i)); }); }
  function putChunk(file, i, buf) { return idbOp('readwrite', function (s) { return s.put(buf, chunkKey(file, i)); }); }

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function fetchChunk(url, start, end) {
    var lastErr = null;
    for (var attempt = 0; attempt < 4; attempt++) {
      try {
        var res = await fetch(url, { headers: { Range: 'bytes=' + start + '-' + end } });
        if (res.status === 206 || res.ok) return new Uint8Array(await res.arrayBuffer());
        throw new Error('download ' + res.status);
      } catch (err) {
        lastErr = err;
        emit('Connection dropped — voice still works via fallback. Retrying sherpa download (' + (attempt + 1) + '/4)…');
        await sleep(1200 * (attempt + 1));
      }
    }
    throw lastErr || new Error('chunk download failed');
  }
  async function downloadFile(key) {
    var meta = MODEL_FILES[key];
    var url = MODEL_BASE + meta.name;
    var parts = [];
    var count = Math.ceil(meta.size / CHUNK);
    for (var i = 0; i < count; i++) {
      var start = i * CHUNK;
      var end = Math.min(meta.size - 1, start + CHUNK - 1);
      var want = end - start + 1;
      var cached = await getChunk(meta.name, i);
      var buf = cached ? new Uint8Array(cached) : null;
      if (!buf || buf.length !== want) {
        buf = await fetchChunk(url, start, end);
        if (buf.length > want) buf = buf.slice(0, want); // server ignored Range
        if (buf.length !== want) throw new Error('Short chunk for ' + meta.name);
        await putChunk(meta.name, i, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
      }
      parts.push(buf);
      state.downloaded += want;
      emit(progressMsg());
    }
    var out = new Uint8Array(meta.size);
    var off = 0;
    parts.forEach(function (p) { out.set(p, off); off += p.length; });
    return out;
  }
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not download ' + src.split('/').pop())); };
      document.head.appendChild(s);
    });
  }
  async function loadScriptRetry(src) {
    var lastErr = null;
    for (var a = 0; a < 3; a++) {
      try { await loadScript(src); return; }
      catch (err) { lastErr = err; await sleep(1000 * (a + 1)); }
    }
    throw lastErr;
  }
  function vadFrame(samples, threshold) {
    if (!samples || !samples.length) return false;
    var sum = 0;
    for (var i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / samples.length) > (threshold || 0.015);
  }
  // Start (or resume) the background download. Returns immediately usable
  // state; the promise resolves when on-device sherpa is ready. Callers
  // must NOT block voice on it — instant fallback covers the wait.
  function enable(onStatus) {
    if (onStatus && state.listeners.indexOf(onStatus) < 0) state.listeners.push(onStatus);
    if (state.status === 'ready') { emit('sherpa-onnx voice ready on-device, works offline.'); return Promise.resolve(state); }
    if (state.loading) { emit(progressMsg()); return state.loading; }
    try { localStorage.setItem('memo-sherpa-voice', 'on'); } catch (e) {}
    state.loading = (async function () {
      try {
        state.status = 'loading';
        state.downloaded = 0;
        emit('Voice works now via instant fallback. sherpa engine downloading in background on ' + connLabel() + ' (~' + mb(TOTAL_BYTES) + ' MB once, resumable, then offline)…');
        window.Module = window.Module || {};
        window.Module.locateFile = function (path) { return CDN + path; };
        await loadScriptRetry(CDN + 'sherpa-onnx-wasm-nodejs.js');
        await loadScriptRetry(CDN + 'sherpa-onnx-asr.js');
        var Module = window.Module;
        if (!Module || !Module.FS) throw new Error('sherpa-onnx WASM did not initialise on this browser');
        for (var key of Object.keys(MODEL_FILES)) {
          var bytes = await downloadFile(key);
          Module.FS.writeFile(MODEL_FILES[key].name, bytes);
        }
        if (typeof window.createOnlineRecognizer !== 'function') {
          throw new Error('sherpa-onnx recognizer API not exposed by this WASM build');
        }
        state.recognizer = window.createOnlineRecognizer(Module, {
          modelConfig: {
            transducer: { encoder: MODEL_FILES.encoder.name, decoder: MODEL_FILES.decoder.name, joiner: MODEL_FILES.joiner.name },
            tokens: MODEL_FILES.tokens.name, numThreads: 1, provider: 'cpu', debug: 0
          },
          featConfig: { sampleRate: 16000, featureDim: 80 },
          decodingMethod: 'greedy_search', maxActivePaths: 4,
          enableEndpoint: 1, rule1MinTrailingSilence: 2.4, rule2MinTrailingSilence: 1.2, rule3MinUtteranceLength: 20
        });
        state.module = Module;
        state.status = 'ready';
        state.error = '';
        emit('sherpa-onnx voice ready on-device — now works offline, no data needed.');
        return state;
      } catch (err) {
        state.status = 'error';
        state.error = err && err.message ? err.message : String(err);
        emit('sherpa download paused (' + state.error + '). Voice still works via instant fallback — tap Enable again to resume where it stopped.');
        throw err;
      } finally { state.loading = null; }
    })();
    return state.loading;
  }
  function transcribeSamples(samples) {
    if (state.status !== 'ready' || !state.recognizer) throw new Error('sherpa voice not ready yet');
    var stream = state.recognizer.createStream();
    stream.acceptWaveform(16000, samples);
    stream.inputFinished();
    while (state.recognizer.isReady(stream)) state.recognizer.decode(stream);
    var result = state.recognizer.getResult(stream);
    if (stream.free) stream.free();
    return (result && result.text ? result.text : '').trim();
  }
  // Decode a recorded blob to 16kHz mono Float32 for sherpa.
  async function blobToSamples(blob) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('AudioContext unavailable');
    var ctx = new AC();
    try {
      var audio = await ctx.decodeAudioData(await blob.arrayBuffer());
      var len = Math.max(1, Math.round(audio.duration * 16000));
      var offline = new OfflineAudioContext(1, len, 16000);
      var src = offline.createBufferSource();
      src.buffer = audio;
      src.connect(offline.destination);
      src.start();
      var rendered = await offline.startRendering();
      return rendered.getChannelData(0);
    } finally { try { ctx.close(); } catch (e) {} }
  }
  function speak(text) {
    if (!('speechSynthesis' in window)) return false;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(String(text || '').slice(0, 1200));
    u.rate = 1.02;
    speechSynthesis.speak(u);
    return true;
  }
  // If previously enabled, resume/finish in background after idle only.
  try {
    if (localStorage.getItem('memo-sherpa-voice') === 'on') {
      var kick = function () { enable().catch(function () {}); };
      if (window.requestIdleCallback) requestIdleCallback(kick, { timeout: 8000 });
      else setTimeout(kick, 4000);
    }
  } catch (e) {}
  window.MemoSherpaVoice = {
    enable: enable,
    transcribeSamples: transcribeSamples,
    blobToSamples: blobToSamples,
    vadFrame: vadFrame,
    speak: speak,
    onStatus: function (fn) { if (fn && state.listeners.indexOf(fn) < 0) state.listeners.push(fn); },
    status: function () { return { status: state.status, error: state.error, downloaded: state.downloaded, totalBytes: TOTAL_BYTES }; },
    config: { cdn: CDN, modelBase: MODEL_BASE, modelFiles: MODEL_FILES, totalBytes: TOTAL_BYTES, chunkBytes: CHUNK }
  };
})();
