import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {stepExpansionV3} from '../modules/study/network-step-expansion-data.js';
import {buildStepGroups} from '../modules/study/network-step-groups.js';
import {trackTaskState,isTrackSequence} from '../modules/study/network-step-tracks.js';
import {learningCapabilities} from '../modules/study/learning-capabilities-v1.js';
import {refreshFullEdge} from '../modules/study/network-v2-full-bundles.js';
import {stepCompletionRules} from '../modules/study/network-step-completion.js';
import {stepGroupRegister} from '../modules/study/network-step-register.js';
const docs=Object.fromEntries(['overview','catalog','relations'].map(n=>[n,JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+n+'.json',import.meta.url)))]));
const create=(options={})=>createV4Index({...docs,full:true,fullData:fullNetworkData,context:{status:'none'},...options});
const baseline=create(),v3=create({stepExpansion:true});
const old=baseline.projection('steps'),expanded=v3.projection('steps');
const oldGroups=buildStepGroups(old),newGroups=buildStepGroups(expanded);
const evidence=new Map(expanded.edges.map(e=>[e.id,e]));
const inventory=JSON.parse(readFileSync(new URL('../tools/inventories/step-expansion-v3-reviewed.json',import.meta.url)));

test('opt-in full projection adds exactly the approved accesses without editing the old map or themes',()=>{
 assert.equal(baseline.stepExpansionActive,false);assert.equal(v3.stepExpansionActive,true);
 assert.deepEqual(v3.projection('themes'),baseline.projection('themes'));
 assert.equal(oldGroups.targets.length,108);assert.equal(newGroups.targets.length,216);
 assert.equal(oldGroups.groups.length,14);assert.equal(newGroups.groups.length,22);
 assert.equal(newGroups.groups.flatMap(g=>g.members).length,221);
 assert.equal(newGroups.unassigned.length,0);
 assert.equal(newGroups.groups.flatMap(g=>g.members).length-new Set(newGroups.targets).size,5);
 assert.deepEqual([...old.edges],expanded.edges.filter(e=>!e.id.startsWith('step-expansion:')));
 for(const n of old.nodes)assert.deepEqual(v3.stepNode(n.id),n);
 for(const r of inventory){
   const n=v3.stepNode(r.targetId),original=baseline.get(r.targetId);
   assert.deepEqual(v3.get(r.targetId),original);assert.equal(n.href,original.href);assert.equal(n.progressId,original.progressId);
   assert.equal(n.stage,r.stage);assert.equal(n.stepExpansion,true);assert.equal(n.kind,'entry');
   assert.equal(newGroups.memberGroup.get(n.id),'sgrp:'+r.stage+':'+r.lane);
   assert.ok(v3.stepFamilyTitles.has(expanded.stepRegister[n.id][1]));assert.notEqual(n.title[1],'学习内容');
 }
 assert.equal(v3.stepFamilyTitles.size,55);
 for(const row of oldGroups.groups.flatMap(g=>g.rows))assert.deepEqual(expanded.stepRegister[row.node.id],stepGroupRegister[row.node.id]);
});
test('all 32 capability pairs map to exact access IDs, 5 retained and 27 new, no backward arrows or duplicate endpoint pairs',()=>{
 const rows=stepExpansionV3.evidence;
 assert.equal(rows.length,32);
 assert.equal(stepExpansionV3.relations.length,27);
 assert.equal(rows.filter(r=>r.optional).length,4);
 assert.equal(old.edges.filter(isTrackSequence).length,87);
 assert.equal(expanded.edges.filter(isTrackSequence).length,110);
 assert.equal(expanded.edges.length,185);
 const pairs=new Set();
 for(const r of rows){
   const cap=learningCapabilities.find(c=>c.id===r.capability),edge=evidence.get(r.edgeId);
   assert.equal(r.a,cap.steps[r.fromIndex].targetId);assert.equal(r.b,cap.steps[r.fromIndex+1].targetId);
   assert.equal(r.from,v3.stepNode(r.a).stage);assert.equal(r.to,v3.stepNode(r.b).stage);
   assert.ok(edge);assert.deepEqual([edge.a,edge.b].sort(),[r.a,r.b].sort());
   assert.ok(!pairs.has(JSON.stringify([edge.a,edge.b].sort())));pairs.add(JSON.stringify([edge.a,edge.b].sort()));
   if(r.optional)assert.equal(isTrackSequence(edge),false);
   if(r.edgeId.startsWith('step-expansion:')){
      assert.equal(isTrackSequence(edge),!r.optional);
      assert.ok(v3.neighbors(r.a,{mode:'steps'}).some(p=>p.edges.some(e=>e.id===edge.id)));
      assert.ok(!v3.neighbors(r.a).some(p=>p.edges.some(e=>e.id===edge.id)));
      assert.deepEqual(refreshFullEdge(edge,v3,{mode:'steps'}),edge);
   }
 }
});
test('new goals use actual result semantics and do not treat open writing as objectively correct',()=>{
 const counts={};
 for(const r of inventory){
   counts[r.resultRule]=(counts[r.resultRule]??0)+1;
   const id=r.targetId;
   assert.ok(!Object.hasOwn(stepCompletionRules,id));
   assert.equal(trackTaskState(new Map(),id,100),'fresh');
   assert.equal(trackTaskState(new Map([[id,{result:r.resultRule}]]),id,100),'learned');
   assert.equal(trackTaskState(new Map([[id,{result:r.resultRule,dueAt:100}]]),id,100),'active');
   assert.equal(trackTaskState(new Map([[id,{result:'attempted'}]]),id,100),'active');
   const wrong=r.resultRule==='correct'?'reviewed':'correct';
   assert.equal(trackTaskState(new Map([[id,{result:wrong}]]),id,100),'active');
 }
 assert.deepEqual(counts,{learned:18,correct:76,reviewed:14});
});
test('new catalog leaves have both accessible entrances and step-only focus nodes; unavailable deep or protected contexts fail closed',()=>{
 const target=inventory.find(r=>r.targetId==='finder-29/a1-alltag-ac04').targetId;
 const result=v3.search(target,{mode:'steps'})[0];assert.equal(result.id,target);assert.equal(result.stepExpansion,true);
 assert.deepEqual(result.searchEntrances.map(e=>e.mode),['themes','steps']);
 assert.equal(v3.search(target,{mode:'themes'})[0].stepExpansion,undefined);
 const focus=v3.projection('steps',{focusId:target});
 assert.ok(focus.nodes.some(n=>n.id===target&&n.stepExpansion));
 assert.equal(create({stepExpansion:true,catalog:null,relations:null}).stepExpansionActive,false);
 assert.equal(create({stepExpansion:true,full:false}).stepExpansionActive,false);
 const guarded=create({stepExpansion:true,context:{status:'active'}});
 assert.equal(guarded.stepExpansionActive,false);assert.equal(guarded.stepNode(target),null);
 assert.deepEqual(guarded.projection('steps').nodes,[]);assert.deepEqual(guarded.neighbors(target,{mode:'steps'}),[]);
 assert.equal(guarded.stepFamilyTitles.size,0);assert.deepEqual(guarded.search(target),[]);
});

