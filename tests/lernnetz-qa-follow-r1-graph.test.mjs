import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {guidanceCandidates,recommendNext} from '../modules/study/skill-network-guidance.js';
import {expandedStepCompletionRules} from '../modules/study/network-step-expansion.js';
import {buildStepGroups} from '../modules/study/network-step-groups.js';
import {carryCourseModule,markNetworkDeparture} from '../modules/study/network-return-route.js';
import {progressSnapshotFromView,progressState} from '../modules/study/skill-network-progress.js';
const json=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url)));
const docs=Object.fromEntries(['overview','catalog','relations'].map(n=>[n,json('inhalte/lernen/network-v4/'+n+'.json')]));
const index=createV4Index({...docs,full:true,fullData:fullNetworkData,context:{status:'none'},stepExpansion:true,stepExpansionRevision:4});
const projected=index.projection('steps'),groups=buildStepGroups(projected),legacy=createNetwork(),guidance=guidanceCandidates(legacy,undefined,[],projected);
const ids=q=>index.search(q,{limit:5000}).map(n=>n.id);
test('V5 exact corrected teaching facts and question replace stale graph titles and search aliases',()=>{
 const overlay=json('tools/inventories/course-qa-overlay-v5.json');
 let checked=0,changed=0;
 for(const file of overlay.files){
   const set=json(file.path);
   for(const approved of file.entries){
     const id=set.id+'/'+approved.id,row=docs.catalog.nodes.find(n=>n.id===id),node=index.get(id);
     assert.ok(row&&node,id);assert.equal(node.href,row.href);assert.equal(node.progressId,row.progressId);checked++;
     for(const pointer of approved.pointers){
       if(!['/prompt','/zh'].includes(pointer.pointer))continue;
       const i=pointer.pointer==='/prompt'?0:1;
       assert.equal(node.title[i],pointer.newValue,id);changed++;
     }
   }
 }
 assert.equal(checked,20);assert.equal(changed,8);
 const actual=[
 ['lernweg-tag-14/d14-redaktion-03-a','Ankunft: Der Zug kommt am Bahnhof an.','Die Ankunft ist das Ende der Fahrt.'],
 ['lernweg-tag-14/d14-redaktion-03-b','Abfahrt: Der Zug fährt am Bahnhof ab.','Die Abfahrt ist der Beginn der Fahrt.'],
 ['extra-m04-l02-cafe-payment/extra-m04-l02-cafe-payment-1','Was bezahlt Tom?','Drei verschiedene Situationen.'],
 ['lernweg-tag-27/d27-web-write','Lies den Hinweis. Schreibe mit eigenen Worten, was du jetzt tun sollst.','Wähle einen schwierigen Hinweis. Schreibe, was du jetzt tun sollst.']
 ];
 for(const [id,title,stale] of actual){
   const n=index.get(id);assert.equal(n.title[0],title);assert.ok(ids(title).includes(id));assert.ok(!ids(stale).includes(id));
   assert.equal(n.progressId,id);assert.deepEqual(index.stepNode(id).title,n.title);
 }
 for(const q of ['E Mail','E‐Mail','E‑Mail','E–Mail'])assert.deepEqual(new Set(ids(q)),new Set(ids('E-Mail')),q);
 assert.equal(ids('E-Mail').length,5);assert.deepEqual(ids('Straße'),ids('Strasse'));assert.equal(ids('Strase').length,0);
});
test('all 259 actual canonical goals are covered, and each isolated unfinished goal can be recommended',()=>{
 assert.equal(groups.targets.length,259);assert.equal(groups.groups.flatMap(g=>g.members).length,264);
 assert.deepEqual(new Set(guidance.canonical.keys()),new Set(groups.targets));
 const records=new Map(groups.targets.map(id=>[id,{taskId:id,result:expandedStepCompletionRules[id],at:1,dueAt:null}]));
 const snapshot={records,sequences:[],warnings:[]};
 assert.equal(recommendNext(legacy,snapshot,{index:guidance,now:2}),null);
 for(const id of groups.targets){
   const record=records.get(id);records.delete(id);
   const advice=recommendNext(legacy,snapshot,{index:guidance,now:2});
   assert.equal(guidance.canonical.get(id).id,advice?.node.id,id);assert.ok(advice.node.href.startsWith('./#'));
   records.set(id,{...record,result:record.result==='correct'?'reviewed':'correct'});
   assert.equal(recommendNext(legacy,snapshot,{index:guidance,now:2})?.kind,'unsure',id);
   records.set(id,record);
 }
 assert.equal(recommendNext(legacy,{...snapshot,warnings:['storage']},{index:guidance,now:2}),null);
 assert.equal(progressState(progressSnapshotFromView({records:new Map(),warnings:['storage']}),'grundlagen-name'),'unknown');
});
test('guidance and module routes preserve A/B and exact expanded-map options without copying unrelated params',()=>{
 const map='https://example.org/course/faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-schritte=v3&netz-gesten=b&ignored=1';
 const task=markNetworkDeparture('./#lernweg/pilot-zug',map,'all');
 const verb=new URL(carryCourseModule('verben/?ansicht=grammatik',task)),clock=new URL(carryCourseModule('uhr/',task));
 for(const url of [new URL(task),verb,clock]){
   assert.equal(url.searchParams.get('netz-ursprung'),'all');assert.equal(url.searchParams.get('netz-gruppen'),'v2-voll');
   assert.equal(url.searchParams.get('netz-schritte'),'v3');assert.equal(url.searchParams.get('netz-gesten'),'b');assert.equal(url.searchParams.has('ignored'),false);
 }
 assert.equal(verb.searchParams.get('ansicht'),'grammatik');assert.equal(carryCourseModule('https://external.example/uhr/',task),'https://external.example/uhr/');
});
import {fullStepPairBundles,visibleBundle,isSequenceEdge,isCrossEdge} from '../modules/study/network-v2-full-bundles.js';
import {trackRelationState,trackDirection} from '../modules/study/network-step-tracks.js';
test('exact 17 mixed bundles count and color only visible cross evidence; no sequence indication survives',()=>{
 const bundles=fullStepPairBundles(groups.bundles),filtered=bundles.map(e=>visibleBundle(e,true)).filter(Boolean);
 assert.equal(bundles.length,51);assert.equal(filtered.length,40);
 assert.equal(bundles.filter(e=>e.originals.some(isCrossEdge)&&e.originals.some(isSequenceEdge)).length,17);
 for(const e of filtered){
   assert.ok(e.originals.every(isCrossEdge));assert.equal(isSequenceEdge(e),false);assert.equal(trackDirection(e),null);
   assert.equal(trackRelationState(e,e,id=>e.originals.some(r=>r.a===id||r.b===id)?'learned':'fresh'),'learned');
 }
 const original=bundles.find(e=>e.a==='sgrp:4:listening'&&e.b==='sgrp:4:reading');
 assert.equal(original.originals.length,5);assert.equal(visibleBundle(original,true).originals.length,1);
 assert.equal(original.originals.length,5);
});

test('semantic group focus recommends an actual goal of the selected competency, leaving global due work first',()=>{
 const empty={records:new Map(),warnings:[],sequences:[]};
 for(const group of groups.groups){
   const advice=recommendNext(legacy,empty,{index:guidance,selected:group.id,selectedTargets:group.targets,now:2});
   assert.ok(group.targets.some(id=>guidance.canonical.get(id)?.id===advice?.node.id),group.id);
 }
 const g=groups.byGroup.get('sgrp:3:reading'),target=groups.targets.find(id=>!g.targets.includes(id));
 const records=new Map([[target,{taskId:target,result:expandedStepCompletionRules[target],at:1,dueAt:2}]]);
 assert.equal(recommendNext(legacy,{...empty,records},{index:guidance,selected:g.id,selectedTargets:g.targets,now:2}).kind,'due');
});
