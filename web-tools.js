// Memo Ai — Zero-key, CORS-enabled live web search & page reader
// Works directly from the user's browser/phone internet connection (no API key, no server required).

const KEENABLE_SEARCH_URL = 'https://api.keenable.ai/v1/search/public';
const KEENABLE_FETCH_URL = 'https://api.keenable.ai/v1/fetch/public';
const FIRECRAWL_SEARCH_URL = 'https://api.firecrawl.dev/v2/search';
const FIRECRAWL_SCRAPE_URL = 'https://api.firecrawl.dev/v2/scrape';
const RSS2JSON_URL = 'https://api.rss2json.com/v1/api.json';
const WIKIPEDIA_SEARCH_URL = 'https://en.wikipedia.org/w/api.php';

const engineCooldowns = new Map();
const COOLDOWN_MS = 120000;

function isCoolingDown(engineId) {
  return (engineCooldowns.get(engineId) || 0) > Date.now();
}

function markRateLimited(engineId) {
  engineCooldowns.set(engineId, Date.now() + COOLDOWN_MS);
}

function withTimeout(ms, externalSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Timeout after ${ms / 1000}s`)), ms);
  const onAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
    }
  };
}

function stripHtml(raw) {
  return String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function cleanSnippet(text, maxLen = 420) {
  const clean = String(text || '')
    .replace(/#+\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen).trim()}…` : clean;
}

export function extractUrls(text, maxCount = 2) {
  const matches = String(text || '').match(/https?:\/\/[^\s<>)"'\]`]+/gi) || [];
  const seen = new Set();
  const out = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;!?]+$/, '');
    try {
      const u = new URL(cleaned);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
      if (seen.has(u.href)) continue;
      seen.add(u.href);
      out.push(u.href);
      if (out.length >= maxCount) break;
    } catch {
      // ignore invalid URL
    }
  }
  return out;
}

const IMAGE_GEN_URL = 'https://image.pollinations.ai/prompt';

