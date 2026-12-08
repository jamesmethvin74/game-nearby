const ROOT="/api/v1/personal-push/";
const ORIGIN="https://localbleachersar-sports-api.james-methvin74.workers.dev";
const PAIR_HASH="7875e48dfc4f028c07b5ebc3265fb1bd8e59703747987ff4eb9960e3f02259a3";
const PAIR_EXPIRES=Date.parse("2026-12-16T06:00:00Z");
const enc=new TextEncoder();
const bytes=s=>enc.encode(s);
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
const concat=(...parts)=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let i=0;for(const p of parts){out.set(p,i);i+=p.length;}return out;};
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes(s))),x=>x.toString(16).padStart(2,"0")).join("");
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"}});
const schema=`CREATE TABLE IF NOT EXISTS personal_push_device (
 id INTEGER PRIMARY KEY CHECK(id=1), public_key TEXT NOT NULL, private_jwk TEXT NOT NULL,
 owner_hash TEXT, endpoint TEXT, p256dh TEXT, auth TEXT, last_sent_day TEXT, last_attempt_day TEXT, last_test_at INTEGER
)`;
async function row(db){return db.prepare("SELECT * FROM personal_push_device WHERE id=1").first();}
async function init(db){
 let r;
 try{r=await row(db);}catch(e){if(!String(e.message).includes("no such table"))throw e;await db.prepare(schema).run();}
 if(r)return r;
 const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
 const pub=b64(await crypto.subtle.exportKey("raw",pair.publicKey));
 const priv=JSON.stringify(await crypto.subtle.exportKey("jwk",pair.privateKey));
 await db.prepare("INSERT OR IGNORE INTO personal_push_device(id,public_key,private_jwk) VALUES(1,?,?)").bind(pub,priv).run();
 return row(db);
}
export function safeEndpoint(s){
 try{const u=new URL(s);return u.protocol==="https:"&&u.hostname==="fcm.googleapis.com"&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/(?:fcm\/send|wp)\/[A-Za-z0-9_:.-]+$/.test(u.pathname)&&s.length<=2048;}catch{return false;}
}
function validSubscription(s){
 try{return safeEndpoint(s.endpoint)&&/^[A-Za-z0-9_-]{87}$/.test(s.keys.p256dh)&&unb64(s.keys.p256dh)[0]===4&&/^[A-Za-z0-9_-]{22}$/.test(s.keys.auth)&&unb64(s.keys.auth).length===16;}catch{return false;}
}
const tokenValid=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{43}$/.test(s);
async function hkdf(ikm,salt,info,n){
 const k=await crypto.subtle.importKey("raw",ikm,"HKDF",false,["deriveBits"]);
 return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt,info},k,n*8));
}
export async function encryptPayload(device,payload){
 const ua=unb64(device.p256dh),auth=unb64(device.auth),salt=random(16);
 const recipient=await crypto.subtle.importKey("raw",ua,{name:"ECDH",namedCurve:"P-256"},false,[]);
 const ephemeral=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
 const sender=new Uint8Array(await crypto.subtle.exportKey("raw",ephemeral.publicKey));
 const shared=new Uint8Array(await crypto.subtle.deriveBits({name:"ECDH",public:recipient},ephemeral.privateKey,256));
 const ikm=await hkdf(shared,auth,concat(bytes("WebPush: info\0"),ua,sender),32);
 const key=await hkdf(ikm,salt,bytes("Content-Encoding: aes128gcm\0"),16);
 const nonce=await hkdf(ikm,salt,bytes("Content-Encoding: nonce\0"),12);
 const aes=await crypto.subtle.importKey("raw",key,{name:"AES-GCM"},false,["encrypt"]);
 const clear=concat(bytes(JSON.stringify(payload)),Uint8Array.of(2));
 if(clear.length>3900)throw Error("push_payload_too_large");
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce,tagLength:128},aes,clear));
 return concat(salt,Uint8Array.of(0,0,16,0,65),sender,cipher);
}
export async function send(device,payload,fetcher=fetch){
 let stage="subscription";
 try{
 if(!validSubscription({endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth}}))throw Error("invalid_subscription");
 stage="signing_key";
 const key=await crypto.subtle.importKey("jwk",JSON.parse(device.private_jwk),{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const header=b64(bytes(JSON.stringify({typ:"JWT",alg:"ES256"})));
 const claims=b64(bytes(JSON.stringify({aud:"https://fcm.googleapis.com",exp:Math.floor(Date.now()/1000)+3600,sub:ORIGIN})));
 const unsigned=header+"."+claims;
 stage="signing";
 const sig=b64(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,bytes(unsigned)));
 stage="encryption";
 const body=await encryptPayload(device,payload);
 // Cloudflare compatibility date predates redirect:error. Never follow redirects with VAPID credentials.
 stage="transport";
 const res=await fetcher(device.endpoint,{method:"POST",redirect:"manual",headers:{Authorization:"vapid t="+unsigned+"."+sig+", k="+device.public_key,TTL:"3600",Urgency:"normal","Content-Encoding":"aes128gcm","Content-Type":"application/octet-stream"},body});
 return res.status;
 }catch(e){console.error("personal_push_send_failed",stage,e?.name||"Error");throw new Error("push_"+stage+"_failed");}
}
async function clearEndpoint(db,d){await db.prepare("UPDATE personal_push_device SET endpoint=NULL,p256dh=NULL,auth=NULL WHERE id=1 AND endpoint=?").bind(d.endpoint).run();}
export async function personalPushFetch(request,env){
 const url=new URL(request.url);
 if(!url.pathname.startsWith(ROOT))return null;
 if(url.origin!==ORIGIN)return json({error:"production_only"},403);
 try{
  if(request.method==="GET"&&url.pathname===ROOT+"key"){
   const d=await init(env.DB);
   return json({publicKey:d.public_key,paired:!!d.owner_hash});
  }
  if(request.method!=="POST"||request.headers.get("origin")!==ORIGIN||!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"not_found"},404);
  const input=await request.text();if(input.length>4096)return json({error:"request_too_large"},413);
  const data=JSON.parse(input);
  if(!tokenValid(data.owner))return json({error:"unauthorized"},403);
  const ownerHash=await digest(data.owner),d=await init(env.DB),owned=d.owner_hash===ownerHash;
  if(url.pathname===ROOT+"subscribe"){
   if(!validSubscription(data.subscription))return json({error:"unsupported_android_subscription"},400);
   if(!owned&&(d.owner_hash||Date.now()>PAIR_EXPIRES||!tokenValid(data.pair)||await digest(data.pair)!==PAIR_HASH))return json({error:"private_pairing_required"},403);
   const s=data.subscription;
   const result=await env.DB.prepare("UPDATE personal_push_device SET owner_hash=?,endpoint=?,p256dh=?,auth=? WHERE id=1 AND (owner_hash IS NULL OR owner_hash=?)").bind(ownerHash,s.endpoint,s.keys.p256dh,s.keys.auth,ownerHash).run();
   return result.meta.changes===1?json({ok:true}):json({error:"already_paired"},409);
  }
  if(!owned)return json({error:"unauthorized"},403);
  if(url.pathname===ROOT+"status")return json({enabled:!!d.endpoint});
  if(url.pathname===ROOT+"disable"){await clearEndpoint(env.DB,d);return json({ok:true});}
  if(url.pathname===ROOT+"test"){
   if(!d.endpoint)return json({error:"not_subscribed"},409);
   const now=Date.now(),r=await env.DB.prepare("UPDATE personal_push_device SET last_test_at=? WHERE id=1 AND (last_test_at IS NULL OR last_test_at<?)").bind(now,now-60000).run();
   if(r.meta.changes!==1)return json({error:"test_rate_limited"},429);
   let status;
   try{status=await send(d,{title:"LocalBleachersAR",body:"Your game-day notifications are working!",tag:"personal-test"});}catch(e){return json({error:/^push_(subscription|signing_key|signing|encryption|transport)_failed$/.test(e.message)?e.message:"push_delivery_failed"},502);}
   if(status===404||status===410)await clearEndpoint(env.DB,d);
   return status>=200&&status<300?json({ok:true,pushStatus:status}):json({error:"push_rejected",pushStatus:status},502);
  }
  return json({error:"not_found"},404);
 }catch(e){console.error("personal_push_request_failed",e?.name||"Error");return json({error:"personal_push_failed"},500);}
}
const dayFormat=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"});
const clockFormat=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const timeFormat=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",hour:"numeric",minute:"2-digit"});
export function localDay(d){return dayFormat.format(d);}
export function dailyWindow(d){return ["08:00","08:30"].includes(clockFormat.format(d));}
export function qualifyingGames(payload,school,day){
 return (payload.games||[]).filter(g=>{
  const date=new Date(g.scheduled_at||g.canonical_scheduled_at),sport=String(g.sport||"").toLowerCase(),status=String(g.status||g.canonical_status||"").toUpperCase();
  const venue=String(g.venue||g.canonical_venue||""),city=String(g.city||g.venue_city||g.canonical_venue_city||"").trim();
  const local=/^conway(?:,\s*(?:ar|arkansas))?$/i.test(city)||(!city&&(/\bconway\b/i.test(venue)||/\b(farris center|estes stadium|buzz bolding arena|john m[cC]onnell stadium)\b/i.test(venue)));
  return Number.isFinite(+date)&&localDay(date)===day&&local&&["football","basketball"].includes(sport)&&["SCHEDULED","LIVE","IN_PROGRESS","FINAL"].includes(status);
 }).map(g=>({...g,school}));
}
export async function runPersonalPush(controller,env,ctx,app){
 const now=new Date(controller.scheduledTime||Date.now());if(!dailyWindow(now))return;
 let d;
 try{d=await row(env.DB);}catch(e){if(String(e.message).includes("no such table"))return;throw e;}
 const day=localDay(now);if(!d?.endpoint||d.last_sent_day===day||d.last_attempt_day===day)return;
 const payloads=await Promise.all(["conway","uca"].map(async school=>{const r=await app.fetch(new Request(ORIGIN+"/api/v1/schools/"+school+"/schedule",{headers:{accept:"application/json"}}),env,ctx);if(!r.ok)throw Error("schedule_http_"+r.status);const p=await r.json();if(!Array.isArray(p.games))throw Error("invalid_schedule");return qualifyingGames(p,school,day);}));
 const games=[...new Map(payloads.flat().map(g=>[g.canonical_event_id||g.id,g])).values()].sort((a,b)=>Date.parse(a.scheduled_at||a.canonical_scheduled_at)-Date.parse(b.scheduled_at||b.canonical_scheduled_at));
 if(!games.length)return;
 const body=games.map(g=>{const gender=String(g.gender||"").toLowerCase(),sport=g.sport==="football"?"Football":(gender==="girls"?"Girls' ":gender==="boys"?"Boys' ":gender==="women"?"Women's ":gender==="men"?"Men's ":"")+"basketball";return (g.school==="uca"?"UCA":"Conway")+" "+sport+" vs "+String(g.opponent||"TBA")+" • "+(g.scheduled_time_known===0?"Time TBA":timeFormat.format(new Date(g.scheduled_at||g.canonical_scheduled_at)))+" • "+String(g.venue||g.canonical_venue||"Venue TBA");}).join("\n").slice(0,1800);
 const lock=await env.DB.prepare("UPDATE personal_push_device SET last_attempt_day=? WHERE id=1 AND endpoint=? AND (last_attempt_day IS NULL OR last_attempt_day<>?)").bind(day,d.endpoint,day).run();
 if(lock.meta.changes!==1)return;
 let status;
 try{status=await send(d,{title:"Game day in Conway",body,tag:"game-day-"+day});}catch(e){console.error("personal_push_send_uncertain",e?.name||"Error");return;}
 if(status>=200&&status<300)await env.DB.prepare("UPDATE personal_push_device SET last_sent_day=? WHERE id=1 AND endpoint=?").bind(day,d.endpoint).run();
 else if(status===404||status===410)await clearEndpoint(env.DB,d);
 else {await env.DB.prepare("UPDATE personal_push_device SET last_attempt_day=NULL WHERE id=1 AND endpoint=? AND last_attempt_day=?").bind(d.endpoint,day).run();console.error("personal_push_rejected",status);}
}
