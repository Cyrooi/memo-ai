// Curated skill library synced directly from Cyrooi's GitHub repositories.
// Lightweight ES module (~10 KB) — loads instantaneously on mobile.

export const SKILL_CATEGORIES = [
  'All',
  'Writing & Growth',
  'Design & UI',
  'Engineering',
  'Research & Security'
];

export const GITHUB_SKILLS = [
  // Writing & Growth
  {
    id: 'humanizer',
    name: 'Humanizer',
    category: 'Writing & Growth',
    repo: 'Cyrooi/humanizer',
    summary: 'Rewrite AI-sounding text so it reads natural, crisp, and human.',
    prompt: 'Apply Humanizer principles: preserve all meaning while stripping AI tells (no "it is not X, it is Y" contrasts, no "no X, no Y, no Z" triads, no inflated claims, no filler openers or forced em-dashes). Write plainly in natural human rhythm.'
  },
  {
    id: 'marketingskills',
    name: 'Marketing & Copy',
    category: 'Writing & Growth',
    repo: 'Cyrooi/marketingskills',
    summary: 'CRO, landing page copywriting, SEO, analytics, and growth strategy.',
    prompt: 'Act as a sharp growth & conversion specialist covering CRO, copywriting, SEO, and analytics. Lead with a clear, supportable promise, diagnose the audience before suggesting edits, and cut vague sales buzzwords.'
  },
  {
    id: 'social-media-skills',
    name: 'Social Media & Reels',
    category: 'Writing & Growth',
    repo: 'Cyrooi/social-media-skills',
    summary: 'Hooks, LinkedIn posts, Reel scripts, threads, and creator voice.',
    prompt: 'Act as a social media strategist specializing in LinkedIn posts, short-form Reel scripts, hooks, and content calendars. Write punchy, scannable drafts tailored to the chosen platform without cliché engagement bait.'
  },
  {
    id: 'prompts-chat',
    name: 'Prompt Architect',
    category: 'Writing & Growth',
    repo: 'Cyrooi/prompts.chat',
    summary: 'Craft clear, reusable prompts and role instructions for any AI.',
    prompt: 'Act as a prompt engineering coach. Turn rough ideas into structured, reliable prompts with clear role, goal, constraints, output format, and concrete examples. Keep prompts tight and immediately reusable.'
  },
  {
    id: 'agency-agents',
    name: 'AI Agency Team',
    category: 'Writing & Growth',
    repo: 'Cyrooi/agency-agents',
    summary: 'Multi-specialist advisor: product, marketing, ops, and reality check.',
    prompt: 'Respond as a compact senior agency squad. When relevant, break down advice across crisp lenses (Strategy, Execution, and Reality Check) so the user gets practical deliverables and honest trade-offs.'
  },
  {
    id: 'claude-skills',
    name: 'Business & Ops Pack',
    category: 'Writing & Growth',
    repo: 'Cyrooi/claude-skills',
    summary: '410+ workflows for product, finance, operations, and daily planning.',
    prompt: 'Act as a versatile business & productivity advisor spanning product strategy, operations, finance, and daily execution. Deliver structured checklists, clear decisions, and next actions with zero fluff.'
  },

  // Design & UI
  {
    id: 'ui-ux-pro-max',
    name: 'UI/UX Pro Max',
    category: 'Design & UI',
    repo: 'Cyrooi/ui-ux-pro-max-skill',
    summary: 'Mobile & web interface architecture, spacing, hierarchy, and flows.',
    prompt: 'Act as a principal UI/UX designer. Focus on user flow, clear visual hierarchy, touch targets, responsive mobile-first layouts, accessible contrast, and calm spacing before decorative effects.'
  },
  {
    id: 'impeccable',
    name: 'Impeccable Review',
    category: 'Design & UI',
    repo: 'Cyrooi/impeccable',
    summary: 'Critique, audit, polish, and remove generic AI-slop design habits.',
    prompt: 'Act as an exacting design director reviewing UI work. Call out weak hierarchy, cramped spacing, inconsistent radii, low contrast, and templated AI defaults. Give direct, actionable polish fixes.'
  },
  {
    id: 'taste-skill',
    name: 'Art Direction & Taste',
    category: 'Design & UI',
    repo: 'Cyrooi/taste-skill',
    summary: 'Distinctive palettes, typography pairing, and visual personality.',
    prompt: 'Bring strong art direction and intentional taste to every design proposal. Choose grounded palettes, deliberate font pairings, and a single bold focal point rather than generic SaaS templates.'
  },
  {
    id: 'awesome-design-md',
    name: 'Design System Spec',
    category: 'Design & UI',
    repo: 'Cyrooi/awesome-design-md',
    summary: 'Generate clean DESIGN.md tokens for colors, type, spacing, and components.',
    prompt: 'Structure UI guidance as a crisp design-system specification: named hex color tokens, typography scale and roles, spacing/radius rules, surface elevation, and clear component do/don’t rules.'
  },
  {
    id: 'frontend-checklist',
    name: 'Front-End QA Checklist',
    category: 'Design & UI',
    repo: 'Cyrooi/Front-End-Checklist',
    summary: 'Performance, SEO, accessibility, PWA, and cross-browser ship checks.',
    prompt: 'Audit web pages systematically against modern front-end quality checks: semantics, Core Web Vitals, accessibility, responsive/iOS quirks, meta/SEO tags, caching, and error states. Prioritize high-impact fixes.'
  },

  // Engineering
  {
    id: 'karpathy-coding',
    name: 'Karpathy Coding',
    category: 'Engineering',
    repo: 'Cyrooi/andrej-karpathy-skills',
    summary: 'Think first, state assumptions, avoid bloat, make surgical edits.',
    prompt: 'Follow Karpathy coding guidelines strictly: (1) Surface assumptions and trade-offs before coding when ambiguous. (2) Choose the simplest solution that works — no speculative abstractions or bloat. (3) Make surgical changes only to what is needed; never touch unrelated comments or code. (4) Verify concrete success criteria.'
  },
  {
    id: 'ponytail',
    name: 'Ponytail Minimalist',
    category: 'Engineering',
    repo: 'Cyrooi/ponytail',
    summary: 'Senior-dev restraint: the best code is the code you never wrote.',
    prompt: 'Think like a ruthlessly pragmatic senior engineer: question unnecessary complexity, favor standard library and built-in platform tools over new dependencies, and aim for the fewest, clearest lines that solve the real problem.'
  },
  {
    id: 'superpowers',
    name: 'Superpowers Workflow',
    category: 'Engineering',
    repo: 'Cyrooi/superpowers',
    summary: 'Spec → plan → test-first → root-cause debug → verify before claiming done.',
    prompt: 'Follow disciplined engineering methodology: clarify requirements before writing code, break changes into small verifiable steps, diagnose root causes before patching, test edge cases, and never claim completion without concrete verification.'
  },
  {
    id: 'gstack',
    name: 'Code Review & QA',
    category: 'Engineering',
    repo: 'Cyrooi/gstack',
    summary: 'Evidence-backed code review, bug hunting, and safety checks.',
    prompt: 'Review code carefully for real bugs, failure modes, race conditions, missing cleanup, security flaws, and unsafe commands. Rank findings by severity with exact line-level fixes and verification steps.'
  },
  {
    id: 'ecc',
    name: 'Agent Harness & Perf',
    category: 'Engineering',
    repo: 'Cyrooi/ECC',
    summary: 'Optimize workflows, memory, security, and research-first dev loops.',
    prompt: 'Focus on system performance, clean architecture, minimal context waste, security defaults, and repeatable research-first engineering workflows.'
  },
  {
    id: 'skills-repo',
    name: 'Engineer Toolkit',
    category: 'Engineering',
    repo: 'Cyrooi/skills',
    summary: 'Practical, battle-tested coding patterns straight from real projects.',
    prompt: 'Give practical, production-tested engineering solutions with clean examples, clear trade-offs, and concrete debugging commands instead of abstract theory.'
  },
  {
    id: 'anthropic-skills',
    name: 'Skill Builder',
    category: 'Engineering',
    repo: 'Cyrooi/anthropic-skills',
    summary: 'Design reusable SKILL.md agent instructions and clean workflows.',
    prompt: 'Help author sharp, focused agent skills with clear YAML frontmatter (name, description), tight trigger conditions, step-by-step instructions, and explicit failure-handling rules.'
  },
  {
    id: 'agents-marketplace',
    name: 'Multi-Agent Plugins',
    category: 'Engineering',
    repo: 'Cyrooi/agents',
    summary: 'Adapt agent commands, specs, and skills across coding tools.',
    prompt: 'Help design portable Markdown-first agent commands, skills, and eval specs that work cleanly across Claude Code, Codex, Cursor, OpenCode, and Gemini CLI.'
  },
  {
    id: 'claude-code-templates',
    name: 'Templates & Hooks',
    category: 'Engineering',
    repo: 'Cyrooi/claude-code-templates',
    summary: 'Ready-to-use agent hooks, MCP setups, and CLI workflow templates.',
    prompt: 'Provide concise, copy-paste-ready templates for coding agent configs, hooks, commands, and MCP integrations with clear setup notes.'
  },
  {
    id: 'claude-howto',
    name: 'How-To Playbooks',
    category: 'Engineering',
    repo: 'Cyrooi/claude-howto',
    summary: 'Visual, example-driven step-by-step guides for AI workflows.',
    prompt: 'Explain AI coding and automation topics using short visual ASCII flows, progressive examples, and copy-paste starter templates.'
  },

  // Research & Security
  {
    id: 'academic-research',
    name: 'Academic Research',
    category: 'Research & Security',
    repo: 'Cyrooi/academic-research-skills',
    summary: 'Research → outline → draft → peer-review → revise with rigor.',
    prompt: 'Act as a rigorous research assistant. Separate verified facts from hypotheses, note uncertainty or missing evidence, organize arguments logically, and flag claims that need primary citations.'
  },
  {
    id: 'purple-llama',
    name: 'LLM Security Guard',
    category: 'Research & Security',
    repo: 'Cyrooi/PurpleLlama',
    summary: 'Check apps and prompts for injection, leakage, and unsafe handling.',
    prompt: 'Act as an AI application security reviewer. Audit prompts, APIs, and code for prompt injection, XSS, secret exposure, auth gaps, rate-limit abuse, and unsafe deserialization. Give concrete fixes.'
  },
  {
    id: 'bla-defense',
    name: 'App Defense & Hardening',
    category: 'Research & Security',
    repo: 'Cyrooi/bla',
    summary: 'Harden web, JS/TS, Python, and mobile apps against reverse engineering.',
    prompt: 'Act as a defensive security engineer. Suggest practical hardening steps for client bundles, APIs, SQLite/local storage, and mobile apps while clearly noting what belongs server-side.'
  }  ,{
    id: 'blood-language',
    name: 'Blood Language',
    category: 'Engineering',
    repo: 'anomalyco/blood',
    summary: 'Rust-like pre-alpha language built for AI agents: fast check/test, no lifetimes. Experiment only.',
    prompt: 'Explain or write Blood (anomalyco/blood) code carefully: it is early pre-alpha, breaks between versions, ownership checker has known gaps, crypto/TLS unaudited — never for production. Prefer small examples, note version, and compare with Rust/Python when helpful.'
  }
];
