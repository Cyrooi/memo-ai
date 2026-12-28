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
- **Live Web Search & Link Reader (\$0, No Key Needed):** Built-in CORS-enabled internet search directly from your phone/browser connection with automatic failover (**Keenable Search** → **Firecrawl Search** → **Google News RSS** → **Wikipedia**), multi-turn follow-up rewriting (e.g. `"Check again"`), live weather & currency rates, pasted URL reading, clickable source citations, and a one-tap **Globe** toggle in the composer.
- **Free Image Generation (\$0, No Key Needed):** Ask `"Generate an image of ..."` right in chat to create images via Pollinations (`image.pollinations.ai`) with one-tap **Save** and **New variation** buttons. The anonymous free tier allows ~1 image every 45 seconds per network and may include a small corner watermark.
- **One-Tap CSV / Excel Download:** Any Markdown table in an AI reply gets a **Download CSV** button that opens directly in Excel, Numbers, or Google Sheets.
- **iOS & Android Home Screen App:** Full `manifest.webmanifest`, `apple-touch-icon`, safe-area insets for notch/Dynamic Island/Home Indicator, `visualViewport` keyboard sync, `16px+` inputs (no iOS zoom), and auto-updating offline service worker.
- **Smart Memos:** Capture text or voice memos, pin/tag/search them, save any AI chat reply to Memos in one tap, and run AI actions (**Summarize**, **Action items**, **Polish**, **Chat with AI**).
- **Private & Local-First:** All chats, memos, and optional keys live only on your device (`localStorage`), with JSON backup Export/Import.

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
