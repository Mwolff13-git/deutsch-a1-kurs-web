import test from 'node:test';
import assert from 'node:assert/strict';
import {checkAnswer} from '../modules/study/model.js';
import {skillPaths,skillsRoute} from '../modules/study/skill-tree-data.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {focusLinks,focusView} from '../modules/study/skill-network-focus.js';

const {nodes,edges}=createNetwork(), byId=new Map(nodes.map(n=>[n.id,n]));
const keys={
 'menschen-transfer-treffzeit':'Mittwoch um 18 Uhr.',
 'menschen-transfer-besuch':'Bei Lin klingeln und nach rechts gehen.',
 'einkaufen-transfer-preis':'2,50 €',
 'einkaufen-transfer-abholen':'Am Freitag um 17 Uhr.',
 'unterwegs-transfer-bibliothek':'Nur mit Bus 3.',
 'unterwegs-transfer-fahrkarte':'Zwei Einzelfahrten.',
 'organisation-transfer-arztzeit':'Dienstag um 10:30 Uhr passt mir.',
 'organisation-transfer-praxisweg':'An der Ampel links gehen und den Eingang neben der Apotheke nehmen.'
};
test('each of four branches contains two bilingual original choices and preserves its final self-check',()=>{
 assert.equal(skillPaths[0].steps.filter(s=>s.transferTitle).length,0);
 const seen=new Set();
 for(const g of skillPaths.slice(1)){
   const items=g.steps.filter(s=>s.transferTitle&&s.entry.type==='choice');
   assert.equal(items.length,2);
   assert.equal(g.steps.at(-1).entry.type,'self');
   for(const s of items){
     seen.add(s.id);
     const e=s.entry;
     assert.equal(e.type,'choice');
     assert.ok(/\p{Script=Han}/u.test(s.transferTitle[1]+e.passageZh+e.zh+e.feedback.zh));
     assert.ok(e.passage&&e.zh&&e.feedback.de&&e.feedback.zh&&e.options.every(o=>o.text&&o.zh));
     assert.deepEqual(e.options.map((o,i)=>checkAnswer(e,i)?o.text:null).filter(Boolean),[keys[s.id]]);
   }
 }
 assert.deepEqual([...seen].sort(),Object.keys(keys).sort());
});
test('each transfer has a real, reachable source and destination',()=>{
 assert.equal(nodes.length,103);assert.equal(edges.length,216);
 for(const g of skillPaths)for(const s of g.steps.filter(s=>s.transferTitle)){
   const destination=byId.get(s.id);
   assert.equal(destination.href,skillsRoute(g.id,s.id));
   for(const id of s.from){
     assert.notEqual(byId.get(id).group,g.id);
     assert.ok(focusLinks(edges,id).reuseAfter.includes(s.id));
     assert.ok(focusLinks(edges,s.id).reuseBefore.includes(id));
   }
 }
});
test('focus still centers all nodes and fits linked neighbors',()=>{
 for(const n of nodes.filter(n=>n.position)){
   const peers=Object.values(focusLinks(edges,n.id)).flat().map(id=>byId.get(id));
   const v=focusView(n,peers);
   assert.equal(v.x,n.x);assert.equal(v.y,n.y);
   for(const peer of peers){
     assert.ok(Math.abs(peer.x-v.x)*v.z<470);
     assert.ok(Math.abs(peer.y-v.y)*v.z<405);
   }
 }
});
