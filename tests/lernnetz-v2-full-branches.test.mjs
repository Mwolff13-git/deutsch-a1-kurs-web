import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildStepGroups} from '../modules/study/network-step-groups.js';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {canonicalTaskId} from '../modules/study/learning-progress-v2.js';
import {packageInSubtopic} from '../modules/study/network-v4-presentation.js';
import {createSemanticPilot,expandSemanticBranches,semanticBranchKey,semanticPilotPage} from '../modules/study/network-v2-pilot.js';
import {fullStepPairBundles,isReviewedCrossType,fullLessonActionId} from '../modules/study/network-v2-full-bundles.js';
import {cleanNetworkFrame,networkStateKey} from '../modules/study/network-v4-session.js';
import {readPilotInteraction} from '../modules/study/network-v2-interaction.js';

const docs=Object.fromEntries(['overview','catalog','relations'].map(name=>[name,JSON.parse(readFileSync(
 new URL('../inhalte/lernen/network-v4/'+name+'.json',import.meta.url),'utf8'))]));
const sorted=ids=>[...ids].sort();
const fixture=(context={status:'none'},options={})=>{
 const index=createV4Index({...docs,context,full:true,fullData:fullNetworkData}),steps=buildStepGroups(index.projection('steps'),options);
 const exactIndex=createV4Index({...docs,context}),exactSteps=buildStepGroups(exactIndex.projection('steps'),options);
 const early=createSemanticPilot({index:exactIndex,readingGroup:exactSteps.byGroup.get('sgrp:3:reading'),...options});
 const base=createSemanticPilot({index,readingGroup:steps.byGroup.get('sgrp:3:reading'),...options,allowAdditions:true});
 const full=expandSemanticBranches(base,{index,stepGroups:steps,...options});
 return {index,steps,early,full};
};
const rows=branch=>branch.direct??[...branch.byKey.values()].flatMap(v=>v.rows);
const pageRows=(branch,key)=>{
 const first=semanticPilotPage(branch,key);
 return Array.from({length:first.pages},(_,i)=>semanticPilotPage(branch,key,i)).flatMap(page=>{
   assert.equal(page.page>=0,true);
   assert.ok(page.rows.length<=page.size);
   return page.rows;
 });
};

test('A11 all 50 exact branches retain each scoped access, no fabricated task identity',()=>{
 const {index,steps,early,full}=fixture();
 assert.equal(full.branches.size,50);
 assert.deepEqual([...early.branches.keys()],['lesen','treffen']);
 assert.equal(early.labels.size,132);
 for(const [key,prior] of early.branches){
   const current=full.branches.get(key);
   assert.ok(current);
   for(const group of prior.groups){
     const a=prior.byKey.get(group.key),b=current.byKey.get(group.key);
     const path=n=>[n.id,n.href,n.progressId,n.pilotSource?.id,n.pilotMapTitle,n.pilotListTitle];
     assert.ok(b,group.key);
     assert.deepEqual(b.rows.map(path),a.rows.map(path),group.key);
   }
 }
 assert.equal(new Set([...early.branches.values()].flatMap(b=>rows(b).map(n=>n.id))).size,132);
 const stepAccess=[],themeBranches=[];
 for(const branch of full.branches.values()){
   const {parent}=branch;
   const step=parent.kind==='step-group';
   if(step)stepAccess.push(...rows(branch));
   else themeBranches.push(parent.id);
   const mode=step?'steps':'themes';
   assert.equal(semanticBranchKey(mode,step?'a1-root':parent.id,step?parent.id:null,'a1-root',full.branches),branch.key);
   const expected=step?steps.byGroup.get(parent.id).members:
     [...new Set(index.neighbors(parent.id).filter(r=>r.node.kind==='package').flatMap(r=>
       packageInSubtopic(index,r.node.id,parent.id)?.matching.map(n=>n.id)??[]))];
   assert.deepEqual(sorted(rows(branch).map(n=>n.id)),sorted(expected),parent.id);
   const root=pageRows(branch,null);
   if(branch.direct)assert.deepEqual(root,rows(branch));
   else{
     assert.deepEqual(root,branch.groups);
     for(const group of branch.groups){
       assert.equal(group.href,null);assert.equal(group.progressId,undefined);
       assert.equal(index.get(group.id),null);
       assert.deepEqual(pageRows(branch,group.key).map(n=>n.id),group.members);
     }
   }
   for(const n of rows(branch)){
     const real=index.get(n.id),contexts=full.locations.get(n.id);
     assert.equal(n.href,real.href);
     assert.equal(n.progressId,real.progressId);
     assert.ok(contexts.some(v=>v.id===n.id&&v.pilotKey===branch.key));
     if(n.pilotSource)assert.ok(index.get(n.pilotSource.id)?.href);
   }
 }
 assert.equal(stepAccess.length,113);
 assert.equal(new Set(stepAccess.map(n=>canonicalTaskId(n.progressId??n.id))).size,108);
 assert.equal(themeBranches.length,36);
 assert.ok([...full.locations.values()].some(v=>v.filter(r=>r.pilotKey.startsWith('themes:')).length>1));
});

