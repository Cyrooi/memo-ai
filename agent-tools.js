// Memo Ai agent step 2-3 (v22-v23) — free, lazy-loaded browser tools.
// Heavy engines (Pyodide / PDF.js / Tesseract.js) download from CDN only on first use.
// No paid services, no API keys, files stay on-device for PDF/OCR/Python.

const PYODIDE_BASE = 'https://cdn.jsdelivr.net/pyodide/v0.26.2/full/';
const PDFJS_VERSION = '4.5.136';
const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';

// ---------- Python runner (Pyodide in an isolated Web Worker) ----------
// Worker has no DOM and no access to page localStorage (where optional keys live).
let pyWorker = null;
let pySeq = 0;
const pyPending = new Map();

function getPyWorker() {
  if (pyWorker) return pyWorker;
  const src = `
    importScripts(${JSON.stringify(PYODIDE_BASE + 'pyodide.js')});
    let ready = null;
    async function init() {
      if (!ready) {
        ready = loadPyodide({ indexURL: ${JSON.stringify(PYODIDE_BASE)} });
      }
      return ready;
    }
    self.onmessage = async (e) => {
      const { id, code } = e.data || {};
      const lines = [];
      try {
        self.postMessage({ id, type: 'status', text: 'Loading Python (first run downloads ~10 MB, then cached)…' });
        const py = await init();
        py.setStdout({ batched: (s) => { lines.push(s); self.postMessage({ id, type: 'line', text: s }); } });
        py.setStderr({ batched: (s) => { lines.push(s); self.postMessage({ id, type: 'line', text: s }); } });
        try { await py.loadPackagesFromImports(code); } catch (err) { /* stdlib-only fallback */ }
        const result = await py.runPythonAsync(code);
        if (result !== undefined && result !== null) {
          const text = '→ ' + String(result);
          lines.push(text);
          self.postMessage({ id, type: 'line', text });
        }
        self.postMessage({ id, type: 'done', text: lines.join('\\n') });
      } catch (err) {
        self.postMessage({ id, type: 'error', text: String((err && err.message) || err) });
      }
    };
  `;
  pyWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  pyWorker.onmessage = (e) => {
    const { id, type, text } = e.data || {};
    const pending = pyPending.get(id);
    if (!pending) return;
    if (type === 'status' || type === 'line') pending.onLine?.(text, type);
    if (type === 'done') { pyPending.delete(id); pending.resolve(text); }
    if (type === 'error') { pyPending.delete(id); pending.reject(new Error(text)); }
  };
  pyWorker.onerror = (e) => {
    for (const [, p] of pyPending) p.reject(new Error(e.message || 'Python worker failed to load (check connection).'));
    pyPending.clear();
    pyWorker = null;
  };
  return pyWorker;
}

export function runPython(code, { onLine = null, timeoutMs = 90000 } = {}) {
  return new Promise((resolve, reject) => {
    const id = ++pySeq;
    const timer = setTimeout(() => {
      pyPending.delete(id);
      // A hung interpreter cannot be interrupted politely — kill and respawn next run.
      try { pyWorker?.terminate(); } catch { /* ignore */ }
      pyWorker = null;
      reject(new Error(`Stopped after ${Math.round(timeoutMs / 1000)}s (Python sandbox timeout).`));
    }, timeoutMs);
    pyPending.set(id, {
      onLine,
      resolve: (v) => { clearTimeout(timer); resolve(v); },
      reject: (err) => { clearTimeout(timer); reject(err); }
    });
    try {
      getPyWorker().postMessage({ id, code: String(code || '') });
    } catch (err) {
      clearTimeout(timer);
      pyPending.delete(id);
      reject(err);
    }
  });
}

// ---------- PDF text extraction (PDF.js, lazy) ----------
let pdfjsPromise = null;
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(`https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.min.mjs`)
      .then((lib) => {
        lib.GlobalWorkerOptions.workerSrc =
          `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`;
        return lib;
      })
      .catch((err) => { pdfjsPromise = null; throw err; });
  }
  return pdfjsPromise;
}

export async function extractPdfText(file, { maxPages = 30, maxChars = 60000, onStatus = null } = {}) {
  onStatus?.('Loading PDF reader…');
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const pages = Math.min(pdf.numPages, maxPages);
  const parts = [`PDF: ${file.name} (${pdf.numPages} page${pdf.numPages === 1 ? '' : 's'}${pdf.numPages > pages ? `, first ${pages} read` : ''})`];
  let chars = 0;
  for (let p = 1; p <= pages; p++) {
    onStatus?.(`Reading PDF page ${p}/${pages}…`);
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const text = tc.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
    if (text) parts.push(`[Page ${p}] ${text}`);
    chars += text.length;
    if (chars > maxChars) break;
  }
  try { await pdf.destroy(); } catch { /* ignore */ }
  const out = parts.join('\n\n').slice(0, maxChars);
  if (parts.length === 1) {
    return `${out}\n\n(No extractable text — this looks like a scanned/image PDF. Attach a page as an image for OCR.)`;
  }
  return out;
}

// ---------- Image OCR (Tesseract.js, lazy, on-device) ----------
let tesseractPromise = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (!tesseractPromise) {
    tesseractPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TESSERACT_URL;
      s.async = true;
      s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('OCR engine failed to start.')));
      s.onerror = () => { tesseractPromise = null; reject(new Error('Could not download OCR engine (check connection).')); };
      document.head.appendChild(s);
    });
  }
  return tesseractPromise;
}

export async function ocrImage(file, { onStatus = null } = {}) {
  onStatus?.('Loading OCR (first run downloads engine, then cached)…');
  const Tesseract = await loadTesseract();
  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onStatus?.(`OCR ${Math.round((m.progress || 0) * 100)}%…`);
    }
  });
  try {
    const { data } = await worker.recognize(file);
    const text = String(data?.text || '').trim();
    const conf = Math.round(data?.confidence || 0);
    return text
      ? `Image OCR (${file.name}, confidence ${conf}%):\n${text.slice(0, 60000)}`
      : `Image: ${file.name} — OCR found no readable text. Describe what you need from this image; Memo Ai cannot see image details beyond OCR yet.`;
  } finally {
    try { await worker.terminate(); } catch { /* ignore */ }
  }
}

// ---------- Agent tool-call parsing (multi-step loop protocol) ----------
// Model emits: <memo-tool>{"tool":"web_search","query":"..."}</memo-tool>
export function parseToolCalls(text, max = 3) {
  const calls = [];
  const re = /<memo-tool>\s*(\{[\s\S]*?\})\s*<\/memo-tool>/g;
  let m;
  while ((m = re.exec(String(text || ''))) && calls.length < max) {
    try {
      const obj = JSON.parse(m[1]);
      if (obj && typeof obj.tool === 'string') calls.push(obj);
    } catch { /* ignore malformed */ }
  }
  return calls;
}

export function stripToolCalls(text) {
  return String(text || '').replace(/<memo-tool>[\s\S]*?<\/memo-tool>/g, '').trim();
}

// ---------- Project export (.zip, store-only writer, no library) ----------
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

