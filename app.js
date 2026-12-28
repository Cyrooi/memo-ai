// Memo Ai — Personal Free AI & Smart Memos (iOS, Android & Desktop PWA)
import { GITHUB_SKILLS, SKILL_CATEGORIES } from './skills-data.js?v=17';
import {
  extractUrls,
  shouldSearchWeb,
  buildSearchQuery,
  searchWeb,
  fetchWebPages,
  fetchLiveWeatherIfRelevant,
  fetchLiveCurrencyIfRelevant,
  formatSourcesForPrompt,
  isImageGenerationRequest,
  extractImagePrompt,
  fetchGeneratedImage,
  isStaleRefusal,
  isRetryMessage,
  findLastImagePrompt
} from './web-tools.js?v=17';

const APP_VERSION = 'v17';
const SW_RELOAD_GUARD_KEY = 'memo-ai:reloaded-version';

const STORAGE_KEYS = {
  chats: 'memo-ai:v1:chats',
  memos: 'memo-ai:v1:memos',
  settings: 'memo-ai:v1:settings',
  theme: 'memo-ai:v1:theme',
  activeSkill: 'memo-ai:v1:activeSkill',
  lastGoodProvider: 'memo-ai:v1:lastGoodProvider'
};

const DIRECT_PROVIDERS = [
  {
    id: 'groq',
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    docsUrl: 'https://console.groq.com/keys',
    placeholder: 'gsk_...',
    freeNote: 'Free tier (rate-limited) · Skip billing setup'
  },
  {
    id: 'google',
    name: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    docsUrl: 'https://aistudio.google.com/apikey',
    placeholder: 'AIza...',
    freeNote: 'Free tier in AI Studio · Keep Cloud Billing off'
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (:free)',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    docsUrl: 'https://openrouter.ai/keys',
    placeholder: 'sk-or-v1-...',
    freeNote: 'Locked to :free models only ($0 enforced)'
  },
  {
    id: 'cerebras',
    name: 'Cerebras',
    baseUrl: 'https://api.cerebras.ai/v1',
    defaultModel: 'llama-3.3-70b',
    docsUrl: 'https://cloud.cerebras.ai/',
    placeholder: 'csk-...',
    freeNote: 'Free tier (rate-limited) · No card needed'
  },
  {
    id: 'mistral',
    name: 'Mistral (free plan)',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    docsUrl: 'https://console.mistral.ai/api-keys/',
    placeholder: '...',
    freeNote: 'Experiment/free plan only · Do not enable Pay-as-you-go'
  }
];

// Keyless public OpenAI-compatible gateways verified with CORS * ($0, no API key or signup)
const INSTANT_PROVIDERS = [
  {
    id: 'kilo-auto',
    name: 'Kilo Auto Free',
    baseUrl: 'https://api.kilo.ai/api/gateway/v1',
    defaultModel: 'kilo-auto/free'
  },
  {
    id: 'kilo-router',
    name: 'Kilo Free Router',
    baseUrl: 'https://api.kilo.ai/api/gateway/v1',
    defaultModel: 'openrouter/free'
  },
  {
    id: 'kilo-nemotron',
    name: 'Nemotron Lightning (Free)',
    baseUrl: 'https://api.kilo.ai/api/gateway/v1',
    defaultModel: 'nvidia/nemotron-3.5-lightning:free'
  },
  {
    id: 'pollinations',
    name: 'Pollinations Free',
    baseUrl: 'https://text.pollinations.ai/openai',
    defaultModel: 'openai'
  },
  {
    id: 'ovh-qwen',
    name: 'OVH Qwen 3.8 27B',
    baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
    defaultModel: 'Qwen3.8-27B'
  },
  {
    id: 'ovh-llama',
    name: 'OVH Llama 3.3 70B',
    baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
    defaultModel: 'Meta-Llama-3_3-70B-Instruct'
  }
];

const IS_LOCAL_PROXY_HOST =
  location.hostname === 'localhost' || location.hostname === '127.0.0.1';

const DEFAULT_SETTINGS = {
  mode: 'instant', // 'instant' | 'direct' | 'freellmapi'
  webSearchMode: 'auto', // 'auto' | 'always' | 'off'
  gatewayUrl: IS_LOCAL_PROXY_HOST ? '/llm/v1' : '',
  gatewayKey: '',
  selectedModel: 'auto',
  systemPrompt: 'You are Memo Ai, a calm, sharp, and concise personal assistant. Give clear, practical answers.',
  directKeys: {}
};

// State
let chats = loadJson(STORAGE_KEYS.chats, []);
let memos = loadJson(STORAGE_KEYS.memos, []);
let settings = { ...DEFAULT_SETTINGS, ...loadJson(STORAGE_KEYS.settings, {}) };
if (!settings.directKeys || typeof settings.directKeys !== 'object') settings.directKeys = {};
// Upgrade unconfigured installs to zero-setup Free Instant automatically
const _hasSavedDirect = Object.values(settings.directKeys).some((k) => String(k || '').trim().length > 0);
const _hasSavedGateway = Boolean((settings.gatewayKey || '').trim());
if (settings.mode === 'direct' && !_hasSavedDirect) settings.mode = 'instant';
if (settings.mode === 'freellmapi' && !_hasSavedGateway) settings.mode = 'instant';

let activeView = 'chat';
let activeChatId = chats[0]?.id || null;
let editingMemoId = null;
let availableModels = [];
let connectionState = 'idle'; // 'idle' | 'connected' | 'error'
let activeAbortController = null;
let memoAiAbortController = null;
let activeSkillId = localStorage.getItem(STORAGE_KEYS.activeSkill) || null;
let activeSkillCategory = 'All';
let deferredInstallPrompt = null;
let activeSpeech = null;
let toastTimer = null;
let shouldAutoScroll = true;
let swRegistration = null;
let pendingUpdateVersion = null;
let reloadingForUpdate = false;
let lastUpdateCheckAt = 0;

// DOM cache
const el = (id) => document.getElementById(id);

const appShell = el('appShell');
const drawerBackdrop = el('drawerBackdrop');
const openDrawerBtn = el('openDrawerBtn');
const backToChatBtn = el('backToChatBtn');
const topbarIcon = el('topbarIcon');
const closeDrawerBtn = el('closeDrawerBtn');
const topbarTitle = el('topbarTitle');
const headerActionBtn = el('headerActionBtn');
const modelPickerWrap = el('modelPickerWrap');
const modelSelect = el('modelSelect');

const newChatBtn = el('newChatBtn');
const chatList = el('chatList');
const memoCountBadge = el('memoCountBadge');
const skillsCountBadge = el('skillsCountBadge');
const openSkillsNavBtn = el('openSkillsNavBtn');
const openSkillsSettingsBtn = el('openSkillsSettingsBtn');
const themeSettingsBtn = el('themeSettingsBtn');
const openSkillsBtn = el('openSkillsBtn');
const activeSkillBar = el('activeSkillBar');
const activeSkillBtn = el('activeSkillBtn');
const activeSkillName = el('activeSkillName');
const clearSkillBtn = el('clearSkillBtn');
const skillsModal = el('skillsModal');
const closeSkillsModalBtn = el('closeSkillsModalBtn');
const skillSearchInput = el('skillSearchInput');
const skillCatsEl = el('skillCats');
const skillsListEl = el('skillsList');
const connectionStatusBtn = el('connectionStatusBtn');
const statusDot = el('statusDot');
const statusText = el('statusText');
const themeToggleBtn = el('themeToggleBtn');

const viewChat = el('viewChat');
const viewMemos = el('viewMemos');
const viewSettings = el('viewSettings');

const chatScroll = el('chatScroll');
const chatEmptyState = el('chatEmptyState');
const setupBanner = el('setupBanner');
const bannerSetupBtn = el('bannerSetupBtn');
const messagesEl = el('messages');
const composerForm = el('composerForm');
const messageInput = el('messageInput');
const webSearchBtn = el('webSearchBtn');
const voiceInputBtn = el('voiceInputBtn');
const sendBtn = el('sendBtn');

const memoSearchInput = el('memoSearchInput');
const newMemoBtn = el('newMemoBtn');
const memoFabBtn = el('memoFabBtn');
const emptyNewMemoBtn = el('emptyNewMemoBtn');
const memosList = el('memosList');
const memosEmpty = el('memosEmpty');

const modeInstantBtn = el('modeInstantBtn');
const modeFreellmapiBtn = el('modeFreellmapiBtn');
const modeDirectBtn = el('modeDirectBtn');
const panelInstant = el('panelInstant');
const panelFreellmapi = el('panelFreellmapi');
const panelDirect = el('panelDirect');
const gatewayUrlInput = el('gatewayUrlInput');
const gatewayKeyInput = el('gatewayKeyInput');
const directProvidersList = el('directProvidersList');
const saveConnectionBtn = el('saveConnectionBtn');
const testFeedback = el('testFeedback');
const testWebSearchBtn = el('testWebSearchBtn');
const webSearchFeedback = el('webSearchFeedback');
const nativeInstallBtn = el('nativeInstallBtn');
const systemPromptInput = el('systemPromptInput');
const exportDataBtn = el('exportDataBtn');
const importDataInput = el('importDataInput');
const appVersionBadge = el('appVersionBadge');
const checkUpdateBtn = el('checkUpdateBtn');
const resetCacheBtn = el('resetCacheBtn');
const clearAllDataBtn = el('clearAllDataBtn');
const updateBanner = el('updateBanner');
const updateBannerText = el('updateBannerText');
const applyUpdateBtn = el('applyUpdateBtn');

const memoModal = el('memoModal');
const memoModalTitle = el('memoModalTitle');
const memoForm = el('memoForm');
const memoTitleInput = el('memoTitleInput');
const memoBodyInput = el('memoBodyInput');
const memoTagsInput = el('memoTagsInput');
const memoDictateBtn = el('memoDictateBtn');
const memoAskAiBtn = el('memoAskAiBtn');
const deleteMemoBtn = el('deleteMemoBtn');
const closeMemoModalBtn = el('closeMemoModalBtn');
const cancelMemoBtn = el('cancelMemoBtn');
const toastEl = el('toast');

// Utils
function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    showToast('Storage is full on this device. Export a backup to clear old chats.');
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

function normalizeBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function formatDate(ts) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric'
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

