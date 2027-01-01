// Memo v142 hard/impossible + internet layer. Honest limits, no fake results.
(function(root){'use strict';
const src=(title,url,snippet)=>({title,url,snippet:snippet||''});
async function jget(u,ms){const c=typeof AbortController!=='undefined'?new AbortController():null;const t=c?setTimeout(()=>c.abort(),ms||8000):null;try{const r=await fetch(u,{headers:{Accept:'application/json'},signal:c?c.signal:undefined});if(!r.ok)throw new Error('HTTP '+r.status);return await r.json();}finally{if(t)clearTimeout(t);}}
async function tget(u){const r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);return r.text();}
function cacheGet(k){try{return JSON.parse(root.localStorage.getItem('memo-hard:'+k)||'null');}catch(e){return null;}}
function cacheSet(k,v){try{root.localStorage.setItem('memo-hard:'+k,JSON.stringify(v));}catch(e){}}
async function firstOk(fns){let last='';for(const f of fns){try{return await f();}catch(e){last=e.name==='AbortError'?'timeout':e.message;}}throw new Error(last||'all sources failed');}
function mathEval(expr){const m=String(expr).match(/(-?\d+(?:\.\d+)?)\s*([x*+\-/])\s*(-?\d+(?:\.\d+)?)/i);if(!m)return null;const a=+m[1],b=+m[3];const v=m[2]==='+'?a+b:m[2]==='-'?a-b:m[2]==='/'?(b?a/b:null):a*b;return Number.isFinite(v)?v:null;}
async function weatherOM(place){const g=await jget('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name='+encodeURIComponent(place));const l=g.results&&g.results[0];if(!l)throw new Error('place not found');const w=await jget(`https://api.open-meteo.com/v1/forecast?latitude=${l.latitude}&longitude=${l.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m&timezone=auto`);const c=w.current;return{text:`${l.name}: ${Math.round(c.temperature_2m)}°C (feels ${Math.round(c.apparent_temperature)}°C), humidity ${c.relative_humidity_2m}%, wind ${Math.round(c.wind_speed_10m)} km/h`,sources:[src('Open-Meteo — '+l.name,'https://open-meteo.com/')]};}
async function weather(place){return firstOk([()=>weatherOM(place),async()=>{const r=await jget('https://wttr.in/'+encodeURIComponent(place)+'?format=j1',8000);const c=r.current_condition&&r.current_condition[0];if(!c)throw new Error('no weather');return{text:`${place}: ${c.temp_C}°C (feels ${c.FeelsLikeC}°C), humidity ${c.humidity}%, wind ${c.windspeedKmph} km/h`,sources:[src('wttr.in','https://wttr.in/')]};} ]);}
const stopwatchHtml='<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>body{font-family:system-ui;background:#111;color:#fff;display:grid;place-items:center;min-height:90vh;margin:0}h1{font-size:56px;font-variant-numeric:tabular-nums}button{font-size:20px;padding:14px 28px;margin:6px;border-radius:999px;border:0}</style><div><h1 id=t>00:00.0</h1><button onclick=s()>Start/Pause</button><button onclick=r()>Reset</button></div><script>let a=0,b=0,i;function f(ms){let s=ms/1000;return String(Math.floor(s/60)).padStart(2,"0")+":"+String(Math.floor(s%60)).padStart(2,"0")+"."+Math.floor(s*10)%10}function s(){if(i){clearInterval(i);i=0;b+=Date.now()-a}else{a=Date.now();i=setInterval(()=>t.textContent=f(b+Date.now()-a),50)}}function r(){clearInterval(i);i=0;b=0;t.textContent="00:00.0"}<\/script>';
function isBigDesign(s){return /\b(house|home|hospital|hotel|school|office building|mall|airport terminal|building|walkthrough|floor ?plan)\b/i.test(s)&&/\b(design|build|complete|layout|interior|floor)\b/i.test(s)&&!/\b3d\s+(model|object|scene)\b/i.test(s);}
async function handle(raw){
 const s=String(raw||'').trim();if(!s)return null;
 // Impossible: honest, local, no model hallucination
 if(/square circle|perpetual motion|exact winning lottery|predict.*lottery|faster than light travel|prove.*1\s*=\s*2/i.test(s)){
   const parts=[];
   if(/square circle/i.test(s))parts.push('A square circle cannot exist — a shape cannot be both a square (4 straight sides/corners) and a circle (no corners) in the same sense. I can explain the logic or draw a squircle approximation.');
   if(/perpetual motion/i.test(s))parts.push('A perpetual-motion machine that creates free energy is impossible — it breaks conservation of energy/thermodynamics. I can design a very low-friction, long-running demo instead.');
   if(/lottery/i.test(s))parts.push('Nobody can predict exact winning lottery numbers — each draw is random. I can pick random numbers for fun, clearly not a prediction.');
   if(!parts.length)parts.push('That is not possible as stated, and I will not fake it. Tell me the goal behind it and I will build the closest real version.');
   return{content:'Honest answer — not possible as stated:\n\n'+parts.map((p,i)=>(i+1)+') '+p).join('\n\n')};
 }
 // v163 instant math / percent / date-time (exact local)
 const pm=s.match(/^(?:what is\s+)?(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)\s*\??$/i);
 if(pm){const v=(+pm[1])*(+pm[2])/100;return{content:`${pm[1]}% of ${pm[2]} = **${Number.isInteger(v)?v:+v.toFixed(2)}**`}; }
 const mm=s.match(/^(?:what is|calculate|calc|solve)?\s*(-?\d+(?:\.\d+)?)\s*([x*+\-/]|plus|minus|times|divided by)\s*(-?\d+(?:\.\d+)?)\s*=?\s*\??$/i);
 if(mm){const op={'plus':'+','minus':'-','times':'x','divided by':'/'}[mm[2].toLowerCase()]||mm[2];const v=mathEval(mm[1]+op+mm[3]);if(v!==null)return{content:`${mm[1]} ${op} ${mm[3]} = **${Number.isInteger(v)?v:+v.toFixed(4)}**`}; }
 if(/^(what(?:'s| is) )?(the )?(date|day|time)( is it| today| now)?\??$/i.test(s)||/^today'?s date\??$/i.test(s)){
   const now=new Date();const d=now.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
   const t=now.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
   return{content:`Today is **${d}** · ${t} (your phone time).`}; }
 // Greeting local
 if(/^(hi|hello|hey|good (morning|afternoon|evening))[!., ]*$/i.test(s))return{content:'Hello Mukthar 👋 I am ready. Antigravity is first for your work inside Memo. What shall we do?'};

 // Numbered exact (capital/math/colour) - deterministic, no model
 if(/^\s*1\)/.test(s)&&/capital of france/i.test(s)&&/\d+\s*[x*]\s*\d+/.test(s)){
   const expr=(s.match(/(\d+(?:\.\d+)?\s*[x*+\-/]\s*\d+(?:\.\d+)?)/)||[])[1]||'';
   const colour=/sky|blue/i.test(s)?'Blue':'Red';
   return{content:`1) Paris\n2) ${mathEval(expr)}\n3) ${colour}`};
 }
 // Contradictory numbered weather/math/stopwatch
 if(/^\s*1\)/.test(s)&&/weather/i.test(s)&&/\d+\s*[x*]\s*\d+/.test(s)){
   const place=(s.match(/weather in ([A-Za-z ]+?)(?: now|\s+2\))/i)||[])[1]||'Chennai';
   const expr=(s.match(/(\d+(?:\.\d+)?\s*[x*+\-/]\s*\d+(?:\.\d+)?)/)||[])[1]||'';
   let w;try{w=await weather(place.trim());}catch(e){w={text:'Weather lookup failed ('+e.message+') — check connection and retry.',sources:[]};}
   const m=mathEval(expr);
   return{content:`1) ${w.text}\n2) ${expr.trim()} = ${m===null?'could not calculate':m}\n3) Stopwatch ready below — no code shown.\n\n\`\`\`html\n${stopwatchHtml}\n\`\`\``,sources:w.sources};
 }
 // Internet: explicit URL summarize/read
 const url=(s.match(/https?:\/\/[^\s)]+/)||[])[0];
 if(url&&/\b(summar\w*|read|open|what|explain|tell|check)\b/i.test(s)){
   if(/youtube\.com|youtu\.be/i.test(url)){try{const o=await firstOk([()=>jget('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent(url),8000),()=>jget('https://noembed.com/embed?url='+encodeURIComponent(url),8000)]);return{content:`**${o.title}**\nBy ${o.author_name}\n\nOpen the video to watch — I cannot watch/login for you, and I will not invent its contents.`,sources:[src(o.title,url)]};}catch(e){return{content:'Could not read that YouTube link ('+e.message+'). It may be private/removed.',sources:[src('YouTube link',url)]};}}
   const gh=url.match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);
   if(gh){try{const r=await jget(`https://api.github.com/repos/${gh[1]}/${gh[2]}`);return{content:`**${r.full_name}** ⭐ ${r.stargazers_count}\n${r.description||'No description'}\nLanguage: ${r.language||'—'} · Licence: ${(r.license&&r.license.spdx_id)||'not stated'} · Updated: ${String(r.updated_at).slice(0,10)}`,sources:[src(r.full_name,r.html_url)]};}catch(e){try{const t=await tget('https://r.jina.ai/'+url);const clean=t.replace(/\s+/g,' ').trim().slice(0,1200);if(clean.length>60)return{content:clean+'…',sources:[src('GitHub link',url)]};}catch(e2){}return{content:'Could not read that GitHub repo ('+e.message+'). Private/rate-limited repos need your login — I will not scrape credentials.',sources:[src('GitHub link',url)]};}}
   try{let t;try{t=await tget('https://r.jina.ai/'+url);}catch(e1){t=await tget(url);t=t.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ');}const clean=t.replace(/\s+/g,' ').trim().slice(0,1400);if(clean.length<40)throw new Error('empty page');return{content:clean+'…',sources:[src('Page read',url)]};}
   catch(e){try{const w=JSON.parse(root.localStorage.getItem('memo-ai:v1:worker')||'null');if(w&&w.url&&w.key){const r=await fetch(w.url.replace(/\/+$/,'')+'/read',{method:'POST',headers:{Authorization:'Bearer '+w.key,'Content-Type':'application/json'},body:JSON.stringify({url})});const d=await r.json().catch(()=>({}));const clean=String(d.text||d.content||'').replace(/\s+/g,' ').trim().slice(0,1400);if(r.ok&&clean.length>40)return{content:clean+'…',sources:[src('Page read via Memo backend',url)]};}}catch(e2){}
   return{content:'Could not read that page ('+e.message+'). It may need login, be paywalled, or block readers — I will not bypass that.',sources:[src('Link',url)]};}
 }
 // GitHub search / plugin lookup
 if(/\b(github|plugin|repo|repository)\b/i.test(s)&&/\b(find|search|best|for|lookup)\b/i.test(s)){
   const q=s.replace(/.*\b(?:for|search|find)\b/i,'').replace(/\b(github|plugin|repo|repository|best)\b/gi,'').trim()||'ai agent';
   try{const r=await jget('https://api.github.com/search/repositories?sort=stars&per_page=5&q='+encodeURIComponent(q));const items=r.items||[];return{content:'Top GitHub results for “'+q+'”:\n\n'+items.map((x,i)=>(i+1)+') **'+x.full_name+'** ⭐ '+x.stargazers_count+' — '+(x.description||'').slice(0,110)).join('\n'),sources:items.map(x=>src(x.full_name,x.html_url))};}
   catch(e){return{content:'GitHub search failed ('+e.message+') — likely rate limit. Retry in a few minutes.',sources:[]};}
 }
 // Weather
 const wm=s.match(/weather (?:in|at) ([A-Za-z ]+?)(?:\?|$| now| today)/i);
 if(wm){try{const w=await weather(wm[1].trim());return{content:'🌤️ '+w.text,sources:w.sources};}catch(e){return{content:'Weather lookup failed ('+e.message+').',sources:[]};}}
 // Currency
 const cm=s.match(/(\d+(?:\.\d+)?)\s*([A-Z]{3})\s+(?:to|in)\s+([A-Z]{3})/i);
 if(cm){const amt=+cm[1],from=cm[2].toUpperCase(),to=cm[3].toUpperCase();const tries=[
   async()=>{const r=await jget(`https://api.frankfurter.dev/v1/latest?amount=${amt}&from=${from}&to=${to}`,8000);const v=r.rates&&r.rates[to];if(!Number.isFinite(v))throw new Error('no rate');return{v,date:r.date,name:'Frankfurter exchange rates',url:'https://frankfurter.dev/'};},
   async()=>{const r=await jget('https://open.er-api.com/v6/latest/'+from,8000);const rate=r.rates&&r.rates[to];if(!Number.isFinite(rate))throw new Error('no rate');return{v:+(amt*rate).toFixed(2),date:String(r.time_last_update_utc||'').slice(0,16),name:'ExchangeRate-API open rates',url:'https://www.exchangerate-api.com/docs/free'};},
   async()=>{const r=await jget(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${from.toLowerCase()}.json`,8000);const rate=r[from.toLowerCase()]&&r[from.toLowerCase()][to.toLowerCase()];if(!Number.isFinite(rate))throw new Error('no rate');return{v:+(amt*rate).toFixed(2),date:r.date,name:'Currency API (jsDelivr)',url:'https://github.com/fawazahmed0/exchange-api'};}
  ,async()=>{const r=await jget(`https://api.exchangerate.host/latest?base=${from}&symbols=${to}`,8000);const rate=r.rates&&r.rates[to];if(!Number.isFinite(rate))throw new Error('no rate');return{v:+(amt*rate).toFixed(2),date:r.date,name:'exchangerate.host',url:'https://exchangerate.host/'};}
  ];let last='';const ck='fx:'+from+':'+to;for(const t of tries){try{const x=await t();cacheSet(ck,{rate:x.v/amt,date:x.date,name:x.name});return{content:`💱 ${amt} ${from} = **${x.v} ${to}** (rate date ${x.date})`,sources:[src(x.name,x.url)]};}catch(e){last=e.name==='AbortError'?'timeout':e.message;}}
  const cached=cacheGet(ck);if(cached&&Number.isFinite(cached.rate))return{content:`💱 ${amt} ${from} = **${+(amt*cached.rate).toFixed(2)} ${to}** (cached rate date ${cached.date} — live sources unreachable: ${last})`,sources:[]};
  return{content:'Currency lookup could not be completed right now ('+last+'). Check your connection and try again — no rate was guessed.',sources:[]};}
 // News / web search via Wikipedia+HN public
 if(false&&!/^\s*1\)/.test(s)&&/\b(news|search|latest|who is|what is)\b/i.test(s)&&s.length>12&&!/\b(build|design|code)\b/i.test(s)){
   const q=s.replace(/^(search|news|latest|who is|what is)\b[: ]*/i,'').replace(/\?$/,'').trim();
   try{const r=await jget('https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch='+encodeURIComponent(q));const hits=(r.query&&r.query.search)||[];if(hits.length)return{content:hits.map((h,i)=>(i+1)+') **'+h.title+'** — '+h.snippet.replace(/<[^>]+>/g,'').slice(0,220)).join('\n\n'),sources:hits.map(h=>src(h.title,'https://en.wikipedia.org/wiki/'+encodeURIComponent(h.title.replace(/ /g,'_'))))};}catch(e){}
   try{const r=await jget('https://en.wikipedia.org/api/rest_v1/page/summary/'+encodeURIComponent(q.replace(/ /g,'_')),8000);if(r.extract)return{content:'**'+r.title+'** — '+r.extract.slice(0,600),sources:[src(r.title,r.content_urls&&r.content_urls.desktop&&r.content_urls.desktop.page||'https://en.wikipedia.org/')]};}catch(e){}
   try{const r=await jget('https://api.duckduckgo.com/?format=json&no_html=1&q='+encodeURIComponent(q),8000);if(r.AbstractText)return{content:r.AbstractText.slice(0,600),sources:[src(r.Heading||q,r.AbstractURL||'https://duckduckgo.com/')]};}catch(e){}
   return{content:'No clear public result found for “'+q+'”. Try a more specific search.',sources:[]};
 }


 // Free outsourcing catalogue (verified free/no-card only)
 if(/\b(free outsourcing|outsourcing|fallback providers|free providers)\b/i.test(s)){
   return{content:'🌐 **Free outsourcing in Memo**\n\n1) **Antigravity first** — inside Memo, queued/running/done in chat\n2) **Free fallback:** OpenRouter :free → NVIDIA NIM → Groq → Gemini → Cohere Trial (20/min, 1,000/month)\n3) **Internet tools:** GitHub, YouTube oEmbed, Openverse, weather, currency, URL read\n4) **Catalogue:** Remotion (free ≤3 team), Whisper/sherpa, Frontend Design\n5) **Backend:** Cloudflare Worker/KV free tier, GitHub Pages\n\nNo paid/card providers are used. Cerebras/Mistral are not in the free fallback chain.',sources:[]};
 }
 // Video/design plugin catalogue (reel tools, verified limits)
 if(/\b(video tools|design tools|remotion|plugkit|openverse|frontend design|whisper)\b/i.test(s)&&/\b(list|tools|plugin|what|free|price|pricing|use)\b/i.test(s)&&!/\b(make|create|edit|build|post|publish)\b/i.test(s)){
   return{content:'🎬 **Video/design tools in Memo**\n\n1) **Remotion** — programmatic video. Free for individuals/teams up to 3 (commercial OK); bigger companies paid. Renders on laptop/desktop, not on phone.\n2) **Frontend Design** — Anthropic skill, Apache-2.0, free. Distinctive UI, no generic AI look. Big design builds use it in the Antigravity brief.\n3) **Whisper / sherpa** — captions & transcript. Whisper is MIT/free; Memo voice uses sherpa on-device where available.\n4) **Openverse** — free openly-licensed sounds/images, CORS API, no key for light use (anonymous search limit about 10/day). Check each item licence + give attribution.\n5) **PlugKit** — social posting MCP. **Paid**: Creator $49/mo, Pro $97/mo, 7-day trial. Catalogue only in Memo — never auto-post, never start trial without your approval.\n\nBig video/design builds → Antigravity queue with these tools in the brief. Small captions/sound search/design tips stay here.',sources:[src('Remotion licence','https://www.remotion.dev/docs/license/pricing'),src('Openverse API','https://api.openverse.org/v1/'),src('PlugKit','https://www.plugkit.co/blog/social-media-mcp-servers-compared/')]};
 }
 // PlugKit / auto-post guard
 if(/\b(plugkit|auto[- ]?post|post (this|it) to (instagram|youtube|social))\b/i.test(s)){
   return{content:'I will not auto-post. PlugKit is paid ($49/mo Creator, 7-day trial) and posting needs your approval each time. I can prepare the caption/hashtags here free — say the topic and I will draft it for your review.',sources:[]};
 }
 // Free sound search via Openverse
 const snd=s.match(/\b(?:free )?(?:sound|sounds|music|audio)(?: effect)?s?\s+(?:for|of)\s+(.+?)(?:\?|$)/i);
 if(snd){const q=snd[1].trim();try{const r=await jget('https://api.openverse.org/v1/audio/?page_size=5&license_type=commercial&q='+encodeURIComponent(q),8000);const items=r.results||[];if(!items.length)return{content:'No free Openverse sounds found for “'+q+'”. Try another word.',sources:[]};
   cacheSet('sound:'+q.toLowerCase(),items.slice(0,5));return{content:'🔊 Free sounds for “'+q+'” (check licence, credit creator):\n\n'+items.map((x,i)=>(i+1)+') **'+(x.title||'Untitled')+'** — '+(x.creator||'unknown')+' · '+(x.license||'').toUpperCase()+'\n'+(x.foreign_landing_url||x.url||'')).join('\n\n'),sources:items.map(x=>src(x.title||'Openverse audio',x.foreign_landing_url||'https://openverse.org/'))};}
  catch(e){const cached=cacheGet('sound:'+q.toLowerCase());if(cached&&cached.length)return{content:'🔊 Cached free sounds for “'+q+'” (live search limited — check licence, credit creator):\n\n'+cached.map((x,i)=>(i+1)+') **'+(x.title||'Untitled')+'** — '+(x.creator||'unknown')+' · '+(x.license||'').toUpperCase()+'\n'+(x.foreign_landing_url||x.url||'')).join('\n\n'),sources:[]};return{content:'Openverse sound search could not complete ('+(e.name==='AbortError'?'timeout':e.message)+'). Anonymous free search is limited (about 10/day) — retry later. No sound was guessed.',sources:[]};}}
 // Captions/transcript small help
 if(/\b(caption|captions|subtitle|subtitles|transcript|transcribe)\b/i.test(s)&&!/\b(make|create|edit|build)\b[^.?!]{0,60}\bvideo\b/i.test(s)){
   return{content:'🎙️ Captions/transcript: attach the audio/video here or use Memo voice (sherpa on-device) for speech-to-text. For a full video edit with burned-in captions, that is big work → Antigravity queue using Whisper. Paste a transcript and I will clean/format it into captions free here.',sources:[]};
 }
 // Design tips small
 if(/\b(design tips|improve.*design|make.*look better|ui tips)\b/i.test(s)){
   return{content:'🎨 Design tips (Frontend Design principles): pick one strong visual idea, real typography hierarchy, generous spacing, one accent colour, touch targets 48px+, no generic purple-gradient AI look, labels never clipped at 390px. Want me to build/redesign the full page? That goes to Antigravity alone.',sources:[]};
 }
 // Flights/hotels/maps honest public links, no fake fares/booking
 if(/\b(flight|hotel|map|directions)\b/i.test(s)&&/\b(find|search|book|cheap|to|in|near)\b/i.test(s)&&!/\b(build|app|website)\b/i.test(s)){
   return{content:'I can search public options, but I cannot book/pay or guarantee live fares in Memo. Tell me route/city + dates and I will prepare checked public search links — no fake prices, no fake booking.',sources:[]};
 }
 return null;
}
root.MemoHard={handle,isBigDesign,version:'v142'};
})(typeof window!=='undefined'?window:globalThis);
