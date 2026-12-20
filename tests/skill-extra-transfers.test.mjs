import test from 'node:test';
import assert from 'node:assert/strict';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {extraTransferSteps} from '../modules/study/skill-extra-transfers.js';
import {skillPaths} from '../modules/study/skill-tree-data.js';

test('eight bilingual scenarios use validated routes and answer keys',()=>{
 const network=createNetwork(), entries=Object.values(extraTransferSteps).flat();
 assert.equal(entries.length,8);
 assert.equal(new Set(entries.map(x=>x.id)).size,8);
 const correct=['Am Samstag um 16 Uhr bei Lin.','320 814','Einen Kaffee ohne Milch, bitte.','Am Brunnen links.','Hotel A.','Um 8:10 Uhr von Gleis 2.','Bonn','Können Sie mir bitte helfen?'];
 entries.forEach((x,i)=>{
  const {entry:e}=x;
  assert.equal(e.correct.length,1);
  assert.equal(e.options[e.correct[0]].text,correct[i]);
  assert.equal(e.options.length,3);
  assert.equal(new Set(e.options.map(o=>o.text)).size,3);
  assert.ok(e.passageZh&&e.zh&&e.options.every(o=>o.zh)&&e.feedback.de&&e.feedback.zh);
  assert.ok(network.nodes.some(n=>n.id===x.id&&n.href));
  for(const source of x.from)assert.ok(network.edges.some(edge=>edge.a===source&&edge.b===x.id&&edge.kind==='relation'));
 });
 for(const [id,entries] of Object.entries(extraTransferSteps)){
   const path=skillPaths.find(p=>p.id===id);
   assert.equal(entries.length,2);
   for(const x of entries){
     const i=path.steps.findIndex(step=>step.id===x.id);
     assert.ok(i>=0&&i<path.steps.length-2);
   }
 }
});