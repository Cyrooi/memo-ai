// Memo Ai v113 Best layer — techniques tested from GitHub + Instagram saved:
// Superpowers/GSD plan-before-build, golden-set evals (deterministic, $0),
// self-correcting reviewer loop, optimistic streaming PWA, canvas-not-WebGL,
// security checklist (keys server/device only, sanitize, approval external).
(function(){
'use strict';
const GOLDEN=[
 ['build 3D aeroplane','build'],['build demo travel website like MakeMyTrip','build'],
 ['weather in Chennai','world'],['convert 100 USD to INR','world'],
 ['1) capital of Japan 2) 7x8 3) haiku about rain','whole'],
 ['write a haiku about rain','whole'],['connectors and flights Chennai to Dubai','connectors'],
 ['find hotels in Dubai','booking'],['flights Chennai to Dubai next month','booking'],
 ['design a database schema for hotel booking','code'],['why is my game lagging','diagnosis'],
 ['worst: build a physics game','worst'],['antigravity failed: weather in Chennai','fallback'],
 ['general knowledge','gk'],['fix yourself','heal'],['repair yourself','repair'],
 ['send email to a@b.com subject hi body hello','approval'],['delete all chats','approval'],
 ['explain black holes in 5 lines','whole'],['airport code for Chennai','world'],
 ['build a calculator app','build'],['india map','build']];
function classify(s){s=String(s||'').trim();const l=s.toLowerCase();
 if(/^\s*(1[).]|2[).]|batch:|do all\b)/i.test(s)||/\b(haiku|poem|story|song|essay)\b/i.test(l)||/\b\d+\s*(lines?|words?|points?)\b/i.test(l))return'whole';
 if(/^worst[:\s]/i.test(l))return'worst'; if(/^antigravity failed/i.test(l))return'fallback';
 if(/^(fix yourself|self heal|health check)/i.test(l))return'heal'; if(/^repair yourself/i.test(l))return'repair';
 if(/^(general knowledge|gk)\b/i.test(l))return'gk';
 if(/\b(send email|delete all|publish|buy|pay|book (it|this|now))\b/i.test(l))return'approval';
 if(/\bconnectors?\b/i.test(l))return'connectors';
 if(/\b(database schema|refactor|full[- ]stack|backend|api design)\b/i.test(l))return'code';
 if(/\bwhy\b.*\b(lagging|slow|crashing|not working|error)\b/i.test(l))return'diagnosis';
 if(/\b(find|search|show).*\b(hotels?|flights?)\b|\bflights?\b.*\bto\b/i.test(l))return'booking';
 if(/\b(build|create|make|design|show|open)\b.*\b(website|app|game|dashboard|calculator|map|3d|demo|page)\b|makemytrip|^(india|world) map$/i.test(l))return'build';
 if(/\b(weather|convert|airport code|news|price|time in)\b/i.test(l))return'world';
 return'chat';}
// Guard: local tool routers must never hijack whole/creative/numbered asks.
function guard(s){const c=classify(s);return c==='whole'||c==='code'||c==='diagnosis';}
function plan(s){const c=classify(s);return['Understand: '+c,'Plan before build (Superpowers/GSD)','Use best free model/tool','Verify result (golden checks)','Repair same turn if weak','Show result only, code hidden'];}
function verifyBuild(html){html=String(html||'');const checks={
 complete:/<!doctype|<html/i.test(html),viewport:/viewport/i.test(html),
 visible:(html.replace(/<[^>]+>/g,' ').trim().length>40),
 controls:/<button|<input|<canvas|onclick|addEventListener/i.test(html),
 touch:/touch|pointer|click/i.test(html),mobile:/max-width|100%|dvh|safe-area/i.test(html),
 noSecrets:!/sk-[A-Za-z0-9]{20,}|nvapi-|gsk_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{20,}/.test(html),
 noHeavy3D:!/three(\.min)?\.js|WebGLRenderer/i.test(html),
 noPlaceholder:!/TODO|lorem ipsum|coming soon/i.test(html)};
 const passed=Object.values(checks).filter(Boolean).length;
 return{checks,passed,total:Object.keys(checks).length,ok:passed>=8};}
function scrub(s){return String(s||'').replace(/\b(sk-[A-Za-z0-9_-]{16,}|nvapi-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,}|csk-[A-Za-z0-9_-]{10,}|ya29\.[A-Za-z0-9_-]{10,}|github_pat_[A-Za-z0-9_]{20,}|Bearer\s+[A-Za-z0-9._-]{16,}|gh[pousr]_[A-Za-z0-9]{20,})\b/g,'[secret hidden]');}
function evalGolden(){let pass=0;const rows=GOLDEN.map(([q,want])=>{const got=classify(q);const ok=got===want;if(ok)pass++;return{q,want,got,ok};});
 return{pass,total:GOLDEN.length,rows};}
function command(s){return /^\/?(best|memo best|golden|golden tests|eval|quality check)\s*[?.!]*$/i.test(String(s||'').trim());}
function answer(){const e=evalGolden();return '🏆 **Memo Best v132**\n\nGolden tests: **'+e.pass+'/'+e.total+'** routing checks pass (deterministic, free, on-device).\n\nHow Memo works now:\n- Plan before build, verify before claiming done\n- Numbered/creative asks stay whole — no tool hijack\n- Error → different model family → repair → Antigravity handoff\n- Light canvas 3D, no heavy WebGL/black screen\n- Results in chat, code never in chat\n- Approval before send/delete/buy/publish\n- Secrets scrubbed, never in repo/chat\n\nTry: `worst: build a physics game` · `build 3D aeroplane` · `self test`';}
window.MemoBest={classify,guard,plan,verifyBuild,scrub,evalGolden,command,answer,GOLDEN};
})();
