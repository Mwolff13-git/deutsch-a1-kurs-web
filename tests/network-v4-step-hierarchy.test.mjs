import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {createStepHierarchy,stepHierarchyProjection,layoutStepHierarchyOverview,layoutLocalStepHierarchy,sourceResource,stepCompletion,SEMANTIC_STEP_KEY} from '../modules/study/network-step-hierarchy.js';
import {stepGroupRegister} from '../modules/study/network-step-register.js';
import {cleanNetworkFrame} from '../modules/study/network-v4-session.js';
const load=n=>JSON.parse(fs.readFileSync(new URL('../inhalte/lernen/network-v4/'+n+'.json',import.meta.url)));
const overview=load('overview'),index=createV4Index({overview,catalog:load('catalog'),relations:load('relations')});
const raw=index.projection('steps'),h=createStepHierarchy(raw);
const project=(virtualId,focusId='a1-root')=>stepHierarchyProjection(h,index,{focusId,virtualId,deep:true});
test('five stages, 14 real competence groups and 52 source families; every ranked canonical ID remains in exactly one hierarchy',()=>{
 assert.deepEqual(h.stages.map(x=>x.members.length),[10,30,42,28,3]);
 assert.equal(h.groups.length,14);assert.equal(h.families.length,52);
 assert.equal(h.memberFamily.size,113);
 assert.deepEqual(h.families.flatMap(x=>x.members).sort(),[...h.memberGroup.keys()].sort());
 assert.equal(h.exact.length,164);
 for(const v of h.virtual.values()){
   assert.ok(SEMANTIC_STEP_KEY.test(v.id));assert.ok(v.title.every(Boolean));
   assert.ok(!index.get(v.id)&&!v.progressId&&!v.href);
   const children=v.children.map(id=>h.virtual.get(id)??index.get(id));
   assert.ok(children.every(Boolean));
   if(v.kind!=='step-family')assert.deepEqual(children.flatMap(c=>c.members??[c.id]).sort(),[...v.members].sort());
 }
 const initial=project(null);assert.equal(initial.available.length,5);assert.equal(initial.nextIds.size,14);assert.equal(initial.edges.length,0);
 assert.deepEqual(initial.stepEvidence, h.exact);
});
test('focused canonical steps retain all incident actual edges and exact navigable source, never add a fabricated source edge',()=>{
 for(const id of h.memberFamily.keys()){
   const n=index.get(id),p=project(null,id),expected=index.neighbors(id).flatMap(r=>r.edges).map(e=>e.id).sort();
   assert.deepEqual(p.edges.map(e=>e.id).sort(),expected,id);
   const source=sourceResource(n,index);assert.ok(source?.href,id);
   assert.equal(source.progressId,n.progressId,id);
   if(stepGroupRegister[id][2].startsWith('embedded:'))assert.equal(source.href,n.href,id);
   else assert.equal(source.id,stepGroupRegister[id][2],id);
   assert.ok(p.nodes.some(x=>x.id===source.id),id);
 }
});
test('source hierarchy progress is an aggregation of actual existing progress only, no virtual progress IDs',()=>{
 const stage=h.stages[0],one=h.canonical.get(stage.members[0]);
 assert.deepEqual(stepCompletion(stage.members,h.canonical,{}),{done:0,total:10});
 assert.deepEqual(stepCompletion(stage.members,h.canonical,{[one.progressId]:'learned'}),{done:stage.members.filter(id=>h.canonical.get(id).progressId===one.progressId).length,total:10});
 assert.deepEqual(stepCompletion(stage.members,h.canonical,{[one.progressId]:'attempted'}),{done:0,total:10});
});
test('all five stages and every virtual branch fit 286/320/390/1280 viewports with separated primary dots',()=>{
 for(const width of [286,320,390,1280]){
   const frame={width,height:width<=390?384:592},g=layoutStepHierarchyOverview(h,frame);
   for(const stage of h.stages){
     const {x,y}=g.positions.get(stage.id);
     assert.ok(x>22&&x<width-22&&y>49&&y<frame.height-22);
   }
   for(const v of h.virtual.values()){
     const p=project(v.id),g=layoutLocalStepHierarchy(p,frame,v.id);
     assert.equal(g.positions.size,p.nodes.length,v.id);
     assert.deepEqual(g.positions.get(v.id),{x:0,y:0});
     for(const [id,q] of g.positions){
       assert.ok(Math.abs(q.x)<=width/2-12&&Math.abs(q.y)<=frame.height/2-12,id);
     }
     const pri=p.available.map(n=>g.positions.get(n.id));
     for(let i=0;i<pri.length;i++)for(let j=i+1;j<pri.length;j++)
       assert.ok(Math.hypot(pri[i].x-pri[j].x,pri[i].y-pri[j].y)>29,v.id+' at '+width);
   }
 }
});
test('session permits semantic steps up to five, does not expand themes or accept cross-scope virtual frames',()=>{
 const base={mode:'steps',focus:'a1-root',camera:{x:0,y:0,z:1},viewport:{width:320,height:384}};
 assert.equal(cleanNetworkFrame({...base,level:2,stepGroupKey:'sstage:2'}).stepGroupKey,'sstage:2');
 assert.equal(cleanNetworkFrame({...base,level:3,stepGroupKey:'sgrp:2:words'}).stepGroupKey,'sgrp:2:words');
 assert.equal(cleanNetworkFrame({...base,level:4,stepGroupKey:'sfam:2:words:menschen'}).stepGroupKey,'sfam:2:words:menschen');
 assert.equal(cleanNetworkFrame({...base,level:5,focus:'grundlagen-name'}).level,5);
 assert.equal(cleanNetworkFrame({...base,mode:'themes',level:5}),null);
 assert.equal(cleanNetworkFrame({...base,level:3,stepGroupKey:'sstage:2'}).stepGroupKey,undefined);
});
