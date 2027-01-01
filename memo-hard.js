// Memo v138 hard/impossible + internet layer. Honest limits, no fake results.
(function(root){'use strict';
const src=(title,url,snippet)=>({title,url,snippet:snippet||''});
async function jget(u){const r=await fetch(u,{headers:{Accept:'application/json'}});if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}
async function tget(u){const r=await fetch(u);if(!r.ok)throw new Error('HTTP '+r.status);return r.text();}
function mathEval(expr){const m=String(expr).match(/(-?\d+(?:\.\d+)?)\s*([x*+\-/])\s*(-?\d+(?:\.\d+)?)/i);if(!m)return null;const a=+m[1],b=+m[3];const v=m[2]==='+'?a+b:m[2]==='-'?a-b:m[2]==='/'?(b?a/b:null):a*b;return Number.isFinite(v)?v:null;}
async function weather(place){const g=await jget('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name='+encodeURIComponent(place));const l=g.results&&g.results[0];if(!l)throw new Error('place not found');const w=await jget(`https://api.open-meteo.com/v1/forecast?latitude=${l.latitude}&longitude=${l.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m&timezone=auto`);const c=w.current;return{text:`${l.name}: ${Math.round(c.temperature_2m)}°C (feels ${Math.round(c.apparent_temperature)}°C), humidity ${c.relative_humidity_2m}%, wind ${Math.round(c.wind_speed_10m)} km/h`,sources:[src('Open-Meteo — '+l.name,'https://open-meteo.com/')]};}
const stopwatchHtml='<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>body{font-family:system-ui;background:#111;color:#fff;display:grid;place-items:center;min-height:90vh;margin:0}h1{font-size:56px;font-variant-numeric:tabular-nums}button{font-size:20px;padding:14px 28px;margin:6px;border-radius:999px;border:0}</style><div><h1 id=t>00:00.0</h1><button onclick=s()>Start/Pause</button><button onclick=r()>Reset</button></div><script>let a=0,b=0,i;function f(ms){let s=ms/1000;return String(Math.floor(s/60)).padStart(2,"0")+":"+String(Math.floor(s%60)).padStart(2,"0")+"."+Math.floor(s*10)%10}function s(){if(i){clearInterval(i);i=0;b+=Date.now()-a}else{a=Date.now();i=setInterval(()=>t.textContent=f(b+Date.now()-a),50)}}function r(){clearInterval(i);i=0;b=0;t.textContent="00:00.0"}<\/script>';
function isBigDesign(s){return /\b(hospital|hotel|school|office building|mall|airport terminal|building|walkthrough|floor ?plan)\b/i.test(s)&&/\b(design|build|complete|layout|interior|3d|floor)\b/i.test(s);}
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
 // Greeting local
 if(/^(hi|hello|hey|good (morning|afternoon|evening))\b.{0,40}$/i.test(s))return{content:'Hello Mukthar 👋 I am ready. Small work I do here, big work goes to Antigravity. What shall we do?'};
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
   if(/youtube\.com|youtu\.be/i.test(url)){try{const o=await jget('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent(url));return{content:`**${o.title}**\nBy ${o.author_name}\n\nOpen the video to watch — I cannot watch/login for you, and I will not invent its contents.`,sources:[src(o.title,url)]};}catch(e){return{content:'Could not read that YouTube link ('+e.message+'). It may be private/removed.',sources:[src('YouTube link',url)]};}}
   const gh=url.match(/github\.com\/([\w.-]+)\/([\w.-]+)/i);
   if(gh){try{const r=await jget(`https://api.github.com/repos/${gh[1]}/${gh[2]}`);return{content:`**${r.full_name}** ⭐ ${r.stargazers_count}\n${r.description||'No description'}\nLanguage: ${r.language||'—'} · Licence: ${(r.license&&r.license.spdx_id)||'not stated'} · Updated: ${String(r.updated_at).slice(0,10)}`,sources:[src(r.full_name,r.html_url)]};}catch(e){return{content:'Could not read that GitHub repo ('+e.message+'). Private/rate-limited repos need your login — I will not scrape credentials.',sources:[src('GitHub link',url)]};}}
   try{let t;try{t=await tget('https://r.jina.ai/'+url);}catch(e1){t=await tget(url);t=t.replace(/<script[\s\S]*?<\/script>/gi,' ').replace(/<style[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ');}const clean=t.replace(/\s+/g,' ').trim().slice(0,1400);if(clean.length<40)throw new Error('empty page');return{content:clean+'…',sources:[src('Page read',url)]};}
   catch(e){return{content:'Could not read that page ('+e.message+'). It may need login, be paywalled, or block readers — I will not bypass that.',sources:[src('Link',url)]};}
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
 if(cm){try{const r=await jget(`https://api.frankfurter.app/latest?amount=${cm[1]}&from=${cm[2].toUpperCase()}&to=${cm[3].toUpperCase()}`);const v=r.rates[cm[3].toUpperCase()];return{content:`💱 ${cm[1]} ${cm[2].toUpperCase()} = **${v} ${cm[3].toUpperCase()}** (rate date ${r.date})`,sources:[src('Frankfurter exchange rates','https://frankfurter.app/')]};}catch(e){return{content:'Currency lookup failed ('+e.message+').',sources:[]};}}
 // News / web search via Wikipedia+HN public
 if(/\b(news|search|latest|who is|what is)\b/i.test(s)&&s.length>12&&!/\b(build|design|code)\b/i.test(s)){
   const q=s.replace(/^(search|news|latest|who is|what is)\b[: ]*/i,'').replace(/\?$/,'').trim();
   try{const r=await jget('https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch='+encodeURIComponent(q));const hits=(r.query&&r.query.search)||[];if(hits.length)return{content:hits.map((h,i)=>(i+1)+') **'+h.title+'** — '+h.snippet.replace(/<[^>]+>/g,'').slice(0,220)).join('\n\n'),sources:hits.map(h=>src(h.title,'https://en.wikipedia.org/wiki/'+encodeURIComponent(h.title.replace(/ /g,'_'))))};}catch(e){}
   return{content:'No clear public result found for “'+q+'”. Try a more specific search.',sources:[]};
 }
 // Flights/hotels/maps honest public links, no fake fares/booking
 if(/\b(flight|hotel|map|directions)\b/i.test(s)&&/\b(find|search|book|cheap|to|in|near)\b/i.test(s)&&!/\b(build|app|website)\b/i.test(s)){
   return{content:'I can search public options, but I cannot book/pay or guarantee live fares in Memo. Tell me route/city + dates and I will prepare checked public search links — no fake prices, no fake booking.',sources:[]};
 }
 return null;
}
root.MemoHard={handle,isBigDesign,version:'v138'};
})(typeof window!=='undefined'?window:globalThis);
