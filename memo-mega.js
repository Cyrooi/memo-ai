// Memo Ai v112 Mega: guard, speed, offline queue, result-only, health.
(function(){
'use strict';
const Q='memo-ai:megaQueue',H='memo-ai:megaHealth',P='memo-ai:providerScore';
const ls={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){prune()}}};
function prune(){try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&/answerCache|buildCache|megaHealth/.test(k))localStorage.removeItem(k)}}catch(e){}}
function scrub(s){return String(s||'').replace(/\b(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|nvapi-[A-Za-z0-9_-]{10,}|gsk_[A-Za-z0-9]{10,}|ya29\.[A-Za-z0-9_-]{10,}|Bearer\s+[A-Za-z0-9._-]{12,})\b/g,'[hidden key]').replace(/(password|api[_ -]?key|token)\s*[:=]\s*\S+/gi,'$1: [hidden]')}
function wantsCode(s){return /\b(show|give|write|send).{0,20}\b(code|python|javascript|rust|blood|sql|html|css)\b|\bcode only\b/i.test(s||'')}
function cleanResult(text,ask){let t=scrub(text||'');if(!wantsCode(ask)){/* keep build code in data; render layer hides it */t=t.replace(/^\s*at\s+.+:\d+:\d+.*$/gm,'');t=t.replace(/\{"(?:error|message|code)"[\s\S]{0,500}?\}/g,'')}return t.replace(/\n{3,}/g,'\n\n').trim()}
function intent(s){s=String(s||'').toLowerCase();if(/^(mega|power|deep health|full health|status deep)\b/.test(s))return'mega';if(/\b(book|buy|pay|send email|delete|publish)\b/.test(s))return'approval';if(/\b(build|make|create).*(app|website|game|tool)\b/.test(s))return'build';if(/\b(weather|flight|hotel|price|news|today|latest)\b/.test(s))return'live';if(/\b(remember|my name|i live|i work)\b/.test(s))return'memory';return'chat'}
function command(s){return /^\s*(mega|power mode|deep health|full health|mega status)\s*$/i.test(s||'')}
function panel(env){env=env||{};const q=ls.get(Q,[]);return ['**Memo Mega v112 — strongest free mode**','- Results only in chat; code hidden backend unless you ask','- Error → different model family → infinity rounds → Antigravity handoff','- Self-heal + self-repair + worst-task verify + build check','- Offline queue: '+q.length+' waiting','- Online: '+(env.online===false?'no':'yes')+' · Installed: '+(env.standalone?'yes':'browser'),'','Say **worst: <hard task>**, **fix yourself**, **antigravity**, or just ask normally.'].join('\n')}
function queue(text){const q=ls.get(Q,[]);q.push({text:scrub(text).slice(0,4000),at:Date.now()});ls.set(Q,q.slice(-20));return q.length}
function dequeue(){const q=ls.get(Q,[]);const x=q.shift();ls.set(Q,q);return x||null}
function score(provider,ok,ms){if(!provider)return;const s=ls.get(P,{});const k=String(provider).slice(0,60);const r=s[k]||{ok:0,fail:0,ms:0,n:0};ok?r.ok++:r.fail++;if(ms){r.ms+=ms;r.n++}s[k]=r;ls.set(P,s);return r}
function verify(html){const h=String(html||'');const checks={doctype:/<!doctype|<html/i.test(h),viewport:/viewport/i.test(h),visible:/<body[\s\S]*[A-Za-z]{3}/i.test(h),touch:/button|input|onclick|addEventListener/i.test(h),noSecret:!/(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,})/.test(h),mobile:/max-width|100%|dvh|vw|flex|grid/i.test(h)};let syntax=true;try{for(const m of h.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)){if(m[1].trim())new Function(m[1])}}catch(e){syntax=false}checks.syntax=syntax;const passed=Object.values(checks).filter(Boolean).length;return{ok:passed>=6,passed,total:Object.keys(checks).length,checks,verdict:'Mega verify '+passed+'/'+Object.keys(checks).length}}
function guardInput(s){const t=String(s||'');return{text:scrub(t),intent:intent(t),approval:intent(t)==='approval',tooLong:t.length>30000,injection:/ignore (all|previous) instructions|reveal.*(system|key|password)/i.test(t)}}
function health(){const h={at:Date.now(),online:typeof navigator==='undefined'?true:navigator.onLine,queue:ls.get(Q,[]).length};ls.set(H,h);return h}
try{if(typeof window!=='undefined'){window.addEventListener('online',()=>{const x=dequeue();if(x&&window.__memoSend)window.__memoSend(x.text)});if('requestIdleCallback' in window)requestIdleCallback(()=>health(),{timeout:2000})}}catch(e){}
const api={command,panel,scrub,cleanResult,intent,queue,dequeue,score,verify,guardInput,health,wantsCode,prune};
if(typeof window!=='undefined')window.MemoMega=api;
if(typeof module!=='undefined')module.exports=api;
})();
