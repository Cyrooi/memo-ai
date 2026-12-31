/*
 * MemoBrain — Memo Ai v65 workstream B: MEMORY/RAG + AGENT BRAIN
 * Pure, local, browser-first. No network, no keys, no storage access.
 *
 * Browser:  <script src="memo-brain.js"></script>  -> window.MemoBrain
 * Node:     const MemoBrain = require('./memo-brain.js')
 *
 * API
 * ---
 * tokenize(text) -> string[]                         (lowercase, stopwords removed, light stemming)
 * expandTokens(tokens) -> [{token, weight}]          (synonym expansion; originals weight 1)
 * rankMemory(query, docs, limit=5)
 *   docs: [{id, title, text, ts}] -> [{id, title, text, ts, score, snippet}]
 *   TF-IDF cosine, title terms weighted x2, synonyms at lower weight.
 *   Only score > 0 results, best first, ties broken by newer ts.
 * redactSecrets(text) -> string                      (keys/passwords/OTP/tokens -> [redacted])
 * containsSecret(text) -> boolean
 * extractMemoryCandidates(text)
 *   -> [{text, kind: 'name'|'preference'|'project'|'decision', confidence, needsApproval: true}]
 *   Secret-bearing sentences are never extracted.
 * packContext({system, memory, chats, query, budgetChars})
 *   memory: docs/strings, chats: [{role, text|content, ts}]/strings
 *   -> {text, charsUsed, budgetChars, truncated, includedMemory, includedChats, omitted}
 *   Relevance-ranked (query), de-duplicated, text.length <= budgetChars,
 *   truncation marked with "[truncated …]".
 * planTask(prompt)
 *   -> {kind: 'build'|'browse'|'code'|'chat'|'connector'|'file',
 *       needsApproval, steps: [{id, label, tool, status, needsApproval, approvalReason?}]}
 *   send/post/buy/delete/push steps get needsApproval: true.
 * TASK_TRANSITIONS, canTransition(from, to)
 * transitionStep(step, toStatusOrEvent) -> new step (immutable; throws on illegal move)
 *   events: ready|start|approve|wait_approval|block|unblock|complete|fail|retry|cancel|skip
 * progressSummary(stepsOrPlan)
 *   -> {total, done, running, pending, blocked, failed, waitingApproval, percent, label}
 */