function isMetaOrRetryMessage(text) {
  const lower = String(text || '')
    .toLowerCase()
    .replace(/[.,!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!lower) return true;
  if (/^(check again|try again|search again|look again|look it up again|retry|redo|recheck|refresh|reload|check now|try now|search now|now check|now try|please check|check please|check|again|same|same thing|do it|do it now|do that|fix it|fix that|let me fix that|go ahead|continue|proceed|show me|show it|send it|tell me|give me the data|show me the data|still not working|not working|try one more time|one more time|why no internet|do you have internet|you have internet now|can you check now|are you connected|nothing changed|it still says no)[!?.]*$/.test(lower)) {
    return true;
  }
  return false;
}

export function isImageGenerationRequest(text) {
  const clean = String(text || '').trim();
  if (!clean) return false;
  const lower = clean.toLowerCase();

  // Questions about image generation or requests to SEARCH existing images are not generation commands
  if (/^(how (do|can|to)|why (can't|cannot|won't|don't)|can you\s+(explain|describe|tell)|what is|is there)\b/.test(lower) && !/^can you\s+(please\s+)?(generate|create|make|draw|paint|sketch|render|illustrate|design)\s+(me\s+)?(an?|the|some)?\s*(image|picture|photo|illustration|drawing|painting|sketch|art|artwork|logo|icon|poster|wallpaper|banner|portrait|avatar|sticker|meme|outfit|look|mockup|visual)/i.test(lower)) {
    return false;
  }
  if (/\b(search|find|look up|google|browse|download|stock)\s+(for\s+)?(images?|photos?|pictures?|pics?|wallpapers?)\b/i.test(lower) && !/\b(generate|create|draw|paint|sketch|render)\b/i.test(lower)) {
    return false;
  }

  // Direct visual creation verbs + visual nouns
  if (/\b(generate|create|make|draw|paint|sketch|render|illustrate|design|produce|visualize)\b(?:\s+\w+){0,4}\s+\b(image|picture|pic|photo|photograph|illustration|drawing|painting|sketch|artwork|art|logo|icon|poster|wallpaper|banner|portrait|avatar|sticker|meme|mockup|scene|visual|outfit|look|fashion look)\b/i.test(lower)) {
    // Avoid false positives like "create a table", "make a photo list", "design an icon spec"
    if (/\b(table|spreadsheet|csv|excel|list|outline|plan|guide|prompt|prompts|caption|description|script|code|svg code|html|css|database|schedule|email|resume|essay)\b/i.test(lower) && !/\b(generate|draw|paint|render)\s+(an?|the)?\s*(image|picture|photo)\b/i.test(lower)) {
      return false;
    }
    return true;
  }

  // Imperative "draw me ...", "paint me ...", "sketch ..."
  if (/^(please\s+|can you\s+|could you\s+)?(draw|paint|sketch|illustrate|imagine)\s+(me\s+)?(an?|the|some|\w)/i.test(clean)) {
    if (/\b(chart|diagram|table|flow|architecture|timeline|map route|conclusion|comparison)\b/i.test(lower)) {
      return false;
    }
    return true;
  }

  return false;
}

export function extractImagePrompt(text) {
  let p = String(text || '').replace(/\s+/g, ' ').trim();
  p = p
    .replace(/^(please\s+|can you\s+|could you\s+|would you\s+|hey\s+|hi\s+|memo ai\s*,?\s*)+/i, '')
    .replace(/^(generate|create|make|draw|paint|sketch|render|illustrate|design|produce|visualize)\s+(for\s+)?(me\s+)?(an?|the|some)?\s*/i, '')
    .replace(/^(new\s+|realistic\s+|high[- ]quality\s+|beautiful\s+|cute\s+|cool\s+|chic\s+|detailed\s+)?(image|picture|pic|photo|photograph|illustration|drawing|painting|sketch|artwork|art|portrait|wallpaper|visual|scene)\s+(of|showing|depicting|with|featuring)\s+(an?\s+|the\s+)?/i, (_, adj, _noun, _prep, art) => (adj ? `${adj.trim()} ` : (art || '')))
    .replace(/^image\s+of\s+/i, '')
    .trim();
  // Preserve original text if stripping emptied it out
  return (p || String(text || '').trim()).slice(0, 420);
}

export function generateImageUrl(prompt, { width = 512, height = 512, seed } = {}) {
  const cleanPrompt = String(prompt || '').trim().slice(0, 420);
  const finalSeed = Number.isFinite(seed) ? Math.floor(seed) : Math.floor(Math.random() * 1000000);
  return {
    url: `${IMAGE_GEN_URL}/${encodeURIComponent(cleanPrompt)}?width=${width}&height=${height}&nologo=true&seed=${finalSeed}`,
    seed: finalSeed,
    prompt: cleanPrompt
  };
}

export async function fetchGeneratedImage(prompt, { width = 512, height = 512, seed, signal = null } = {}) {
  const { url, seed: finalSeed, prompt: cleanPrompt } = generateImageUrl(prompt, { width, height, seed });
  if (!cleanPrompt) throw new Error('Please describe the image you want to create.');

  const runFetch = async () => {
    const { signal: reqSignal, cleanup } = withTimeout(45000, signal);
    try {
      return await fetch(url, { signal: reqSignal });
    } finally {
      cleanup();
    }
  };

  let res = await runFetch();
  // Retry once on transient 503 queue busy (never retry 402 rate limit)
  if (res.status === 503 && !signal?.aborted) {
    await new Promise((resolve) => setTimeout(resolve, 2200));
    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
    res = await runFetch();
  }

  if (!res.ok) {
    let errText = '';
    try {
      const json = await res.json();
      errText = json?.error?.message || json?.message || '';
    } catch {
      try { errText = (await res.text()).slice(0, 200); } catch { /* ignore */ }
    }
    if (res.status === 402 || /FREE_LIMIT|rate limit|Retry after/i.test(errText)) {
      const retryMatch = errText.match(/Retry after\s+(\d+s?)/i);
      const waitLabel = retryMatch ? retryMatch[1] : '45s';
      throw new Error(`Free image limit reached (1 image per 45 seconds). Please wait about ${waitLabel} and try again.`);
    }
    if (res.status === 503) {
      throw new Error('The free image generator is busy right now. Please try again in a few seconds.');
    }
    throw new Error(errText || `Image generation failed (HTTP ${res.status}).`);
  }

  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.startsWith('image/')) {
    throw new Error('The free image service did not return an image. Please try again.');
  }
  const blob = await res.blob();
  if (!blob || blob.size < 200) {
    throw new Error('Generated image was empty. Please try a different prompt.');
  }
  return { blob, url, prompt: cleanPrompt, seed: finalSeed, mimeType: blob.type || ct };
}

export function isStaleRefusal(content) {
  const txt = String(content || '').trim();
  if (!txt || txt.length > 900) return false;
  const hasSelf = /\b(i|i'm|i am|sorry|unfortunately|as an ai|nothing has changed on my end)\b/i.test(txt);
  if (!hasSelf) return false;
  return /\b((still\s+)?(cannot|can't|can not|am unable to|unable to|do not have|don't have|lack)|no)\b.{0,70}\b(access\s+(the\s+)?(internet|web|live|real[- ]?time)|browse\s+(the\s+)?(internet|web)|internet\s+access|web\s+access|live\s+(web|data|internet|search)|real[- ]?time\s+(data|info|information|access|search)|retrieve\s+(live|aviation|flight|real[- ]?time)|generate\s+(or\s+edit\s+)?images?|create\s+images?|make\s+images?|draw\s+images?)\b/i.test(txt);
}

function normalizePrevUserMessages(previousUserMessages) {
  if (Array.isArray(previousUserMessages)) {
    return previousUserMessages.map((m) => String(m || '').trim()).filter(Boolean);
  }
  const single = String(previousUserMessages || '').trim();
  return single ? [single] : [];
}

function findLastSubstantiveUserMessage(previousUserMessages) {
  const list = normalizePrevUserMessages(previousUserMessages);
  for (let i = list.length - 1; i >= 0; i--) {
    const candidate = list[i];
    if (!candidate) continue;
    if (isMetaOrRetryMessage(candidate)) continue;
    if (isImageGenerationRequest(candidate)) continue;
    const stripped = candidate.replace(/https?:\/\/\S+/gi, ' ').trim();
    if (stripped.length < 4) continue;
    if (/^(hi|hey|hello|yo|sup|thanks|thank you|thx|ok|okay|cool|great|nice|bye|good (morning|afternoon|evening|night))[!.?\s]*$/i.test(stripped)) continue;
    return stripped;
  }
  return '';
}

export function findLastImagePrompt(previousUserMessages) {
  const list = normalizePrevUserMessages(previousUserMessages);
  for (let i = list.length - 1; i >= 0; i--) {
    const candidate = list[i];
    if (isImageGenerationRequest(candidate)) return extractImagePrompt(candidate);
    if (!isMetaOrRetryMessage(candidate)) return '';
  }
  return '';
}

export function isRetryMessage(text) {
  return isMetaOrRetryMessage(text);
}

function stripQueryBoilerplate(text) {
  return String(text || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(please\s+|can you\s+|could you\s+|would you\s+|hey\s+|hi\s+|memo ai\s*,?\s*)+/i, '')
    .replace(/^(search( the web)?( for)?|look up|find( me)?|tell me|give me|show me|get me|check)\s+/i, '')
    .trim();
}

export function shouldSearchWeb(text, mode = 'auto', previousUserMessages = []) {
  if (mode === 'off') return false;
  const clean = String(text || '').trim();
  if (!clean) return false;
  if (isImageGenerationRequest(clean)) return false;
  if (mode === 'always') return true;

  const lower = clean.toLowerCase();
  // Small talk / self-contained work never needs the web (fast path).
  if (/^(hi|hey|hello|yo|sup|thanks|thank you|thx|ok|okay|cool|great|nice|bye|good (morning|afternoon|evening|night))[!.?\s]*$/.test(lower)) return false;
  if (/^(who are you|what is your name|what can you do|why no internet|do you have internet|can you search)\b[?.!\s]*$/.test(lower)) return false;
  // Pure arithmetic / unit maths
  if (/^[\d\s+\-*/().,%x×÷=]+$/.test(lower)) return false;
  if (/\b(what is|calculate|how much is)\s+[\d(]/.test(lower) && /[+\-*/x×÷]/.test(lower)) return false;
  if (/^(reply|respond|answer) with (only|just)\b/.test(lower)) return false;
  // Writing, coding, planning, explaining stable concepts: model-only.
  if (/^(rewrite|rephrase|proofread|fix grammar|shorten|polish|humanize|translate|summari[sz]e|draft|write|compose|brainstorm|plan|organize|organise|explain|teach me|help me (write|plan|draft|brainstorm|understand)|give me (ideas|a list of ideas)|code|debug|fix (this|the) (code|bug|error))\b/.test(lower)
      && !/\b(latest|news|today|current|price|search|look up|online|202[5-9])\b/.test(lower)) return false;

  // Build / rebuild requests ("Again build it now", "build a calculator") should
  // not hijack into web search just because of words like "now".
  if (/\b(build|rebuild|recreate|remake|redo|create|make)\b/.test(lower)
      && /\b(it|that|this|app|website|web ?page|game|tool|dashboard|calculator|chart|quiz|timer|3d|scene|demo|html|again)\b/.test(lower)
      && !/\b(latest|news|today|yesterday|tomorrow|weather|forecast|price|cost|stock|score|match|search|look ?up|online|live|sources?|cite|202[5-9])\b/.test(lower)) return false;

  // Retry/follow-up: search only if the original topic needed live data.
  if (isMetaOrRetryMessage(clean)) {
    const prev = findLastSubstantiveUserMessage(previousUserMessages);
    return prev ? shouldSearchWeb(prev, 'auto', []) : false;
  }

  // Explicit request for the web / sources.
  if (/\b(search( the web| online| for)?|look ?up|browse|google|check online|find online|on the internet|with sources|cite|citations?)\b/.test(lower)) return true;

  // Time-sensitive / live-data signals.
  if (/\b(latest|today|tonight|tomorrow|yesterday|now|current(ly)?|live|news|recent(ly)?|update[sd]?|this (week|month|year)|breaking|trending)\b/.test(lower)) return true;
  if (/\b(weather|forecast|temperature|rain|humidity|traffic|score|scores|match result|who won|election|stock|share price|crypto|bitcoin|exchange rate|currency rate)\b/.test(lower)) return true;
  if (/\b(usd|inr|eur|gbp|jpy|aed|sgd|aud|cad|dollars?|rupees?|euros?|pounds?|dirhams?)\b[^.]{0,24}\b(to|in|into|vs|versus)\b[^.]{0,24}\b(usd|inr|eur|gbp|jpy|aed|sgd|aud|cad|dollars?|rupees?|euros?|pounds?|dirhams?)\b/.test(lower)) return true;
  if (/\b(price|prices|cost|fare|fares|ticket|tickets|flight|flights|hotel|hotels|train|bus|availability|available|in stock|opening hours|open now|schedule|timings?|release date|launched|version)\b/.test(lower)
      && /\b(how much|price|cost|fare|book|booking|available|when|where|latest|today|tomorrow|near|in|to|from|for)\b/.test(lower)) return true;
  if (/\b(near me|nearby|closest|best .* (in|near)|where (can i|to) (buy|find|get))\b/.test(lower)) return true;
  if (/\b(who is the (current|new)|current (ceo|president|prime minister|pm|chief minister|cm)|when (is|was|will)|how much (is|does|are))\b/.test(lower)) return true;
  if (/\b202[5-9]\b/.test(lower) && /\b(when|who|what|where|price|news|release|event|match|election|result)\b/.test(lower)) return true;

  // Everything else (general knowledge, capitals, history, concepts,
  // advice, creative work) answers directly — no slow, noisy search.
  return false;
}

export function buildSearchQuery(text, previousUserMessages = '') {
  const cleanRaw = String(text || '').replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim();
  let q = stripQueryBoilerplate(cleanRaw);
  const lastTopic = stripQueryBoilerplate(findLastSubstantiveUserMessage(previousUserMessages));

  // Pure retry / filler ("Check again", "Try again", "Let me fix that", "again") -> reuse last real topic
  const isPureRetry =
    isMetaOrRetryMessage(cleanRaw) ||
    !q ||
    /^(again|now|it|that|this|please|data|results?|more|retry|redo|refresh)[?.!\s]*$/i.test(q);

  if (isPureRetry && lastTopic) {
    return lastTopic.slice(0, 220).trim();
  }

  // Short follow-ups like "what about IndiGo?" benefit from prior user context
  if (q.split(/\s+/).length <= 5 && lastTopic && /^(what about|how about|and |also |compare |more |what else|any other|which one|for |in |on |from |to )/i.test(q)) {
    q = `${lastTopic.slice(0, 120)} ${q}`.trim();
  }

  return q.slice(0, 220).trim();
}

const OPEN_METEO_GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const OPEN_METEO_WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const EXCHANGE_RATE_URL = 'https://open.er-api.com/v6/latest'; // v89 single currency source — same as memo-world.js, rates never disagree

function getRegionInfo() {
  const lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
  const tz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  })();
  let gl = 'US';
  const langRegion = lang.split('-')[1];
  if (langRegion && /^[A-Za-z]{2}$/.test(langRegion)) {
    gl = langRegion.toUpperCase();
  } else if (/Kolkata|Calcutta|India/i.test(tz)) {
    gl = 'IN';
  } else if (/London/i.test(tz)) {
    gl = 'GB';
  } else if (/Sydney|Melbourne/i.test(tz)) {
    gl = 'AU';
  } else if (/Toronto|Vancouver/i.test(tz)) {
    gl = 'CA';
  }
  return { lang, gl, tz };
}

function isTimeSensitiveQuery(query) {
  return /\b(latest|today|tonight|yesterday|now|current|currently|live|news|update|updates|2025|2026|2027|price|fare|fares|rate|stock|score|match|schedule|release|launched|weather|forecast|traffic)\b/i.test(query);
}

function deduplicateDiverse(results, maxTotal = 6) {
  const seenUrls = new Set();
  const domainCounts = new Map();
  const out = [];
  for (const r of results) {
    if (!r || !r.url) continue;
    const normUrl = r.url.replace(/#.*$/, '').replace(/\/+$/, '');
    if (seenUrls.has(normUrl)) continue;
    const dom = r.domain || safeDomain(r.url);
    const count = domainCounts.get(dom) || 0;
    if (dom && count >= 2) continue;
    seenUrls.add(normUrl);
    if (dom) domainCounts.set(dom, count + 1);
    out.push(r);
    if (out.length >= maxTotal) break;
  }
  return out;
}

const WEATHER_CODES = {
  0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Fog', 48: 'Depositing rime fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow',
  80: 'Rain showers', 81: 'Moderate showers', 82: 'Violent showers', 95: 'Thunderstorm',
  96: 'Thunderstorm with hail', 99: 'Heavy thunderstorm with hail'
};

export async function fetchLiveWeatherIfRelevant(text, externalSignal = null) {
  const raw = String(text || '');
  // v59: both "weather in Chennai" and "Chennai weather today".
  const m = raw.match(/\b(?:weather|temperature|temp|forecast|rain|humidity)\s+(?:in|at|for|of)\s+([a-zA-Z\s,.-]{2,40}?)(?:\s+(?:today|tomorrow|now|this week|please|\?)|\s+\d+[.)]\s|[?.!,]|$)/i)
    || raw.match(/^\s*([a-zA-Z][a-zA-Z\s,.-]{1,38}?)\s+(?:weather|temperature|forecast)\b/i);
  if (!m) return null;
  const place = m[1].trim().replace(/[?.!,]+$/, '').replace(/^(?:what is|what's|how is|tell me)\s+/i, '');
  if (!place || place.length < 2) return null;

  const { signal, cleanup } = withTimeout(7000, externalSignal);
  try {
    const geoRes = await fetch(`${OPEN_METEO_GEO_URL}?name=${encodeURIComponent(place)}&count=1&format=json`, { signal });
    if (!geoRes.ok) throw new Error('geo');
    const geo = await geoRes.json();
    const loc = geo?.results?.[0];
    if (!loc) throw new Error('geo');
    const wUrl = `${OPEN_METEO_WEATHER_URL}?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`;
    const wRes = await fetch(wUrl, { signal });
    if (!wRes.ok) throw new Error('wx');
    const w = await wRes.json();
    const c = w?.current;
    if (!c) throw new Error('wx');
    const cond = WEATHER_CODES[c.weather_code] || `Code ${c.weather_code}`;
    const daily = (w?.daily?.time || []).map((day, idx) =>
      `${day}: ${w.daily.temperature_2m_min?.[idx]}°C–${w.daily.temperature_2m_max?.[idx]}°C, rain chance ${w.daily.precipitation_probability_max?.[idx] ?? '?'}%`
    ).join(' | ');
    return {
      title: `Live Weather: ${loc.name}${loc.country ? `, ${loc.country}` : ''}`,
      url: `https://open-meteo.com/`,
      domain: 'open-meteo.com',
      snippet: `Current (${c.time}): ${cond}, ${c.temperature_2m}°C (feels like ${c.apparent_temperature}°C), humidity ${c.relative_humidity_2m}%, wind ${c.wind_speed_10m} km/h. 3-day outlook: ${daily}`,
      publishedAt: String(c.time || '').slice(0, 10),
      engine: 'Weather'
    };
  } catch {
    // fall through to fallback below
  } finally {
    cleanup();
  }
  // v59 fallback: Open-Meteo free quota is per-IP and exhausts on shared
  // networks; wttr.in is free, keyless and CORS-enabled.
  try {
    const fb = withTimeout(8000, externalSignal);
    try {
      const res = await fetch(`https://wttr.in/${encodeURIComponent(place)}?format=j1`, { signal: fb.signal });
      if (!res.ok) return null;
      const data = await res.json();
      const c = data?.current_condition?.[0];
      if (!c) return null;
      const area = data?.nearest_area?.[0];
      const name = area?.areaName?.[0]?.value || place;
      const country = area?.country?.[0]?.value || '';
      const days = (data?.weather || []).slice(0, 3).map((d) => `${d.date}: ${d.mintempC}°C–${d.maxtempC}°C`).join(' | ');
      return {
        title: `Live Weather: ${name}${country ? `, ${country}` : ''}`,
        url: 'https://wttr.in/',
        domain: 'wttr.in',
        snippet: `Current: ${c.weatherDesc?.[0]?.value?.trim() || '—'}, ${c.temp_C}°C (feels like ${c.FeelsLikeC}°C), humidity ${c.humidity}%, wind ${c.windspeedKmph} km/h. 3-day outlook: ${days}`,
        publishedAt: '',
        engine: 'Weather'
      };
    } finally { fb.cleanup(); }
  } catch { return null; }
}

const CURRENCY_ALIASES = {
  dollar: 'USD', dollars: 'USD', usd: 'USD',
  rupee: 'INR', rupees: 'INR', inr: 'INR',
  euro: 'EUR', euros: 'EUR', eur: 'EUR',
  pound: 'GBP', pounds: 'GBP', gbp: 'GBP',
  yen: 'JPY', jpy: 'JPY', aed: 'AED', dirham: 'AED',
  sgd: 'SGD', aud: 'AUD', cad: 'CAD', cny: 'CNY', chf: 'CHF', sar: 'SAR', bdt: 'BDT', lkr: 'LKR', pkr: 'PKR'
};

export async function fetchLiveCurrencyIfRelevant(text, externalSignal = null) {
  const raw = String(text || '');
  const pair = raw.match(/(?:(\d+(?:\.\d+)?)\s*)?\b(USD|INR|EUR|GBP|JPY|AED|SGD|AUD|CAD|CNY|CHF|SAR|BDT|LKR|PKR|dollars?|rupees?|euros?|pounds?|yen|dirhams?)\b\s+(?:to|in|into|vs|versus)\s+\b(USD|INR|EUR|GBP|JPY|AED|SGD|AUD|CAD|CNY|CHF|SAR|BDT|LKR|PKR|dollars?|rupees?|euros?|pounds?|yen|dirhams?)\b/i);
  if (!pair) return null;
  const amount = pair[1] ? Number(pair[1]) : 1;
  const from = CURRENCY_ALIASES[pair[2].toLowerCase()] || pair[2].toUpperCase();
  const to = CURRENCY_ALIASES[pair[3].toLowerCase()] || pair[3].toUpperCase();
  if (!from || !to || from === to) return null;

  const { signal, cleanup } = withTimeout(7000, externalSignal);
  try {
    const res = await fetch(`${EXCHANGE_RATE_URL}/${encodeURIComponent(from)}`, { signal });
    if (!res.ok) return null;
    const data = await res.json();
    const rate = data?.rates?.[to];
    if (typeof rate !== 'number') return null;
    const converted = (amount * rate).toFixed(2);
    const updated = data?.time_last_update_utc ? String(data.time_last_update_utc).slice(0, 16) : 'latest';
    return {
      title: `Live Rate: ${from} to ${to}`,
      url: 'https://www.exchangerate-api.com/',
      domain: 'exchangerate-api.com',
      snippet: `1 ${from} = ${rate.toFixed(4)} ${to}. ${amount} ${from} = ${converted} ${to}. Updated: ${updated} UTC.`,
      publishedAt: '',
      engine: 'Rates'
    };
  } catch {
    return null;
  } finally {
    cleanup();
  }
}

async function searchKeenable(query, maxResults, externalSignal) {
  if (isCoolingDown('keenable')) throw new Error('Keenable rate-limit cooldown');
  const { signal, cleanup } = withTimeout(9000, externalSignal);
  try {
    const res = await fetch(KEENABLE_SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Keenable-Title': 'Memo Ai'
      },
      signal,
      body: JSON.stringify({
        query,
        max_results: maxResults,
        mode: 'realtime',
        snippet_max_length: 1200
      })
    });
    if (res.status === 429) markRateLimited('keenable');
    if (!res.ok) throw new Error(`Keenable HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data?.results) ? data.results : [];
    const results = list
      .filter((r) => r && r.url && r.title)
      .slice(0, maxResults)
      .map((r) => ({
        title: String(r.title).trim(),
        url: String(r.url).trim(),
        domain: safeDomain(r.url),
        snippet: cleanSnippet(r.snippet || '', 720),
        publishedAt: r.published_at ? String(r.published_at).slice(0, 10) : '',
        engine: 'Web'
      }));
    if (!results.length) throw new Error('Keenable returned no results');
    return results;
  } finally {
    cleanup();
  }
}

async function searchFirecrawl(query, maxResults, externalSignal) {
  if (isCoolingDown('firecrawl')) throw new Error('Firecrawl rate-limit cooldown');
  const { signal, cleanup } = withTimeout(10000, externalSignal);
  try {
    const res = await fetch(FIRECRAWL_SEARCH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ query, limit: maxResults })
    });
    if (res.status === 429) markRateLimited('firecrawl');
    if (!res.ok) throw new Error(`Firecrawl HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data?.data?.web) ? data.data.web : [];
    const results = list
      .filter((r) => r && r.url && (r.title || r.description))
      .slice(0, maxResults)
      .map((r) => ({
        title: String(r.title || safeDomain(r.url) || 'Web result').trim(),
        url: String(r.url).trim(),
        domain: safeDomain(r.url),
        snippet: cleanSnippet(r.description || r.markdown || '', 720),
        publishedAt: '',
        engine: 'Web'
      }));
    if (!results.length) throw new Error('Firecrawl returned no results');
    return results;
  } finally {
    cleanup();
  }
}

async function searchGoogleNews(query, maxResults, externalSignal) {
  if (isCoolingDown('gnews')) throw new Error('Google News cooldown');
  const { signal, cleanup } = withTimeout(8000, externalSignal);
  try {
    const { gl } = getRegionInfo();
    const rss = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-${gl}&gl=${gl}&ceid=${gl}:en`;
    const res = await fetch(`${RSS2JSON_URL}?rss_url=${encodeURIComponent(rss)}`, { signal });
    if (res.status === 429) markRateLimited('gnews');
    if (!res.ok) throw new Error(`Google News HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data?.items) ? data.items : [];
    const results = list
      .filter((r) => r && r.link && r.title)
      .slice(0, maxResults)
      .map((r) => ({
        title: stripHtml(r.title),
        url: String(r.link).trim(),
        domain: safeDomain(r.link) || 'news.google.com',
        snippet: cleanSnippet(stripHtml(r.description || ''), 450),
        publishedAt: r.pubDate ? String(r.pubDate).slice(0, 10) : '',
        engine: 'News'
      }));
    if (!results.length) throw new Error('Google News returned no items');
    return results;
  } finally {
    cleanup();
  }
}

async function searchWikipedia(query, maxResults, externalSignal) {
  const { signal, cleanup } = withTimeout(7000, externalSignal);
  try {
    const url = `${WIKIPEDIA_SEARCH_URL}?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=${maxResults}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data?.query?.search) ? data.query.search : [];
    const results = list
      .filter((r) => r && r.title)
      .slice(0, maxResults)
      .map((r) => ({
        title: String(r.title).trim(),
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(r.title).replace(/\s+/g, '_'))}`,
        domain: 'en.wikipedia.org',
        snippet: cleanSnippet(stripHtml(r.snippet || ''), 500),
        publishedAt: '',
        engine: 'Wikipedia'
      }));
    if (!results.length) throw new Error('Wikipedia returned no results');
    return results;
  } finally {
    cleanup();
  }
}

