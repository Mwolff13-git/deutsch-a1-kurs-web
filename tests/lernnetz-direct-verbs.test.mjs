import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root=await fs.access(new URL('../dist/verben/',import.meta.url)).then(()=>new URL('../dist/',import.meta.url),()=>new URL('../',import.meta.url));
const mod=p=>import(new URL('modules/study/'+p+'.js',root));
const {directVerbAssignment}=await mod('skill-network-direct-verb-data');
const {verbAssignment,verbFan,verbZoomStart,verbZoomMax}=await mod('skill-network-direct-verbs');
const {parseVerbIndex}=await mod('skill-network-verb-module');
const {createNetwork}=await mod('skill-network-model');
const {pinchMap}=await mod('skill-network-gestures');
const {spreadAt}=await mod('skill-network-spread');
const {validateGraphContext}=await mod('skill-network-context');
const index=parseVerbIndex(JSON.parse(await fs.readFile(new URL('verben/catalog-index.json',root),'utf8')));
const byId=new Map(createNetwork().nodes.map(n=>[n.id,n]));
test('all 152 verbs have distinct canonical routes from existing learning steps',()=>{
 const direct=verbAssignment(index,directVerbAssignment);
 assert.equal(direct.byVerb.size,152);
 assert.equal(direct.bySkill.size,53);
 for(const [node,cards] of direct.bySkill){
   assert.ok(byId.get(node)?.position,node);
   assert.ok(cards.length<=6);
   for(const c of cards)assert.equal(new URL(c.href,'https://test.invalid/').searchParams.get('verb'),c.id.slice(5));
 }
 assert.deepEqual(direct.bySkill.get('unterwegs-schreiben-bahnhof').map(c=>c.id),['verb:abfahren','verb:einsteigen','verb:abholen','verb:ankommen']);
});
test('at phone widths the fan leaves separate rows and tap targets',()=>{
 for(const width of [290,320,360,390,740]){
   const height=360,a={x:width/2,y:height/2};
   const nodes=verbFan(a,width,height,6);assert.equal(nodes.length,6);
   for(const [i,p] of nodes.entries()){
     assert.ok(p.x>=13&&p.x+p.labelWidth+14<=width);
     assert.ok(p.y>=20&&p.y+22<=height);
     for(const q of nodes.slice(0,i))assert.ok(Math.abs(p.y-q.y)>=42||Math.abs(p.x-q.x)>=Math.min(p.labelWidth,q.labelWidth)+26);
   }
 }
});
test('normal pinch can pass the verb threshold without moving its focus point',()=>{
 const frame={left:0,top:0,width:375,height:360};
 const view={x:0,y:0,z:3};
 const d=pinchMap(view,frame,[{x:145,y:180},{x:230,y:180}],[{x:105,y:180},{x:270,y:180}],spreadAt,verbZoomMax);
 assert.ok(d.z>verbZoomStart);assert.ok(d.z>4);assert.deepEqual([d.x,d.y],[0,0]);
 const owner=byId.get('unterwegs-schreiben-bahnhof');
 assert.equal(validateGraphContext({selected:owner.id,group:owner.group,cross:false,view:d,verbFocus:owner.id},byId).verbFocus,owner.id);
});
