import test from 'node:test';
import assert from 'node:assert/strict';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {focusLinks,focusView} from '../modules/study/skill-network-focus.js';
const {nodes,edges}=createNetwork(), byId=new Map(nodes.map(n=>[n.id,n]));
test('all original nodes are preserved and sequence arrows run forward',()=>{
 assert.equal(nodes.length,103);assert.equal(edges.length,216);
 for(const e of edges.filter(e=>e.kind==='sequence')){
   assert.equal(byId.get(e.a).group,byId.get(e.b).group);
   assert.equal(byId.get(e.a).position+1,byId.get(e.b).position);
 }
});
test('Uhrzeiten isolates prior, next and transfer; excludes hub',()=>{
 const id='grundlagen-volle-stunde', links=focusLinks(edges,id);
 assert.ok(links.before.length&&links.after.length);
 assert.ok(links.reuseAfter.includes('zug-volle-stunde'));
 assert.ok(links.reuseAfter.includes('organisation-zeitangaben'));
 assert.ok(!Object.values(links).flat().includes('grundlagen'));
 assert.ok(focusLinks(edges,'organisation-zeitangaben').reuseBefore.includes(id));
});
test('every focused view centers its node and retains the whole neighborhood',()=>{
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