// Safe Markdown renderer (escapes HTML first, then formats blocks/inline)
function renderMarkdown(raw) {
  const codeBlocks = [];
  const rawCodes = [];
  let text = String(raw || '').replace(/\r\n/g, '\n');

  // Extract fenced code blocks before escaping (handles unclosed block while streaming)
  const fenceCount = (text.match(/```/g) || []).length;
  if (fenceCount % 2 === 1) {
    text += '\n```';
  }
  text = text.replace(/```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const token = `@@CODEBLOCK_${idx}@@`;
    const cleanCode = code.replace(/\n$/, '');
    const safeLang = escapeHtml(lang || 'code');
    const safeCode = escapeHtml(cleanCode);
    rawCodes.push(cleanCode);
    codeBlocks.push(
      `<div class="code-block"><div class="code-block-header"><span>${safeLang}</span><button class="code-copy-btn" type="button" data-copy-code="${idx}">Copy</button></div><pre><code>${safeCode}</code></pre></div>`
    );
    return token;
  });

  // Escape remaining text
  text = escapeHtml(text);

  const inlineFormat = (s) => {
    const inlineCodes = [];
    // Tokenize inline code spans first so **bold** / *italic* / links inside code aren't corrupted
    let out = s.replace(/`([^`\n]+)`/g, (_, code) => {
      const idx = inlineCodes.length;
      inlineCodes.push(`<code>${code}</code>`);
      return `@@INLINECODE_${idx}@@`;
    });
    out = out
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return out.replace(/@@INLINECODE_(\d+)@@/g, (_, idx) => inlineCodes[Number(idx)] || '');
  };

  const lines = text.split('\n');
  const out = [];
  const rawTables = [];
  let listType = null;
  let para = [];

  const unescapeForCsv = (s) =>
    String(s || '')
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&#39;', "'")
      .replaceAll('&amp;', '&')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)')
      .trim();

  const splitTableRow = (row) =>
    row
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());

  const isTableSep = (row) =>
    /^\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(row.trim());

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${para.map(inlineFormat).join('<br>')}</p>`);
      para = [];
    }
  };
  const closeList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      closeList();
      continue;
    }

    const cbMatch = trimmed.match(/^@@CODEBLOCK_(\d+)@@$/);
    if (cbMatch) {
      flushPara();
      closeList();
      out.push(codeBlocks[Number(cbMatch[1])]);
      continue;
    }

    // Markdown table: header row + separator row + 1+ body rows
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      flushPara();
      closeList();
      const headerCells = splitTableRow(trimmed);
      const rows = [headerCells.map(unescapeForCsv)];
      let j = i + 2;
      const bodyHtml = [];
      while (j < lines.length && lines[j].trim().includes('|') && lines[j].trim()) {
        const cells = splitTableRow(lines[j].trim());
        rows.push(cells.map(unescapeForCsv));
        bodyHtml.push(`<tr>${headerCells.map((_, ci) => `<td>${inlineFormat(cells[ci] || '')}</td>`).join('')}</tr>`);
        j++;
      }
      const tIdx = rawTables.length;
      rawTables.push(rows);
      out.push(
        `<div class="md-table-wrap"><div class="md-table-head"><span>Table (${rows.length - 1} rows)</span><button class="table-csv-btn" type="button" data-download-csv="${tIdx}">Download CSV</button></div><div class="md-table-scroll"><table class="md-table"><thead><tr>${headerCells.map((h) => `<th>${inlineFormat(h)}</th>`).join('')}</tr></thead><tbody>${bodyHtml.join('')}</tbody></table></div></div>`
      );
      i = j - 1;
      continue;
    }

    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      flushPara();
      closeList();
      out.push('<hr style="border:0;border-top:1px solid var(--border);margin:0.9em 0;">');
      continue;
    }

    const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      flushPara();
      closeList();
      const lvl = hMatch[1].length;
      out.push(`<h${lvl}>${inlineFormat(hMatch[2])}</h${lvl}>`);
      continue;
    }

    if (trimmed.startsWith('&gt; ')) {
      flushPara();
      closeList();
      out.push(`<blockquote>${inlineFormat(trimmed.slice(5))}</blockquote>`);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      flushPara();
      if (listType !== 'ul') {
        closeList();
        out.push('<ul>');
        listType = 'ul';
      }
      out.push(`<li>${inlineFormat(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushPara();
      if (listType !== 'ol') {
        closeList();
        out.push('<ol>');
        listType = 'ol';
      }
      out.push(`<li>${inlineFormat(olMatch[1])}</li>`);
      continue;
    }

    closeList();
    para.push(line);
  }

  flushPara();
  closeList();

  let html = out.join('');
  // Restore any inline codeblock placeholders that landed inside a paragraph
  html = html.replace(/@@CODEBLOCK_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)] || '');
  return { html, rawCodes, rawTables };
}

function downloadCsvTable(rows) {
  if (!Array.isArray(rows) || !rows.length) return;
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const val = String(cell ?? '');
          return /[",\n\r]/.test(val) ? `"${val.replaceAll('"', '""')}"` : val;
        })
        .join(',')
    )
    .join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `memo-ai-table-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast('CSV downloaded (opens in Excel)');
}

// Theme
function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
    const color = theme === 'dark' ? '#0B0C10' : '#FFFFFF';
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute('content', color);
    });
  } else {
    document.documentElement.removeAttribute('data-theme');
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute('content', '#FFFFFF');
    });
  }
}

function toggleTheme() {
  const currentAttr = document.documentElement.getAttribute('data-theme');
  const isDark = currentAttr === 'dark';
  const next = isDark ? 'light' : 'dark';
  localStorage.setItem(STORAGE_KEYS.theme, next);
  applyTheme(next);
}

// Navigation & Drawer
function setDrawerOpen(open) {
  appShell.classList.toggle('drawer-open', open);
}

function persistDraftInputs() {
  if (settings.mode === 'freellmapi') {
    settings.gatewayUrl = normalizeBaseUrl(gatewayUrlInput.value);
    settings.gatewayKey = gatewayKeyInput.value.trim();
  } else if (settings.mode === 'direct') {
    directProvidersList.querySelectorAll('[data-direct-key]').forEach((input) => {
      settings.directKeys[input.dataset.directKey] = input.value.trim();
    });
  }
  settings.systemPrompt = systemPromptInput.value.trim();
  saveJson(STORAGE_KEYS.settings, settings);
}

function isNearBottom(container, threshold = 96) {
  return container.scrollHeight - container.scrollTop - container.clientHeight <= threshold;
}

function switchView(view) {
  if (activeView === 'settings' && view !== 'settings') {
    persistDraftInputs();
  }
  activeView = view;
  setDrawerOpen(false);

  viewChat.classList.toggle('active', view === 'chat');
  viewMemos.classList.toggle('active', view === 'memos');
  viewSettings.classList.toggle('active', view === 'settings');

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  if (view === 'chat') {
    topbarTitle.textContent = 'Memo Ai';
    if (openDrawerBtn) openDrawerBtn.hidden = false;
    if (backToChatBtn) backToChatBtn.hidden = true;
    if (topbarIcon) topbarIcon.hidden = false;
    modelPickerWrap.hidden = false;
    headerActionBtn.hidden = false;
    headerActionBtn.setAttribute('aria-label', 'New chat');
    headerActionBtn.title = 'New chat';
  } else if (view === 'memos') {
    topbarTitle.textContent = 'Memos';
    if (openDrawerBtn) openDrawerBtn.hidden = true;
    if (backToChatBtn) backToChatBtn.hidden = false;
    if (topbarIcon) topbarIcon.hidden = true;
    modelPickerWrap.hidden = true;
    headerActionBtn.hidden = false;
    headerActionBtn.setAttribute('aria-label', 'New memo');
    headerActionBtn.title = 'New memo';
    renderMemos();
  } else {
    topbarTitle.textContent = 'Settings';
    if (openDrawerBtn) openDrawerBtn.hidden = true;
    if (backToChatBtn) backToChatBtn.hidden = false;
    if (topbarIcon) topbarIcon.hidden = true;
    modelPickerWrap.hidden = true;
    headerActionBtn.hidden = true;
    renderSettingsForm();
  }
}

// Connection configuration checks
function getConfiguredDirectProviders() {
  return DIRECT_PROVIDERS.filter((p) => (settings.directKeys[p.id] || '').trim().length > 0);
}

function hasAnyConnectionConfig() {
  if (settings.mode === 'instant') return true;
  if (settings.mode === 'freellmapi') {
    return Boolean(normalizeBaseUrl(settings.gatewayUrl));
  }
  return getConfiguredDirectProviders().length > 0;
}

function updateConnectionUi() {
  const configured = hasAnyConnectionConfig();
  setupBanner.hidden =
    settings.mode === 'instant' ||
    (configured && (settings.mode === 'direct' || Boolean(settings.gatewayKey) || connectionState === 'connected'));

  statusDot.classList.remove('connected', 'error');
  if (connectionState === 'error') {
    statusDot.classList.add('error');
    statusText.textContent = 'Connection error';
  } else if (settings.mode === 'instant') {
    statusDot.classList.add('connected');
    statusText.textContent = 'Free Instant ready';
  } else if (connectionState === 'connected') {
    statusDot.classList.add('connected');
    statusText.textContent =
      settings.mode === 'freellmapi'
        ? 'FreeLLMAPI ready'
        : `${getConfiguredDirectProviders().length} free key(s) ready`;
  } else if (settings.mode === 'direct' && getConfiguredDirectProviders().length > 0) {
    statusDot.classList.add('connected');
    statusText.textContent = `${getConfiguredDirectProviders().length} free key(s) saved`;
  } else if (settings.mode === 'freellmapi' && settings.gatewayKey) {
    statusText.textContent = 'FreeLLMAPI configured';
  } else {
    statusText.textContent = 'Setup required';
  }
}

function renderModelSelect() {
  const current = settings.selectedModel || 'auto';
  const options = [];

  if (settings.mode === 'instant') {
    options.push({ value: 'auto', label: 'Free Auto' });
    for (const p of INSTANT_PROVIDERS) {
      options.push({ value: `instant::${p.id}`, label: p.name });
    }
  } else if (settings.mode === 'freellmapi') {
    options.push({ value: 'auto', label: 'Auto (best free)' });
    for (const m of availableModels.slice(0, 60)) {
      const id = m.id || m;
      if (id === 'auto') continue;
      options.push({ value: id, label: id.length > 26 ? `${id.slice(0, 24)}…` : id });
    }
  } else {
    options.push({ value: 'auto', label: 'Auto failover' });
    for (const p of getConfiguredDirectProviders()) {
      options.push({ value: `${p.id}::${p.defaultModel}`, label: `${p.name}` });
    }
  }

  modelSelect.innerHTML = options
    .map((opt) => `<option value="${escapeHtml(opt.value)}">${escapeHtml(opt.label)}</option>`)
    .join('');

  if (options.some((o) => o.value === current)) {
    modelSelect.value = current;
  } else {
    modelSelect.value = options[0].value;
    settings.selectedModel = options[0].value;
    saveJson(STORAGE_KEYS.settings, settings);
  }
}

// Connection test
function createTimeoutSignal(ms, externalSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Request timed out after ${ms / 1000}s`)), ms);
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }
  };
}

