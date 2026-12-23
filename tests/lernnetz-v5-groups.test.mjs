import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {createV5GroupIndex,V5_LARGE_PACKAGE} from '../modules/study/network-v5-groups.js';
import {packageInSubtopic} from '../modules/study/network-v4-presentation.js';
import {examStateKey} from '../modules/study/exam-attempts.js';
import {buildNetworkV5Groups} from '../tools/build-network-v5-groups.mjs';

const docs=Object.fromEntries(['overview','catalog','relations','groups'].map(key=>
 [key,JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+key+'.json',import.meta.url),'utf8'))]));
const make=(data=docs.groups,context={href:''},sourceCommit=docs.overview.sourceCommit)=>{
 const index=createV4Index({...docs,context});
 return {index,sidecar:createV5GroupIndex({data,index,sourceCommit,context})};
};
const sameIds=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort());
const contact='sub:person:personal-contact', travel='sub:reisen:directions-transport';
const groupId=(packageId,key)=>'view-group:'+packageId+':'+key;
const packageId=setId=>'package:set:'+setId;
const members=view=>view.groups.flatMap(g=>g.members);
const options=subtopicId=>({subtopicId});

test('group generation is reproducible, pins the curated source, and distinguishes covered/flat candidates',()=>{
 const {data,audit}=buildNetworkV5Groups();
 assert.deepEqual(data,docs.groups);
 assert.equal(data.sourceCommit,docs.overview.sourceCommit);
 assert.deepEqual([audit.totalPackages,audit.eligible,audit.broad,audit.scoped,audit.groupedPackages,audit.flatLargePackages.length],[230,26,19,3,20,6]);
 assert.deepEqual([audit.broadGroupedEntries,audit.broadDirectEntries,audit.scopedGroupedEntries,audit.scopedDirectEntries],[232,198,42,1]);
 assert.doesNotMatch(JSON.stringify(data),/"(?:correct|answer|prompt|words|passage|transcript|href|progressId|skill|stage)":|pruefungstraining/u);
});

test('all 1,709 original package entries remain present exactly once in their presentation partition',()=>{
 const {index,sidecar}=make();
 const packages=docs.catalog.nodes.filter(n=>n.kind==='package');
 const original=index.projection('themes'), counts={canonical:0,broad:0};
 assert.equal(packages.length,230);
 for(const pkg of packages){
   const view=sidecar.forPackage(pkg.id);
   const childIds=index.children(pkg.id).filter(n=>n.kind==='entry').map(n=>n.id);
   assert.ok(view);
   sameIds(view.entryIds,childIds);
   sameIds([...members(view),...view.ungrouped],childIds);
   assert.equal(new Set([...members(view),...view.ungrouped]).size,childIds.length);
   counts.canonical+=childIds.length;
   if(childIds.length<V5_LARGE_PACKAGE)assert.deepEqual(view.groups,[]);
   if(view.groups.length){
     counts.broad++;
     // Multiple source memberships are deliberately direct, never duplicate
     // child nodes, duplicate learning actions or extra canonical edges.
     const groups=docs.groups.packages.find(row=>row.packageId===pkg.id).groups;
     for(const group of view.groups){
       const row=groups.find(g=>g.key===group.key);
       const scoped=packageInSubtopic(index,pkg.id,row.subtopicId);
       assert.deepEqual(group.title,scoped.from.title);
       assert.ok(group.members.every(id=>scoped.matchingIds.has(id)));
       assert.ok(!index.get(group.id)&&!index.children(pkg.id).some(node=>node.id===group.id));
       assert.equal(group.href,null);
       assert.ok(!Object.hasOwn(group,'progressId'));
     }
   }
 }
 assert.deepEqual(counts,{canonical:1709,broad:19});
 assert.deepEqual(index.projection('themes'),original);
});