export async function searchWeb(query, { maxResults = 6, signal = null } = {}) {
  const q = String(query || '').trim();
  if (!q) return { results: [], engine: '' };

  const primaryEngines = [
    { id: 'keenable', run: searchKeenable },
    { id: 'firecrawl', run: searchFirecrawl },
    { id: 'wikipedia', run: searchWikipedia }
  ];

  // For time-sensitive queries, fuse live Google News RSS alongside primary web results
  const newsPromise = isTimeSensitiveQuery(q)
    ? searchGoogleNews(q, 3, signal).catch(() => [])
    : Promise.resolve([]);

  let primaryResults = [];
  let primaryEngine = '';
  const errors = [];

  for (const engine of primaryEngines) {
    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
    try {
      const results = await engine.run(q, maxResults, signal);
      if (results.length > 0) {
        primaryResults = results;
        primaryEngine = engine.id;
        break;
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      errors.push(`${engine.id}: ${err?.message || err}`);
    }
  }

  const newsResults = await newsPromise;
  const combined = deduplicateDiverse([...primaryResults, ...newsResults], maxResults + 2);
  if (combined.length > 0) {
    const label = primaryEngine && newsResults.length ? `${primaryEngine}+news` : (primaryEngine || 'gnews');
    return { results: combined, engine: label };
  }

  throw new Error(errors.join(' | ') || 'No search source responded');
}

async function fetchKeenablePages(urls, externalSignal) {
  if (isCoolingDown('keenable-fetch')) throw new Error('Keenable fetch cooldown');
  const { signal, cleanup } = withTimeout(11000, externalSignal);
  try {
    const res = await fetch(KEENABLE_FETCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Keenable-Title': 'Memo Ai'
      },
      signal,
      body: JSON.stringify({ urls })
    });
    if (res.status === 429) markRateLimited('keenable-fetch');
    if (!res.ok) throw new Error(`Keenable fetch HTTP ${res.status}`);
    const data = await res.json();
    const list = Array.isArray(data?.results) ? data.results : [];
    const pages = list
      .filter((p) => p && p.url && p.content)
      .map((p) => ({
        title: String(p.title || safeDomain(p.url) || 'Web page').trim(),
        url: String(p.url).trim(),
        domain: safeDomain(p.url),
        snippet: cleanSnippet(String(p.content).slice(0, 3200), 3200),
        publishedAt: '',
        engine: 'Page'
      }));
    if (!pages.length) throw new Error('Keenable fetch returned empty content');
    return pages;
  } finally {
    cleanup();
  }
}

