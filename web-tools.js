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

export function shouldSearchWeb(text, mode = 'auto') {
  if (mode === 'off') return false;
  const clean = String(text || '').trim();
  if (!clean) return false;
  if (mode === 'always') return true;

  // Skip tiny casual greetings or pure editing instructions on existing pasted text
  const lower = clean.toLowerCase();
  if (/^(hi|hey|hello|yo|sup|thanks|thank you|thx|ok|okay|cool|great|nice|bye|good (morning|afternoon|evening|night))[!.?\s]*$/.test(lower)) {
    return false;
  }
  if (/^(rewrite|rephrase|proofread|fix grammar|shorten|polish|humanize|translate)\b/.test(lower) && !/\b(latest|news|202\d|today|current|price|search|look up)\b/.test(lower)) {
    return false;
  }
  // Meta question about Memo Ai itself when no external topic is asked
  if (/^(who are you|what is your name|what can you do|why no internet|do you have internet|can you search)\b[?.!\s]*$/.test(lower)) {
    return false;
  }

  return true;
}

export function buildSearchQuery(text, previousUserMessage = '') {
  let q = String(text || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip polite request boilerplate while keeping real topic terms intact
  q = q
    .replace(/^(please\s+|can you\s+|could you\s+|would you\s+|hey\s+|hi\s+|memo ai\s*,?\s*)+/i, '')
    .replace(/^(search( the web)?( for)?|look up|find( me)?|tell me|give me|show me|get me|check)\s+/i, '')
    .trim();

  // Short follow-ups like "what about IndiGo?" benefit from prior user context
  if (q.split(/\s+/).length <= 4 && previousUserMessage && /^(what about|how about|and |also |compare |more )/i.test(q)) {
    const prevClean = String(previousUserMessage).replace(/https?:\/\/\S+/gi, ' ').trim().slice(0, 90);
    q = `${prevClean} ${q}`.trim();
  }

  return q.slice(0, 220).trim();
}

const OPEN_METEO_GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const OPEN_METEO_WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const EXCHANGE_RATE_URL = 'https://open.er-api.com/v6/latest';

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
  const m = String(text || '').match(/\b(?:weather|temperature|temp|forecast|rain|humidity)\s+(?:in|at|for|of)\s+([a-zA-Z\s,.-]{2,40}?)(?:\s+(?:today|tomorrow|now|this week|please|\?)|[?.!,]|$)/i);
  if (!m) return null;
  const place = m[1].trim().replace(/[?.!,]+$/, '');
  if (!place || place.length < 2) return null;

  const { signal, cleanup } = withTimeout(7000, externalSignal);
  try {
    const geoRes = await fetch(`${OPEN_METEO_GEO_URL}?name=${encodeURIComponent(place)}&count=1&format=json`, { signal });
    if (!geoRes.ok) return null;
    const geo = await geoRes.json();
    const loc = geo?.results?.[0];
    if (!loc) return null;
    const wUrl = `${OPEN_METEO_WEATHER_URL}?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`;
    const wRes = await fetch(wUrl, { signal });
    if (!wRes.ok) return null;
    const w = await wRes.json();
    const c = w?.current;
    if (!c) return null;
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
    return null;
  } finally {
    cleanup();
  }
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
    return `[${idx + 1}] ${s.title}${datePart}\nURL: ${s.url}\nExcerpt: ${s.snippet}`;
  });
  const header = query
    ? `Live web search results for "${query}" (retrieved just now from the internet):`
    : 'Live webpage content retrieved just now from the internet:';
  return `${header}\n\n${lines.join('\n\n')}`;
}
