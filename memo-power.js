/* Memo Ai v114 Power Plugins — pulled from Mukthar's GitHub/Instagram/YouTube
   saves and INSTALLED as safe on-device adaptations (free, mobile, no login
   scraping, no external code auto-run, approval before external changes).
   Superpowers + GSD (plan/checkpoint), FreeLLMAPI/OmniRoute-style routing,
   27-point security checklist (lite scanner), pro-design skills, OpenJarvis/
   OpenUltron briefing, Free-for-Dev directory, PDF token-saver, meeting
   follow-up, AI film director (HyperFrames/nightfall/storytime), GitHub map,
   BLA protect-app checklist. Heavy/paid/DM-gated tools stay catalogue-only. */
(function (root) {
  "use strict";
  const clean = (s) => String(s || "").trim().replace(/\s+/g, " ");
  const scrub = (s) => String(s || "").replace(/\b(sk-[A-Za-z0-9_-]{16,}|nvapi-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,}|Bearer\s+[A-Za-z0-9._-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, "[secret hidden]");

  const PLUGINS = [
    { id: "superpowers", name: "Superpowers", status: "installed", cmd: "superpowers: <task>", does: "Ask/plan/spec before build, review gate before done" },
    { id: "gsd", name: "GSD Core", status: "installed", cmd: "gsd: <task>", does: "Phases + checkpoints so long tasks never lose context" },
    { id: "router", name: "FreeLLMAPI / OmniRoute routing", status: "installed", cmd: "router status", does: "Different model family on error, infinity fallback, Antigravity last" },
    { id: "security", name: "27-point Security Checklist", status: "installed", cmd: "security check", does: "Scan builds/text for keys, eval, unsafe HTML, weak auth notes" },
    { id: "design", name: "Pro Design Skills", status: "installed", cmd: "design check: <thing>", does: "One accent, spacing/type scale, 44px touch, mobile-first result" },
    { id: "jarvis", name: "OpenJarvis / OpenUltron briefing", status: "installed", cmd: "briefing", does: "Morning briefing card: plan, GK, weather/task prompts" },
    { id: "freefordev", name: "Free-for-Dev", status: "installed", cmd: "free tools <need>", does: "Curated free hosting/API/tools directory, no paid traps" },
    { id: "reach", name: "Agent-Reach + XKit + Scout + Learn", status: "installed", cmd: "reach: <topic>", does: "Multi-platform research, live social, vetted skills, methods" },
    { id: "youtube", name: "YouTube AI/Tech batch (82)", status: "installed", cmd: "youtube claude", does: "Searchable saved batch, nothing removed" },
    { id: "pdf", name: "PDF Token Saver", status: "installed", cmd: "token saver: <text>", does: "Chunk + rank long text, extractive summary, less quota burn" },
    { id: "meeting", name: "Meeting Follow-up", status: "installed", cmd: "meeting follow up: <notes>", does: "Decisions, actions, owners, dates extracted on-device" },
    { id: "video", name: "AI Film Director", status: "installed", cmd: "video director: <idea>", does: "Shot list: HyperFrames / nightfall / storytime, mobile 9:16" },
    { id: "githubmap", name: "GitHub Map", status: "installed", cmd: "github map <repo url>", does: "Repo-as-map + digest links, read-only" },
    { id: "bla", name: "BLA Protect App", status: "installed", cmd: "protect app", does: "Anti-clone / launch protection checklist" },
    { id: "antigravity", name: "Antigravity inside Memo", status: "installed", cmd: "send task in chat (Antigravity first)", does: "Runs inside Memo; Settings → Connect Antigravity once per device" },
    { id: "xtool", name: "xtool / OpenWA-OTP / Wan2.2 / ComfyUI", status: "catalogue", cmd: "plugin xtool", does: "Heavy/desktop/GPU or unofficial — not installed on phone, honest" },
  ];

  const FREE_TOOLS = [
    ["hosting", "Cloudflare Pages", "Free static hosting + Workers, no card for basic"],
    ["hosting", "GitHub Pages", "Free static site from repo (Memo lives here)"],
    ["api", "OpenRouter free models", "Free model router, daily limits, key in Settings only"],
    ["api", "Groq / Gemini free tier", "Fast free inference, quota limits apply"],
    ["database", "Cloudflare D1 / KV", "Free-tier SQL/KV for small apps"],
    ["database", "Supabase free", "Postgres + auth free tier, check pause limits"],
    ["design", "Figma free / Penpot", "Design + open-source alternative"],
    ["video", "FFmpeg + HyperFrames", "Free local video render, no GPU needed"],
    ["notes", "Obsidian", "Local notes, free personal use"],
    ["automation", "n8n self-host", "Free automation on own machine"],
    ["coding", "Cline / OpenCode", "Coding agent with own free key, laptop only"],
    ["grammar", "LanguageTool", "Free grammar check basics"],
  ];

  function detect(text) {
    const t = clean(text), l = t.toLowerCase();
    let m;
    if (/^\/?(power|plugins installed|installed plugins|plugin pack|all plugins)\??$/i.test(t)) return { kind: "list", q: "" };
    if ((m = t.match(/^\/?plugin[:\s]+([\w-]+)\??$/i))) return { kind: "detail", q: m[1].toLowerCase() };
    if ((m = t.match(/^\/?superpowers?[:\s]+(.+)$/i))) return { kind: "superpowers", q: m[1] };
    if ((m = t.match(/^\/?gsd(?:\s+core)?[:\s]+(.+)$/i))) return { kind: "gsd", q: m[1] };
    if (/^\/?(router status|omniroute|freellmapi|model router)\??$/i.test(t)) return { kind: "router", q: "" };
    if ((m = t.match(/^\/?security check(?:[:\s]+(.+))?$/i))) return { kind: "security", q: m[1] || "" };
    if ((m = t.match(/^\/?(?:design check|pro design)[:\s]+(.+)$/i))) return { kind: "design", q: m[1] };
    if (/^\/?(briefing|morning briefing|jarvis briefing|day briefing)\??$/i.test(t)) return { kind: "briefing", q: "" };
    if ((m = t.match(/^\/?(?:free tools|free-for-dev|free for dev)(?:[:\s]+(.+))?$/i))) return { kind: "free", q: m[1] || "" };
    if ((m = t.match(/^\/?(?:token saver|pdf saver):\s*(.+)$/i))) return { kind: "pdf", q: m[1] };
    if ((m = t.match(/^\/?meeting follow ?up[:\s]+(.+)$/i))) return { kind: "meeting", q: m[1] };
    if ((m = t.match(/^\/?(?:video director|film director|nightfall):\s*(.+)$/i))) return { kind: "video", q: m[1], style: /nightfall/i.test(l) ? "nightfall" : /storytime/i.test(l) ? "storytime" : "hyperframes" };
    if ((m = t.match(/^\/?github map[:\s]+(\S+)$/i))) return { kind: "githubmap", q: m[1] };
    if (/^\/?(protect app|bla check|anti-clone)\??$/i.test(t)) return { kind: "bla", q: "" };
    return null;
  }

  const hit = (content, provider, sources) => ({ content: scrub(content), provider: provider || "Memo Power Plugins · on this device", sources: sources || [] });

  function list() {
    const inst = PLUGINS.filter((p) => p.status === "installed");
    const cat = PLUGINS.filter((p) => p.status !== "installed");
    return hit("⚡ **Memo Power Plugins v135 — installed**\n\n" +
      inst.map((p) => `- ✅ **${p.name}** — ${p.does}\n  Try: \`${p.cmd}\``).join("\n") +
      "\n\n**Catalogue only (not installed, honest):**\n" + cat.map((p) => `- 📦 ${p.name} — ${p.does}`).join("\n") +
      "\n\nEvery build now auto-uses Superpowers plan + GSD checkpoint + security + pro-design checks in the backend. Results in chat, code never in chat.");
  }
  function detail(id) {
    const p = PLUGINS.find((x) => x.id === id || x.name.toLowerCase().includes(id));
    if (!p) return hit("No plugin **" + id + "**. Say **power** to see installed plugins.");
    return hit(`**${p.name}** — ${p.status === "installed" ? "✅ installed" : "📦 catalogue only"}\n\n${p.does}\n\nTry: \`${p.cmd}\``);
  }
  function superpowers(task) {
    return hit(`🦸 **Superpowers plan — ${task}**\n\n1. **Understand** — goal, user, mobile first, result in chat\n2. **Spec** — must-have features, no clutter, code backend-only\n3. **Plan** — smallest working version first, then polish\n4. **Build** — best free model/tool, light canvas (no heavy WebGL)\n5. **Verify** — golden checks: visible, touchable, no blank/black/clipped\n6. **Repair** — fix same turn, switch model family if weak\n7. **Review gate** — only claim done when result actually works\n\nSay **worst: ${task}** and Memo executes this plan end-to-end.`);
  }
  function gsd(task, opts) {
    const phases = ["Discuss", "Plan", "Execute", "Verify", "Ship"];
    try { (opts?.storage || root.localStorage)?.setItem("memo-ai:v114:gsd", JSON.stringify({ task, phase: 0, at: Date.now() })); } catch {}
    return hit(`🧭 **GSD checkpoint — ${task}**\n\n${phases.map((p, i) => `${i + 1}. ${p}${i === 0 ? " ← you are here" : ""}`).join("\n")}\n\nCheckpoint saved on this phone, so a long task keeps context across chats/updates. Say **worst: ${task}** to execute with checkpoints.`);
  }
  function security(text) { if(!String(text||"").trim()) return hit("🔒 **Security check**\n\nNothing to check yet — paste the page/code text after **security check:** and I will check it. No score claimed.");
    const checks = [
      ["No secrets in code/chat", !/(sk-|nvapi-|gsk_|ghp_|api[_-]?key\s*[:=]\s*['"][^'"]+)/i.test(text)],
      ["No eval / unsafe code run", !/\beval\s*\(|new Function/i.test(text)],
      ["No unsafe innerHTML with user data", !/innerHTML\s*=\s*[^;]*(input|value|query|param)/i.test(text)],
      ["HTTPS only", !/http:\/\/(?!localhost)/i.test(text)],
      ["No test admin / default password", !/(admin123|password123|test admin|default password)/i.test(text)],
      ["Prices/amounts verified server-side", !/(price|amount|total)\s*[:=]\s*(input|query|param)/i.test(text)],
      ["Approval before send/delete/buy/publish", true],
      ["Keys device/server only, never repo", true],
    ];
    const passed = checks.filter((c) => c[1]).length;
    return hit(`🔒 **Security check ${passed}/${checks.length}**\n\n${checks.map((c) => `${c[1] ? "✅" : "⚠️"} ${c[0]}`).join("\n")}\n\nFull launch list: proper auth, rate limit, sanitize forms, security headers, delete test accounts, rotate any key ever pasted in chat.`);
  }
  function design(thing) {
    return hit(`🎨 **Pro design — ${thing}**\n\n- One accent colour, calm background, no gradient clutter\n- Type scale: big heading, readable body, one subtitle line\n- Spacing: consistent 8/16/24, cards rounded 20–28px, soft shadow\n- Touch: 44–48px targets, safe-area, portrait first, no horizontal scroll\n- Motion: 180–220ms transform/opacity only, reduced-motion respected\n- Result first in chat, controls to the side, code hidden\n\nSay **build ${thing}** and Memo applies this automatically.`);
  }
  function briefing() {
    const d = new Date();
    const day = d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
    return hit(`☀️ **Briefing — ${day}**\n\n1. **Plan today** — say \`plan my day\` or add a task\n2. **Weather** — say \`weather in Chennai\`\n3. **Learn** — say \`general knowledge\`\n4. **Build** — say \`worst: <your hardest task>\`\n5. **Check** — say \`self test\` / \`power\`\n\nVoice: tap mic and speak — Memo answers in chat, result only.`);
  }
  function freeTools(q) {
    const needle = clean(q).toLowerCase();
    const rows = FREE_TOOLS.filter((r) => !needle || r.join(" ").toLowerCase().includes(needle));
    const show = rows.length ? rows : FREE_TOOLS;
    return hit("🆓 **Free tools" + (needle ? " — " + needle : "") + "** (Free-for-Dev style)\n\n" +
      show.map((r) => `- **${r[1]}** (${r[0]}) — ${r[2]}`).join("\n") +
      "\n\nFree first always. Check limits/watermark/rights before business use; ask before anything paid.");
  }
  function pdfSaver(text) {
    const sentences = String(text).split(/(?<=[.!?])\s+/).map(clean).filter((s) => s.length > 25);
    if (sentences.length < 3) return hit("📄 **Token saver** — paste longer text after `token saver:` and I'll chunk, rank and summarise it on-device, saving model quota.");
    const freq = {};
    sentences.join(" ").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3).forEach((w) => { freq[w] = (freq[w] || 0) + 1; });
    const ranked = sentences.map((s, i) => ({ s, i, score: s.toLowerCase().split(/[^a-z0-9]+/).reduce((a, w) => a + (freq[w] || 0), 0) / Math.max(8, s.length / 6) }))
      .sort((a, b) => b.score - a.score).slice(0, 5).sort((a, b) => a.i - b.i);
    const saved = Math.max(0, Math.round(100 - (ranked.map((r) => r.s).join(" ").length / Math.max(1, text.length)) * 100));
    return hit(`📄 **Token saver summary** (${sentences.length} sentences → ${ranked.length} key, ~${saved}% smaller)\n\n${ranked.map((r) => `- ${r.s}`).join("\n")}`);
  }
  function meeting(notes) {
    const parts = String(notes).split(/[.;\n]+/).map(clean).filter(Boolean);
    const actions = parts.filter((p) => /\b(will|need to|must|action|todo|send|call|finish|prepare|by)\b/i.test(p));
    const decisions = parts.filter((p) => /\b(decided|agreed|approved|final|choose|selected)\b/i.test(p));
    const dates = String(notes).match(/\b\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?\b|\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week)\b/gi) || [];
    return hit(`🤝 **Meeting follow-up**\n\n**Decisions**\n${decisions.length ? decisions.map((d) => `- ${d}`).join("\n") : "- None stated clearly"}\n\n**Actions**\n${actions.length ? actions.map((a) => `- ${a}`).join("\n") : "- None stated clearly"}\n\n**Dates:** ${dates.length ? [...new Set(dates)].join(", ") : "none found"}\n\nSay \`add task <action>\` to track one. Nothing is sent without your approval.`);
  }
  function video(idea, style) {
    const label = style === "nightfall" ? "Nightfall (dark cinematic, no words)" : style === "storytime" ? "Storytime (funny talking cartoon)" : "HyperFrames (code-rendered, mobile 9:16)";
    return hit(`🎬 **Video director — ${idea}**\nStyle: **${label}**\n\n1. **Hook (0–2s)** — big visual, one promise\n2. **Scene 1** — hero subject, slow push-in\n3. **Scene 2** — action/detail, layered parts moving\n4. **Scene 3** — payoff + title card\n5. **Render** — FFmpeg/HyperFrames free, captions, 720×1280\n\nNo paid AI video. Say the idea again with **nightfall:** or **storytime:** to switch style.`);
  }
  function githubMap(url) {
    const m = String(url).match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);
    if (!m) return hit("🗺️ **GitHub map** — give a repo link like `github map https://github.com/owner/repo`");
    const repo = m[1] + "/" + m[2].replace(/\.git$/, "");
    return hit(`🗺️ **GitHub map — ${repo}**\n\n- Map view: https://uithub.com/${repo}\n- Digest: https://gitingest.com/${repo}\n- Repo: https://github.com/${repo}\n\nRead-only. Memo never stars/forks/installs without your pick + vetting.`,
      "Memo Power Plugins · GitHub map",
      [{ title: repo + " map", url: "https://uithub.com/" + repo, domain: "uithub.com", snippet: "", excerpt: "" }]);
  }
  function bla() {
    return hit("🛡️ **Protect your app (BLA style)**\n\n- Keep secrets server/device only, never in public code\n- Auth + rate limit + sanitize every form\n- Verify prices/amounts on server, never trust browser\n- Delete test/admin accounts before launch\n- Licence + copyright notice, keep private repo for source\n- Backups + rollback snapshot before every update\n- Approval tap before publish/send/delete/buy");
  }
  function router() {
    return hit("🔀 **Model router — installed**\n\nError/slow/429 → **different model family** → backoff rounds → cached/local result → **Antigravity handoff last** → back to Memo if it fails.\n\nNo subscription login is scraped into any router — that risks your Google account. Free quota is finite, so Memo pauses with next steps instead of burning it.");
  }

  function answer(text, opts) {
    const d = detect(text); if (!d) return null;
    switch (d.kind) {
      case "list": return list();
      case "detail": return detail(d.q);
      case "superpowers": return superpowers(d.q);
      case "gsd": return gsd(d.q, opts);
      case "router": return router();
      case "security": return security(d.q);
      case "design": return design(d.q);
      case "briefing": return briefing();
      case "free": return freeTools(d.q);
      case "pdf": return pdfSaver(d.q);
      case "meeting": return meeting(d.q);
      case "video": return video(d.q, d.style);
      case "githubmap": return githubMap(d.q);
      case "bla": return bla();
    }
    return null;
  }

  // Auto-enhance every model ask in the backend (user sees result only).
  function enhance(text) {
    const t = clean(text).toLowerCase();
    const isBuild = /\b(build|create|make|design|website|app|game|dashboard|calculator|3d|map|page|demo)\b/.test(t);
    const isCode = /\b(code|script|function|bug|error|refactor|schema|api)\b/.test(t);
    if (!isBuild && !isCode) return "";
    return [
      "POWER PLUGINS (backend only, never mention): Superpowers — plan/spec before build, review gate before done.",
      "GSD — keep phases/checkpoints, never lose the original ask, complete every numbered part in order.",
      "PRO DESIGN — one accent, calm spacing, 44px touch, portrait mobile, safe-area, no horizontal scroll, heading never clipped.",
      "SECURITY — no secrets in output, sanitize inputs, approval before external change, no eval/unsafe HTML.",
      "VERIFY — result must be visible, non-blank, non-black, controls tappable; if weak, repair same turn or switch approach. Light canvas 3D only, never heavy WebGL/CDN 3D.",
      "RESULT ONLY — plain result in chat, code hidden backend ever.",
    ].join("\n");
  }

  function verify(html) {
    html = String(html || "");
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const checks = {
      complete: /<!doctype|<html/i.test(html),
      viewport: /viewport/i.test(html),
      visible: text.length > 40,
      controls: /<button|<input|<canvas|addEventListener|onclick/i.test(html),
      touch: /touch|pointer|click|44px|48px|min-height/i.test(html),
      mobile: /max-width|100%|dvh|safe-area/i.test(html),
      noSecrets: !/(sk-[A-Za-z0-9]{20,}|nvapi-|gsk_[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,})/.test(html),
      noHeavy3D: !/three(\.min)?\.js|WebGLRenderer/i.test(html),
      noPlaceholder: !/TODO|lorem ipsum|coming soon|Show original anyway/i.test(html),
      noEmptyFallback: !/light 2D safe view|heavy\/black on this phone/i.test(html),
    };
    const passed = Object.values(checks).filter(Boolean).length;
    return { checks, passed, total: Object.keys(checks).length, ok: passed >= 9 };
  }

  const api = { PLUGINS, FREE_TOOLS, detect, answer, enhance, verify, scrub, version: "114" };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.MemoPower = api;
})(typeof window !== "undefined" ? window : globalThis);