async function fetchFirecrawlPage(url, externalSignal) {
  if (isCoolingDown('firecrawl-scrape')) throw new Error('Firecrawl scrape cooldown');
  const { signal, cleanup } = withTimeout(12000, externalSignal);
  try {
    const res = await fetch(FIRECRAWL_SCRAPE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ url, formats: ['markdown'] })
    });
    if (res.status === 429) markRateLimited('firecrawl-scrape');
    if (!res.ok) throw new Error(`Firecrawl scrape HTTP ${res.status}`);
    const data = await res.json();
    const md = data?.data?.markdown || '';
    if (!md.trim()) throw new Error('Firecrawl scrape returned empty markdown');
    return {
      title: String(data?.data?.metadata?.title || safeDomain(url) || 'Web page').trim(),
      url,
      domain: safeDomain(url),
      snippet: cleanSnippet(md.slice(0, 3200), 3200),
      publishedAt: '',
      engine: 'Page'
    };
  } finally {
    cleanup();
  }
}

export async function fetchWebPages(urls, { signal = null } = {}) {
  const cleanUrls = (urls || []).slice(0, 2);
  if (!cleanUrls.length) return [];

  try {
    return await fetchKeenablePages(cleanUrls, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  // v60: own Worker page-reader fallback (CORS/bot-block proof, free)
  try {
    const w = JSON.parse(localStorage.getItem('memo-ai:v1:worker') || '{}');
    if (w.url && w.key) {
      const pages = [];
      for (const url of cleanUrls) {
        const res = await fetch(`${String(w.url).replace(/\/+$/, '')}/read`, { method: 'POST', headers: { Authorization: `Bearer ${w.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ url }), signal });
        if (res.ok) { const d = await res.json(); if (d.text) pages.push({ title: d.title || url, url: d.url || url, snippet: d.text.slice(0, 4000) }); }
      }
      if (pages.length) return pages;
    }
  } catch (err) { if (signal?.aborted) throw err; }

  const pages = [];
  for (const url of cleanUrls) {
    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
    try {
      pages.push(await fetchFirecrawlPage(url, signal));
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  return pages;
}

export function formatSourcesForPrompt(sources, query = '') {
  if (!sources || !sources.length) return '';
  const lines = sources.map((s, idx) => {
    const datePart = s.publishedAt ? ` (${s.publishedAt})` : '';
    const ex = String(s.snippet || '').replace(/\s+/g, ' ').trim();
    return `[${idx + 1}] ${s.title}${datePart}\nURL: ${s.url}\nExcerpt: ${ex.length > 2500 ? ex.slice(0, 2500).trim() + '…' : ex}`;
  });
  const header = query
    ? `Live web search results for "${query}" (retrieved just now from the internet):`
    : 'Live webpage content retrieved just now from the internet:';
  return `${header}\n\n${lines.join('\n\n')}`;
}
