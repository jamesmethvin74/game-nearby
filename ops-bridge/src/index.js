const CF_API = "https://api.cloudflare.com/client/v4";
const GITHUB_API = "https://api.github.com";
const GITHUB_REPO = "jamesmethvin74/game-nearby";
const WATCHED_BRANCH = "feature/live-sports-pipeline-m1";

function json(body, status = 200) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*"
    }
  });
}

async function github(path) {
  const response = await fetch(GITHUB_API + path, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "localbleachersar-ops-bridge",
      "x-github-api-version": "2022-11-28"
    }
  });
  const text = await response.text();
  let payload;
  try { payload = JSON.parse(text); } catch { payload = { raw: text }; }
  if (!response.ok) {
    const message = payload?.message || `GitHub API HTTP ${response.status}`;
    throw new Error(message);
  }
  return payload;
}

async function cf(env, path) {
  if (!env.CLOUDFLARE_API_TOKEN) throw new Error("ops_bridge_token_missing");
  const response = await fetch(CF_API + path, {
    headers: {
      authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
      accept: "application/json"
    }
  });
  const text = await response.text();
  let payload;
  try { payload = JSON.parse(text); } catch { payload = { raw: text }; }
  if (!response.ok || payload?.success === false) {
    const message = payload?.errors?.map(x => x?.message).filter(Boolean).join("; ")
      || `Cloudflare API HTTP ${response.status}`;
    throw new Error(message);
  }
  return payload;
}

function flattenStrings(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const item of value) flattenStrings(item, out);
  else if (value && typeof value === "object") for (const item of Object.values(value)) flattenStrings(item, out);
  return out;
}

