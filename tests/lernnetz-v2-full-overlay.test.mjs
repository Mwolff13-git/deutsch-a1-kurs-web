import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {refreshFullEdge,fullLessonActionId} from '../modules/study/network-v2-full-bundles.js';
import {prepareFullNetwork} from '../modules/study/network-v2-full-overlay.js';
import {fullNetworkData as data} from '../modules/study/network-v2-full-data.js';
import {packageInSubtopic} from '../modules/study/network-v4-presentation.js';
import {grammarTopics} from '../verben/modules/v20-grammar-registry.js';
import {markNetworkDeparture,networkReturnHref,carryNetworkOrigin} from '../modules/study/network-return-route.js';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const docs=Object.fromEntries(['overview','catalog','relations'].map(k=>[k,read('../inhalte/lernen/network-v4/'+k+'.json')]));
const context={status:'none'};
const originalNodes=[...docs.overview.nodes,...docs.catalog.nodes],originalEdges=[...docs.overview.edges,...docs.relations.edges];
const edgesOf=(index,id)=>index.neighbors(id).flatMap(x=>x.edges);

test('full opt-in metadata only augments permitted canonical original nodes and never changes progress or routes',()=>{
 const old=createV4Index({...docs,context}),full=createV4Index({...docs,context,full:true,fullData:data});
 let entries=0,packages=0,verbs=0;
 for(const row of originalNodes){
   const a=old.get(row.id),b=full.get(row.id);
   if(!a){assert.equal(b,null,row.id);continue;}
   assert.ok(b,row.id);assert.equal(b.id,a.id);assert.equal(b.href,a.href);assert.equal(b.kind,a.kind);assert.equal(b.progressId,a.progressId);
   if(a.kind==='entry')entries++;if(a.kind==='package')packages++;if(a.id.startsWith('verb:'))verbs++;
 }
 assert.equal(entries,1709);assert.equal(packages,230);assert.equal(verbs,152);
 assert.equal(data.grammarNodes.length,3);
 for(const row of data.grammarNodes){assert.equal(old.get(row.id),null);assert.equal(full.get(row.id).href,'./verben/?grammatik='+row.id.slice(8));}
 assert.equal(Object.keys(data.titleByAccess).length,518);assert.equal(Object.keys(data.themeByAccess).length,137);
 const laterTitles=new Map(JSON.parse(readFileSync(new URL('./lernnetz-content-p3-title-contract.json',import.meta.url))).map(([id,,wanted])=>[id,wanted]));
 const p6Id='finder-41/a1-d-h1-02';
 assert.deepEqual(data.titleByAccess[p6Id],['Wohin fährt die Person?','听懂去洗车的路线信息']);
 assert.equal(laterTitles.has(p6Id),false);
 laterTitles.set(p6Id,['Wohin fährt die Person?','听出目的地']);
 for(const [id,t] of Object.entries(data.titleByAccess)){
   const reviewed=laterTitles.get(id)??(id==='a1-m04-l03/m04-l03-lh1'?['Welches Gericht ist laut Ansage ohne Fleisch?','听广播：哪道菜不含肉？']:t);
   assert.deepEqual(full.get(id).title,reviewed,id);
   assert.ok(full.search(id,{limit:5}).some(n=>n.id===id||n.searchEntrances?.some(x=>x.node.id===id)),id);
 }
 for(const [id,themes] of Object.entries(data.themeByAccess)){
   const n=full.get(id);
   for(const theme of themes)assert.ok(packageInSubtopic(full,'package:set:'+n.setId,theme)?.matchingIds.has(id),theme+' '+id);
 }
 assert.equal(old.get('grammar:ort-zeit').title[0],'Ort, Richtung und Zeit');
 assert.equal(full.get('grammar:ort-zeit').title[0],'Präpositionen: Ort, Richtung, Zeit und Fälle');
 assert.ok(full.search('Ort, Richtung und Zeit',{limit:5}).some(n=>n.id==='grammar:ort-zeit'));
 assert.equal(full.search('ich mich mir',{limit:5})[0].id,'grammar:personalpronomen');
 assert.equal(full.search('可分动词',{limit:5})[0].id,'grammar:trennbare-verben');
 assert.ok(full.search('时态',{limit:5}).some(n=>n.id==='grammar:zeitformen'));
 for(const n of originalNodes.filter(n=>n.id.startsWith('verb:')))for(const q of n.title)assert.ok(full.search(q,{limit:5}).some(m=>m.id===n.id),'verb exact search: '+n.id+' '+q);
 for(const g of grammarTopics){const id='grammar:'+g.id;assert.ok(full.get(id),id);for(const q of full.get(id).title)assert.ok(full.search(q,{limit:5}).some(n=>n.id===id),'grammar exact search: '+id+' '+q);}
});

