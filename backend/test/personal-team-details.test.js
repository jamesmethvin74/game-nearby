import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const html=readFileSync(new URL("../../personal/index.html",import.meta.url),"utf8");
test("personal page has valid JS, location filter, six team details and standings request",()=>{const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);assert.equal(scripts.length,2);scripts.forEach(s=>new vm.Script(s));assert.match(scripts[0],/filters\.place!=='local'\|\|g\.local/);assert.match(scripts[0],/api\/v1\/standings\?/);assert.match(scripts[0],/team_statuses/);assert.match(html,/id="team-dialog"/);assert.match(html,/Played in Conway/);assert.match(scripts[1],/personal-device-owner-v1/);});