test('usual Contact and Transport topic routes expose reviewed optional groups with exact parity',()=>{
 const {index,sidecar}=make();
 const examples=[
   ['t:person',contact,'lernweg-tag-01',[8,5],1,'slice:personal-contact-names','d01-q2'],
   ['t:person',contact,'lernweg-tag-02',[9,6],0,'slice:personal-contact-spelling','d02-redaktion-01-a'],
   ['t:reisen',travel,'lernweg-tag-11',[7,7],0,'slice:directions-asking','d11-web-write'],
 ];
 for(const [themeId,subtopicId,setId,lengths,direct,key,entryId] of examples){
   assert.ok(index.ownedSubtopics(themeId).some(sub=>sub.id===subtopicId));
   const pkg=packageId(setId);
   const contextual=packageInSubtopic(index,pkg,subtopicId);
   assert.ok(index.children(subtopicId).some(n=>n.id===pkg));
   const scoped=sidecar.forPackage(pkg,options(subtopicId));
   sameIds(scoped.entryIds,contextual.matchingIds);
   sameIds([...members(scoped),...scoped.ungrouped],contextual.matchingIds);
   assert.deepEqual(scoped.groups.map(n=>n.members.length).sort((a,b)=>a-b),lengths.sort((a,b)=>a-b));
   assert.equal(scoped.ungrouped.length,direct);
   const group=sidecar.get(groupId(pkg,key),options(subtopicId));
   const member=setId+'/'+entryId,item=index.get(member);
   assert.ok(group.members.includes(member)&&item.href.endsWith('/'+member)&&item.progressId===member);
   assert.deepEqual(group,scoped.groups.find(n=>n.id===group.id));
   assert.equal(sidecar.get(group.id,{subtopicId:subtopicId===contact?travel:contact}),null);
   assert.equal(sidecar.get(group.id),null,'Narrow route group not repurposed by global view');
   assert.ok(!index.get(group.id)&&index.search(group.id).length===0);
   assert.equal(index.neighbors(pkg).find(n=>n.node.id===member).edges[0].kind,'v4-containment');
 }
 const full=sidecar.forPackage(packageId('lernweg-tag-02'));
 assert.equal(full.entryIds.length,32);
 assert.ok(full.groups.every(n=>!n.key.startsWith('slice:')));
});

test('expected broad group labels and a cross-topic writing entry remain direct and safely searchable',()=>{
 const {index,sidecar}=make();
 const tag04=sidecar.forPackage(packageId('lernweg-tag-04'));
 assert.deepEqual(tag04.groups.map(({title,members:list})=>[title,list.length]),[
   [['Berufe und Arbeitsorte','职业与工作地点'],8],
   [['Familie und Beziehungen','家庭与人际关系'],10],
 ]);
 assert.equal(tag04.ungrouped.length,2);
 const tag01=sidecar.forPackage(packageId('lernweg-tag-01'));
 const shared='lernweg-tag-01/d01-web-write';
 assert.ok(tag01.ungrouped.includes(shared)&&!members(tag01).includes(shared));
 assert.ok(index.neighbors(shared).some(x=>x.node.id==='sub:person:origin-appearance'));
 assert.ok(index.neighbors(shared).some(x=>x.node.id===contact));
});

