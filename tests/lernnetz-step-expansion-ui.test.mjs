import test from 'node:test';
import assert from 'node:assert/strict';
import {networkEntryHref,markNetworkDeparture,networkReturnHref,carryNetworkOrigin} from '../modules/study/network-return-route.js';
import {carryFullSequencePreview} from '../modules/study/learning-sequence-navigation.js';
import {networkStateKey} from '../modules/study/network-v4-session.js';
import {stepHelpLinks} from '../modules/study/network-step-help.js';
import {grammarTopics} from '../verben/modules/v20-grammar-registry.js';
const base='https://example.test/course/',map=base+'faehigkeiten-baum.html';
const expanded=map+'?netz-v4=all&netz-gruppen=v2-voll&netz-schritte=v3&netz-gesten=b';
const query=(href,k='netz-schritte')=>new URL(href).searchParams.get(k);
test('opt-in isolated from old public defaults and invalid scopes',()=>{
 assert.equal(networkEntryHref(expanded),expanded);
 assert.equal(query(networkEntryHref(map)),null);
 assert.equal(query(networkEntryHref(map+'?netz-v4=all&netz-gruppen=v2&netz-schritte=v3')),null);
 assert.equal(query(networkEntryHref(expanded.replace('netz-v4=all','netz-v4=pilot'))),null);
 assert.equal(query(networkEntryHref(expanded+'&netz-schritte=v3')),null);
 assert.notEqual(networkStateKey('all-v2-full-v3'),networkStateKey('all-v2-full'));
});
test('expanded exact variant and A/B persist across ordinary tasks, sequence, verb and clock',()=>{
 const depart=markNetworkDeparture('./#ueben/ordinary/entry',expanded,'all');
 const next=carryNetworkOrigin('./?folge=f#ueben/ordinary/next',depart);
 const end=carryFullSequencePreview('./faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll#faehigkeiten/test/abschluss',next);
 for(const href of [depart,next,end]){
   assert.equal(query(href),'v3');assert.equal(query(href,'netz-gesten'),'b');
 }
 for(const target of ['./verben/?verb=sein','./verben/?grammatik=ort-zeit','./uhr/','./#modul/zahlen']){
   const h=markNetworkDeparture(target,expanded,'all'),p=new URL(h).pathname.endsWith('/course/')?'./faehigkeiten-baum.html':'../faehigkeiten-baum.html';
   const back=networkReturnHref(p,h);
   assert.equal(query(h),'v3');assert.equal(query(back),'v3');assert.equal(query(back,'netz-zurueck'),'1');
 }
 assert.equal(query(networkReturnHref('./faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll',depart)),null,'explicit old view remains old');
 assert.equal(query(networkReturnHref('./faehigkeiten-baum.html?netz-v4=legacy',depart)),null);
 assert.equal(markNetworkDeparture('https://outside.test/',expanded,'all'),'https://outside.test/');
});
test('native help only exact known destinations and no scoring flags',()=>{
 const ids=new Set(grammarTopics.map(t=>t.id));
 for(let stage=1;stage<=5;stage++){
   const rows=stepHelpLinks({group:{kind:'step-group',lane:{id:'grammar'},stage}});
   for(const link of rows){
     assert.equal(link.progressId,undefined);
     const u=new URL(link.href,base);
     if(link.kind==='grammar')assert.ok(ids.has(u.searchParams.get('grammatik')));
     else assert.ok(['sein','abheben'].includes(u.searchParams.get('verb')));
   }
 }
 assert.deepEqual(stepHelpLinks({group:{kind:'skill',lane:{id:'grammar'},stage:1}}),[]);
 const rows=stepHelpLinks({group:{kind:'step-group',stage:1,lane:{id:'words'}},rows:[{node:{id:'number',title:['Uhrzeit']}}],numberIds:new Set(['number'])});
 assert.deepEqual(rows.map(l=>l.href),['./#modul/zahlen','./uhr/']);
});
import {readFileSync} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {buildStepGroups} from '../modules/study/network-step-groups.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {createSemanticPilot,expandSemanticBranches,semanticPilotPage,semanticBranchKey} from '../modules/study/network-v2-pilot.js';
test('all 22 competency branches and 221 access rows reachable; old six reading families retained',()=>{
 const docs=Object.fromEntries(['overview','catalog','relations'].map(k=>[k,JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+k+'.json',import.meta.url),'utf8'))]));
 const index=createV4Index({...docs,full:true,fullData:fullNetworkData,stepExpansion:true,context:{status:'none'}});
 assert.equal(index.stepExpansionActive,true);
 const grouped=buildStepGroups(index.projection('steps'));
 assert.equal(grouped.groups.length,22);
 const reading=grouped.byGroup.get('sgrp:3:reading'),priorRows=reading.rows.filter(r=>!r.node.stepExpansion);
 const original=createSemanticPilot({index,readingGroup:{...reading,rows:priorRows,members:priorRows.map(r=>r.node.id)},allowAdditions:true});
 const expanded=expandSemanticBranches(original,{index,stepGroups:grouped,stepFamilyTitles:index.stepFamilyTitles});
 const accesses=new Set();
 for(const group of grouped.groups){
   const branch=expanded.branches.get(semanticBranchKey('steps','a1-root',group.id,'a1-root',expanded.branches));
   assert.ok(branch,group.id);
   const members=[];
   for(const part of branch.groups.length?branch.groups:[null]){
     const p=semanticPilotPage(branch,part?.key);
     for(let page=0;page<p.pages;page++)members.push(...semanticPilotPage(branch,part?.key,page).rows);
   }
   assert.deepEqual(members.map(n=>n.id).sort(),group.members.slice().sort(),group.id);
   for(const row of members){
     assert.equal(row.href,index.get(row.id).href,row.id);
     assert.equal(row.progressId,index.get(row.id).progressId,row.id);
     assert.ok(expanded.locations.get(row.id).some(r=>r.pilotKey===branch.key));
     accesses.add(row.id);
   }
 }
 assert.equal(accesses.size,221);
 const old=original.branches.get('lesen'),next=expanded.branches.get('lesen');
 assert.equal(old.groups.length,6);assert.equal(next.groups.length,7);
 assert.deepEqual(next.groups.slice(0,6),old.groups);
 assert.match(next.groups[6].title[0],/Umwelt|Tiere/);
});