test('reviewed relations only expose exact optional endpoints, no hidden recommendation in full view, no new overview spaghettis',()=>{
 const old=createV4Index({...docs,context}),full=createV4Index({...docs,context,full:true,fullData:data});
 for(const row of data.edgeUpdates){
   assert.ok(edgesOf(old,row.a).some(e=>e.id===row.id),row.id);
   const e=edgesOf(full,row.a).find(e=>e.id===row.id);assert.ok(e,row.id);assert.equal(e.b,row.b);assert.deepEqual(e.reason,row.reason);
   if(e.fullType==='also-at')assert.equal(full.get(e.a).progressId,full.get(e.b).progressId);
 }
 for(const row of data.edgeExclusions){assert.ok(edgesOf(old,row.a).some(e=>e.id===row.id),row.id);assert.ok(!edgesOf(full,row.a).some(e=>e.id===row.id),row.id);}
 for(const row of data.newEdges){
   assert.ok(!edgesOf(old,row.a).some(e=>e.id===row.id),row.id);
   const e=edgesOf(full,row.a).find(e=>e.id===row.id);assert.ok(e,row.id);
   assert.equal(e.localOnly,true);assert.ok(e.evidenceIds.length);assert.ok(e.evidenceIds.every(id=>full.get(id)));
   assert.ok(!full.projection('themes').edges.some(x=>x.id===e.id));assert.ok(!full.projection('steps').edges.some(x=>x.id===e.id));
 }
 for(const r of data.optionalReturns){assert.ok(full.get(r.from)&&full.get(r.to));if(r.type==='stage5')assert.equal(full.get(r.to).status,'reviewed-stage5-nonformal-reference');}
 assert.equal(data.optionalReturns.length,19);
});

test('blocked/partial/invalid source metadata does not revive hidden data or forge membership',()=>{
 const blocked=createV4Index({...docs,full:true,fullData:data,context:{status:'active'}});assert.equal(blocked.get('grammar:personalpronomen'),null);assert.deepEqual(blocked.search('abfahren'),[]);
 const partial=createV4Index({overview:docs.overview,context,full:true,fullData:data});assert.equal(partial.get('grammar:personalpronomen'),null);
 const r01=edgesOf(partial,'einkaufen-situation-umtausch').find(e=>e.id==='inventory:01ca47040cada73ff4');
 assert.equal(r01?.fullType,'optional','verified overview reason does not wait for deep catalogue');assert.equal(r01.direction,'forward');
 const bad=prepareFullNetwork({...docs,data:{...data,sourceCommit:'bad'}});assert.equal(bad.active,false);assert.equal(bad.titles.size,0);
 const fake=prepareFullNetwork({...docs,data:{...data,titleByAccess:{...data.titleByAccess,'not-an-entry':['Bad','坏']},themeByAccess:{'not-an-entry':['sub:lernen:language-course']},grammarNodes:[...data.grammarNodes,{id:'grammar:invented',title:['Bad','坏']}],newEdges:[...data.newEdges,{id:'v2full:fake',a:'not-real',b:'verb:abfahren',kind:'v4-full-crosslink',direction:'forward',reason:['Bad','坏'],evidenceIds:['verb:abfahren'],fullType:'optional'}]}});
 assert.ok(!fake.titles.has('not-an-entry'));assert.ok(!fake.nodes.some(n=>n.id==='grammar:invented'));assert.ok(!fake.edges.some(e=>e.id==='v2full:fake'));
 assert.ok(!JSON.stringify(data).includes('source_context'));
});

test('full opt-in marker and chosen A/B survive exact course route return, old pilot stays separate',()=>{
 const from='https://example.test/kurs/faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b';
 const target=markNetworkDeparture('./#ueben/a/b',from,'all');
 const next=carryNetworkOrigin('./?folge=example#lernweg/test',target);
 for(const href of [target,next,networkReturnHref('./faehigkeiten-baum.html',next)]){const u=new URL(href);assert.equal(u.searchParams.get('netz-gruppen'),'v2-voll');assert.equal(u.searchParams.get('netz-gesten'),'b');}
 assert.equal(new URL(markNetworkDeparture('./#ueben/a/b',from.replace('v2-voll','v2'),'all')).searchParams.get('netz-gruppen'),'v2');
});

