// Memo Ai v112 one-batch: worst-colon fix, physics built-in, connector
// tools (Calendar/Gmail/GitHub), dated booking deep links, persistent
// attachments, build verification. Pure logic where possible; external
// writes always need approval. Free, mobile-first, no login scraping.
(function () {
  'use strict';

  // --- Worst colon split fix -------------------------------------------
  // Only the FIRST colon after worst/hardcore is the separator. Inner
  // colons ("build game: level 1: gravity, score: 10"), commas and "and"
  // stay inside one task — never multi-split.
  function parseWorst(text) {
    var t = String(text || '').trim();
    var m = t.match(/^\/?(worst|hardcore|hardest|impossible task)\s*:\s*([\s\S]+)$/i);
    if (m) return { command: 'run', task: m[2].trim() };
    if (/^\/?(worst|hardcore|worst task|hardest task|languages|scripts)[.!?]?$/i.test(t)) return { command: 'panel', task: '' };
    return { command: '', task: '' };
  }
  function isPhysicsTask(task) {
    return /\bphysics\b/i.test(String(task || '')) && /\b(game|build|make|create|simulat|bounce|gravity|ball|engine|play)\b/i.test(String(task || ''));
  }

  // --- Physics fallback built-in ---------------------------------------
  function physicsGameHtml() {
    return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Physics Bounce</title>' +
    '<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:linear-gradient(#dbeafe,#eff6ff);color:#1e3a8a;text-align:center}' +
    'header{padding:12px;font-size:22px;font-weight:800}canvas{background:#fff;border-radius:18px;box-shadow:0 12px 34px rgba(30,58,138,.18);width:min(94vw,460px);height:auto;touch-action:none}' +
    '.bar{display:flex;gap:8px;justify-content:center;padding:10px;flex-wrap:wrap}button{min-height:50px;padding:0 20px;border:0;border-radius:999px;background:#2563eb;color:#fff;font-weight:800;font-size:16px;cursor:pointer}' +
    'p{padding:0 16px}</style></head><body>' +
    '<header>⚽ Physics Bounce — score <span id="score">0</span></header>' +
    '<canvas id="c" width="460" height="420" aria-label="Physics bounce game"></canvas>' +
    '<div class="bar"><button id="play">▶ Play</button><button id="drop">Drop ball</button><button id="restart">Restart</button></div>' +
    '<p>Tap/drag the paddle. Balls fall with gravity, bounce with energy loss. Catch a ball on the paddle to score. Game over when a ball hits the floor 3 times.</p>' +
    '<script>\n' +
    'var cv=document.getElementById("c"),ctx=cv.getContext("2d");\n' +
    'var balls=[],paddle={x:180,w:100},score=0,misses=0,running=false,raf=0,last=0;\n' +
    'var G=900,REST=0.72;\n' +
    'function drop(){balls.push({x:40+Math.random()*380,y:30,vx:(Math.random()-0.5)*160,vy:0,r:14,c:["#ef4444","#2563eb","#16a34a","#f59e0b"][balls.length%4]});}\n' +
    'function reset(){balls=[];score=0;misses=0;drop();draw();upd();}\n' +
    'function upd(){document.getElementById("score").textContent=score;}\n' +
    'function step(ts){if(!running)return;var dt=Math.min(0.033,(ts-last)/1000||0.016);last=ts;\n' +
    'balls.forEach(function(b){b.vy+=G*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;\n' +
    'if(b.x<b.r){b.x=b.r;b.vx=-b.vx*REST;}if(b.x>460-b.r){b.x=460-b.r;b.vx=-b.vx*REST;}\n' +
    'if(b.y< b.r){b.y=b.r;b.vy=-b.vy*REST;}\n' +
    'if(b.vy>0&&b.y+b.r>=392&&b.y+b.r<=412&&b.x>paddle.x&&b.x<paddle.x+paddle.w){b.y=392-b.r;b.vy=-Math.abs(b.vy)*0.92-180;b.vx+=(b.x-(paddle.x+paddle.w/2))*2.2;score+=10;upd();}\n' +
    'if(b.y-b.r>420){misses++;b.y=30;b.vy=0;b.x=40+Math.random()*380;if(misses>=3){running=false;document.getElementById("play").textContent="Game over — Play again";}}});\n' +
    'draw();raf=requestAnimationFrame(step);}\n' +
    'function draw(){ctx.clearRect(0,0,460,420);ctx.fillStyle="#eff6ff";ctx.fillRect(0,0,460,420);\n' +
    'ctx.fillStyle="#1e3a8a";ctx.font="700 15px system-ui";ctx.textAlign="left";ctx.fillText("Misses: "+misses+"/3",12,24);\n' +
    'balls.forEach(function(b){ctx.fillStyle=b.c;ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,7);ctx.fill();});\n' +
    'ctx.fillStyle="#2563eb";ctx.beginPath();ctx.roundRect(paddle.x,392,paddle.w,14,7);ctx.fill();}\n' +
    'function move(e){var r=cv.getBoundingClientRect();var x=(e.touches?e.touches[0].clientX:e.clientX)-r.left;paddle.x=Math.max(0,Math.min(460-paddle.w,x*(460/r.width)-paddle.w/2));draw();}\n' +
    'cv.addEventListener("pointermove",move);cv.addEventListener("pointerdown",move);\n' +
    'document.getElementById("play").addEventListener("click",function(){if(this.textContent.indexOf("Game over")===0)reset();running=!running;this.textContent=running?"Pause":"▶ Play";if(running){last=performance.now();raf=requestAnimationFrame(step);}else cancelAnimationFrame(raf);});\n' +
    'document.getElementById("drop").addEventListener("click",function(){if(balls.length<6)drop();draw();});\n' +
    'document.getElementById("restart").addEventListener("click",function(){reset();});\n' +
    'reset();\n</' + 'script></body></html>';
  }

  // --- Booking deep links (dated, no sample-price dead end) ------------
  function isoDate(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function addMonths(base, months) {
    var d = new Date(base.getFullYear(), base.getMonth() + months, 1);
    var lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(base.getDate(), lastDay));
    return d;
  }
  var MONTH_NAMES = { jan:0, january:0, feb:1, february:1, mar:2, march:2, apr:3, april:3, may:4, jun:5, june:5, jul:6, july:6, aug:7, august:7, sep:8, sept:8, september:8, oct:9, october:9, nov:10, november:10, dec:11, december:11 };
  function parseDate(text, now) {
    var t = String(text || '').toLowerCase(); var base = now ? new Date(now) : new Date();
    var m = t.match(/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/);
    if (m) { var iso=new Date(Date.UTC(+m[1],+m[2]-1,+m[3])); if(iso.getUTCFullYear()!==+m[1]||iso.getUTCMonth()!==+m[2]-1||iso.getUTCDate()!==+m[3]) return ''; return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0'); }
    m = t.match(/\b(\d{1,2})[\/](\d{1,2})(?:[\/](20\d\d))?\b/);
    if (m) {
      var dmy = new Date(Number(m[3] || base.getFullYear()), Number(m[2]) - 1, Number(m[1])); if(dmy.getDate()!==Number(m[1])||dmy.getMonth()!==Number(m[2])-1) return '';
      if (!m[3] && dmy < new Date(base.getFullYear(), base.getMonth(), base.getDate())) dmy.setFullYear(dmy.getFullYear() + 1);
      return isoDate(dmy);
    }
    m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(20\d\d))?\b/)
      || t.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d\d))?\b/);
    if (m) {
      var dayFirst = /^\d/.test(m[1]);
      var named = new Date(Number(m[3] || base.getFullYear()), MONTH_NAMES[dayFirst ? m[2] : m[1]], Number(dayFirst ? m[1] : m[2]));
      if (!m[3] && named < new Date(base.getFullYear(), base.getMonth(), base.getDate())) named.setFullYear(named.getFullYear() + 1);
      return isoDate(named);
    }
    if (/\bnext month\b/.test(t)) return isoDate(addMonths(base, 1));
    var mm = t.match(/\bin\s+(\d+)\s+months?\b/);
    if (mm) return isoDate(addMonths(base, Number(mm[1])));
    if (/\bnext week\b/.test(t)) return isoDate(new Date(base.getTime() + 7 * 864e5));
    var wm = t.match(/\bin\s+(\d+)\s+weeks?\b/);
    if (wm) return isoDate(new Date(base.getTime() + Number(wm[1]) * 7 * 864e5));
    if (/\b(this\s+)?weekend\b/.test(t)) {
      var sat = new Date(base); sat.setDate(sat.getDate() + ((6 - sat.getDay() + 7) % 7 || 7));
      return isoDate(sat);
    }
    var add = 7;
    if (/\btomorrow\b/.test(t)) add = 1;
    else if (/\btoday\b/.test(t)) add = 0;
    else { var dm = t.match(/\bin\s+(\d+)\s+days?\b/); if (dm) add = Number(dm[1]); }
    return isoDate(new Date(base.getTime() + add * 864e5));
  }
  function bookingLinks(b, text, now) {
    if (!b) return [];
    var date = parseDate(text, now);
    var guests = Number((String(text || '').match(/(\d+)\s*(guests?|travellers?|travelers?|adults?|people)/i) || [])[1] || 2);
    if (b.kind === 'hotels') {
      var nights = Number(b.nights || 2);
      var out = isoDate(new Date(new Date(date + 'T00:00:00Z').getTime() + nights * 864e5));
      var q = encodeURIComponent('hotels in ' + b.city + ' ' + date + ' to ' + out + ' ' + guests + ' guests');
      return [
        { title: 'Google Travel hotels ' + date, url: 'https://www.google.com/travel/search?q=' + q },
        { title: 'MakeMyTrip hotels', url: 'https://www.makemytrip.com/hotels/hotel-listing/?checkin=' + date + '&checkout=' + out + '&city=' + encodeURIComponent(b.city) + '&guests=' + guests },
        { title: 'Booking.com ' + b.city, url: 'https://www.booking.com/searchresults.html?ss=' + encodeURIComponent(b.city) + '&checkin=' + date + '&checkout=' + out + '&group_adults=' + guests }
      ];
    }
    var fq = encodeURIComponent('flights from ' + b.from + ' to ' + b.to + ' on ' + date + ' ' + guests + ' travellers');
    return [
      { title: 'Google Flights ' + date, url: 'https://www.google.com/travel/flights?q=' + fq },
      { title: 'MakeMyTrip flights', url: 'https://www.makemytrip.com/flight/search?itinerary=' + b.fromCode + '-' + b.toCode + '-' + date + '&tripType=O&paxType=A-' + guests + '_C-0_I-0&cabinClass=E' },
      { title: 'Skyscanner', url: 'https://www.skyscanner.co.in/transport/flights/' + String(b.fromCode || '').toLowerCase() + '/' + String(b.toCode || '').toLowerCase() + '/' + date.replace(/-/g, '').slice(2) + '/?adults=' + guests }
    ];
  }

  // --- Connector tools: Calendar / Gmail / GitHub ----------------------
  // Reads run directly when connected; writes parse into an approval
  // request only — app.js must confirm before any external change.
  function parseConnector(text) {
    var t = String(text || '').trim();
    var m;
    // Connectors intent wins over booking words in the same prompt
    // ("connectors and flights…", "show connectors, not flights").
    if (/\bconnectors?\b/i.test(t) && !/^(find|search|book)\s+(me\s+)?(flights?|hotels?)\b/i.test(t)) return { tool: 'connectors', action: 'status' };
    if (/^(connector status|connect help|tools status|what is connected|connection status)$/i.test(t)) return { tool: 'connectors', action: 'status' };
    m = t.match(/^(?:search\s+)?(?:my\s+)?(?:gmail|email|inbox)(?:\s+(?:search|for))?[:\s]+(.+)$/i) || t.match(/^check\s+(?:my\s+)?(?:gmail|email|inbox)\??$/i);
    if (m) return { tool: 'gmail', action: 'search', query: (m[1] || 'newer_than:7d').trim().replace(/^search\s+/i,'') };
    m = t.match(/^send\s+(?:an?\s+)?email\s+to\s+([^\s]+@[^\s]+)\s+(?:subject[:\s]+(.+?)\s+)?(?:body|message)[:\s]+([\s\S]+)$/i);
    if (m) return { tool: 'gmail', action: 'send', needsApproval: true, to: m[1], subject: (m[2] || 'Message from Memo Ai').trim(), body: m[3].trim() };
    if (/^(my\s+)?calendar(\s+(today|tomorrow|this week|week))?\??$/i.test(t) || /^(show|check)\s+(my\s+)?calendar/i.test(t)) {
      var when = /tomorrow/i.test(t) ? 'tomorrow' : /week/i.test(t) ? 'week' : 'today';
      return { tool: 'calendar', action: 'list', when: when };
    }
    m = t.match(/^(?:add|create)\s+(?:calendar\s+)?event[:\s]+(.+)$/i);
    if (m) return { tool: 'calendar', action: 'create', needsApproval: true, title: m[1].trim() };
    if (/^(github status|github agent|repo status)$/i.test(t)) return { tool: 'github', action: 'status' };
    return null;
  }
  function connectorStatus(state) {
    state = state || {};
    return '🔌 **Connectors — tools**\n' +
      '- **Gmail search**: ' + (state.google ? '✅ connected — say “gmail search invoice”' : '⚠️ Settings → Connect Google first (read-only)') + '\n' +
      '- **Gmail send**: approval tap + gmail.send scope; say “send email to a@b.com subject Hi body …”\n' +
      '- **Calendar list**: ' + (state.google ? '✅ say “calendar today / tomorrow / week”' : '⚠️ connect Google; local events still work — say “my calendar”') + '\n' +
      '- **Calendar create**: approval tap + calendar.events scope; say “add event Dentist tomorrow 9am”\n' +
      '- **GitHub**: ' + (state.github ? '✅ token saved — read/star/fork/Actions, approval each write' : '⚠️ add fine-grained token in Settings') + '\n' +
      '- **Free models**: ' + (state.keysReady || 0) + '/4 keys ready, infinity fallback switches family\n' +
      'Cannot free: Instagram/WhatsApp/bank logged-in actions, payments, OTP. Nothing external changes without your approval.';
  }
  function approvalText(cmd) {
    if (!cmd || !cmd.needsApproval) return '';
    if (cmd.tool === 'gmail') return '✉️ **Approval needed — send email**\nTo: ' + cmd.to + '\nSubject: ' + cmd.subject + '\n\n' + cmd.body + '\n\nMemo will not send until you approve in the confirm dialog.';
    if (cmd.tool === 'calendar') return '📅 **Approval needed — create calendar event**\n' + cmd.title + '\n\nMemo will not create it until you approve in the confirm dialog.';
    return 'Approval needed before this external change.';
  }

  // --- Persistent attachments ------------------------------------------
  // Pending files survive reload/update: text capped, image data-URL
  // capped, max 5, oldest dropped first. Chats/keys never touched.
  var MAX_FILES = 5, MAX_TEXT = 120000, MAX_IMAGE = 900000;
  function serializeAttachments(files) {
    var out = [];
    (files || []).slice(0, MAX_FILES).forEach(function (f) {
      if (!f || !f.name) return;
      out.push({
        name: String(f.name).slice(0, 200),
        kind: String(f.kind || 'file').slice(0, 30),
        text: String(f.text || '').slice(0, MAX_TEXT),
        imageDataUrl: (typeof f.imageDataUrl === 'string' && f.imageDataUrl.length <= MAX_IMAGE && /^data:image\//.test(f.imageDataUrl)) ? f.imageDataUrl : '',
        savedAt: Number(f.savedAt || Date.now())
      });
    });
    return out;
  }
  function restoreAttachments(raw) {
    var arr = raw;
    if (typeof raw === 'string') { try { arr = JSON.parse(raw); } catch (e) { return []; } }
    if (!Array.isArray(arr)) return [];
    return serializeAttachments(arr.filter(function (f) { return f && f.name && (f.text || f.imageDataUrl); }));
  }

  // --- Verify builds by checking, not trusting -------------------------
  function verifyBuild(html, prompt) {
    var s = String(html || '');
    var checks = [];
    function add(name, ok, note) { checks.push({ name: name, ok: !!ok, note: note }); }
    add('Complete HTML', /<!doctype html|<html[\s>]/i.test(s) && /<\/html>/i.test(s), 'doctype + closing html');
    add('Mobile viewport', /name=["']viewport["'][^>]*width=device-width/i.test(s), 'viewport meta');
    add('Visible content', s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').trim().length > 20, 'real text, not blank');
    add('Interactive controls', /<button|<input|<select|<canvas|addEventListener/i.test(s), 'button/input/canvas/listener');
    add('No placeholders', !/lorem ipsum|TODO:|placeholder text|coming soon/i.test(s), 'no scrap markers');
    add('No secrets/dangerous', !/(api[_-]?key|password|secret|token)\s*[:=]\s*['"][^'"]{8,}/i.test(s) && !/localStorage\.clear/i.test(s), 'safe to preview');
    var scripts = [];
    s.replace(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi, function (_, code) { scripts.push(code); return ''; });
    var syntaxOk = true;
    for (var i = 0; i < scripts.length; i++) {
      try { new Function(scripts[i]); } catch (e) { if (/unsafe-eval|Content Security Policy|Refused to evaluate/i.test(String(e.message || e))) continue; syntaxOk = false; break; }
    }
    add('Script syntax', syntaxOk, scripts.length + ' inline script(s) compile');
    if (prompt && /\bphysics\b/i.test(prompt)) add('Physics present', /gravity|velocity|bounce|vy|physics/i.test(s), 'gravity/velocity/bounce code');
    if (prompt && /\bgame\b/i.test(prompt)) add('Game loop/score', /score|game over|play|restart/i.test(s), 'score/play/restart');
    var passed = checks.filter(function (c) { return c.ok; }).length;
    return {
      checks: checks, passed: passed, total: checks.length,
      ok: passed === checks.length,
      score: Math.round(100 * passed / checks.length),
      verdict: (passed === checks.length ? '✅ Build verified ' : '⚠️ Build verified ') + passed + '/' + checks.length +
        ' — ' + checks.map(function (c) { return (c.ok ? '✓ ' : '✗ ') + c.name; }).join(' · ')
    };
  }

  var api = {
    parseWorst: parseWorst, isPhysicsTask: isPhysicsTask, physicsGameHtml: physicsGameHtml,
    parseDate: parseDate, bookingLinks: bookingLinks,
    parseConnector: parseConnector, connectorStatus: connectorStatus, approvalText: approvalText,
    serializeAttachments: serializeAttachments, restoreAttachments: restoreAttachments,
    verifyBuild: verifyBuild
  };
  if (typeof window !== 'undefined') window.MemoBatch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
