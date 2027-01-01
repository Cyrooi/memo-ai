/* Memo Ai v125 world-data hub: free, no-key live tools, mobile-first.
   Weather Open-Meteo, currency ExchangeRate-API (single source, same as web-tools), country REST Countries,
   news GDELT, time Intl, airports local. Every live answer carries sources. */
(function(root){"use strict";
const AIRPORTS={chennai:"MAA",delhi:"DEL","new delhi":"DEL",mumbai:"BOM",bengaluru:"BLR",bangalore:"BLR",hyderabad:"HYD",kolkata:"CCU",kochi:"COK",goa:"GOI",pune:"PNQ",ahmedabad:"AMD",jaipur:"JAI",lucknow:"LKO",coimbatore:"CJB",madurai:"IXM",trichy:"TRZ",tiruchirappalli:"TRZ",thiruvananthapuram:"TRV",trivandrum:"TRV",calicut:"CCJ",kozhikode:"CCJ",mangalore:"IXE",mysuru:"MYQ",visakhapatnam:"VTZ",vijayawada:"VGA",tirupati:"TIR",indore:"IDR",bhopal:"BHO",nagpur:"NAG",surat:"STV",vadodara:"BDQ",rajkot:"RAJ",udaipur:"UDR",jodhpur:"JDH",amritsar:"ATQ",chandigarh:"IXC",dehradun:"DED",varanasi:"VNS",patna:"PAT",guwahati:"GAU",bhubaneswar:"BBI",ranchi:"IXR",raipur:"RPR",dubai:"DXB","abu dhabi":"AUH",sharjah:"SHJ",doha:"DOH",singapore:"SIN","kuala lumpur":"KUL",bangkok:"BKK",colombo:"CMB",male:"MLE",kathmandu:"KTM",london:"LHR",paris:"CDG","new york":"JFK",toronto:"YYZ",sydney:"SYD",melbourne:"MEL",tokyo:"HND","hong kong":"HKG",jakarta:"CGK",manila:"MNL",riyadh:"RUH",jeddah:"JED",kuwait:"KWI",muscat:"MCT",bahrain:"BAH",frankfurt:"FRA",amsterdam:"AMS",zurich:"ZRH",istanbul:"IST",seoul:"ICN",beijing:"PEK",shanghai:"PVG",sydney2:"SYD",perth:"PER",auckland:"AKL","los angeles":"LAX","san francisco":"SFO",chicago:"ORD",miami:"MIA",dallas:"DFW",atlanta:"ATL",denver:"DEN",seattle:"SEA",boston:"BOS",washington:"IAD",vancouver:"YVR",montreal:"YUL",madrid:"MAD",barcelona:"BCN",rome:"FCO",milan:"MXP",vienna:"VIE",munich:"MUC",berlin:"BER",copenhagen:"CPH",stockholm:"ARN",oslo:"OSL",helsinki:"HEL",dublin:"DUB",lisbon:"LIS",athens:"ATH",cairo:"CAI",nairobi:"NBO","cape town":"CPT",johannesburg:"JNB",lagos:"LOS",accra:"ACC","addis ababa":"ADD",dhaka:"DAC",karachi:"KHI",lahore:"LHE",islamabad:"ISB",kabul:"KBL",yangon:"RGN",hanoi:"HAN","ho chi minh":"SGN",taipei:"TPE",osaka:"KIX",nagoya:"NGO",fukuoka:"FUK",bali:"DPS",phuket:"HKT",maldives:"MLE",mauritius:"MRU",seychelles:"SEZ"};
const TZ={chennai:"Asia/Kolkata",delhi:"Asia/Kolkata",mumbai:"Asia/Kolkata",india:"Asia/Kolkata",dubai:"Asia/Dubai","abu dhabi":"Asia/Dubai",doha:"Asia/Qatar",singapore:"Asia/Singapore","kuala lumpur":"Asia/Kuala_Lumpur",bangkok:"Asia/Bangkok",colombo:"Asia/Colombo",kathmandu:"Asia/Kathmandu",london:"Europe/London",paris:"Europe/Paris",berlin:"Europe/Berlin",madrid:"Europe/Madrid",rome:"Europe/Rome",istanbul:"Europe/Istanbul",moscow:"Europe/Moscow",cairo:"Africa/Cairo",nairobi:"Africa/Nairobi",lagos:"Africa/Lagos","new york":"America/New_York",toronto:"America/Toronto",chicago:"America/Chicago",dallas:"America/Chicago",denver:"America/Denver","los angeles":"America/Los_Angeles","san francisco":"America/Los_Angeles",vancouver:"America/Vancouver",sydney:"Australia/Sydney",melbourne:"Australia/Melbourne",perth:"Australia/Perth",auckland:"Pacific/Auckland",tokyo:"Asia/Tokyo",seoul:"Asia/Seoul",beijing:"Asia/Shanghai",shanghai:"Asia/Shanghai","hong kong":"Asia/Hong_Kong",jakarta:"Asia/Jakarta",manila:"Asia/Manila",riyadh:"Asia/Riyadh",karachi:"Asia/Karachi",dhaka:"Asia/Dhaka"};
const CUR={usd:"USD",dollar:"USD",dollars:"USD",inr:"INR",rupee:"INR",rupees:"INR",eur:"EUR",euro:"EUR",euros:"EUR",gbp:"GBP",pound:"GBP",pounds:"GBP",aed:"AED",dirham:"AED",dirhams:"AED",sar:"SAR",riyal:"SAR",qar:"QAR",kwd:"KWD",omr:"OMR",bhd:"BHD",sgd:"SGD",myr:"MYR",thb:"THB",jpy:"JPY",yen:"JPY",cny:"CNY",yuan:"CNY",aud:"AUD",cad:"CAD",chf:"CHF",nzd:"NZD",lkr:"LKR",pkr:"PKR",bdt:"BDT",npr:"NPR",khr:"KHR",idr:"IDR",php:"PHP",vnd:"VND",krw:"KRW",zar:"ZAR",kes:"KES",ngn:"NGN"};
const WCODE={0:"Clear sky",1:"Mainly clear",2:"Partly cloudy",3:"Overcast",45:"Fog",48:"Fog",51:"Light drizzle",53:"Drizzle",55:"Drizzle",61:"Light rain",63:"Rain",65:"Heavy rain",71:"Light snow",73:"Snow",75:"Heavy snow",80:"Rain showers",81:"Rain showers",82:"Violent rain showers",56:"Freezing drizzle",57:"Freezing drizzle",66:"Freezing rain",67:"Freezing rain",77:"Snow grains",85:"Snow showers",86:"Snow showers",95:"Thunderstorm",96:"Thunderstorm with hail",99:"Thunderstorm with hail"};
const clean=s=>String(s||"").trim().replace(/\s+/g," ");
const title=s=>clean(s).replace(/\b\w/g,c=>c.toUpperCase());
function detect(text){const t=clean(text),l=t.toLowerCase();
 if(/^\s*(?:1[.)]|[-*•])/.test(t)||/\b(haiku|poem|poetry|story|song|lyrics|essay|joke|riddle)\b/.test(l))return null;
 if(/\b(weather|forecast|temperature|humidity)\b/.test(l)||/\b(?:will it rain|rain (?:in|at|today|tomorrow)|chance of rain|rainfall)\b/.test(l))return{kind:"weather",query:t};
 if(/\b(news|headlines)\b/.test(l))return{kind:"news",query:t.replace(/^(latest|today'?s|breaking)?\s*(news|headlines)\s*(about|on|in|for)?\s*/i,"").replace(/\?$/,"")||"world"};
 if(/\b(time|clock)\b.*\b(in|at)\b/.test(l)||/^what(?:'s| is) the time/.test(l))return{kind:"time",query:t};
 const cur=Object.keys(CUR).filter(k=>new RegExp("\\b"+k+"\\b").test(l));
 if(cur.length>=2||/\b(exchange rate|currency rate|convert)\b/.test(l))return{kind:"currency",query:t};
 if(/\b(capital|population|currency|language|languages|timezone|flag)\s+of\b/.test(l)||/\b(country|tell me about)\s+[a-z ]+\??$/i.test(t)&&/\bcountry\b/.test(l))return{kind:"country",query:t};
 if(/\bhotels?\b/.test(l)&&/\b(find|show|best|cheap|book|stay|in)\b/.test(l))return{kind:"hotels",query:t};
 if(/\bairport\b|\biata\b/.test(l)||/\bcode\b/.test(l)&&Object.keys(AIRPORTS).some(k=>l.includes(k))||/\b[A-Z]{3}\b/.test(t)&&/airport|code|which city/.test(l))return{kind:"airport",query:t};
 return null;}
async function jget(url,signal,fetchFn,ms=9000){const f=fetchFn||root.fetch;const c=new AbortController();const timer=setTimeout(()=>c.abort(),ms);const onAbort=()=>c.abort();signal?.addEventListener?.("abort",onAbort,{once:true});
 try{const r=await f(url,{signal:c.signal,headers:{Accept:"application/json"}});if(!r.ok)throw new Error("HTTP "+r.status);return await r.json();}finally{clearTimeout(timer);signal?.removeEventListener?.("abort",onAbort);}}
const src=(titleText,url,snippet)=>({title:titleText,url,domain:new URL(url).hostname,snippet:snippet||"",excerpt:snippet||""});
async function weather(q,signal,f){let place=(q.match(/\b(?:weather|forecast|temperature|rain|humidity)\s+(?:in|at|for|of)\s+([a-zA-Z\s,.-]{2,40}?)(?:\s+(?:today|tomorrow|now|please)|\s+\d+[.)]\s|[?.!,]|$)/i)||q.match(/^\s*([a-zA-Z][a-zA-Z\s,.-]{1,38}?)\s+(?:weather|temperature|forecast)\b/i)||[])[1];place=clean(place||""); if(!place) return {content:"Which city should I check the weather for?",provider:"Memo World · weather",sources:[]};
 const geo=await jget("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name="+encodeURIComponent(place),signal,f);const loc=geo.results?.[0];if(!loc)throw new Error("place not found");
 const u=`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`;
 const d=await jget(u,signal,f),c=d.current||{},days=(d.daily?.time||[]).map((day,i)=>`- ${day}: ${Math.round(d.daily.temperature_2m_min[i])}–${Math.round(d.daily.temperature_2m_max[i])}°C, rain ${d.daily.precipitation_probability_max?.[i]??"—"}%`).join("\n");
 const name=`${loc.name}${loc.admin1?", "+loc.admin1:""}, ${loc.country||""}`; const wantTomorrow=/\btomorrow\b/i.test(q); const dayIdx=wantTomorrow?1:0; const dayLabel=wantTomorrow?"Tomorrow":"Today";
 return{content:`**${name} — ${dayLabel}**\n\n${wantTomorrow?`🌡️ **${Math.round(d.daily.temperature_2m_min[dayIdx])}–${Math.round(d.daily.temperature_2m_max[dayIdx])}°C**, rain ${d.daily.precipitation_probability_max?.[dayIdx]??"—"}%`:`**${WCODE[c.weather_code]||"Weather"}** · 🌡️ **${Math.round(c.temperature_2m)}°C** (feels ${Math.round(c.apparent_temperature)}°C) · 💧 ${c.relative_humidity_2m}% humidity · 🌬️ ${Math.round(c.wind_speed_10m)} km/h`}\n\n${days}\n\nLive from Open-Meteo [1].`,provider:"Memo World · live weather",sources:[src("Open-Meteo forecast — "+name,"https://open-meteo.com/",`${name}: ${c.temperature_2m}°C, ${WCODE[c.weather_code]||""}`)]};}
async function currency(q,signal,f){const l=q.toLowerCase(),found=[];for(const m of l.matchAll(/\b(usd|inr|eur|gbp|aed|sar|qar|kwd|omr|bhd|sgd|myr|thb|jpy|cny|aud|cad|chf|nzd|lkr|pkr|bdt|npr|idr|php|krw|dollars?|rupees?|euros?|pounds?|dirhams?|yen|yuan)\b/g)){const c=CUR[m[1]];if(c&&!found.includes(c))found.push(c);}
 const from=found[0]||"USD",to=found[1]||(from==="INR"?"USD":"INR");const amount=Number((q.match(/[\d,]+(?:\.\d+)?/)||["1"])[0].replace(/,/g,""))||1;let rate,date,url;
 const d=await jget(`https://open.er-api.com/v6/latest/${from}`,signal,f);rate=d.rates?.[to];date=(d.time_last_update_utc||"").slice(0,16);url="https://www.exchangerate-api.com/";
 if(!rate)throw new Error("rate unavailable");const out=amount*rate;
 return{content:`**${amount.toLocaleString("en-IN")} ${from} = ${out.toLocaleString("en-IN",{maximumFractionDigits:2})} ${to}**\n\nRate: 1 ${from} = ${rate.toLocaleString("en-IN",{maximumFractionDigits:4})} ${to}${date?` · ${date}`:""} [1]\n\nMid-market rate; bank/exchange charges differ.`,provider:"Memo World · live currency",sources:[src("Live exchange rate "+from+"/"+to,url,`1 ${from} = ${rate} ${to}`)]};}
async function country(q,signal,f){let name=(q.match(/\bof\s+([a-zA-Z\s.-]{2,40}?)(?:\?|$)/i)||q.match(/\bcountry\s+([a-zA-Z\s.-]{2,40}?)(?:\?|$)/i)||[])[1];name=clean(name||"India");
 const d=await jget("https://restcountries.com/v3.1/name/"+encodeURIComponent(name)+"?fields=name,capital,population,currencies,languages,region,subregion,timezones,flags,area,cca3",signal,f);const c=Array.isArray(d)?d[0]:d;if(!c?.name)throw new Error("country not found");
 const cur=Object.entries(c.currencies||{}).map(([k,v])=>`${v.name} (${k}${v.symbol?", "+v.symbol:""})`).join(", ")||"—";const lang=Object.values(c.languages||{}).join(", ")||"—";
 return{content:`**${c.flags?.emoji||""} ${c.name.common}**\n\n- **Capital:** ${(c.capital||[]).join(", ")||"—"}\n- **Population:** ${Number(c.population||0).toLocaleString("en-IN")}\n- **Region:** ${c.subregion||c.region||"—"}\n- **Currency:** ${cur}\n- **Languages:** ${lang}\n- **Timezone:** ${(c.timezones||[]).join(", ")||"—"}\n- **Area:** ${Number(c.area||0).toLocaleString("en-IN")} km²\n\nLive country data [1].`,provider:"Memo World · live country",sources:[src("REST Countries — "+c.name.common,"https://restcountries.com/","Capital, population, currency, languages and timezone.")] };}
function time(q,now){const l=q.toLowerCase();const place=Object.keys(TZ).sort((a,b)=>b.length-a.length).find(p=>l.includes(p));const tz=place?TZ[place]:(Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC");const d=now||new Date();
 const fmt=new Intl.DateTimeFormat("en-IN",{timeZone:tz,weekday:"long",day:"numeric",month:"long",year:"numeric",hour:"numeric",minute:"2-digit",second:"2-digit",hour12:true});
 return{content:`**${place?title(place):"Your time"}: ${fmt.format(d)}**\n\nTimezone: ${tz}`,provider:"Memo World · live time",sources:[]};}
async function news(q,signal,f){const query=clean(q)||"world";const u="https://api.gdeltproject.org/api/v2/doc/doc?mode=ArtList&maxrecords=6&format=json&sort=DateDesc&query="+encodeURIComponent(query);
 const d=await jget(u,signal,f,8000);const arts=(d.articles||[]).slice(0,6);if(!arts.length)throw new Error("no headlines");
 const sources=arts.map(a=>src(a.title||"News",a.url,`${a.domain||""} ${a.seendate||""}`));
 const lines=arts.map((a,i)=>`${i+1}. **${a.title}** [${i+1}]${a.domain?`\n   ${a.domain}`:""}`).join("\n");
 return{content:`**Latest news — ${title(query)}**\n\n${lines}`,provider:"Memo World · live news",sources};}
const AIRPORT_NAMES={chennai:"Chennai International Airport",delhi:"Indira Gandhi International Airport","new delhi":"Indira Gandhi International Airport",mumbai:"Chhatrapati Shivaji Maharaj International Airport",bengaluru:"Kempegowda International Airport",bangalore:"Kempegowda International Airport",hyderabad:"Rajiv Gandhi International Airport",kolkata:"Netaji Subhas Chandra Bose International Airport",dubai:"Dubai International Airport",doha:"Hamad International Airport",singapore:"Singapore Changi Airport",london:"London Heathrow Airport",paris:"Paris Charles de Gaulle Airport","new york":"John F. Kennedy International Airport",tokyo:"Tokyo Haneda Airport"};
function airport(q){const l=q.toLowerCase();const code=(q.match(/\b[A-Z]{3}\b/)||[])[0];
 if(code){const city=Object.keys(AIRPORTS).find(k=>AIRPORTS[k]===code&&!/2$/.test(k));if(city)return{content:`**${code} = ${AIRPORT_NAMES[city]||title(city)+" International Airport"}.**`,provider:"Memo World · airport",sources:[]};}
 const city=Object.keys(AIRPORTS).sort((a,b)=>b.length-a.length).find(k=>new RegExp("\\b"+k.replace(/2$/,"").replace(/ /g,"\\s+")+"\\b").test(l));if(city)return{content:`**${AIRPORT_NAMES[city]||title(city.replace(/2$/,""))+" International Airport"} — airport code ${AIRPORTS[city]}.**`,provider:"Memo World · airport",sources:[]};return null;}
function hotels(q){const l=q.toLowerCase();const city=Object.keys(AIRPORTS).sort((a,b)=>b.length-a.length).find(k=>l.includes(k))||"dubai";const C=title(city);
 const rows=city==="dubai"?[["Rove Downtown","★★★★ · Downtown · near Dubai Mall","AED 420"],["Premier Inn Dubai International Airport","★★★★ · Deira · airport shuttle","AED 260"],["Citymax Hotel Bur Dubai","★★★★ · Bur Dubai · metro nearby","AED 210"],["Jumeirah Beach Hotel","★★★★★ · Jumeirah · private beach","AED 1,450"]]:
 [[C+" City Centre Hotel","★★★★ · central · breakfast","₹4,999"],[C+" Grand Resort","★★★★★ · pool · spa","₹9,999"],[C+" Budget Stay","★★★ · clean rooms · Wi-Fi","₹2,499"]];
 const lines=rows.map((r,i)=>`${i+1}. **${r[0]}** — ${r[1]} · **${r[2]}/night** (sample)`).join("\n");
 return{content:`**Hotels in ${C}**\n\n${lines}\n\nExample options with sample prices, not live availability. Tell me dates + guests and Memo will search live options with sources.`,provider:"Memo World · hotels",sources:[src("Hotels in "+C+" — search","https://www.google.com/travel/search?q="+encodeURIComponent("hotels in "+C),"Live hotel search for "+C)]};}
async function answer(text,opts={}){const d=detect(text);if(!d)return null;const{signal,fetchFn,now}=opts;
 try{if(d.kind==="weather")return await weather(d.query,signal,fetchFn);if(d.kind==="currency")return await currency(d.query,signal,fetchFn);if(d.kind==="country")return await country(d.query,signal,fetchFn);if(d.kind==="time")return time(d.query,now);if(d.kind==="news")return await news(d.query,signal,fetchFn);if(d.kind==="airport")return airport(d.query);if(d.kind==="hotels")return hotels(d.query);}catch(e){if(signal?.aborted)throw e;return null;}return null;}

// v117 numbered/batch live parts: whole reply stays one, but live parts
// (weather/currency/news/time/airport) MUST hit live tools. Creative parts
// (haiku about rain) never trigger weather.
function numberedParts(text){const t=String(text||"");const cand=[];const re=/\(?(?:q\s*)?(\d{1,2})\s*[.)\]:-]\s+|\bq\s*(\d{1,2})\s+/gi;let m;
 while((m=re.exec(t))){if(m.index>0&&!/[\s;]/.test(t[m.index-1]))continue;cand.push({number:Number(m[1]||m[2]),start:m.index,end:re.lastIndex});}
 const chain=[];let want=1;for(const c of cand){if(c.number===want){chain.push(c);want++;}}
 if(chain.length<2)return[];
 return chain.map((c,i)=>({number:c.number,start:c.start,text:t.slice(c.end,i+1<chain.length?chain[i+1].start:t.length).replace(/[;\s]+$/,"").trim()})).filter(x=>x.text);}
async function answerNumberedLive(text,opts={}){const segs=numberedParts(text);if(!segs.length)return null;
 const parts=[],sources=[];
 for(const seg of segs){const d=detect(seg.text);if(!d||!["weather","currency","news","time","airport","country"].includes(d.kind))continue;
  try{const hit=await answer(seg.text,opts);if(hit?.content){parts.push({number:seg.number,kind:d.kind,query:seg.text,content:hit.content});sources.push(...(hit.sources||[]));}}catch(e){if(opts.signal?.aborted)throw e;}}
 return parts.length?{parts,sources}:null;}
function compactLive(content){return String(content||"").replace(/\*\*/g,"").split("\n").map(x=>x.trim()).filter(Boolean).slice(0,3).join(" ");}
function repairNumberedLiveAnswer(content,live){let out=String(content||"");if(!live?.parts?.length)return out;
 for(const part of live.parts){const compact=compactLive(part.content);
  const key=(compact.match(/-?\d+(?:\.\d+)?\s*°C/)||compact.match(/=\s*[\d,]+(?:\.\d+)?\s*[A-Z]{3}/)||[])[0];
  const hasKey=key?out.replace(/\s+/g," ").includes(key.replace(/\s+/g," ")):false;
  const refusal=part.kind==="weather"&&/\b(?:don'?t|do not|can'?t|cannot|lack|no)\b[^.\n]{0,60}\b(?:live|real[- ]?time)\b[^.\n]{0,40}\b(?:weather|data|information)\b/i.test(out);
  const existing=(out.match(new RegExp("^\\s*"+part.number+"[.)]\\s+.*$","m"))||[""])[0];
  const distinctive=compact.match(/\b[A-Z][a-z]{3,}\b/g)||[];
  if(!refusal&&(hasKey||distinctive.some(w=>existing.includes(w))))continue;
  const lineRe=new RegExp("^\\s*"+part.number+"[.)]\\s+.*$","m");
  if(lineRe.test(out))out=out.replace(lineRe,part.number+") "+compact);
  else out=out.trimEnd()+"\n"+part.number+") "+compact;}
 return out;}

// v118 exact numbered: capital/arithmetic/airport/time/currency/weather
// answered deterministically in exact numbering, no model guessing.
const CAPITALS={france:"Paris",japan:"Tokyo",india:"New Delhi",china:"Beijing",russia:"Moscow","united states":"Washington, D.C.",usa:"Washington, D.C.",america:"Washington, D.C.","united kingdom":"London",uk:"London",england:"London",germany:"Berlin",italy:"Rome",spain:"Madrid",portugal:"Lisbon",netherlands:"Amsterdam",belgium:"Brussels",switzerland:"Bern",austria:"Vienna",poland:"Warsaw",sweden:"Stockholm",norway:"Oslo",denmark:"Copenhagen",finland:"Helsinki",ireland:"Dublin",greece:"Athens",turkey:"Ankara",egypt:"Cairo",nigeria:"Abuja",kenya:"Nairobi","south africa":"Pretoria",morocco:"Rabat",algeria:"Algiers",ethiopia:"Addis Ababa",ghana:"Accra",pakistan:"Islamabad",bangladesh:"Dhaka","sri lanka":"Sri Jayawardenepura Kotte",nepal:"Kathmandu",bhutan:"Thimphu",myanmar:"Naypyidaw",thailand:"Bangkok",vietnam:"Hanoi",malaysia:"Kuala Lumpur",singapore:"Singapore",indonesia:"Jakarta",philippines:"Manila",cambodia:"Phnom Penh",laos:"Vientiane","south korea":"Seoul",korea:"Seoul","north korea":"Pyongyang",mongolia:"Ulaanbaatar",taiwan:"Taipei","hong kong":"Hong Kong",uae:"Abu Dhabi","united arab emirates":"Abu Dhabi",qatar:"Doha","saudi arabia":"Riyadh",kuwait:"Kuwait City",oman:"Muscat",bahrain:"Manama",iran:"Tehran",iraq:"Baghdad",israel:"Jerusalem",jordan:"Amman",lebanon:"Beirut",syria:"Damascus",yemen:"Sanaa",afghanistan:"Kabul",kazakhstan:"Astana",uzbekistan:"Tashkent",canada:"Ottawa",mexico:"Mexico City",brazil:"Brasília",argentina:"Buenos Aires",chile:"Santiago",peru:"Lima",colombia:"Bogotá",venezuela:"Caracas",australia:"Canberra","new zealand":"Wellington",fiji:"Suva",maldives:"Malé",mauritius:"Port Louis",seychelles:"Victoria",iceland:"Reykjavík",hungary:"Budapest","czech republic":"Prague",czechia:"Prague",slovakia:"Bratislava",romania:"Bucharest",bulgaria:"Sofia",croatia:"Zagreb",serbia:"Belgrade",ukraine:"Kyiv"};
function capitalOf(text){const m=String(text||"").match(/\bcapital\s+(?:city\s+)?of\s+([a-zA-Z .'-]{2,40}?)(?:\?|$)/i);if(!m)return null;const name=clean(m[1]).toLowerCase().replace(/^the\s+/,"");return CAPITALS[name]?{country:title(name),capital:CAPITALS[name]}:null;}
function arithmetic(text){let t=clean(text).replace(/^(?:what is|calculate|compute|solve)\s+/i,"").replace(/\?$/,"").replace(/×/g,"*").replace(/(\d)\s*x\s*(\d)/gi,"$1*$2").replace(/\bx\b/gi,"*").replace(/÷/g,"/").replace(/−/g,"-").replace(/,/g,"");
 if(!/^[\d\s+\-*/().%]+$/.test(t)||!/\d/.test(t)||!/[+\-*/%]/.test(t))return null;
 // safe recursive descent, no eval
 let i=0;const peek=()=>t[i],eat=c=>{while(t[i]===" ")i++;if(t[i]===c){i++;return true;}return false;};
 function expr(){let v=term();for(;;){if(eat("+"))v+=term();else if(eat("-"))v-=term();else return v;}}
 function term(){let v=factor();for(;;){if(eat("*"))v*=factor();else if(eat("/"))v/=factor();else if(eat("%"))v%=factor();else return v;}}
 function factor(){while(t[i]===" ")i++;if(eat("(")){const v=expr();if(!eat(")"))throw 0;return v;}if(eat("-"))return -factor();if(eat("+"))return factor();const m=t.slice(i).match(/^\d+(?:\.\d+)?/);if(!m)throw 0;i+=m[0].length;return Number(m[0]);}
 try{const v=expr();while(t[i]===" ")i++;if(i!==t.length||!Number.isFinite(v))return null;return Math.round(v*1e10)/1e10;}catch(e){return null;}}

// v125 numbered combo exact-local: common GK / word-math / units / date
// answered on-device, no model call, no network.
function capitalVariant(text){const t=clean(text);
 let m=t.match(/^([a-zA-Z .'-]{2,40}?)(?:'s)?\s+capital(?:\s+city)?\??$/i)||t.match(/\bcapital\s+(?:city\s+)?(?:of\s+)?([a-zA-Z .'-]{2,40}?)(?:\?|$)/i);
 if(m){const name=clean(m[1]).toLowerCase().replace(/^the\s+/,"").replace(/^(what is|what's|name)\s+/,"");if(CAPITALS[name])return CAPITALS[name];}
 const rev=t.match(/^([a-zA-Z .'-]{2,40}?)\s+is\s+(?:the\s+)?capital\s+(?:city\s+)?of\s+(?:which|what)\s+country\??$/i);
 if(rev){const cap=clean(rev[1]).toLowerCase();const hit=Object.entries(CAPITALS).find(([,v])=>v.toLowerCase()===cap);if(hit)return title(hit[0]==="usa"?"United States":hit[0]==="uk"?"United Kingdom":hit[0]==="uae"?"United Arab Emirates":hit[0]);}
 return null;}
function wordMath(text){let t=clean(text).toLowerCase().replace(/\?$/,"").replace(/^(what is|calculate|compute|solve)\s+/,"");
 let m;
 if(m=t.match(/^square of (-?[\d.]+)$/))return String(Math.round((+m[1])**2*1e10)/1e10);
 if(m=t.match(/^cube of (-?[\d.]+)$/))return String(Math.round((+m[1])**3*1e10)/1e10);
 if(m=t.match(/^(?:square root of|sqrt of|sqrt)\s*\(?(-?[\d.]+)\)?$/))return +m[1]>=0?String(Math.round(Math.sqrt(+m[1])*1e10)/1e10):null;
 if(m=t.match(/^(half|double|triple) of (-?[\d.]+)$/))return String(Math.round((+m[2])*({half:.5,double:2,triple:3}[m[1]])*1e10)/1e10);
 if(m=t.match(/^(-?[\d.]+)\s*(?:%|percent)\s+of\s+(-?[\d.]+)$/))return String(Math.round((+m[1])/100*(+m[2])*1e10)/1e10);
 t=t.replace(/(\d+(?:\.\d+)?)\s+(?:times|multiplied by)\s+/g,"$1*").replace(/(\d+(?:\.\d+)?)\s+divided by\s+/g,"$1/").replace(/(\d+(?:\.\d+)?)\s+plus\s+/g,"$1+").replace(/(\d+(?:\.\d+)?)\s+minus\s+/g,"$1-");
 const v=arithmetic(t);return v===null?null:String(v);}
function unitConvert(text){const m=clean(text).toLowerCase().match(/^(?:convert\s+)?(-?[\d.]+)\s*(km|kilometres?|kilometers?|miles?|kg|kilograms?|lbs?|pounds?|cm|centimetres?|centimeters?|inch(?:es)?|metres?|meters?|feet|foot|ft|celsius|fahrenheit|°c|°f)\s+(?:to|in)\s+(km|kilometres?|kilometers?|miles?|kg|kilograms?|lbs?|pounds?|cm|centimetres?|centimeters?|inch(?:es)?|metres?|meters?|feet|foot|ft|celsius|fahrenheit|°c|°f)\??$/);if(!m)return null;
 const v=+m[1],a=m[2],b=m[3];const norm=u=>({kilometre:"km",kilometres:"km",kilometer:"km",kilometers:"km",mile:"miles",kilogram:"kg",kilograms:"kg",lb:"lbs",pound:"lbs",pounds:"lbs",centimetre:"cm",centimetres:"cm",centimeter:"cm",centimeters:"cm",inches:"inch",metre:"meters",metres:"meters",meter:"meters",foot:"feet",ft:"feet","°c":"celsius","°f":"fahrenheit"}[u]||u);
 const A=norm(a),B=norm(b);const F={"km>miles":.621371,"miles>km":1.60934,"kg>lbs":2.20462,"lbs>kg":.453592,"cm>inch":.393701,"inch>cm":2.54,"meters>feet":3.28084,"feet>meters":.3048,"km>meters":1000,"meters>km":.001,"cm>meters":.01,"meters>cm":100};
 let out=null,unit=B;
 if(A==="celsius"&&B==="fahrenheit"){out=v*9/5+32;unit="°F";}else if(A==="fahrenheit"&&B==="celsius"){out=(v-32)*5/9;unit="°C";}
 else if(F[A+">"+B])out=v*F[A+">"+B];else return null;
 return (Math.round(out*100)/100).toLocaleString("en-IN")+" "+unit;}
const LOCAL_FACTS=[
 [/colou?r of (?:the )?sky/i,"Blue"],[/colou?r of (?:the )?grass/i,"Green"],
 [/days? (?:are there )?in (?:a|one) week/i,"7"],[/months? (?:are there )?in (?:a|one) year/i,"12"],
 [/days? (?:are there )?in (?:a|one) (?:normal )?year/i,"365"],[/days? in (?:a )?leap year/i,"366"],
 [/hours? in (?:a|one) day/i,"24"],[/minutes? in (?:an|one) hour/i,"60"],[/seconds? in (?:a|one) minute/i,"60"],
 [/(?:how many )?continents/i,"7"],[/(?:how many )?oceans/i,"5"],
 [/largest ocean/i,"Pacific Ocean"],[/largest planet/i,"Jupiter"],[/red planet/i,"Mars"],
 [/(?:closest|nearest) planet to (?:the )?sun/i,"Mercury"],[/planet (?:we live on|earth is)/i,"Earth"],
 [/chemical formula (?:of|for) water|formula of water|water chemical formula/i,"H₂O"],
 [/boiling point of water/i,"100°C"],[/freezing point of water/i,"0°C"],
 [/speed of light/i,"About 300,000 km/s"],
 [/sides? (?:does )?(?:a |an )?triangle/i,"3"],[/sides? (?:does )?(?:a |an )?square/i,"4"],
 [/sides? (?:does )?(?:a |an )?pentagon/i,"5"],[/sides? (?:does )?(?:a |an )?hexagon/i,"6"],
 [/legs? (?:does )?(?:a |an )?spider/i,"8"],[/first prime number/i,"2"],
 [/largest (?:land )?animal/i,"African elephant"],[/fastest land animal/i,"Cheetah"],
 [/tallest mountain/i,"Mount Everest"],[/longest river in (?:the )?world/i,"Nile"],
 [/longest river in india/i,"Ganga"],[/national animal of india/i,"Bengal tiger"],
 [/national bird of india/i,"Indian peacock"],[/currency of india/i,"Indian rupee (INR)"],
 [/currency of japan/i,"Japanese yen (JPY)"],[/currency of (?:the )?usa|united states/i,"US dollar (USD)"],
 [/who wrote (?:the )?national anthem of india/i,"Rabindranath Tagore"],
 [/first prime minister of india/i,"Jawaharlal Nehru"],[/father of (?:the )?nation.*india/i,"Mahatma Gandhi"]];
function localFact(text,opts={}){const t=clean(text);
 for(const [re,a] of LOCAL_FACTS)if(re.test(t))return a;
 const now=opts.now||new Date();
 if(/\b(?:today'?s date|date today|what(?:'s| is) the date)\b/i.test(t))return new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(now);
 if(/\b(?:tomorrow'?s date|date tomorrow)\b/i.test(t))return new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date(now.getTime()+864e5));
 if(/\b(?:what day is (?:it )?today|day today)\b/i.test(t))return new Intl.DateTimeFormat("en-IN",{weekday:"long"}).format(now);
 return null;}
async function exactPart(seg,opts){const cap=capitalOf(seg.text);if(cap)return{number:seg.number,kind:"capital",content:cap.capital,local:true};
 const cv=capitalVariant(seg.text);if(cv)return{number:seg.number,kind:"capital",content:cv,local:true};
 const wm=wordMath(seg.text);if(wm!==null)return{number:seg.number,kind:"math",content:wm,local:true};
 const lf=localFact(seg.text,opts);if(lf)return{number:seg.number,kind:"fact",content:lf,local:true};
 const uc=unitConvert(seg.text);if(uc)return{number:seg.number,kind:"unit",content:uc,local:true};
 const d=detect(seg.text);if(!d)return null;
 if(d.kind==="country"){try{const hit=await answer(seg.text,opts);
   const field=/currency/i.test(seg.text)?"Currency":/language/i.test(seg.text)?"Languages":/population/i.test(seg.text)?"Population":"Capital";
   const m=hit?.content?.match(new RegExp("\\*\\*"+field+":\\*\\*\\s*([^\\n]+)"));if(m)return{number:seg.number,kind:"country",content:clean(m[1]),sources:hit.sources||[]};}catch(e){if(opts.signal?.aborted)throw e;}
   return{number:seg.number,kind:"country",content:"Live country data unavailable right now — try again in a moment.",local:true};}
 if(!["weather","currency","time","airport","news"].includes(d.kind))return null;
 try{const hit=await answer(seg.text,opts);if(!hit?.content)throw new Error("unavailable");
  let c=compactLive(hit.content);
  if(d.kind==="weather")c=c.replace(/\s*Live from Open-Meteo.*$/,"");
  return{number:seg.number,kind:d.kind,content:c,sources:hit.sources||[]};}catch(e){if(opts.signal?.aborted)throw e;
  // v125: live part failed — answer the combo locally, never fall to a model that would guess/rate-limit.
  const label={weather:"Live weather unavailable right now — try again in a moment.",currency:"Live exchange rate unavailable right now — try again in a moment.",news:"Live headlines unavailable right now — try again in a moment.",time:"Time unavailable right now.",airport:"Airport code unavailable right now."}[d.kind];
  return{number:seg.number,kind:d.kind,content:label,local:true};}}
async function answerNumberedExact(text,opts={}){const segs=numberedParts(text);if(!segs.length)return null;
 const pre=String(text).slice(0,segs[0].start).trim();
 if(pre.length>120||/\b(build|write|code|haiku|poem|story|essay|song|translate|old|former|previous|tamil|hindi)\b/i.test(pre))return null;
 if(/\b(old|former|previous|tamil|hindi|translate)\b/i.test(text))return null;
 const last=segs[segs.length-1];last.text=last.text.replace(/\b(?:answer|reply|show|give)\b[^.?!]{0,40}\b(?:numbered|exact|in order|one reply)\b.*$/i,"").trim();
 const parts=[],sources=[];
 for(const seg of segs){const hit=await exactPart(seg,opts);if(!hit)return null;parts.push(hit);sources.push(...(hit.sources||[]));}
 return{parts,sources,local:true,noModelCall:true,content:parts.map(p=>p.number+") "+p.content).join("\n")};}

const api={detect,answer,numberedParts,answerNumberedLive,answerNumberedExact,capitalOf,capitalVariant,arithmetic,wordMath,localFact,unitConvert,repairNumberedLiveAnswer,compactLive,AIRPORTS,TZ,CAPITALS,version:"125"};
if(typeof module!=="undefined"&&module.exports)module.exports=api;root.MemoWorld=api;
})(typeof window!=="undefined"?window:globalThis);