(function (root) {
  'use strict';

  /* ---------------- 1. Tokenizer + synonyms + TF-IDF search ---------------- */

  var STOPWORDS = {};
  ('a an the and or but if then else when while of at by for with about into through after over ' +
   'between out against during without before under around among to from in on is are was were be ' +
   'been being have has had do does did i you he she it we they me him her us them my your his its ' +
   'our their this that these those am as so than too very can will just should now what which who ' +
   'whom how all any both each few more most other some such no nor not only own same don shouldnt ' +
   'please tell show give get make want need know')
    .split(' ').forEach(function (w) { STOPWORDS[w] = true; });

  // Small, hand-kept synonym map. Keys and values are stemmed forms.
  var SYNONYMS = {
    buy: ['purchase', 'order', 'shop'],
    purchase: ['buy', 'order'],
    cheap: ['free', 'budget', 'affordable'],
    free: ['cheap', 'no-cost'],
    price: ['cost', 'fare', 'rate'],
    cost: ['price', 'fare'],
    flight: ['airline', 'ticket', 'fare', 'travel'],
    ticket: ['flight', 'booking'],
    travel: ['trip', 'flight', 'tour'],
    trip: ['travel', 'tour'],
    hotel: ['stay', 'room', 'accommodation'],
    cake: ['bakery', 'bake', 'pastry'],
    bakery: ['cake', 'bake'],
    website: ['site', 'web', 'page'],
    site: ['website', 'web'],
    app: ['application', 'tool'],
    build: ['create', 'make', 'develop'],
    create: ['build', 'make'],
    fix: ['repair', 'debug', 'solve'],
    bug: ['error', 'issue', 'problem'],
    error: ['bug', 'issue'],
    email: ['mail', 'gmail', 'inbox'],
    mail: ['email', 'inbox'],
    message: ['chat', 'text', 'whatsapp'],
    chat: ['message', 'conversation'],
    photo: ['image', 'picture'],
    image: ['photo', 'picture'],
    video: ['clip', 'reel'],
    job: ['work', 'career'],
    work: ['job', 'project'],
    money: ['payment', 'pay', 'price'],
    pay: ['payment', 'buy'],
    reminder: ['remind', 'alert'],
    birthday: ['bday'],
    recipe: ['cook', 'bake', 'ingredient'],
    phone: ['mobile', 'iphone'],
    mobile: ['phone'],
    fast: ['quick', 'speed'],
    quick: ['fast'],
    like: ['love', 'prefer', 'favourite', 'favorite'],
    prefer: ['like', 'favourite', 'favorite']
  };

  function stem(word) {
    var w = word;
    var strippedVerb = false;
    if (w.length > 5 && /ies$/.test(w)) w = w.slice(0, -3) + 'y';
    else if (w.length > 5 && /ing$/.test(w)) { w = w.slice(0, -3); strippedVerb = true; }
    else if (w.length > 4 && /ed$/.test(w)) { w = w.slice(0, -2); strippedVerb = true; }
    else if (w.length > 4 && /(?:s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) w = w.slice(0, -1);
    if (strippedVerb) {
      // undo doubled final consonant (runn -> run) …
      if (w.length > 3 && w[w.length - 1] === w[w.length - 2] && /[bcdfghjklmnpqrtvwz]/.test(w[w.length - 1])) {
        w = w.slice(0, -1);
      // … or restore a silent e (bak -> bake, mak -> make; but read stays read)
      } else if (/[^aeiou][aeiou][^aeiouwxy]$/.test(w)) {
        w = w + 'e';
      }
    }
    return w;
  }

  function tokenize(text) {
    if (text == null) return [];
    var raw = String(text).toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var w = raw[i];
      if (!w || w.length < 2 || STOPWORDS[w]) continue;
      out.push(stem(w));
    }
    return out;
  }

  // [{token, weight}] — originals at 1, synonyms at 0.55, de-duplicated keeping max weight.
  function expandTokens(tokens) {
    var best = {};
    var order = [];
    function add(token, weight) {
      if (!token) return;
      if (!(token in best)) { best[token] = weight; order.push(token); }
      else if (weight > best[token]) best[token] = weight;
    }
    (tokens || []).forEach(function (t) {
      add(t, 1);
      (SYNONYMS[t] || []).forEach(function (s) { add(stem(s), 0.55); });
    });
    return order.map(function (t) { return { token: t, weight: best[t] }; });
  }

  function snippetFor(text, queryTokens, maxLen) {
    var s = String(text || '').replace(/\s+/g, ' ').trim();
    maxLen = maxLen || 160;
    if (s.length <= maxLen) return s;
    var lower = s.toLowerCase();
    var at = -1;
    for (var i = 0; i < queryTokens.length && at < 0; i++) at = lower.indexOf(queryTokens[i]);
    var start = at > 40 ? at - 40 : 0;
    var cut = s.slice(start, start + maxLen);
    return (start > 0 ? '…' : '') + cut + (start + maxLen < s.length ? '…' : '');
  }

  function rankMemory(query, docs, limit) {
    limit = (limit == null ? 5 : Math.max(0, limit | 0));
    if (!limit || !Array.isArray(docs) || !docs.length) return [];
    var qTokens = tokenize(query);
    if (!qTokens.length) return [];
    var qExpanded = expandTokens(qTokens);

    // Document term counts (title x2) + document frequency.
    var docTerms = docs.map(function (doc) {
      var counts = {};
      var total = 0;
      tokenize(doc && doc.text).forEach(function (t) { counts[t] = (counts[t] || 0) + 1; total++; });
      tokenize(doc && doc.title).forEach(function (t) { counts[t] = (counts[t] || 0) + 2; total += 2; });
      return { counts: counts, total: total };
    });
    var df = {};
    docTerms.forEach(function (d) {
      Object.keys(d.counts).forEach(function (t) { df[t] = (df[t] || 0) + 1; });
    });
    var N = docs.length;
    function idf(t) { return Math.log((N + 1) / ((df[t] || 0) + 1)) + 1; }

    // Query vector.
    var qVec = {}, qNorm2 = 0;
    qExpanded.forEach(function (e) {
      qVec[e.token] = e.weight * idf(e.token);
      qNorm2 += qVec[e.token] * qVec[e.token];
    });
    var qNorm = Math.sqrt(qNorm2) || 1;

    var results = [];
    docs.forEach(function (doc, i) {
      var d = docTerms[i];
      if (!d.total) return;
      var dot = 0, dNorm2 = 0;
      Object.keys(d.counts).forEach(function (t) {
        var w = (1 + Math.log(d.counts[t])) * idf(t);
        dNorm2 += w * w;
        if (qVec[t]) dot += qVec[t] * w;
      });
      if (dot <= 0) return;
      var score = dot / (qNorm * (Math.sqrt(dNorm2) || 1));
      results.push({
        id: doc.id != null ? doc.id : i,
        title: doc.title || '',
        text: doc.text || '',
        ts: doc.ts || 0,
        score: Math.round(score * 10000) / 10000,
        snippet: snippetFor(doc.text || doc.title, qTokens)
      });
    });

    results.sort(function (a, b) {
      return (b.score - a.score) || ((b.ts || 0) - (a.ts || 0));
    });
    return results.slice(0, limit);
  }

  /* ---------------- 2. Secret redaction + memory extraction ---------------- */

  // Order matters: labelled secrets first, then token-shaped strings.
  var SECRET_PATTERNS = [
    // "password is hunter2", "api key: abc…", "otp 123456", "pin = 4321"
    /\b(password|passwd|pwd|api[\s_-]?key|secret|token|otp|one[\s-]?time\s+(?:code|password)|verification\s+code|pin|cvv|private[\s_-]?key|access[\s_-]?key)\b\s*(?:is|:|=)?\s*["']?[^\s"']{3,}["']?/gi,
    /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/g,
    /\bsk-[A-Za-z0-9_-]{8,}\b/g,                       // OpenAI-style
    /\bgh[pousr]_[A-Za-z0-9]{16,}\b/g,                 // GitHub tokens
    /\bAKIA[0-9A-Z]{16}\b/g,                           // AWS access key id
    /\bxox[baprs]-[A-Za-z0-9-]{8,}\b/g,                // Slack
    /\bAIza[A-Za-z0-9_-]{16,}\b/g,                     // Google API key
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g, // JWT
    /\b(?:\d[ -]?){13,19}\b/g,                         // card-number shaped
    /\b[0-9a-fA-F]{32,}\b/g,                           // long hex secret/hash
    /\b(?=[A-Za-z0-9+/=_-]*\d)(?=[A-Za-z0-9+/=_-]*[A-Za-z])[A-Za-z0-9+/=_-]{32,}\b/g // long mixed token
  ];

  function redactSecrets(text) {
    var out = String(text == null ? '' : text);
    SECRET_PATTERNS.forEach(function (re) {
      re.lastIndex = 0;
      out = out.replace(re, function (m) {
        // Keep the label ("password is [redacted]") when there is one.
        var label = m.match(/^(password|passwd|pwd|api[\s_-]?key|secret|token|otp|one[\s-]?time\s+(?:code|password)|verification\s+code|pin|cvv|private[\s_-]?key|access[\s_-]?key)\b\s*(?:is|:|=)?\s*/i);
        return label ? label[0] + '[redacted]' : '[redacted]';
      });
    });
    return out;
  }

  function containsSecret(text) {
    var s = String(text == null ? '' : text);
    return SECRET_PATTERNS.some(function (re) { re.lastIndex = 0; return re.test(s); });
  }

  function cleanCandidate(s) {
    return String(s || '').replace(/\s+/g, ' ').replace(/^[\s,;:\-–—]+|[\s,;:]+$/g, '').trim();
  }

  // [regex, kind, confidence, formatter(match) -> candidate text]
  var EXTRACT_RULES = [
    [/\bmy name is\s+([A-Za-z][A-Za-z .'-]{1,40})/i, 'name', 0.95,
      function (m) { return 'Name: ' + cleanCandidate(m[1]); }],
    [/\bcall me\s+([A-Za-z][A-Za-z .'-]{1,40})/i, 'name', 0.9,
      function (m) { return 'Prefers to be called: ' + cleanCandidate(m[1]); }],
    [/\bi(?:'m| am)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b(?!\s+(?:building|working|making|going|trying|looking|using|planning|a\b|an\b|the\b|not\b|so\b|very\b|really\b|just\b|also\b|here\b|back\b|done\b|ready\b|happy\b|sad\b|tired\b|busy\b|free\b|fine\b|good\b|okay\b|ok\b))/, 'name', 0.65,
      function (m) { return 'Name: ' + cleanCandidate(m[1]); }],

    [/\bi\s+(?:really\s+|also\s+)?(like|love|prefer|enjoy|hate|dislike|favou?rite is)\s+(.{3,90})/i, 'preference', 0.85,
      function (m) { return 'Preference: ' + m[1].toLowerCase() + ' ' + cleanCandidate(m[2]); }],
    [/\bi\s+(?:don'?t|do not|never)\s+(?:like|want|use)\s+(.{3,90})/i, 'preference', 0.85,
      function (m) { return 'Preference: does not like/want ' + cleanCandidate(m[1]); }],
    [/\bmy favou?rite\s+(\w+(?:\s+\w+)?)\s+is\s+(.{2,60})/i, 'preference', 0.9,
      function (m) { return 'Favourite ' + cleanCandidate(m[1]) + ': ' + cleanCandidate(m[2]); }],
    [/\bi\s+always\s+(.{3,90})/i, 'preference', 0.7,
      function (m) { return 'Habit/preference: always ' + cleanCandidate(m[1]); }],

    [/\bi(?:'m| am)\s+(?:building|working on|making|developing|creating)\s+(.{3,90})/i, 'project', 0.9,
      function (m) { return 'Project: ' + cleanCandidate(m[1]); }],
    [/\bmy\s+(?:project|app|website|site|business|startup)\s+(?:is|called|named)\s+(.{2,90})/i, 'project', 0.9,
      function (m) { return 'Project: ' + cleanCandidate(m[1]); }],
    [/\bi\s+work\s+(?:at|for|as)\s+(.{3,90})/i, 'project', 0.75,
      function (m) { return 'Work: ' + cleanCandidate(m[1]); }],

    [/\b(?:i|we)\s+(?:have\s+)?decided\s+(?:to\s+|that\s+)?(.{3,110})/i, 'decision', 0.92,
      function (m) { return 'Decision: ' + cleanCandidate(m[1]); }],
    [/\bdecision\s*:\s*(.{3,110})/i, 'decision', 0.9,
      function (m) { return 'Decision: ' + cleanCandidate(m[1]); }],
    [/\bi(?:'ll| will)\s+(?:use|go with|switch to|keep|stop|start)\s+(.{2,90})/i, 'decision', 0.72,
      function (m) { return 'Decision: will ' + cleanCandidate(m[0].replace(/^\s*i(?:'ll| will)\s+/i, '')); }],
    [/\bremember\s+(?:that\s+)?(.{3,110})/i, 'decision', 0.8,
      function (m) { return 'Remember: ' + cleanCandidate(m[1]); }]
  ];

  function extractMemoryCandidates(text) {
    if (!text) return [];
    var sentences = String(text).split(/(?<=[.!?\n])\s+|\n+/);
    var out = [];
    var seen = {};
    sentences.forEach(function (sentence) {
      var s = sentence.trim();
      if (s.length < 4) return;
      if (containsSecret(s)) return; // never extract from a secret-bearing sentence
      EXTRACT_RULES.forEach(function (rule) {
        var m = s.match(rule[0]);
        if (!m) return;
        var candidate = cleanCandidate(rule[3](m)).replace(/[.!?]+$/, '');
        if (candidate.length < 4 || containsSecret(candidate)) return;
        // Trim trailing filler clauses the regex may have swallowed.
        candidate = candidate.replace(/\s+(?:because|so that|and then|but please)\b.*$/i, '');
        var key = rule[1] + '|' + candidate.toLowerCase();
        if (seen[key]) return;
        seen[key] = true;
        out.push({
          text: candidate,
          kind: rule[1],
          confidence: rule[2],
          needsApproval: true
        });
      });
    });
    out.sort(function (a, b) { return b.confidence - a.confidence; });
    return out;
  }

  /* ---------------- 3. Context packing ---------------- */

  function normKey(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function truncateTo(s, maxChars) {
    if (s.length <= maxChars) return { text: s, truncated: false };
    var marker = ' [truncated ' + (s.length - maxChars) + ' chars]';
    if (maxChars <= marker.length + 1) return { text: s.slice(0, Math.max(0, maxChars)), truncated: true };
    return { text: s.slice(0, maxChars - marker.length) + marker, truncated: true };
  }

  function packContext(opts) {
    opts = opts || {};
    var budget = Math.max(0, (opts.budgetChars == null ? 4000 : opts.budgetChars) | 0);
    var system = opts.system ? redactSecrets(String(opts.system)).trim() : '';
    var memory = Array.isArray(opts.memory) ? opts.memory : [];
    var chats = Array.isArray(opts.chats) ? opts.chats : [];
    var query = opts.query || '';

    var seen = {};
    var omitted = 0;
    var truncatedAny = false;

    // Normalise memory to docs, drop dupes/empties, rank by relevance then recency.
    var memDocs = [];
    memory.forEach(function (m, i) {
      var doc = typeof m === 'string'
        ? { id: 'mem-' + i, title: '', text: m, ts: 0 }
        : { id: m.id != null ? m.id : 'mem-' + i, title: m.title || '', text: m.text || m.content || '', ts: m.ts || 0 };
      doc.text = redactSecrets(String(doc.text)).trim();
      if (!doc.text) return;
      var key = normKey((doc.title ? doc.title + ' ' : '') + doc.text);
      if (seen[key]) { omitted++; return; }
      seen[key] = true;
      memDocs.push(doc);
    });
    var rankedMem;
    if (query && tokenize(query).length) {
      var hits = rankMemory(query, memDocs, memDocs.length);
      var hitIds = {};
      hits.forEach(function (h) { hitIds[h.id] = true; });
      var rest = memDocs.filter(function (d) { return !hitIds[d.id]; })
        .sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      rankedMem = hits.map(function (h) {
        return memDocs.filter(function (d) { return d.id === h.id; })[0];
      }).concat(rest);
    } else {
      rankedMem = memDocs.slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    }

    // Normalise chats, drop dupes (against memory too), newest+relevant first for
    // selection; selected chats are emitted oldest-first to keep conversation order.
    var chatItems = [];
    chats.forEach(function (c, i) {
      var item = typeof c === 'string'
        ? { role: 'user', text: c, ts: i }
        : { role: c.role || 'user', text: c.text || c.content || '', ts: c.ts != null ? c.ts : i };
      item.text = redactSecrets(String(item.text)).trim();
      if (!item.text) return;
      var key = normKey(item.text);
      if (seen[key]) { omitted++; return; }
      seen[key] = true;
      item._idx = i;
      chatItems.push(item);
    });
    var qSet = {};
    expandTokens(tokenize(query)).forEach(function (e) { qSet[e.token] = e.weight; });
    chatItems.forEach(function (item) {
      var score = 0;
      tokenize(item.text).forEach(function (t) { if (qSet[t]) score += qSet[t]; });
      item._score = score;
    });
    var chatByPriority = chatItems.slice().sort(function (a, b) {
      return (b._score - a._score) || (b._idx - a._idx);
    });

    // Assemble within budget: system first, then memory (60% of the rest),
    // then chats, then backfill any leftover with remaining memory/chats.
    var parts = [];
    var used = 0;
    function room() { return budget - used; }
    function pushPart(s) {
      var add = (parts.length ? 2 : 0) + s.length; // "\n\n" separator
      if (add > room()) return false;
      parts.push(s); used += add; return true;
    }

    if (system && budget > 0) {
      var sysBlock = '[SYSTEM]\n' + system;
      if (sysBlock.length > budget) {
        var t = truncateTo(sysBlock, budget);
        sysBlock = t.text; truncatedAny = truncatedAny || t.truncated;
      }
      pushPart(sysBlock);
    }

    var includedMemory = [];
    var includedChats = [];
    var memHeader = '[MEMORY]';
    var chatHeader = '[CHAT]';
    var memLines = [];
    var memUsed = 0;
    var afterSystem = room();
    var memBudget = Math.floor(afterSystem * 0.6);

    function tryMemory(doc, cap) {
      var line = '- ' + (doc.title ? doc.title + ': ' : '') + doc.text;
      var cost = line.length + 1; // newline
      var headerCost = memLines.length ? 0 : memHeader.length + 1 + (parts.length ? 2 : 0);
      if (memUsed + headerCost + cost > cap) {
        // Fit a truncated version if there is meaningful room.
        var avail = cap - memUsed - headerCost - 1;
        if (avail >= 60) {
          var tr = truncateTo(line, avail);
          memLines.push(tr.text); memUsed += headerCost + tr.text.length + 1;
          truncatedAny = true; includedMemory.push(doc.id);
          return true;
        }
        return false;
      }
      memLines.push(line); memUsed += headerCost + cost;
      includedMemory.push(doc.id);
      return true;
    }

    var memQueue = rankedMem.slice();
    var deferredMem = [];
    memQueue.forEach(function (doc) { if (!tryMemory(doc, memBudget)) deferredMem.push(doc); });

    // Chats get everything memory did not use (within the post-system budget).
    var chatLinesByIdx = {};
    var chatUsed = 0;
    var chatCap = afterSystem - memUsed;
    var deferredChats = [];
    chatByPriority.forEach(function (item) {
      var line = item.role + ': ' + item.text;
      var cost = line.length + 1;
      var headerCost = Object.keys(chatLinesByIdx).length ? 0 : chatHeader.length + 1 + (parts.length || memLines.length ? 2 : 0);
      if (chatUsed + headerCost + cost <= chatCap) {
        chatLinesByIdx[item._idx] = line;
        chatUsed += headerCost + cost;
        includedChats.push(item._idx);
      } else {
        var avail = chatCap - chatUsed - headerCost - 1;
        if (avail >= 60 && !Object.keys(chatLinesByIdx).length) {
          var tr = truncateTo(line, avail);
          chatLinesByIdx[item._idx] = tr.text;
          chatUsed += headerCost + tr.text.length + 1;
          truncatedAny = true;
          includedChats.push(item._idx);
        } else deferredChats.push(item);
      }
    });

    // Backfill leftover with deferred memory, then deferred chats.
    var leftover = afterSystem - memUsed - chatUsed;
    if (leftover > 0) {
      var stillDeferred = [];
      deferredMem.forEach(function (doc) {
        if (!tryMemory(doc, memUsed + leftover)) stillDeferred.push(doc);
        leftover = afterSystem - memUsed - chatUsed;
      });
      deferredMem = stillDeferred;
    }
    if (leftover > 0) {
      var stillChats = [];
      deferredChats.forEach(function (item) {
        var line = item.role + ': ' + item.text;
        var headerCost = Object.keys(chatLinesByIdx).length ? 0 : chatHeader.length + 1 + (parts.length || memLines.length ? 2 : 0);
        if (line.length + 1 + headerCost <= leftover) {
          chatLinesByIdx[item._idx] = line;
          chatUsed += headerCost + line.length + 1;
          leftover = afterSystem - memUsed - chatUsed;
          includedChats.push(item._idx);
        } else stillChats.push(item);
      });
      deferredChats = stillChats;
    }
    omitted += deferredMem.length + deferredChats.length;
    if (deferredMem.length || deferredChats.length) truncatedAny = true;

    if (memLines.length) pushPart(memHeader + '\n' + memLines.join('\n'));
    var chatIdxSorted = Object.keys(chatLinesByIdx).map(Number).sort(function (a, b) { return a - b; });
    if (chatIdxSorted.length) {
      pushPart(chatHeader + '\n' + chatIdxSorted.map(function (i) { return chatLinesByIdx[i]; }).join('\n'));
    }
    includedChats.sort(function (a, b) { return a - b; });

    var text = parts.join('\n\n');
    if (text.length > budget) { // final safety net; accounting above should prevent this
      var ft = truncateTo(text, budget);
      text = ft.text; truncatedAny = true;
    }
    return {
      text: text,
      charsUsed: text.length,
      budgetChars: budget,
      truncated: truncatedAny,
      includedMemory: includedMemory,
      includedChats: includedChats,
      omitted: omitted
    };
  }

  /* ---------------- 4. Agent planner ---------------- */

  var APPROVAL_ACTIONS = [
    { re: /\b(send|email|message|reply|forward)\b/i, action: 'send' },
    { re: /\b(post|publish|share|upload)\b/i, action: 'post' },
    { re: /\b(buy|purchase|order|pay|checkout|book)\b/i, action: 'buy' },
    { re: /\b(delete|remove|trash|erase|unsubscribe)\b/i, action: 'delete' },
    { re: /\b(push|deploy|merge|commit)\b/i, action: 'push' }
  ];

  function approvalFor(text) {
    for (var i = 0; i < APPROVAL_ACTIONS.length; i++) {
      if (APPROVAL_ACTIONS[i].re.test(text)) return APPROVAL_ACTIONS[i].action;
    }
    return null;
  }

  function classify(prompt) {
    var p = ' ' + String(prompt || '').toLowerCase() + ' ';
    var scores = { build: 0, browse: 0, code: 0, chat: 0, connector: 0, file: 0 };
    function hit(kind, re, w) { if (re.test(p)) scores[kind] += (w || 1); }

    hit('connector', /\b(gmail|email|inbox|calendar|whatsapp|instagram|github|drive|spotify|send|reply to|message)\b/, 2);
    hit('file', /\b(file|pdf|document|doc|spreadsheet|excel|csv|image|photo|download|upload|attachment)\b/, 2);
    hit('browse', /\b(search|google|browse|website|web|online|latest|news|price of|check online|look up|find out)\b/, 2);
    hit('code', /\b(code|bug|debug|function|script|error|fix the|refactor|api|repo|repository|javascript|python|html|css)\b/, 2);
    hit('build', /\b(build|create|make|design|develop|app|website|page|tool|dashboard|game)\b/, 1);
    // A "build a website/app" ask is a build, not a browse, despite "website".
    if (/\b(build|create|make|design|develop)\b[^.]*\b(website|app|page|tool|dashboard|game|site)\b/.test(p)) scores.build += 3;
    if (/\b(fix|debug|refactor)\b[^.]*\b(code|bug|error|function|script|app|website)\b/.test(p)) scores.code += 2;
    if (/\b(send|reply|post|publish|delete|push|buy|order|book)\b/.test(p) && scores.connector === 0 && scores.file === 0) {
      scores.connector += 1; // outward action with no named surface still needs a connector-ish plan
    }

    var best = 'chat', bestScore = 0;
    ['build', 'code', 'connector', 'file', 'browse'].forEach(function (kind) {
      if (scores[kind] > bestScore) { best = kind; bestScore = scores[kind]; }
    });
    return bestScore > 0 ? best : 'chat';
  }

  var PLAN_TEMPLATES = {
    build: [
      ['Understand the request and note constraints (free/browser, no payment)', 'chat'],
      ['Plan the smallest useful version', 'chat'],
      ['Build it', 'code'],
      ['Test it and fix what fails', 'code'],
      ['Show the result and what is still pending', 'chat']
    ],
    browse: [
      ['Search the web for current sources', 'browser'],
      ['Open the best sources and verify facts', 'browser'],
      ['Compare options and note prices/dates with sources', 'chat'],
      ['Summarise with links', 'chat']
    ],
    code: [
      ['Read the relevant code first', 'file'],
      ['Make the smallest correct change', 'code'],
      ['Run tests / verify the fix', 'code'],
      ['Report what changed', 'chat']
    ],
    connector: [
      ['Check the connected account is available', 'connector'],
      ['Fetch the needed data', 'connector'],
      ['Prepare the action and show it for approval', 'chat'],
      ['Carry out the approved action', 'connector'],
      ['Confirm the result', 'chat']
    ],
    file: [
      ['Locate the file(s)', 'file'],
      ['Read and extract what is needed', 'file'],
      ['Process / create the output file', 'file'],
      ['Deliver the file with a short summary', 'chat']
    ],
    chat: [
      ['Answer directly', 'chat']
    ]
  };

  function planTask(prompt) {
    var text = String(prompt || '').trim();
    var kind = classify(text);
    var action = approvalFor(text);
    var steps = PLAN_TEMPLATES[kind].map(function (tpl, i) {
      return {
        id: 'step-' + (i + 1),
        label: tpl[0],
        tool: tpl[1],
        status: i === 0 ? 'ready' : 'pending',
        needsApproval: false
      };
    });

    if (action) {
      // Attach approval to the step that performs the outward action:
      // the connector/file/code action step if present, else append one.
      var target = null;
      for (var i = steps.length - 1; i >= 0; i--) {
        if (['connector', 'code', 'file', 'browser'].indexOf(steps[i].tool) >= 0 &&
            /carry out|build|change|process|create|open|verify/i.test(steps[i].label)) { target = steps[i]; break; }
      }
      if (!target) {
        target = {
          id: 'step-' + (steps.length + 1),
          label: 'Carry out the ' + action + ' action',
          tool: kind === 'chat' ? 'connector' : steps[steps.length - 1].tool,
          status: 'pending',
          needsApproval: false
        };
        steps.push(target);
      }
      target.needsApproval = true;
      target.approvalReason = 'Outward action (' + action + ') needs approval before it runs';
      target.label += ' (' + action + ' — approval required)';
    }

    return {
      kind: kind,
      needsApproval: steps.some(function (s) { return s.needsApproval; }),
      steps: steps
    };
  }

  /* ---------------- 5. Task state machine + progress ---------------- */

  var TASK_TRANSITIONS = {
    pending: ['ready', 'running', 'waiting_approval', 'blocked', 'skipped', 'cancelled'],
    ready: ['running', 'waiting_approval', 'blocked', 'pending', 'skipped', 'cancelled'],
    running: ['done', 'failed', 'blocked', 'waiting_approval', 'cancelled'],
    waiting_approval: ['ready', 'running', 'blocked', 'cancelled'],
    blocked: ['ready', 'pending', 'failed', 'cancelled'],
    failed: ['pending', 'ready', 'cancelled'],
    done: [],
    skipped: [],
    cancelled: []
  };

  var TASK_EVENTS = {
    ready: 'ready', start: 'running', run: 'running', approve: 'ready',
    wait_approval: 'waiting_approval', block: 'blocked', unblock: 'ready',
    complete: 'done', done: 'done', fail: 'failed', retry: 'pending',
    cancel: 'cancelled', skip: 'skipped', reset: 'pending'
  };

  function canTransition(from, to) {
    var target = TASK_EVENTS[to] && !TASK_TRANSITIONS[to] ? TASK_EVENTS[to] : to;
    return (TASK_TRANSITIONS[from] || []).indexOf(target) >= 0;
  }

  function transitionStep(step, toOrEvent) {
    if (!step || typeof step !== 'object') throw new Error('transitionStep: step object required');
    var from = step.status || 'pending';
    var to = TASK_TRANSITIONS[toOrEvent] ? toOrEvent : TASK_EVENTS[toOrEvent];
    if (!to) throw new Error('transitionStep: unknown status/event "' + toOrEvent + '"');
    if (from === to) return Object.assign({}, step);
    if (!canTransition(from, to)) {
      throw new Error('transitionStep: illegal transition ' + from + ' -> ' + to);
    }
    // Approving a gated step clears the gate.
    var next = Object.assign({}, step, { status: to });
    if (from === 'waiting_approval' && (to === 'ready' || to === 'running')) next.needsApproval = false;
    return next;
  }

  function progressSummary(stepsOrPlan) {
    var steps = Array.isArray(stepsOrPlan)
      ? stepsOrPlan
      : (stepsOrPlan && Array.isArray(stepsOrPlan.steps) ? stepsOrPlan.steps : []);
    var counts = { total: steps.length, done: 0, running: 0, pending: 0, blocked: 0, failed: 0, waitingApproval: 0, skipped: 0, cancelled: 0 };
    steps.forEach(function (s) {
      var st = (s && s.status) || 'pending';
      if (st === 'done') counts.done++;
      else if (st === 'running') counts.running++;
      else if (st === 'blocked') counts.blocked++;
      else if (st === 'failed') counts.failed++;
      else if (st === 'waiting_approval') counts.waitingApproval++;
      else if (st === 'skipped') counts.skipped++;
      else if (st === 'cancelled') counts.cancelled++;
      else counts.pending++; // pending + ready
    });
    var finished = counts.done + counts.skipped + counts.cancelled;
    counts.percent = counts.total ? Math.round((finished / counts.total) * 100) : 100;
    counts.label = counts.total === 0
      ? 'No steps'
      : counts.done + '/' + counts.total + ' done (' + counts.percent + '%)' +
        (counts.running ? ', ' + counts.running + ' running' : '') +
        (counts.waitingApproval ? ', ' + counts.waitingApproval + ' waiting approval' : '') +
        (counts.blocked ? ', ' + counts.blocked + ' blocked' : '') +
        (counts.failed ? ', ' + counts.failed + ' failed' : '');
    return counts;
  }

  var MemoBrain = {
    version: '65.0.0',
    tokenize: tokenize,
    expandTokens: expandTokens,
    SYNONYMS: SYNONYMS,
    rankMemory: rankMemory,
    redactSecrets: redactSecrets,
    containsSecret: containsSecret,
    extractMemoryCandidates: extractMemoryCandidates,
    packContext: packContext,
    classifyTask: classify,
    planTask: planTask,
    TASK_TRANSITIONS: TASK_TRANSITIONS,
    canTransition: canTransition,
    transitionStep: transitionStep,
    progressSummary: progressSummary
  };

  root.MemoBrain = MemoBrain;
  if (typeof module !== 'undefined' && module.exports) module.exports = MemoBrain;
})(typeof window !== 'undefined' ? window : globalThis);