function sanitize(line) {
  return String(line)
    .replace(/Bearer\s+[A-Za-z0-9._~+\/-]+/gi, "Bearer [REDACTED]")
    .replace(/(token|secret|password|api[_-]?key)\s*[=:]\s*[^\s"'<>]+/gi, "$1=[REDACTED]")
    .replace(/[A-Za-z0-9_-]{40,}/g, "[REDACTED_LONG_VALUE]")
    .slice(0, 1200);
}

function errorSummary(payload) {
  const lines = flattenStrings(payload)
    .map(sanitize)
    .map(x => x.trim())
    .filter(Boolean);
  const relevant = lines.filter(x => /error|fail|fatal|npm err|wrangler|exception|denied|unauthor|invalid/i.test(x));
  return [...new Set((relevant.length ? relevant : lines).slice(-30))];
}

function versionIdFromSummary(summary) {
  const match = String(summary || "").match(/Version ID:\s*([0-9a-f-]+)/i);
  return match ? match[1] : null;
}

function selectWorkerCheck(payload, targetWorker) {
  const expected = `Workers Builds: ${targetWorker}`;
  return (payload?.check_runs || []).find(row =>
    row?.name === expected &&
    row?.app?.slug === "cloudflare-workers-and-pages"
  ) || null;
}

function checkSummary(row) {
  return {
    source: "github_cloudflare_check_run",
    build_uuid: row?.external_id || null,
    status: row?.status || null,
    outcome: row?.conclusion || null,
    commit_hash: row?.head_sha || null,
    branch: row?.pull_requests?.[0]?.head?.ref || null,
    version_id: versionIdFromSummary(row?.output?.summary),
    started_at: row?.started_at || null,
    completed_at: row?.completed_at || null,
    details_url: row?.details_url || null
  };
}

async function enrichFailureLogs(env, summary) {
  if (summary.outcome !== "failure" || !summary.build_uuid) return summary;

  if (!env.CLOUDFLARE_API_TOKEN) {
    summary.log_enrichment = {
      status: "skipped",
      reason: "cloudflare_api_token_not_required_for_build_status"
    };
    return summary;
  }

  try {
    const logs = await cf(
      env,
      `/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/builds/builds/${encodeURIComponent(summary.build_uuid)}/logs`
    );
    summary.error_summary = errorSummary(logs);
    summary.log_enrichment = { status: "ok" };
  } catch (error) {
    summary.log_enrichment = {
      status: "unavailable",
      reason: sanitize(error?.message || error)
    };
  }
  return summary;
}


async function directBuildLog(env, buildUuid) {
  const payload = await cf(
    env,
    `/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/builds/builds/${encodeURIComponent(buildUuid)}/logs`
  );
  const lines = flattenStrings(payload)
    .map(sanitize)
    .map(x => x.trim())
    .filter(Boolean);
  return {
    source: "cloudflare_build_logs_direct",
    build_uuid: buildUuid,
    error_summary: errorSummary(payload),
    log_tail: [...new Set(lines.slice(-120))]
  };
}

async function buildForSha(env, sha) {
  const payload = await github(
    `/repos/${GITHUB_REPO}/commits/${encodeURIComponent(sha)}/check-runs?per_page=100`
  );
  const row = selectWorkerCheck(payload, env.TARGET_WORKER_NAME);
  if (!row) return null;
  return enrichFailureLogs(env, checkSummary(row));
}

async function latestWatchedSha() {
  const payload = await github(
    `/repos/${GITHUB_REPO}/branches/${encodeURIComponent(WATCHED_BRANCH)}`
  );
  return payload?.commit?.sha || null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Preview-only host: never serve this UI or forward schedule calls on production.
    const isPersonalPreview = url.hostname === "preview-conway-localbleachersar-ops-bridge.james-methvin74.workers.dev" || /^[0-9a-f]{8}-localbleachersar-ops-bridge\.james-methvin74\.workers\.dev$/.test(url.hostname);
    if (isPersonalPreview && request.method === "GET") {
      if (url.pathname === "/personal/" || url.pathname === "/personal/index.html") {
        return new Response("<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><meta name=\"theme-color\" content=\"#101826\"><meta name=\"apple-mobile-web-app-capable\" content=\"yes\"><title>LocalBleachersAR • Conway</title>\n<style>\n:root{color-scheme:dark;font-family:system-ui,sans-serif;background:#101826;color:#f0f4fb}*{box-sizing:border-box}body{margin:0}main{max-width:680px;margin:auto;padding:24px 16px 48px}h1{font-size:25px;margin:0 0 4px}h2{font-size:16px;margin:25px 0 10px;color:#c2cce0}.sub,small{color:#abbad0}.toolbar{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0}button{font:inherit;color:inherit;border:1px solid #38485f;background:#1d2a3d;border-radius:10px;padding:10px 13px;cursor:pointer}button[aria-pressed=true]{background:#e0eaff;color:#122039;border-color:#e0eaff}button:focus-visible,a:focus-visible{outline:3px solid #a6c7ff;outline-offset:2px}.panel{background:#1a2638;border:1px solid #314158;border-radius:14px;padding:14px;margin:12px 0}.game{display:flex;gap:12px;align-items:center;border-bottom:1px solid #304057;padding:13px 0}.game:last-child{border-bottom:0}.date{min-width:68px;color:#bdcbe0;font-size:13px}.gamebody{flex:1;min-width:0}.gamebody strong{display:block;margin:3px 0}.local{color:#93dfa7}.conway{color:#9fc4ff}.uca{color:#d8baff}.status{min-height:20px;color:#bbcade;font-size:13px}a{color:#b8d4ff}header{display:flex;justify-content:space-between;gap:8px;align-items:center}#today{margin-top:22px}#list{min-height:100px}.date strong{display:block;font-size:15px}button:disabled{opacity:.6}\n</style></head><body><main><header><div><h1>LocalBleachersAR</h1><div class=\"sub\">Conway • UCA</div></div><button id=\"refresh\">Refresh</button></header>\n<section id=\"today\" class=\"panel\" aria-live=\"polite\"></section>\n<div class=\"toolbar\" id=\"school\" aria-label=\"School\"><button data-value=\"all\" aria-pressed=\"true\">Both schools</button><button data-value=\"conway\" aria-pressed=\"false\">Conway</button><button data-value=\"uca\" aria-pressed=\"false\">UCA</button></div>\n<div class=\"toolbar\" id=\"sport\" aria-label=\"Sport\"><button data-value=\"all\" aria-pressed=\"true\">All sports</button><button data-value=\"football\" aria-pressed=\"false\">Football</button><button data-value=\"basketball\" aria-pressed=\"false\">Basketball</button></div>\n<div class=\"toolbar\" id=\"period\" aria-label=\"Schedule period\"><button data-value=\"upcoming\" aria-pressed=\"true\">Upcoming</button><button data-value=\"past\" aria-pressed=\"false\">Past games</button></div>\n<div class=\"status\" id=\"status\" role=\"status\"></div><div id=\"list\"></div>\n</main><script>\n'use strict';\nconst TZ='America/Chicago';\nconst API=location.hostname.endsWith('github.io')?'https://localbleachersar-sports-api.james-methvin74.workers.dev':'';\nconst SCHOOLS={conway:'Conway',uca:'UCA'};\nconst filters={school:'all',sport:'all',period:'upcoming'};\nconst cacheKey='personal-conway-schedules-v1';\nconst bySchool={};const errors=new Set();let loading=false;\nconst dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'});\nconst dateFormat=new Intl.DateTimeFormat('en-US',{timeZone:TZ,weekday:'short',month:'short',day:'numeric'});\nconst timeFormat=new Intl.DateTimeFormat('en-US',{timeZone:TZ,hour:'numeric',minute:'2-digit'});\nconst el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n;};\nconst day=d=>dayFormat.format(new Date(d));\nfunction normalize(g,school){\n const sport=String(g.sport||'').toLowerCase(), gender=String(g.gender||'').toLowerCase();\n if(!['football','basketball'].includes(sport))return null;\n const date=g.scheduled_at||g.canonical_scheduled_at;if(!date||!Number.isFinite(Date.parse(date)))return null;\n const status=String(g.status||g.canonical_status||'SCHEDULED').toUpperCase();\n const venue=String(g.venue||g.canonical_venue||'');\n const home=String(g.home_away||'').toLowerCase()==='home';\n // An explicitly out-of-town venue overrides home designation. Home games with no\n // explicit location are shown as home, but not asserted as verified Conway venues.\n const city=String(g.city||g.venue_city||g.canonical_venue_city||'').trim();\n const local=/^conway(?:,\\s*(?:ar|arkansas))?$/i.test(city)||(!city&&(/\\bconway\\b/i.test(venue)||/\\b(farris center|estes stadium|buzz bolding arena|john m[cC]onnell stadium)\\b/i.test(venue)));\n return {school,sport,gender,date,status,venue,home,local,opponent:String(g.opponent||'Opponent TBA'),teamScore:g.team_score,opponentScore:g.opponent_score,known:g.scheduled_time_known!==0&&g.scheduled_time_known!==false,id:String(g.canonical_event_id||g.id||'')};\n}\nfunction games(){return Object.values(bySchool).flatMap(p=>p.games||[]).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));}\nfunction label(g){return g.sport==='football'?'Football':((/^(f|female|girls|women|w|women.s)$/.test(g.gender)?(g.school==='uca'?\"Women's\":\"Girls'\"):/^(m|male|boys|men|men.s)$/.test(g.gender)?(g.school==='uca'?\"Men's\":\"Boys'\"):'')+' Basketball').trim();}\nfunction row(g){const r=el('div',null,'game'),d=el('div',null,'date'),b=el('div',null,'gamebody');d.append(el('strong',dateFormat.format(new Date(g.date))),el('span',g.known?timeFormat.format(new Date(g.date)):'Time TBA'));b.append(el('small',SCHOOLS[g.school]+' · '+label(g),g.school),el('strong',(g.home?'vs ':'at ')+g.opponent),el('small',g.venue||'Venue TBA'));if(g.local)b.append(el('small',' · Conway','local'));const score=g.status==='FINAL'&&g.teamScore!=null&&g.opponentScore!=null?g.teamScore+'–'+g.opponentScore+' Final':g.status==='SCHEDULED'?'':g.status.replaceAll('_',' ');if(score)b.append(el('div',score,'sub'));r.append(d,b);return r;}\nfunction render(){\n const now=day(Date.now()),all=games(),valid=g=>!['CANCELED','CANCELLED','POSTPONED'].includes(g.status);\n const today=document.getElementById('today');today.replaceChildren(el('strong','Today in Conway'));\n const local=all.filter(g=>day(g.date)===now&&g.local&&valid(g));\n if(local.length)local.forEach(g=>today.append(row(g)));else today.append(el('p',errors.size||loading||Object.keys(bySchool).length<2?'Local schedule not fully verified.':'No confirmed Conway games today.','sub'));\n const list=document.getElementById('list');list.replaceChildren();\n let rows=all.filter(g=>(filters.school==='all'||g.school===filters.school)&&(filters.sport==='all'||g.sport===filters.sport)&&(filters.period==='upcoming'?day(g.date)>=now&&g.status!=='FINAL':day(g.date)<now||g.status==='FINAL'));\n if(filters.period==='past')rows.reverse();\n if(!rows.length)list.append(el('p',loading?'Loading schedules…':'No games available for this selection.','sub'));\n let key='';for(const g of rows){const next=day(g.date);if(next!==key){key=next;list.append(el('h2',dateFormat.format(new Date(g.date))));}list.append(row(g));}\n const stamps=Object.values(bySchool).map(p=>p.updatedAt).filter(Boolean);document.getElementById('status').textContent=loading?'Updating schedules…':errors.size?'Could not refresh '+[...errors].map(s=>SCHOOLS[s]).join(' and ')+'. Saved games may be outdated.':stamps.length?'Updated '+new Date(Math.min(...stamps)).toLocaleString('en-US',{timeZone:TZ})+' CT':'No schedule data loaded.';\n}\ntry{const saved=JSON.parse(localStorage.getItem(cacheKey)||'{}');for(const s of Object.keys(SCHOOLS))if(Array.isArray(saved[s]?.games))bySchool[s]=saved[s];}catch{}\nasync function refresh(){\n if(loading)return;loading=true;errors.clear();document.getElementById('refresh').disabled=true;render();\n await Promise.all(Object.keys(SCHOOLS).map(async school=>{try{const response=await fetch(API+'/api/v1/schools/'+school+'/schedule',{cache:'no-store',headers:{accept:'application/json'}});if(!response.ok)throw Error('HTTP '+response.status);const payload=await response.json();if(!Array.isArray(payload.games))throw Error('Invalid schedule');const rows=payload.games.map(g=>normalize(g,school)).filter(Boolean);if(!rows.length)throw Error('No requested sports returned');const unique=new Map();for(const g of rows){const key=g.sport+'|'+g.gender+'|'+(g.id||g.date+'|'+g.opponent);unique.set(key,g);}bySchool[school]={games:[...unique.values()],updatedAt:Date.now()};}catch{errors.add(school);}}));\n try{localStorage.setItem(cacheKey,JSON.stringify(bySchool));}catch{}loading=false;document.getElementById('refresh').disabled=false;render();\n}\nfor(const group of Object.keys(filters))document.getElementById(group).addEventListener('click',e=>{const b=e.target.closest('button[data-value]');if(!b)return;filters[group]=b.dataset.value;for(const n of e.currentTarget.querySelectorAll('button'))n.setAttribute('aria-pressed',String(n===b));render();});\ndocument.getElementById('refresh').addEventListener('click',refresh);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});render();refresh();\n</script></body></html>", {headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
      }
      if (/^\/api\/v1\/schools\/(conway|uca)\/schedule$/.test(url.pathname)) {
        const upstream = await fetch("https://localbleachersar-sports-api.james-methvin74.workers.dev"+url.pathname,{headers:{accept:"application/json"}});
        return new Response(upstream.body,{status:upstream.status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
      }
    }

    try {
      if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);

      if (url.pathname === "/" || url.pathname === "/health") {
        return json({
          service: "localbleachersar-ops-bridge",
          target_worker: env.TARGET_WORKER_NAME,
          status_source: "github_cloudflare_check_run",
          cloudflare_api_role: "optional_failed-build_log_enrichment_only",
          purpose: "deterministic Cloudflare Workers build truth for automation"
        });
      }


      if (url.pathname === "/v1/build-log") {
        const buildUuid = (url.searchParams.get("build_id") || "").trim().toLowerCase();
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(buildUuid)) {
          return json({ error: "build_id_query_required", example: "/v1/build-log?build_id=<cloudflare-build-uuid>" }, 400);
        }
        return json(await directBuildLog(env, buildUuid));
      }

      if (url.pathname === "/v1/latest") {
        const sha = await latestWatchedSha();
        if (!sha) return json({ error: "watched_branch_head_not_found" }, 502);
        const build = await buildForSha(env, sha);
        if (!build) {
          return json({
            error: "build_not_found",
            target_worker: env.TARGET_WORKER_NAME,
            sha
          }, 404);
        }
        return json({
          target_worker: env.TARGET_WORKER_NAME,
          requested_sha: sha,
          build
        });
      }

      if (url.pathname === "/v1/build") {
        const sha = (url.searchParams.get("sha") || "").trim().toLowerCase();
        if (!/^[0-9a-f]{7,40}$/.test(sha)) {
          return json({ error: "sha_query_required", example: "/v1/build?sha=<git-sha>" }, 400);
        }
        const build = await buildForSha(env, sha);
        if (!build) {
          return json({
            error: "build_not_found",
            target_worker: env.TARGET_WORKER_NAME,
            sha
          }, 404);
        }
        return json({
          target_worker: env.TARGET_WORKER_NAME,
          requested_sha: sha,
          build
        });
      }

      return json({
        error: "not_found",
        endpoints: ["/health", "/v1/latest", "/v1/build?sha=<git-sha>", "/v1/build-log?build_id=<cloudflare-build-uuid>"]
      }, 404);
    } catch (error) {
      return json({
        error: "ops_bridge_failure",
        message: sanitize(error?.message || error)
      }, 502);
    }
  }
};