test('context resolution never opens other contents or a stale group through broader input or denied evidence',()=>{
 const {sidecar}=make(),pkg=packageId('lernweg-tag-01');
 const id=groupId(pkg,'slice:personal-contact-names');
 const full=sidecar.forPackage(pkg);
 const fromContact=sidecar.forPackage(pkg,{subtopicId:contact,allowedEntryIds:new Set(full.entryIds)});
 assert.equal(fromContact.entryIds.length,14,'Context remains bounded even with whole package whitelist');
 const subset=[fromContact.groups[0].members[0],...fromContact.groups[1].members];
 const small=sidecar.forPackage(pkg,{subtopicId:contact,allowedEntryIds:subset});
 assert.deepEqual(small.groups,[],'One real category alone cannot produce another compulsory stop');
 sameIds(small.ungrouped,subset);
 assert.equal(sidecar.get(id,{subtopicId:contact,allowedEntryIds:subset}),null);
 assert.equal(sidecar.forPackage(pkg,{subtopicId:'sub:unknown:fake'}),null);
 assert.equal(sidecar.forPackage(pkg,{allowedEntryIds:true}),null);
 assert.equal(sidecar.get(id,{subtopicId:contact,edgeAllowed:e=>e.kind!=='v4-membership'}),null);
 const removedId=fromContact.groups.find(g=>g.id===id).members[0];
 const denied=sidecar.forPackage(pkg,{subtopicId:contact,permit:n=>n.id!==removedId});
 assert.ok(!denied.entryIds.includes(removedId)&&!members(denied).includes(removedId));
 const pilot=sidecar.forPackage(packageId('lernweg-tag-04'),{pilot:true});
 assert.deepEqual(pilot.groups,[],'Unexposed pilot themes do not enter a view alias');
 assert.equal(pilot.entryIds.length,20,'Flat pilot package still retains all original allowed contents');
});

test('malformed, unknown and stale optional data fail flat rather than disrupting the core graph',()=>{
 const pkg=packageId('lernweg-tag-01');
 const {sidecar}=make(null);
 assert.equal(sidecar.valid,false);
 assert.deepEqual(sidecar.forPackage(pkg).groups,[]);
 assert.equal(sidecar.forPackage(pkg).entryIds.length,28);
 const stale=make(docs.groups,undefined,'c'.repeat(40)).sidecar;
 assert.equal(stale.valid,false);
 assert.equal(stale.forPackage(pkg).ungrouped.length,28);
 const duplicate=structuredClone(docs.groups);
 duplicate.packages.push(duplicate.packages[0]);
 assert.equal(make(duplicate).sidecar.valid,false);
 const protectedData=structuredClone(docs.groups);
 protectedData.packages[0].packageId='package:set:pruefungstraining-modell-a';
 assert.equal(make(protectedData).sidecar.valid,false);
 assert.equal(make().sidecar.forPackage('package:set:pruefungstraining-modell-a'),null);
 const forged=structuredClone(docs.groups);
 const row=forged.packages.find(p=>p.packageId===pkg).groups.find(g=>g.key==='slice:personal-contact-names');
 const unrelated='lernweg-tag-01/d01-c1';
 row.members.push(unrelated);
 const validlyShaped=make(forged).sidecar;
 assert.equal(validlyShaped.valid,true,'Only the live source evidence authorizes an individual ID');
 const scoped=validlyShaped.forPackage(pkg,options(contact));
 assert.ok(!scoped.entryIds.includes(unrelated)&&!members(scoped).includes(unrelated));
});

test('exam status, exam URL, and corrupt exam storage shield the navigation-only index on every call',()=>{
 const pkg=packageId('lernweg-tag-01'),id=groupId(pkg,'slice:personal-contact-names');
 const context={href:''};
 const {sidecar}=make(docs.groups,()=>context);
 const frozen=sidecar.get(id,options(contact));
 assert.ok(frozen&&Object.isFrozen(frozen)&&Object.isFrozen(frozen.title)&&Object.isFrozen(frozen.members));
 for(const status of ['active','paused']){
   context.status=status;
   assert.equal(sidecar.get(id,options(contact)),null);
   assert.equal(sidecar.forPackage(pkg),null);
 }
 delete context.status;
 context.href='#ueben/pruefungstraining-modell-a';
 assert.equal(sidecar.forPackage(pkg),null);
 context.href='';
 context.storage={getItem:key=>key===examStateKey?'{':null};
 assert.equal(sidecar.get(id,options(contact)),null);
 delete context.storage;
 assert.deepEqual(sidecar.get(id,options(contact)),frozen);
});
