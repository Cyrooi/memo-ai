# Memo Ai

A calm, mobile-first AI chat assistant and smart memo notebook powered by **FreeLLMAPI** and free-tier LLM providers. Designed as an installable Progressive Web App (PWA) so it works natively on **iPhone / iPad (iOS Safari)**, **Android (Chrome)**, and **desktop**.

## Features

- **iOS & Android Home Screen App:** Full `manifest.webmanifest`, `apple-touch-icon`, safe-area insets for notch/Dynamic Island/Home Indicator, `100dvh` mobile layout, `16px+` inputs (no iOS zoom), and offline service worker.
- **Dual Free AI Engine:**
  - **FreeLLMAPI server mode:** Connect to any FreeLLMAPI endpoint (`/llm/v1` via local proxy, or your own HTTPS URL + unified API key) to tap 87 free providers.
  - **Direct free-tier failover mode (zero server needed):** Add free API keys for Groq, Google Gemini, OpenRouter (`:free`), Cerebras, or Mistral right on your device — Memo Ai automatically fails over if one hits a rate limit.
- **Smart Memos:** Capture text or voice memos, pin/tag/search them, save any AI chat reply to Memos in one tap, and run AI actions (**Summarize**, **Action items**, **Polish**, **Chat with AI**).
- **Private & Local-First:** All chats, memos, and API keys live in your device's `localStorage`, with JSON backup Export/Import.

## Run locally alongside FreeLLMAPI

Make sure FreeLLMAPI is running on `http://127.0.0.1:3001`, then run:

```bash
node server.mjs
```

Open `http://127.0.0.1:5174`. Requests to `/llm/*` are proxied directly to FreeLLMAPI (`FREELLMAPI_URL` env var overrides the target).

## Install on iPhone / iPad

iOS Safari requires **HTTPS** (or localhost) for full PWA support. Deploy this folder to any zero-cost, no-credit-card static host:

- **GitHub Pages** (free forever, HTTPS included, zero credit card required)
- **Cloudflare Pages** (free static hosting tier, HTTPS included, zero credit card required)

Then open the HTTPS URL in Safari, tap **Share → Add to Home Screen**, and launch **Memo Ai** from your home screen.

## Keeping it 100% free forever

- **Do not attach a credit card** to your provider accounts (Groq, Google AI Studio, OpenRouter, Cerebras, Mistral). Without billing attached, hitting a limit simply pauses or fails over to the next free key — you can never be charged.
- OpenRouter requests in Memo Ai are locked to `:free` model IDs only.
- FreeLLMAPI runs strictly on its free open-source `monthly` catalog tier (no paid license key) and includes 9 keyless providers out of the box.