async function testConnection({ silent = false } = {}) {
  if (!silent) {
    testFeedback.className = 'test-feedback';
    testFeedback.textContent = 'Testing connection…';
  }

  try {
    if (settings.mode === 'instant') {
      let replied = '';
      let servedVia = '';
      const { signal, cleanup } = createTimeoutSignal(25000);
      try {
        await streamChatCompletion({
          messages: [{ role: 'user', content: 'Reply with: OK' }],
          onToken: (t) => { replied += t; },
          onMeta: (m) => { servedVia = m; },
          signal
        });
      } finally {
        cleanup();
      }
      if (!replied.trim()) throw new Error('Free gateways did not return text. Try again shortly.');
      connectionState = 'connected';
      updateConnectionUi();
      if (!silent) {
        testFeedback.className = 'test-feedback ok';
        testFeedback.textContent = `Working! Replied via ${servedVia}.`;
        showToast('Free Instant AI is ready');
      }
      return true;
    }

    if (settings.mode === 'freellmapi') {
      const base = normalizeBaseUrl(settings.gatewayUrl);
      if (!base) throw new Error('Enter your FreeLLMAPI server base URL.');
      const headers = {};
      if (settings.gatewayKey.trim()) {
        headers.Authorization = `Bearer ${settings.gatewayKey.trim()}`;
      }
      const { signal, cleanup } = createTimeoutSignal(10000);
      let res;
      try {
        res = await fetch(`${base}/models`, { headers, signal });
      } finally {
        cleanup();
      }
      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const data = await res.json();
          detail = data?.error?.message || data?.message || detail;
        } catch {
          // ignore parse error
        }
        if (res.status === 401) {
          throw new Error('Unified API key required (paste it from FreeLLMAPI → Keys).');
        }
        throw new Error(detail);
      }
      const data = await res.json();
      availableModels = Array.isArray(data?.data) ? data.data : [];
      connectionState = 'connected';
      renderModelSelect();
      updateConnectionUi();
      if (!silent) {
        testFeedback.className = 'test-feedback ok';
        testFeedback.textContent = `Connected (${availableModels.length || 'ready'} models).`;
        showToast('Connected to FreeLLMAPI');
      }
      return true;
    } else {
      const providers = getConfiguredDirectProviders();
      if (!providers.length) {
        throw new Error('Add at least one free provider key below.');
      }

      const results = await Promise.all(
        providers.map(async (p) => {
          const { signal, cleanup } = createTimeoutSignal(10000);
          try {
            const res = await fetch(`${p.baseUrl}/models`, {
              headers: { Authorization: `Bearer ${settings.directKeys[p.id].trim()}` },
              signal
            });
            if (!res.ok) {
              return { name: p.name, ok: false, reason: res.status === 401 || res.status === 403 ? 'invalid key' : `HTTP ${res.status}` };
            }
            return { name: p.name, ok: true };
          } catch (err) {
            return { name: p.name, ok: false, reason: err?.message || 'network/CORS error' };
          } finally {
            cleanup();
          }
        })
      );

      const passing = results.filter((r) => r.ok);
      const failing = results.filter((r) => !r.ok);
      renderModelSelect();

      if (passing.length === 0) {
        throw new Error(failing.map((f) => `${f.name}: ${f.reason}`).join(' · '));
      }

      connectionState = 'connected';
      updateConnectionUi();
      if (!silent) {
        testFeedback.className = failing.length ? 'test-feedback' : 'test-feedback ok';
        testFeedback.textContent = failing.length
          ? `${passing.length} ready (${passing.map((r) => r.name).join(', ')}) · Issues: ${failing.map((f) => `${f.name} (${f.reason})`).join(', ')}`
          : `Verified ${passing.length} provider(s): ${passing.map((r) => r.name).join(', ')}.`;
        showToast(failing.length ? 'Some keys need attention' : 'Free keys verified');
      }
      return true;
    }
  } catch (err) {
    connectionState = 'error';
    updateConnectionUi();
    if (!silent) {
      testFeedback.className = 'test-feedback error';
      testFeedback.textContent = err?.message || 'Could not connect.';
    }
    return false;
  }
}

// Build candidate targets for a completion request (supports automatic failover!)
const providerCooldowns = new Map();

function getCompletionTargets() {
  if (settings.mode === 'instant') {
    const chosen = settings.selectedModel || 'auto';
    const now = Date.now();
    let ordered = [...INSTANT_PROVIDERS];
    if (chosen !== 'auto' && chosen.startsWith('instant::')) {
      const pid = chosen.slice('instant::'.length);
      const primary = ordered.find((p) => p.id === pid);
      if (primary) ordered = [primary, ...ordered.filter((p) => p.id !== pid)];
    } else {
      // Remember the fastest working provider from the previous turn
      const lastGood = localStorage.getItem(STORAGE_KEYS.lastGoodProvider);
      if (lastGood) {
        const hit = ordered.find((p) => p.id === lastGood);
        if (hit) ordered = [hit, ...ordered.filter((p) => p.id !== lastGood)];
      }
      // Push rate-limited (429) providers to the back until cooldown expires
      ordered.sort((a, b) => {
        const aCool = (providerCooldowns.get(a.id) || 0) > now ? 1 : 0;
        const bCool = (providerCooldowns.get(b.id) || 0) > now ? 1 : 0;
        return aCool - bCool;
      });
    }
    return ordered.map((p) => ({
      id: p.id,
      label: p.name,
      url: `${p.baseUrl}/chat/completions`,
      model: p.defaultModel,
      headers: { 'Content-Type': 'application/json' }
    }));
  }

  if (settings.mode === 'freellmapi') {
    const base = normalizeBaseUrl(settings.gatewayUrl);
    if (!base) {
      throw new Error('Open Setup and enter your FreeLLMAPI server URL.');
    }
    const headers = { 'Content-Type': 'application/json' };
    if (settings.gatewayKey.trim()) {
      headers.Authorization = `Bearer ${settings.gatewayKey.trim()}`;
    }
    return [
      {
        id: 'freellmapi',
        label: 'FreeLLMAPI',
        url: `${base}/chat/completions`,
        model: settings.selectedModel || 'auto',
        headers
      }
    ];
  }

  const configured = getConfiguredDirectProviders();
  if (!configured.length) {
    throw new Error('Open Setup and add at least one free API key (Groq, Gemini, OpenRouter, etc.) or switch to Free Instant.');
  }

  const chosen = settings.selectedModel || 'auto';
  let ordered = configured;
  if (chosen !== 'auto' && chosen.includes('::')) {
    const [pid] = chosen.split('::');
    const primary = configured.find((p) => p.id === pid);
    if (primary) {
      ordered = [primary, ...configured.filter((p) => p.id !== pid)];
    }
  }

  return ordered.map((p) => {
    if (p.id === 'openrouter' && !p.defaultModel.endsWith(':free')) {
      throw new Error('Blocked non-free OpenRouter model to keep Memo Ai strictly free.');
    }
    return {
      id: p.id,
      label: p.name,
      url: `${p.baseUrl}/chat/completions`,
      model: p.defaultModel,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.directKeys[p.id].trim()}`
      }
    };
  });
}

// Call AI with streaming SSE + automatic fast failover
const STREAM_TTFB_TIMEOUT_MS = 14000;
const STREAM_IDLE_TIMEOUT_MS = 30000;

async function streamChatCompletion({ messages, onToken, onMeta, signal }) {
  const targets = getCompletionTargets();
  const errors = [];

  for (const target of targets) {
    const attemptController = new AbortController();
    let timeoutTimer = 0;
    const armTimeout = (ms, reason) => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      timeoutTimer = setTimeout(() => attemptController.abort(new Error(reason)), ms);
    };
    const clearAttemptTimeout = () => {
      if (timeoutTimer) {
        clearTimeout(timeoutTimer);
        timeoutTimer = 0;
      }
    };
    const onExternalAbort = () => attemptController.abort(signal?.reason);
    if (signal) {
      if (signal.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    let reader = null;
    let streamDone = false;
    try {
      armTimeout(STREAM_TTFB_TIMEOUT_MS, `Request timed out after ${STREAM_TTFB_TIMEOUT_MS / 1000}s`);
      const res = await fetch(target.url, {
        method: 'POST',
        headers: target.headers,
        signal: attemptController.signal,
        body: JSON.stringify({
          model: target.model,
          messages,
          stream: true
        })
      });

      if (!res.ok) {
        clearAttemptTimeout();
        if (res.status === 429 && target.id) {
          // Cool down rate-limited free gateway for 3 minutes so next replies stay instant
          providerCooldowns.set(target.id, Date.now() + 180000);
        }
        let msg = `HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          msg = errJson?.error?.message || errJson?.message || msg;
        } catch {
          // ignore
        }
        throw new Error(`${target.label}: ${msg}`);
      }

      if (target.id && settings.mode === 'instant') {
        localStorage.setItem(STORAGE_KEYS.lastGoodProvider, target.id);
      }

      const routedVia = res.headers.get('x-routed-via');
      const contentType = res.headers.get('content-type') || '';
      onMeta(routedVia || `${target.label} · ${target.model}`);

      // Non-streaming JSON fallback (guarded by idle timeout)
      if (!contentType.includes('text/event-stream') || !res.body) {
        armTimeout(STREAM_IDLE_TIMEOUT_MS, `Response timed out after ${STREAM_IDLE_TIMEOUT_MS / 1000}s`);
        const data = await res.json();
        clearAttemptTimeout();
        const content = data?.choices?.[0]?.message?.content || '';
        const servedModel = data?.model ? `${target.label} · ${data.model}` : routedVia || target.label;
        onMeta(servedModel);
        if (!content) throw new Error(`${target.label}: empty reply returned.`);
        onToken(content);
        streamDone = true;
        return;
      }

      reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let emitted = false;
      let reportedModel = false;

      while (true) {
        armTimeout(STREAM_IDLE_TIMEOUT_MS, `Stream stalled for ${STREAM_IDLE_TIMEOUT_MS / 1000}s`);
        const { done, value } = await reader.read();
        if (done) {
          streamDone = true;
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const chunk = JSON.parse(payload);
            if (!reportedModel && !routedVia && chunk?.model) {
              reportedModel = true;
              onMeta(`${target.label} · ${chunk.model}`);
            }
            const delta = chunk?.choices?.[0]?.delta?.content;
            if (typeof delta === 'string' && delta.length > 0) {
              emitted = true;
              onToken(delta);
            }
            if (!emitted && chunk?.choices?.[0]?.message?.content) {
              emitted = true;
              onToken(chunk.choices[0].message.content);
            }
          } catch {
            // Skip malformed SSE heartbeat frames
          }
        }
      }

      clearAttemptTimeout();

      // Process any trailing buffered SSE line
      if (buffer.trim().startsWith('data:')) {
        const payload = buffer.trim().slice(5).trim();
        if (payload && payload !== '[DONE]') {
          try {
            const chunk = JSON.parse(payload);
            const delta = chunk?.choices?.[0]?.delta?.content;
            if (typeof delta === 'string' && delta.length > 0) {
              emitted = true;
              onToken(delta);
            }
          } catch {
            // ignore trailing heartbeat
          }
        }
      }

      if (!emitted) {
        throw new Error(`${target.label}: stream ended without returning text.`);
      }

      return;
    } catch (err) {
      if (signal?.aborted) throw err;
      errors.push(err?.message || String(err));
    } finally {
      clearAttemptTimeout();
      if (signal) signal.removeEventListener('abort', onExternalAbort);
      if (reader) {
        if (!streamDone) {
          try { await reader.cancel(); } catch { /* ignore */ }
        }
        try { reader.releaseLock(); } catch { /* ignore */ }
      }
    }
  }

  throw new Error(errors.join(' | ') || 'All free providers failed to respond.');
}

