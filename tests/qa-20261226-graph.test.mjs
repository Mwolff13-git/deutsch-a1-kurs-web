import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {createSemanticPilot,expandSemanticBranches,semanticBranchKey} from '../modules/study/network-v2-pilot.js';
import {buildStepGroups,layoutStepGroups} from '../modules/study/network-step-groups.js';
import {layoutStepField,evolveStepField,inStepClip} from '../modules/study/network-step-field.js';
import {stepExpansionV3} from '../modules/study/network-step-expansion-data.js';
import {isCapabilitySequenceReview} from '../modules/study/network-step-expansion.js';
import {trackDue,trackTaskState,isTrackSequence} from '../modules/study/network-step-tracks.js';
import {fieldMarkOrder} from '../modules/study/network-v4-view.js';
import {orderNetworkMarks} from '../modules/study/network-v2-interaction.js';
import {cleanNetworkViewUI,readNetworkState,writeNetworkState} from '../modules/study/network-v4-session.js';
import {carryCourseNavigation,networkReturnHref} from '../modules/study/network-return-route.js';
import {searchForms,searchFormsMatch} from '../modules/study/skill-network-search.js';
import {courseCatalogMatch} from '../modules/study/skill-network-catalog.js';
const docs=Object.fromEntries(['overview','catalog','relations'].map(n=>[n,JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+n+'.json',import.meta.url)))]));
const index=createV4Index({...docs,full:true,fullData:fullNetworkData,context:{status:'none'},stepExpansion:true});
const projection=index.projection('steps'),groups=buildStepGroups(projection);
const reading=groups.byGroup.get('sgrp:3:reading'),priorRows=reading.rows.filter(r=>!r.node.stepExpansion);
const pilot=createSemanticPilot({index,readingGroup:{...reading,rows:priorRows,members:priorRows.map(r=>r.node.id)},allowAdditions:true});
const expanded=expandSemanticBranches(pilot,{index,stepGroups:groups,stepFamilyTitles:index.stepFamilyTitles});
const families=new Map(groups.groups.flatMap(g=>{
 const branch=expanded.branches.get(semanticBranchKey('steps','a1-root',g.id,'a1-root',expanded.branches));
 return branch?.groups.length?[[g.id,branch]]:[];
}));
test('G01 reviewed name reused for identical task with a generic alternate Chinese title',()=>{
 const example='a1-m03-l04/m03-l04-read';
 const p2=JSON.parse(readFileSync(new URL('./lernnetz-content-p2-title-contract.json',import.meta.url)));
 const reviewed=new Map(p2.rows.map(([,id,[de],zh])=>[id,[de,zh]]));
 const prior=pilot.labels.get(example);
 assert.deepEqual(reviewed.get(example),['Es regnet am Samstag. Was macht die Gruppe?','周六下雨，小组怎么办？']);
 assert.equal(prior.title[1],reviewed.get(example)[1]);
 let affected=0,updated=0;
 for(const [id,rows] of expanded.locations){
   const old=pilot.labels.get(id),canonical=index.get(id);
   const exact=reviewed.get(id);
   if(old?.title[1]&&(canonical?.title[1]==='学习内容'||exact))for(const row of rows){
     if(row.kind==='entry'&&row.pilotKey.startsWith('themes:')&&row.href===old.href&&row.progressId===old.progressId&&row.pilotKey!==old.pilotKey){
       if(exact){
         assert.deepEqual(canonical.title,exact,id);
         assert.deepEqual(row.title,exact,id);
         assert.ok(old.title[1]===exact[1]||old.title[1].startsWith(exact[1]+' · '),id);
         updated++;
       }else assert.deepEqual(row.title,old.title,id);
       affected++;
     }
   }
 }
 assert.ok(affected>=25,'Expected at least the 25 audited alternate access points, got '+affected);
 assert.equal(updated,26,'All 26 P2-confirmed alternate access points retain the exact reviewed title');
 assert.ok(expanded.locations.get(example).every(r=>r.title[1]!=='学习内容'));
});
test('G02 plain and transliterated German accents share one search model',()=>{
 for(const word of ['höflich','hoeflich','hoflich'])assert.ok(searchFormsMatch(searchForms('höflich nachfragen'),searchForms(word),(a,b)=>a.includes(b)));
 const set={id:'test-title',title:'Höflich nachfragen',zh:'礼貌询问'};
 for(const word of ['höflich','hoeflich','hoflich'])assert.ok(courseCatalogMatch(set,word));
 assert.equal(courseCatalogMatch(set,'hofflich'),false);
});
test('G04 actual V3 families: weak spread keeps a competency, family and real preview visible',()=>{
 for(const [width,height] of [[210,298],[286,320],[320,350],[390,440]])for(const stage of [1,2,3,4,5]){
   const frame={width,height},base=layoutStepGroups(groups,frame,{tracks:true}),point={x:width/2,y:height/2};
   const state=evolveStepField(base,groups,stage,null,1.025,point,point,frame,families);
   const layout=layoutStepField(base,groups,state,frame,families);
   assert.ok(layout.bands.every(b=>b.rect.h>=18-1e-8&&b.rect.y>=0));
   assert.ok(layout.groupIds.some(id=>inStepClip(layout.positions.get(id),layout.clip,16)),width+' '+height+' '+stage);
   assert.ok(!layout.familyIds.length||layout.familyIds.some(id=>inStepClip(layout.positions.get(id),layout.clip,12)),width+' '+height+' '+stage);
   const members=groups.groups.filter(g=>g.stage===stage).flatMap(g=>g.members);
   assert.ok(members.some(id=>inStepClip(layout.positions.get(id),layout.clip,9)),width+' '+height+' '+stage);
 }
});
test('G05 all four authored backward sequence transitions are distinguished from ordinary optional examples',()=>{
 const edges=new Map(projection.edges.map(e=>[e.id,e]));
 const reviewed=projection.edges.filter(isCapabilitySequenceReview);
 assert.equal(reviewed.length,4);
 for(const row of stepExpansionV3.evidence.filter(r=>r.optional)){
   assert.ok(isCapabilitySequenceReview(edges.get(row.edgeId)));
   assert.equal(isTrackSequence(edges.get(row.edgeId)),false,'free map must not imply global prerequisites');
   assert.equal(isCapabilitySequenceReview({...edges.get(row.edgeId),b:'other'}),false);
 }
 assert.equal(isCapabilitySequenceReview({id:'another',fullType:'optional'}),false);
});
test('G07 real V3 field order keeps root, competency, family, task as logical parent-child order',()=>{
 const nodes=[...projection.nodes,...groups.groups];
 const order=fieldMarkOrder(nodes,groups.groups,families);
 const familyIDs=[...families.values()].flatMap(b=>b.groups.map(g=>g.id));
 const marks=[...nodes.map(n=>n.id),...familyIDs].reverse().map(id=>({id}));
 const ordered=orderNetworkMarks(marks,order).map(r=>r.id);
 assert.equal(ordered[0],'a1-root');
 for(const group of groups.groups)for(const family of families.get(group.id)?.groups??[]){
   assert.ok(ordered.indexOf(group.id)<ordered.indexOf(family.id),family.id);
   for(const id of family.members)assert.ok(ordered.indexOf(family.id)<ordered.indexOf(id),id);
 }
});
test('G09 session validates track choice only, preserves across departure/return and allows clearing',()=>{
 const raw={selectedTrack:'reading',query:'Zeit'};
 assert.equal(cleanNetworkViewUI(raw).selectedTrack,'reading');
 assert.equal(cleanNetworkViewUI({selectedTrack:'bogus'}),null);
 const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
 const frame={mode:'steps',focus:'a1-root',level:1,camera:{x:0,y:0,z:1},viewport:{width:320,height:350}};
 writeNetworkState('all-v2-full-v3',{mode:'steps',views:{steps:{frame,ui:raw}}},storage);
 assert.equal(readNetworkState('all-v2-full-v3',storage).views.steps.ui.selectedTrack,'reading');
 writeNetworkState('all-v2-full-v3',{mode:'steps',views:{steps:{frame,ui:{query:'Zeit'}}}},storage);
 assert.equal(readNetworkState('all-v2-full-v3',storage).views.steps.ui.selectedTrack,undefined);
});
test('G10 due completed result explicitly remains due rather than silently learned',()=>{
 const id=stepExpansionV3.entries[0].id,r=new Map([[id,{result:stepExpansionV3.entries[0].rule,dueAt:10}]]);
 assert.equal(trackDue(r,id,9),false);
 assert.equal(trackDue(r,id,10),true);
 assert.equal(trackTaskState(r,id,10),'active');
 assert.equal(trackTaskState(r,id,9),'learned');
});
test('S03 V3 and A/B survive map → start → progress → map, but explicit old-map link wins',()=>{
 const base='https://example.test/course/',map=base+'faehigkeiten-baum.html';
 const source=map+'?netz-v4=all&netz-gruppen=v2-voll&netz-schritte=v3&netz-gesten=b';
 const home=carryCourseNavigation('./#start',source);
 const progress=carryCourseNavigation('#fortschritt',home);
 const back=networkReturnHref('./faehigkeiten-baum.html',progress);
 for(const href of [home,progress,back]){
   const u=new URL(href);
   assert.equal(u.searchParams.get('netz-schritte'),'v3');
   assert.equal(u.searchParams.get('netz-gesten'),'b');
 }
 assert.equal(new URL(networkReturnHref(map+'?netz-v4=all&netz-gruppen=v2-voll',progress)).searchParams.get('netz-schritte'),null);
 assert.equal(carryCourseNavigation('https://outside.test/#start',source),'https://outside.test/#start');
});
import {stepPickerCandidates,branchFitCopy,comparisonGestureHref} from '../modules/study/network-v4-view.js';
import {familyTargetGrid} from '../modules/study/network-step-family-layout.js';
test('G06 select stage 5 from a stage 3 family: real picker candidates switch to all 18 stage 5 targets',()=>{
 const branch=expanded.branches.get('lesen'),rows=branch.byKey.get('zahlen-uhrzeit').rows;
 const local={pilotRows:rows,stepGroup:reading};
 assert.deepEqual(stepPickerCandidates(local,projection,false,3),rows);
 const next=stepPickerCandidates(local,projection,true,5);
 assert.equal(next.length,18);
 assert.ok(next.every(n=>n.stage===5));
});
test('G12 stale comparison link updates explicit A to B without changing its map variant',()=>{
 const source='https://example.test/course/faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-schritte=v3&netz-gesten=a';
 for(const path of ['?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=a','?netz-v4=all&netz-gesten=a']){
   const old=new URL(path,source).href;
   const result=new URL(comparisonGestureHref(old,source,'b',{scope:'all',comparison:true}));
   assert.equal(result.searchParams.get('netz-gesten'),'b');
   assert.equal(result.searchParams.get('netz-schritte'),null);
   assert.equal(result.searchParams.get('netz-gruppen'),new URL(old).searchParams.get('netz-gruppen'));
 }
 const outsider='https://outside.test/?netz-gesten=a';
 assert.equal(comparisonGestureHref(outsider,source,'b',{scope:'all',comparison:true}),outsider);
});
test('G13 short real family grid scrolls; action name promises its start, not complete fit',()=>{
 const family=expanded.branches.get('lesen').byKey.get('zahlen-uhrzeit');
 const grid=familyTargetGrid(family.rows,family.group,{width:320,height:144},()=>({w:120,h:40,lines:['Zahl','数字']}),projection.edges);
 assert.ok(grid.scrollable);
 assert.ok(grid.bounds.maxY>144);
 assert.deepEqual(branchFitCopy(true,grid.scrollable),['Astanfang','分支起点']);
 assert.equal(branchFitCopy(true,false)[0],'Ast einpassen');
});
