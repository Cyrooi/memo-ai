/* Memo Ai v82 plugin pack — safe adaptations, free + mobile, no login scraping.
   XKit-style: read public X post links (FxEmbed), live topic chatter.
   Agent-Reach-style: one research pass across public GitHub/HN/Wikipedia/news.
   Active-Learning-style: methods saved on-device, recalled into later answers.
   Skill-Scout-style: GitHub skill search + vetting score, never auto-install. */
(function (root) {
  "use strict";
  const clean = (s) => String(s || "").trim().replace(/\s+/g, " ");
  const src = (title, url, snippet) => ({ title, url, domain: new URL(url).hostname, snippet: snippet || "", excerpt: snippet || "" });
  async function jget(url, signal, fetchFn, ms = 9000) {
    const f = fetchFn || root.fetch;
    const c = new AbortController();
    const timer = setTimeout(() => c.abort(), ms);
    const onAbort = () => c.abort();
    signal?.addEventListener?.("abort", onAbort, { once: true });
    try {
      const r = await f(url, { signal: c.signal, headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(timer); signal?.removeEventListener?.("abort", onAbort); }
  }
  const X_RE = /https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]+)\/status\/(\d+)/i;

  function detect(text) {
    const t = clean(text), l = t.toLowerCase();
    const x = t.match(X_RE);
    if (x && (t.replace(X_RE,"").trim().length < 24 || /^(read|open|show|what does|check)\b/i.test(t))) return { kind: "social-read", query: x[2], handle: x[1] };
    let m = t.match(/^\/?(?:social|xkit):\s*(.+)$/i) || t.match(/^(?:what(?:'s| is)?\s+(?:trending|people saying|happening)\s+(?:on\s+)?(?:x|twitter)(?:\s+about)?|trending\s+on\s+(?:x|twitter)(?:\s+about)?|live\s+social(?:\s+about)?)[:\s]+(.+)$/i);
    if (m) return { kind: "social", query: clean(m[1].replace(/\?$/, "")) };
    m = t.match(/^\/?(?:reach|agent-reach):\s*(.+)$/i) || t.match(/^(?:research\s+across\s+(?:platforms|the\s+internet|web)|multi-platform\s+research(?:\s+on)?)[:\s]+(.+)$/i);
    if (m) return { kind: "reach", query: clean(m[1].replace(/\?$/, "")) };
    m = t.match(/^\/?(?:scout|skill-scout):\s*(.+)$/i) || t.match(/^(?:find|search)\s+(?:a\s+)?(?:vetted\s+)?(?:skill|plugin)s?\s+(?:for\s+)?(.+)$/i);
    if (m) return { kind: "scout", query: clean(m[1].replace(/\?$/, "")) };
    m = t.match(/^\/?learn:\s*(.+)$/i) || t.match(/^(?:learn\s+this|remember\s+(?:this\s+)?method|save\s+(?:this\s+)?method)[:\s]+(.+)$/i);
    if (m) return { kind: "learn-save", query: clean(m[1]) };
    if (/^\/?(?:methods|lessons|my\s+methods|what\s+have\s+you\s+learned)\??$/i.test(t)) return { kind: "learn-list", query: "" };
    m = t.match(/^(?:forget|delete)\s+(?:method|lesson)\s+(\d+)$/i);
    if (m) return { kind: "learn-forget", query: m[1] };
    m = t.match(/^\/?(?:youtube|yt)(?:\s+(?:ai|tech|saved|batch|list))?(?:[:\s]+(.+))?$/i) || t.match(/^(?:search\s+)?(?:my\s+)?youtube\s+(?:ai|tech|saved)(?:\s+for)?[:\s]*(.*)$/i);
    if (m) return { kind: "youtube-batch", query: clean(m[1] || "") };
    if (/^\/?plugins?\??$/i.test(t)) return { kind: "plugins-help", query: "" };
    // v174 saved-tools sweep (2027-01-02): 7 verified free items, working locally.
    if (/^\/?(?:free[- ]?for[- ]?dev|free\s+(?:tier|hosting|tools?)\s+(?:list|reference|check)?)\??$/i.test(t) || /\bfree[- ]for[- ]dev\b/i.test(t)) return { kind: "free-for-dev", query: "" };
    if (/\bopencode\b/i.test(t) || /^\/?(?:coding\s+fallback|nvidia\s+fallback)\??$/i.test(t)) return { kind: "opencode-fallback", query: "" };
    if (/\b(?:gitdiagram|gitingest)\b/i.test(t) || /\brepo\s+(?:diagram|ingest|understand|map)\b/i.test(t)) { const u = t.match(/https?:\/\/github\.com\/[\w.-]+\/[\w.-]+/i); return { kind: "repo-tools", query: u ? u[0] : "" }; }
    m = t.match(/^\/?(?:markitdown|to\s+markdown|convert\s+to\s+markdown)[:\s]+([\s\S]+)$/i);
    if (m) return { kind: "markitdown", query: m[1] };
    if (/^\/?markitdown\??$/i.test(t)) return { kind: "markitdown-help", query: "" };
    if (/\b(?:legal|launch)\s+checklist\b/i.test(t) || /^\/?legal\??$/i.test(t)) return { kind: "legal-checklist", query: "" };
    if (/\bhick'?s?\s+law\b/i.test(t) || /^\/?(?:ux\s+rules|design\s+rules)\??$/i.test(t)) return { kind: "hick-law", query: "" };
    if (/\b(?:login|pairing|auth)\s+rate[- ]?limit/i.test(t) || /^\/?rate[- ]?limit(?:ing)?\??$/i.test(t)) return { kind: "login-rate-limit", query: "" };
    return null;
  }

  // ---- Active learning: on-device method library ----
  const KEY = "memo-ai:v82:methods";
  function store(opts) { return opts?.storage || root.localStorage; }
  function methods(opts) {
    try { const v = JSON.parse(store(opts)?.getItem(KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => x && x.text) : []; }
    catch { return []; }
  }
  function saveMethods(list, opts) { try { store(opts)?.setItem(KEY, JSON.stringify(list.slice(0, 60))); } catch {} }
  function learnSave(text, opts) {
    const secret = /\b(api[_ -]?key|password|otp|token|secret)\b/i.test(text);
    if (secret) return { content: "⚠️ I won't save secrets as a method. Save the steps without the key/password.", provider: "Memo Learn · on this device", sources: [] };
    const list = methods(opts);
    if (list.some((x) => x.text.toLowerCase() === text.toLowerCase()))
      return { content: `Already learned ✅\n\n“${text}”`, provider: "Memo Learn · on this device", sources: [] };
    list.unshift({ text: text.slice(0, 400), uses: 0, at: Date.now() });
    saveMethods(list, opts);
    return { content: `Learned ✅ Method ${1} saved on this phone:\n\n“${text}”\n\nI'll recall it in matching answers. Say **my methods** to see all, **forget method 1** to remove.`, provider: "Memo Learn · on this device", sources: [] };
  }
  function learnList(opts) {
    const list = methods(opts);
    if (!list.length) return { content: "No methods learned yet.\n\nTeach me one: **learn: always check airport code before fare search**", provider: "Memo Learn · on this device", sources: [] };
    return { content: "**My learned methods** (on this phone)\n\n" + list.map((x, i) => `${i + 1}. ${x.text}${x.uses ? ` · used ${x.uses}×` : ""}`).join("\n"), provider: "Memo Learn · on this device", sources: [] };
  }
  function learnForget(n, opts) {
    const list = methods(opts), i = Number(n) - 1;
    if (!list[i]) return { content: `No method ${n}. Say **my methods** to see the list.`, provider: "Memo Learn · on this device", sources: [] };
    const [gone] = list.splice(i, 1); saveMethods(list, opts);
    return { content: `Forgot method ${n}: “${gone.text}”`, provider: "Memo Learn · on this device", sources: [] };
  }
  // Recall matching methods for prompt injection; bumps use count.
  function recall(text, opts) {
    const words = new Set(clean(text).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3));
    if (!words.size) return "";
    const list = methods(opts);
    const hits = list.map((x) => ({ x, score: x.text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => words.has(w)).length }))
      .filter((h) => h.score >= 2).sort((a, b) => b.score - a.score).slice(0, 3);
    if (!hits.length) return "";
    hits.forEach((h) => { h.x.uses = (h.x.uses || 0) + 1; });
    saveMethods(list, opts);
    return "Learned methods from the user (follow these):\n" + hits.map((h) => `- ${h.x.text}`).join("\n");
  }

  // ---- XKit-style live social (public, no login) ----
  async function socialRead(id, signal, f) {
    const d = await jget("https://api.fxtwitter.com/status/" + encodeURIComponent(id), signal, f);
    const tw = d.tweet; if (!tw) throw new Error("post not found");
    const stats = [tw.likes != null ? `❤️ ${Number(tw.likes).toLocaleString("en-IN")}` : "", tw.retweets != null ? `🔁 ${Number(tw.retweets).toLocaleString("en-IN")}` : "", tw.replies != null ? `💬 ${Number(tw.replies).toLocaleString("en-IN")}` : ""].filter(Boolean).join(" · ");
    return {
      content: `**@${tw.author?.screen_name || ""}**${tw.author?.name ? ` (${tw.author.name})` : ""} on X [1]\n\n${tw.text || ""}${stats ? `\n\n${stats}` : ""}`,
      provider: "Memo Social · live X post",
      sources: [src("X post by @" + (tw.author?.screen_name || ""), tw.url || ("https://x.com/i/status/" + id), (tw.text || "").slice(0, 160))],
    };
  }
  async function socialTopic(q, signal, f) {
    const [news, hn] = await Promise.allSettled([
      jget("https://api.gdeltproject.org/api/v2/doc/doc?mode=ArtList&maxrecords=5&format=json&sort=DateDesc&query=" + encodeURIComponent(q), signal, f, 8000),
      jget("https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=4&query=" + encodeURIComponent(q), signal, f, 8000),
    ]);
    const items = [], sources = [];
    if (news.status === "fulfilled") for (const a of (news.value.articles || []).slice(0, 4)) { sources.push(src(a.title, a.url, a.domain || "")); items.push(`- **${a.title}** [${sources.length}]`); }
    if (hn.status === "fulfilled") for (const h of (hn.value.hits || []).slice(0, 3)) { if (!h.title) continue; sources.push(src(h.title, h.url || ("https://news.ycombinator.com/item?id=" + h.objectID), "Hacker News discussion")); items.push(`- 💬 ${h.title} [${sources.length}]`); }
    if (!items.length) throw new Error("no live chatter found");
    return { content: `**Live chatter — ${q}**\n\n${items.join("\n")}\n\nPublic sources only, no login. Paste any X post link and I'll read it fully.`, provider: "Memo Social · live", sources };
  }

  // ---- Agent-Reach-style multi-platform research (public channels) ----
  async function reach(q, signal, f) {
    const jobs = [
      jget("https://api.github.com/search/repositories?per_page=4&sort=stars&q=" + encodeURIComponent(q), signal, f),
      jget("https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=4&query=" + encodeURIComponent(q), signal, f),
      jget("https://en.wikipedia.org/w/api.php?action=opensearch&limit=3&namespace=0&format=json&origin=*&search=" + encodeURIComponent(q), signal, f),
      jget("https://api.gdeltproject.org/api/v2/doc/doc?mode=ArtList&maxrecords=4&format=json&sort=DateDesc&query=" + encodeURIComponent(q), signal, f, 8000),
    ];
    const [gh, hn, wiki, news] = await Promise.allSettled(jobs);
    const sections = [], sources = [];
    if (gh.status === "fulfilled" && gh.value.items?.length) {
      sections.push("**🐙 GitHub**\n" + gh.value.items.slice(0, 4).map((r) => { sources.push(src(r.full_name, r.html_url, r.description || "")); return `- **${r.full_name}** ⭐${Number(r.stargazers_count).toLocaleString("en-IN")} [${sources.length}]${r.description ? ` — ${String(r.description).slice(0, 90)}` : ""}`; }).join("\n"));
    }
    if (hn.status === "fulfilled" && hn.value.hits?.length) {
      sections.push("**💬 Hacker News**\n" + hn.value.hits.slice(0, 3).filter((h) => h.title).map((h) => { sources.push(src(h.title, h.url || ("https://news.ycombinator.com/item?id=" + h.objectID), "HN discussion")); return `- ${h.title} [${sources.length}]`; }).join("\n"));
    }
    if (wiki.status === "fulfilled" && Array.isArray(wiki.value) && wiki.value[1]?.length) {
      sections.push("**📚 Wikipedia**\n" + wiki.value[1].slice(0, 3).map((title, i) => { sources.push(src(title, wiki.value[3][i], wiki.value[2]?.[i] || "")); return `- **${title}** [${sources.length}]${wiki.value[2]?.[i] ? ` — ${String(wiki.value[2][i]).slice(0, 100)}` : ""}`; }).join("\n"));
    }
    if (news.status === "fulfilled" && news.value.articles?.length) {
      sections.push("**📰 News**\n" + news.value.articles.slice(0, 3).map((a) => { sources.push(src(a.title, a.url, a.domain || "")); return `- ${a.title} [${sources.length}]`; }).join("\n"));
    }
    if (!sections.length) throw new Error("all public channels busy");
    return { content: `**Research across platforms — ${q}**\n\n${sections.join("\n\n")}`, provider: "Memo Reach · multi-platform", sources };
  }

  // ---- Skill-Scout-style vetted skill search (never installs) ----
  const DANGER = /\b(curl\s*\|\s*sh|sudo|rm\s+-rf|cookie|password|token stealer|keylog|bypass|unlock premium|free followers)\b/i;
  function vetRepo(r, now = Date.now()) {
    let score = 0; const flags = [];
    const stars = r.stargazers_count || 0;
    score += stars >= 10000 ? 35 : stars >= 1000 ? 28 : stars >= 100 ? 20 : stars >= 10 ? 10 : 3;
    if (r.license?.spdx_id && r.license.spdx_id !== "NOASSERTION") score += 20; else flags.push("no clear licence");
    const ageDays = (now - Date.parse(r.pushed_at || 0)) / 864e5;
    if (ageDays < 90) score += 20; else if (ageDays < 365) score += 12; else flags.push("stale >1y");
    if (!r.archived) score += 10; else flags.push("archived");
    if (!r.fork) score += 5;
    if (r.description) score += 10; else flags.push("no description");
    if (DANGER.test(`${r.name} ${r.description || ""}`)) { score -= 45; flags.push("⚠️ risky wording"); }
    score = Math.max(0, Math.min(100, score));
    return { score, flags, verdict: score >= 70 ? "✅ good candidate" : score >= 45 ? "🟡 review first" : "⛔ skip" };
  }
  async function scout(q, signal, f) {
    const query = `${q} (topic:agent-skills OR topic:claude-skills OR topic:ai-agent)`;
    let d;
    try { d = await jget("https://api.github.com/search/repositories?per_page=8&sort=stars&q=" + encodeURIComponent(query), signal, f); }
    catch { d = await jget("https://api.github.com/search/repositories?per_page=8&sort=stars&q=" + encodeURIComponent(q + " skill"), signal, f); }
    const items = (d.items || []).slice(0, 6);
    if (!items.length) throw new Error("no skills found");
    const sources = [];
    const lines = items.map((r) => {
      const v = vetRepo(r);
      sources.push(src(r.full_name, r.html_url, r.description || ""));
      return `- **${r.full_name}** ⭐${Number(r.stargazers_count).toLocaleString("en-IN")} · vet **${v.score}/100** ${v.verdict} [${sources.length}]${v.flags.length ? `\n  flags: ${v.flags.join(", ")}` : ""}${r.description ? `\n  ${String(r.description).slice(0, 100)}` : ""}`;
    });
    return {
      content: `**Skill Scout — ${q}**\n\n${lines.join("\n")}\n\nI never install anything myself. Pick one and I'll check its files before you approve; pin the exact commit you vetted.`,
      provider: "Memo Scout · vetted skills", sources,
    };
  }


  // ---- YouTube AI/tech saved batch (82, saved 2027-01-01, searchable, no removal) ----
  const YT_BATCH = [
    {list:"Watch Later",count:2,items:["Antigravity 3D Shorts","Broken Phone Mini PC"],topics:["antigravity","3d","phone","mini pc","hardware"]},
    {list:"Saved Shorts",count:8,items:["Free AI","Claude apps/skills","AI agents","every AI model free"],topics:["free ai","claude","skills","agents","models","shorts"]},
    {list:"Liked",count:72,items:["Claude","AI agents","GitHub repos","free APIs","coding","Windows/laptop tech"],topics:["claude","agents","github","api","coding","windows","laptop","tech"]},
  ];
  function youtubeBatch(q){
    const query=clean(q).toLowerCase();
    const exact=YT_BATCH.filter(b=>query&&b.list.toLowerCase().includes(query)); const hits=exact.length?exact:YT_BATCH.filter(b=>!query||query==="all"||b.list.toLowerCase().includes(query)||b.items.join(" ").toLowerCase().includes(query)||b.topics.some(t=>t.includes(query)||query.includes(t)));
    const show=hits.length?hits:YT_BATCH;
    const total=YT_BATCH.reduce((a,b)=>a+b.count,0);
    return {content:`**▶️ YouTube AI/Tech batch — ${total} saved** (2027-01-01, nothing removed)\n\n`+show.map(b=>`**${b.list} · ${b.count}**\n`+b.items.map(i=>`- ${i}`).join("\n")).join("\n\n")+`\n\nSearch: \`youtube claude\` · \`youtube agents\` · \`youtube github\` · \`youtube shorts\` · \`youtube all\``,provider:"Memo Plugins · YouTube batch",sources:[]};
  }


  // ---- v174: 7 saved-tools (free, local, honest limits) ----
  const SAVED_TOOLS = {
    "free-for-dev": { content: "**Free-for-Dev — free-tier reference**\n\nBefore paying for hosting, email, APIs, databases or monitoring, check **ripienaar/free-for-dev** on GitHub (huge curated free-tier list, reference only — no licence file, so read/link, don't copy it wholesale).\n\nRules I follow for you: free route first, re-verify the exact limit/card rule for the one pick before signup, never upgrade without your approval. Say **reach: free hosting for a static site** and I'll compare current options.", provider: "Memo Plugins · Free-for-Dev", sources: [src("free-for-dev","https://github.com/ripienaar/free-for-dev","Curated free-tier services list")] },
    "opencode-fallback": { content: "**Coding fallback — OpenCode + NVIDIA free**\n\nAntigravity stays first inside Memo. If it fails or loads slow, free fallback order is OpenRouter → NVIDIA → Groq → Gemini → Cohere.\n\n- **OpenCode** (anomalyco/opencode, MIT) is a free coding agent for laptop/terminal — catalogue route, not inside this phone PWA.\n- **NVIDIA free endpoint** is already wired in Memo via the Worker proxy (only your NVIDIA key, ~40 req/min, prototyping terms — not 'zero limits').\n\nNothing paid, no new signup needed.", provider: "Memo Plugins · coding fallback", sources: [src("OpenCode","https://github.com/anomalyco/opencode","MIT coding agent")] },
    "markitdown-help": { content: "**MarkItDown — file → clean Markdown first**\n\nBig PDF/Office files waste free-model tokens. Convert to Markdown/text first, then send only the needed part.\n\n- In Memo now: paste HTML/text after **markitdown:** and I convert it locally on this phone.\n- On laptop: Microsoft MarkItDown (MIT) converts PDF/Word/Excel/PowerPoint/images to Markdown; it also has an MCP server.\n\nToken-saving figures online are directional only — the win is smaller, cleaner input.", provider: "Memo Plugins · MarkItDown", sources: [src("MarkItDown","https://github.com/microsoft/markitdown","MIT file-to-Markdown")] },
    "legal-checklist": { content: "**Legal launch checklist** (hygiene only, **not legal advice**)\n\n- Privacy policy + terms that match what the app actually collects/sends\n- India **DPDP Act**: consent, purpose, data-principal rights, breach notice, children's data care\n- Cookie/analytics notice if tracking; no dark patterns\n- Refund/cancellation + grievance contact if selling\n- Business registration, GST/tax where applicable, FSSAI for food business\n- Trademark/name search before branding spend; licences for photos/fonts/code\n- Accessibility + honest pricing/limits, no fake claims\n\nParked details stay parked until you provide them. For a real launch, get an India lawyer/CA to review.", provider: "Memo Plugins · legal checklist", sources: [] },
    "hick-law": { content: "**Hick's Law — design rules Memo follows**\n\nMore choices = slower decisions.\n\n- One main action per screen; one dominant primary button\n- Hide advanced options behind ⋯ / More until needed\n- Short menus, grouped choices, sensible default pre-picked\n- Clean home: greeting, Blob orb, 3 chips, one input\n\nMemo's design gate now rejects screens with many equal competing primary buttons.", provider: "Memo Plugins · Hick's Law", sources: [] },
    "login-rate-limit": { content: "**Login / pairing rate-limiting — security design**\n\n- Per-account + per-IP counters, exponential backoff after failures\n- CAPTCHA/step-up after ~3 failures; lockout window, then auto-expire\n- Token-bucket limits with honest **429 + Retry-After**\n- Counters in fast store (Redis/KV), never trust client-only limits\n- Generic error messages (don't reveal if account exists), audit log\n\nMemo pairing already: hashed one-time code, 10-min expiry, single pending request, armed window only, status poll limit. Backend key rotation still pending your tap.", provider: "Memo Plugins · security", sources: [] },
  };
  function repoTools(url) {
    const m = String(url||"").match(/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#]|$)/i);
    if (!m) return { content: "**GitDiagram + GitIngest — understand a repo fast**\n\nPaste a **public** GitHub repo link like:\n`gitdiagram https://github.com/owner/repo`\n\n- **GitDiagram** draws the architecture diagram (free daily limit, then own OpenAI key).\n- **GitIngest** turns the repo into one text digest for an AI (small repos only).\n\n⚠️ Public repos only — never send a private repo, keys, or customer code to these sites.", provider: "Memo Plugins · repo tools", sources: [] };
    const repo = m[1] + "/" + m[2];
    return { content: `**Repo tools — ${repo}** (public only)\n\n- Diagram: https://gitdiagram.com/${repo}\n- Digest: https://gitingest.com/${repo}\n\nFree limits apply (GitDiagram daily cap; GitIngest small ingests). If this repo is private, do not open those links — tell me and I'll read it the safe way instead.`, provider: "Memo Plugins · repo tools", sources: [src("GitDiagram","https://gitdiagram.com/"+repo,"Architecture diagram"), src("GitIngest","https://gitingest.com/"+repo,"Repo digest")] };
  }
  function toMarkdown(input) {
    let s = String(input||"");
    const before = s.length;
    s = s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,"")
      .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi,(m,n,x)=>"\n"+"#".repeat(+n)+" "+x.trim()+"\n")
      .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,"[$2]($1)")
      .replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi,"**$1**")
      .replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi,"*$1*")
      .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi,"- $1\n")
      .replace(/<br\s*\/?>/gi,"\n").replace(/<\/p>/gi,"\n\n")
      .replace(/<[^>]+>/g,"")
      .replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"')
      .replace(/[ \t]+/g," ").replace(/\n{3,}/g,"\n\n").trim();
    if (!s) return { content: "Nothing to convert — paste HTML or text after **markitdown:**", provider: "Memo Plugins · MarkItDown", sources: [] };
    return { content: `**Markdown** (${before} → ${s.length} chars, converted on this phone)\n\n${s.slice(0,6000)}`, provider: "Memo Plugins · MarkItDown", sources: [] };
  }

  const HELP = {
    content: "**Memo plugins** (free, mobile, no login)\n\n- 🔴 **Live social** — paste an X post link, or `social: AI news`\n- 🌐 **Reach research** — `reach: best free LLM APIs` (GitHub + HN + Wikipedia + news)\n- 🧠 **Active learning** — `learn: always …`, then `my methods`\n- 🕵️ **Skill Scout** — `scout: video editing` (vetted, never auto-installs)\n- ▶️ **YouTube AI/Tech batch** — `youtube` / `youtube claude` (82 saved, searchable)\n- ⚡ **Power Plugins v114** — say `power` (Superpowers, GSD, security, design, briefing, free tools, token saver, meeting, video director, GitHub map)\n- 🆓 **Saved tools v174** — `free-for-dev` · `opencode` · `gitdiagram <public repo link>` · `markitdown: <html>` · `legal checklist` · `hick law` · `login rate limit`",
    provider: "Memo Plugins · on this device", sources: [],
  };

  async function answer(text, opts = {}) {
    const d = detect(text); if (!d) return null;
    const { signal, fetchFn } = opts;
    try {
      if (d.kind === "social-read") return await socialRead(d.query, signal, fetchFn);
      if (d.kind === "social") return await socialTopic(d.query, signal, fetchFn);
      if (d.kind === "reach") return await reach(d.query, signal, fetchFn);
      if (d.kind === "scout") return await scout(d.query, signal, fetchFn);
      if (d.kind === "learn-save") return learnSave(d.query, opts);
      if (d.kind === "learn-list") return learnList(opts);
      if (d.kind === "learn-forget") return learnForget(d.query, opts);
      if (d.kind === "youtube-batch") return youtubeBatch(d.query);
      if (SAVED_TOOLS[d.kind]) return SAVED_TOOLS[d.kind];
      if (d.kind === "repo-tools") return repoTools(d.query);
      if (d.kind === "markitdown") return toMarkdown(d.query);
      if (d.kind === "plugins-help") return HELP;
    } catch (e) { if (signal?.aborted) throw e; return null; }
    return null;
  }

  const api = { detect, answer, recall, methods, vetRepo, youtubeBatch, YT_BATCH, repoTools, toMarkdown, SAVED_TOOLS, version: "174" };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.MemoPlugins = api;
})(typeof window !== "undefined" ? window : globalThis);