test('review checkpoints A1, A2 and A3 reconcile the staged inventory, edges and canonical counts',()=>{
 const required=inventory.filter(x=>x.requiredCapability),a2=inventory.filter(x=>x.requiredCapability||x.stage<5);
 assert.equal(required.length,18);assert.equal(a2.length,93);
 const oldIds=new Set(old.nodes.map(n=>n.id));
 for(const [phase,rows,accesses,targets] of [['A1',required,131,126],['A2',a2,206,201],['A3',inventory,221,216]]){
   const ids=new Set([...oldIds,...rows.map(r=>r.targetId)]);
   const grouped=buildStepGroups({...expanded,nodes:expanded.nodes.filter(n=>ids.has(n.id)),edges:expanded.edges.filter(e=>ids.has(e.a)&&ids.has(e.b))});
   assert.equal(grouped.targets.length,targets,phase);
   assert.equal(grouped.groups.flatMap(g=>g.members).length,accesses,phase);
   assert.equal(grouped.unassigned.length,0,phase);
   assert.equal(grouped.exact.filter(e=>e.id.startsWith('step-expansion:')).length,27,phase);
 }
 const stage5=newGroups.groups.filter(g=>g.stage===5);
 assert.deepEqual(stage5.map(g=>[g.lane.id,g.targets.length]),[['listening',6],['reading',6],['response',6]]);
 assert.deepEqual(v3.projection('steps',{pilot:true}),baseline.projection('steps',{pilot:true}));
});