// Single-shot completion helper for Memo AI actions
async function runQuickAiTask(systemPrompt, userText, signal = null) {
  let result = '';
  await streamChatCompletion({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userText }
    ],
    onToken: (tok) => { result += tok; },
    onMeta: () => {},
    signal
  });
  return result.trim();
}

// Chats management
function getActiveChat() {
  return chats.find((c) => c.id === activeChatId) || null;
}

function createNewChat(initialTitle = 'New chat') {
  const chat = {
    id: uid('chat'),
    title: initialTitle,
    messages: [],
    updatedAt: Date.now()
  };
  chats.unshift(chat);
  activeChatId = chat.id;
  persistChats();
  renderChatList();
  renderMessages();
  switchView('chat');
  messageInput.focus();
  return chat;
}

function deleteChat(chatId) {
  chats = chats.filter((c) => c.id !== chatId);
  if (activeChatId === chatId) {
    activeChatId = chats[0]?.id || null;
  }
  persistChats();
  renderChatList();
  renderMessages();
}

const sessionImageUrls = new Map();

function trimOldestImageDataUrls() {
  let trimmed = false;
  for (let ci = chats.length - 1; ci >= 0; ci--) {
    const msgs = chats[ci]?.messages;
    if (!Array.isArray(msgs)) continue;
    for (let mi = 0; mi < msgs.length; mi++) {
      const imgs = msgs[mi]?.images;
      if (!Array.isArray(imgs)) continue;
      for (const img of imgs) {
        if (img && img.dataUrl) {
          delete img.dataUrl;
          trimmed = true;
        }
      }
      if (trimmed) return true;
    }
  }
  return false;
}

function persistChats() {
  try {
    localStorage.setItem(STORAGE_KEYS.chats, JSON.stringify(chats));
    return;
  } catch {
    // Try freeing space from oldest cached generated images while keeping chat text & reload buttons
    while (trimOldestImageDataUrls()) {
      try {
        localStorage.setItem(STORAGE_KEYS.chats, JSON.stringify(chats));
        return;
      } catch {
        // continue trimming older cached images
      }
    }
    showToast('Storage is full on this device. Export a backup to clear old chats.');
  }
}

async function blobToCompactDataUrl(blob, maxDim = 512, quality = 0.78) {
  try {
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = objectUrl;
      });
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || maxDim, img.naturalHeight || maxDim));
      const w = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', quality);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return '';
  }
}

function downloadGeneratedImage(src, prompt = 'memo-ai-image') {
  if (!src) {
    showToast('Image is not loaded yet — tap Reload first.');
    return;
  }
  const slug = String(prompt || 'memo-ai-image')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'memo-ai-image';
  const a = document.createElement('a');
  a.href = src;
  a.download = `${slug}.jpg`;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast('Image saved');
}

function renderChatList() {
  if (!chats.length) {
    chatList.innerHTML = `<div style="padding:8px;font-size:0.84rem;color:var(--ink-subtle);">No conversations yet</div>`;
    return;
  }

  chatList.innerHTML = chats
    .map(
      (c) => `
      <div class="chat-list-item ${c.id === activeChatId ? 'active' : ''}" role="listitem">
        <button class="chat-list-open" type="button" data-chat-id="${escapeHtml(c.id)}">
          <span class="chat-list-title">${escapeHtml(c.title || 'New chat')}</span>
        </button>
        <button class="chat-del-btn" type="button" data-delete-chat="${escapeHtml(c.id)}" aria-label="Delete chat">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>`
    )
    .join('');
}

function renderMessages() {
  const chat = getActiveChat();
  const hasMsgs = chat && chat.messages.length > 0;
  chatEmptyState.hidden = hasMsgs;
  messagesEl.innerHTML = '';

  if (!hasMsgs) return;

  for (const msg of chat.messages) {
    messagesEl.appendChild(createMessageNode(msg));
  }
  shouldAutoScroll = true;
  scrollToBottom();
}

function createMessageNode(msg) {
  const wrapper = document.createElement('div');
  wrapper.className = `msg msg-${msg.role}${msg.error ? ' error' : ''}`;
  wrapper.dataset.msgId = msg.id;

  if (msg.role === 'user') {
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = msg.content;
    wrapper.appendChild(bubble);
    return wrapper;
  }

  const head = document.createElement('div');
  head.className = 'msg-assistant-head';
  const avatar = document.createElement('span');
  avatar.className = 'msg-avatar twinkle-tile';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.innerHTML = `<svg class="twinkle-logo" viewBox="0 0 100 100" width="15" height="15"><path class="star-main" d="M46 18 C48 40 58 50 80 52 C58 54 48 64 46 86 C44 64 34 54 12 52 C34 50 44 40 46 18 Z"/><path class="star-core" d="M46 42 C46.7 49 49 51.3 56 52 C49 52.7 46.7 55 46 62 C45.3 55 43 52.7 36 52 C43 51.3 45.3 49 46 42 Z"/><path class="star-glint" d="M76 14 C76.9 21.6 79.4 24.1 87 25 C79.4 25.9 76.9 28.4 76 36 C75.1 28.4 72.6 25.9 65 25 C72.6 24.1 75.1 21.6 76 14 Z"/><circle class="star-spark" cx="22" cy="77" r="3.2"/></svg>`;
  const label = document.createElement('span');
  label.textContent = 'Memo Ai';
  head.appendChild(avatar);
  head.appendChild(label);
  if (msg.provider) {
    const prov = document.createElement('span');
    prov.className = 'msg-provider-inline';
    const srcCount = Array.isArray(msg.sources) ? msg.sources.length : 0;
    prov.textContent = !msg.pending && srcCount > 0 ? `${msg.provider} · ${srcCount} sources` : msg.provider;
    head.appendChild(prov);
  }
  wrapper.appendChild(head);

  const content = document.createElement('div');
  content.className = 'msg-content';
  if (msg.pending && !msg.content) {
    content.innerHTML = `<div class="typing-dots" aria-label="Thinking"><span></span><span></span><span></span></div>`;
  } else {
    const rendered = renderMarkdown(msg.content);
    content.innerHTML = rendered.html;
    content.querySelectorAll('[data-copy-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.copyCode);
        copyText(rendered.rawCodes[idx] || '', 'Code copied');
      });
    });
    content.querySelectorAll('[data-download-csv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.downloadCsv);
        downloadCsvTable(rendered.rawTables[idx]);
      });
    });
  }
  wrapper.appendChild(content);

  if (Array.isArray(msg.images) && msg.images.length > 0) {
    const imagesEl = document.createElement('div');
    imagesEl.className = 'msg-images';
    msg.images.forEach((imgMeta, idx) => {
      if (!imgMeta) return;
      const cacheKey = `${msg.id}:${idx}`;
      const imgSrc = imgMeta.dataUrl || sessionImageUrls.get(cacheKey) || '';
      const card = document.createElement('div');
      card.className = 'gen-img-card';

      if (imgSrc) {
        const img = document.createElement('img');
        img.className = 'gen-img';
        img.src = imgSrc;
        img.alt = imgMeta.prompt || 'Generated image';
        img.loading = 'lazy';
        card.appendChild(img);
      } else {
        const placeholder = document.createElement('div');
        placeholder.className = 'gen-img-placeholder';
        const pText = document.createElement('span');
        pText.textContent = 'Image preview cleared from device storage';
        const reloadBtn = document.createElement('button');
        reloadBtn.type = 'button';
        reloadBtn.className = 'gen-img-btn primary';
        reloadBtn.textContent = 'Reload image';
        reloadBtn.addEventListener('click', async () => {
          reloadBtn.disabled = true;
          reloadBtn.textContent = 'Loading…';
          try {
            const generated = await fetchGeneratedImage(imgMeta.prompt, { seed: imgMeta.seed });
            const compact = await blobToCompactDataUrl(generated.blob);
            if (compact) {
              imgMeta.dataUrl = compact;
              persistChats();
            } else {
              sessionImageUrls.set(cacheKey, URL.createObjectURL(generated.blob));
            }
            const nextNode = createMessageNode(msg);
            wrapper.replaceWith(nextNode);
          } catch (err) {
            reloadBtn.disabled = false;
            reloadBtn.textContent = 'Reload image';
            showToast(err?.message || 'Could not reload image right now.');
          }
        });
        placeholder.appendChild(pText);
        placeholder.appendChild(reloadBtn);
        card.appendChild(placeholder);
      }

      const foot = document.createElement('div');
      foot.className = 'gen-img-foot';
      const cap = document.createElement('span');
      cap.className = 'gen-img-caption';
      cap.textContent = imgMeta.prompt || 'Generated image';
      cap.title = imgMeta.prompt || 'Generated image';
      foot.appendChild(cap);

      const actions = document.createElement('div');
      actions.className = 'gen-img-actions';
      if (imgSrc) {
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'gen-img-btn primary';
        saveBtn.textContent = 'Save';
        saveBtn.addEventListener('click', () => downloadGeneratedImage(imgSrc, imgMeta.prompt));
        actions.appendChild(saveBtn);
      }
      const regenBtn = document.createElement('button');
      regenBtn.type = 'button';
      regenBtn.className = 'gen-img-btn';
      regenBtn.textContent = 'New variation';
      regenBtn.addEventListener('click', () => {
        if (!activeAbortController && imgMeta.prompt) {
          sendMessage(`Generate an image of ${imgMeta.prompt}`);
        }
      });
      actions.appendChild(regenBtn);
      foot.appendChild(actions);
      card.appendChild(foot);
      imagesEl.appendChild(card);
    });
    if (imagesEl.children.length > 0) {
      wrapper.appendChild(imagesEl);
    }
  }

  if (!msg.pending && Array.isArray(msg.sources) && msg.sources.length > 0) {
    const sourcesEl = document.createElement('div');
    sourcesEl.className = 'msg-sources';
    sourcesEl.setAttribute('aria-label', 'Web sources');
    msg.sources.forEach((s) => {
      if (!s || !s.url) return;
      let host = '';
      try {
        const u = new URL(s.url);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
        host = u.hostname.replace(/^www\./, '');
      } catch {
        return;
      }
      const a = document.createElement('a');
      a.className = 'source-chip';
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = s.title || s.url;
      if (host) {
        const fav = document.createElement('img');
        fav.className = 'source-chip-icon';
        fav.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
        fav.alt = '';
        fav.width = 14;
        fav.height = 14;
        fav.loading = 'lazy';
        fav.onerror = () => fav.remove();
        a.appendChild(fav);
      }
      const txt = document.createElement('span');
      txt.className = 'source-chip-text';
      txt.textContent = s.domain || host || s.title || s.url;
      a.appendChild(txt);
      sourcesEl.appendChild(a);
    });
    if (sourcesEl.children.length > 0) {
      wrapper.appendChild(sourcesEl);
    }
  }

  if (!msg.pending && msg.content) {
    const meta = document.createElement('div');
    meta.className = 'msg-meta';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'msg-action-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () => copyText(msg.content, 'Reply copied'));
    meta.appendChild(copyBtn);

    if (!msg.error) {
      const saveMemoBtn = document.createElement('button');
      saveMemoBtn.type = 'button';
      saveMemoBtn.className = 'msg-action-btn';
      saveMemoBtn.textContent = 'Save to Memos';
      saveMemoBtn.addEventListener('click', () => saveReplyAsMemo(msg.content));
      meta.appendChild(saveMemoBtn);
    }

    wrapper.appendChild(meta);
  }

  return wrapper;
}

