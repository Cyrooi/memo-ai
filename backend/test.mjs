import worker, { buildBriefing } from './src/index.js';
const store = new Map();
const env = { MEMO_API_KEY: 'test-only-key', ALLOWED_ORIGIN: 'https://cyrooi.github.io', TIMEZONE: 'Asia/Kolkata',
  MEMO_KV: { get: async (k) => store.get(k) ?? null, put: async (k, v) => store.set(k, v) } };
const req = (path, init = {}) => new Request(`https://example.workers.dev${path}`, { ...init, headers: { Authorization: 'Bearer test-only-key', 'Content-Type': 'application/json', Origin: 'https://cyrooi.github.io', ...(init.headers || {}) } });
let r = await worker.fetch(req('/health'), env); if (!r.ok) throw new Error('health');
r = await worker.fetch(new Request('https://example.workers.dev/state'), env); if (r.status !== 401) throw new Error('auth');
r = await worker.fetch(req('/state', { method: 'PUT', body: JSON.stringify({ tasks: [{ id: 't1', title: 'Ship', done: false }], reminders: [{ id: 'r1', text: 'Call', dueAt: Date.now() - 1000, fired: false }], calendarEvents: [] }) }), env);
if (!r.ok) throw new Error('put state');
let waited; await worker.scheduled({ scheduledTime: Date.now() }, env, { waitUntil: (p) => { waited = p; } }); await waited;
r = await worker.fetch(req('/briefing'), env); const b = await r.json();
if (b.counts.openTasks !== 1) throw new Error('briefing counts');
const state = await (await worker.fetch(req('/state'), env)).json();
if (!state.reminders[0].fired) throw new Error('cron did not fire reminder');
if (!buildBriefing(state).date) throw new Error('briefing date');
console.log('backend tests passed');