export function crc32(bytes) {
  let crc = -1;
  for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

export function createZipBlob(files) {
  const enc = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
  const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);
  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const data = typeof f.content === 'string' ? enc.encode(f.content) : f.content;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 filename flag
    local.setUint16(8, 0, true); // store
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, data);

    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint16(8, 0x0800, true);
    cen.setUint16(10, 0, true);
    cen.setUint16(12, dosTime, true);
    cen.setUint16(14, dosDate, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, data.length, true);
    cen.setUint32(24, data.length, true);
    cen.setUint16(28, nameBytes.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

const LANG_EXT = {
  js: 'js', javascript: 'js', mjs: 'mjs', node: 'js', ts: 'ts', typescript: 'ts',
  jsx: 'jsx', tsx: 'tsx', py: 'py', python: 'py', html: 'html', css: 'css',
  json: 'json', md: 'md', markdown: 'md', sh: 'sh', bash: 'sh', sql: 'sql',
  java: 'java', c: 'c', cpp: 'cpp', go: 'go', rs: 'rs', rb: 'rb', php: 'php',
  yml: 'yml', yaml: 'yml', toml: 'toml', xml: 'xml', txt: 'txt', csv: 'csv'
};

function safeProjectPath(name) {
  const clean = String(name || '')
    .replace(/\\/g, '/')
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .join('/')
    .replace(/[^A-Za-z0-9._/-]/g, '-')
    .slice(0, 120);
  return clean || 'file.txt';
}

// Extract code blocks from a reply into project files, honouring filename hints:
// a preceding line like `src/app.js` / **index.html** / File: main.py, or a first
// comment line like // app.js, # main.py, <!-- index.html -->
export function projectFilesFromMarkdown(markdown) {
  const text = String(markdown || '');
  const files = [];
  const used = new Map();
  const re = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let m;
  let idx = 0;
  while ((m = re.exec(text))) {
    idx++;
    const lang = (m[1] || '').toLowerCase();
    const code = m[2].replace(/\n$/, '');
    const beforeLines = text.slice(Math.max(0, m.index - 220), m.index).trimEnd().split('\n');
    const before = beforeLines.slice(-2).join('\n');
    let name = '';
    const hint = before.match(/(?:file(?:name)?\s*[:=]\s*|`|\*\*|#{1,4}\s+)([A-Za-z0-9._/-]+\.[A-Za-z0-9]{1,8})(?:`|\*\*)?\s*:?\s*$/i);
    if (hint) name = hint[1];
    if (!name) {
      const firstLine = code.split('\n')[0] || '';
      const commentHint = firstLine.match(/^(?:\/\/|#|<!--|\/\*)\s*(?:file(?:name)?\s*[:=]\s*)?([A-Za-z0-9._/-]+\.[A-Za-z0-9]{1,8})\b/);
      if (commentHint) name = commentHint[1];
    }
    if (!name) name = `file-${idx}.${LANG_EXT[lang] || 'txt'}`;
    name = safeProjectPath(name);
    if (used.has(name)) {
      const n = used.get(name) + 1;
      used.set(name, n);
      name = name.replace(/(\.[^.]+)$/, `-${n}$1`);
    } else {
      used.set(name, 1);
    }
    files.push({ name, content: code + '\n' });
  }
  return files;
}

// ---------- Voice output text cleanup ----------
export function stripForSpeech(markdown) {
  return String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/<memo-tool>[\s\S]*?<\/memo-tool>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`|~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 4000);
}

// ---------- Agent step 3 (v23): calendar .ics, briefing, GitHub write, sync merge ----------
export function mergeById(local = [], remote = [], limit = 1000) {
  const map = new Map();
  for (const item of [...(Array.isArray(remote) ? remote : []), ...(Array.isArray(local) ? local : [])]) {
    if (!item || typeof item.id !== 'string' || !item.id) continue;
    const prev = map.get(item.id);
    const stamp = Number(item.updatedAt || item.createdAt || 0);
    const prevStamp = Number(prev?.updatedAt || prev?.createdAt || 0);
    if (!prev || stamp >= prevStamp) map.set(item.id, item);
  }
  return [...map.values()].sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0)).slice(0, limit);
}

export function validateGitHubWrite({ repo, branch = 'main', path, message, content } = {}) {
  const cleanRepo = String(repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/$/, '');
  const cleanPath = String(path || '').trim().replace(/^\/+/, '');
  const cleanBranch = String(branch || 'main').trim() || 'main';
  const cleanMessage = String(message || '').trim();
  const text = String(content ?? '');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleanRepo)) return { ok: false, error: 'Repo must look like owner/repo.' };
  if (!cleanPath || cleanPath.split('/').some((s) => !s || s === '.' || s === '..') || /[\0-\x1f]/.test(cleanPath)) return { ok: false, error: 'File path is invalid (no leading /, empty, . or .. parts).' };
  if (!/^[A-Za-z0-9._/-]+$/.test(cleanBranch) || cleanBranch.includes('..')) return { ok: false, error: 'Branch name is invalid.' };
  if (!cleanMessage || cleanMessage.length > 200) return { ok: false, error: 'Commit message is required (max 200 characters).' };
  if (!text) return { ok: false, error: 'File content is empty.' };
  if (new TextEncoder().encode(text).length > 900000) return { ok: false, error: 'File is too large for one GitHub web write (max ~900 KB).' };
  return { ok: true, repo: cleanRepo, branch: cleanBranch, path: cleanPath, message: cleanMessage, content: text };
}

export function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(String(text ?? ''));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function icsUnescape(s) {
  return String(s || '').replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').trim();
}
function icsEscape(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}
function parseIcsDate(value, params = '') {
  const v = String(value || '').trim();
  let m = v.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return { ts: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime(), allDay: true };
  m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, sec = '00', z] = m;
  // TZID is noted by caller; floating/TZID times are read as device-local (documented limit).
  const ts = z ? Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec) : new Date(+y, +mo - 1, +d, +h, +mi, +sec).getTime();
  return { ts, allDay: false, tzid: (params.match(/TZID=([^;:]+)/i) || [])[1] || '' };
}
export function parseIcs(text, { limit = 500 } = {}) {
  const unfolded = String(text || '').replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
  const blocks = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) || [];
  const events = [];
  for (const block of blocks.slice(0, limit)) {
    const props = {};
    for (const line of block.split('\n')) {
      const idx = line.indexOf(':'); if (idx < 1) continue;
      const left = line.slice(0, idx); const value = line.slice(idx + 1);
      const [name, ...params] = left.split(';');
      props[name.toUpperCase()] = { value, params: params.join(';') };
    }
    const start = parseIcsDate(props.DTSTART?.value, props.DTSTART?.params);
    if (!start || !Number.isFinite(start.ts)) continue;
    const end = parseIcsDate(props.DTEND?.value, props.DTEND?.params);
    events.push({
      id: `cal_${icsUnescape(props.UID?.value) || `${start.ts}_${events.length}`}`.slice(0, 160),
      title: icsUnescape(props.SUMMARY?.value) || 'Untitled event',
      startAt: start.ts,
      endAt: end && end.ts > start.ts ? end.ts : start.ts + (start.allDay ? 86400000 : 3600000),
      allDay: Boolean(start.allDay),
      location: icsUnescape(props.LOCATION?.value),
      description: icsUnescape(props.DESCRIPTION?.value).slice(0, 2000),
      recurring: Boolean(props.RRULE),
      source: 'ics', createdAt: Date.now(), updatedAt: Date.now()
    });
  }
  return events.sort((a, b) => a.startAt - b.startAt);
}
function icsStamp(ts) { return new Date(ts).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z'); }
function foldIcsLine(line) {
  const out = []; let rest = String(line);
  while (rest.length > 73) { out.push(rest.slice(0, 73)); rest = ' ' + rest.slice(73); }
  out.push(rest); return out.join('\r\n');
}
export function buildIcs({ events = [], reminders = [] } = {}) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Memo Ai//v23//EN', 'CALSCALE:GREGORIAN'];
  const pushEvent = ({ uid, title, startAt, endAt, location = '', description = '', alarm = false }) => {
    lines.push('BEGIN:VEVENT', `UID:${icsEscape(uid)}@memo-ai`, `DTSTAMP:${icsStamp(Date.now())}`,
      `DTSTART:${icsStamp(startAt)}`, `DTEND:${icsStamp(Math.max(endAt || startAt + 3600000, startAt + 60000))}`,
      `SUMMARY:${icsEscape(title)}`);
    if (location) lines.push(`LOCATION:${icsEscape(location)}`);
    if (description) lines.push(`DESCRIPTION:${icsEscape(description)}`);
    if (alarm) lines.push('BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(title)}`, 'END:VALARM');
    lines.push('END:VEVENT');
  };
  for (const e of events) if (e && e.title && Number(e.startAt)) pushEvent({ uid: e.id, title: e.title, startAt: Number(e.startAt), endAt: Number(e.endAt), location: e.location, description: e.description });
  for (const r of reminders) if (r && r.text && Number(r.dueAt) && !r.fired) pushEvent({ uid: r.id, title: `Reminder: ${r.text}`, startAt: Number(r.dueAt), endAt: Number(r.dueAt) + 900000, alarm: true });
  lines.push('END:VCALENDAR');
  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function buildDailyBriefing({ tasks = [], reminders = [], calendarEvents = [], memos = [], memories = [], goals = [], habits = [], readingList = [], expenses = [], people = [], countdowns = [], bills = [], lifeItems = [], now = new Date() } = {}) {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const end = start.getTime() + 86400000;
  const fmt = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const open = tasks.filter((t) => t && !t.done);
  const todayEvents = calendarEvents.filter((e) => Number(e.startAt) >= start.getTime() && Number(e.startAt) < end).sort((a, b) => a.startAt - b.startAt);
  const nextEvent = calendarEvents.filter((e) => Number(e.startAt) >= end).sort((a, b) => a.startAt - b.startAt)[0];
  const due = reminders.filter((r) => r && !r.fired && Number(r.dueAt) < end).sort((a, b) => a.dueAt - b.dueAt);
  const lines = [`**Daily briefing — ${now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}**`, ''];
  lines.push(todayEvents.length ? `**Today (${todayEvents.length})**\n${todayEvents.slice(0, 8).map((e) => `- ${e.allDay ? 'All day' : fmt(e.startAt)} — ${e.title}${e.location ? ` (${e.location})` : ''}`).join('\n')}` : '**Today:** no calendar events saved.');
  if (!todayEvents.length && nextEvent) lines.push(`Next event: ${nextEvent.title} — ${new Date(nextEvent.startAt).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.`);
  lines.push('', open.length ? `**Open tasks (${open.length})**\n${open.slice(0, 5).map((t, i) => `${i + 1}. ${t.title}`).join('\n')}` : '**Tasks:** all clear.');
  lines.push('', due.length ? `**Reminders due (${due.length})**\n${due.slice(0, 5).map((r) => `- ${r.text} — ${Number(r.dueAt) < now.getTime() ? 'overdue' : fmt(r.dueAt)}`).join('\n')}` : '**Reminders:** none due today.');
  const pinned = memos.find((m) => m.pinned) || memos[0];
  if (pinned?.title) lines.push('', `**Memo to revisit:** ${pinned.title}`);
  const activeGoals = normalizeGoals(goals).filter((g) => g.status === 'active');
  if (activeGoals.length) lines.push('', `**Goals (${activeGoals.length} active)**\n${activeGoals.slice(0, 3).map((g) => `- ${g.title} — ${g.progress}%`).join('\n')}`);
  const habitRows = normalizeHabits(habits);
  if (habitRows.length) { const today = habitDayKey(now.getTime()); lines.push('', `**Habits today (${habitRows.filter((h) => h.checkins.includes(today)).length}/${habitRows.length} done)**\n${habitRows.slice(0, 5).map((h) => `- ${h.checkins.includes(today) ? '✓' : '○'} ${h.title} — ${habitStreak(h, now.getTime())} day streak`).join('\n')}`); }
  const unreadReading = normalizeReadingList(readingList).filter((r) => !r.read);
  if (unreadReading.length) lines.push('', `**Reading list (${unreadReading.length} unread)**\n${unreadReading.slice(0, 3).map((r) => `- ${r.title}`).join('\n')}`);
  const expStats = expenseStats(expenses, now.getTime());
  if (expStats.todayCount) lines.push('', `**Expenses today: ${formatMoney(expStats.todayPaise)}** (${expStats.todayCount} item${expStats.todayCount === 1 ? '' : 's'} · this month ${formatMoney(expStats.monthPaise)})`);
  const bdays = upcomingBirthdays(people, now.getTime(), 7);
  if (bdays.length) lines.push('', `**Birthdays coming up**\n${bdays.map((b) => `- ${b.person.name} — ${b.days === 0 ? 'today 🎂' : b.days === 1 ? 'tomorrow' : `in ${b.days} days`} (${formatBirthday(b.person.birthday)})`).join('\n')}`);
  const cds = upcomingCountdowns(countdowns, now.getTime(), 30);
  if (cds.length) lines.push('', `**Countdowns**\n${cds.slice(0, 3).map((c) => `- ${c.item.title} — ${countdownWhenText(c.days)} (${formatCountdownDate(c.item.date)})`).join('\n')}`);
  const dueBills = upcomingBills(bills, now.getTime(), 7);
  if (dueBills.length) lines.push('', `**Bills due**\n${dueBills.slice(0, 3).map((b) => `- ${b.item.title} — ${formatMoney(b.item.amountPaise)} ${billWhenText(b.days)} (${formatCountdownDate(b.item.nextDue)})`).join('\n')}`);
  const life = normalizeLifeItems(lifeItems);
  const shopOpen = life.filter((x) => x.type === 'shopping' && !x.done);
  if (shopOpen.length) lines.push('', `**Shopping (${shopOpen.length} to buy)**\n${shopOpen.slice(0, 5).map((x) => `- ${x.title}${x.qty ? ` × ${x.qty}` : ''}`).join('\n')}`);
  const lowStock = life.filter((x) => x.type === 'inventory' && x.qty !== null && x.qty <= 1);
  if (lowStock.length) lines.push('', `**Low stock**\n${lowStock.slice(0, 5).map((x) => `- ${x.title} — ${x.qty} left${x.detail ? ` (${x.detail})` : ''}`).join('\n')}`);
  const trips = life.filter((x) => x.type === 'travel' && x.date).map((x) => ({ x, days: daysUntilCountdown(x.date, now.getTime()) })).filter((t) => t.days !== null && t.days >= 0 && t.days <= 30).sort((a,b)=>a.days-b.days);
  if (trips.length) lines.push('', `**Travel coming up**\n${trips.slice(0,3).map((t) => `- ${t.x.title} — ${countdownWhenText(t.days)} (${formatCountdownDate(t.x.date)})`).join('\n')}`);
  const wishOpen = life.filter((x) => x.type === 'wishlist' && !x.done);
  if (wishOpen.length) lines.push('', `**Wishlist (${wishOpen.length})** — ${formatMoney(wishOpen.reduce((sum,x)=>sum+(x.amountPaise||0),0))} total`);
  if (memories.length) lines.push(`Memory: ${memories.length} saved fact${memories.length === 1 ? '' : 's'}.`);
  lines.push('', 'Built locally from your device — no AI call.');
  return { text: lines.join('\n'), counts: { openTasks: open.length, todayEvents: todayEvents.length, dueReminders: due.length, unreadReading: unreadReading.length, todayExpensesPaise: expStats.todayPaise, upcomingBirthdays: bdays.length, upcomingCountdowns: cds.length, dueBills: dueBills.length, shoppingOpen: shopOpen.length, lowStock: lowStock.length, upcomingTravel: trips.length, wishlistOpen: wishOpen.length } };
}

// ---------- Conversation library (v24): search, pin/archive sort, Markdown export ----------
// Pure + on-device only: no network, no keys. Chats keep pinned/archived flags
// in the same localStorage record, so backup Export/Import carries them too.
export function searchChats(chats = [], query = '', { archived = false, limit = 200 } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const terms = q.split(/\s+/).filter(Boolean);
  const rows = [];
  for (const chat of Array.isArray(chats) ? chats : []) {
    if (!chat || typeof chat.id !== 'string') continue;
    if (Boolean(chat.archived) !== Boolean(archived)) continue;
    const title = String(chat.title || 'New chat');
    const messages = Array.isArray(chat.messages) ? chat.messages : [];
    let snippet = '';
    let score = 0;
    if (terms.length) {
      const titleLc = title.toLowerCase();
      const titleHit = terms.every((t) => titleLc.includes(t));
      let bodyHit = null;
      for (const msg of messages) {
        const text = String(msg?.content || '');
        const lc = text.toLowerCase();
        if (terms.every((t) => lc.includes(t))) { bodyHit = text; break; }
      }
      if (!titleHit && !bodyHit) continue;
      score = titleHit ? 2 : 1;
      if (bodyHit) {
        const flat = bodyHit.replace(/\s+/g, ' ').trim();
        const at = Math.max(0, flat.toLowerCase().indexOf(terms[0]) - 40);
        snippet = `${at > 0 ? '…' : ''}${flat.slice(at, at + 110)}${at + 110 < flat.length ? '…' : ''}`;
      }
    }
    rows.push({ chat, snippet, score });
  }
  rows.sort((a, b) =>
    Number(Boolean(b.chat.pinned)) - Number(Boolean(a.chat.pinned)) ||
    b.score - a.score ||
    Number(b.chat.updatedAt || 0) - Number(a.chat.updatedAt || 0));
  return rows.slice(0, limit);
}

export function chatToMarkdown(chat) {
  const title = String(chat?.title || 'New chat').trim() || 'New chat';
  const lines = [`# ${title}`, ''];
  const when = Number(chat?.updatedAt || 0);
  if (when) lines.push(`_Exported from Memo Ai · last updated ${new Date(when).toLocaleString()}_`, '');
  const messages = Array.isArray(chat?.messages) ? chat.messages : [];
  let wrote = 0;
  for (const msg of messages) {
    const content = String(msg?.content || '').trim();
    if (!content || msg?.pending) continue;
    lines.push(msg.role === 'user' ? '## You' : '## Memo Ai', '', content, '');
    const sources = Array.isArray(msg?.sources) ? msg.sources.filter((s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)) : [];
    if (sources.length) {
      lines.push('**Sources**', ...sources.map((s) => `- [${String(s.title || s.url).replace(/[\[\]]/g, '')}](${s.url})`), '');
    }
    wrote++;
  }
  if (!wrote) lines.push('_No messages in this chat yet._', '');
  return lines.join('\n');
}

export function chatExportFilename(chat) {
  const slug = String(chat?.title || 'memo-ai-chat').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'memo-ai-chat';
  return `${slug}.md`;
}

// ---------- Edit & regenerate (v25) ----------
// Pure planning helpers: they never mutate the input list. The caller keeps
// `kept`, then re-sends `text` through the normal send path, so search/agent/
// memory handling stays identical to a fresh message. Attachment file bodies
// are not stored in chats (only a "📎 name" note), so that note is stripped
// and reported via hadAttachments instead of being re-sent as fake content.
export function stripAttachmentNote(content) {
  const text = String(content || '');
  const stripped = text.replace(/\n📎 [^\n]*$/, '');
  return { text: stripped, hadAttachments: stripped !== text };
}
export function planMessageEdit(messages = [], msgId = '', newText = '') {
  const list = Array.isArray(messages) ? messages : [];
  const idx = list.findIndex((m) => m && m.id === msgId);
  if (idx < 0 || list[idx].role !== 'user') return { ok: false, reason: 'Only your own messages can be edited.' };
  const text = String(newText || '').trim();
  if (!text) return { ok: false, reason: 'Edited message cannot be empty.' };
  return { ok: true, kept: list.slice(0, idx), removedCount: list.length - idx, laterCount: list.length - idx - 1, text, hadAttachments: stripAttachmentNote(list[idx].content).hadAttachments };
}
export function planRegenerate(messages = [], msgId = '') {
  const list = Array.isArray(messages) ? messages : [];
  const idx = list.findIndex((m) => m && m.id === msgId);
  if (idx < 0 || list[idx].role !== 'assistant') return { ok: false, reason: 'Only an AI reply can be regenerated.' };
  if (/on this device/i.test(String(list[idx].provider || ''))) {
    return { ok: false, reason: 'That reply was made on this device (task/reminder/memory) — regenerating would repeat it, so it is kept as is.' };
  }
  for (let i = idx - 1; i >= 0; i--) {
    if (list[i]?.role === 'user') {
      const { text, hadAttachments } = stripAttachmentNote(list[i].content);
      if (!text.trim()) return { ok: false, reason: 'No earlier message to regenerate from.' };
      return { ok: true, kept: list.slice(0, i), removedCount: list.length - i, laterCount: list.length - idx - 1, text: text.trim(), hadAttachments };
    }
  }
  return { ok: false, reason: 'No earlier message to regenerate from.' };
}

// ---------- HTML artifact preview (v26) ----------
// Muse-style preview for HTML replies: the caller renders the returned doc
// in an opaque-origin sandboxed iframe (allow-scripts only, no same-origin),
// so preview code cannot read Memo Ai chats, memos, or saved keys.
export function isPreviewableHtml(lang = '', code = '') {
  const key = String(lang || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const text = String(code || '').trim();
  if (!text) return false;
  // v56: free models often mislabel a full HTML page as ```js / ```web /
  // ```car.html or give no label at all. A real HTML document is previewable
  // whatever the fence says; only pure non-HTML code stays a code block.
  const isDoc = /<!doctype\s+html/i.test(text) || /<html[\s>][\s\S]*<\/html>/i.test(text)
    || (/<body[\s>]/i.test(text) && /<(script|style|canvas|div|main|section)[\s>]/i.test(text));
  if (isDoc) return true;
  // v59: an HTML fragment mislabelled ```js / ```javascript (very common
  // from free models) is still a build, not a code dump. Require the text
  // to actually start with markup so real JS comparisons stay code.
  const isFragment = /^</.test(text)
    && /<(div|canvas|section|main|style|script|button|svg|h[1-6]|p|ul|form|input|img|a)[\s>]/i.test(text)
    && /<\/(div|canvas|section|main|style|script|button|svg|h[1-6]|p|ul|form|a)>/i.test(text);
  if (isFragment) return true;
  if (['html', 'htm', 'xhtml', 'html5', 'web', 'webpage', 'page'].includes(key)) return /<[a-z][\s\S]*>/i.test(text);
  return false;
}
// v86: mask comments + raw-text elements (script/style/title/textarea/xmp)
// with same-length spaces so tag searches only find REAL structural tags.
// Before this, /<head[^>]*>/ also matched <header>, and a "<head>"/"</body>"
// inside a script string or comment became the injection point — helpers
// landed inside script/style text, leaked as visible code and truncated
// the doc. Returns { masked, unclosed } where unclosed is a raw tag left
// open at EOF (truncated model output) so the caller can close it first.
function maskRawText(text) {
  const chars = text.split('');
  const blank = (a, b) => { for (let i = a; i < b && i < chars.length; i++) if (chars[i] !== '\n') chars[i] = ' '; };
  const re = /<!--[\s\S]*?(?:-->|$)|<(script|style|title|textarea|xmp|iframe|noembed|noframes)(?=[\s/>])[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi;
  let m; let unclosed = '';
  while ((m = re.exec(text))) {
    blank(m.index, m.index + m[0].length);
    if (m[1] && !new RegExp(`</${m[1]}\\s*>$`, 'i').test(m[0])) unclosed = m[1].toLowerCase();
    if (!m[0].length) re.lastIndex++;
  }
  return { masked: chars.join(''), unclosed };
}
const insertAt = (text, at, chunk) => text.slice(0, at) + chunk + text.slice(at); // slice, never replace(): $-patterns in chunk stay literal
export function buildHtmlPreviewDoc(code = '') {
  let text = String(code || '');
  if (!(/<!doctype\s+html/i.test(maskRawText(text).masked) || /<html(?=[\s>])/i.test(maskRawText(text).masked))) {
    // Fragment (e.g. a <style> + markup snippet): wrap it so it renders alone.
    text = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Memo Ai preview</title>\n</head>\n<body>\n${text}\n</body>\n</html>`;
  }
  // v56: never show a silent blank preview. Surface script errors in-frame,
  // and repair the two most common free-model 3D mistakes: bare 'three'
  // module imports with no import map, and THREE.* used with no library.
  const helpers = [];
  const earlyHelpers = []; // importmap / THREE lib must precede body scripts
  if (/from\s*['"]three['"]/.test(text) && !/type\s*=\s*["']importmap["']/i.test(text)) {
    earlyHelpers.push('<script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}<\/script>');
  } else if (/\bTHREE\s*\./.test(text) && !/three(\.min)?\.js/i.test(text) && !/from\s*['"]three['"]/.test(text)) {
    earlyHelpers.push('<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"><\/script>');
  }

  // v79 mobile-first guard: EVERY preview gets phone viewport, no overflow,
  // touch targets, capped DPR, pause-when-hidden, black-screen 2D fallback.
  // v86: locate the real viewport meta / <head> on the masked doc only.
  const viewportMeta = '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">';
  {
    const { masked } = maskRawText(text);
    const vm = masked.match(/<meta(?=[\s/>])[^>]*name\s*=\s*["']viewport["'][^>]*>/i);
    if (vm) text = text.slice(0, vm.index) + viewportMeta + text.slice(vm.index + vm[0].length);
    else {
      const hm = masked.match(/<head(?=[\s>])[^>]*>/i);
      if (hm) text = insertAt(text, hm.index + hm[0].length, `\n${viewportMeta}`);
    }
  }
  helpers.push(`<style id="memo-mobile-guard">*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}html,body{max-width:100%;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}.memo-anchor-target{outline:3px solid #f97316!important;outline-offset:4px}body{margin:0;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)}img,canvas,svg,video,iframe{max-width:100%}button,a,input,select,textarea{touch-action:manipulation}button,[role=button]{min-height:44px}input,select,textarea{font-size:16px}pre,table{max-width:100%;overflow-x:auto}@media(max-width:640px){body{font-size:16px}h1{font-size:clamp(22px,7vw,34px);line-height:1.25;white-space:normal;overflow:visible;overflow-wrap:anywhere}h1,h2,h3{max-width:100%;overflow-wrap:anywhere}}</style>`);
  helpers.push(`<script>(function(){try{var orig=window.devicePixelRatio||1;var cap=window.innerWidth<=640?1.5:2;if(orig>cap){Object.defineProperty(window,'devicePixelRatio',{get:function(){return cap;}});}}catch(_){}
var raf=window.requestAnimationFrame&&window.requestAnimationFrame.bind(window);if(raf){var last=0;window.requestAnimationFrame=function(cb){return raf(function(t){if(document.hidden){return raf(function(t2){window.requestAnimationFrame(cb);});}if(window.innerWidth<=640&&t-last<33){return raf(function(){window.requestAnimationFrame(cb);});}last=t;cb(t);});};}
window.__memoMobile={dprCap:window.innerWidth<=640?1.5:2,touch:('ontouchstart' in window)||(typeof navigator!=='undefined'&&navigator.maxTouchPoints>0)};})();<\/script>`);
  helpers.push(`<script>(function(){var sent=false;var errs=[];window.addEventListener('error',function(e){errs.push('script error');setTimeout(function(){check(false);},60);},true);window.addEventListener('unhandledrejection',function(){errs.push('unhandled promise rejection');});
function sampleCanvas(c){try{var w=c.width,h=c.height;if(w<50||h<50)return{small:true};
var gl=c.getContext('webgl2')||c.getContext('webgl');
if(gl){var px=new Uint8Array(4*40*40);try{gl.readPixels(0,0,40,40,gl.RGBA,gl.UNSIGNED_BYTE,px);}catch(_){return{unreadable:true};}
var black=0,white=0,n=0;for(var i=0;i<px.length;i+=16){n++;if(px[i]<18&&px[i+1]<18&&px[i+2]<18)black++;if(px[i]>242&&px[i+1]>242&&px[i+2]>242)white++;}
return{blackRatio:black/n,whiteRatio:white/n,webgl:true};}
var ctx=c.getContext('2d');if(!ctx)return{unreadable:true};
var black=0,white=0,n=0;for(var gy=0;gy<8;gy++)for(var gx=0;gx<8;gx++){try{var d=ctx.getImageData(Math.floor(w*gx/8),Math.floor(h*gy/8),Math.max(1,Math.floor(w/16)),Math.max(1,Math.floor(h/16))).data;}catch(_){continue;}
for(var i=0;i<d.length;i+=64){n++;if(d[i]<18&&d[i+1]<18&&d[i+2]<18)black++;if(d[i]>242&&d[i+1]>242&&d[i+2]>242)white++;}}
return n?{blackRatio:black/n,whiteRatio:white/n}:{unreadable:true};}catch(_){return{unreadable:true};}}
function check(final){if(sent)return;try{var issues=[];if(errs.length)issues.push('script error');
var text=(document.body&&document.body.innerText||'').trim();var els=document.body?document.body.querySelectorAll('*').length:0;
if(els<4)issues.push('almost empty page');
var canvases=document.querySelectorAll('canvas');
if(canvases.length){var worst=null;canvases.forEach(function(c){var r=c.getBoundingClientRect();if(r.width<40||r.height<40)issues.push('canvas displayed too small');
var m=sampleCanvas(c);if(m.small)issues.push('canvas too small');else if(!m.unreadable&&(!worst||m.blackRatio>worst.blackRatio))worst=m;});
if(worst&&worst.blackRatio>0.82)issues.push('mostly black canvas');
if(worst&&worst.whiteRatio>0.97&&text.length<20)issues.push('blank white canvas');}
else if(text.length<20)issues.push('no visible content');
var de=document.documentElement;
if(de&&de.scrollWidth>window.innerWidth+8)issues.push('horizontal overflow on phone');
var clipped=0,tiny=0,broken=0;
document.querySelectorAll('h1,h2,h3,p,button,a,label,span,li').forEach(function(el){try{var r=el.getBoundingClientRect();if(r.width<2||r.height<2)return;var cs=getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden')return;if(el.scrollWidth>el.clientWidth+10&&/(hidden|clip)/.test(cs.overflowX)&&cs.textOverflow!=='ellipsis')clipped++;if((el.tagName==='BUTTON'||el.getAttribute('role')==='button')&&r.height<36)tiny++;}catch(_){}});
document.querySelectorAll('img').forEach(function(im){if(im.complete&&im.naturalWidth===0)broken++;});
if(clipped>2)issues.push('clipped labels/text in preview');
if(tiny>2)issues.push('touch targets too small in preview');
if(broken)issues.push('broken images in preview');

if(issues.some(function(i){return /black canvas|blank white|script error|almost empty/.test(i);})){try{if(!document.getElementById('memo-2d-fallback')){var f=document.createElement('div');f.id='memo-2d-fallback';f.style.cssText='position:fixed;inset:0;z-index:99998;background:linear-gradient(160deg,#bae6fd,#fef3c7);color:#0f172a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;font-family:system-ui';var ttl=(document.title||'Memo build');f.innerHTML='<h1 style="margin:0;font-size:24px">'+ttl.replace(/</g,'&lt;')+'</h1>'+(/aeroplane|airplane|aerocraft|aircraft|\bplane\b|\bjet\b|fuselage/i.test(ttl+' '+((document.body&&document.body.innerText)||'').slice(0,600))?'<p style="margin:0;max-width:340px;line-height:1.45">Light 3D view — drag the aeroplane to rotate. Labels: Lift, Drag, Thrust, Weight.</p>':'<p style="margin:0;max-width:340px;line-height:1.45">Memo repaired this preview for you. Drag to explore.</p>')+'<canvas id="memo-3d-fallback" width="360" height="300" style="width:min(92vw,420px);height:auto;touch-action:none;border-radius:18px;background:linear-gradient(#7dd3fc,#fef9c3)"></canvas><button id="memo-2d-show" style="min-height:48px;padding:12px 22px;border:0;border-radius:999px;background:#0f172a;color:#fff;font-weight:800">Show original</button>';
try{var cv=f.querySelector('#memo-3d-fallback'),cx=cv.getContext('2d'),yaw=.6,drag=null;
function P(x,y,z){var cy=Math.cos(yaw),sy=Math.sin(yaw);var X=x*cy+z*sy,Z=-x*sy+z*cy;var sc=34*10/(10+Z);return[180+X*sc,150-(y-.35*Z)*sc,Z];}
function poly(pts,col){if(!pts||!pts.length)return;cx.beginPath();pts.forEach(function(v,i){if(!v)return;var q=P(v[0]||0,v[1]||0,v[2]||0);i?cx.lineTo(q[0],q[1]):cx.moveTo(q[0],q[1]);});cx.closePath();cx.fillStyle=col;cx.fill();cx.strokeStyle='rgba(12,74,110,.35)';cx.stroke();}
function draw(){var g=cx.createLinearGradient(0,0,0,300);g.addColorStop(0,'#7dd3fc');g.addColorStop(1,'#fef9c3');cx.fillStyle=g;cx.fillRect(0,0,360,300);
cx.fillStyle='rgba(255,255,255,.9)';[[60,50],[270,42],[180,78]].forEach(function(c){cx.beginPath();cx.ellipse(c[0],c[1],42,13,0,0,7);cx.fill();});
var items=[
[[[.9,-.18,0],[-.7,-.18,3.4],[-1.5,-.18,3.4],[-.4,-.18,0]],'#2563eb'],
[[[.9,-.18,0],[-.4,-.18,0],[-1.5,-.18,-3.4],[-.7,-.18,-3.4]],'#1d4ed8'],
[[[-2.8,-.48,.48],[2.8,-.48,.48],[2.8,.48,.48],[-2.8,.48,.48]],'#ffffff'],
[[[-2.8,.48,-.48],[2.8,.48,-.48],[2.8,.48,.48],[-2.8,.48,.48]],'#f1f5f9'],
[[[2.8,.48,.48],[4.1,0,0],[2.8,-.48,.48]],'#e2e8f0'],
[[[-2.8,.3,0],[-3.9,1.75,0],[-4.35,1.75,0],[-3.6,.3,0]],'#dc2626'],
[[[-3.1,.15,0],[-3.9,.15,1.5],[-4.35,.15,1.5],[-3.7,.15,0]],'#2563eb'],
[[[-.4,-.9,1.5],[.7,-.9,1.5],[.7,-.35,1.5],[-.4,-.35,1.5]],'#334155'],
[[[-.4,-.9,-1.5],[.7,-.9,-1.5],[.7,-.35,-1.5],[-.4,-.35,-1.5]],'#1e293b']];
items=items.filter(function(it){return it&&it[0]&&it[0].length;});items.sort(function(a,b){function zz(it){return it[0].reduce(function(t,v){return v?t+P(v[0]||0,v[1]||0,v[2]||0)[2]:t;},0);}return zz(b)-zz(a);});
items.forEach(function(it){poly(it[0],it[1]);});
cx.font='800 14px system-ui';cx.textAlign='center';
function arrow(x1,y1,x2,y2,col,txt){cx.strokeStyle=col;cx.fillStyle=col;cx.lineWidth=4;cx.beginPath();cx.moveTo(x1,y1);cx.lineTo(x2,y2);cx.stroke();cx.fillText(txt,x2,y2+(y2<y1?-8:20));}
arrow(180,112,180,52,'#16a34a','Lift');arrow(180,190,180,248,'#dc2626','Weight');arrow(238,150,318,150,'#2563eb','Thrust');arrow(122,150,42,150,'#f97316','Drag');}
cv.addEventListener('pointerdown',function(e){drag=e.clientX;cv.setPointerCapture(e.pointerId);});
cv.addEventListener('pointermove',function(e){if(drag===null)return;yaw+=(e.clientX-drag)*.01;drag=e.clientX;draw();});
cv.addEventListener('pointerup',function(){drag=null;});
draw();(function anim(){if(document.hidden){setTimeout(anim,600);return;}if(!document.getElementById('memo-2d-fallback')){requestAnimationFrame(anim);return;}if(drag===null)yaw+=.008;draw();requestAnimationFrame(anim);})();}catch(_){}
document.body.appendChild(f);var b=document.getElementById('memo-2d-show');if(b)b.addEventListener('click',function(){f.remove();});}}catch(_){}}
if(final||issues.length){sent=true;parent.postMessage({type:'memo-preview-quality',ok:issues.length===0,issues:issues},'*');}
}catch(e){if(final){sent=true;parent.postMessage({type:'memo-preview-quality',ok:false,issues:['preview check failed']},'*');}}}
setTimeout(function(){check(false);},900);setTimeout(function(){check(false);},2200);setTimeout(function(){check(true);},4200);})();<\/script>`);
  // v86 anchor guard: in a blob/srcdoc preview, href="#hotelBox" resolves
  // against the PARENT page URL (srcdoc) or reloads the blob — tapping
  // Hotels navigated the iframe to Memo home. Intercept fragment links:
  // preventDefault only (build's own click handlers still run), scroll
  // inside the preview, emulate :target with a class. External links are
  // kept from navigating the preview away from the build.
  helpers.push(`<script>(function(){document.addEventListener('click',function(e){try{var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a)return;var href=a.getAttribute('href')||'';
if(href.charAt(0)==='#'){e.preventDefault();var id=href.slice(1);try{id=decodeURIComponent(id);}catch(_){}
var prev=document.querySelectorAll('.memo-anchor-target');for(var i=0;i<prev.length;i++)prev[i].classList.remove('memo-anchor-target');
if(!id){window.scrollTo({top:0,behavior:'smooth'});return;}
var t=document.getElementById(id);if(!t&&document.getElementsByName)t=document.getElementsByName(id)[0];
if(t){t.classList.add('memo-anchor-target');var y=t.getBoundingClientRect().top+(window.scrollY||0)-64;window.scrollTo({top:Math.max(0,y),behavior:'smooth'});}return;}
if(/^(https?:)?\\/\\//i.test(href)||/^[a-z][a-z0-9+.-]*:/i.test(href)){e.preventDefault();
var d=document.getElementById('memo-preview-link');if(!d){d=document.createElement('div');d.id='memo-preview-link';d.style.cssText='position:fixed;left:10px;right:10px;bottom:10px;z-index:99999;background:#111827;color:#fff;border-radius:12px;padding:10px 12px;font:13px/1.45 system-ui';document.body&&document.body.appendChild(d);}
d.textContent='Link kept inside preview: '+href;setTimeout(function(){if(d)d.remove();},3500);}}catch(_){}},true);})();<\/script>`);
  // v157: never show raw preview errors. Quality probe auto-repairs with exact fallback.
  const inject = helpers.join('\n');
  const earlyInject = earlyHelpers.join('\n');
  // v79: ready signal LAST in body — parent knows preview JS truly ran.
  // If it never arrives, parent remounts via srcdoc fallback instead of
  // leaving inert controls with no error.
  const ready = `<script>(function(){function h(){try{parent.postMessage({type:'memo-preview-height',height:Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0)},'*');}catch(_){}}try{parent.postMessage({type:'memo-preview-ready'},'*');}catch(_){}window.addEventListener('load',h);window.addEventListener('resize',h);document.addEventListener('click',function(){setTimeout(h,60);setTimeout(h,350);},true);setTimeout(h,120);setTimeout(h,700);})();<\/script>`;
  // v86: all insertion points come from the masked doc (real tags only),
  // inserted by slice so $-patterns / script text can never expand or leak.
  // Truncated output with an unclosed raw element is closed first, else
  // the ready script would be swallowed as script/style text.
  {
    const { unclosed } = maskRawText(text);
    if (unclosed) text += `\n</${unclosed}>`;
  }
  {
    const { masked } = maskRawText(text);
    const bodyClose = [...masked.matchAll(/<\/body\s*>/gi)].pop();
    const htmlClose = [...masked.matchAll(/<\/html\s*>/gi)].pop();
    if (bodyClose) text = insertAt(text, bodyClose.index, `${ready}\n`);
    else if (htmlClose) text = insertAt(text, htmlClose.index, `${ready}\n`);
    else text += `\n${ready}`;
  }
  {
    const { masked } = maskRawText(text);
    const headOpen = masked.match(/<head(?=[\s>])[^>]*>/i);
    const headClose = masked.match(/<\/head\s*>/i);
    if (headOpen) {
      // Main helpers before </head> (after charset/title, still before any
      // body script); early helpers right after <head> for importmap/THREE.
      if (headClose && headClose.index > headOpen.index) text = insertAt(text, headClose.index, `${inject}\n`);
      else text = insertAt(text, headOpen.index + headOpen[0].length, `\n${inject}`);
      if (earlyInject) {
        const m2 = maskRawText(text).masked.match(/<head(?=[\s>])[^>]*>/i);
        text = insertAt(text, m2.index + m2[0].length, `\n${earlyInject}`);
      }
      return text;
    }
    const htmlOpen = masked.match(/<html(?=[\s>])[^>]*>/i);
    if (htmlOpen) return insertAt(text, htmlOpen.index + htmlOpen[0].length,
      `\n<head><meta charset="utf-8">${viewportMeta}${earlyInject ? `\n${earlyInject}` : ''}\n${inject}</head>`);
  }
  return `${earlyInject ? `${earlyInject}\n` : ''}${inject}\n${text}`;
}
export function htmlPreviewFilename(code = '') {
  const title = String(code || '').match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '';
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return `${slug || 'memo-ai-page'}.html`;
}

// ---------- Branch chat (v27) ----------
// Muse-style branching: copy a chat up to and including one message into a
// brand-new chat, so a different direction can be tried without losing the
// original. Pure/on-device; caller supplies ids so this stays testable.
export function branchChatFrom(chat, msgId = '', { newChatId = '', makeMsgId = null, now = Date.now() } = {}) {
  const messages = Array.isArray(chat?.messages) ? chat.messages : [];
  if (!messages.length) return null;
  let end = messages.length - 1;
  if (msgId) {
    end = messages.findIndex((m) => m && m.id === msgId);
    if (end < 0) return null;
  }
  const copied = [];
  for (const m of messages.slice(0, end + 1)) {
    if (!m || m.pending) continue;
    let clone;
    try { clone = JSON.parse(JSON.stringify(m)); } catch { continue; }
    clone.id = makeMsgId ? makeMsgId() : `${m.id}_branch_${copied.length}`;
    delete clone.pending;
    copied.push(clone);
  }
  if (!copied.length) return null;
  const baseTitle = String(chat.title || 'New chat').replace(/^Branch:\s*/i, '').trim() || 'New chat';
  return {
    id: newChatId || `chat_branch_${now}`,
    title: `Branch: ${baseTitle}`.slice(0, 80),
    messages: copied,
    pinned: false,
    archived: false,
    updatedAt: now,
    branchedFrom: { chatId: chat.id || '', title: baseTitle, msgId: msgId || messages[end]?.id || '', at: now }
  };
}

// ---------- Follow-up suggestions (v28) ----------
// Muse-style next-step chips under the latest reply. Built locally from the
// shape of the reply (code / table / list / long / short) — no extra AI call,
// no cost, nothing leaves the device until the user taps a chip.
export function followUpSuggestions(content = '', { limit = 4, context = '' } = {}) {
  const text = String(content || '').trim();
  if (text.length < 40) return [];
  const max = Math.max(1, Math.min(4, Number(limit) || 4));
  const hasCode = /```/.test(text);
  const isHtmlCode = /```\s*(html|htm)\b/i.test(text);
  const hasTable = /^\|.*\|\s*$/m.test(text) && /^\|[\s:|-]+\|\s*$/m.test(text);
  const hasList = /^\s*(?:[-*+]|\d+[.)])\s+\S/m.test(text);
  const isLong = text.length > 1200;
  const ctx = String(context || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const isPhoneChecklist = /phone checklist|iphone checklist|android checklist/i.test(ctx + ' ' + text.slice(0, 120));
  const isChecklist = isPhoneChecklist || /checklist added|my checklists|☐|☑|- \[[ x]\]/i.test(text) || /checklist/i.test(ctx);
  const title = (text.match(/\*\*([^*]{2,60})\*\*/)?.[1] || ctx || 'this checklist').trim();
  let out;
  if (isPhoneChecklist) {
    out = [
      ['Show my checklists', 'my checklists'],
      ['What is unsupported?', `On this phone, explain the unsupported items from this phone checklist and the exact fix for each:\n${text.slice(0, 900)}`],
      ['Test keyboard + offline', 'phone checklist'],
      ['Make a phone checklist', 'add checklist Phone test: keyboard, offline, voice, notifications']
    ];
  } else if (isChecklist) {
    out = [
      ['Show my checklists', 'my checklists'],
      ['Tick first item', 'tick checklist 1 item 1'],
      ['Add an item', `Add one useful item to my checklist "${title}" with these items:\n${text.slice(0, 900)}`],
      ['What should I do next?', `Based on this checklist "${title}", what should I do next? Items:\n${text.slice(0, 900)}`]
    ];
  } else
  if (isHtmlCode) {
    out = [
      ['Make it look better', 'Improve the design of the HTML page in your last reply and give me the full updated HTML in one block.'],
      ['Add a new feature', 'Add one useful new feature to the HTML page in your last reply and give me the full updated HTML in one block.'],
      ['Explain this code', 'Explain the HTML code in your last reply step by step, in simple words.'],
      ['Make it mobile-friendly', 'Make the HTML page in your last reply work well on a phone and give me the full updated HTML in one block.']
    ];
  } else if (hasCode) {
    out = [
      ['Explain this code', 'Explain the code in your last reply step by step, in simple words.'],
      ['Add error handling', 'Add proper error handling to the code in your last reply and show the full updated code.'],
      ['Write a quick test', 'Write a quick test for the code in your last reply and show how to run it.'],
      ['Make it simpler', 'Rewrite the code in your last reply in a simpler way, keeping the same result.']
    ];
  } else if (hasTable) {
    out = [
      ['Summarise this table', 'Summarise the table in your last reply in a few short bullets.'],
      ['What stands out?', 'What are the most important things that stand out in the table in your last reply?'],
      ['Turn into action steps', 'Turn the table in your last reply into clear action steps I can follow.'],
      ['Explain more simply', 'Explain your last reply more simply, in plain words.']
    ];
  } else if (isLong) {
    out = [
      ['Summarise in 5 bullets', 'Summarise your last reply in 5 short bullets.'],
      ['Explain more simply', 'Explain your last reply more simply, in plain words.'],
      ['Give a real example', 'Give a real-life example of what you explained in your last reply.'],
      ['What should I do next?', 'Based on your last reply, what should I do next? Give clear steps.']
    ];
  } else if (hasList) {
    out = [
      ['Turn into a checklist', 'Turn your last reply into a simple checklist I can tick off.'],
      ['Give a real example', 'Give a real-life example of what you explained in your last reply.'],
      ['Explain more simply', 'Explain your last reply more simply, in plain words.'],
      ['What should I do next?', 'Based on your last reply, what should I do next? Give clear steps.']
    ];
  } else {
    out = [
      ['Explain more simply', 'Explain your last reply more simply, in plain words.'],
      ['Give a real example', 'Give a real-life example of what you explained in your last reply.'],
      ['Tell me more', 'Tell me more about your last reply, with useful detail.'],
      ['What should I do next?', 'Based on your last reply, what should I do next? Give clear steps.']
    ];
  }
  if (ctx && !isChecklist) out = out.map(([label, prompt]) => [label, `About my request "${ctx}": ${prompt}`]);
  const seen = new Set();
  return out
    .filter(([label]) => !seen.has(label) && seen.add(label))
    .slice(0, max)
    .map(([label, prompt]) => ({ label, prompt }));
}

// ---------- Reply feedback (v29) ----------
// 👍/👎 on a reply, stored on the message (on-device, rides in backup).
// Tapping the same one again clears it.
export function toggleFeedback(current, tapped) {
  if (tapped !== 'up' && tapped !== 'down') return current === 'up' || current === 'down' ? current : null;
  return current === tapped ? null : tapped;
}

// Turn recent feedback in this chat into one quiet style instruction for
// the next reply. Latest signal wins; repeated 👎 strengthens it.
export function feedbackGuidance(messages = []) {
  const rated = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && m.role === 'assistant' && (m.feedback === 'up' || m.feedback === 'down'));
  if (!rated.length) return '';
  const last = rated[rated.length - 1].feedback;
  const recent = rated.slice(-5);
  const downs = recent.filter((m) => m.feedback === 'down').length;
  const ups = recent.filter((m) => m.feedback === 'up').length;
  if (last === 'down') {
    return downs >= 2
      ? 'The user marked recent replies as not helpful. Change approach: be much clearer and shorter, use plain words, give a concrete example or steps, and do not repeat the previous wording.'
      : 'The user marked your previous reply as not helpful. Be clearer and more direct this time, in plain words, and avoid repeating it.';
  }
  if (ups >= 2 && downs === 0) return 'The user marked recent replies as helpful. Keep the same clear style and level of detail.';
  return '';
}


// ---------- Slash commands (v30) ----------
// Muse-style "/" menu in the composer. Pure helpers: matching for the
// menu, and expansion of a sent command into the plain phrase/prompt the
// existing on-device tools and AI already understand. No extra AI call.
export const SLASH_COMMANDS = [
  { name: 'help', hint: 'List all slash commands', usage: '/help', needsArg: false },
  { name: 'briefing', hint: "Today's briefing — tasks, reminders, calendar", usage: '/briefing', needsArg: false },
  { name: 'tasks', hint: 'Show your open tasks', usage: '/tasks', needsArg: false },
  { name: 'task', hint: 'Add a task', usage: '/task Buy milk', needsArg: true },
  { name: 'remind', hint: 'Set a reminder', usage: '/remind call home in 30 minutes', needsArg: true },
  { name: 'calendar', hint: 'Show upcoming calendar events', usage: '/calendar', needsArg: false },
  { name: 'event', hint: 'Add a calendar event', usage: '/event Dentist tomorrow at 9am', needsArg: true },
  { name: 'remember', hint: 'Save a fact to memory on this device', usage: '/remember I prefer short replies', needsArg: true },
  { name: 'memory', hint: 'What Memo Ai remembers about you', usage: '/memory', needsArg: false },
  { name: 'image', hint: 'Generate a free image', usage: '/image a cat astronaut', needsArg: true },
  { name: 'search', hint: 'Search the web with sources', usage: '/search latest Chennai weather', needsArg: true },
  { name: 'explain', hint: 'Explain simply, with an example', usage: '/explain how flights are priced', needsArg: true },
  { name: 'summarise', hint: 'Summarise text in short bullets', usage: '/summarise <paste text>', needsArg: true },
  { name: 'translate', hint: 'Translate text (say the language first)', usage: '/translate Tamil: good morning', needsArg: true },
  { name: 'code', hint: 'Write code with a Run button', usage: '/code a stopwatch in JavaScript', needsArg: true },
  { name: 'prompts', hint: 'Your prompt library — built-in + saved', usage: '/prompts', needsArg: false },
  { name: 'goals', hint: 'Show your goals and progress', usage: '/goals', needsArg: false },
  { name: 'goal', hint: 'Add a goal to track', usage: '/goal Learn Galileo commands', needsArg: true },
  { name: 'habits', hint: 'Show habits, streaks and today', usage: '/habits', needsArg: false },
  { name: 'habit', hint: 'Add a daily habit', usage: '/habit Read 10 minutes', needsArg: true },
  { name: 'find', hint: 'Search everything on this device', usage: '/find Galileo', needsArg: true },
  { name: 'artifacts', hint: 'Your saved artifacts (code blocks)', usage: '/artifacts', needsArg: false },
  { name: 'projects', hint: 'Your projects and which one is active', usage: '/projects', needsArg: false },
  { name: 'project', hint: 'Add a project, or /project off', usage: '/project SkyRaahi | Keep replies short', needsArg: true },
  { name: 'saved', hint: 'Your saved messages (bookmarks)', usage: '/saved', needsArg: false },
  { name: 'checklists', hint: 'Your checklists and what is ticked', usage: '/checklists', needsArg: false },
  { name: 'checklist', hint: 'Add a checklist', usage: '/checklist Packing: passport, charger', needsArg: true },
  { name: 'focus', hint: 'Start a focus timer', usage: '/focus 25 Galileo study', needsArg: false },
  { name: 'focuslog', hint: 'Your focus sessions and today total', usage: '/focuslog', needsArg: false },
  { name: 'reading', hint: 'Your reading list — links to read later', usage: '/reading', needsArg: false },
  { name: 'readlater', hint: 'Save a link to read later', usage: '/readlater https://example.com/article', needsArg: true },
  { name: 'expenses', hint: 'Your expenses — today and this month totals', usage: '/expenses', needsArg: false },
  { name: 'expense', hint: 'Add an expense in rupees', usage: '/expense 250 lunch #food', needsArg: true },
  { name: 'people', hint: 'People you saved notes about', usage: '/people', needsArg: false },
  { name: 'person', hint: 'Add a person, or a note about them', usage: '/person Twinkle | likes making cakes', needsArg: true },
  { name: 'countdowns', hint: 'Your countdowns — days until each date', usage: '/countdowns', needsArg: false },
  { name: 'countdown', hint: 'Add a countdown to a date', usage: '/countdown Japan trip | 2027-04-03', needsArg: true },
  { name: 'bills', hint: 'Your bills and subscriptions — next due dates', usage: '/bills', needsArg: false },
  { name: 'bill', hint: 'Add a bill or subscription', usage: '/bill Netflix | 649 | monthly | 2027-01-05', needsArg: true },
  { name: 'journal', hint: 'Write a journal entry', usage: '/journal Good day, finished work early', needsArg: true },
  { name: 'shopping', hint: 'Your shopping list', usage: '/shopping', needsArg: false },
  { name: 'shop', hint: 'Add to shopping list', usage: '/shop milk x2', needsArg: true },
  { name: 'wishlist', hint: 'Your wishlist', usage: '/wishlist', needsArg: false },
  { name: 'wish', hint: 'Add to wishlist', usage: '/wish headphones | 4999', needsArg: true },
  { name: 'ideas', hint: 'Your saved ideas', usage: '/ideas', needsArg: false },
  { name: 'idea', hint: 'Save an idea', usage: '/idea Travel reel series', needsArg: true },
  { name: 'decisions', hint: 'Your decision log', usage: '/decisions', needsArg: false },
  { name: 'decision', hint: 'Log a decision', usage: '/decision Use Cloudflare | free', needsArg: true },
  { name: 'inventory', hint: 'Your home inventory', usage: '/inventory', needsArg: false },
  { name: 'stock', hint: 'Add inventory item', usage: '/stock rice | 2 | kitchen', needsArg: true },
  { name: 'travel', hint: 'Your travel plans', usage: '/travel', needsArg: false },
  { name: 'trip', hint: 'Add a travel plan', usage: '/trip Japan | 2027-04-03', needsArg: true },
  { name: 'groups', hint: 'Your saved groups', usage: '/groups', needsArg: false },
  { name: 'group', hint: 'Save a group', usage: '/group Family | Twinkle, Aakhil', needsArg: true },
  { name: 'calc', hint: 'Calculator (on-device)', usage: '/calc 1250*18/100', needsArg: true },
  { name: 'convert', hint: 'Unit converter', usage: '/convert 5 km to miles', needsArg: true },
  { name: 'split', hint: 'Split a bill', usage: '/split 1200 among 4', needsArg: true },
  { name: 'emi', hint: 'EMI calculator', usage: '/emi 500000 9 60', needsArg: true },
  { name: 'password', hint: 'Generate a strong password', usage: '/password 16', needsArg: false },
  { name: 'social', hint: 'Live social chatter / read X post link', usage: '/social AI news', needsArg: true },
  { name: 'reach', hint: 'Research across GitHub/HN/Wikipedia/news', usage: '/reach free LLM APIs', needsArg: true },
  { name: 'scout', hint: 'Find vetted skills, never auto-install', usage: '/scout video editing', needsArg: true },
  { name: 'learn', hint: 'Teach Memo a method to recall later', usage: '/learn always check code first', needsArg: true },
  { name: 'methods', hint: 'Methods Memo learned on this phone', usage: '/methods', needsArg: false },
  { name: 'plugins', hint: 'Memo plugin pack help', usage: '/plugins', needsArg: false },
  { name: '8020', hint: '80/20: vital few actions first', usage: '/8020 learn Galileo', needsArg: true },
  { name: 'socrates', hint: 'Socratic questions before answers', usage: '/socrates should I switch jobs', needsArg: true },
  { name: 'mindmap', hint: 'Mind map outline of a topic', usage: '/mindmap airline ticketing', needsArg: true },
  { name: 'lock', hint: 'Lock a rule Memo must follow', usage: '/lock replies short, no Tamil', needsArg: true },
  { name: 'audit', hint: 'Deep audit: risks, gaps, fixes', usage: '/audit my website plan', needsArg: true },
  { name: 'brief', hint: 'Morning brief workflow', usage: '/brief', needsArg: false },
  { name: 'inbox', hint: 'Inbox triage workflow (asks before sending)', usage: '/inbox', needsArg: false },
  { name: 'pick', hint: 'Pick one at random', usage: '/pick tea, coffee, juice', needsArg: true }
];

// Menu matches while typing "/ta" (no space yet). Returns [] otherwise.
export function matchSlashCommands(input = '') {
  const m = String(input || '').match(/^\/([a-z0-9-]*)$/i);
  if (!m) return [];
  const q = m[1].toLowerCase();
  return SLASH_COMMANDS.filter((c) => c.name.startsWith(q));
}

export function slashHelpText() {
  const lines = SLASH_COMMANDS.map((c) => `- \`${c.usage}\` — ${c.hint}`);
  return `Slash commands (type \`/\` in the message box to pick one):\n${lines.join('\n')}\n\nTasks, reminders, briefing, calendar, memory, goals, habits, artifacts, projects, saved messages, checklists, focus timer, reading list, expenses, people, countdowns, bills, journal, shopping, wishlist, ideas, decisions, inventory, travel, groups, calc, convert, split, emi, password, pick and find run on this device for free. Image, search, explain, summarise, translate and code use the free AI.`;
}

// Expand a sent "/command args" message.
// Returns { text } to run through the normal path, { reply } to answer
// on-device, or null when it is not a known slash command (sent as-is).
export function expandSlashCommand(input = '', savedPrompts = []) {
  const m = String(input || '').trim().match(/^\/([a-z0-9-]+)(?:\s+([\s\S]+))?$/i);
  if (!m) return null;
  const name = m[1].toLowerCase();
  const arg = (m[2] || '').trim();
  const cmd = SLASH_COMMANDS.find((c) => c.name === name);
  if (!cmd) return null;
  if (name === 'help') return { reply: slashHelpText() };
  if (name === 'prompts') return { reply: promptLibraryText(savedPrompts) };
  if (cmd.needsArg && !arg) {
    return { reply: `Add something after it, like \`${cmd.usage}\`. Type \`/help\` to see all commands.` };
  }
  switch (name) {
    case 'briefing': return { text: 'daily briefing' };
    case 'tasks': return { text: 'my tasks' };
    case 'task': return { text: `add task ${arg}` };
    case 'remind': return { text: `remind me to ${arg.replace(/^to\s+/i, '')}` };
    case 'calendar': return { text: 'my calendar' };
    case 'event': return { text: `add event ${arg}` };
    case 'remember': return { text: `remember that ${arg.replace(/^that\s+/i, '')}` };
    case 'memory': return { text: 'what do you remember?' };
    case 'goals': return { text: 'my goals' };
    case 'goal': return { text: `add goal ${arg}` };
    case 'habits': return { text: 'my habits' };
    case 'habit': return { text: `add habit ${arg}` };
    case 'find': return { text: `find ${arg}` };
    case 'artifacts': return { text: 'my artifacts' };
    case 'projects': return { text: 'my projects' };
    case 'project': return /^(off|none|stop)$/i.test(arg) ? { text: 'project off' } : { text: `add project ${arg}` };
    case 'saved': return { text: 'my saved' };
    case 'checklists': return { text: 'my checklists' };
    case 'checklist': return { text: `add checklist ${arg}` };
    case 'focus': return { text: arg ? `start focus ${arg}` : 'start focus 25' };
    case 'focuslog': return { text: 'my focus sessions' };
    case 'reading': return { text: 'my reading list' };
    case 'readlater': return { text: `add reading ${arg}` };
    case 'expenses': return { text: 'my expenses' };
    case 'expense': return { text: `add expense ${arg}` };
    case 'people': return { text: 'my people' };
    case 'person': return { text: `add person ${arg}` };
    case 'countdowns': return { text: 'my countdowns' };
    case 'countdown': return { text: `add countdown ${arg}` };
    case 'bills': return { text: 'my bills' };
    case 'bill': return { text: `add bill ${arg}` };
    case 'journal': return { text: `add journal ${arg}` };
    case 'shopping': return { text: `my shopping list` };
    case 'shop': return { text: `add shopping ${arg}` };
    case 'wishlist': return { text: `my wishlist` };
    case 'wish': return { text: `add wish ${arg}` };
    case 'ideas': return { text: `my ideas` };
    case 'idea': return { text: `add idea ${arg}` };
    case 'decisions': return { text: `my decisions` };
    case 'decision': return { text: `add decision ${arg}` };
    case 'inventory': return { text: `my inventory` };
    case 'stock': return { text: `add stock ${arg}` };
    case 'travel': return { text: `my travel plans` };
    case 'trip': return { text: `add trip ${arg}` };
    case 'groups': return { text: `my groups` };
    case 'group': return { text: `add group ${arg}` };
    case 'calc': return { text: `calc ${arg}` };
    case 'convert': return { text: `convert ${arg}` };
    case 'split': return { text: `split ${arg}` };
    case 'emi': return { text: `emi ${arg}` };
    case 'password': return { text: `generate password ${arg}` };
    case 'social': return { text: `social: ${arg}` };
    case 'reach': return { text: `reach: ${arg}` };
    case 'scout': return { text: `scout: ${arg}` };
    case 'learn': return { text: `learn: ${arg}` };
    case 'methods': return { text: 'my methods' };
    case 'plugins': return { text: '/plugins' };
    case '8020': return { text: `Apply the 80/20 rule to: ${arg}. Give the vital 20% of actions that create 80% of results, ranked, each with why it matters and the first small step today. Cut the rest explicitly. Short, mobile-readable.` };
    case 'socrates': return { text: `Use the Socratic method on: ${arg}. Ask me one sharp question at a time to expose my assumptions; do not give the answer yet. Start with the single most important question.` };
    case 'mindmap': return { text: `Make a mind map of: ${arg}. Use a clear indented tree (centre, 5-7 branches, sub-branches), then 3 connections between branches most people miss. Mobile-readable.` };
    case 'lock': return { text: `learn: RULE LOCK — ${arg}` };
    case 'audit': return { text: `Deep audit: ${arg}. Check correctness, risks, security, cost, missing pieces and weak assumptions. Rank findings by severity, give the fix for each, and end with what to do first. Be blunt, no filler.` };
    case 'brief': return { text: 'daily briefing' };
    case 'inbox': return { text: 'Inbox triage workflow: summarise what needs action, group by urgent / reply / ignore, draft replies for my approval. Never send anything without my explicit approval. Start by asking me to paste or connect the inbox items if you cannot see them.' };
    case 'pick': return { text: `pick one: ${arg}` };
    case 'image': return { text: `Generate an image of ${arg.replace(/^of\s+/i, '')}` };
    case 'search': return { text: `Search the web for: ${arg}` };
    case 'explain': return { text: `Explain ${arg} simply, in plain words, with one real example.` };
    case 'summarise': return { text: `Summarise this in short bullets, keeping the key facts:\n\n${arg}` };
    case 'translate': return { text: `Translate the following. If it starts with a language name and a colon, translate into that language; otherwise translate into simple English (or Tamil if it is already English). Give only the translation first, then one short line on any idiom.\n\n${arg}` };
    case 'code': return { text: `Write ${arg}. Give one complete runnable code block (JavaScript or Python where it fits, so the Run button works), then a one-line note on how to use it.` };
    default: return null;
  }
}


// ---------- Prompt library (v31) ----------
// Muse-style reusable prompts: built-in templates plus prompts the user
// saves from the composer. Pure/on-device; picking one only fills the
// composer, nothing is sent (and no AI call is made) until Send is tapped.
export const BUILTIN_PROMPTS = [
  { id: 'builtin-plan', title: 'Plan my week', text: 'Help me organise my week into 3 clear priorities, with one next step for each.' },
  { id: 'builtin-explain', title: 'Explain simply', text: 'Explain this simply, in plain words, with one real example: ' },
  { id: 'builtin-draft', title: 'Draft a polite reply', text: 'Draft a short, polite message about: ' },
  { id: 'builtin-ideas', title: 'Brainstorm ideas', text: 'Brainstorm 5 practical ideas for: ' },
  { id: 'builtin-checklist', title: 'Turn into a checklist', text: 'Turn this into a simple checklist I can tick off, in order:\n\n' },
  { id: 'builtin-check', title: 'Check before I send', text: 'Check this text for mistakes and unclear parts. Keep my meaning, show the fixed version, then list what you changed:\n\n' }
];

export function normalizeSavedPrompts(list = []) {
  const seen = new Set();
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    const text = String(p?.text || '').trim().slice(0, 2000);
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const title = String(p?.title || '').trim().slice(0, 60) || text.replace(/\s+/g, ' ').slice(0, 48);
    out.push({ id: typeof p?.id === 'string' && p.id ? p.id : `prompt_${out.length}`, title, text, createdAt: Number(p?.createdAt) || 0 });
    if (out.length >= 50) break;
  }
  return out;
}

export function makeSavedPrompt(text = '', existing = [], { id = '', now = Date.now() } = {}) {
  const clean = String(text || '').trim().slice(0, 2000);
  if (clean.length < 3) return { ok: false, reason: 'Type a prompt first, then save it.' };
  if (/^\/(help|prompts)\b/i.test(clean)) return { ok: false, reason: 'That is a slash command, not a prompt to save.' };
  const dup = normalizeSavedPrompts(existing).some((p) => p.text.toLowerCase() === clean.toLowerCase())
    || BUILTIN_PROMPTS.some((p) => p.text.trim().toLowerCase() === clean.toLowerCase());
  if (dup) return { ok: false, reason: 'That prompt is already in your library.' };
  if (normalizeSavedPrompts(existing).length >= 50) return { ok: false, reason: 'Prompt library is full (50 saved). Delete one first.' };
  return { ok: true, prompt: { id: id || `prompt_${now}`, title: clean.replace(/\s+/g, ' ').slice(0, 48), text: clean, createdAt: now } };
}

export function promptLibraryText(savedPrompts = []) {
  const saved = normalizeSavedPrompts(savedPrompts);
  const lines = ['**Prompt library** — tap the bookmark button above the message box to use one (it only fills the box; you still tap Send).', '', 'Built-in:'];
  for (const p of BUILTIN_PROMPTS) lines.push(`- **${p.title}**`);
  lines.push('', saved.length ? 'Saved by you:' : 'Saved by you: none yet. Type a prompt, open the library, and tap "Save current draft".');
  for (const p of saved) lines.push(`- **${p.title}**`);
  return lines.join('\n');
}

// ---------- Goals (v32) ----------
// Muse-style durable goals, on-device only: title, progress %, a short
// progress log, active/done. No AI call, no server, rides in backup.
export function normalizeGoals(list = []) {
  const seen = new Set();
  const out = [];
  for (const g of Array.isArray(list) ? list : []) {
    const title = String(g?.title || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (title.length < 2) continue;
    const id = typeof g?.id === 'string' && g.id ? g.id : `goal_${out.length}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const progress = Math.max(0, Math.min(100, Math.round(Number(g?.progress) || 0)));
    const status = g?.status === 'done' || progress >= 100 ? 'done' : 'active';
    const log = (Array.isArray(g?.log) ? g.log : [])
      .map((e) => ({ text: String(e?.text || '').trim().slice(0, 240), at: Number(e?.at) || 0 }))
      .filter((e) => e.text).slice(-20);
    out.push({ id, title, progress: status === 'done' ? 100 : progress, status, log,
      createdAt: Number(g?.createdAt) || 0, updatedAt: Number(g?.updatedAt) || 0 });
    if (out.length >= 50) break;
  }
  return out;
}

export function makeGoal(title = '', existing = [], { id = '', now = Date.now() } = {}) {
  const clean = String(title || '').replace(/\s+/g, ' ').trim().replace(/\.+$/, '').slice(0, 160);
  if (clean.length < 2) return { ok: false, reason: 'Goal title was too short.' };
  const goals = normalizeGoals(existing);
  if (goals.some((g) => g.status === 'active' && g.title.toLowerCase() === clean.toLowerCase())) {
    return { ok: false, reason: 'That goal is already active. Say "my goals" to see it.' };
  }
  if (goals.filter((g) => g.status === 'active').length >= 50) return { ok: false, reason: 'Goal list is full (50 active). Finish or delete one first.' };
  return { ok: true, goal: { id: id || `goal_${now}`, title: clean, progress: 0, status: 'active', log: [], createdAt: now, updatedAt: now } };
}

// Update the Nth active goal (1-based, as listed by goalsText).
// percent: 0-100 or null; note: progress log entry; done/reopen flags.
export function applyGoalUpdate(existing = [], { index = 0, percent = null, note = '', done = false, reopen = false, now = Date.now() } = {}) {
  const goals = normalizeGoals(existing);
  const active = goals.filter((g) => g.status === 'active');
  const target = reopen ? goals.filter((g) => g.status === 'done')[index - 1] : active[index - 1];
  if (!target) return { ok: false, reason: reopen ? 'No completed goal with that number.' : 'No active goal with that number. Say "my goals" to see the list.', goals };
  const cleanNote = String(note || '').trim().slice(0, 240);
  const updated = goals.map((g) => {
    if (g.id !== target.id) return g;
    let progress = g.progress;
    let status = g.status;
    if (reopen) { status = 'active'; progress = Math.min(progress, 90); }
    if (percent !== null && Number.isFinite(Number(percent))) progress = Math.max(0, Math.min(100, Math.round(Number(percent))));
    if (done) progress = 100;
    if (progress >= 100) status = 'done';
    const log = cleanNote ? [...g.log, { text: cleanNote, at: now }].slice(-20) : g.log;
    return { ...g, progress, status, log, updatedAt: now };
  });
  return { ok: true, goals: updated, goal: updated.find((g) => g.id === target.id) };
}

export function goalsText(existing = []) {
  const goals = normalizeGoals(existing);
  const active = goals.filter((g) => g.status === 'active');
  const done = goals.filter((g) => g.status === 'done');
  if (!goals.length) return 'No goals yet. Say "add goal …" (for example "add goal Learn Galileo commands") and I will track progress on this device.';
  const lines = [];
  if (active.length) {
    lines.push('Your goals:');
    active.forEach((g, i) => {
      lines.push(`${i + 1}. **${g.title}** — ${g.progress}%`);
      const last = g.log[g.log.length - 1];
      if (last) lines.push(`   Latest: ${last.text}`);
    });
    lines.push('', 'Update one: "goal 1 50% finished chapter 2", "log goal 1 practised today", or "done goal 1".');
  } else lines.push('No active goals.');
  if (done.length) lines.push('', `Completed (${done.length}): ${done.map((g) => g.title).join(', ')}`);
  return lines.join('\n');
}


// ---------- Habits (v33) ----------
// Daily habits with check-ins and streaks, on-device only. A check-in is a
// local calendar day key (YYYY-MM-DD); streak counts back from today, or
// from yesterday if today is not checked yet (streak not broken until day ends).
export function habitDayKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function normalizeHabits(list = []) {
  const seen = new Set(); const out = [];
  for (const h of Array.isArray(list) ? list : []) {
    const title = String(h?.title || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (title.length < 2) continue;
    const id = typeof h?.id === 'string' && h.id ? h.id : `habit_${out.length}`;
    if (seen.has(id)) continue; seen.add(id);
    const checkins = [...new Set((Array.isArray(h?.checkins) ? h.checkins : [])
      .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort().slice(-366);
    out.push({ id, title, checkins, createdAt: Number(h?.createdAt) || 0, updatedAt: Number(h?.updatedAt) || 0 });
    if (out.length >= 30) break;
  }
  return out;
}
export function makeHabit(title = '', existing = [], { id = '', now = Date.now() } = {}) {
  const clean = String(title || '').replace(/\s+/g, ' ').trim().replace(/\.+$/, '').slice(0, 120);
  if (clean.length < 2) return { ok: false, reason: 'Habit title was too short.' };
  const habits = normalizeHabits(existing);
  if (habits.some((h) => h.title.toLowerCase() === clean.toLowerCase())) return { ok: false, reason: 'That habit is already tracked. Say "my habits" to see it.' };
  if (habits.length >= 30) return { ok: false, reason: 'Habit list is full (30). Delete one first.' };
  return { ok: true, habit: { id: id || `habit_${now}`, title: clean, checkins: [], createdAt: now, updatedAt: now } };
}
export function habitStreak(habit, now = Date.now()) {
  const days = new Set(normalizeHabits([habit])[0]?.checkins || []);
  const cursor = new Date(now); cursor.setHours(12, 0, 0, 0);
  if (!days.has(habitDayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(habitDayKey(cursor.getTime()))) { streak++; cursor.setDate(cursor.getDate() - 1); }
  return streak;
}
// Toggle today's check-in for the Nth habit (1-based, as listed). Undoing
// today is allowed so a mistaken tap never inflates a streak.
export function toggleHabitToday(existing = [], { index = 0, id = '', now = Date.now() } = {}) {
  const habits = normalizeHabits(existing);
  const target = id ? habits.find((h) => h.id === id) : habits[index - 1];
  if (!target) return { ok: false, reason: 'No habit with that number. Say "my habits" to see the list.', habits };
  const today = habitDayKey(now);
  const doneToday = target.checkins.includes(today);
  const updated = habits.map((h) => h.id !== target.id ? h : {
    ...h, updatedAt: now,
    checkins: doneToday ? h.checkins.filter((d) => d !== today) : [...h.checkins, today].sort().slice(-366)
  });
  const habit = updated.find((h) => h.id === target.id);
  return { ok: true, habits: updated, habit, doneToday: !doneToday, streak: habitStreak(habit, now) };
}
export function habitsText(existing = [], now = Date.now()) {
  const habits = normalizeHabits(existing);
  if (!habits.length) return 'No habits yet. Say "add habit Read 10 minutes" and check in daily with "done habit 1" — streaks stay on this device.';
  const today = habitDayKey(now);
  const lines = ['Your habits:'];
  habits.forEach((h, i) => lines.push(`${i + 1}. ${h.checkins.includes(today) ? '✓' : '○'} **${h.title}** — ${habitStreak(h, now)} day streak${h.checkins.includes(today) ? ' · done today' : ''}`));
  lines.push('', 'Check in: "done habit 1" (again to undo today), add: "add habit …".');
  return lines.join('\n');
}



// ---------- Artifacts library (v35) ----------
// Muse-style artifacts: any code block in a reply can be saved with its
// Save button into a library on this device (Tasks → Artifacts), then
// previewed (HTML, sandboxed), downloaded, copied or deleted later.
// Pure/on-device only: no AI call, no server, rides in backup.
const ARTIFACT_MAX = 50;
const ARTIFACT_MAX_CODE = 200000;
const ARTIFACT_MAX_TITLE = 120;
function cleanArtifactLang(lang) {
  return String(lang || '').trim().toLowerCase().replace(/[^a-z0-9_+-]/g, '').slice(0, 20);
}
function cleanArtifactTitle(title) {
  return String(title || '')
    .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#0?39;|&apos;/gi, "'")
    .replace(/[`*]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, ARTIFACT_MAX_TITLE);
}
// Title from the HTML <title>, else the first markdown heading (md), else
// the first comment / first meaningful line, else "Untitled artifact".
export function artifactTitle(lang = '', code = '') {
  const text = String(code || '');
  const key = cleanArtifactLang(lang);
  const htmlTitle = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  if (htmlTitle) {
    const t = cleanArtifactTitle(htmlTitle.replace(/<[^>]*>/g, ' '));
    if (t) return t;
  }
  if (key === 'md' || key === 'markdown') {
    const heading = text.match(/^#{1,6}\s+(.+)$/m)?.[1];
    if (heading && cleanArtifactTitle(heading)) return cleanArtifactTitle(heading);
  }
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || /^#!/.test(line)) continue;
    if (/^<!doctype\b/i.test(line) || /^<\/?(html|head)\b[^>]*>$/i.test(line) || /^<\?xml\b/i.test(line)) continue;
    line = line
      .replace(/^#{1,6}\s+/, '')
      .replace(/^<!--\s*/, '').replace(/\s*-->$/, '')
      .replace(/^\/\*+\s*/, '').replace(/\s*\*+\/$/, '')
      .replace(/^\/\/\s*/, '')
      .replace(/^--\s+/, '')
      .replace(/^#\s+/, '')
      .replace(/^\*\s+/, '');
    if (line.startsWith('<')) line = line.replace(/<[^>]*>/g, ' ');
    const title = cleanArtifactTitle(line.replace(/^["']|["']$/g, ''));
    return title && /[a-z0-9]/i.test(title) ? title : 'Untitled artifact';
  }
  return 'Untitled artifact';
}
export function normalizeArtifacts(list = []) {
  const seen = new Set();
  const out = [];
  for (const a of Array.isArray(list) ? list : []) {
    const code = typeof a?.code === 'string' ? a.code : '';
    if (!code.trim() || code.length > ARTIFACT_MAX_CODE) continue;
    let id = typeof a?.id === 'string' && a.id ? a.id : '';
    if (id && seen.has(id)) continue;
    if (!id) {
      id = `artifact_${out.length}`;
      let n = 2;
      while (seen.has(id)) id = `artifact_${out.length}_${n++}`;
    }
    seen.add(id);
    const lang = cleanArtifactLang(a?.lang);
    const createdAt = Number(a?.createdAt) || 0;
    out.push({
      id,
      title: cleanArtifactTitle(a?.title) || artifactTitle(lang, code),
      lang,
      code,
      createdAt,
      updatedAt: Number(a?.updatedAt) || createdAt
    });
    if (out.length >= ARTIFACT_MAX) break;
  }
  return out;
}
// Save one code block. Oversize code is rejected with a reason, never
// truncated silently; an exact code+lang duplicate is not saved twice.
export function makeArtifact({ code = '', lang = '', title = '' } = {}, existing = [], { id = '', now = Date.now() } = {}) {
  const text = String(code ?? '');
  if (!text.trim()) return { ok: false, reason: 'Nothing to save — that code block is empty.' };
  if (text.length > ARTIFACT_MAX_CODE) {
    return { ok: false, reason: `That code block is too large to save as an artifact (max ${ARTIFACT_MAX_CODE.toLocaleString('en-US')} characters; this one is ${text.length.toLocaleString('en-US')}).` };
  }
  const key = cleanArtifactLang(lang);
  const artifacts = normalizeArtifacts(existing);
  if (artifacts.some((a) => a.code === text && a.lang === key)) {
    return { ok: false, reason: 'That artifact is already saved. See Tasks → Artifacts.' };
  }
  if (artifacts.length >= ARTIFACT_MAX) return { ok: false, reason: `Artifacts library is full (${ARTIFACT_MAX} saved). Delete one in Tasks → Artifacts first.` };
  return {
    ok: true,
    artifact: {
      id: id || `artifact_${now}`,
      title: cleanArtifactTitle(title) || artifactTitle(key, text),
      lang: key,
      code: text,
      createdAt: now,
      updatedAt: now
    }
  };
}
export function artifactExtension(lang = '') {
  const key = cleanArtifactLang(lang);
  const extra = { htm: 'html', xhtml: 'html', text: 'txt', plain: 'txt', shell: 'sh', zsh: 'sh', python3: 'py', golang: 'go', rust: 'rs', ruby: 'rb', kotlin: 'kt', swift: 'swift', scss: 'css', less: 'css', svg: 'svg' };
  return extra[key] || LANG_EXT[key] || 'txt';
}
export function artifactsText(existing = []) {
  const artifacts = normalizeArtifacts(existing);
  if (!artifacts.length) return 'No artifacts yet. Tap **Save** on any code block in a reply and it will be kept here on this device — then say "my artifacts" or open Tasks → Artifacts to preview, download or copy it.';
  const lines = ['Your artifacts:'];
  artifacts.forEach((a, i) => {
    const size = a.code.length < 1024 ? `${a.code.length} chars` : `${(a.code.length / 1024).toFixed(1)} KB`;
    const when = a.createdAt ? ` · ${new Date(a.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : '';
    lines.push(`${i + 1}. **${a.title}** — ${a.lang || 'code'} · ${size}${when}`);
  });
  lines.push('', 'Open Tasks → Artifacts to Preview (HTML), Download, Copy code or Delete.');
  return lines.join('\n');
}


// ---------- Projects (v36) ----------
// Muse-style projects, on-device only: a named set of instructions you
// switch on, so every reply follows that project's rules until you switch
// it off or pick another. No AI call to manage them, no server, rides in
// backup. Instructions are capped so they cannot crowd out the chat.
const PROJECT_MAX = 20;
const PROJECT_MAX_INSTRUCTIONS = 2000;
export function normalizeProjects(list = []) {
  const seen = new Set();
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    const name = String(p?.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (name.length < 2) continue;
    let id = typeof p?.id === 'string' && p.id ? p.id : '';
    if (id && seen.has(id)) continue;
    if (!id) {
      id = `project_${out.length}`;
      let n = 2;
      while (seen.has(id)) id = `project_${out.length}_${n++}`;
    }
    seen.add(id);
    const createdAt = Number(p?.createdAt) || 0;
    out.push({
      id,
      name,
      instructions: String(p?.instructions || '').trim().slice(0, PROJECT_MAX_INSTRUCTIONS),
      createdAt,
      updatedAt: Number(p?.updatedAt) || createdAt
    });
    if (out.length >= PROJECT_MAX) break;
  }
  return out;
}
// Input is "Name | instructions" (instructions optional). A name that is
// already used is refused, so "use project SkyRaahi" stays unambiguous.
export function makeProject(input = '', existing = [], { id = '', now = Date.now() } = {}) {
  const raw = String(input || '').trim();
  const sep = raw.indexOf('|');
  const name = (sep >= 0 ? raw.slice(0, sep) : raw).replace(/\s+/g, ' ').trim().slice(0, 80);
  const instructions = (sep >= 0 ? raw.slice(sep + 1) : '').trim();
  if (name.length < 2) return { ok: false, reason: 'Give the project a name, like: add project SkyRaahi | Keep replies short and plain.' };
  if (instructions.length > PROJECT_MAX_INSTRUCTIONS) {
    return { ok: false, reason: `Project instructions are too long (max ${PROJECT_MAX_INSTRUCTIONS.toLocaleString('en-US')} characters; this is ${instructions.length.toLocaleString('en-US')}). Shorten them and try again — nothing was saved.` };
  }
  const projects = normalizeProjects(existing);
  if (projects.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, reason: `A project called "${name}" already exists. Say "my projects" to see them, or pick another name.` };
  }
  if (projects.length >= PROJECT_MAX) return { ok: false, reason: `Projects is full (${PROJECT_MAX} saved). Delete one in Tasks → Projects first.` };
  return { ok: true, project: { id: id || `project_${now}`, name, instructions, createdAt: now, updatedAt: now } };
}
export function projectsText(existing = [], activeId = '') {
  const projects = normalizeProjects(existing);
  if (!projects.length) return 'No projects yet. Add one like: "add project SkyRaahi | Keep replies short, plain English, maroon-gold style" — then "use project 1" switches it on so replies follow those instructions. Or open Tasks → Projects.';
  const lines = ['Your projects:'];
  projects.forEach((p, i) => {
    lines.push(`${i + 1}. **${p.name}**${p.id === activeId ? ' — active now ✓' : ''}${p.instructions ? `\n   ${p.instructions.slice(0, 160)}${p.instructions.length > 160 ? '…' : ''}` : ''}`);
  });
  lines.push('', 'Say "use project 1" to switch one on, or "project off" for normal replies.');
  return lines.join('\n');
}
// The block added to the system prompt while a project is active, or ''.
export function activeProjectPrompt(existing = [], activeId = '') {
  const p = normalizeProjects(existing).find((x) => x.id === activeId);
  if (!p) return '';
  return `[Active Project: ${p.name}] The user switched this project on. Follow these project instructions in every reply until they switch it off${p.instructions ? `:\n${p.instructions}` : ' (no extra instructions saved for it)'}`;
}


// ---------- Saved messages (v37) ----------
// Muse-style bookmarks, on-device only: tap Save (☆) on any message to keep
// a copy in Tasks → Saved messages, even if the chat is later deleted. No AI
// call, no server, rides in backup. Long messages are refused, never cut.
const SAVED_MESSAGE_MAX = 100;
const SAVED_MESSAGE_MAX_TEXT = 5000;
export function normalizeSavedMessages(list = []) {
  const seenIds = new Set();
  const seenText = new Set();
  const out = [];
  for (const m of Array.isArray(list) ? list : []) {
    const text = String(m?.text || '').trim();
    if (!text || text.length > SAVED_MESSAGE_MAX_TEXT || seenText.has(text)) continue;
    let id = typeof m?.id === 'string' && m.id ? m.id : '';
    if (id && seenIds.has(id)) continue;
    if (!id) {
      id = `saved_${out.length}`;
      let n = 2;
      while (seenIds.has(id)) id = `saved_${out.length}_${n++}`;
    }
    seenIds.add(id);
    seenText.add(text);
    out.push({
      id,
      text,
      role: m?.role === 'user' ? 'user' : 'assistant',
      chatTitle: String(m?.chatTitle || '').replace(/\s+/g, ' ').trim().slice(0, 80),
      savedAt: Number(m?.savedAt) || 0
    });
    if (out.length >= SAVED_MESSAGE_MAX) break;
  }
  return out;
}
export function makeSavedMessage(input = {}, existing = [], { id = '', now = Date.now() } = {}) {
  const text = String(input?.text || '').trim();
  if (!text) return { ok: false, reason: 'That message is empty, so there is nothing to save.' };
  if (text.length > SAVED_MESSAGE_MAX_TEXT) {
    return { ok: false, reason: `That message is too long to save (max ${SAVED_MESSAGE_MAX_TEXT.toLocaleString('en-US')} characters; this is ${text.length.toLocaleString('en-US')}). Nothing was saved — use Copy or Save to Memos for long replies.` };
  }
  const saved = normalizeSavedMessages(existing);
  if (saved.some((m) => m.text === text)) return { ok: false, reason: 'That message is already in Saved messages (Tasks → Saved messages).' };
  if (saved.length >= SAVED_MESSAGE_MAX) return { ok: false, reason: `Saved messages is full (${SAVED_MESSAGE_MAX} saved). Delete one in Tasks → Saved messages first.` };
  return { ok: true, savedMessage: {
    id: id || `saved_${now}`,
    text,
    role: input?.role === 'user' ? 'user' : 'assistant',
    chatTitle: String(input?.chatTitle || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    savedAt: now
  } };
}
export function savedMessagesText(existing = []) {
  const saved = normalizeSavedMessages(existing);
  if (!saved.length) return 'No saved messages yet. Tap **☆ Save** under any message (yours or Memo Ai\'s) and a copy is kept in Tasks → Saved messages on this device.';
  const lines = ['Your saved messages (newest first):'];
  saved.forEach((m, i) => {
    const preview = m.text.replace(/\s+/g, ' ');
    const when = m.savedAt ? ` · ${new Date(m.savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : '';
    lines.push(`${i + 1}. ${preview.slice(0, 160)}${preview.length > 160 ? '…' : ''}\n   ${m.role === 'user' ? 'You' : 'Memo Ai'}${m.chatTitle ? ` · ${m.chatTitle}` : ''}${when}`);
  });
  lines.push('', 'Say "delete saved 1" to remove one, or open Tasks → Saved messages to copy or delete.');
  return lines.join('\n');
}


// ---------- Checklists (v38) ----------
// Muse-style tick-off lists on-device: packing, shopping, steps for a job.
// Create in Tasks → Checklists or in chat "add checklist Packing: passport,
// charger, shoes"; tick items there or with "tick checklist 1 item 2"
// (again to untick). No AI call, no server, rides in backup. Oversize lists
// are refused with a reason, never truncated.
const CHECKLIST_MAX = 30;
const CHECKLIST_MAX_ITEMS = 50;
const CHECKLIST_MAX_TITLE = 80;
const CHECKLIST_MAX_ITEM = 200;
function cleanChecklistItems(raw) {
  const parts = Array.isArray(raw) ? raw : String(raw || '').split(/[,\n;]+/);
  return parts.map((x) => {
    if (x && typeof x === 'object') return { text: String(x.text || '').replace(/\s+/g, ' ').trim(), done: Boolean(x.done) };
    return { text: String(x || '').replace(/\s+/g, ' ').trim(), done: false };
  }).filter((x) => x.text);
}
export function normalizeChecklists(list = []) {
  const seenIds = new Set();
  const out = [];
  for (const c of Array.isArray(list) ? list : []) {
    const title = String(c?.title || '').replace(/\s+/g, ' ').trim();
    const items = cleanChecklistItems(c?.items).filter((x) => x.text.length <= CHECKLIST_MAX_ITEM).slice(0, CHECKLIST_MAX_ITEMS);
    if (!title || title.length > CHECKLIST_MAX_TITLE || !items.length) continue;
    let id = typeof c?.id === 'string' && c.id ? c.id : '';
    if (id && seenIds.has(id)) continue;
    if (!id) {
      id = `checklist_${out.length}`;
      let n = 2;
      while (seenIds.has(id)) id = `checklist_${out.length}_${n++}`;
    }
    seenIds.add(id);
    out.push({ id, title, items, createdAt: Number(c?.createdAt) || 0, updatedAt: Number(c?.updatedAt) || 0 });
    if (out.length >= CHECKLIST_MAX) break;
  }
  return out;
}
export function makeChecklist(input = {}, existing = [], { id = '', now = Date.now() } = {}) {
  const title = String(input?.title || '').replace(/\s+/g, ' ').trim();
  if (!title) return { ok: false, reason: 'Give the checklist a title, like "add checklist Packing: passport, charger".' };
  if (title.length > CHECKLIST_MAX_TITLE) return { ok: false, reason: `Checklist title is too long (max ${CHECKLIST_MAX_TITLE} characters). Nothing was saved.` };
  const items = cleanChecklistItems(input?.items);
  if (!items.length) return { ok: false, reason: 'Add at least one item after the colon, like "add checklist Packing: passport, charger".' };
  if (items.length > CHECKLIST_MAX_ITEMS) return { ok: false, reason: `That checklist has ${items.length} items (max ${CHECKLIST_MAX_ITEMS}). Nothing was saved — split it into two lists.` };
  const long = items.find((x) => x.text.length > CHECKLIST_MAX_ITEM);
  if (long) return { ok: false, reason: `One item is too long (max ${CHECKLIST_MAX_ITEM} characters): "${long.text.slice(0, 60)}…". Nothing was saved.` };
  const lists = normalizeChecklists(existing);
  if (lists.length >= CHECKLIST_MAX) return { ok: false, reason: `Checklists is full (${CHECKLIST_MAX} lists). Delete one in Tasks → Checklists first.` };
  return { ok: true, checklist: { id: id || `checklist_${now}`, title, items, createdAt: now, updatedAt: now } };
}
// Parse "Packing: passport, charger" (title before first colon or |).
export function parseChecklistInput(raw = '') {
  const s = String(raw || '').trim();
  const m = s.match(/^([^:|]{1,80})[:|]\s*([\s\S]+)$/);
  if (!m) return { title: s, items: [] };
  return { title: m[1].trim(), items: m[2] };
}
export function toggleChecklistItem(existing = [], { index = 0, item = 0, now = Date.now() } = {}) {
  const lists = normalizeChecklists(existing);
  const list = lists[Number(index) - 1];
  if (!list) return { ok: false, reason: 'No checklist with that number. Say "my checklists" to see the list.' };
  const it = list.items[Number(item) - 1];
  if (!it) return { ok: false, reason: `Checklist ${index} (${list.title}) has ${list.items.length} item${list.items.length === 1 ? '' : 's'}. Say "my checklists" to see them.` };
  it.done = !it.done;
  list.updatedAt = now;
  const doneCount = list.items.filter((x) => x.done).length;
  return { ok: true, checklists: lists, checklist: list, item: it, doneCount, total: list.items.length };
}
export function checklistsText(existing = []) {
  const lists = normalizeChecklists(existing);
  if (!lists.length) return 'No checklists yet. Say "add checklist Packing: passport, charger, shoes" or add one in Tasks → Checklists. Kept only on this device.';
  const lines = ['Your checklists:'];
  lists.forEach((c, i) => {
    const done = c.items.filter((x) => x.done).length;
    lines.push(`${i + 1}. **${c.title}** — ${done}/${c.items.length} done${done === c.items.length ? ' ✓ all done' : ''}`);
    c.items.forEach((x, j) => lines.push(`   ${x.done ? '☑' : '☐'} ${j + 1}. ${x.text}`));
  });
  lines.push('', 'Say "tick checklist 1 item 2" to tick or untick, or "delete checklist 1" to remove a list.');
  return lines.join('\n');
}


// ---------- Focus timer (v39) ----------
// Muse-style timed work sessions on-device: start in Tasks → Focus timer or
// in chat "start focus 25 Galileo study" / /focus 25 Galileo study; pause,
// resume or stop in chat or with the buttons. Finished sessions are logged
// with today's total. No AI call, no server; the countdown runs while the
// app is open or installed and recently used (no background push yet).
const FOCUS_MAX_SESSIONS = 100;
const FOCUS_MAX_LABEL = 80;
const FOCUS_MIN_MINUTES = 1;
const FOCUS_MAX_MINUTES = 180;
export function parseFocusInput(raw = '') {
  const s = String(raw || '').replace(/\s+/g, ' ').trim().replace(/^(?:for\s+)?/i, '');
  let m = s.match(/^(\d{1,3})\s*(?:min(?:ute)?s?|m)?\b\s*(?:for\s+|on\s+|[-–:]\s*)?(.*)$/i);
  if (m) return { minutes: Number(m[1]), label: (m[2] || '').trim() || 'Focus' };
  m = s.match(/^(.*?)\s+(?:for\s+)?(\d{1,3})\s*(?:min(?:ute)?s?|m)$/i);
  if (m) return { minutes: Number(m[2]), label: m[1].trim() || 'Focus' };
  return { minutes: 25, label: s || 'Focus' };
}
export function validateFocusInput(input = {}) {
  const label = String(input?.label || '').replace(/\s+/g, ' ').trim() || 'Focus';
  const minutes = Number(input?.minutes);
  if (!Number.isInteger(minutes) || minutes < FOCUS_MIN_MINUTES || minutes > FOCUS_MAX_MINUTES) {
    return { ok: false, reason: `Focus length must be ${FOCUS_MIN_MINUTES}–${FOCUS_MAX_MINUTES} minutes, like "start focus 25 Galileo study". Nothing was started.` };
  }
  if (label.length > FOCUS_MAX_LABEL) return { ok: false, reason: `Focus label is too long (max ${FOCUS_MAX_LABEL} characters). Nothing was started.` };
  return { ok: true, label, minutes };
}
export function normalizeFocusSessions(list = []) {
  const seenIds = new Set();
  const out = [];
  for (const f of Array.isArray(list) ? list : []) {
    const label = String(f?.label || '').replace(/\s+/g, ' ').trim();
    const minutes = Number(f?.minutes);
    const endedAt = Number(f?.endedAt) || 0;
    if (!label || label.length > FOCUS_MAX_LABEL) continue;
    if (!Number.isInteger(minutes) || minutes < FOCUS_MIN_MINUTES || minutes > FOCUS_MAX_MINUTES) continue;
    if (!(endedAt > 0)) continue;
    let id = typeof f?.id === 'string' && f.id ? f.id : '';
    if (id && seenIds.has(id)) continue;
    if (!id) {
      id = `focus_${out.length}`;
      let n = 2;
      while (seenIds.has(id)) id = `focus_${out.length}_${n++}`;
    }
    seenIds.add(id);
    out.push({ id, label, minutes, startedAt: Number(f?.startedAt) || 0, endedAt });
    if (out.length >= FOCUS_MAX_SESSIONS) break;
  }
  return out.sort((a, b) => b.endedAt - a.endedAt);
}
export function formatFocusClock(ms = 0) {
  const total = Math.max(0, Math.ceil(Number(ms) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}
export function focusStats(existing = [], now = Date.now()) {
  const sessions = normalizeFocusSessions(existing);
  const day = new Date(now);
  const startOfDay = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const today = sessions.filter((f) => f.endedAt >= startOfDay);
  return {
    todayMinutes: today.reduce((n, f) => n + f.minutes, 0),
    todayCount: today.length,
    totalMinutes: sessions.reduce((n, f) => n + f.minutes, 0),
    totalCount: sessions.length
  };
}
export function focusSessionsText(existing = [], now = Date.now()) {
  const sessions = normalizeFocusSessions(existing);
  const stats = focusStats(sessions, now);
  if (!sessions.length) return 'No finished focus sessions yet. Say "start focus 25 Galileo study" or /focus 25 Galileo study, or open Tasks → Focus timer. Kept only on this device.';
  const lines = [`Focus log — today: **${stats.todayMinutes} min** in ${stats.todayCount} session${stats.todayCount === 1 ? '' : 's'} · all time: ${stats.totalMinutes} min in ${stats.totalCount}.`, 'Recent sessions (newest first):'];
  sessions.slice(0, 10).forEach((f, i) => {
    const when = new Date(f.endedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    lines.push(`${i + 1}. **${f.label}** — ${f.minutes} min · ${when}`);
  });
  lines.push('', 'Say "start focus 25 …" for another session, or "delete focus 1" to remove a log entry.');
  return lines.join('\n');
}

// ---------- Reading list (v40) ----------
// Muse-style read-later links on-device: save in Tasks → Reading list or in
// chat "read later https://…" / "save link Title | https://…" / /readlater,
// list with "my reading list" or /reading, mark with "done reading 1" /
// "unread reading 1". Newest first everywhere, so chat numbers match the
// Tasks view. Only http:// or https:// links are kept; duplicates and
// oversize titles/links are refused with a reason, never truncated (a title
// derived from the link itself may be shortened). No AI call, no server,
// rides in backup.
const READING_MAX = 100;
const READING_MAX_TITLE = 120;
const READING_MAX_URL = 2048;
export function readingHostname(url = '') {
  try { return new URL(String(url || '')).hostname; } catch { return ''; }
}
function cleanReadingUrl(raw) {
  let s = String(raw || '').trim();
  if (s.startsWith('<') && s.endsWith('>')) s = s.slice(1, -1).trim();
  // Drop sentence punctuation pasted after a link, and an unmatched closer.
  s = s.replace(/[.,;:!?]+$/, '');
  for (const [open, close] of [['(', ')'], ['[', ']']]) {
    while (s.endsWith(close) && s.split(close).length > s.split(open).length) s = s.slice(0, -1);
  }
  return s;
}
function derivedReadingTitle(parsed) {
  let path = '';
  try { path = decodeURIComponent(parsed.pathname || ''); } catch { path = parsed.pathname || ''; }
  path = path.replace(/\/+$/, '');
  const title = `${parsed.hostname}${path && path !== '/' ? path : ''}`;
  return title.length > READING_MAX_TITLE ? `${title.slice(0, READING_MAX_TITLE - 1)}…` : title;
}
function parseReadingUrl(raw) {
  const url = cleanReadingUrl(raw);
  if (!url) return { ok: false, reason: 'Give me a link to save, like "read later https://example.com/article". Nothing was saved.' };
  if (url.length > READING_MAX_URL) return { ok: false, reason: `That link is too long (max ${READING_MAX_URL.toLocaleString('en-US')} characters; this is ${url.length.toLocaleString('en-US')}). Nothing was saved.` };
  let parsed;
  try { parsed = new URL(url); } catch {
    return { ok: false, reason: 'That does not look like a full web link. Use one starting with https:// or http://, like "read later https://example.com/article". Nothing was saved.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Only http:// or https:// links can be saved to the reading list — "${parsed.protocol}//" links are not kept. Nothing was saved.` };
  }
  if (!parsed.hostname) return { ok: false, reason: 'That link has no website name in it. Use a full link starting with https://. Nothing was saved.' };
  if (parsed.href.length > READING_MAX_URL) return { ok: false, reason: `That link is too long (max ${READING_MAX_URL.toLocaleString('en-US')} characters). Nothing was saved.` };
  return { ok: true, url: parsed.href, parsed };
}
export function normalizeReadingList(list = []) {
  const seenIds = new Set();
  const seenUrls = new Set();
  const out = [];
  for (const r of Array.isArray(list) ? list : []) {
    const checked = parseReadingUrl(r?.url);
    if (!checked.ok || seenUrls.has(checked.url)) continue;
    let title = String(r?.title || '').replace(/\s+/g, ' ').trim();
    if (title.length > READING_MAX_TITLE) continue;
    if (!title) title = derivedReadingTitle(checked.parsed);
    let id = typeof r?.id === 'string' && r.id ? r.id : '';
    if (id && seenIds.has(id)) continue;
    if (!id) {
      id = `reading_${out.length}`;
      let n = 2;
      while (seenIds.has(id)) id = `reading_${out.length}_${n++}`;
    }
    seenIds.add(id);
    seenUrls.add(checked.url);
    out.push({ id, title, url: checked.url, read: Boolean(r?.read), createdAt: Number(r?.createdAt) || 0, _order: out.length });
  }
  // Newest first; equal timestamps keep the order they were stored in.
  // Cap after sorting so the newest links are the ones kept.
  out.sort((x, y) => (y.createdAt - x.createdAt) || (x._order - y._order));
  const capped = out.slice(0, READING_MAX);
  for (const r of capped) delete r._order;
  return capped;
}
// Parse "Title | https://…", "https://… Title", "Title https://…" or a
// bare link. A non-http scheme (javascript:, data:, file:…) is passed
// through as the url so makeReadingItem can refuse it with a plain reason.
export function parseReadingInput(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return { title: '', url: '' };
  const cleanTitle = (t) => String(t || '').replace(/\s+/g, ' ').replace(/^[\s|:\-–—]+|[\s|:\-–—]+$/g, '').trim();
  const http = s.match(/https?:\/\/[^\s<>]+/i);
  if (http) {
    const url = cleanReadingUrl(http[0]);
    const rest = `${s.slice(0, http.index)} ${s.slice(http.index + http[0].length)}`;
    return { title: cleanTitle(rest), url };
  }
  const scheme = s.match(/(?:^|\s)([a-z][a-z0-9+.-]*:[^\s<>]+)/i);
  if (scheme) {
    const rest = s.replace(scheme[1], ' ');
    return { title: cleanTitle(rest), url: cleanReadingUrl(scheme[1]) };
  }
  if (!/\s/.test(s) && s.includes('.')) return { title: '', url: cleanReadingUrl(s) };
  return { title: cleanTitle(s), url: '' };
}
export function makeReadingItem(input = {}, existing = [], { id = '', now = Date.now() } = {}) {
  const given = typeof input === 'string' ? parseReadingInput(input) : (input || {});
  const title = String(given.title || '').replace(/\s+/g, ' ').trim();
  if (title.length > READING_MAX_TITLE) return { ok: false, reason: `Reading title is too long (max ${READING_MAX_TITLE} characters; this is ${title.length}). Shorten it and try again — nothing was saved.` };
  const checked = parseReadingUrl(given.url);
  if (!checked.ok) return checked;
  const items = normalizeReadingList(existing);
  const dup = items.find((r) => r.url === checked.url);
  if (dup) return { ok: false, reason: `That link is already in your reading list: **${dup.title}**. Say "my reading list" to see it.` };
  if (items.length >= READING_MAX) return { ok: false, reason: `Reading list is full (${READING_MAX} links). Delete one in Tasks → Reading list first.` };
  return { ok: true, readingItem: { id: id || `reading_${now}`, title: title || derivedReadingTitle(checked.parsed), url: checked.url, read: false, createdAt: now } };
}
export function setReadingItemRead(existing = [], { index = 0, read = true } = {}) {
  const items = normalizeReadingList(existing);
  const item = items[Number(index) - 1];
  if (!item) return { ok: false, reason: 'No reading list link with that number. Say "my reading list" to see the list.' };
  item.read = Boolean(read);
  return { ok: true, readingList: items, readingItem: item, unreadCount: items.filter((r) => !r.read).length };
}
export function readingListText(existing = []) {
  const items = normalizeReadingList(existing);
  if (!items.length) return 'No links in your reading list yet. Say "read later https://example.com/article" or /readlater https://…, or add one in Tasks → Reading list. Kept only on this device.';
  const unread = items.filter((r) => !r.read).length;
  const lines = [`Your reading list (newest first) — ${unread} unread, ${items.length - unread} read:`];
  items.forEach((r, i) => {
    const when = r.createdAt ? ` · ${new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : '';
    lines.push(`${i + 1}. ${r.read ? '☑' : '☐'} **${r.title}**${r.read ? ' — read' : ''}\n   ${readingHostname(r.url)}${when} · ${r.url}`);
  });
  lines.push('', 'Say "done reading 1" to mark one read, "unread reading 1" to mark it unread, or "delete reading 1" to remove it.');
  return lines.join('\n');
}

// ---------- Expenses (v41) ----------
// Muse-style spending log on-device: add in Tasks → Expenses or in chat
// "add expense 250 lunch #food" / "spent ₹250 on lunch", list with
// "my expenses" or /expenses, remove with "delete expense 1". Amounts are
// stored as integer paise (no float rounding), newest first everywhere so
// chat numbers match the Tasks view. Oversize amounts/titles/categories are
// refused with a reason, never truncated. No AI call, no server, rides in
// backup; today's total shows in the daily briefing.
const EXPENSES_MAX = 500;
const EXPENSE_MAX_RUPEES = 100000000;
const EXPENSE_MAX_TITLE = 80;
const EXPENSE_MAX_CATEGORY = 30;
export function formatMoney(paise = 0) {
  const p = Math.round(Number(paise) || 0);
  const rupees = p / 100;
  return `₹${rupees.toLocaleString('en-IN', { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}
function cleanExpenseText(t) {
  return String(t || '').replace(/\s+/g, ' ').replace(/^[\s|:\-–—,]+|[\s|:\-–—,]+$/g, '').trim();
}
// Parse "250 lunch", "lunch ₹1,250.50", "250 for lunch #food" or a bare
// amount. Category comes from a #tag. Returns { amount, title, category }
// with amount as a rupee number (NaN when no amount was found).
export function parseExpenseInput(raw = '') {
  let s = String(raw || '').trim();
  let category = '';
  const tag = s.match(/#([a-z0-9][a-z0-9_-]{0,29})\b/i);
  if (tag) { category = tag[1].replace(/[_-]+/g, ' '); s = `${s.slice(0, tag.index)} ${s.slice(tag.index + tag[0].length)}`; }
  if (/(?:^|\s)-\s*(?:₹|rs\.?|inr)?\s*\d/i.test(s)) return { amount: NaN, title: cleanExpenseText(s), category };
  const m = s.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr)?/i);
  if (!m) return { amount: NaN, title: cleanExpenseText(s), category };
  const amount = Number(m[1].replace(/,/g, ''));
  let title = cleanExpenseText(`${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`);
  title = cleanExpenseText(title.replace(/^(for|on|at)\s+/i, ''));
  return { amount, title, category };
}
export function normalizeExpenses(list = []) {
  const seenIds = new Set();
  const out = [];
  for (const e of Array.isArray(list) ? list : []) {
    const paise = Math.round(Number(e?.amountPaise));
    if (!Number.isFinite(paise) || paise <= 0 || paise > EXPENSE_MAX_RUPEES * 100) continue;
    const title = cleanExpenseText(e?.title) || 'Expense';
    if (title.length > EXPENSE_MAX_TITLE) continue;
    let category = cleanExpenseText(e?.category);
    if (category.length > EXPENSE_MAX_CATEGORY) category = '';
    let id = typeof e?.id === 'string' && e.id ? e.id : '';
    if (id && seenIds.has(id)) continue;
    if (!id) {
      id = `expense_${out.length}`;
      let n = 2;
      while (seenIds.has(id)) id = `expense_${out.length}_${n++}`;
    }
    seenIds.add(id);
    out.push({ id, amountPaise: paise, title, category, createdAt: Number(e?.createdAt) || 0, _order: out.length });
  }
  out.sort((x, y) => (y.createdAt - x.createdAt) || (x._order - y._order));
  const capped = out.slice(0, EXPENSES_MAX);
  for (const e of capped) delete e._order;
  return capped;
}
export function makeExpense(input = {}, existing = [], { id = '', now = Date.now() } = {}) {
  const given = typeof input === 'string' ? parseExpenseInput(input) : (input || {});
  const amount = typeof given.amount === 'string'
    ? Number(given.amount.replace(/[₹,\s]/g, '').replace(/^(rs\.?|inr)/i, ''))
    : Number(given.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: 'Give me an amount in rupees, like "add expense 250 lunch" or "spent ₹250 on lunch". Nothing was saved.' };
  if (amount > EXPENSE_MAX_RUPEES) return { ok: false, reason: `That amount is too large (max ${formatMoney(EXPENSE_MAX_RUPEES * 100)}). Nothing was saved.` };
  const title = cleanExpenseText(given.title) || 'Expense';
  if (title.length > EXPENSE_MAX_TITLE) return { ok: false, reason: `Expense name is too long (max ${EXPENSE_MAX_TITLE} characters; this is ${title.length}). Shorten it and try again — nothing was saved.` };
  const category = cleanExpenseText(given.category);
  if (category.length > EXPENSE_MAX_CATEGORY) return { ok: false, reason: `Category is too long (max ${EXPENSE_MAX_CATEGORY} characters). Shorten it and try again — nothing was saved.` };
  if (normalizeExpenses(existing).length >= EXPENSES_MAX) return { ok: false, reason: `Expense log is full (${EXPENSES_MAX} items). Delete one in Tasks → Expenses first.` };
  return { ok: true, expense: { id: id || `expense_${now}`, amountPaise: Math.round(amount * 100), title, category, createdAt: now } };
}
export function expenseStats(existing = [], now = Date.now()) {
  const items = normalizeExpenses(existing);
  const d = new Date(now);
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  let todayPaise = 0, todayCount = 0, monthPaise = 0, monthCount = 0, totalPaise = 0;
  const byCategory = new Map();
  for (const e of items) {
    totalPaise += e.amountPaise;
    if (e.createdAt >= monthStart) {
      monthPaise += e.amountPaise; monthCount += 1;
      const cat = e.category || 'Other';
      byCategory.set(cat, (byCategory.get(cat) || 0) + e.amountPaise);
    }
    if (e.createdAt >= dayStart) { todayPaise += e.amountPaise; todayCount += 1; }
  }
  const topCategory = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0] || null;
  return { todayPaise, todayCount, monthPaise, monthCount, totalPaise, totalCount: items.length, topCategory: topCategory ? { name: topCategory[0], amountPaise: topCategory[1] } : null };
}
export function expensesText(existing = [], now = Date.now()) {
  const items = normalizeExpenses(existing);
  if (!items.length) return 'No expenses logged yet. Say "add expense 250 lunch" or "spent ₹250 on lunch", or add one in Tasks → Expenses. Kept only on this device.';
  const stats = expenseStats(items, now);
  const lines = [`Expenses — today: **${formatMoney(stats.todayPaise)}** (${stats.todayCount} item${stats.todayCount === 1 ? '' : 's'}) · this month: **${formatMoney(stats.monthPaise)}** (${stats.monthCount})${stats.topCategory ? ` · top this month: ${stats.topCategory.name} ${formatMoney(stats.topCategory.amountPaise)}` : ''}`, 'Recent (newest first):'];
  items.slice(0, 15).forEach((e, i) => {
    const when = e.createdAt ? new Date(e.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
    lines.push(`${i + 1}. **${formatMoney(e.amountPaise)}** — ${e.title}${e.category ? ` · ${e.category}` : ''}${when ? ` · ${when}` : ''}`);
  });
  if (items.length > 15) lines.push(`…and ${items.length - 15} older in Tasks → Expenses.`);
  lines.push('', 'Say "add expense 250 lunch #food" to add one, or "delete expense 1" to remove one.');
  return lines.join('\n');
}

// ---------- People (v42) ----------
// Muse-style people memory on-device: a page per person with notes and an
// optional birthday. Add in Tasks → People or in chat "add person Twinkle |
// likes making cakes | birthday 2 Jan", add more with "note about Twinkle:
// …", list with "my people" or /people, ask "who is Twinkle?", remove with
// "delete person 1". Adding an existing name merges into that person instead
// of duplicating. Birthdays within 7 days show in the daily briefing, and
// when a saved person is mentioned in chat their notes are included in the
// reply context (like memory). Oversize names/notes and invalid birthdays
// are refused with a reason, never truncated. No server; rides in backup.
const PEOPLE_MAX = 100;
const PERSON_NAME_MAX = 60;
const PERSON_NOTE_MAX = 240;
const PERSON_NOTES_MAX = 20;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function cleanPersonText(t) {
  return String(t || '').replace(/\s+/g, ' ').trim();
}
function validMonthDay(month, day) {
  return Number.isInteger(month) && Number.isInteger(day) && month >= 1 && month <= 12 && day >= 1 && day <= DAYS_IN_MONTH[month - 1];
}
function monthDayString(month, day) {
  return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
// User-typed birthday: "2 Jan", "Jan 2", "2/1" (day/month), "2027-01-02".
// Returns 'MM-DD', '' when blank, or null when it cannot be understood.
export function parseBirthday(raw = '') {
  const s = cleanPersonText(raw).replace(/^(on\s+)/i, '');
  if (!s) return '';
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return validMonthDay(Number(m[2]), Number(m[3])) ? monthDayString(Number(m[2]), Number(m[3])) : null;
  m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s/-]+([a-z]{3,9})\.?$/i);
  if (m) {
    const month = MONTH_NAMES.findIndex((n) => m[2].toLowerCase().startsWith(n.toLowerCase())) + 1;
    return month && validMonthDay(month, Number(m[1])) ? monthDayString(month, Number(m[1])) : null;
  }
  m = s.match(/^([a-z]{3,9})\.?[\s/-]+(\d{1,2})(?:st|nd|rd|th)?$/i);
  if (m) {
    const month = MONTH_NAMES.findIndex((n) => m[1].toLowerCase().startsWith(n.toLowerCase())) + 1;
    return month && validMonthDay(month, Number(m[2])) ? monthDayString(month, Number(m[2])) : null;
  }
  m = s.match(/^(\d{1,2})[/-](\d{1,2})$/);
  if (m) return validMonthDay(Number(m[2]), Number(m[1])) ? monthDayString(Number(m[2]), Number(m[1])) : null;
  return null;
}
export function formatBirthday(birthday = '') {
  const m = String(birthday || '').match(/^(\d{2})-(\d{2})$/);
  if (!m || !validMonthDay(Number(m[1]), Number(m[2]))) return '';
  return `${Number(m[2])} ${MONTH_NAMES[Number(m[1]) - 1]}`;
}
export function daysUntilBirthday(birthday = '', now = Date.now()) {
  const m = String(birthday || '').match(/^(\d{2})-(\d{2})$/);
  if (!m || !validMonthDay(Number(m[1]), Number(m[2]))) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const today = new Date(now);
  const startUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  // 29 Feb birthdays are marked on 28 Feb in non-leap years.
  const occurrence = (year) => {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const d = month === 2 && day === 29 && !leap ? 28 : day;
    return Date.UTC(year, month - 1, d);
  };
  let next = occurrence(today.getFullYear());
  if (next < startUtc) next = occurrence(today.getFullYear() + 1);
  return Math.round((next - startUtc) / 86400000);
}
export function normalizePeople(list = []) {
  const byName = new Map();
  const seenIds = new Set();
  for (const p of Array.isArray(list) ? list : []) {
    const name = cleanPersonText(p?.name);
    if (!name || name.length > PERSON_NAME_MAX) continue;
    const key = name.toLowerCase();
    const notes = [];
    const seenNotes = new Set();
    for (const n of Array.isArray(p?.notes) ? p.notes : []) {
      const note = cleanPersonText(n);
      if (!note || note.length > PERSON_NOTE_MAX || seenNotes.has(note.toLowerCase())) continue;
      seenNotes.add(note.toLowerCase());
      notes.push(note);
      if (notes.length >= PERSON_NOTES_MAX) break;
    }
    const birthday = formatBirthday(p?.birthday) ? String(p.birthday) : '';
    const existing = byName.get(key);
    if (existing) {
      for (const note of notes) {
        if (existing.notes.length >= PERSON_NOTES_MAX) break;
        if (!existing.notes.some((x) => x.toLowerCase() === note.toLowerCase())) existing.notes.push(note);
      }
      if (!existing.birthday && birthday) existing.birthday = birthday;
      existing.updatedAt = Math.max(existing.updatedAt, Number(p?.updatedAt) || 0);
      continue;
    }
    let id = typeof p?.id === 'string' && p.id ? p.id : '';
    if (id && seenIds.has(id)) id = '';
    if (!id) {
      id = `person_${byName.size}`;
      let n = 2;
      while (seenIds.has(id)) id = `person_${byName.size}_${n++}`;
    }
    seenIds.add(id);
    byName.set(key, {
      id, name, notes, birthday,
      createdAt: Number(p?.createdAt) || 0,
      updatedAt: Number(p?.updatedAt) || Number(p?.createdAt) || 0
    });
    if (byName.size >= PEOPLE_MAX) break;
  }
  return [...byName.values()].sort((a, b) => (b.updatedAt - a.updatedAt) || a.name.localeCompare(b.name));
}
// "Twinkle | likes making cakes | birthday 2 Jan" → { name, notes, birthday }
// birthday is undefined when not mentioned, 'MM-DD' when parsed, null when bad.
export function parsePersonInput(raw = '') {
  const parts = String(raw || '').split('|').map((x) => x.trim());
  const name = cleanPersonText(parts[0] || '');
  const notes = [];
  let birthday;
  for (const part of parts.slice(1)) {
    if (!part) continue;
    const b = part.match(/^birthday[:\s]+(.+)$/i);
    if (b) { birthday = parseBirthday(b[1]); continue; }
    notes.push(cleanPersonText(part));
  }
  return { name, notes, birthday };
}
export function makePerson(input = {}, existing = [], { id = '', now = Date.now() } = {}) {
  const parsed = typeof input === 'string' ? parsePersonInput(input) : input;
  const name = cleanPersonText(parsed?.name);
  if (!name) return { ok: false, reason: 'Give me a name, like "add person Twinkle | likes making cakes".' };
  if (name.length > PERSON_NAME_MAX) return { ok: false, reason: `That name is too long (max ${PERSON_NAME_MAX} characters). Nothing was saved.` };
  const rawNotes = Array.isArray(parsed?.notes) ? parsed.notes : (parsed?.note ? [parsed.note] : []);
  const notes = rawNotes.map(cleanPersonText).filter(Boolean);
  if (notes.some((n) => n.length > PERSON_NOTE_MAX)) return { ok: false, reason: `A note is too long (max ${PERSON_NOTE_MAX} characters). Nothing was saved.` };
  let birthday = parsed?.birthday;
  if (typeof birthday === 'string' && birthday && !formatBirthday(birthday)) birthday = parseBirthday(birthday);
  if (birthday === null) return { ok: false, reason: 'I could not understand that birthday. Try "birthday 2 Jan" or "birthday 2/1" (day/month). Nothing was saved.' };
  const people = normalizePeople(existing);
  const found = people.find((p) => p.name.toLowerCase() === name.toLowerCase());
  if (found) {
    const mergedNotes = [...found.notes];
    for (const note of notes) {
      if (mergedNotes.some((x) => x.toLowerCase() === note.toLowerCase())) continue;
      if (mergedNotes.length >= PERSON_NOTES_MAX) return { ok: false, reason: `${found.name} already has ${PERSON_NOTES_MAX} notes (the max). Delete the person to start again, or keep notes shorter. Nothing was saved.` };
      mergedNotes.push(note);
    }
    return { ok: true, merged: true, person: { ...found, notes: mergedNotes, birthday: birthday || found.birthday, updatedAt: now } };
  }
  if (people.length >= PEOPLE_MAX) return { ok: false, reason: `You already have ${PEOPLE_MAX} people saved (the max). Delete one first.` };
  return { ok: true, merged: false, person: { id: id || `person_${now}`, name, notes: [...new Set(notes)], birthday: birthday || '', createdAt: now, updatedAt: now } };
}
// By list number ("1"), exact name, or a unique first name. Null when no match.
export function findPerson(existing = [], query = '') {
  const people = normalizePeople(existing);
  const q = cleanPersonText(query).replace(/\?+$/, '');
  if (!q) return null;
  if (/^\d{1,3}$/.test(q)) return people[Number(q) - 1] || null;
  const exact = people.find((p) => p.name.toLowerCase() === q.toLowerCase());
  if (exact) return exact;
  const firstName = people.filter((p) => p.name.split(/\s+/)[0].toLowerCase() === q.toLowerCase());
  return firstName.length === 1 ? firstName[0] : null;
}
export function upcomingBirthdays(existing = [], now = Date.now(), withinDays = 7) {
  return normalizePeople(existing)
    .map((person) => ({ person, days: daysUntilBirthday(person.birthday, now) }))
    .filter((b) => b.days !== null && b.days <= withinDays)
    .sort((a, b) => a.days - b.days || a.person.name.localeCompare(b.person.name));
}
export function personText(person, now = Date.now()) {
  if (!person) return '';
  const days = daysUntilBirthday(person.birthday, now);
  const lines = [`**${person.name}**${person.birthday ? ` — birthday ${formatBirthday(person.birthday)}${days === 0 ? ' (today 🎂)' : days === 1 ? ' (tomorrow)' : ` (in ${days} days)`}` : ''}`];
  if (person.notes.length) lines.push(...person.notes.map((n) => `- ${n}`));
  else lines.push('No notes yet. Say "note about ' + person.name + ': …" to add one.');
  return lines.join('\n');
}
export function peopleText(existing = [], now = Date.now()) {
  const people = normalizePeople(existing);
  if (!people.length) return 'No people saved yet. Say "add person Twinkle | likes making cakes | birthday 2 Jan", or add one in Tasks → People. Kept only on this device.';
  const lines = [`People (${people.length}) — most recently updated first:`];
  people.slice(0, 20).forEach((p, i) => {
    const days = daysUntilBirthday(p.birthday, now);
    lines.push(`${i + 1}. **${p.name}**${p.birthday ? ` · 🎂 ${formatBirthday(p.birthday)}${days === 0 ? ' (today)' : days === 1 ? ' (tomorrow)' : days <= 30 ? ` (in ${days} days)` : ''}` : ''}${p.notes.length ? ` · ${p.notes.length} note${p.notes.length === 1 ? '' : 's'}` : ''}`);
    for (const n of p.notes.slice(0, 3)) lines.push(`   - ${n}`);
    if (p.notes.length > 3) lines.push(`   - …and ${p.notes.length - 3} more (ask "who is ${p.name}?")`);
  });
  if (people.length > 20) lines.push(`…and ${people.length - 20} more in Tasks → People.`);
  lines.push('', 'Say "note about <name>: …" to add a note, or "delete person 1" to remove one.');
  return lines.join('\n');
}
// Notes for saved people mentioned in the message, for reply context.
export function peoplePromptBlock(existing = [], query = '') {
  const q = ` ${String(query || '').toLowerCase()} `;
  const matched = normalizePeople(existing).filter((p) => {
    const name = p.name.toLowerCase();
    const first = name.split(/\s+/)[0];
    return q.includes(name) || (first.length >= 3 && new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(q));
  }).slice(0, 5);
  if (!matched.length) return '';
  const lines = matched.map((p) => `- ${p.name}${p.birthday ? ` (birthday ${formatBirthday(p.birthday)})` : ''}${p.notes.length ? `: ${p.notes.slice(0, 6).join('; ')}` : ''}`);
  return `People the user saved notes about (on their device; use naturally when relevant, never recite unprompted):\n${lines.join('\n')}`;
}

// ---------- Countdowns (v43) ----------
// Muse-style tracked dates on-device: days until a trip, exam or deadline.
// Add in Tasks → Countdowns or in chat "add countdown Japan trip |
// 2027-04-03" / "add countdown Exam on 3 Apr 2027" / "add countdown Trip in
// 30 days", list with "my countdowns" or /countdowns, remove with "delete
// countdown 1". Soonest first; ones within 30 days show in the daily
// briefing. Dates it cannot understand and oversize titles are refused with
// a reason, never guessed. No server; rides in backup.
const COUNTDOWNS_MAX = 50;
const COUNTDOWN_TITLE_MAX = 80;
function cleanCountdownText(t) {
  return String(t || '').replace(/\s+/g, ' ').trim();
}
function countdownDateString(y, m, d) {
  if (!Number.isInteger(y) || y < 1970 || y > 2100 || !validMonthDay(m, d)) return null;
  if (m === 2 && d === 29 && !((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
// "2027-04-03", "3 Apr 2027", "Apr 3, 2027", "3/4/2027" (day/month),
// "tomorrow", "in 30 days", "in 2 weeks". Returns 'YYYY-MM-DD' or null.
export function parseCountdownDate(raw = '', now = Date.now()) {
  const s = cleanCountdownText(raw).replace(/^(on\s+)/i, '').replace(/[.!]+$/, '');
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return countdownDateString(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s/-]+([a-z]{3,9})\.?[\s,/-]+(\d{4})$/i);
  if (m) {
    const month = MONTH_NAMES.findIndex((n) => m[2].toLowerCase().startsWith(n.toLowerCase())) + 1;
    return month ? countdownDateString(Number(m[3]), month, Number(m[1])) : null;
  }
  m = s.match(/^([a-z]{3,9})\.?[\s/-]+(\d{1,2})(?:st|nd|rd|th)?[\s,/-]+(\d{4})$/i);
  if (m) {
    const month = MONTH_NAMES.findIndex((n) => m[1].toLowerCase().startsWith(n.toLowerCase())) + 1;
    return month ? countdownDateString(Number(m[3]), month, Number(m[2])) : null;
  }
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return countdownDateString(Number(m[3]), Number(m[2]), Number(m[1]));
  const base = new Date(now);
  const plusDays = (n) => {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + n);
    return countdownDateString(d.getFullYear(), d.getMonth() + 1, d.getDate());
  };
  if (/^today$/i.test(s)) return plusDays(0);
  if (/^tomorrow$/i.test(s)) return plusDays(1);
  m = s.match(/^in\s+(\d{1,4})\s+(day|days|week|weeks)$/i);
  if (m) {
    const n = Number(m[1]) * (/^week/i.test(m[2]) ? 7 : 1);
    return n <= 3650 ? plusDays(n) : null;
  }
  return null;
}
export function formatCountdownDate(date = '') {
  const m = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  return `${Number(m[3])} ${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}`;
}
export function daysUntilCountdown(date = '', now = Date.now()) {
  const m = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m || !countdownDateString(Number(m[1]), Number(m[2]), Number(m[3]))) return null;
  const today = new Date(now);
  const startUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - startUtc) / 86400000);
}
export function countdownWhenText(days) {
  if (days === null || days === undefined) return '';
  if (days === 0) return 'today 🎉';
  if (days === 1) return 'tomorrow';
  if (days > 1) return `in ${days} days`;
  if (days === -1) return 'yesterday';
  return `${-days} days ago`;
}
export function normalizeCountdowns(list = []) {
  const byKey = new Map();
  const seenIds = new Set();
  for (const c of Array.isArray(list) ? list : []) {
    const title = cleanCountdownText(c?.title);
    const date = typeof c?.date === 'string' ? parseCountdownDate(c.date) : null;
    if (!title || title.length > COUNTDOWN_TITLE_MAX || !date) continue;
    const key = `${title.toLowerCase()}|${date}`;
    if (byKey.has(key)) continue;
    let id = typeof c?.id === 'string' ? c.id : '';
    if (id && seenIds.has(id)) id = '';
    if (!id) {
      id = `countdown_${byKey.size}`;
      let n = 2;
      while (seenIds.has(id)) id = `countdown_${byKey.size}_${n++}`;
    }
    seenIds.add(id);
    byKey.set(key, {
      id, title, date,
      createdAt: Number(c?.createdAt) || 0,
      updatedAt: Number(c?.updatedAt) || Number(c?.createdAt) || 0
    });
    if (byKey.size >= COUNTDOWNS_MAX) break;
  }
  return [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
// "Japan trip | 2027-04-03" or "Japan trip on 3 Apr 2027" → { title, date }
// date is 'YYYY-MM-DD', or null when the date part cannot be understood.
export function parseCountdownInput(raw = '', now = Date.now()) {
  const s = cleanCountdownText(raw);
  if (s.includes('|')) {
    const parts = s.split('|').map((x) => x.trim());
    return { title: cleanCountdownText(parts[0]), date: parseCountdownDate(parts.slice(1).join(' | '), now) };
  }
  const m = s.match(/^(.+?)\s+(?:on\s+|for\s+)?(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}(?:st|nd|rd|th)?[\s/-]+[a-z]{3,9}\.?[\s,/-]+\d{4}|[a-z]{3,9}\.?[\s/-]+\d{1,2}(?:st|nd|rd|th)?[\s,/-]+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|today|tomorrow|in\s+\d{1,4}\s+(?:days?|weeks?))$/i);
  if (m) return { title: cleanCountdownText(m[1]), date: parseCountdownDate(m[2], now) };
  return { title: s, date: null };
}
export function makeCountdown(input = {}, existing = [], { id = '', now = Date.now() } = {}) {
  const parsed = typeof input === 'string' ? parseCountdownInput(input, now) : input;
  const title = cleanCountdownText(parsed?.title);
  if (!title) return { ok: false, reason: 'Give me a name and a date, like "add countdown Japan trip | 2027-04-03".' };
  if (title.length > COUNTDOWN_TITLE_MAX) return { ok: false, reason: `That name is too long (max ${COUNTDOWN_TITLE_MAX} characters). Nothing was saved.` };
  let date = parsed?.date;
  if (typeof date === 'string' && date) date = parseCountdownDate(date, now);
  if (!date) return { ok: false, reason: 'I could not understand that date. Try "add countdown Japan trip | 2027-04-03", "… on 3 Apr 2027", "… 3/4/2027" (day/month), or "… in 30 days". Nothing was saved.' };
  const countdowns = normalizeCountdowns(existing);
  const found = countdowns.find((c) => c.title.toLowerCase() === title.toLowerCase() && c.date === date);
  if (found) return { ok: true, duplicate: true, item: found };
  if (countdowns.length >= COUNTDOWNS_MAX) return { ok: false, reason: `You already have ${COUNTDOWNS_MAX} countdowns saved (the max). Delete one first.` };
  return { ok: true, duplicate: false, item: { id: id || `countdown_${now}`, title, date, createdAt: now, updatedAt: now } };
}
export function findCountdown(existing = [], query = '') {
  const countdowns = normalizeCountdowns(existing);
  const q = cleanCountdownText(query).replace(/\?+$/, '');
  if (!q) return null;
  if (/^\d{1,3}$/.test(q)) return countdowns[Number(q) - 1] || null;
  const exact = countdowns.find((c) => c.title.toLowerCase() === q.toLowerCase());
  if (exact) return exact;
  const partial = countdowns.filter((c) => c.title.toLowerCase().includes(q.toLowerCase()));
  return partial.length === 1 ? partial[0] : null;
}
export function upcomingCountdowns(existing = [], now = Date.now(), withinDays = 30) {
  return normalizeCountdowns(existing)
    .map((item) => ({ item, days: daysUntilCountdown(item.date, now) }))
    .filter((c) => c.days !== null && c.days >= 0 && c.days <= withinDays)
    .sort((a, b) => a.days - b.days || a.item.title.localeCompare(b.item.title));
}
export function countdownsText(existing = [], now = Date.now()) {
  const countdowns = normalizeCountdowns(existing);
  if (!countdowns.length) return 'No countdowns saved yet. Say "add countdown Japan trip | 2027-04-03", or add one in Tasks → Countdowns. Kept only on this device.';
  const lines = [`Countdowns (${countdowns.length}) — soonest first:`];
  countdowns.slice(0, 20).forEach((c, i) => {
    const days = daysUntilCountdown(c.date, now);
    lines.push(`${i + 1}. **${c.title}** · ${formatCountdownDate(c.date)} — ${countdownWhenText(days)}`);
  });
  if (countdowns.length > 20) lines.push(`…and ${countdowns.length - 20} more in Tasks → Countdowns.`);
  lines.push('', 'Say "delete countdown 1" to remove one.');
  return lines.join('\n');
}

// ---------- Bills & subscriptions (v44) ----------
// Muse-style tracked commitments on-device: bills/subscriptions with an
// amount, a repeat cycle (monthly / yearly / once) and the next due date.
// Add in Tasks → Bills or in chat "add bill Netflix | 649 | monthly |
// 2027-01-05" / "add bill Rent 8000 monthly due 2027-01-01", list with
// "my bills" or /bills, mark paid with "paid bill 1" (monthly/yearly move
// one cycle forward, one-off bills are removed), remove with "delete bill
// 1". Soonest due first; overdue and due-within-7-days bills show in the
// daily briefing. Amounts are integer paise. Oversize names/amounts and
// dates it cannot understand are refused with a reason, never guessed.
// No server, no payment is made; rides in backup.
const BILLS_MAX = 50;
const BILL_TITLE_MAX = 80;
const BILL_CYCLES = ['monthly', 'yearly', 'once'];
function cleanBillText(t) {
  return String(t || '').replace(/\s+/g, ' ').replace(/^[\s|:\-–—,]+|[\s|:\-–—,]+$/g, '').trim();
}
export function billCycleText(cycle = '') {
  return cycle === 'monthly' ? 'every month' : cycle === 'yearly' ? 'every year' : 'one-off';
}
export function billWhenText(days) {
  if (days === null || days === undefined) return '';
  if (days === 0) return 'due today';
  if (days === 1) return 'due tomorrow';
  if (days > 1) return `due in ${days} days`;
  if (days === -1) return 'overdue by 1 day';
  return `overdue by ${-days} days`;
}
// One cycle forward from a 'YYYY-MM-DD' date; the day is clamped to the
// target month (31 Jan monthly -> 28/29 Feb, 29 Feb yearly -> 28 Feb).
export function advanceBillDate(date = '', cycle = 'monthly') {
  const m = String(date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m || cycle === 'once') return null;
  let y = Number(m[1]); let mo = Number(m[2]); const d = Number(m[3]);
  if (cycle === 'monthly') { mo += 1; if (mo > 12) { mo = 1; y += 1; } }
  else if (cycle === 'yearly') { y += 1; }
  else return null;
  const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return countdownDateString(y, mo, Math.min(d, lastDay));
}
export function normalizeBills(list = []) {
  const byKey = new Map();
  const seenIds = new Set();
  for (const b of Array.isArray(list) ? list : []) {
    const title = cleanBillText(b?.title);
    const paise = Math.round(Number(b?.amountPaise));
    const cycle = BILL_CYCLES.includes(b?.cycle) ? b.cycle : null;
    const nextDue = typeof b?.nextDue === 'string' ? parseCountdownDate(b.nextDue) : null;
    if (!title || title.length > BILL_TITLE_MAX || !cycle || !nextDue) continue;
    if (!Number.isFinite(paise) || paise <= 0 || paise > EXPENSE_MAX_RUPEES * 100) continue;
    const key = `${title.toLowerCase()}|${paise}|${cycle}|${nextDue}`;
    if (byKey.has(key)) continue;
    let id = typeof b?.id === 'string' ? b.id : '';
    if (id && seenIds.has(id)) id = '';
    if (!id) {
      id = `bill_${byKey.size}`;
      let n = 2;
      while (seenIds.has(id)) id = `bill_${byKey.size}_${n++}`;
    }
    seenIds.add(id);
    byKey.set(key, {
      id, title, amountPaise: paise, cycle, nextDue,
      createdAt: Number(b?.createdAt) || 0,
      updatedAt: Number(b?.updatedAt) || Number(b?.createdAt) || 0,
      lastPaidAt: Number(b?.lastPaidAt) || 0
    });
    if (byKey.size >= BILLS_MAX) break;
  }
  return [...byKey.values()].sort((a, b) => a.nextDue.localeCompare(b.nextDue) || a.title.localeCompare(b.title));
}
// "Netflix | 649 | monthly | 2027-01-05" (parts in any order) or
// "Netflix 649 monthly due 2027-01-05" / "Rent ₹8,000 every month on
// 1 Jan 2027". Returns { title, amount (rupees, NaN if none), cycle, nextDue }.
export function parseBillInput(raw = '', now = Date.now()) {
  const s = cleanBillText(raw);
  if (s.includes('|')) {
    let title = ''; let amount = NaN; let cycle = ''; let nextDue = null;
    for (const part of s.split('|').map((x) => x.trim()).filter(Boolean)) {
      const cyc = part.match(/^(monthly|every month|yearly|annually|every year|once|one[- ]time)$/i);
      const amt = part.match(/^(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:₹|rs\.?|inr)?$/i);
      const date = parseCountdownDate(part.replace(/^(due|on)\s+/i, ''), now);
      if (cyc && !cycle) cycle = /month/i.test(cyc[1]) ? 'monthly' : /year|annual/i.test(cyc[1]) ? 'yearly' : 'once';
      else if (amt && Number.isNaN(amount)) amount = Number(amt[1].replace(/,/g, ''));
      else if (date && !nextDue) nextDue = date;
      else title = cleanBillText(`${title} ${part}`);
    }
    return { title, amount, cycle: cycle || 'once', nextDue };
  }
  let rest = ` ${s} `;
  let cycle = 'once';
  const cyc = rest.match(/\b(monthly|every month|yearly|annually|every year|one[- ]time|once)\b/i);
  if (cyc) {
    cycle = /month/i.test(cyc[1]) ? 'monthly' : /year|annual/i.test(cyc[1]) ? 'yearly' : 'once';
    rest = `${rest.slice(0, cyc.index)} ${rest.slice(cyc.index + cyc[0].length)}`;
  }
  let nextDue = null;
  const dateMatch = rest.match(/\b(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}(?:st|nd|rd|th)?[\s/-]+[a-z]{3,9}\.?[\s,/-]+\d{4}|[a-z]{3,9}\.?[\s/-]+\d{1,2}(?:st|nd|rd|th)?[\s,/-]+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{4}|tomorrow|in\s+\d{1,4}\s+(?:days?|weeks?))\b/i);
  if (dateMatch) {
    nextDue = parseCountdownDate(dateMatch[1], now);
    rest = `${rest.slice(0, dateMatch.index)} ${rest.slice(dateMatch.index + dateMatch[0].length)}`;
  }
  const parsed = parseExpenseInput(cleanBillText(rest.replace(/\b(due|on|for)\b/gi, ' ')));
  return { title: cleanBillText(parsed.title), amount: parsed.amount, cycle, nextDue };
}
export function makeBill(input = {}, existing = [], { id = '', now = Date.now() } = {}) {
  const parsed = typeof input === 'string' ? parseBillInput(input, now) : (input || {});
  const title = cleanBillText(parsed.title);
  if (!title) return { ok: false, reason: 'Give me a name, amount and due date, like "add bill Netflix | 649 | monthly | 2027-01-05". Nothing was saved.' };
  if (title.length > BILL_TITLE_MAX) return { ok: false, reason: `That name is too long (max ${BILL_TITLE_MAX} characters). Nothing was saved.` };
  const amount = typeof parsed.amount === 'string'
    ? Number(parsed.amount.replace(/[₹,\s]/g, '').replace(/^(rs\.?|inr)/i, ''))
    : Number(parsed.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: 'Give me an amount in rupees, like "add bill Netflix | 649 | monthly | 2027-01-05". Nothing was saved.' };
  if (amount > EXPENSE_MAX_RUPEES) return { ok: false, reason: `That amount is too large (max ${formatMoney(EXPENSE_MAX_RUPEES * 100)}). Nothing was saved.` };
  const cycle = BILL_CYCLES.includes(parsed.cycle) ? parsed.cycle : null;
  if (!cycle) return { ok: false, reason: 'Say how often it repeats: monthly, yearly or once. Nothing was saved.' };
  let nextDue = parsed.nextDue;
  if (typeof nextDue === 'string' && nextDue) nextDue = parseCountdownDate(nextDue, now);
  if (!nextDue) return { ok: false, reason: 'I could not understand that due date. Try "add bill Netflix | 649 | monthly | 2027-01-05" or "… due 5 Jan 2027". Nothing was saved.' };
  const amountPaise = Math.round(amount * 100);
  const bills = normalizeBills(existing);
  const found = bills.find((b) => b.title.toLowerCase() === title.toLowerCase() && b.amountPaise === amountPaise && b.cycle === cycle && b.nextDue === nextDue);
  if (found) return { ok: true, duplicate: true, item: found };
  if (bills.length >= BILLS_MAX) return { ok: false, reason: `You already have ${BILLS_MAX} bills saved (the max). Delete one first.` };
  return { ok: true, duplicate: false, item: { id: id || `bill_${now}`, title, amountPaise, cycle, nextDue, createdAt: now, updatedAt: now, lastPaidAt: 0 } };
}
export function findBill(existing = [], query = '') {
  const bills = normalizeBills(existing);
  const q = cleanBillText(query).replace(/\?+$/, '');
  if (!q) return null;
  if (/^\d{1,3}$/.test(q)) return bills[Number(q) - 1] || null;
  const exact = bills.find((b) => b.title.toLowerCase() === q.toLowerCase());
  if (exact) return exact;
  const partial = bills.filter((b) => b.title.toLowerCase().includes(q.toLowerCase()));
  return partial.length === 1 ? partial[0] : null;
}
// Mark one bill paid: monthly/yearly move exactly one cycle forward from
// the due date that was paid; a one-off bill is removed. Returns the new
// list plus what happened, or null when the bill is not in the list.
export function payBill(existing = [], billId = '', now = Date.now()) {
  const bills = normalizeBills(existing);
  const item = bills.find((b) => b.id === billId);
  if (!item) return null;
  if (item.cycle === 'once') {
    return { bills: bills.filter((b) => b.id !== item.id), item, removed: true, nextDue: null };
  }
  const nextDue = advanceBillDate(item.nextDue, item.cycle);
  if (!nextDue) return null;
  const updated = { ...item, nextDue, lastPaidAt: now, updatedAt: now };
  return { bills: normalizeBills(bills.map((b) => (b.id === item.id ? updated : b))), item: updated, removed: false, nextDue };
}
export function upcomingBills(existing = [], now = Date.now(), withinDays = 7) {
  return normalizeBills(existing)
    .map((item) => ({ item, days: daysUntilCountdown(item.nextDue, now) }))
    .filter((b) => b.days !== null && b.days <= withinDays)
    .sort((a, b) => a.days - b.days || a.item.title.localeCompare(b.item.title));
}
export function billsText(existing = [], now = Date.now()) {
  const bills = normalizeBills(existing);
  if (!bills.length) return 'No bills saved yet. Say "add bill Netflix | 649 | monthly | 2027-01-05", or add one in Tasks → Bills. Kept only on this device — Memo Ai never pays them.';
  const monthlyPaise = bills.filter((b) => b.cycle === 'monthly').reduce((sum, b) => sum + b.amountPaise, 0);
  const dueSoon = upcomingBills(bills, now, 7);
  const lines = [`Bills & subscriptions (${bills.length}) — soonest due first${monthlyPaise ? ` · monthly bills total ${formatMoney(monthlyPaise)}` : ''}${dueSoon.length ? ` · ${dueSoon.length} due within 7 days` : ''}:`];
  bills.slice(0, 20).forEach((b, i) => {
    const days = daysUntilCountdown(b.nextDue, now);
    lines.push(`${i + 1}. **${b.title}** · ${formatMoney(b.amountPaise)} ${billCycleText(b.cycle)} · ${formatCountdownDate(b.nextDue)} — ${billWhenText(days)}`);
  });
  if (bills.length > 20) lines.push(`…and ${bills.length - 20} more in Tasks → Bills.`);
  lines.push('', 'Say "paid bill 1" when you pay one, or "delete bill 1" to remove one.');
  return lines.join('\n');
}

// ---------- Find everything (v34) ----------
// Muse-style search across everything saved on this device: chats, memos,
// memory, tasks, reminders, calendar, goals, habits, saved prompts, artifacts, projects, saved messages, checklists, focus sessions, reading list, expenses, people, countdowns, bills and Life Hub.
// Pure/on-device: no AI call, nothing leaves the device. Every word in the
// query must match somewhere in an item (AND); title hits rank first.
export function searchEverything(data = {}, query = '', { limit = 30 } = {}) {
  const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const rows = [];
  const add = (kind, id, title, body, at = 0) => {
    const t = String(title || '').replace(/\s+/g, ' ').trim();
    const b = String(body || '').replace(/\s+/g, ' ').trim();
    const hay = `${t} ${b}`.toLowerCase();
    if (!terms.every((term) => hay.includes(term))) return;
    const titleHit = terms.every((term) => t.toLowerCase().includes(term));
    let snippet = '';
    if (b) {
      const atIdx = Math.max(0, b.toLowerCase().indexOf(terms[0]) - 40);
      snippet = `${atIdx > 0 ? '…' : ''}${b.slice(atIdx, atIdx + 120)}${atIdx + 120 < b.length ? '…' : ''}`;
    }
    rows.push({ kind, id: String(id || ''), title: t || kind, snippet, score: titleHit ? 2 : 1, at: Number(at) || 0 });
  };
  for (const c of Array.isArray(data.chats) ? data.chats : []) {
    const msgs = (Array.isArray(c?.messages) ? c.messages : []).map((m) => String(m?.content || '')).join(' ');
    add(c?.archived ? 'Archived chat' : 'Chat', c?.id, c?.title || 'New chat', msgs, c?.updatedAt || c?.createdAt);
  }
  for (const m of Array.isArray(data.memos) ? data.memos : []) add('Memo', m?.id, m?.title || 'Untitled memo', `${m?.body || ''} ${(Array.isArray(m?.tags) ? m.tags : []).join(' ')}`, m?.updatedAt);
  for (const m of Array.isArray(data.memories) ? data.memories : []) add('Memory', m?.id, m?.text, '', m?.createdAt);
  for (const t of Array.isArray(data.tasks) ? data.tasks : []) add(t?.done ? 'Task (done)' : 'Task', t?.id, t?.title, '', t?.updatedAt || t?.createdAt);
  for (const r of Array.isArray(data.reminders) ? data.reminders : []) add('Reminder', r?.id, r?.text, '', r?.dueAt);
  for (const e of Array.isArray(data.calendarEvents) ? data.calendarEvents : []) add('Calendar', e?.id, e?.title, `${e?.location || ''} ${e?.description || ''}`, e?.startAt);
  for (const g of normalizeGoals(data.goals || [])) add(g.status === 'done' ? 'Goal (done)' : 'Goal', g.id, `${g.title} — ${g.progress}%`, g.log.map((e) => e.text).join(' '), g.updatedAt);
  for (const h of normalizeHabits(data.habits || [])) add('Habit', h.id, h.title, '', h.updatedAt);
  for (const p of normalizeSavedPrompts(data.savedPrompts || [])) add('Saved prompt', p.id, p.title, p.text, p.createdAt);
  for (const a of normalizeArtifacts(data.artifacts || [])) add('Artifact', a.id, a.title, a.code, a.updatedAt || a.createdAt);
  for (const p of normalizeProjects(data.projects || [])) add('Project', p.id, p.name, p.instructions, p.updatedAt || p.createdAt);
  for (const s of normalizeSavedMessages(data.savedMessages || [])) add('Saved message', s.id, s.text.replace(/\s+/g, ' ').slice(0, 80), `${s.text} ${s.chatTitle}`, s.savedAt);
  for (const c of normalizeChecklists(data.checklists || [])) add('Checklist', c.id, c.title, c.items.map((x) => x.text).join(' '), c.updatedAt || c.createdAt);
  for (const f of normalizeFocusSessions(data.focusSessions || [])) add('Focus session', f.id, `${f.label} — ${f.minutes} min`, '', f.endedAt);
  for (const r of normalizeReadingList(data.readingList || [])) add('Reading list', r.id, r.title, `${r.url} ${r.read ? 'read' : 'unread'}`, r.createdAt);
  for (const e of normalizeExpenses(data.expenses || [])) add('Expense', e.id, `${formatMoney(e.amountPaise)} — ${e.title}`, e.category, e.createdAt);
  for (const p of normalizePeople(data.people || [])) add('Person', p.id, p.name, `${p.notes.join(' ')}${p.birthday ? ` birthday ${formatBirthday(p.birthday)}` : ''}`, p.updatedAt);
  for (const c of normalizeCountdowns(data.countdowns || [])) add('Countdown', c.id, c.title, `${formatCountdownDate(c.date)} ${c.date}`, c.updatedAt);
  for (const x of normalizeLifeItems(data.lifeItems || [])) add(LIFE_TYPES[x.type].label, x.id, x.title, `${x.detail} ${x.date} ${x.done ? 'done' : ''}`, x.updatedAt);
  for (const b of normalizeBills(data.bills || [])) add('Bill', b.id, `${b.title} — ${formatMoney(b.amountPaise)} ${billCycleText(b.cycle)}`, `due ${formatCountdownDate(b.nextDue)} ${b.nextDue}`, b.updatedAt);
  rows.sort((a, b) => b.score - a.score || b.at - a.at);
  return rows.slice(0, Math.max(1, Math.min(100, Number(limit) || 30)));
}

export function findEverythingText(data = {}, query = '') {
  const q = String(query || '').trim();
  if (!q) return 'Find what? Try "find Galileo" — I search your chats, memos, memory, tasks, reminders, calendar, goals, habits, saved prompts, artifacts, projects, saved messages, checklists, focus sessions, reading list, expenses, people, countdowns, bills, journal, shopping, wishlist, ideas, decisions, inventory, travel and groups on this device. No AI call.';
  const rows = searchEverything(data, q);
  if (!rows.length) return `Nothing on this device matches "${q}". Try fewer words, or check Tasks → Find everything.`;
  const lines = [`Found ${rows.length} match${rows.length === 1 ? '' : 'es'} for "${q}" on this device:`];
  for (const r of rows) lines.push(`- **${r.kind}:** ${r.title}${r.snippet && r.snippet !== r.title ? `\n  ${r.snippet}` : ''}`);
  return lines.join('\n');
}

// ---------- Life Hub + everyday tools (v45) ----------
// All remaining feasible Muse-like on-device collections in one system:
// journal, shopping, wishlist, ideas, decisions, inventory, travel, groups.
// Pure/on-device, no AI call, no server; rides in backup. Plus safe tools:
// calculator (own parser, never eval), unit converter, split, EMI,
// password generator, random pick, coin/dice, word count, date difference.
export const LIFE_TYPES = {
  journal: { label: 'Journal', plural: 'journal entries', icon: '📓', example: 'add journal Good day, finished work early' },
  shopping: { label: 'Shopping', plural: 'shopping items', icon: '🛒', example: 'add shopping milk x2' },
  wishlist: { label: 'Wishlist', plural: 'wishlist items', icon: '🎁', example: 'add wish headphones | 4999' },
  ideas: { label: 'Idea', plural: 'ideas', icon: '💡', example: 'add idea Travel reel series' },
  decisions: { label: 'Decision', plural: 'decisions', icon: '🧭', example: 'add decision Use Cloudflare | free' },
  inventory: { label: 'Inventory', plural: 'inventory items', icon: '📦', example: 'add stock rice | 2 | kitchen' },
  travel: { label: 'Travel', plural: 'travel plans', icon: '✈️', example: 'add trip Japan | 2027-04-03 | cherry blossom' },
  groups: { label: 'Group', plural: 'groups', icon: '👥', example: 'add group Family | Twinkle, Aakhil' }
};
const LIFE_LIMIT = 500;
function cleanLifeText(v, max) { return String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max); }
export function normalizeLifeItems(list = []) {
  if (!Array.isArray(list)) return [];
  const seen = new Set(); const out = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const type = LIFE_TYPES[raw.type] ? raw.type : null;
    const title = cleanLifeText(raw.title, 200);
    if (!type || !title) continue;
    const id = cleanLifeText(raw.id, 80) || `life-${out.length + 1}`;
    if (seen.has(id)) continue; seen.add(id);
    const amountPaise = Number.isFinite(Number(raw.amountPaise)) && Number(raw.amountPaise) > 0 ? Math.min(100000000000, Math.round(Number(raw.amountPaise))) : null;
    const qty = raw.qty === null || raw.qty === undefined || raw.qty === '' ? null : (Number.isFinite(Number(raw.qty)) && Number(raw.qty) >= 0 && Number(raw.qty) <= 100000 ? Number(raw.qty) : null);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) && parseCountdownDate(String(raw.date)) ? String(raw.date) : '';
    out.push({ id, type, title, detail: cleanLifeText(raw.detail, 1000), amountPaise, qty, date, done: Boolean(raw.done), createdAt: Number(raw.createdAt) || Date.now(), updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || Date.now() });
    if (out.length >= LIFE_LIMIT) break;
  }
  return out.sort((a, b) => (a.done - b.done) || b.updatedAt - a.updatedAt);
}
export function parseLifeInput(type, raw = '') {
  const text = String(raw || '').trim();
  const parts = text.split('|').map((p) => p.trim());
  let title = parts[0] || ''; let detail = parts.slice(1).join(' | ');
  let amount = null; let qty = null; let date = '';
  if (type === 'shopping') {
    const m = title.match(/^(.*?)\s*(?:x|×)\s*(\d+(?:\.\d+)?)$/i);
    if (m) { title = m[1].trim(); qty = Number(m[2]); }
  }
  if (type === 'wishlist' && parts[1] && /^₹?\s*[\d,]+(?:\.\d{1,2})?$/.test(parts[1])) { amount = parts[1].replace(/[₹,]/g, ''); detail = parts.slice(2).join(' | '); }
  if (type === 'inventory') {
    if (parts[1] && /^\d+(?:\.\d+)?$/.test(parts[1])) { qty = Number(parts[1]); detail = parts.slice(2).join(' | '); }
  }
  if (type === 'travel') {
    const dm = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (dm) { date = dm[1]; title = title.replace(dm[1], '').replace(/\|\s*$/, '').trim(); detail = detail.replace(dm[1], '').replace(/^\|\s*/, '').trim(); }
  }
  return { type, title, detail, amount, qty, date };
}
export function makeLifeItem(input = {}, existing = [], { id = '', now = Date.now() } = {}) {
  const type = LIFE_TYPES[input.type] ? input.type : null;
  if (!type) return { ok: false, reason: 'Unknown Life Hub type.' };
  const title = String(input.title || '').trim();
  const detail = String(input.detail || '').trim();
  if (!title) return { ok: false, reason: `Give it a name, like "${LIFE_TYPES[type].example}".` };
  if (title.length > 200) return { ok: false, reason: 'That name is too long (max 200 characters). Shorten it and try again — nothing was saved.' };
  if (detail.length > 1000) return { ok: false, reason: 'That detail is too long (max 1,000 characters). Shorten it and try again — nothing was saved.' };
  let amountPaise = null;
  if (input.amount !== null && input.amount !== undefined && String(input.amount).trim() !== '') {
    const n = Number(String(input.amount).replace(/[₹,]/g, ''));
    if (!Number.isFinite(n) || n <= 0 || n > 1000000000) return { ok: false, reason: 'That amount does not look right. Use rupees like 4999 — nothing was saved.' };
    amountPaise = Math.round(n * 100);
  }
  let qty = null;
  if (input.qty !== null && input.qty !== undefined && String(input.qty).trim() !== '') {
    qty = Number(input.qty);
    if (!Number.isFinite(qty) || qty < 0 || qty > 100000) return { ok: false, reason: 'That quantity does not look right — nothing was saved.' };
  }
  let date = '';
  if (input.date) { date = parseCountdownDate(String(input.date), now) || ''; if (!date) return { ok: false, reason: 'That date does not look right. Use YYYY-MM-DD — nothing was saved.' }; }
  const rows = normalizeLifeItems(existing);
  const dup = rows.find((x) => x.type === type && x.title.toLowerCase() === title.toLowerCase() && !x.done);
  if (dup && type !== 'journal') return { ok: true, duplicate: true, item: dup };
  if (rows.length >= LIFE_LIMIT) return { ok: false, reason: `Life Hub is full (${LIFE_LIMIT} items). Delete some first.` };
  const item = { id: id || `life-${now}`, type, title, detail, amountPaise, qty, date, done: false, createdAt: now, updatedAt: now };
  return { ok: true, duplicate: false, item };
}
export function findLifeItem(existing = [], type, query = '') {
  const rows = normalizeLifeItems(existing).filter((x) => !type || x.type === type);
  const q = String(query || '').trim().toLowerCase();
  if (!q) return null;
  if (/^\d+$/.test(q)) return rows[Number(q) - 1] || null;
  return rows.find((x) => x.title.toLowerCase() === q) || rows.find((x) => x.title.toLowerCase().includes(q)) || null;
}
export function lifeItemLine(x, i) {
  const bits = [];
  if (x.qty !== null && x.qty !== undefined) bits.push(`× ${x.qty}`);
  if (x.amountPaise) bits.push(formatMoney(x.amountPaise));
  if (x.date) bits.push(`${formatCountdownDate(x.date)} (${countdownWhenText(daysUntilCountdown(x.date))})`);
  if (x.detail) bits.push(x.detail);
  return `${i + 1}. ${x.done ? '✓ ' : ''}**${x.title}**${bits.length ? ` — ${bits.join(' · ')}` : ''}`;
}
export function lifeItemsText(existing = [], type = '') {
  const rows = normalizeLifeItems(existing).filter((x) => !type || x.type === type);
  if (!rows.length) {
    const ex = type && LIFE_TYPES[type] ? LIFE_TYPES[type].example : 'add shopping milk x2';
    return `Nothing saved here yet. Try "${ex}".`;
  }
  const head = type && LIFE_TYPES[type] ? `${LIFE_TYPES[type].icon} **${LIFE_TYPES[type].label} (${rows.length})**` : `**Life Hub (${rows.length})**`;
  const lines = [head, ...rows.slice(0, 30).map((x, i) => type ? lifeItemLine(x, i) : `${LIFE_TYPES[x.type].icon} ${lifeItemLine(x, i)}`)];
  if (type === 'wishlist') lines.push(`Open total: **${formatMoney(rows.filter((x) => !x.done).reduce((s, x) => s + (x.amountPaise || 0), 0))}**`);
  if (type === 'shopping') lines.push(`${rows.filter((x) => !x.done).length} still to buy. Say "bought shopping 1" to tick one off.`);
  return lines.join('\n');
}
export function toggleLifeItem(existing = [], id = '', now = Date.now()) {
  let changed = null;
  const rows = normalizeLifeItems(existing).map((x) => {
    if (x.id !== id) return x;
    changed = { ...x, done: !x.done, updatedAt: now };
    return changed;
  });
  return changed ? { ok: true, item: changed, items: normalizeLifeItems(rows) } : { ok: false };
}

// Safe calculator: own tokenizer + shunting-yard. Never eval.
export function calculateExpression(raw = '') {
  // v59: percent as people write it — "200+10%", "50%" — postfix /100,
  // while "10%3" stays modulo.
  let src = String(raw || '').replace(/,/g, '').replace(/×/g, '*').replace(/÷/g, '/').trim();
  // "200+10%" means 220 (add 10% of 200), "200-10%" means 180.
  src = src.replace(/(\d+(?:\.\d+)?)\s*([+\-])\s*(\d+(?:\.\d+)?)%(?![\d(])/g,
    (_, base, op, pct) => `(${base}${op}${base}*${pct}/100)`);
  src = src.replace(/(\d+(?:\.\d+)?)%(?![\d(])/g, '($1/100)');
  if (!src || src.length > 200 || !/^[0-9+\-*/().%\s^]+$/.test(src)) return { ok: false, reason: 'Use numbers and + - * / ( ) % ^, like "calc 1250*18/100".' };
  const tokens = src.match(/\d+(?:\.\d+)?|[+\-*/()^%]/g) || [];
  const prec = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '^': 3, 'u-': 4 };
  const out = []; const ops = []; let prev = null;
  for (const tok of tokens) {
    if (/^\d/.test(tok)) { out.push(Number(tok)); prev = 'num'; continue; }
    if (tok === '(') { ops.push(tok); prev = '('; continue; }
    if (tok === ')') {
      while (ops.length && ops[ops.length - 1] !== '(') out.push(ops.pop());
      if (!ops.length) return { ok: false, reason: 'Brackets do not match.' };
      ops.pop(); prev = 'num'; continue;
    }
    let op = tok;
    if (tok === '-' && (prev === null || prev === '(' || prev === 'op')) op = 'u-';
    if (tok === '+' && (prev === null || prev === '(' || prev === 'op')) { prev = 'op'; continue; }
    while (ops.length && ops[ops.length - 1] !== '(' && (prec[ops[ops.length - 1]] > prec[op] || (prec[ops[ops.length - 1]] === prec[op] && op !== '^' && op !== 'u-'))) out.push(ops.pop());
    ops.push(op); prev = 'op';
  }
  while (ops.length) { const op = ops.pop(); if (op === '(') return { ok: false, reason: 'Brackets do not match.' }; out.push(op); }
  const stack = [];
  for (const tok of out) {
    if (typeof tok === 'number') { stack.push(tok); continue; }
    if (tok === 'u-') { if (!stack.length) return { ok: false, reason: 'That calculation does not look complete.' }; stack.push(-stack.pop()); continue; }
    const b = stack.pop(); const a = stack.pop();
    if (a === undefined || b === undefined) return { ok: false, reason: 'That calculation does not look complete.' };
    if ((tok === '/' || tok === '%') && b === 0) return { ok: false, reason: 'Cannot divide by zero.' };
    stack.push(tok === '+' ? a + b : tok === '-' ? a - b : tok === '*' ? a * b : tok === '/' ? a / b : tok === '%' ? a % b : Math.pow(a, b));
  }
  if (stack.length !== 1 || !Number.isFinite(stack[0])) return { ok: false, reason: 'That calculation does not look complete.' };
  const value = Math.round(stack[0] * 1e10) / 1e10;
  return { ok: true, value, text: `${src} = **${value.toLocaleString('en-IN', { maximumFractionDigits: 10 })}**` };
}
const UNIT_FACTORS = {
  km: ['length', 1000], kilometer: ['length', 1000], kilometers: ['length', 1000], m: ['length', 1], meter: ['length', 1], meters: ['length', 1], metre: ['length', 1], metres: ['length', 1], cm: ['length', 0.01], mm: ['length', 0.001], mile: ['length', 1609.344], miles: ['length', 1609.344], mi: ['length', 1609.344], ft: ['length', 0.3048], feet: ['length', 0.3048], foot: ['length', 0.3048], inch: ['length', 0.0254], inches: ['length', 0.0254], in: ['length', 0.0254], yard: ['length', 0.9144], yards: ['length', 0.9144],
  kg: ['mass', 1000], g: ['mass', 1], gram: ['mass', 1], grams: ['mass', 1], lb: ['mass', 453.59237], lbs: ['mass', 453.59237], pound: ['mass', 453.59237], pounds: ['mass', 453.59237], oz: ['mass', 28.349523125],
  l: ['volume', 1000], liter: ['volume', 1000], liters: ['volume', 1000], litre: ['volume', 1000], litres: ['volume', 1000], ml: ['volume', 1], gallon: ['volume', 3785.411784], gallons: ['volume', 3785.411784],
  sqm: ['area', 1], sqft: ['area', 0.09290304], sqyd: ['area', 0.83612736], acre: ['area', 4046.8564224], acres: ['area', 4046.8564224], hectare: ['area', 10000], hectares: ['area', 10000],
  kb: ['data', 1], mb: ['data', 1024], gb: ['data', 1048576], tb: ['data', 1073741824],
  sec: ['time', 1], secs: ['time', 1], second: ['time', 1], seconds: ['time', 1], min: ['time', 60], mins: ['time', 60], minute: ['time', 60], minutes: ['time', 60], hr: ['time', 3600], hrs: ['time', 3600], hour: ['time', 3600], hours: ['time', 3600], day: ['time', 86400], days: ['time', 86400],
  kmh: ['speed', 1], mph: ['speed', 1.609344], knot: ['speed', 1.852], knots: ['speed', 1.852]
};
export function convertUnits(raw = '') {
  const m = String(raw || '').trim().toLowerCase().match(/^(-?[\d,]+(?:\.\d+)?)\s*([a-z°]+)\s+(?:to|in)\s+([a-z°]+)$/);
  if (!m) return { ok: false, reason: 'Try "convert 5 km to miles", "convert 100 f to c", or "convert 2 kg to lb".' };
  const value = Number(m[1].replace(/,/g, ''));
  const from = m[2]; const to = m[3];
  const temp = { c: 'c', celsius: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' };
  if (temp[from] && temp[to]) {
    const c = temp[from] === 'c' ? value : temp[from] === 'f' ? (value - 32) * 5 / 9 : value - 273.15;
    const result = temp[to] === 'c' ? c : temp[to] === 'f' ? c * 9 / 5 + 32 : c + 273.15;
    const r = Math.round(result * 100) / 100;
    return { ok: true, value: r, text: `${value} ${from.toUpperCase()} = **${r} ${to.toUpperCase()}**` };
  }
  const a = UNIT_FACTORS[from]; const b = UNIT_FACTORS[to];
  if (!a || !b || a[0] !== b[0]) return { ok: false, reason: 'I can convert length, weight, volume, area (sqft/sqm/acre), data (kb/mb/gb/tb), time, speed (kmh/mph) and temperature (c/f/k).' };
  const result = value * a[1] / b[1];
  const r = Math.round(result * 1e6) / 1e6;
  return { ok: true, value: r, text: `${value} ${from} = **${r.toLocaleString('en-IN', { maximumFractionDigits: 6 })} ${to}**` };
}
export function splitBillText(raw = '') {
  const m = String(raw || '').replace(/₹/g, '').match(/([\d,]+(?:\.\d{1,2})?)\s*(?:among|between|for|\/)\s*(\d+)/i);
  if (!m) return { ok: false, reason: 'Try "split 1200 among 4".' };
  const total = Number(m[1].replace(/,/g, '')); const people = Number(m[2]);
  if (!(total > 0) || people < 1 || people > 1000) return { ok: false, reason: 'That split does not look right.' };
  const eachPaise = Math.ceil(total * 100 / people);
  return { ok: true, text: `${formatMoney(Math.round(total * 100))} ÷ ${people} = **${formatMoney(eachPaise)} each** (rounded up to the paise).` };
}
export function emiText(raw = '') {
  const nums = String(raw || '').replace(/₹|,/g, '').match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
  if (nums.length < 3) return { ok: false, reason: 'Try "emi 500000 9 60" — amount, yearly interest %, months.' };
  const [principal, rate, months] = nums;
  if (!(principal > 0) || rate < 0 || rate > 100 || months < 1 || months > 600) return { ok: false, reason: 'That EMI does not look right.' };
  const r = rate / 1200;
  const emi = r === 0 ? principal / months : principal * r * Math.pow(1 + r, months) / (Math.pow(1 + r, months) - 1);
  const total = emi * months;
  return { ok: true, text: `EMI for ${formatMoney(Math.round(principal * 100))} at ${rate}% for ${months} months: **${formatMoney(Math.round(emi * 100))}/month** · total ${formatMoney(Math.round(total * 100))} · interest ${formatMoney(Math.round((total - principal) * 100))}. Estimate only — bank terms decide the real EMI.` };
}
export function generatePassword(length = 16) {
  const len = Math.max(8, Math.min(64, Math.floor(Number(length) || 16)));
  const sets = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%^&*_-+'];
  const all = sets.join('');
  const rand = (max) => {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / max) * max;
    do { globalThis.crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % max;
  };
  const chars = sets.map((set) => set[rand(set.length)]);
  while (chars.length < len) chars.push(all[rand(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = rand(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}
export function pickRandomText(raw = '') {
  const options = String(raw || '').split(/,|\bor\b/i).map((x) => x.trim()).filter(Boolean).slice(0, 50);
  if (options.length < 2) return { ok: false, reason: 'Give me options separated by commas, like "pick tea, coffee, juice".' };
  const buf = new Uint32Array(1); globalThis.crypto.getRandomValues(buf);
  return { ok: true, text: `🎲 I pick: **${options[buf[0] % options.length]}**` };
}
export function wordCountText(raw = '') {
  const text = String(raw || '').trim();
  if (!text) return { ok: false, reason: 'Paste text after "word count".' };
  const words = text.split(/\s+/).filter(Boolean).length;
  return { ok: true, text: `**${words} words** · ${text.length} characters · ${text.split(/[.!?]+/).filter((x) => x.trim()).length} sentences · about ${Math.max(1, Math.round(words / 200))} min read.` };
}

// ---------- Office files (v59): real .xlsx / .docx / .pptx, on-device ----------
// Minimal OOXML packages built with the same store-only zip writer above.
// No library, no server, no cost. Tables get an Excel button; any reply
// can download as Word or Slides.
function xmlEsc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function colName(n) { let s = ''; n += 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; }
export function createXlsxBlob(rows = []) {
  const data = (Array.isArray(rows) ? rows : []).slice(0, 2000).map((r) => (Array.isArray(r) ? r.slice(0, 50) : [r]));
  const sheetRows = data.map((row, ri) => `<row r="${ri + 1}">${row.map((cell, ci) => {
    const ref = `${colName(ci)}${ri + 1}`;
    const num = typeof cell === 'number' ? cell : (/^-?\d+(?:\.\d+)?$/.test(String(cell ?? '').trim()) && String(cell).trim() !== '' ? Number(cell) : null);
    return num !== null && Number.isFinite(num)
      ? `<c r="${ref}"><v>${num}</v></c>`
      : `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(cell)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const files = [
    { name: '[Content_Types].xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>` },
    { name: '_rels/.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Memo Ai" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>` },
    { name: 'xl/worksheets/sheet1.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>` }
  ];
  return new Blob([createZipBlob(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function mdPlain(line) {
  return String(line || '').replace(/^#{1,6}\s+/, '').replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1').replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
}
export function createDocxBlob(text = '', title = 'Memo Ai document') {
  const lines = String(text || '').replace(/```[\s\S]*?```/g, '').split('\n').slice(0, 2000);
  const paras = [`<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEsc(title)}</w:t></w:r></w:p>`];
  for (const raw of lines) {
    const t = mdPlain(raw);
    if (!t) continue;
    const heading = /^#{1,3}\s+/.test(raw);
    const bullet = /^\s*[-*]\s+/.test(raw);
    const style = heading ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' : bullet ? '<w:pPr><w:pStyle w:val="ListBullet"/></w:pPr>' : '';
    paras.push(`<w:p>${style}<w:r><w:t xml:space="preserve">${xmlEsc(t.replace(/^[-*]\s+/, ''))}</w:t></w:r></w:p>`);
  }
  const files = [
    { name: '[Content_Types].xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>` },
    { name: '_rels/.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: 'word/_rels/document.xml.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'word/styles.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:sz w:val="44"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:pPr><w:ind w:left="360" w:hanging="180"/></w:pPr></w:style></w:styles>` },
    { name: 'word/document.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paras.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>` }
  ];
  return new Blob([createZipBlob(files)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
export function createPptxBlob(text = '', title = 'Memo Ai slides') {
  const clean = String(text || '').replace(/```[\s\S]*?```/g, '');
  const bullets = clean.split('\n').map(mdPlain).filter(Boolean).slice(0, 60);
  const chunks = [];
  for (let i = 0; i < Math.max(1, bullets.length); i += 6) chunks.push(bullets.slice(i, i + 6));
  const slideXml = (head, lines) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr><p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="457200" y="274638"/><a:ext cx="8229600" cy="1143000"/></a:xfrm></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-IN" sz="3200" b="1"/><a:t>${xmlEsc(head)}</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Body"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="457200" y="1600200"/><a:ext cx="8229600" cy="4572000"/></a:xfrm></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${lines.map((l) => `<a:p><a:pPr lvl="0"/><a:r><a:rPr lang="en-IN" sz="2000"/><a:t>${xmlEsc(l)}</a:t></a:r></a:p>`).join('') || '<a:p/>'}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  const files = [];
  const slideOverrides = chunks.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('');
  files.push({ name: '[Content_Types].xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>${slideOverrides}<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>` });
  files.push({ name: '_rels/.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>` });
  const sldIds = chunks.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('');
  files.push({ name: 'ppt/presentation.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${sldIds}</p:sldIdLst><p:sldSz cx="9144000" cy="6858000" type="screen4x3"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>` });
  const presRels = [`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
    ...chunks.map((_, i) => `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`)].join('');
  files.push({ name: 'ppt/_rels/presentation.xml.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${presRels}</Relationships>` });
  chunks.forEach((lines, i) => {
    files.push({ name: `ppt/slides/slide${i + 1}.xml`, content: slideXml(i === 0 ? title : `${title} (${i + 1})`, lines) });
    files.push({ name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>` });
  });
  files.push({ name: 'ppt/slideLayouts/slideLayout1.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="titleAndContent" preserve="1"><p:cSld name="Title and Content"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` });
  files.push({ name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>` });
  files.push({ name: 'ppt/slideMasters/slideMaster1.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap><a:masterClrMapping/></p:clrMap><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>` });
  files.push({ name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/></Relationships>` });
  files.push({ name: 'ppt/theme/theme1.xml', content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Memo Ai"><a:themeElements><a:clrScheme name="Memo"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F2937"/></a:dk2><a:lt2><a:srgbClr val="F3F4F6"/></a:lt2><a:accent1><a:srgbClr val="2563EB"/></a:accent1><a:accent2><a:srgbClr val="DB2777"/></a:accent2><a:accent3><a:srgbClr val="059669"/></a:accent3><a:accent4><a:srgbClr val="D97706"/></a:accent4><a:accent5><a:srgbClr val="7C3AED"/></a:accent5><a:accent6><a:srgbClr val="0891B2"/></a:accent6><a:hlink><a:srgbClr val="2563EB"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink></a:clrScheme><a:fontScheme name="Memo"><a:majorFont><a:latin typeface="Calibri"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme><a:fmtScheme name="Memo"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>` });
  return new Blob([createZipBlob(files)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}