function updateStreamingNode(msg) {
  const node = messagesEl.querySelector(`[data-msg-id="${CSS.escape(msg.id)}"]`);
  if (!node) return;
  // When finished or errored, do one final clean render with Copy / Save to Memos actions
  if (!msg.pending) {
    const replacement = createMessageNode(msg);
    node.replaceWith(replacement);
    return;
  }
  // During streaming: update text/provider IN PLACE (zero avatar/button teardown jank!)
  const provEl = node.querySelector('.msg-provider-inline');
  if (msg.provider) {
    if (provEl) {
      if (provEl.textContent !== msg.provider) provEl.textContent = msg.provider;
    } else {
      const head = node.querySelector('.msg-assistant-head');
      if (head) {
        const span = document.createElement('span');
        span.className = 'msg-provider-inline';
        span.textContent = msg.provider;
        head.appendChild(span);
      }
    }
  }
  const content = node.querySelector('.msg-content');
  if (content && msg.content) {
    content.innerHTML = renderMarkdown(msg.content).html;
  }
}

function scrollToBottom() {
  chatScroll.scrollTop = chatScroll.scrollHeight;
}

async function copyText(text, label = 'Copied') {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      showToast(label);
      return;
    }
  } catch {
    // fall through to execCommand fallback
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    showToast(ok ? label : 'Copy failed — select text manually');
  } catch {
    showToast('Copy failed — select text manually');
  }
}

async function sendMessage(text, { allowStop = false } = {}) {
  if (activeAbortController) {
    if (allowStop) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    return;
  }

  const clean = text.trim();
  if (!clean) return;

  let chat = getActiveChat();
  if (!chat) {
    chat = createNewChat(clean.slice(0, 42));
  } else if (chat.messages.length === 0) {
    chat.title = clean.slice(0, 42);
  }
  const targetChatId = chat.id;

  const userMsg = { id: uid('m'), role: 'user', content: clean, createdAt: Date.now() };
  const assistantMsg = {
    id: uid('m'),
    role: 'assistant',
    content: '',
    provider: '',
    sources: [],
    pending: true,
    error: false,
    stopped: false,
    createdAt: Date.now()
  };

  chat.messages.push(userMsg, assistantMsg);
  chat.updatedAt = Date.now();
  persistChats();
  renderChatList();
  shouldAutoScroll = true;
  renderMessages();

  messageInput.value = '';
  autoSizeComposer();
  sendBtn.classList.add('streaming');
  sendBtn.dataset.empty = 'false';
  sendBtn.setAttribute('aria-label', 'Stop generating');

  const controller = new AbortController();
  activeAbortController = controller;

  // Throttle DOM markdown updates (~35ms) for silky 60-120fps streaming on iOS Safari
  let updateTimer = 0;
  let renderRaf = 0;
  let lastRenderAt = 0;
  const flushStreamUi = () => {
    renderRaf = 0;
    updateTimer = 0;
    lastRenderAt = performance.now();
    if (activeChatId !== targetChatId) return;
    updateStreamingNode(assistantMsg);
    if (shouldAutoScroll) scrollToBottom();
  };
  const scheduleUpdate = () => {
    const elapsed = performance.now() - lastRenderAt;
    if (elapsed >= 36) {
      if (updateTimer) { clearTimeout(updateTimer); updateTimer = 0; }
      if (!renderRaf) renderRaf = requestAnimationFrame(flushStreamUi);
    } else if (!updateTimer) {
      updateTimer = setTimeout(() => {
        updateTimer = 0;
        if (!renderRaf) renderRaf = requestAnimationFrame(flushStreamUi);
      }, 36 - elapsed);
    }
  };

  try {
    const prevUserTexts = chat.messages
      .filter((m) => m.role === 'user' && m.id !== userMsg.id)
      .map((m) => m.content);

    // Direct zero-key image generation (including "try again" right after an image request)
    const directImageReq = isImageGenerationRequest(clean);
    const retryImagePrompt = !directImageReq && isRetryMessage(clean) ? findLastImagePrompt(prevUserTexts) : '';
    if (directImageReq || retryImagePrompt) {
      const imgPrompt = directImageReq ? extractImagePrompt(clean) : retryImagePrompt;
      assistantMsg.provider = 'Generating image…';
      if (activeChatId === targetChatId) updateStreamingNode(assistantMsg);

      const generated = await fetchGeneratedImage(imgPrompt, { width: 512, height: 512, signal: controller.signal });
      if (controller.signal.aborted) throw controller.signal.reason || new DOMException('Aborted', 'AbortError');

      const compactDataUrl = await blobToCompactDataUrl(generated.blob);
      const imageEntry = {
        prompt: generated.prompt,
        seed: generated.seed,
        url: generated.url
      };
      if (compactDataUrl) {
        imageEntry.dataUrl = compactDataUrl;
      } else {
        sessionImageUrls.set(`${assistantMsg.id}:0`, URL.createObjectURL(generated.blob));
      }

      assistantMsg.images = [imageEntry];
      assistantMsg.provider = 'Pollinations Image · Free';
      assistantMsg.content = `Here is your generated image for **${generated.prompt}**.`;
      assistantMsg.pending = false;
      connectionState = 'connected';
      updateConnectionUi();
      return;
    }

    // Live Internet: read pasted URLs and/or run zero-key web search right from the user's connection
    const webMode = settings.webSearchMode || 'auto';
    const pastedUrls = webMode !== 'off' ? extractUrls(clean, 2) : [];
    const wantSearch = shouldSearchWeb(clean, webMode, prevUserTexts);
    let searchQuery = '';
    const webContextParts = [];
    const collectedSources = [];

    if (pastedUrls.length || wantSearch) {
      assistantMsg.provider = pastedUrls.length && !wantSearch ? 'Reading link…' : 'Searching the web…';
      if (activeChatId === targetChatId) updateStreamingNode(assistantMsg);

      searchQuery = wantSearch ? buildSearchQuery(clean, prevUserTexts) : '';
      const lookupText = searchQuery || clean;

      const tasks = [];
      if (pastedUrls.length) {
        tasks.push(
          fetchWebPages(pastedUrls, { signal: controller.signal })
            .then((pages) => {
              if (pages.length) {
                collectedSources.push(...pages);
                webContextParts.push(formatSourcesForPrompt(pages, ''));
              }
            })
            .catch(() => {})
        );
      }
      tasks.push(
        fetchLiveWeatherIfRelevant(lookupText, controller.signal)
          .then((w) => {
            if (w) {
              collectedSources.unshift(w);
              webContextParts.unshift(formatSourcesForPrompt([w], ''));
            }
          })
          .catch(() => {})
      );
      tasks.push(
        fetchLiveCurrencyIfRelevant(lookupText, controller.signal)
          .then((fx) => {
            if (fx) {
              collectedSources.unshift(fx);
              webContextParts.unshift(formatSourcesForPrompt([fx], ''));
            }
          })
          .catch(() => {})
      );
      if (wantSearch && searchQuery) {
        tasks.push(
          searchWeb(searchQuery, { maxResults: 6, signal: controller.signal })
            .then(({ results }) => {
              if (results.length) {
                collectedSources.push(...results);
                webContextParts.push(formatSourcesForPrompt(results, searchQuery));
              }
            })
            .catch(() => {})
        );
      }

      await Promise.all(tasks);
      if (controller.signal.aborted) throw controller.signal.reason || new DOMException('Aborted', 'AbortError');

      // Deduplicate sources by URL
      const seenUrls = new Set();
      assistantMsg.sources = collectedSources.filter((s) => {
        if (!s?.url || seenUrls.has(s.url)) return false;
        seenUrls.add(s.url);
        return true;
      }).slice(0, 8);
    }

    const apiMessages = [];
    const activeSkill = getActiveSkill();
    const userTz = (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      } catch {
        return 'UTC';
      }
    })();
    const nowLabel = new Date().toLocaleString(undefined, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    const sysParts = [];
    if (settings.systemPrompt?.trim()) sysParts.push(settings.systemPrompt.trim());
    sysParts.push(
      `Current local date & time: ${nowLabel} (${userTz}). Memo Ai has built-in live internet search, news, weather, currency rates, URL reading (mode: ${webMode}), and free image generation directly from the user's connection. Never say you lack internet access or cannot generate images (users can ask "Generate an image of ..." to create one). Answer directly and accurately like a real-time search engine. When a user asks for Excel or spreadsheet files, output a clean Markdown table — Memo Ai automatically adds a one-tap CSV/Excel download button to every table.`
    );
    if (webMode !== 'off' && wantSearch && !webContextParts.length) {
      sysParts.push(
        'A live web search returned no results for this query (possible temporary network limit). Do not say Memo Ai lacks internet access — answer with what you know and suggest retrying or checking the connection.'
      );
    }
    if (activeSkill) sysParts.push(`[Active Skill: ${activeSkill.name} — ${activeSkill.repo}]\n${activeSkill.prompt}`);
    apiMessages.push({ role: 'system', content: sysParts.join('\n\n') });

    // Keep recent context window lightweight on mobile and strip stale refusal replies so models never parrot them
    const history = chat.messages
      .filter((m) => m.id !== userMsg.id && !m.pending && !m.error && !m.stopped)
      .filter((m) => !(m.role === 'assistant' && isStaleRefusal(m.content)))
      .slice(-15);

    for (const m of history) {
      const apiContent =
        Array.isArray(m.images) && m.images.length > 0 && m.role === 'assistant'
          ? `${m.content} (Displayed generated image in chat.)`
          : m.content;
      apiMessages.push({ role: m.role, content: apiContent });
    }

    // Attach freshly retrieved live web results directly to the final user turn sent to the model
    if (webContextParts.length) {
      const resolvedNote =
        searchQuery && isRetryMessage(clean)
          ? `\n(Note: User asked to re-check their earlier request about "${searchQuery}".)`
          : '';
      const groundedUserContent = `[Live internet results retrieved just now — use these to answer accurately, cite inline as [Title](URL), and never claim you lack internet access. If a specific proprietary figure is absent from the public results, report what the public sources show and note only that missing detail.]\n\n${webContextParts.join('\n\n')}${resolvedNote}\n\nUser message: ${clean}`;
      apiMessages.push({ role: 'user', content: groundedUserContent });
    } else if (isRetryMessage(clean) && searchQuery) {
      apiMessages.push({
        role: 'user',
        content: `(User is asking to check again about: "${searchQuery}".)\n\n${clean}`
      });
    } else {
      apiMessages.push({ role: 'user', content: clean });
    }

    await streamChatCompletion({
      messages: apiMessages,
      signal: controller.signal,
      onMeta: (providerLabel) => {
        assistantMsg.provider = providerLabel;
      },
      onToken: (tok) => {
        assistantMsg.content += tok;
        scheduleUpdate();
      }
    });
    assistantMsg.pending = false;
    connectionState = 'connected';
    updateConnectionUi();
  } catch (err) {
    assistantMsg.pending = false;
    if (controller.signal.aborted) {
      if (!assistantMsg.content) {
        assistantMsg.content = 'Stopped.';
        assistantMsg.stopped = true;
      }
    } else {
      assistantMsg.error = true;
      assistantMsg.content = err.message || 'Could not reach an AI provider. Check your connection in Setup.';
      connectionState = 'error';
      updateConnectionUi();
    }
  } finally {
    if (updateTimer) { clearTimeout(updateTimer); updateTimer = 0; }
    if (renderRaf) { cancelAnimationFrame(renderRaf); renderRaf = 0; }
    activeAbortController = null;
    sendBtn.classList.remove('streaming');
    sendBtn.dataset.empty = messageInput.value.trim().length === 0 ? 'true' : 'false';
    sendBtn.setAttribute('aria-label', 'Send message');
    persistChats();
    if (activeChatId === targetChatId) {
      updateStreamingNode(assistantMsg);
      if (shouldAutoScroll) scrollToBottom();
    }
  }
}

