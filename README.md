# Memo Ai

A calm, mobile-first AI chat assistant and smart memo notebook. Designed as an installable Progressive Web App (PWA) so it works natively on **iPhone / iPad (iOS Safari)**, **Android (Chrome)**, and **desktop** — **\$0 forever, zero credit card required.**

## Features

- **Zero-Setup Free Instant Mode (Default):** Works immediately on your phone with **no API key, no account signup, and no credit card**. Memo Ai connects directly to CORS-enabled, \$0 anonymous public gateways with automatic failover:
  1. **Kilo Auto Free** (`kilo-auto/free`)
  2. **Kilo Free Router** (`openrouter/free`)
  3. **Nemotron Lightning** (`nvidia/nemotron-3.5-lightning:free`)
  4. **Pollinations Free** (`openai`)
  5. **OVH Qwen 3.8 27B** (`Qwen3.8-27B`)
  6. **OVH Llama 3.3 70B** (`Meta-Llama-3_3-70B-Instruct`)
- **Built-in Key Pool (Mini FreeLLMAPI — No PC, No VPN, \$0):** Stack free no-card API keys right inside your phone/browser across **7 verified CORS-enabled providers** (**Groq**, **Google Gemini**, **OpenRouter `:free`**, **Cerebras**, **Mistral free plan**, **Cohere Trial**, and **LLM7 free models**). Includes multiple backup keys per provider, touch-friendly priority reordering, automatic key rotation & rate-limit cooldowns, daily reply counts, optional custom model overrides (OpenRouter locked to `:free`), and automatic failover to **Free Instant**.
- **Optional FreeLLMAPI Server Mode:** Connect to any self-hosted FreeLLMAPI endpoint (`/llm/v1` via local proxy, or your own HTTPS URL + unified key) to pool 87 free providers.
- **Smart Live Web Search & Link Reader (\$0, No Key Needed):** Built-in CORS-enabled internet search directly from your phone/browser connection with automatic failover (**Keenable Search** → **Firecrawl Search** → **Google News RSS** → **Wikipedia**), multi-turn follow-up rewriting (e.g. `"Check again"`), live weather & currency rates, pasted URL reading, clickable source citations, and a one-tap **Globe** toggle in the composer.
- **Free Image Generation (\$0, No Key Needed):** Ask `"Generate an image of ..."` right in chat to create images via Pollinations (`image.pollinations.ai`) with one-tap **Save** and **New variation** buttons. The anonymous free tier allows ~1 image every 45 seconds per network and may include a small corner watermark.
- **One-Tap CSV / Excel Download:** Any Markdown table in an AI reply gets a **Download CSV** button that opens directly in Excel, Numbers, or Google Sheets.
- **iOS & Android Home Screen App:** Full `manifest.webmanifest`, `apple-touch-icon`, safe-area insets for notch/Dynamic Island/Home Indicator, `visualViewport` keyboard sync, `16px+` inputs (no iOS zoom), and auto-updating offline service worker.
- **Smart Memos:** Capture text or voice memos, pin/tag/search them, save any AI chat reply to Memos in one tap, and run AI actions (**Summarize**, **Action items**, **Polish**, **Chat with AI**).
- **Private & Local-First:** All chats, memos, and optional keys live only on your device (`localStorage`), with JSON backup Export/Import.
- **Faster replies (v19):** Free Instant auto mode hedges providers — if the first gateway has not streamed a token within ~2.8s, the next starts in parallel and the first to stream wins. Provider order is learned from measured time-to-first-token on your device, connections are pre-warmed, context is size-capped, and the installed app opens instantly from cache (stale-while-revalidate). Direct-key modes stay sequential so your own quota is never doubled.
- **Memory (v19):** Say "remember that …" and Memo Ai keeps the fact on your device and uses it in future chats; "what do you remember?" lists it, "forget …" removes it, and Settings → Memory lets you review/delete. Short facts like "My name is …" or "I prefer …" are captured automatically. Memories are included in backup Export/Import.
- **Readable + smart search (v20):** Removed the background glow that washed out text, fixed dark-theme contrast, shortened provider/model labels in message headers, and Auto web search now runs only for live-data questions (news, prices, weather, latest) — simple questions answer instantly with no irrelevant sources.
- **Agent step 1 (v21):** Agent mode toggle (robot button in composer / Settings) shows plan → tool → check steps in chat. Free on-device tools: **Tasks** ("add task …", "my tasks", "done task 1", Tasks view), **Reminders** ("remind me to … in 30 minutes / tomorrow at 9am", local notifications while the app is open or installed and recently used — no background server yet), **public GitHub repo reading** (paste a `github.com/owner/repo` link; metadata + README via the free GitHub API, no token, private repos not supported), **text/code file attachment** (paperclip, up to 5 files / 512 KB each, read on-device), and a **Run button on JavaScript code blocks** (opaque-origin sandboxed iframe, console output captured, 3-second timeout). Tasks/reminders are included in backup Export/Import. Repo editing is approval-first in v23; Gmail/background push still need your own deployed backend/connectors.
- **Agent step 2 (v22):** **Python Run button** on ```python blocks (Pyodide in an isolated Web Worker, lazy-downloaded on first run, no access to saved keys, 90s timeout), **PDF attachment** (PDF.js text extraction on-device, up to 10 MB / 30 pages) and **image OCR** (Tesseract.js on-device, English; image details beyond text are not seen), **multi-step agent tool loop** in Agent mode (model can request web_search / read_url / github_repo / search_files, results feed back for up to 3 tool rounds, steps shown in chat), **Export project .zip** on code replies (filename hints honoured, plus the full reply as Markdown), and **voice output** (Listen button on replies, optional Speak replies in Settings; voice input now shows interim words). Heavy engines load from free CDN only when first used.
- **Agent step 3 (v23):** **Cloudflare Worker backend template** in [`backend/`](backend/README.md) (tasks/reminders/calendar KV API, cron due-reminder checks + daily briefing refresh, optional webhook secret; **template only — not deployed, no secrets in repo**, you deploy it free yourself), **approval-first GitHub write** (optional fine-grained token saved only on device, excluded from backup, sent only to `api.github.com`; every create/replace needs the review dialog + checkbox for that exact repo/branch/path/content; code blocks get a **GitHub…** button that only prefills the form), **calendar .ics import/export** (Tasks → Calendar, chat "my calendar" / "add event Dentist tomorrow at 9am"; recurring imports as first occurrence, TZID times read as device-local), and **proactive daily briefing** built locally (home chip, "daily briefing" in chat, Tasks card, once-a-day ready toast after 6am). Backend sync merges by id/latest update; Worker/GitHub keys are forgotten by Delete all data.
- **Conversation library (v24):** Search inside all chats from History (title + message text, with match snippet), and each chat's **···** menu can **Pin** (stays on top), **Rename**, **Archive** (hidden until you open Archived; sending in it restores it), **Export .md** (Markdown file with sources), or **Delete** (with confirmation). All on-device; pin/archive state rides along in backup Export/Import.
- **Edit & regenerate (v25):** Every message you sent has **Copy** and **Edit** — editing opens it in place, and **Send edited** re-asks from that point (it asks first if later messages would be removed; attachments are not re-sent). Every AI reply has **Regenerate** to re-ask the same question for a fresh reply, including after an error. On-device task/reminder/memory replies cannot be regenerated, so they are never repeated by accident. A draft or attachments waiting in the composer are kept untouched.
- **HTML preview (v26):** HTML code blocks in a reply get **Preview** (sandboxed iframe — scripts run, but the preview cannot read your chats, memos, or saved keys, submit forms, or open popups) and **Download .html**. Ask for a website, page, or game and Memo Ai is told to answer with one self-contained HTML block so Preview works in one tap. Fragments are wrapped into a full page automatically.
- **Branch chat (v27):** Every message has **Branch** \u2014 it forks a new chat copying everything up to that point, so you can try a different direction while the original chat stays untouched. **Duplicate** in a chat's **\u00b7\u00b7\u00b7** menu copies the whole chat. Branches are normal chats (rename/pin/archive/export, included in backup).
- **Follow-up chips (v28):** Under the latest reply, tap-to-continue suggestion chips (for example *Explain more simply*, *Give a real example*, or for code *Explain this code* / *Add error handling*; for tables *Summarise this table*). Built on-device from the shape of the reply — no extra AI call or cost until you tap one. A draft or attachments waiting in the composer are kept untouched.
- **Reply feedback (v29):** Every AI reply has **👍 Helpful** / **👎 Not helpful** (tap again to clear). It is stored only on your device on that message (included in backup), and recent feedback quietly steers the next reply — after a 👎 Memo Ai answers clearer and shorter in plain words; repeated 👍 keeps the same style. No extra AI call or cost.
- **Slash commands (v30):** Type `/` in the message box for a Muse-style command menu (tap, or arrow keys + Enter/Tab; picking only fills the box, you still tap Send). `/help`, `/briefing`, `/tasks`, `/task …`, `/remind …`, `/calendar`, `/event …`, `/remember …`, `/memory` run on-device free; `/image …`, `/search …`, `/explain …`, `/summarise …`, `/code …` use the free AI. Unknown `/words` are sent as normal messages.
- **Prompt library (v31):** Tap the **bookmark button** above the message box for built-in prompt templates (plan my week, explain simply, draft a reply, brainstorm, checklist, check before I send) plus **your own saved prompts** — type a prompt, open the library, tap **Save current draft** (up to 50, delete with ×). Tapping a prompt only fills the message box (a draft you already typed is kept, the prompt is added after it); nothing is sent and no AI call is made until you tap Send. `/prompts` lists the library in chat. Saved prompts stay on this device and ride along in backup Export/Import; Delete all data removes them.
- **Goals (v32):** Muse-style durable goals tracked on-device — Tasks → Goals (add, +10%, mark done/reopen, delete, progress bar, latest log entry) or in chat: "add goal …", "my goals", "goal 1 50% finished chapter 2", "log goal 1 practised today", "done goal 1", plus `/goal …` and `/goals`. Active goals show in the daily briefing. No AI call or server; goals ride along in backup Export/Import and Delete all data removes them.
- **Habits (v33):** Daily habits with streaks on-device — Tasks → Habits (add, **Done today ✓** / Undo today, delete, streak count) or in chat: "add habit Read 10 minutes", "my habits", "done habit 1" (again undoes today), plus `/habit …` and `/habits`. Today's habits show in the daily briefing; a streak survives until the day ends unchecked. No AI call or server; habits ride along in backup Export/Import and Delete all data removes them.
- **Proactive home (v19):** Time-aware greeting (by name, if remembered) and suggestion chips built locally from your recent chats and memos — no AI call, no cost.

## Install on iPhone / iPad

Open **https://cyrooi.github.io/memo-ai/** in Safari → tap **Share** → tap **Add to Home Screen** → launch **Memo Ai** from your Home Screen.

## Install on Android

Open **https://cyrooi.github.io/memo-ai/** in Chrome → tap the **three-dot menu** → **Add to Home screen** / **Install app**.

## Keeping it 100% free forever

- **Free Instant** mode never asks for a key, account, or card (`cost: 0`).
- If you add optional keys under **Direct keys**, **never attach a credit card** to your provider accounts so hitting a limit simply pauses or fails over to the next free provider instead of charging you.
- OpenRouter requests are locked in code to `:free` model IDs only.

## Run locally alongside FreeLLMAPI

Make sure FreeLLMAPI is running on `http://127.0.0.1:3001`, then run:

```bash
node server.mjs
```

Open `http://127.0.0.1:5174`. Requests to `/llm/*` are proxied directly to FreeLLMAPI (`FREELLMAPI_URL` env var overrides the target).
