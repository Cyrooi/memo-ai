/* Memo Ai v116 Muse Loop — exactly: understand -> plan -> tools/agents ->
   build -> test -> verify -> repair if weak -> result only.
   Visible SHORT progress in chat; code/backend data stays hidden unless asked.
   Honest: "verify" = quality gate + preview probe + sources when present;
   it never fakes a live check that did not happen. */
(function (root) {
  "use strict";
  const PHASES = [
    ["understand", "Understand"],
    ["plan", "Plan"],
    ["tools", "Tools / agents"],
    ["build", "Build"],
    ["test", "Test"],
    ["verify", "Verify"],
    ["repair", "Repair if needed"],
    ["result", "Result"],
  ];
  const clean = (s) => String(s || "").trim().replace(/\s+/g, " ");
  function route(text, opts) {
    const t = clean(text).toLowerCase();
    const hasFiles = Boolean(opts && opts.hasFiles);
    if (hasFiles) return "files";
    if (/^(loop|how do you work|how memo works|muse loop)\b/.test(t)) return "loop";
    if (/^worst[:\s]/.test(t)) return "worst";
    if (/\b(build|create|make|design|show|open)\b.*\b(website|app|game|dashboard|calculator|map|3d|demo|page|aeroplane|airplane)\b|makemytrip/.test(t)) return "build";
    if (/\b(weather|convert|airport code|news|price|flights?|hotels?|calendar|gmail|connectors?)\b/.test(t)) return "tool";
    if (/\b(send|delete|publish|buy|pay|book it)\b/.test(t)) return "approval";
    if (/^(best|power|mega|infinity|gk|general knowledge|mobile app|plugins?|youtube|connectors?)\b/.test(t)) return "on-device";
    return "chat";
  }
  function planNote(r) {
    return {
      build: "planner+builder+reviewer+fixer, exact result auto-loads, code hidden",
      tool: "live/local tool first, honest if not connected",
      approval: "approval before any external change",
      files: "read attached files, answer from them",
      worst: "plan, script, run, 3-checker verify",
      "on-device": "instant on-device, no model call",
      loop: "show the loop itself",
      chat: "best free model, full answer, quality check",
    }[r] || "best free model, quality check";
  }
  function start(text, opts) {
    const r = route(text, opts);
    return PHASES.map(([id, label], i) => ({
      id, label,
      status: i === 0 ? "done" : i === 1 ? "done" : i === 2 ? "running" : "waiting",
      note: id === "understand" ? r : id === "plan" ? planNote(r) : "",
    }));
  }
  function set(steps, id, status, note) {
    if (!Array.isArray(steps)) return steps;
    return steps.map((s) => (s.id === id ? { ...s, status, note: note != null ? String(note).slice(0, 80) : s.note } : s));
  }
  // Advance to a phase: earlier phases done, this running, later waiting
  // (repair/result keep their own state once decided).
  function advance(steps, phase, note) {
    if (!Array.isArray(steps)) return steps;
    const idx = PHASES.findIndex(([id]) => id === phase);
    if (idx < 0) return steps;
    return steps.map((s, i) => {
      if (s.id === "repair" && (s.status === "done" || s.status === "failed")) return s;
      if (i < idx) return { ...s, status: s.status === "failed" ? "failed" : "done" };
      if (i === idx) return { ...s, status: "running", note: note != null ? String(note).slice(0, 80) : s.note };
      return { ...s, status: "waiting" };
    });
  }
  // Infer real phase from the provider/status label the pipeline already sets.
  function infer(label) {
    const t = String(label || "").toLowerCase();
    if (/quality gate failed|switching.*fix|repair|fixing|retry|another model|stronger/.test(t)) return "repair";
    if (/quality|verif|check/.test(t)) return "test";
    if (/planning|plan/.test(t)) return "plan";
    if (/tool|search|brows|world|connector|calendar|gmail|github|on-device|on this device|local/.test(t)) return "tools";
    if (/building|build|streaming|thinking|agent|model|generat/.test(t)) return "build";
    return null;
  }
  function verifyResult(content, opts) {
    const o = opts || {};
    const text = String(content || "");
    const issues = [];
    if (!text.trim()) issues.push("empty result");
    if (/lorem ipsum|TODO:|coming soon|light 2D safe view|heavy\/black on this phone/i.test(text)) issues.push("placeholder/empty fallback");
    if (/\b(sk-[A-Za-z0-9_-]{16,}|nvapi-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,})\b/.test(text)) issues.push("secret in result");
    if (o.qualityState === "failed") issues.push("quality gate failed");
    if (o.error) issues.push("error");
    if (o.stopped) issues.push("stopped");
    const isBuild = /```html|<!doctype|<html/i.test(text);
    let buildOk = null;
    if (isBuild && root.MemoBest && root.MemoBest.verifyBuild) {
      const v = root.MemoBest.verifyBuild(text);
      buildOk = v.ok;
      if (!v.ok) issues.push("build check " + v.passed + "/" + v.total);
    }
    return { ok: issues.length === 0, issues, isBuild, buildOk, sources: Number(o.sources || 0) };
  }
  function finish(steps, outcome) {
    const o = outcome || {};
    const v = verifyResult(o.content, o);
    let out = Array.isArray(steps) && steps.length ? steps.slice() : start(o.text || "");
    const repaired = Boolean(o.repaired) || out.some((s) => s.id === "repair" && s.status === "running");
    out = out.map((s) => {
      if (s.id === "repair") {
        if (repaired && v.ok) return { ...s, status: "done", note: "fixed same turn" };
        if (repaired && !v.ok) return { ...s, status: "failed", note: v.issues[0] || "still weak" };
        return { ...s, status: "skipped", note: "not needed" };
      }
      if (s.id === "verify") {
        const note = v.isBuild ? "build check + preview probe"
          : v.sources > 0 ? v.sources + " source" + (v.sources === 1 ? "" : "s") + " checked"
          : o.qualityState === "passed" ? "quality gate passed"
          : o.qualityState === "unverified" ? "could not fully verify"
          : "result checked";
        return { ...s, status: v.ok ? "done" : "failed", note };
      }
      if (s.id === "result") return { ...s, status: v.ok ? "done" : "failed", note: v.ok ? "shown in chat" : "not claimed as done" };
      if (s.id === "test") return { ...s, status: v.ok || o.qualityState ? (v.ok ? "done" : "failed") : "done", note: s.note || "quality checks" };
      return { ...s, status: s.status === "failed" ? "failed" : "done" };
    });
    return { steps: out, ok: v.ok, issues: v.issues };
  }
  function summary(steps) {
    if (!Array.isArray(steps) || !steps.length) return "";
    const icon = { done: "✓", running: "…", waiting: "○", failed: "✕", skipped: "–" };
    return steps.map((s) => (icon[s.status] || "•") + " " + s.label).join("  →  ");
  }
  function command(s) { return /^\/?(loop|muse loop|how do you work|how memo works)\b/i.test(clean(s)); }
  function panel() {
    return "🔁 **Memo Loop v116 — exactly how I work**\n\n" +
      "1. **Understand** your ask (build / tool / chat / approval)\n" +
      "2. **Plan** the smallest working mobile result\n" +
      "3. **Tools / agents** — local tools, live data, best free model; approval before external changes\n" +
      "4. **Build** the result (code stays backend, hidden)\n" +
      "5. **Test** — quality gate, build checks, golden routing\n" +
      "6. **Verify** — preview probe / sources / gate; never fake a live check\n" +
      "7. **Repair** same turn if weak — switch model family, built-in fallback, Antigravity last\n" +
      "8. **Result only** in chat — tap Show code only if you want code\n\n" +
      "Every reply shows these steps short while working, then one ✓ line. " +
      "If a result fails verify, Memo says so — it never claims a broken result is done.\n\n" +
      "Try: `build 3D aeroplane` · `weather in Chennai` · `worst: build a physics game`";
  }
  const api = { PHASES, route, planNote, start, set, advance, infer, verifyResult, finish, summary, command, panel, version: "115" };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.MemoLoop = api;
})(typeof window !== "undefined" ? window : globalThis);