// Memos management
function persistMemos() {
  saveJson(STORAGE_KEYS.memos, memos);
  memoCountBadge.textContent = String(memos.length);
}

function saveReplyAsMemo(content) {
  const firstLine = content.split('\n').find((l) => l.trim()) || 'AI Note';
  const title = firstLine.replace(/^#+\s*/, '').replace(/\*\*/g, '').slice(0, 60);
  const memo = {
    id: uid('memo'),
    title,
    body: content,
    tags: ['ai-reply'],
    pinned: false,
    updatedAt: Date.now()
  };
  memos.unshift(memo);
  persistMemos();
  showToast('Saved to Memos');
  if (activeView === 'memos') renderMemos();
}

function openMemoModal(memoId = null) {
  editingMemoId = memoId;
  const memo = memos.find((m) => m.id === memoId);
  memoModalTitle.textContent = memo ? 'Edit memo' : 'New memo';
  memoTitleInput.value = memo?.title || '';
  memoBodyInput.value = memo?.body || '';
  memoTagsInput.value = memo?.tags?.join(', ') || '';
  deleteMemoBtn.hidden = !memo;
  memoModal.showModal();
  setTimeout(() => memoTitleInput.focus(), 40);
}

function closeMemoModal() {
  if (memoAiAbortController) {
    memoAiAbortController.abort();
    memoAiAbortController = null;
  }
  if (activeSpeech) {
    try { activeSpeech.stop(); } catch { /* ignore */ }
    activeSpeech = null;
    memoDictateBtn.classList.remove('recording');
  }
  memoModal.close();
  editingMemoId = null;
}

function renderMemos() {
  const q = memoSearchInput.value.trim().toLowerCase();
  const filtered = [...memos]
    .filter((m) => {
      if (!q) return true;
      return (
        (m.title || '').toLowerCase().includes(q) ||
        (m.body || '').toLowerCase().includes(q) ||
        (m.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt);

  memoCountBadge.textContent = String(memos.length);
  memosEmpty.hidden = filtered.length > 0;

  if (!filtered.length) {
    memosList.innerHTML = '';
    return;
  }

  memosList.innerHTML = filtered
    .map(
      (m) => `
      <article class="memo-card" data-memo-id="${escapeHtml(m.id)}">
        <div class="memo-card-head">
          <h3 class="memo-card-title"><button class="memo-card-open" type="button" data-open-memo="${escapeHtml(m.id)}" style="text-align:left;width:100%;font:inherit;color:inherit;">${escapeHtml(m.title || 'Untitled memo')}</button></h3>
          <button class="memo-pin-btn ${m.pinned ? 'pinned' : ''}" type="button" data-pin-memo="${escapeHtml(m.id)}" aria-label="${m.pinned ? 'Unpin memo' : 'Pin memo'}" title="${m.pinned ? 'Pinned' : 'Pin memo'}">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="${m.pinned ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 1 1 0 0 0 1-1V4a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v1a1 1 0 0 0 1 1 1 1 0 0 1 1 1z"/></svg>
          </button>
        </div>
        <p class="memo-card-body">${escapeHtml(m.body || '')}</p>
        <div class="memo-card-foot">
          <span>${escapeHtml(formatDate(m.updatedAt))}</span>
          ${(m.tags || []).map((t) => `<span class="memo-tag">${escapeHtml(t)}</span>`).join('')}
        </div>
      </article>`
    )
    .join('');
}

async function runMemoAiAction(action) {
  if (memoAiAbortController) return;
  const body = memoBodyInput.value.trim();
  if (!body) {
    showToast('Write something in the memo first');
    return;
  }

  const prompts = {
    summarize: 'Summarize the following note into 3-5 clear, crisp bullet points.',
    actions: 'Extract concrete action items and next steps from the following note as a short checklist.',
    polish: 'Rewrite the following note clearly and concisely without losing any facts or meaning.'
  };

  const targetMemoId = editingMemoId;
  const allAiBtns = Array.from(document.querySelectorAll('[data-memo-ai]'));
  const btn = document.querySelector(`[data-memo-ai="${action}"]`);
  const originalLabel = btn?.textContent || '';
  allAiBtns.forEach((b) => { b.disabled = true; });
  if (btn) btn.textContent = 'Working…';

  const controller = new AbortController();
  memoAiAbortController = controller;

  try {
    const out = await runQuickAiTask(prompts[action], body, controller.signal);
    if (controller.signal.aborted || editingMemoId !== targetMemoId || !memoModal.open) return;
    if (!out) throw new Error('Empty response from model');
    if (action === 'polish') {
      memoBodyInput.value = out;
    } else {
      const heading = action === 'summarize' ? 'Summary' : 'Action items';
      memoBodyInput.value = `${body}\n\n--- ${heading} ---\n${out}`;
    }
    showToast('Memo updated');
  } catch (err) {
    if (!controller.signal.aborted) {
      showToast(err.message || 'Connect an AI source in Setup first');
    }
  } finally {
    if (memoAiAbortController === controller) memoAiAbortController = null;
    allAiBtns.forEach((b) => { b.disabled = false; });
    if (btn) btn.textContent = originalLabel;
  }
}

// Voice Dictation (graceful on iOS Safari / Android Chrome)
function toggleDictation(targetTextarea, btn) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast('Use your keyboard mic button to dictate on this browser.');
    return;
  }

  if (activeSpeech) {
    activeSpeech.stop();
    activeSpeech = null;
    btn.classList.remove('recording');
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = navigator.language || 'en-US';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    btn.classList.add('recording');
    showToast('Listening…');
  };
  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    if (transcript) {
      const sep = targetTextarea.value.trim() ? ' ' : '';
      targetTextarea.value += `${sep}${transcript}`;
      targetTextarea.dispatchEvent(new Event('input'));
    }
  };
  recognition.onerror = (event) => {
    const code = event?.error || '';
    if (code === 'aborted' || code === 'no-speech') return;
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      showToast('Microphone permission denied — allow access or use your keyboard mic.');
      return;
    }
    showToast('Voice input unavailable — try your keyboard microphone.');
  };
  recognition.onend = () => {
    activeSpeech = null;
    btn.classList.remove('recording');
  };

  activeSpeech = recognition;
  try {
    recognition.start();
  } catch {
    activeSpeech = null;
    btn.classList.remove('recording');
  }
}

// Settings UI
function renderSettingsForm() {
  const mode = settings.mode || 'instant';
  const modeMap = [
    [modeInstantBtn, mode === 'instant'],
    [modeFreellmapiBtn, mode === 'freellmapi'],
    [modeDirectBtn, mode === 'direct']
  ];
  for (const [btn, isActive] of modeMap) {
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-checked', String(isActive));
  }
  panelInstant.hidden = mode !== 'instant';
  panelFreellmapi.hidden = mode !== 'freellmapi';
  panelDirect.hidden = mode !== 'direct';
  saveConnectionBtn.textContent = mode === 'instant' ? 'Test free AI' : 'Save & test';

  gatewayUrlInput.value = settings.gatewayUrl || '';
  gatewayKeyInput.value = settings.gatewayKey || '';
  systemPromptInput.value = settings.systemPrompt || '';

  directProvidersList.innerHTML = DIRECT_PROVIDERS.map((p) => {
    const inputId = `directKey_${escapeHtml(p.id)}`;
    return `
      <div class="direct-provider-row">
        <div class="direct-provider-head">
          <label class="direct-provider-title" for="${inputId}">${escapeHtml(p.name)}</label>
          <a class="direct-provider-link" href="${escapeHtml(p.docsUrl)}" target="_blank" rel="noopener noreferrer">Get free key</a>
        </div>
        <div class="password-wrap">
          <input
            id="${inputId}"
            type="password"
            data-direct-key="${escapeHtml(p.id)}"
            value="${escapeHtml(settings.directKeys[p.id] || '')}"
            placeholder="${escapeHtml(p.placeholder)}"
            autocomplete="off"
          >
          <button class="text-btn toggle-secret" type="button" data-target="${inputId}">Show</button>
        </div>
        ${p.freeNote ? `<span class="field-hint">${escapeHtml(p.freeNote)}</span>` : ''}
      </div>`;
  }).join('');

  renderWebSearchUi();
}

function renderWebSearchUi() {
  const mode = ['auto', 'always', 'off'].includes(settings.webSearchMode) ? settings.webSearchMode : 'auto';
  const enabled = mode !== 'off';
  if (webSearchBtn) {
    webSearchBtn.classList.toggle('active', enabled);
    webSearchBtn.setAttribute('aria-pressed', String(enabled));
    webSearchBtn.title = enabled
      ? `Live web search: ${mode === 'always' ? 'ALWAYS' : 'ON'}`
      : 'Live web search: OFF';
  }
  document.querySelectorAll('.web-mode-btn').forEach((btn) => {
    const active = btn.dataset.webMode === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', String(active));
  });
}

// GitHub Skills library helpers
function getActiveSkill() {
  return GITHUB_SKILLS.find((s) => s.id === activeSkillId) || null;
}

function setActiveSkill(skillId) {
  activeSkillId = skillId || null;
  if (activeSkillId) {
    localStorage.setItem(STORAGE_KEYS.activeSkill, activeSkillId);
  } else {
    localStorage.removeItem(STORAGE_KEYS.activeSkill);
  }
  renderActiveSkillPill();
  const active = getActiveSkill();
  if (active) {
    showToast(`Skill active: ${active.name}`);
  } else {
    showToast('Skill cleared');
  }
}

function renderActiveSkillPill() {
  const active = getActiveSkill();
  if (!activeSkillBar || !activeSkillName) return;
  if (!active) {
    activeSkillBar.hidden = true;
    return;
  }
  activeSkillName.textContent = active.name;
  activeSkillBar.hidden = false;
}

