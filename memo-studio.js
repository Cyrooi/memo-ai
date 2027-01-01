// Memo v145 Studio: Blender scene prompts, explainer film styles,
// custom brand style, faceless Shorts workflow. Own wording only;
// style names are generic inspiration labels, no copied prompts.
// Honest: Memo writes plans/prompts. Blender render + video edit
// happen in Muse / on laptop, never claimed inside Memo.
(function (root) {
  'use strict';
  var BRAND_KEY = 'memo-ai:v1:brandStyle';
  // Explainer/film inspiration styles (generic names, own phrases).
  var FILM_STYLES = [
    { id:'paper-cutout', name:'Paper Cutout', color:'#e07856', desc:'Layered paper shapes, soft shadows', phrase:'layered paper-cut shapes with soft drop shadows, gentle parallax, warm matte colours' },
    { id:'whiteboard', name:'Whiteboard Sketch', color:'#64748b', desc:'Hand-drawn marker lines on white', phrase:'hand-drawn whiteboard marker sketch, lines drawing themselves, simple icons, clean white background' },
    { id:'neon-grid', name:'Neon Grid', color:'#06b6d4', desc:'Glowing lines, dark tech backdrop', phrase:'glowing neon line art on a dark grid, cyan and magenta accents, smooth camera drift' },
    { id:'isometric', name:'Isometric World', color:'#2fbfa5', desc:'Tiny 3D diorama, 45-degree view', phrase:'isometric miniature diorama, soft 3D shapes, pastel palette, slow orbit camera' },
    { id:'kinetic-type', name:'Kinetic Type', color:'#f97316', desc:'Big moving words, bold rhythm', phrase:'bold kinetic typography, words scaling and sliding on beat, high contrast, minimal shapes' },
    { id:'data-story', name:'Data Story', color:'#3b82f6', desc:'Charts that build step by step', phrase:'clean animated charts building step by step, one highlighted number at a time, calm corporate palette' },
    { id:'collage', name:'Photo Collage', color:'#ec4899', desc:'Cut-out photos, tape and stickers', phrase:'scrapbook photo collage, cut-out edges, tape strips and sticker accents, playful stop-motion moves' },
    { id:'gradient-flow', name:'Gradient Flow', color:'#7c6cf0', desc:'Soft colour waves, calm explainer', phrase:'soft flowing colour gradients, rounded shapes morphing smoothly, calm modern explainer feel' },
    { id:'blueprint', name:'Blueprint', color:'#2563eb', desc:'Technical lines on deep blue', phrase:'white technical blueprint lines on deep blue, measured annotations, precise drawing-on animation' },
    { id:'felt-puppet', name:'Felt Puppet', color:'#d97706', desc:'Soft felt characters, handmade set', phrase:'handmade felt puppet characters on a miniature set, visible stitching, warm practical lighting' }
  ];
  function clean(v, fb) { var t = String(v || '').replace(/\s+/g, ' ').trim().replace(/[.]+$/, ''); return t || fb; }
  function findFilm(text) {
    var s = ' ' + String(text || '').toLowerCase().replace(/[-_]/g, ' ') + ' ';
    for (var i = 0; i < FILM_STYLES.length; i++) {
      if (s.indexOf(' ' + FILM_STYLES[i].name.toLowerCase() + ' ') >= 0) return FILM_STYLES[i];
    }
    if (/\bwhiteboard\b/.test(s)) return FILM_STYLES[1];
    if (/\bneon\b/.test(s)) return FILM_STYLES[2];
    if (/\bisometric\b/.test(s)) return FILM_STYLES[3];
    if (/\bkinetic\b/.test(s)) return FILM_STYLES[4];
    if (/\bblueprint\b/.test(s)) return FILM_STYLES[8];
    var m = s.match(/\bfilm style\s*(10|[1-9])\b/);
    if (m) return FILM_STYLES[+m[1] - 1];
    return null;
  }
  function loadBrand(storage) {
    try { var v = JSON.parse((storage || root.localStorage).getItem(BRAND_KEY) || 'null'); return v && v.name ? v : null; } catch (e) { return null; }
  }
  function saveBrand(storage, brand) {
    var b = { name: clean(brand.name, 'My Brand'), colours: clean(brand.colours, ''), font: clean(brand.font, ''), mood: clean(brand.mood, ''), logo: clean(brand.logo, '') };
    try { (storage || root.localStorage).setItem(BRAND_KEY, JSON.stringify(b)); } catch (e) {}
    return b;
  }
  function brandLine(brand) {
    if (!brand) return '';
    var bits = [brand.colours && 'colours ' + brand.colours, brand.font && 'font feel ' + brand.font, brand.mood && 'mood ' + brand.mood, brand.logo && 'logo ' + brand.logo].filter(Boolean);
    return ' Brand style "' + brand.name + '"' + (bits.length ? ' (' + bits.join(', ') + ')' : '') + ' applied to every scene.';
  }
  // ---- 1) Blender 3D scene prompt builder ----
  function blenderResult(text) {
    var s = String(text || '');
    var scene = clean(s.replace(/.*?\bblender\b\s*(scene|prompt|render)?\s*[:|-]?\s*/i, '').replace(/^(make|create|build|design)\s+(a\s+)?/i, ''), 'a cosy room with a desk, lamp and window light');
    if (/^(scene|prompt|render)$/i.test(scene)) scene = 'a cosy room with a desk, lamp and window light';
    var vertical = /\b(vertical|9:16|shorts|reel)\b/i.test(s);
    var prompt = 'Create a Blender 3D scene: ' + scene + '. Real-world scale in metres, clean topology, PBR materials, ' +
      'three-point lighting plus soft HDRI ambience, Cycles render, denoiser on, ' +
      (vertical ? '1080x1920 vertical 9:16' : '1920x1080') + ', camera at eye level with a slow push-in, no text, no watermark.';
    return '🧊 **Blender scene prompt**\n\n' + prompt + '\n\n' +
      '**Scene checklist**\n• Objects + scale: hero object first, props second, background last\n' +
      '• Materials: base colour, roughness, one accent colour\n• Light: key, fill, rim + HDRI strength\n' +
      '• Camera: focal length 35–50mm, slow push-in, keep subject centred\n• Render: Cycles, denoiser, ' + (vertical ? '1080x1920' : '1920x1080') + '\n\n' +
      '**Laptop setup (free)**\n1. Install Blender free from blender.org\n2. Open Blender → Scripting workspace\n' +
      '3. Paste this prompt into Muse / Antigravity on the laptop and ask for a Blender Python scene script\n' +
      '4. Run script in Blender, adjust camera/light, Render → Render Image/Animation\n\n' +
      'Honest note: Memo writes the scene prompt + checklist. The actual Blender render runs in Muse / on your laptop — Memo does not render Blender on the phone. Say “Blender render: ' + scene + '” for the big build and Antigravity takes it first.';
  }
  // ---- 2) One-sentence film -> story/storyboard/voiceover/music ----
  function filmResult(text, storage) {
    var s = String(text || '').trim();
    var style = findFilm(s) || FILM_STYLES[7];
    var idea = clean(s.replace(/^(film|explainer|movie|video)\s*(style\s*\d+)?\s*[:|-]?\s*/i, '')
      .replace(new RegExp(style.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '')
      .replace(/\b(style|explainer|film)\b/gi, ''), 'a small idea that changes one person\u2019s day');
    var brand = loadBrand(storage);
    var scenes = [
      ['Hook', 'Open on the problem: ' + idea + ' — one striking visual, no explanation yet.'],
      ['Setup', 'Introduce the main character/object and what they want.'],
      ['Turn', 'The key idea appears; show it working in one clear action.'],
      ['Proof', 'A quick before/after or number that makes the idea believable.'],
      ['Payoff', 'Warm ending visual + one-line takeaway on screen.']
    ];
    var vo = [
      'What if ' + idea + '?',
      'Most days, it starts like this.',
      'Then one small change makes it click.',
      'Look at the difference it makes.',
      'That is the whole idea — simple, and it works.'
    ];
    var out = '🎬 **' + style.name + ' explainer film**\nIdea: ' + idea + brandLine(brand) + '\n\n**Story**\n' +
      'A short explainer where ' + idea + '. Five scenes, one idea, clear payoff.\n\n**Storyboard + per-scene prompts**\n';
    scenes.forEach(function (sc, i) {
      out += (i + 1) + '. **' + sc[0] + '** — ' + sc[1] + '\n   Prompt: "' + style.phrase + ', scene: ' + sc[1].replace(/\.$/, '') +
        ', same character design every scene, vertical 9:16, no text, no watermark' + (brand ? ', brand colours ' + (brand.colours || 'as saved') : '') + '"\n';
    });
    out += '\n**Voiceover script**\n' + vo.map(function (l, i) { return (i + 1) + '. "' + l + '"'; }).join('\n') +
      '\n\n**Music / SFX**\nCalm piano + soft pulse, rises at the Turn, gentle resolve at Payoff. SFX: one soft pop per scene change, whoosh only on the Turn. Use free/licensed tracks only, check licence per track.\n\n' +
      'Honest note: Memo wrote the story, storyboard, voiceover and prompts. Rendering the film happens in Muse / Antigravity (big build, first priority) — preview one scene first, full film is a long build. No copied style prompts; names are inspiration only.';
    return out;
  }
  function brandResult(text, storage) {
    var s = String(text || '');
    if (/^(my brand style|brand style|show brand)/i.test(s.trim()) && !/[:=]/.test(s)) {
      var b = loadBrand(storage);
      return b ? '🎨 **Saved brand style**\n' + b.name + brandLine(b) + '\nSay “brand style: Name | colours: … | font: … | mood: …” to update it.'
        : '🎨 No brand style saved yet. Say: “brand style: Twinkles | colours: baby pink, cream | font: rounded friendly | mood: warm bakery”.';
    }
    var get = function (k) { var m = s.match(new RegExp('(?:' + k + ')\\s*[:=]\\s*([^|]+)', 'i')); return m ? m[1].trim() : ''; };
    var name = get('brand style') || get('brand') || clean(s.replace(/^brand style\s*/i, '').split('|')[0], 'My Brand');
    var saved = saveBrand(storage, { name: name, colours: get('colours?|colors?'), font: get('font'), mood: get('mood'), logo: get('logo') });
    return '🎨 **Brand style saved** — ' + saved.name + brandLine(saved) + '\nIt will be applied to explainer films and Shorts plans on this device. Keys/settings untouched.';
  }
  // ---- 3) Faceless Shorts workflow ----
  function shortsResult(text, storage) {
    var s = String(text || '');
    var niche = clean(s.replace(/.*?\b(faceless|shorts?|channel)\b\s*(niche|idea|plan)?\s*[:|-]?\s*/i, '')
      .replace(/^(for|about|on)\s+/i, ''), 'amazing facts');
    if (/^(niche|idea|plan|workflow)$/i.test(niche)) niche = 'amazing facts';
    var brand = loadBrand(storage);
    var names = [niche.replace(/\b\w/g, function (c) { return c.toUpperCase(); }) + ' in 30 Seconds',
      'Daily ' + niche.replace(/\b\w/g, function (c) { return c.toUpperCase(); }),
      'The ' + niche.replace(/\b\w/g, function (c) { return c.toUpperCase(); }) + ' Files'];
    var topics = ['The ' + niche + ' fact nobody believes first time', '3 ' + niche + ' mistakes beginners make',
      'Why ' + niche + ' works differently than you think', 'One ' + niche + ' trick, explained in 30 seconds',
      'The oldest ' + niche + ' story, retold fast'];
    var script = [
      '[0–3s HOOK] "Stop scrolling — this ' + niche + ' fact sounds fake, but it is real."',
      '[3–10s] "Here is what actually happens, step by step."',
      '[10–20s] "Watch the middle part — that is where everyone gets it wrong."',
      '[20–27s] "So the real answer is simpler than you thought."',
      '[27–30s CTA] "Follow for one ' + niche + ' fact every day."'
    ];
    var scenes = ['Big bold hook text over a striking ' + niche + ' visual, fast zoom-in',
      'Simple diagram/icons building one step at a time', 'Highlight the key moment, circle + arrow',
      'Before/after split screen', 'Channel name + follow prompt, clean end card'];
    return '📱 **Faceless Shorts plan — ' + niche + '**' + brandLine(brand) + '\n\n**Channel name ideas**\n' +
      names.map(function (n, i) { return (i + 1) + '. ' + n; }).join('\n') +
      '\n\n**First 5 topics**\n' + topics.map(function (n, i) { return (i + 1) + '. ' + n; }).join('\n') +
      '\n\n**30-second hook script (topic 1)**\n' + script.join('\n') +
      '\n\n**Scenes + captions**\n' + scenes.map(function (n, i) { return (i + 1) + '. ' + n + ' — caption: word-by-word, big, high contrast'; }).join('\n') +
      '\n\n**Handoff to Muse editor**\nSay in Muse: “Make this Short” + paste this plan. Muse builds scenes (Remotion/HyperFrames), Piper voiceover, Faster-Whisper captions, free music/SFX with licence check, FFmpeg export 1080x1920 + frame check. Memo plans it here; editing/rendering is in Muse.\n\n' +
      'Honest note: no earnings or views promised — Shorts income depends on platform rules, watch time and consistency. Free tools only, no paid posting service.';
  }
  function panel() {
    return '🎬 **Studio**\n\n**Blender** — say “Blender scene: a cosy bakery interior, morning light”\n' +
      '**Explainer film styles**\n' + FILM_STYLES.map(function (st, i) { return (i + 1) + ') **' + st.name + '** — ' + st.desc; }).join('\n') +
      '\nSay “Film style 4: a cat learns to bake” for story + storyboard + voiceover + music.\n' +
      '**Brand style** — say “brand style: Name | colours: … | font: … | mood: …” (saved on this device)\n' +
      '**Faceless Shorts** — say “Faceless Shorts: airline facts” for names, topics, 30s script and editor handoff.';
  }
  function isStudioRequest(text) {
    var s = String(text || '').trim();
    if (/^(studio|film styles?|explainer styles?|blender|faceless shorts?|brand style|my brand style)\b/i.test(s)) return true;
    if (/\bblender\b/i.test(s) && /\b(scene|prompt|setup|checklist)\b/i.test(s) && !/\b(render|make|create|build)\b[^.?!]{0,40}\b(video|animation|movie)\b/i.test(s)) return true;
    if (/^film style\s*\d+\s*[:|-]/i.test(s)) return true;
    if (findFilm(s) && /\b(film|explainer|storyboard)\b/i.test(s) && !/\b(make|render|create|produce)\b[^.?!]{0,60}\b(video|movie|film)\b/i.test(s)) return true;
    if (/\bfaceless\b/i.test(s) && /\b(shorts?|channel|niche|plan|workflow)\b/i.test(s)) return true;
    return false;
  }
  function result(text, storage) {
    var s = String(text || '').trim();
    if (/^(studio|film styles?|explainer styles?)$/i.test(s)) return panel();
    if (/brand style/i.test(s)) return brandResult(s, storage);
    if (/\bfaceless\b/i.test(s) || /^shorts?\s*(niche|plan|workflow)\b/i.test(s)) return shortsResult(s, storage);
    if (/\bblender\b/i.test(s)) return blenderResult(s);
    return filmResult(s, storage);
  }
  root.MemoStudio = { FILM_STYLES: FILM_STYLES, findFilm: findFilm, loadBrand: loadBrand, saveBrand: saveBrand,
    blenderResult: blenderResult, filmResult: filmResult, brandResult: brandResult, shortsResult: shortsResult,
    panel: panel, isStudioRequest: isStudioRequest, result: result, BRAND_KEY: BRAND_KEY, version: 'v145' };
})(typeof window !== 'undefined' ? window : globalThis);
