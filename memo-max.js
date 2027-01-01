// Memo Ai v93 — fix-all-at-once: bookings demo/search, connectors,
// GitHub agent status, files/photo/voice help, background status.
// Pure logic, free, no keys, no booking/payment. Mobile-first.
(function () {
  'use strict';
  var CITIES = { chennai:'MAA', delhi:'DEL', mumbai:'BOM', bengaluru:'BLR', bangalore:'BLR', hyderabad:'HYD', kolkata:'CCU', goa:'GOI', dubai:'DXB', singapore:'SIN', london:'LHR', bangkok:'BKK', kuala:'KUL', doha:'DOH', abu:'AUH', sharjah:'SHJ', colombo:'CMB', male:'MLE', kochi:'COK', pune:'PNQ', ahmedabad:'AMD', jaipur:'JAI' };
  function cap(s){return String(s||'').replace(/\b\w/g,function(c){return c.toUpperCase();});}
  function codeFor(name){ var k=String(name||'').trim().toLowerCase().split(/\s+/)[0]; return CITIES[k]||String(name||'').trim().slice(0,3).toUpperCase(); }
  function parseBooking(text){
    var t=String(text||'').trim(), low=t.toLowerCase();
    var hotel=/\b(hotels?|stay|rooms?)\b/.test(low) && !/\b(build|website|demo|app)\b/.test(low);
    var flight=/\b(flights?|fly|ticket|fare)\b/.test(low) && !/\b(build|website|demo|app)\b/.test(low);
    if(!hotel && !flight) return null;
    if(hotel){
      var hm=low.match(/(?:hotels?|stay|rooms?)(?:\s+in|\s+at)?\s+([a-z ]+?)(?:\s+for|\s+on|\s+\d|$)/) || low.match(/\bin\s+([a-z ]+?)(?:\s+for|\s+on|$)/);
      var city=cap((hm&&hm[1]||'Dubai').trim());
      var nights=(low.match(/(\d+)\s*nights?/)||[])[1]||'2';
      return {kind:'hotels',city:city,nights:Number(nights)};
    }
    var fm=low.match(/(?:from\s+)?([a-z]+)\s+(?:to|→|->)\s+([a-z]+)/);
    var from=cap(fm?fm[1]:'Chennai'), to=cap(fm?fm[2]:'Dubai');
    return {kind:'flights',from:from,to:to,fromCode:codeFor(from),toCode:codeFor(to)};
  }
  function bookingAnswer(b){
    if(!b) return null;
    if(b.kind==='hotels'){
      var q=encodeURIComponent('hotels in '+b.city);
      return {provider:'Memo Travel · demo search',sources:[{title:'Google Travel hotels',url:'https://www.google.com/travel/search?q='+q},{title:'MakeMyTrip hotels',url:'https://www.makemytrip.com/hotels/'}],
        content:'🏨 **Hotels in '+b.city+' · '+b.nights+' nights (demo, sample prices)**\n'+
        '- City Centre Hotel — ₹5,499/night · 4.3★ · free cancellation (sample)\n- Palm View Resort — ₹11,999/night · 4.7★ · breakfast (sample)\n- Budget Stay — ₹2,799/night · 4.0★ (sample)\n- Marina Suites — ₹7,299/night · 4.5★ (sample)\n\n'+
        'Real prices/availability: [Google Travel](https://www.google.com/travel/search?q='+q+') · [MakeMyTrip](https://www.makemytrip.com/hotels/)\n'+
        'Memo cannot book or pay — no logged-in browser/payment. Tell me dates + guests + budget and I will narrow the shortlist.'};
    }
    var fq=encodeURIComponent('flights from '+b.from+' to '+b.to);
    return {provider:'Memo Travel · demo search',sources:[{title:'Google Flights',url:'https://www.google.com/travel/flights?q='+fq},{title:'MakeMyTrip flights',url:'https://www.makemytrip.com/flights/'}],
      content:'✈️ **Flights '+b.from+' ('+b.fromCode+') → '+b.to+' ('+b.toCode+') (demo, sample fares)**\n'+
      '- Morning non-stop — ₹18,499 · 4h 30m (sample)\n- Afternoon 1-stop — ₹15,999 · 6h 10m (sample)\n- Evening non-stop — ₹19,999 · 4h 25m (sample)\n\n'+
      'Real fares: [Google Flights](https://www.google.com/travel/flights?q='+fq+') · [MakeMyTrip](https://www.makemytrip.com/flights/)\n'+
      'Memo cannot book or pay — no logged-in browser/payment. Give date + travellers and I will compare options from search.'};
  }
  function command(text){
    var t=String(text||'').trim().toLowerCase().replace(/[?.!]+$/,'');
    if(/^(max|fix all|ladder|score|100 tests|impossible list|what is impossible)$/.test(t)) return 'max';
    if(/^(github status|github agent|repo status)$/.test(t)) return 'github';
    if(/^(connectors|connector status|connect help)$/.test(t)) return 'connectors';
    if(/^(files help|photo help|voice help|media help)$/.test(t)) return 'media';
    if(/^(background status|push status|reminder status|automations)$/.test(t)) return 'background';
    if(parseBooking(t)) return 'booking';
    return '';
  }
  function statusAnswer(kind,state){
    state=state||{};
    if(kind==='github') return '🐙 **GitHub agent**\n'+(state.github?'✅ Token saved on this device — star/fork/Actions ask approval each time.':'⚠️ No token yet — Settings → GitHub: paste a fine-grained token (device only, never in repo).')+
      '\nWorks free: read public repos/files/issues, search code, star/fork with approval, Actions status.\nCannot: shell, deploy from phone, or push without your token + approval. Say a repo name to read it.';
    if(kind==='connectors') return '🔌 **Connectors**\n'+
      '- GitHub: '+(state.github?'✅ connected':'⚠️ add token in Settings')+'\n- Google Gmail/Calendar: '+(state.google?'✅ client ID saved — tap Connect Google':'⚠️ add free Google client ID in Settings, then Connect (read-only)')+
      '\n- Backend publish/sync/push: '+(state.backend?'✅ key saved':'⚠️ optional backend key in Settings')+
      '\n- Free models: '+(state.keysReady||0)+'/4 keys ready, auto-switch on busy/rate-limit\nCannot free: Instagram/WhatsApp/bank logged-in actions, payments, OTP flows.';
    if(kind==='media') return '📎 **Files · photo · voice**\n- Attach PDF/text/CSV/photo with **+** — Memo reads, OCRs and chunk-ranks long files, answers from them.\n- Photo: vision model first (Gemini/OpenRouter/NVIDIA), OCR fallback. Ask “describe this photo”.\n- Voice: mic dictation + voice note (Groq/Gemini), sherpa offline after one ~44 MB download on mobile data, replies spoken en-IN.\n- Make: tables → CSV/Excel, docs → Word, decks → Slides, builds → HTML/zip/Publish link.\nTip: one clear photo/file per ask works best on mobile data.';
    if(kind==='background') return '⏰ **Background**\n- Push: '+(state.pushReady?'✅ notifications allowed':'⚠️ install Memo to home screen, Settings → Enable push reminders')+
      '\n- Reminders/tasks: saved on device, sync via backend if key saved; cron checks every 15 min server-side.\n- Offline: knowledge, airports, cached answers, tasks/memory work with no data.\nCannot free: 24/7 agent while phone off, logged-in site checks, phone control.';
    return '🚀 **Memo Max — fix all at once**\nStrong now: chat, world data, browsing+ sources, mobile builds, memory/tasks, plugins, prompt shorthands, multi-tool, self-test, offline, typing speed.\n'+
      'Try: **find hotels in Dubai** · **flights Chennai to Dubai** · **github status** · **connectors** · **files help** · **background status** · **self test**\n'+
      'Honest impossible free: logged-in browser/bookings/payments/OTP, Gmail without your Google connect, shell/deploy agent, frontier-model quality every time, unlimited free quota, replacing Muse 100%.';
  }
  window.MemoMax={parseBooking:parseBooking,bookingAnswer:bookingAnswer,command:command,statusAnswer:statusAnswer,codeFor:codeFor};
})();