function renderSkillCats() {
  if (!skillCatsEl) return;
  skillCatsEl.innerHTML = SKILL_CATEGORIES.map(
    (cat) => `<button type="button" role="tab" aria-selected="${cat === activeSkillCategory}" class="skill-cat-btn ${cat === activeSkillCategory ? 'active' : ''}" data-skill-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
  ).join('');
  skillCatsEl.querySelectorAll('[data-skill-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSkillCategory = btn.dataset.skillCat;
      renderSkillCats();
      renderSkillsList();
    });
  });
}

function renderSkillsList() {
  if (!skillsListEl) return;
  const q = (skillSearchInput?.value || '').trim().toLowerCase();
  const items = GITHUB_SKILLS.filter((s) => {
    if (activeSkillCategory !== 'All' && s.category !== activeSkillCategory) return false;
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.summary.toLowerCase().includes(q) ||
      s.repo.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  if (!items.length) {
    skillsListEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:28px 12px;color:var(--ink-subtle);font-size:0.9rem;">No matching skills found.</div>`;
    return;
  }

  skillsListEl.innerHTML = items
    .map((s) => {
      const isActive = s.id === activeSkillId;
      return `
        <div class="skill-card ${isActive ? 'active' : ''}" data-select-skill="${escapeHtml(s.id)}" role="button" tabindex="0">
          <div class="skill-card-head">
            <span class="skill-card-name">${escapeHtml(s.name)}</span>
            <span class="skill-card-badge">${isActive ? 'Active' : 'Use'}</span>
          </div>
          <p class="skill-card-summary">${escapeHtml(s.summary)}</p>
          <div class="skill-card-foot">
            <a class="skill-repo-link" href="https://github.com/${escapeHtml(s.repo)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.repo)}</a>
            <span>${escapeHtml(s.category)}</span>
          </div>
        </div>`;
    })
    .join('');

  skillsListEl.querySelectorAll('[data-select-skill]').forEach((card) => {
    const activate = () => {
      const id = card.dataset.selectSkill;
      setActiveSkill(id === activeSkillId ? null : id);
      closeSkillsModal();
    };
    card.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      activate();
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
  });
}

function openSkillsModal() {
  if (!skillsModal) return;
  if (skillsCountBadge) skillsCountBadge.textContent = String(GITHUB_SKILLS.length);
  renderSkillCats();
  renderSkillsList();
  skillsModal.showModal();
}

function closeSkillsModal() {
  skillsModal?.close();
}

let resizeRaf = 0;
function autoSizeComposer() {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    resizeRaf = 0;
    const isEmpty = messageInput.value.trim().length === 0;
    sendBtn.dataset.empty = isEmpty ? 'true' : 'false';
    messageInput.style.height = 'auto';
    const nextH = Math.min(messageInput.scrollHeight, 140);
    messageInput.style.height = `${nextH}px`;
    composerForm.classList.toggle('multiline', nextH > 46);
  });
}

