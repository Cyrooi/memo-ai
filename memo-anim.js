// Memo v144 animation styles. Own templates. Prompts only here —
// the look comes from an image model + image-to-video / free local motion.
// Never claim a render happened in Memo. Big video -> Antigravity first.
(function (root) {
  'use strict';
  var STYLES = [
    { id:'claymation', n:1, name:'Claymation', color:'#e07856', desc:'Hand-sculpted clay, fingerprints, stop-motion', phrase:'handmade clay stop-motion, fingerprint texture, miniature set, soft studio lighting' },
    { id:'anime', n:2, name:'Anime', color:'#7c6cf0', desc:'Cel shading, expressive eyes, vibrant colour', phrase:'modern anime cel shading, expressive eyes, vibrant flat colours, hand-drawn 2D' },
    { id:'pixel-art', n:3, name:'Pixel Art', color:'#2fbfa5', desc:'16-bit sprites, chunky pixels, retro game', phrase:'16-bit pixel art game sprite, chunky pixels, limited palette, side view' },
    { id:'flat-vector', n:4, name:'Flat Vector', color:'#3b82f6', desc:'Minimal geometric shapes, solid colours', phrase:'flat vector illustration, geometric shapes, solid colours, minimal detail' },
    { id:'comic-book', n:5, name:'Comic Book', color:'#eab308', desc:'Bold ink, halftone dots, dynamic panels', phrase:'comic book ink outlines, halftone dot shading, bold colours, dynamic angle' },
    { id:'3d-animation', n:6, name:'3D Animation', color:'#ec4899', desc:'Animated-film render, soft cinematic light', phrase:'3D animated film render, soft lighting, detailed materials, cinematic' },
    { id:'cartoon', n:7, name:'Cartoon', color:'#f97316', desc:'Classic 2D, thick outlines, squash & stretch', phrase:'classic 2D cartoon, thick outlines, squash and stretch, bright colours' },
    { id:'retro-low-poly', n:8, name:'Retro Low-Poly', color:'#84cc16', desc:'PS1-era polygons, flat-shaded facets', phrase:'retro low-poly 3D game render, flat-shaded polygons, PS1 aesthetic' },
    { id:'storybook', n:9, name:'Storybook', color:'#d97706', desc:'Watercolour, paper texture, warm palette', phrase:'watercolour storybook illustration, paper texture, warm gentle palette' },
    { id:'toy-bricks', n:10, name:'Toy Bricks', color:'#ef4444', desc:'Brick-built miniature, glossy plastic studs', phrase:'toy brick miniature diorama, glossy plastic bricks with studs, tilt-shift photo look' }
  ];
  function find(text) {
    var s = ' ' + String(text || '').toLowerCase().replace(/[-_]/g, ' ') + ' ';
    for (var i = 0; i < STYLES.length; i++) {
      var st = STYLES[i];
      if (s.indexOf(' ' + st.name.toLowerCase() + ' ') >= 0 || s.indexOf(st.id.replace(/-/g, ' ')) >= 0) return st;
    }
    if (/\bclay\b/.test(s)) return STYLES[0];
    if (/\bpixel\b/.test(s)) return STYLES[2];
    if (/\bvector\b/.test(s)) return STYLES[3];
    if (/\bcomic\b/.test(s)) return STYLES[4];
    if (/\blow ?poly\b/.test(s)) return STYLES[7];
    if (/\bbricks?\b/.test(s)) return STYLES[9];
    var m = s.match(/\bstyle\s*(10|[1-9])\b/) || s.match(/^\s*(10|[1-9])\s*[).]/);
    if (m) return STYLES[+m[1] - 1];
    return null;
  }
  function cleanPart(v, fallback) {
    var t = String(v || '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
    return t || fallback;
  }
  // Parse "Animation prompt: Claymation | scene: .. | character: .. | action: .."
  // or free text "claymation prompt: a cat in a bakery waving".
  function parse(text) {
    var s = String(text || '').trim();
    var style = find(s);
    var parts = { style: style, scene: '', character: '', action: '', mood: '' };
    var kv = s.match(/(scene|character|action|mood|setting|lighting)\s*:\s*([^|]+)/gi) || [];
    kv.forEach(function (p) {
      var m = p.match(/(\w+)\s*:\s*(.+)/);
      if (!m) return;
      var k = m[1].toLowerCase();
      if (k === 'setting') k = 'scene';
      if (k === 'lighting') k = 'mood';
      parts[k] = m[2].trim();
    });
    if (!parts.scene && !parts.character) {
      var free = s
        .replace(/^(animation|animate|anim)\s+(prompt|style)?\s*[:|-]?\s*/i, '')
        .replace(new RegExp('^' + (style ? style.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '') + '\\s*(prompt|style|scene)?\\s*[:|-]?\\s*', 'i'), '')
        .replace(/\b(prompt|style)\s*[:|-]\s*/i, '')
        .trim();
      if (free && free.toLowerCase() !== s.toLowerCase()) parts.scene = free;
      else if (style && free) parts.scene = free;
    }
    return parts;
  }
  function buildPrompts(style, input) {
    input = input || {};
    var character = cleanPart(input.character, 'the main character (same outfit and face in every scene)');
    var scene = cleanPart(input.scene, 'a cosy, clearly readable setting');
    var action = cleanPart(input.action, 'one clear, simple action');
    var mood = cleanPart(input.mood, 'warm, cheerful mood and clean lighting');
    var still = 'Create a ' + style.name + ' scene: ' + character + ', ' + action + ', ' + scene + ', ' + mood +
      '. Style: ' + style.phrase + '. Keep the character design identical across scenes. Vertical 9:16, clean composition, no text, no watermark.';
    var motion = 'Animate this image: ' + action + ', smooth seamless loop, camera static, keep the ' + style.name +
      ' look and character design unchanged, no new objects, no text.';
    return { still: still, motion: motion };
  }
  function panel() {
    return '🎞️ **10 animation styles**\n\n' +
      STYLES.map(function (st) { return st.n + ') **' + st.name + '** — ' + st.desc; }).join('\n') +
      '\n\nPick one in **⋯ Options → Animation Styles**, or say e.g. “Claymation prompt: a cat baker waving in a bakery”.\n' +
      'I write the still + motion prompts here. The look itself needs an image model, then motion — I will not fake a render. Big animated video → Antigravity first.';
  }
  function result(text) {
    var p = parse(text);
    if (!p.style) return panel();
    var pr = buildPrompts(p.style, p);
    return '🎞️ **' + p.style.name + ' prompts**\n\n' +
      '**Still image prompt**\n' + pr.still + '\n\n' +
      '**Motion prompt**\n' + pr.motion + '\n\n' +
      'Honest note: these are prompts, not a rendered image/video. Use the still prompt in an image model, then the motion prompt image-to-video — or say “Make a ' + p.style.name + ' video” and Antigravity does the big build first, free fallback next.';
  }
  // Instant local = style list / prompt writing. Big render = Antigravity.
  function isPromptRequest(text) {
    var s = String(text || '').trim();
    if (/^(animation styles?|anim styles?|styles? list|list.*animation)/i.test(s)) return true;
    if (/^animation prompt\s*:/i.test(s)) return true;
    if (find(s) && /\b(prompt|prompts|style|look)\b/i.test(s) && !/\b(make|create|render|generate|produce|edit)\b[^.?!]{0,60}\b(video|reel|animation|clip|movie)\b/i.test(s)) return true;
    return false;
  }
  function isBigVideo(text) {
    var s = String(text || '');
    return /\b(make|create|render|generate|produce|edit|build)\b[^.?!]{0,90}\b(video|reel|short|animation|animated|clip)\b/i.test(s);
  }
  function briefFor(text) {
    var st = find(text);
    if (!st) return 'Animation styles available (pick best fit, say which): ' + STYLES.map(function (x) { return x.name; }).join(', ') + '. Write still prompt then motion prompt using own templates, render free locally (Remotion/HyperFrames/GSAP) where possible, never fake a paid image-to-video render.\n';
    var p = parse(text); var pr = buildPrompts(st, p);
    return 'Animation style: ' + st.name + ' (' + st.phrase + '). Still prompt: ' + pr.still + ' Motion prompt: ' + pr.motion +
      ' Render free locally where possible (Remotion/HyperFrames/GSAP over styled still); clay/3D/toy-bricks are still-led — say so plainly. Never fake a render, no paid image-to-video without approval.\n';
  }
  root.MemoAnim = { STYLES: STYLES, find: find, parse: parse, buildPrompts: buildPrompts, panel: panel, result: result, isPromptRequest: isPromptRequest, isBigVideo: isBigVideo, briefFor: briefFor, version: 'v144' };
})(typeof window !== 'undefined' ? window : globalThis);
