import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {stepExpansionV4} from '../modules/study/network-step-expansion-v4-data.js';
import {buildStepGroups,layoutStepGroups} from '../modules/study/network-step-groups.js';
import {trackTaskState,trackEdgeState,isTrackSequence,trackDirection} from '../modules/study/network-step-tracks.js';
import {stepCompletionRules} from '../modules/study/network-step-completion.js';
import {stepExpansionV3} from '../modules/study/network-step-expansion-data.js';
import {expandedStepCompletionRules,isCapabilitySequenceReview} from '../modules/study/network-step-expansion.js';
import {refreshFullEdge,isReviewedCrossType} from '../modules/study/network-v2-full-bundles.js';
import {createSemanticPilot,expandSemanticBranches,semanticBranchKey} from '../modules/study/network-v2-pilot.js';
import {layoutStepField,evolveStepField,inStepClip} from '../modules/study/network-step-field.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
const read=p=>readFileSync(new URL(p,import.meta.url)),json=p=>JSON.parse(read(p));
const docs=Object.fromEntries(['overview','catalog','relations'].map(n=>[n,json('../inhalte/lernen/network-v4/'+n+'.json')]));
const create=options=>createV4Index({...docs,full:true,fullData:fullNetworkData,context:{status:'none'},stepExpansion:true,stepExpansionRevision:4,...options});
const v3=create({stepExpansionRevision:3}),v4=create();
const old=v3.projection('steps'),newer=v4.projection('steps'),g3=buildStepGroups(old),g4=buildStepGroups(newer);
const inventory=json('../tools/inventories/step-expansion-v4-reviewed.json');
const readGroup=g4.byGroup.get('sgrp:3:reading'),priorRows=readGroup.rows.filter(r=>!r.node.stepExpansion);
const semantic=createSemanticPilot({index:v4,readingGroup:{...readGroup,rows:priorRows,members:priorRows.map(r=>r.node.id)},allowAdditions:true});
const groupedSemantic=expandSemanticBranches(semantic,{index:v4,stepGroups:g4,stepFamilyTitles:v4.stepFamilyTitles});
const families=new Map(g4.groups.flatMap(g=>{
 const branch=groupedSemantic.branches.get(semanticBranchKey('steps','a1-root',g.id,'a1-root',groupedSemantic.branches));
 return branch?.groups.length?[[g.id,branch]]:[];
}));
test('continued view is append-only 264 accesses / 259 goals / 22 groups, with all previous IDs, families, routes and stages preserved',()=>{
 assert.equal(v4.stepExpansionRevision,4);assert.equal(v3.stepExpansionRevision,3);
 assert.equal(g4.targets.length,259);assert.equal(g4.groups.length,22);
 assert.equal(g4.groups.flatMap(g=>g.members).length,264);assert.equal(g4.unassigned.length,0);
 assert.equal(v4.stepFamilyTitles.size,77);assert.equal(v3.stepFamilyTitles.size,55);
 assert.equal(g4.groups.flatMap(g=>g.members).length-new Set(g4.targets).size,5);
 assert.deepEqual(v3.projection('themes'),v4.projection('themes'));
 assert.deepEqual(v3.projection('steps',{pilot:true}),v4.projection('steps',{pilot:true}));
 assert.deepEqual(old.nodes,newer.nodes.filter(n=>!Object.hasOwn(stepExpansionV4.rules,n.id)));
 assert.deepEqual(old.edges,newer.edges.filter(e=>!e.id.startsWith('step-expansion:v4-review:')));
 for(const n of old.nodes){assert.deepEqual(v4.stepNode(n.id),n);assert.deepEqual(newer.stepRegister[n.id],old.stepRegister[n.id]);}
 for(const [key,title] of v3.stepFamilyTitles)assert.deepEqual(v4.stepFamilyTitles.get(key),title);
 for(const g of g3.groups){
   const now=g4.byGroup.get(g.id);assert.deepEqual(g.rows,now.rows.filter(r=>!Object.hasOwn(stepExpansionV4.rules,r.node.id)));
   for(const family of new Set(g.rows.map(r=>r.family))){
     const before=g.rows.filter(r=>r.family===family).map(r=>r.node.id);
     assert.deepEqual(now.rows.filter(r=>r.family===family).slice(0,before.length).map(r=>r.node.id),before);
   }
 }
 assert.deepEqual(g4.groups.filter(g=>g.stage===5).map(g=>[g.lane.id,g.targets.length]),[['listening',6],['reading',6],['response',6]]);
 assert.deepEqual([1,2,3,4,5].map(stage=>g4.groups.filter(g=>g.stage===stage).reduce((n,g)=>n+g.members.length,0)),[40,64,83,59,18]);
});
test('all 43 source IDs resolve to reviewed bilingual direct entry/search and branch locations, retaining the original canonical progress identity',()=>{
 for(const row of inventory){
   const plain=v3.get(row.targetId),extended=v4.stepNode(row.targetId);
   assert.deepEqual(v4.get(row.targetId),plain);
   assert.deepEqual(extended.title,row.title);assert.equal(extended.href,row.href);assert.equal(extended.progressId,row.targetId);
   assert.equal(extended.stage,row.stage);assert.equal(g4.memberGroup.get(extended.id),'sgrp:'+row.stage+':'+row.lane);
   assert.ok(!isExamSet(extended.setId));assert.equal(extended.stepExpansion,true);
   const results=v4.search(row.targetId,{mode:'steps'});const hit=results.find(n=>n.id===row.targetId);
   assert.ok(hit,row.targetId);assert.deepEqual(hit.title,row.title);assert.deepEqual(hit.searchEntrances.map(e=>e.mode),['themes','steps']);
   for(const title of row.title)assert.ok(v4.search(title,{mode:'steps'}).some(n=>n.id===row.targetId),title);
   assert.ok(v4.projection('steps',{focusId:row.targetId}).nodes.some(n=>n.id===row.targetId&&n.stepExpansion));
   const groupId=g4.memberGroup.get(row.targetId),branch=groupedSemantic.branches.get(semanticBranchKey('steps','a1-root',groupId,'a1-root',groupedSemantic.branches));assert.ok(branch?.groups.some(f=>f.members.includes(row.targetId))||branch?.direct?.some(n=>n.id===row.targetId),row.targetId);
 }
});
test('24 reviewed relation pairs are new undirected recommendations only, no fake prerequisites or arrows',()=>{
 const added=newer.edges.filter(e=>e.id.startsWith('step-expansion:v4-review:'));
 assert.equal(newer.edges.length,209);assert.equal(added.length,24);
 const known=new Set(old.edges.map(e=>JSON.stringify([e.a,e.b].sort())));
 assert.equal(newer.edges.filter(isTrackSequence).length,old.edges.filter(isTrackSequence).length);
 for(const edge of added){
   const pair=JSON.stringify([edge.a,edge.b].sort());assert.ok(!known.has(pair));known.add(pair);
   assert.ok(Object.hasOwn(stepExpansionV4.rules,edge.a)||Object.hasOwn(stepExpansionV4.rules,edge.b));
   assert.equal(isReviewedCrossType(edge),true);assert.equal(isTrackSequence(edge),false);assert.equal(trackDirection(edge),null);
   assert.equal(isCapabilitySequenceReview(edge),false);
   assert.ok(v4.neighbors(edge.a,{mode:'steps'}).some(p=>p.edges.some(e=>e.id===edge.id)));
   assert.ok(!v4.neighbors(edge.a,{mode:'themes'}).some(p=>p.edges.some(e=>e.id===edge.id)));
   assert.deepEqual(refreshFullEdge(edge,v4,{mode:'steps'}),edge);
 }
});
test('all 43 new goals use the exact existing completion semantics, without overwriting old rules or prematurely counting self correctly',()=>{
 for(const [id,rule] of Object.entries({...stepCompletionRules,...stepExpansionV3.rules}))assert.equal(expandedStepCompletionRules[id],rule);
 const counts={};
 for(const row of inventory){
   const id=row.targetId,expected=row.resultRule;counts[expected]=(counts[expected]??0)+1;
   assert.equal(trackTaskState(new Map(),id,100),'fresh');
   assert.equal(trackTaskState(new Map([[id,{result:expected}]]),id,100),'learned');
   assert.equal(trackTaskState(new Map([[id,{result:expected,dueAt:100}]]),id,100),'active');
   assert.equal(trackTaskState(new Map([[id,{result:'attempted'}]]),id,100),'active');
   const wrong=expected==='correct'?'reviewed':'correct';
   assert.equal(trackTaskState(new Map([[id,{result:wrong}]]),id,100),'active');
   assert.equal(trackEdgeState('fresh','learned'),'fresh');assert.equal(trackEdgeState('active','learned'),'active');
   assert.equal(trackEdgeState('learned','learned'),'learned');
 }
 assert.deepEqual(counts,{learned:10,correct:27,reviewed:6});
});
test('all mutations (missing data, invalid entries, duplicate goals, altered family, type/direction, duplicate pair) fall back to entire V3',()=>{
 const bad=[null];
 for(const mutate of [
   d=>d.entries.pop(),d=>d.entries[0].href='#ueben/nonexistent',d=>d.entries[0].stage=5,
   d=>d.entries[0].id=d.entries[1].id,d=>d.entries[0].family='x-2-grammar-01',
   d=>d.entries[0].title[1]='学习内容',d=>d.relations[0].direction='forward',
   d=>d.relations[0].fullType='optional',d=>d.relations[1].a=d.relations[1].b,
   d=>d.rules[d.entries[0].id]='correct',d=>d.familyTitles['x-1-grammar-01']=['Wrong','错误'],
   d=>{d.relations[1].a=d.relations[0].a;d.relations[1].b=d.relations[0].b}
 ]){const d=structuredClone(stepExpansionV4);mutate(d);bad.push(d);}
 for(const continuation of bad){const fallback=create({stepExpansionV4Data:continuation});assert.equal(fallback.stepExpansionRevision,3);assert.deepEqual(fallback.projection('steps'),old);}
 for(const ctx of ['active','paused']){const blocked=create({context:{status:ctx}});assert.equal(blocked.stepExpansionRevision,null);assert.equal(blocked.stepExpansionActive,false);assert.deepEqual(blocked.projection('steps').nodes,[]);}
 const missing=create({catalog:null,relations:null});assert.equal(missing.stepExpansionActive,false);
});
test('43 tasks and 34 source audio files are byte-pinned through reproducible generation; no synthesis or copies',()=>{
 const sha=value=>createHash('sha256').update(value).digest('hex');let count=0,goals=0,total=0;
 for(const row of inventory){
   if(Object.keys(row.audio??{}).length)goals++;
   for(const a of Object.values(row.audio??{})){const b=read('../'+a.path);assert.equal(b.length,a.bytes);assert.equal(sha(b),a.sha256);count++;total+=a.bytes;}
   if(row.exerciseType==='listen')assert.ok(row.audio.normal&&row.audio.slow);
 }
 assert.deepEqual([count,goals,total],[34,17,9569408]);
 assert.match(execFileSync(process.execPath,['tools/build-step-expansion-v4.mjs','--check'],{cwd:new URL('../',import.meta.url)}).toString(),/43 verified entries/);
});
test('weak local zoom keeps a competency, its family and actual member visible with the continued inventory on small/mobile and wide frames',()=>{
 for(const [width,height] of [[210,298],[286,320],[320,350],[390,440],[768,580],[1280,800]])for(const stage of [1,2,3,4,5]){
   const frame={width,height},base=layoutStepGroups(g4,frame,{tracks:true}),point={x:width/2,y:height/2};
   const state=evolveStepField(base,g4,stage,null,1.025,point,point,frame,families);
   const layout=layoutStepField(base,g4,state,frame,families);
   assert.ok(layout.bands.every(b=>b.rect.h>=18-1e-8&&b.rect.y>=0));
   assert.ok(layout.groupIds.some(id=>inStepClip(layout.positions.get(id),layout.clip,16)),width+' '+height+' '+stage);
   assert.ok(!layout.familyIds.length||layout.familyIds.some(id=>inStepClip(layout.positions.get(id),layout.clip,12)),width+' '+height+' '+stage);
   const members=g4.groups.filter(g=>g.stage===stage).flatMap(g=>g.members);
   assert.ok(members.some(id=>inStepClip(layout.positions.get(id),layout.clip,9)),width+' '+height+' '+stage);
 }
});