test('A12b only exact canonical source access pairs share one row; different same-title tasks remain distinct',()=>{
 const old=createV4Index({...docs,context}),full=createV4Index({...docs,context,full:true,fullData:data});
 for(const [q,a,b] of [['anprobieren','module-kleidung/kleidung-word-2','einkaufen-anprobe'],['das Brötchen','module-lebensmittel/lebensmittel-word-2','einkaufen-broetchen']]){
   assert.ok(old.search(q,{limit:40}).some(n=>n.id===a));assert.ok(old.search(q,{limit:40}).some(n=>n.id===b));
   const rows=full.search(q,{limit:40});const row=rows.find(n=>n.searchEntrances?.some(e=>e.node.id===a));
   assert.ok(row);assert.equal(row.id,a);assert.deepEqual(new Set(row.searchEntrances.map(e=>e.node.id)),new Set([a,b]));
   assert.equal(rows.filter(n=>n.progressId===a).length,1);assert.equal(full.search(q,{mode:'steps',limit:40}).find(n=>n.progressId===a).id,b);
   assert.equal(full.search(b,{limit:10})[0].id,b);
 }
 assert.ok(full.search('anprobieren',{limit:40}).some(n=>n.progressId!=='module-kleidung/kleidung-word-2'&&n.title[0].includes('anprobieren')));
});

test('all 25 shallow Q relations resolve fresh exact evidence, never stale/blocked handles',()=>{
 const shallow=createV4Index({overview:docs.overview,full:true,fullData:data,context});
 const full=createV4Index({...docs,full:true,fullData:data,context});
 const gated=createV4Index({...docs,full:true,fullData:data,context:{status:'active'}});
 const rows=data.edgeUpdates.filter(r=>r.kind==='v4-shared-context');
 assert.equal(rows.length,25);
 for(const row of rows){
   const stale=edgesOf(shallow,row.a).find(e=>e.id===row.id);
   assert.ok(stale);assert.equal(stale.targetId,undefined);assert.equal(stale.evidenceIds,undefined);
   const fresh=refreshFullEdge(stale,full);
   assert.equal(fullLessonActionId(fresh),row.targetId);
   assert.deepEqual(fresh.evidenceIds,row.evidenceIds);
   assert.ok(full.get(fresh.targetId)?.href);
   assert.equal(refreshFullEdge(stale,gated),null);
   assert.equal(refreshFullEdge({...stale,id:'invalid'},full),null);
   assert.equal(refreshFullEdge({...stale,a:stale.b,b:stale.a},full),null);
 }
 const stale=rows.slice(0,2).map(r=>edgesOf(shallow,r.a).find(e=>e.id===r.id));
 const bundle={id:'test-bundle',originals:[...stale,{...stale[0],id:'bogus'}]};
 assert.deepEqual(refreshFullEdge(bundle,full).originals.map(e=>e.targetId),rows.slice(0,2).map(e=>e.targetId));
 const local=data.newEdges.find(r=>r.id.startsWith('v2full:stage5-'));
 const localEdge=edgesOf(full,local.a).find(e=>e.id===local.id);
 assert.ok(localEdge.localOnly);
 assert.equal(refreshFullEdge(localEdge,full),null);
 assert.equal(refreshFullEdge(localEdge,full,{local:true}),localEdge);
});


test('active full-map bottom navigation retains mode and now ordinary entry selects full V2',()=>{
 const full='https://example.test/kurs/faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b&private=ignored';
 const link=new URL(networkReturnHref('./faehigkeiten-baum.html',full));
 assert.equal(link.search,'?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b');
 assert.equal(new URL(networkReturnHref('./faehigkeiten-baum.html',full.replace('=b','=a'))).searchParams.get('netz-gesten'),'a');
 assert.equal(new URL(networkReturnHref('./faehigkeiten-baum.html','https://example.test/kurs/#start')).search,'?netz-v4=all&netz-gruppen=v2-voll');
 assert.equal(new URL(networkReturnHref('./faehigkeiten-baum.html',full.replace('v2-voll','v2'))).search,'?netz-v4=all&netz-gruppen=v2&netz-gesten=b');
 assert.equal(networkReturnHref('https://elsewhere.test/faehigkeiten-baum.html',full),'https://elsewhere.test/faehigkeiten-baum.html');
});
