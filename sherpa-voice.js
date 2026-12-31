// Memo Ai sherpa-onnx voice (v61) — lazy, opt-in, no startup lag.
// Nothing downloads until enable() is tapped. Official sherpa-onnx WASM
// (npm sherpa-onnx@2.0.4 via jsDelivr) + streaming Zipformer EN 20M int8
// model (~44MB, Hugging Face). If load fails on the phone, callers fall
// back to Groq/Gemini transcription and browser speech — never blocks chat.
(function () {
  'use strict';
  var CDN = 'https://cdn.jsdelivr.net/npm/sherpa-onnx@2.0.4/';
  var MODEL_BASE = 'https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-20M-2023-02-17/resolve/main/';
  var MODEL_FILES = {
    encoder: 'encoder-epoch-99-avg-1.int8.onnx',
    decoder: 'decoder-epoch-99-avg-1.int8.onnx',
    joiner: 'joiner-epoch-99-avg-1.int8.onnx',
    tokens: 'tokens.txt'
  };
  var state = { status: 'off', error: '', module: null, recognizer: null, loading: null };

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = resolve;
      s.onerror = function () { reject(new Error('Could not download ' + src.split('/').pop())); };
      document.head.appendChild(s);
    });
  }
  async function fetchToFs(Module, url, fsName, onProgress) {
    var res = await fetch(url);
    if (!res.ok) throw new Error('Model download failed (' + res.status + ') ' + fsName);
    var buf = new Uint8Array(await res.arrayBuffer());
    Module.FS.writeFile(fsName, buf);
    if (onProgress) onProgress(fsName, buf.length);
    return buf.length;
  }
  // Energy VAD (smooth barge-in helper, works even before WASM loads):
  // returns true when a 16kHz Float32 frame contains speech-like energy.
  function vadFrame(samples, threshold) {
    if (!samples || !samples.length) return false;
    var sum = 0;
    for (var i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / samples.length) > (threshold || 0.015);
  }
  async function enable(onStatus) {
    if (state.status === 'ready') return state;
    if (state.loading) return state.loading;
    state.loading = (async function () {
      try {
        state.status = 'loading';
        if (onStatus) onStatus('Downloading sherpa-onnx voice engine…');
        window.Module = window.Module || {};
        window.Module.locateFile = function (path) { return CDN + path; };
        await loadScript(CDN + 'sherpa-onnx-wasm-nodejs.js');
        await loadScript(CDN + 'sherpa-onnx-asr.js');
        var Module = window.Module;
        if (!Module || !Module.FS) throw new Error('sherpa-onnx WASM did not initialise on this browser');
        var total = 0;
        for (var key of Object.keys(MODEL_FILES)) {
          if (onStatus) onStatus('Downloading voice model ' + key + '…');
          total += await fetchToFs(Module, MODEL_BASE + MODEL_FILES[key], MODEL_FILES[key], null);
        }
        if (typeof window.createOnlineRecognizer !== 'function') {
          throw new Error('sherpa-onnx recognizer API not exposed by this WASM build');
        }
        state.recognizer = window.createOnlineRecognizer(Module, {
          modelConfig: {
            transducer: { encoder: MODEL_FILES.encoder, decoder: MODEL_FILES.decoder, joiner: MODEL_FILES.joiner },
            tokens: MODEL_FILES.tokens, numThreads: 1, provider: 'cpu', debug: 0
          },
          featConfig: { sampleRate: 16000, featureDim: 80 },
          decodingMethod: 'greedy_search', maxActivePaths: 4,
          enableEndpoint: 1, rule1MinTrailingSilence: 2.4, rule2MinTrailingSilence: 1.2, rule3MinUtteranceLength: 20
        });
        state.module = Module;
        state.status = 'ready';
        state.error = '';
        try { localStorage.setItem('memo-sherpa-voice', 'on'); } catch (e) {}
        if (onStatus) onStatus('sherpa-onnx voice ready on-device (' + Math.round(total / 1048576) + ' MB model).');
        return state;
      } catch (err) {
        state.status = 'error';
        state.error = err && err.message ? err.message : String(err);
        if (onStatus) onStatus('sherpa voice could not load here — Groq/Gemini/browser voice still works. ' + state.error);
        throw err;
      } finally { state.loading = null; }
    })();
    return state.loading;
  }
  // Transcribe 16kHz mono Float32 samples on-device. Throws if not ready,
  // so the caller falls back to Groq/Gemini.
  function transcribeSamples(samples) {
    if (state.status !== 'ready' || !state.recognizer) throw new Error('sherpa voice not enabled');
    var stream = state.recognizer.createStream();
    stream.acceptWaveform(16000, samples);
    stream.inputFinished();
    while (state.recognizer.isReady(stream)) state.recognizer.decode(stream);
    var result = state.recognizer.getResult(stream);
    if (stream.free) stream.free();
    return (result && result.text ? result.text : '').trim();
  }
  function speak(text) {
    // Browser TTS now; sherpa TTS model is a separate large download and
    // is not forced on the phone. Barge-in: caller stops via speechSynthesis.cancel().
    if (!('speechSynthesis' in window)) return false;
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(String(text || '').slice(0, 1200));
    u.rate = 1.02;
    speechSynthesis.speak(u);
    return true;
  }
  window.MemoSherpaVoice = {
    enable: enable,
    transcribeSamples: transcribeSamples,
    vadFrame: vadFrame,
    speak: speak,
    status: function () { return { status: state.status, error: state.error }; },
    config: { cdn: CDN, modelBase: MODEL_BASE, modelFiles: MODEL_FILES }
  };
})();