// Event bindings
function bindEvents() {
  openDrawerBtn.addEventListener('click', () => setDrawerOpen(true));
  backToChatBtn?.addEventListener('click', () => switchView('chat'));
  closeDrawerBtn.addEventListener('click', () => setDrawerOpen(false));
  drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  newChatBtn.addEventListener('click', () => createNewChat());
  headerActionBtn.addEventListener('click', () => {
    if (activeView === 'memos') openMemoModal();
    else createNewChat();
  });
  bannerSetupBtn.addEventListener('click', () => switchView('settings'));
  connectionStatusBtn.addEventListener('click', () => switchView('settings'));
  themeToggleBtn.addEventListener('click', toggleTheme);

  modelSelect.addEventListener('change', () => {
    settings.selectedModel = modelSelect.value;
    saveJson(STORAGE_KEYS.settings, settings);
  });

  chatList.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-delete-chat]');
    if (delBtn) {
      e.stopPropagation();
      deleteChat(delBtn.dataset.deleteChat);
      return;
    }
    const item = e.target.closest('[data-chat-id]');
    if (item) {
      activeChatId = item.dataset.chatId;
      renderChatList();
      renderMessages();
      switchView('chat');
    }
  });

  document.querySelectorAll('.starter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prompt = btn.dataset.prompt || '';
      if (prompt.endsWith(' ')) {
        messageInput.value = prompt;
        autoSizeComposer();
        messageInput.focus();
      } else {
        sendMessage(prompt);
      }
    });
  });

  chatScroll.addEventListener('scroll', () => {
    shouldAutoScroll = isNearBottom(chatScroll);
  }, { passive: true });

  messageInput.addEventListener('input', autoSizeComposer);
  messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!activeAbortController) {
        sendMessage(messageInput.value, { allowStop: false });
      }
    }
  });

  composerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(messageInput.value, { allowStop: true });
  });

  voiceInputBtn.addEventListener('click', () => toggleDictation(messageInput, voiceInputBtn));

  // Memos
  newMemoBtn.addEventListener('click', () => openMemoModal());
  memoFabBtn.addEventListener('click', () => openMemoModal());
  emptyNewMemoBtn.addEventListener('click', () => openMemoModal());
  memoSearchInput.addEventListener('input', renderMemos);
  closeMemoModalBtn.addEventListener('click', closeMemoModal);
  cancelMemoBtn.addEventListener('click', closeMemoModal);
  memoModal.addEventListener('click', (e) => {
    if (e.target === memoModal) closeMemoModal();
  });

  memosList.addEventListener('click', (e) => {
    const pinBtn = e.target.closest('[data-pin-memo]');
    if (pinBtn) {
      e.stopPropagation();
      const memo = memos.find((m) => m.id === pinBtn.dataset.pinMemo);
      if (memo) {
        memo.pinned = !memo.pinned;
        persistMemos();
        renderMemos();
      }
      return;
    }
    const card = e.target.closest('[data-memo-id]');
    if (card) openMemoModal(card.dataset.memoId);
  });

  memoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = memoTitleInput.value.trim() || 'Untitled memo';
    const body = memoBodyInput.value.trim();
    const tags = memoTagsInput.value
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (editingMemoId) {
      const existing = memos.find((m) => m.id === editingMemoId);
      if (existing) {
        existing.title = title;
        existing.body = body;
        existing.tags = tags;
        existing.updatedAt = Date.now();
      }
    } else {
      memos.unshift({
        id: uid('memo'),
        title,
        body,
        tags,
        pinned: false,
        updatedAt: Date.now()
      });
    }

    persistMemos();
    renderMemos();
    closeMemoModal();
    showToast('Memo saved');
  });

  deleteMemoBtn.addEventListener('click', () => {
    if (!editingMemoId) return;
    memos = memos.filter((m) => m.id !== editingMemoId);
    persistMemos();
    renderMemos();
    closeMemoModal();
    showToast('Memo deleted');
  });

  memoDictateBtn.addEventListener('click', () => toggleDictation(memoBodyInput, memoDictateBtn));

  document.querySelectorAll('[data-memo-ai]').forEach((btn) => {
    btn.addEventListener('click', () => runMemoAiAction(btn.dataset.memoAi));
  });

  memoAskAiBtn.addEventListener('click', () => {
    const title = memoTitleInput.value.trim() || 'Memo';
    const body = memoBodyInput.value.trim();
    if (!body) {
      showToast('Add memo text first');
      return;
    }
    closeMemoModal();
    createNewChat(title.slice(0, 42));
    messageInput.value = `Here is my memo titled "${title}":\n\n${body}\n\nWhat should I focus on next?`;
    autoSizeComposer();
    messageInput.focus();
  });

  // Settings
  const switchConnectionMode = (nextMode) => {
    persistDraftInputs();
    settings.mode = nextMode;
    saveJson(STORAGE_KEYS.settings, settings);
    testFeedback.className = 'test-feedback';
    testFeedback.textContent = '';
    renderSettingsForm();
    renderModelSelect();
    updateConnectionUi();
  };

  modeInstantBtn.addEventListener('click', () => switchConnectionMode('instant'));
  modeFreellmapiBtn.addEventListener('click', () => switchConnectionMode('freellmapi'));
  modeDirectBtn.addEventListener('click', () => switchConnectionMode('direct'));

  viewSettings.addEventListener('click', (e) => {
    const btn = e.target.closest('.toggle-secret');
    if (!btn) return;
    const target = el(btn.dataset.target);
    if (!target) return;
    const reveal = target.type === 'password';
    target.type = reveal ? 'text' : 'password';
    btn.textContent = reveal ? 'Hide' : 'Show';
  });

  window.addEventListener('pagehide', () => {
    if (activeView === 'settings') persistDraftInputs();
  });

  saveConnectionBtn.addEventListener('click', async () => {
    persistDraftInputs();
    saveConnectionBtn.disabled = true;
    const orig = saveConnectionBtn.textContent;
    saveConnectionBtn.textContent = 'Testing…';
    try {
      await testConnection({ silent: false });
    } finally {
      saveConnectionBtn.disabled = false;
      saveConnectionBtn.textContent = orig;
    }
  });

  webSearchBtn?.addEventListener('click', () => {
    settings.webSearchMode = settings.webSearchMode === 'off' ? 'auto' : 'off';
    saveJson(STORAGE_KEYS.settings, settings);
    renderWebSearchUi();
    showToast(settings.webSearchMode === 'off' ? 'Live web search off' : 'Live web search on');
  });

  document.querySelectorAll('.web-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.webSearchMode = btn.dataset.webMode || 'auto';
      saveJson(STORAGE_KEYS.settings, settings);
      renderWebSearchUi();
    });
  });

  testWebSearchBtn?.addEventListener('click', async () => {
    testWebSearchBtn.disabled = true;
    const orig = testWebSearchBtn.textContent;
    testWebSearchBtn.textContent = 'Searching…';
    if (webSearchFeedback) {
      webSearchFeedback.className = 'test-feedback';
      webSearchFeedback.textContent = 'Checking live web search…';
    }
    try {
      const { results, engine } = await searchWeb('latest world news', { maxResults: 3 });
      if (webSearchFeedback) {
        webSearchFeedback.className = 'test-feedback ok';
        webSearchFeedback.textContent = `Working! ${results.length} live results via ${engine}.`;
      }
      showToast('Live web search ready');
    } catch (err) {
      if (webSearchFeedback) {
        webSearchFeedback.className = 'test-feedback error';
        webSearchFeedback.textContent = err?.message || 'Could not reach web search.';
      }
    } finally {
      testWebSearchBtn.disabled = false;
      testWebSearchBtn.textContent = orig;
    }
  });

  systemPromptInput.addEventListener('change', () => {
    settings.systemPrompt = systemPromptInput.value.trim();
    saveJson(STORAGE_KEYS.settings, settings);
    showToast('Instructions saved');
  });

  exportDataBtn.addEventListener('click', () => {
    const payload = {
      app: 'Memo Ai',
      exportedAt: new Date().toISOString(),
      chats,
      memos
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `memo-ai-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Delay revoke so iOS Safari finishes starting the download
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('Backup exported');
  });

  importDataInput.addEventListener('change', async () => {
    const file = importDataInput.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data !== 'object') throw new Error('Invalid backup');
      const validChats = Array.isArray(data.chats)
        ? data.chats.filter(
            (c) => c && typeof c.id === 'string' && typeof c.title === 'string' && Array.isArray(c.messages)
          ).map((c) => ({
            ...c,
            messages: c.messages.filter(
              (m) => m && typeof m.id === 'string' && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'
            )
          }))
        : null;
      const validMemos = Array.isArray(data.memos)
        ? data.memos.filter(
            (m) => m && typeof m.id === 'string' && typeof m.title === 'string'
          ).map((m) => ({
            id: m.id,
            title: m.title,
            body: typeof m.body === 'string' ? m.body : '',
            tags: Array.isArray(m.tags) ? m.tags.filter((t) => typeof t === 'string') : [],
            pinned: Boolean(m.pinned),
            updatedAt: typeof m.updatedAt === 'number' ? m.updatedAt : Date.now()
          }))
        : null;

      if (!validChats && !validMemos) {
        throw new Error('No valid chats or memos found in file.');
      }
      const replacingChats = Boolean(validChats && chats.length > 0);
      const replacingMemos = Boolean(validMemos && memos.length > 0);
      if (replacingChats || replacingMemos) {
        const targets = [replacingChats ? 'chats' : '', replacingMemos ? 'memos' : ''].filter(Boolean).join(' and ');
        if (!window.confirm(`Importing this backup will replace your existing ${targets}. Continue?`)) {
          return;
        }
      }
      if (validChats) chats = validChats;
      if (validMemos) memos = validMemos;
      activeChatId = chats[0]?.id || null;
      persistChats();
      persistMemos();
      renderChatList();
      renderMessages();
      renderMemos();
      showToast('Backup imported');
    } catch (err) {
      showToast(err?.message || 'Invalid backup JSON file');
    } finally {
      importDataInput.value = '';
    }
  });

  checkUpdateBtn?.addEventListener('click', async () => {
    checkUpdateBtn.disabled = true;
    const orig = checkUpdateBtn.textContent;
    checkUpdateBtn.textContent = 'Checking…';
    try {
      await checkForAppUpdate({ manual: true });
    } finally {
      checkUpdateBtn.disabled = false;
      checkUpdateBtn.textContent = orig;
    }
  });

  applyUpdateBtn?.addEventListener('click', () => {
    if (activeView === 'settings') persistDraftInputs();
    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    requestAppUpdateReload(pendingUpdateVersion, { force: true });
  });

  resetCacheBtn.addEventListener('click', async () => {
    try {
      sessionStorage.removeItem(SW_RELOAD_GUARD_KEY);
    } catch {
      // ignore storage errors
    }
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      showToast('Refreshing app…');
      setTimeout(() => location.replace(`${location.pathname}?r=${Date.now()}`), 300);
    } catch {
      location.reload();
    }
  });

  clearAllDataBtn.addEventListener('click', () => {
    if (!window.confirm('Delete all chats and memos saved on this device?')) return;
    chats = [];
    memos = [];
    activeChatId = null;
    persistChats();
    persistMemos();
    renderChatList();
    renderMessages();
    renderMemos();
    showToast('All local data cleared');
  });

  // PWA install prompt (Android / Desktop Chrome)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    nativeInstallBtn.hidden = false;
  });

  nativeInstallBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    nativeInstallBtn.hidden = true;
  });

  // GitHub Skills sheet listeners
  openSkillsBtn?.addEventListener('click', openSkillsModal);
  openSkillsNavBtn?.addEventListener('click', () => {
    setDrawerOpen(false);
    openSkillsModal();
  });
  openSkillsSettingsBtn?.addEventListener('click', openSkillsModal);
  themeSettingsBtn?.addEventListener('click', toggleTheme);
  activeSkillBtn?.addEventListener('click', openSkillsModal);
  clearSkillBtn?.addEventListener('click', () => setActiveSkill(null));
  closeSkillsModalBtn?.addEventListener('click', closeSkillsModal);
  skillsModal?.addEventListener('click', (e) => {
    if (e.target === skillsModal) closeSkillsModal();
  });
  skillSearchInput?.addEventListener('input', renderSkillsList);
}

// Mobile PWA auto-update helpers
function isUserBusyForReload() {
  return (
    Boolean(activeAbortController) ||
    Boolean(memoAiAbortController) ||
    Boolean(memoModal?.open) ||
    messageInput.value.trim().length > 0 ||
    activeView === 'settings'
  );
}

function showUpdateBanner(version) {
  if (!updateBanner) return;
  if (updateBannerText) {
    updateBannerText.textContent = version
      ? `Memo Ai ${version} is ready.`
      : 'A new version of Memo Ai is ready.';
  }
  updateBanner.hidden = false;
}

function requestAppUpdateReload(version = null, { force = false } = {}) {
  if (reloadingForUpdate) return;
  if (!force && version && version === APP_VERSION) return;

  const guardKey = version || 'controllerchange';
  let alreadyReloadedForKey = false;
  try {
    alreadyReloadedForKey = sessionStorage.getItem(SW_RELOAD_GUARD_KEY) === guardKey;
  } catch {
    alreadyReloadedForKey = false;
  }

  if (!force && (isUserBusyForReload() || alreadyReloadedForKey)) {
    pendingUpdateVersion = version || pendingUpdateVersion;
    showUpdateBanner(version);
    return;
  }

  try {
    sessionStorage.setItem(SW_RELOAD_GUARD_KEY, guardKey);
  } catch {
    // ignore storage errors
  }
  reloadingForUpdate = true;
  if (updateBanner) updateBanner.hidden = true;
  showToast(version ? `Updating Memo Ai to ${version}…` : 'Updating Memo Ai…');
  setTimeout(() => location.reload(), 250);
}

function querySwVersion(worker) {
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = setTimeout(() => done(null), 1500);
    try {
      const channel = new MessageChannel();
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        done(event?.data?.version || null);
      };
      worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
}

async function checkForAppUpdate({ manual = false } = {}) {
  if (!('serviceWorker' in navigator)) {
    if (manual) showToast('Updates are managed by your browser');
    return;
  }
  if (!manual && Date.now() - lastUpdateCheckAt < 5000) return;
  lastUpdateCheckAt = Date.now();

  try {
    if (!swRegistration) {
      swRegistration =
        (await navigator.serviceWorker.getRegistration('./sw.js')) ||
        (await navigator.serviceWorker.getRegistration()) ||
        null;
    }
    if (!swRegistration) {
      if (manual) showToast(`Up to date (${APP_VERSION})`);
      return;
    }

    await swRegistration.update();

    if (swRegistration.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      if (manual) showToast('Installing update…');
      return;
    }

    if (swRegistration.installing) {
      if (manual) showToast('Downloading update…');
      return;
    }

    const activeVersion = await querySwVersion(swRegistration.active);
    if (activeVersion && activeVersion !== APP_VERSION) {
      requestAppUpdateReload(activeVersion, { force: manual });
      return;
    }

    if (manual && !reloadingForUpdate && !pendingUpdateVersion) {
      showToast(`Up to date (${APP_VERSION})`);
    }
  } catch {
    if (manual) {
      showToast(
        navigator.onLine === false
          ? 'Offline — will check when back online'
          : 'Could not check right now — try Refresh app cache'
      );
    }
  }
}

// Keep app shell flush against the mobile software keyboard (especially iOS Safari & Home Screen PWAs)
function initVisualViewportSync() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  if (!vv) return;

  let baselineHeight = Math.max(window.innerHeight, vv.height);
  let rafId = 0;

  const isTextInputFocused = () => {
    const a = document.activeElement;
    if (!a) return false;
    const tag = a.tagName;
    return tag === 'TEXTAREA' || (tag === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'file'].includes(a.type)) || a.isContentEditable;
  };

  const apply = () => {
    rafId = 0;
    const height = Math.round(vv.height);
    const offsetTop = Math.max(0, Math.round(vv.offsetTop));
    const focused = isTextInputFocused();

    if (!focused && height > baselineHeight) {
      baselineHeight = height;
    } else if (!focused && Math.abs(window.innerHeight - height) < 40 && window.innerHeight > baselineHeight - 10) {
      baselineHeight = Math.max(height, window.innerHeight);
    }

    root.style.setProperty('--vvh', `${height}px`);
    root.style.setProperty('--vvt', `${offsetTop}px`);

    const isCoarse = window.matchMedia('(pointer: coarse)').matches;
    const delta = baselineHeight - height;
    const kbOpen = isCoarse && ((focused && delta > 60) || delta > 160);
    const wasOpen = root.getAttribute('data-keyboard') === 'open';

    if (kbOpen) {
      root.setAttribute('data-keyboard', 'open');
      if (!wasOpen && activeView === 'chat' && shouldAutoScroll) {
        scrollToBottom();
      }
    } else {
      root.removeAttribute('data-keyboard');
    }
  };

  const schedule = () => {
    if (!rafId) rafId = requestAnimationFrame(apply);
  };

  const scheduleSettle = () => {
    schedule();
    setTimeout(schedule, 120);
    setTimeout(schedule, 320);
  };

  vv.addEventListener('resize', schedule);
  vv.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', () => {
    setTimeout(() => {
      baselineHeight = Math.max(window.innerHeight, vv.height);
      schedule();
    }, 250);
  });
  document.addEventListener('focusin', scheduleSettle);
  document.addEventListener('focusout', scheduleSettle);

  apply();
}

// Init
function init() {
  const savedTheme = localStorage.getItem(STORAGE_KEYS.theme);
  if (savedTheme) applyTheme(savedTheme);
  if (appVersionBadge) appVersionBadge.textContent = APP_VERSION;

  initVisualViewportSync();
  bindEvents();
  persistMemos();
  renderChatList();
  renderMessages();
  renderModelSelect();
  renderSettingsForm();
  renderActiveSkillPill();
  autoSizeComposer();
  updateConnectionUi();

  // Register offline service worker & auto-update installed Home Screen apps seamlessly
  if ('serviceWorker' in navigator) {
    let hadController = Boolean(navigator.serviceWorker.controller);

    navigator.serviceWorker.addEventListener('controllerchange', async () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      const activeVersion = await querySwVersion(navigator.serviceWorker.controller);
      requestAppUpdateReload(activeVersion);
    });

    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event?.data;
      if (!data || data.type !== 'MEMO_AI_SW_UPDATED') return;
      if (data.version && data.version !== APP_VERSION) {
        requestAppUpdateReload(data.version);
      }
    });

    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        swRegistration = reg;
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              worker.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });

        checkForAppUpdate({ manual: false });
        // Installed iOS/Android PWAs stay suspended or in bfcache — re-check whenever user returns
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) checkForAppUpdate({ manual: false });
        });
        window.addEventListener('pageshow', (e) => {
          if (e.persisted) checkForAppUpdate({ manual: false });
        });
        window.addEventListener('focus', () => {
          if (Date.now() - lastUpdateCheckAt > 30000) checkForAppUpdate({ manual: false });
        });
        window.addEventListener('online', () => {
          checkForAppUpdate({ manual: false });
        });
        setInterval(() => checkForAppUpdate({ manual: false }), 30 * 60 * 1000);
      })
      .catch(() => {});
  }

  // Silently probe if a key is already saved
  if ((settings.mode === 'freellmapi' && settings.gatewayKey) || (settings.mode === 'direct' && getConfiguredDirectProviders().length > 0)) {
    testConnection({ silent: true });
  }
}

init();