test('A11 singleton is direct, rejected parents never render and a gated graph stays empty',()=>{
 const result=fixture();
 for(const branch of result.full.branches.values())if(rows(branch).length===1){
   assert.deepEqual(branch.groups,[]);
   assert.equal(semanticPilotPage(branch,null).rows.length,1);
   assert.ok(semanticPilotPage(branch,null).rows[0].href);
 }
 const deniedId='sub:arbeit:timeoff';
 const masked=fixture({status:'none'},{permit:n=>n?.id!==deniedId});
 assert.equal(masked.full.branches.size,49);
 assert.equal(masked.full.branches.has('themes:'+deniedId),false);
 assert.equal(fixture({status:'active'}).full.branches.size,0);
 assert.equal(fixture({status:'paused'}).full.locations.size,0);
});

test('A11 full navigation uses a separate, bounded and anchor-specific session namespace',()=>{
 const frame={mode:'themes',focus:'sub:arbeit:schedule-break',level:3,camera:{x:0,y:0,z:1},viewport:{width:390,height:640}};
 assert.equal(cleanNetworkFrame({...frame,pilotPage:7}).pilotPage,7);
 assert.equal(cleanNetworkFrame({...frame,pilotGroupKey:'p:a1-verified-example',pilotPage:7}).pilotGroupKey,'p:a1-verified-example');
 assert.equal(cleanNetworkFrame({...frame,pilotGroupKey:'<fake>',pilotPage:7}).pilotPage,undefined);
 assert.equal(cleanNetworkFrame({...frame,focus:'t:arbeit',pilotGroupKey:'p:a1-verified-example',pilotPage:3}).pilotGroupKey,undefined);
 assert.equal(cleanNetworkFrame({...frame,pilotPage:401}).pilotPage,undefined);
 const step={...frame,mode:'steps',focus:'a1-root',level:2,stepGroupKey:'sgrp:3:response',pilotGroupKey:'f:menschen',pilotPage:2};
 assert.equal(cleanNetworkFrame(step).pilotGroupKey,'f:menschen');
 assert.equal(cleanNetworkFrame({...step,stepGroupKey:'invalid'}).pilotPage,undefined);
 assert.notEqual(networkStateKey('all-v2'),networkStateKey('all-v2-full'));
 assert.notEqual(networkStateKey('pilot-v2'),networkStateKey('pilot-v2-full'));
 assert.deepEqual(readPilotInteraction(new URLSearchParams('netz-gruppen=v2-voll&netz-gesten=b'),'all'),
   {compare:true,variant:'b',panThreshold:8});
});

test('A19 one overview bundle per pair, original directions exact and local-only omitted',()=>{
 const first={id:'a',kind:'graph-relation',direction:'a-to-b',a:'start',b:'target'};
 const second={id:'b',kind:'v4-full-crosslink',direction:'b-to-a',a:'target',b:'start',reason:['Beleg','例证']};
 const privateLocal={id:'c',kind:'v4-full-crosslink',a:'target',b:'start',localOnly:true};
 const out=fullStepPairBundles([
   {a:'from',b:'to',originals:[first,privateLocal]},
   {a:'to',b:'from',originals:[second,first]},
   {a:'to',b:'other',originals:[privateLocal]},
 ]);
 assert.equal(out.length,1);
 assert.deepEqual(out[0].originals,[first,second]);
 assert.strictEqual(out[0].originals[1],second);
});

test('A19 optional, transfer and same-goal records are distinct types, exact reviewed action takes priority',()=>{
 for(const fullType of ['optional','transfer','shared','recommendation','also-at']){
   assert.equal(isReviewedCrossType({fullType,kind:'graph-sequence'}),true);
 }
 assert.equal(isReviewedCrossType({kind:'graph-sequence'}),false);
 assert.equal(fullLessonActionId({a:'A',b:'B',direction:'forward',targetId:'reviewed-task'}),'reviewed-task');
 assert.equal(fullLessonActionId({a:'A',b:'B',direction:'b-to-a'}),'A');
 assert.equal(fullLessonActionId({a:'A',b:'B',direction:'a-to-b',fullType:'also-at'}),'B');
});
