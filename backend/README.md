# Memo Ai backend (optional, free Cloudflare Worker template)

This is a **template in the repo — not deployed automatically**. Memo Ai works without it.
Deploy it yourself only if you want tasks/reminders/calendar sync plus cron checks
while the phone app is closed. Cloudflare Workers + KV free tiers apply; check current
limits before relying on it. No credit card is added by this template.

## What it does
- Authenticated JSON API for `tasks`, `reminders`, `calendarEvents` stored in Workers KV.
- `GET /health`, `GET|PUT /state`, CRUD `/{collection}` and `/{collection}/{id}`,
  `GET /briefing`, `POST /cron/run` (manual test).
- Cron every 15 minutes marks due reminders fired and refreshes the daily briefing.
  Cron alone cannot push to iPhone; the app reads the briefing on open/sync.
  Optional `NOTIFY_WEBHOOK_URL` secret receives due reminders if you set one.

## Deploy (your Cloudflare account)
```bash
cd backend
npx wrangler login
npx wrangler kv namespace create MEMO_KV
# paste the printed id into wrangler.toml (placeholder line; the id is not a secret)
npx wrangler secret put MEMO_API_KEY   # choose a long random key; never commit it
npx wrangler deploy
```
Then in Memo Ai → Settings → Backend sync, paste the Worker URL
(`https://memo-ai-backend.<your-subdomain>.workers.dev`) and the same key.
The key is saved only on that device and is excluded from Memo Ai backup export.

## Security
- Keep `ALLOWED_ORIGIN` set to your exact Memo Ai origin.
- Never commit `.dev.vars`, the API key, or a webhook URL.
- Rotate the key with `wrangler secret put MEMO_API_KEY` if it is ever shared.
- This is a single-user template, not multi-user auth.
