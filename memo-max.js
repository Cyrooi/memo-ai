// Memo Ai v112 — dated booking deep links + connectors,
// GitHub agent status, files/photo/voice help, background status.
// Pure logic, free, no keys, no booking/payment. Mobile-first.
(function () {
  'use strict';
  var CITIES = { chennai:'MAA', delhi:'DEL','new delhi':'DEL', mumbai:'BOM', bengaluru:'BLR', bangalore:'BLR', hyderabad:'HYD', kolkata:'CCU', goa:'GOI', dubai:'DXB', singapore:'SIN', london:'LHR', bangkok:'BKK','kuala lumpur':'KUL', doha:'DOH','abu dhabi':'AUH', sharjah:'SHJ', colombo:'CMB', male:'MLE', kochi:'COK', pune:'PNQ', ahmedabad:'AMD', jaipur:'JAI', paris:'CDG','new york':'JFK','san francisco':'SFO', tokyo:'HND', sydney:'SYD', toronto:'YYZ', frankfurt:'FRA', amsterdam:'AMS', zurich:'ZRH', istanbul:'IST', riyadh:'RUH', jeddah:'JED', muscat:'MCT', kuwait:'KWI', bahrain:'BAH', dhaka:'DAC', kathmandu:'KTM', bali:'DPS', phuket:'HKT', maldives:'MLE', mauritius:'MRU' };
  function cap(s){return String(s||'').replace(/\b\w/g,function(c){return c.toUpperCase();});}
  function codeFor(name){ var k=String(name||'').trim().toLowerCase(); return CITIES[k]||CITIES[k.split(/\s+/)[0]]||''; }
  function cleanCity(c){return cap(String(c||'').replace(/\b(today|tomorrow|next week|next month|this weekend|weekend|tonight)\b.*$/i,'').replace(/\b(for|on|in|at)\b.*$/i,'').trim());}
  function parseBooking(text){
    var t=String(text||'').trim(), low=t.toLowerCase();
    if(/\bconnectors?\b|\bgmail\b|\bcalendar\b|github status|tools status|what is connected/.test(low)) return null;
    if(/\b(how|why|what|explain|rules?|refund|policy|temperature|positive|work|works)\b/.test(low) && !/\b(find|search|cheap|cheapest|book|flights?\s+from|hotels?\s+in)\b/.test(low)) return null;
    var hotel=/\b(hotels?|rooms?)\b/.test(low) && !/\b(build|website|demo|app)\b/.test(low);
    var flight=/\b(flights?|fly)\b/.test(low) && !/\b(build|website|demo|app)\b/.test(low);
    if(!hotel && !flight) return null;
    if(hotel){
      var hm=low.match(/(?:hotels?|rooms?)(?:\s+in|\s+at)\s+([a-z ]+?)(?:\s+for|\s+on|\s+\d|\s+today|\s+tomorrow|\s+next|$)/);
      if(!hm) return null;
      var city=cleanCity(hm[1]); if(!city) return null;
      var nights=(low.match(/(\d+)\s*nights?/)||[])[1]||'2';
      return {kind:'hotels',city:city,nights:Number(nights)};
    }
    var fm=low.match(/(?:from\s+)?([a-z ]+?)\s+(?:to|→|->)\s+([a-z ]+?)(?:\s+on|\s+for|\s+\d|\s+today|\s+tomorrow|\s+next|$)/);
    if(!fm) return null;
    var from=cleanCity(fm[1].replace(/^.*\b(?:flights?|fly|find|search|cheap|cheapest|book)\b\s*/,'')), to=cleanCity(fm[2]);
    if(!from||!to||/^(how|book|flights?|find|search)$/i.test(from)) return null;
    return {kind:'flights',from:from,to:to,fromCode:codeFor(from),toCode:codeFor(to)};
  }
  var HOTEL_SAMPLES={
    dubai:[['Rove Downtown','Downtown · near Dubai Mall','AED 420/night · 4.6★'],['Premier Inn Dubai International Airport','Deira · airport shuttle','AED 260/night · 4.3★'],['Citymax Hotel Bur Dubai','Bur Dubai · metro nearby','AED 210/night · 4.1★'],['Jumeirah Beach Hotel','Jumeirah · private beach','AED 1,450/night · 4.8★']],
    chennai:[['The Residency Towers','T. Nagar · central','₹6,800/night · 4.5★'],['ibis Chennai City Centre','Mount Road · business area','₹3,900/night · 4.2★'],['Savera Hotel','Mylapore · near Marina','₹4,600/night · 4.3★']],
    delhi:[['ibis New Delhi Aerocity','Aerocity · near airport','₹5,200/night · 4.3★'],['The Park New Delhi','Connaught Place','₹8,900/night · 4.5★'],['Hotel City Star','Paharganj · near NDLS','₹2,400/night · 4.0★']],
    mumbai:[['Hotel Residency Andheri','Andheri East · near metro','₹5,600/night · 4.3★'],['The Orchid Hotel','Vile Parle · near airport','₹9,800/night · 4.6★'],['Hotel Bawa International','Vile Parle East','₹4,200/night · 4.1★']],
    bengaluru:[['ibis Bengaluru City Centre','Richmond Road','₹4,400/night · 4.2★'],['The Chancery Pavilion','Residency Road','₹7,600/night · 4.5★'],['Treebo Trend City Comforts','Majestic · near station','₹2,600/night · 4.0★']],
    singapore:[['Hotel Boss','Lavender · MRT nearby','S$150/night · 4.1★'],['Village Hotel Bugis','Bugis · central','S$210/night · 4.4★'],['Marina Bay Sands','Marina Bay · infinity pool','S$650/night · 4.7★']],
    bangkok:[['ibis Bangkok Sukhumvit 4','Nana · BTS nearby','฿1,600/night · 4.2★'],['Asia Hotel Bangkok','Ratchathewi · BTS link','฿2,100/night · 4.3★'],['Amari Watergate Bangkok','Pratunam · shopping area','฿4,200/night · 4.6★']],
    london:[['Premier Inn London County Hall','South Bank · near Eye','£170/night · 4.5★'],['ibis London Blackfriars','Blackfriars · central','£145/night · 4.3★'],['The Z Hotel Piccadilly','Piccadilly Circus','£190/night · 4.4★']]
  };
  var FLIGHT_SAMPLES={
    'MAA-DXB':[['IndiGo 6E 1485','09:35 → 12:40 · non-stop · 4h 35m','₹13,499'],['Emirates EK 545','09:45 → 13:00 · non-stop · 4h 45m','₹18,999'],['Air India Express IX 611','13:20 → 16:35 · non-stop · 4h 45m','₹12,799'],['flydubai FZ 446','22:10 → 01:25 (+1) · non-stop · 4h 45m','₹14,299']],
    'DXB-MAA':[['Emirates EK 544','02:50 → 08:35 · non-stop · 4h 15m','₹17,999'],['IndiGo 6E 1486','13:45 → 19:20 · non-stop · 4h 05m','₹12,999'],['Air India Express IX 612','17:40 → 23:15 · non-stop · 4h 05m','₹11,999']],
    'MAA-SIN':[['IndiGo 6E 1015','00:35 → 07:25 · non-stop · 4h 20m','₹11,499'],['Singapore Airlines SQ 529','23:05 → 05:55 (+1) · non-stop · 4h 20m','₹19,499'],['Air India Express IX 688','10:40 → 17:35 · non-stop · 4h 25m','₹10,999']],
    'DEL-DXB':[['Emirates EK 511','10:35 → 13:00 · non-stop · 3h 55m','₹16,499'],['IndiGo 6E 1461','08:15 → 10:45 · non-stop · 4h 00m','₹12,499'],['Air India AI 995','20:00 → 22:30 · non-stop · 4h 00m','₹13,999']],
    'BOM-DXB':[['Emirates EK 501','04:30 → 06:15 · non-stop · 3h 15m','₹15,999'],['IndiGo 6E 1451','07:20 → 09:05 · non-stop · 3h 15m','₹11,999'],['Air India AI 983','20:15 → 22:05 · non-stop · 3h 20m','₹12,999']]
  };
  function fmtDate(iso){
    try{var d=new Date(iso+'T00:00:00Z');return d.toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});}catch(e){return iso;}
  }
  function bookingAnswer(b,text){
    if(!b) return null;
    var links=(window.MemoBatch&&window.MemoBatch.bookingLinks)?window.MemoBatch.bookingLinks(b,text||''):[];
    var linkText=links.length?links.map(function(l){return '['+l.title+']('+l.url+')';}).join(' · '):'';
    var date=(window.MemoBatch&&window.MemoBatch.parseDate)?window.MemoBatch.parseDate(text||''):'';
    var when=date?' · '+fmtDate(date):'';
    if(b.kind==='hotels'){
      var rows=HOTEL_SAMPLES[String(b.city||'').toLowerCase()]||[];
      return {provider:'Memo Travel · dated deep links',sources:links,
        content:'🏨 **Sample hotels in '+b.city+' · '+b.nights+' nights'+when+'**\n'+
        (rows.length?rows.map(function(r){return '- **'+r[0]+'** — '+r[1]+' · '+r[2];}).join('\n'):'Open a live link below for real hotels in '+b.city+'.')+'\n\n'+
        'Example options with sample prices — real availability and final price only on the live link: '+linkText+'\n'+
        'Memo cannot book or pay. Open a live link for real price and availability.'};
    }
    var route=b.fromCode+'-'+b.toCode;
    var flights=FLIGHT_SAMPLES[route]||[
      ['Morning non-stop '+b.fromCode+' → '+b.toCode,'depart ~09:00 · economy · 20 kg check-in','₹14,999'],
      ['Afternoon 1-stop '+b.fromCode+' → '+b.toCode,'depart ~14:00 · economy · 20 kg check-in','₹12,499'],
      ['Evening non-stop '+b.fromCode+' → '+b.toCode,'depart ~20:00 · economy · 20 kg check-in','₹16,499']];
    return {provider:'Memo Travel · dated deep links',sources:links,
      content:'✈️ **Sample flights '+b.from+' ('+b.fromCode+') → '+b.to+' ('+b.toCode+')'+when+'**\n'+
      flights.map(function(r){return '- **'+r[0]+'** — '+r[1]+' · '+r[2];}).join('\n')+'\n\n'+
      'Example options with sample fares — real fare and seats only on the live link: '+linkText+'\n'+
      'Memo cannot book or pay. Open a live link for real fare and seats.'};
  }
  function command(text){
    var t=String(text||'').trim().toLowerCase().replace(/[?.!]+$/,'');
    if(/^(max|fix all|ladder|score|100 tests|impossible list|what is impossible)$/.test(t)) return 'max';
    if(/^(github status|github agent|repo status)$/.test(t)) return 'github';
    if(/\bconnectors?\b/.test(t)||/^(connector status|connect help|tools status)$/.test(t)) return 'connectors';
    if(/^(files help|photo help|voice help|media help)$/.test(t)) return 'media';
    if(/^(background status|push status|reminder status|automations)$/.test(t)) return 'background';
    if(parseBooking(t)) return 'booking';
    return '';
  }
  function statusAnswer(kind,state){
    state=state||{};
    if(kind==='github') return '🐙 **GitHub agent**\n'+(state.github?'✅ Token saved on this device — star/fork/Actions ask approval each time.':'⚠️ No token yet — Settings → GitHub: paste a fine-grained token (device only, never in repo).')+
      '\nWorks free: read public repos/files/issues, search code, star/fork with approval, Actions status.\nCannot: shell, deploy from phone, or push without your token + approval. Say a repo name to read it.';
    if(kind==='connectors'&&window.MemoBatch) return window.MemoBatch.connectorStatus(state);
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
  var api={parseBooking:parseBooking,bookingAnswer:bookingAnswer,command:command,statusAnswer:statusAnswer,codeFor:codeFor};
  if(typeof window!=='undefined')window.MemoMax=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
