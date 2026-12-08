import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html = readFileSync(new URL('../../personal/index.html',import.meta.url),'utf8');
test('personal schedule page has valid inline JS and bounded school scope',()=>{
  const script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  assert.doesNotThrow(()=>new vm.Script(script));
  assert.match(script,/SCHOOLS=\{conway:'Conway',uca:'UCA'\}/);
  assert.match(script,/\['football','basketball'\]/);
  assert.match(script,/America\/Chicago/);
  assert.match(script,/\/api\/v1\/schools\//);
  assert.match(html,/Today in Conway/);
});
