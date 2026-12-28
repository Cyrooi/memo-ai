// Memo Ai backend template (v23) — Cloudflare Workers + KV, free tier friendly.
// No secrets in this file. Set MEMO_API_KEY (and optional NOTIFY_WEBHOOK_URL)
// with: wrangler secret put MEMO_API_KEY
const COLLECTIONS = ['tasks', 'reminders', 'calendarEvents'];
const LIMITS = { tasks: 500, reminders: 300, calendarEvents: 1000 };
const MAX_BODY = 512 * 1024;

function cors(env, request) {
  const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get('Origin') || '';
  const ok = allowed.includes('*') || allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? (origin || '*') : (allowed[0] || 'null'),
    'Access-Control-Allow-Methods': 'GET,PUT,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization,Content-Type',
    'Vary': 'Origin'
  };
}
function json(env, request, data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...cors(env, request) } });
}
function authorized(env, request) {
  const expected = String(env.MEMO_API_KEY || '');
  if (!expected) return false;
  const got = String(request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (got.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}
async function readCollection(env, name) {
  const raw = await env.MEMO_KV.get(`memo:${name}`);
  try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
function cleanItems(name, items) {
  if (!Array.isArray(items)) throw new Error(`${name} must be an array`);
  return items.slice(0, LIMITS[name]).filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && x.id)
    .map((x) => ({ ...x, updatedAt: Number(x.updatedAt || x.createdAt || Date.now()) }));
}
async function writeCollection(env, name, items) {
  const clean = cleanItems(name, items);
  await env.MEMO_KV.put(`memo:${name}`, JSON.stringify(clean));
  return clean;
}
async function readBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Error('Body too large');
  return text ? JSON.parse(text) : {};
}
export function buildBriefing(state, now = new Date(), timeZone = 'Asia/Kolkata') {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const sameDay = (ts) => ts && new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts)) === day;
  const openTasks = (state.tasks || []).filter((t) => !t.done);
  const dueReminders = (state.reminders || []).filter((r) => !r.fired && Number(r.dueAt) <= now.getTime() + 86400000)
    .sort((a, b) => a.dueAt - b.dueAt);
  const todayEvents = (state.calendarEvents || []).filter((e) => sameDay(Number(e.startAt)))
    .sort((a, b) => a.startAt - b.startAt);
  return { date: day, generatedAt: now.toISOString(), openTasks: openTasks.slice(0, 10), dueReminders: dueReminders.slice(0, 10), todayEvents: todayEvents.slice(0, 20),
    counts: { openTasks: openTasks.length, dueReminders: dueReminders.length, todayEvents: todayEvents.length } };
}
async function getState(env) {
  const [tasks, reminders, calendarEvents] = await Promise.all(COLLECTIONS.map((n) => readCollection(env, n)));
  return { tasks, reminders, calendarEvents };
}
async function runCron(env, now = new Date()) {
  const state = await getState(env);
  const due = state.reminders.filter((r) => !r.fired && Number(r.dueAt) <= now.getTime());
  if (due.length) {
    const ids = new Set(due.map((r) => r.id));
    state.reminders = state.reminders.map((r) => ids.has(r.id) ? { ...r, fired: true, notifiedAt: now.getTime(), updatedAt: now.getTime() } : r);
    await writeCollection(env, 'reminders', state.reminders);
    if (env.NOTIFY_WEBHOOK_URL) {
      await fetch(env.NOTIFY_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'memo-ai.reminders-due', reminders: due.map(({ id, text, dueAt }) => ({ id, text, dueAt })) }) }).catch(() => null);
    }
  }
  const briefing = buildBriefing(state, now, env.TIMEZONE || 'Asia/Kolkata');
  await env.MEMO_KV.put('memo:briefing', JSON.stringify(briefing));
  return { due: due.length, briefing };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env, request) });
    if (url.pathname === '/health') return json(env, request, { ok: true, service: 'memo-ai-backend', version: 'v23', configured: Boolean(env.MEMO_API_KEY && env.MEMO_KV) });
    if (!env.MEMO_KV) return json(env, request, { error: 'MEMO_KV binding missing' }, 503);
    if (!env.MEMO_API_KEY) return json(env, request, { error: 'MEMO_API_KEY secret not set' }, 503);
    if (!authorized(env, request)) return json(env, request, { error: 'Unauthorized' }, 401);
    try {
      if (request.method === 'GET' && url.pathname === '/state') return json(env, request, await getState(env));
      if (request.method === 'PUT' && url.pathname === '/state') {
        const body = await readBody(request); const out = {};
        for (const name of COLLECTIONS) if (name in body) out[name] = await writeCollection(env, name, body[name]);
        return json(env, request, { ok: true, ...out });
      }
      const m = url.pathname.match(/^\/(tasks|reminders|calendarEvents)(?:\/([^/]+))?$/);
      if (m) {
        const [, name, id] = m; let items = await readCollection(env, name);
        if (request.method === 'GET' && !id) return json(env, request, { [name]: items });
        if (request.method === 'POST' && !id) {
          const body = await readBody(request);
          const item = { ...body, id: String(body.id || crypto.randomUUID()), createdAt: Number(body.createdAt || Date.now()), updatedAt: Date.now() };
          items = [item, ...items.filter((x) => x.id !== item.id)];
          await writeCollection(env, name, items); return json(env, request, { item }, 201);
        }
        if (request.method === 'PUT' && id) {
          const body = await readBody(request); const now = Date.now();
          const idx = items.findIndex((x) => x.id === decodeURIComponent(id));
          const item = { ...(idx >= 0 ? items[idx] : {}), ...body, id: decodeURIComponent(id), updatedAt: now };
          if (idx >= 0) items[idx] = item; else items.unshift(item);
          await writeCollection(env, name, items); return json(env, request, { item });
        }
        if (request.method === 'DELETE' && id) {
          items = items.filter((x) => x.id !== decodeURIComponent(id));
          await writeCollection(env, name, items); return json(env, request, { ok: true });
        }
      }
      if (request.method === 'GET' && url.pathname === '/briefing') {
        const saved = await env.MEMO_KV.get('memo:briefing');
        return json(env, request, saved ? JSON.parse(saved) : buildBriefing(await getState(env), new Date(), env.TIMEZONE || 'Asia/Kolkata'));
      }
      if (request.method === 'POST' && url.pathname === '/cron/run') return json(env, request, await runCron(env));
      return json(env, request, { error: 'Not found' }, 404);
    } catch (err) { return json(env, request, { error: String(err.message || err) }, 400); }
  },
  async scheduled(event, env, ctx) { ctx.waitUntil(runCron(env, new Date(event.scheduledTime || Date.now()))); }
};
