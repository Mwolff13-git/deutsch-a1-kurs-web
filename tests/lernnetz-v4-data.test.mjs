import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {examStateKey} from '../modules/study/exam-attempts.js';

const files=Object.fromEntries(['overview','catalog','relations'].map(name=>[name,JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+name+'.json',import.meta.url),'utf8'))]));
const nodes=[...files.overview.nodes,...files.catalog.nodes];
const hrefs=nodes.filter(n=>n.href).map(n=>n.href);
const byId=new Map(nodes.map(n=>[n.id,n]));
const fullReview=files.overview.reviewCoverage?.fullReview;
const validNodeFields=new Set(['id','kind','title','href','themeIds','stage','subrank','order','status','progressId','setId','entryId','layoutThemeIds','layoutAffinity']);
const validEdgeFields=new Set(['id','a','b','kind','direction','status','reason','source','primary','pilotOnly','layer','supportCount','weight']);
const allEdges=[...files.overview.edges,...files.relations.edges];
const make=(context={href:''})=>createV4Index({...files,context});

test('V4 metadata count, canonical IDs, and allowlisted article fields',()=>{
 assert.equal(nodes.length,byId.size);
 assert.equal(nodes.filter(n=>n.kind==='theme').length,10);
 assert.equal(nodes.filter(n=>n.kind==='subtopic').length,37);
 assert.equal(nodes.filter(n=>n.kind==='package').length,230);
 assert.equal(nodes.filter(n=>n.kind==='entry').length,1709);
 assert.equal(nodes.filter(n=>n.kind==='skill'||n.kind==='navigation').length,111);
 assert.equal(nodes.filter(n=>n.kind==='tool'&&n.id.startsWith('verb:')).length,152);
 assert.equal(nodes.filter(n=>n.kind==='tool'&&n.id.startsWith('grammar:')).length,12);
 assert.ok(nodes.every(n=>Object.keys(n).every(k=>validNodeFields.has(k))&&n.title.length===2));
 assert.ok(allEdges.every(e=>Object.keys(e).every(k=>validEdgeFields.has(k))&&byId.has(e.a)&&byId.has(e.b)));
 assert.equal(new Set(allEdges.map(e=>e.id)).size,allEdges.length);
 assert.ok(hrefs.every(x=>!x.includes('pruefungstraining')));
 for(const doc of Object.values(files))assert.doesNotMatch(JSON.stringify(doc), /"(?:inlineEntry|answer|answers|formalExam|sourceSha256|prompt|passage|transcript)":|pruefungstraining/u);
});

test('overview independent of lazy catalog and relations; ten default and three real pilot themes',()=>{
 const index=createV4Index({overview:files.overview,context:{href:''}});
 assert.equal(index.projection('themes').nodes.filter(n=>n.kind==='theme').length,10);
 assert.deepEqual(new Set(index.projection('themes',{pilot:true}).nodes.filter(n=>n.kind==='theme').map(n=>n.id)),new Set(['t:person','t:reisen','t:dienste']));
 assert.equal(index.get('a1-root').href,'#lernweg/faehigkeiten');
 assert.equal(index.get('package:set:finder-10'),null);
 assert.throws(()=>createV4Index({overview:files.overview,catalog:{...files.catalog,sourceCommit:'stale'}}),/Mismatched V4 catalog/u);
});

test('unconfirmed memberships do not attract: retained through existing package and entry routes',()=>{
 const index=make();
 const confirmed=index.get('finder-24/a1-alltag-o02');
 assert.ok(confirmed.themeIds.includes('t:reisen'));
 assert.equal(confirmed.href,'#ueben/finder-24/a1-alltag-o02');
 assert.ok(index.children('sub:reisen:station-journey').some(n=>n.id===confirmed.id)||index.neighbors(confirmed.id).some(x=>x.node.kind==='subtopic'));
 const open=index.get('lernweg-tag-01/d01-c1');
 assert.deepEqual(open.themeIds,[]);
 assert.equal(open.href,'#lernweg/lernweg-tag-01/d01-c1');
 assert.ok(index.children('ret:v4-catalog').some(x=>x.id==='package:set:lernweg-tag-01'));
 assert.ok(index.children('package:set:lernweg-tag-01').some(x=>x.id===open.id));
 assert.ok(index.search('谁在说话').some(n=>n.id===open.id));
});

test('all safe existing edges retained by kind, complete neighbors with deduplicated targets',()=>{
 const counts={};
 for(const edge of allEdges)counts[edge.kind]=(counts[edge.kind]??0)+1;
 assert.deepEqual(Object.fromEntries(Object.entries(counts).filter(([k])=>k.startsWith('graph-'))),{'graph-group':6,'graph-member':111,'graph-relation':49,'graph-sequence':105});
 assert.equal(counts['fixed-direct-verb'],152);
 assert.equal(counts['optional-skill-crosslink'],10);
 assert.equal(counts['reviewed-skill-resource'],23);
 assert.equal(counts['original-skill-resource-recommendation'],56);
 assert.equal(counts['original-entry-link']+counts['reviewed-entry-link'],22);
 const index=make(),adjacent=index.neighbors('grammar:bitten');
 assert.equal(adjacent.length,8);
 assert.equal(new Set(adjacent.map(x=>x.node.id)).size,8);
 assert.equal(index.projection('themes',{focusId:'grammar:bitten'}).rootId,'grammar:bitten');
 assert.equal(index.projection('themes',{focusId:'grammar:bitten'}).nodes.length,9);
});

test('approved pilot exercises and scenarios are opt-in and never create force membership',()=>{
 const index=make();
 for(const [start,end,edgeId] of [
  ['package:set:a1-m08-l03','package:set:a1-m11-l04','pilot:weather-excursion-package'],
  ['extra-m06-l03-train-timetable/extra-m06-l03-train-timetable-3','verb:abfahren','pilot:timetable-abfahren'],
 ]){
  assert.ok(index.get(start)&&index.get(end));
  assert.ok(!index.neighbors(start).flatMap(x=>x.edges).some(e=>e.id===edgeId));
  assert.ok(index.neighbors(start,{pilot:true}).find(x=>x.node.id===end)?.edges.some(e=>e.id===edgeId&&e.source.length&&e.pilotOnly===true));
  if(!fullReview||start.startsWith('package:'))assert.deepEqual(index.get(start).themeIds,[]);
  else assert.deepEqual(index.get(start).themeIds,['t:reisen']);
 }
 assert.ok(index.get('verb:abfahren').href.endsWith('verb=abfahren'));
 assert.ok(!allEdges.some(e=>e.id==='pilot:times-work-cinema-package'));
});

test('skills keep progression identities, fallback navigation, and nonformal stage 5',()=>{
 const index=make(),projection=index.projection('steps');
 assert.equal(projection.nodes.filter(n=>n.kind==='skill').length,110);
 assert.equal(index.get('unterwegs-zugpilot').stage,undefined);
 assert.equal(index.get('unterwegs-zugpilot').href,'#lernweg/pilot-zug');
 assert.equal(index.get('grundlagen-ziffern').progressId,index.get('zug-ziffern').progressId);
 assert.deepEqual(new Set(projection.nodes.filter(n=>n.stage===5).map(n=>n.id)),new Set(['finder-41/a1-d-l2-01','finder-41/a1-d-h2-01','finder-41/a1-d-w2-01']));
 assert.ok(!allEdges.some(e=>e.kind==='prerequisite'));
});

test('dynamic existing exam guard blocks every view, including malformed storage',()=>{
 let status;
 const index=make(()=>({href:'',status}));
 assert.ok(index.get('verb:abfahren'));
 for(status of ['active','paused']){
  assert.equal(index.get('verb:abfahren'),null);
  assert.deepEqual(index.neighbors('grammar:bitten'),[]);
  assert.deepEqual(index.children('ret:v4-catalog'),[]);
  assert.deepEqual(index.search('abfahren'),[]);
  assert.deepEqual(index.projection('themes',{pilot:true}).nodes,[]);
 }
 status=undefined;
 assert.ok(index.get('verb:abfahren'));
 assert.deepEqual(make({href:'#ueben/pruefungstraining-modell-a'}).projection('themes').nodes,[]);
 assert.deepEqual(make({href:'',storage:{getItem:key=>key===examStateKey?'{':null}}).projection('steps').nodes,[]);
});
test('pilot Person follows subtopic → context package → verified entry without approving the whole package',()=>{
 const index=make(), pilot={pilot:true};
 const sub='sub:person:personal-contact', pkg='package:set:module-kennenlernen', key='module-kennenlernen/kennenlernen-word-1';
 assert.ok(index.children('a1-root',pilot).some(n=>n.id==='t:person'));
 assert.ok(index.children('t:person',pilot).some(n=>n.id===sub));
 assert.ok(index.children(sub,pilot).some(n=>n.id===pkg));
 assert.ok(index.children(pkg,pilot).some(n=>n.id===key));
 const link=index.neighbors(sub,pilot).find(n=>n.node.id===pkg).edges.find(e=>e.kind==='v4-context-package');
 assert.equal(link.status,'v4-context-access-verified-subset');
 assert.deepEqual(link.source.map(row=>row.entryId),fullReview?['kennenlernen-hear','kennenlernen-read','kennenlernen-word-1','kennenlernen-word-4','kennenlernen-write']:['kennenlernen-frame','kennenlernen-word-1','kennenlernen-word-2']);
 assert.ok(link.source.every(row=>row.path==='inhalte/lernen/sets/module-kennenlernen.json'));
 assert.ok(!index.neighbors(sub,pilot).find(n=>n.node.id===pkg).edges.some(e=>e.kind==='v4-membership'));
 assert.deepEqual(index.get(pkg).themeIds,[]);
 assert.ok(index.children(pkg,pilot).some(n=>n.themeIds.length===0&&n.status===(fullReview?'astra-full-entry-neutral':'unreviewed-inherited-proposal')));
 assert.equal(index.get(key).href,'#ueben/module-kennenlernen/kennenlernen-word-1');
});
test('cold steps include the same directed legacy links as the detailed index',()=>{
 const options={pilot:true};
 const cold=createV4Index({overview:files.overview,context:{href:''}}).projection('steps',options);
 const full=make().projection('steps',options);
 assert.deepEqual(cold,full);
 const counts={};
 for(const edge of cold.edges)counts[edge.kind]=(counts[edge.kind]??0)+1;
 assert.deepEqual(counts,{'graph-sequence':105,'graph-relation':49,'optional-skill-crosslink':10});
 assert.ok(cold.edges.some(e=>e.a==='zug-gleis'&&e.b==='unterwegs-transfer-dienstag'&&e.kind==='graph-relation'));
 const deep=new Set(files.relations.edges.map(e=>e.id));
 assert.ok(files.overview.edges.every(e=>!deep.has(e.id)));
});
test('round2: every Goethe theme has an evidenced route, without whole-package claims',()=>{
 const index=make(), o=files.overview.reviewCoverage;
 assert.deepEqual([o.sampledThemes,o.sampledSubtopics,o.sampleEntries,o.confirmedEntries,o.partialSubtopics.length,o.labelsAwaitingTranslation],[10,36,36,62,10,1]);
 assert.deepEqual(o.openSubtopics,['sub:lernen:childcare']);
 const cases=[
  ['t:person','sub:person:personal-contact','module-kennenlernen','kennenlernen-word-1'],
  ['t:wohnen','sub:wohnen:rooms-furniture','module-wohnen','wohnen-word-2'],
  ['t:umwelt','sub:umwelt:plants-animals','finder-26','a1-alltag-y01'],
  ['t:reisen','sub:reisen:directions-transport','finder-03','a1-alltag-w02'],
  ['t:essen','sub:essen:food-drinks','module-bestellen','bestellen-word-4'],
  ['t:einkauf','sub:einkauf:shops-goods','finder-37','a1-alltag-ak02'],
  ['t:dienste','sub:dienste:postal-telecom','finder-10','a1-alltag-p01'],
  ['t:lernen','sub:lernen:school-parents','finder-21','a1-alltag-i01'],
  ['t:arbeit','sub:arbeit:jobs-workplaces','finder-31','a1-alltag-ae01'],
  ['t:freizeit','sub:freizeit:interests-sport','finder-22',fullReview?'a1-alltag-j03':'a1-alltag-j02'],
 ];
 for(const [theme,sub,set,entry] of cases){
  const pkg='package:set:'+set,key=set+'/'+entry;
  assert.ok(index.children(theme).some(n=>n.id===sub),theme);
  assert.ok(index.children(sub).some(n=>n.id===pkg),sub);
  assert.ok(index.children(pkg).some(n=>n.id===key),pkg);
  assert.ok(index.get(key).themeIds.includes(theme));assert.equal(index.get(key).href,'#ueben/'+key);
  if(set!=='finder-10'){
   assert.deepEqual(index.get(pkg).themeIds,[]);
   assert.ok(index.neighbors(sub).find(n=>n.node.id===pkg)?.edges.some(e=>e.kind==='v4-context-package'&&e.source.some(s=>s.entryId===entry)));
  }
 }
 const childcare=index.get('sub:lernen:childcare');
 assert.deepEqual(childcare.themeIds,[]);assert.match(childcare.status,/needs-content-evidence/u);
 assert.ok(!index.children('t:lernen').some(node=>node.id===childcare.id));
 assert.equal(index.projection('themes').nodes.filter(n=>n.kind==='subtopic').length,36);
 assert.equal(index.projection('themes').nodes.filter(n=>n.status==='source-reviewed-round2-partial-sample').length,10);
 assert.deepEqual(index.get('a1-m03-l02/m03-l02-read').title,['Tagesplan lesen','阅读日程表']);
 assert.match(index.get('a1-m03-l02/m03-l02-read').status,fullReview?/astra-full-entry-reviewed/u:/translation-candidate/u);
});
test('exactly eight reviewed optional crosslinks, guarded, retained in both modes and not duplicate old pairs',()=>{
 const oldKinds=new Set(['graph-group','graph-member','graph-sequence','graph-relation','fixed-direct-verb','optional-skill-crosslink','reviewed-skill-resource','original-skill-resource-recommendation','original-entry-link','reviewed-entry-link']);
 const legacy=allEdges.filter(e=>oldKinds.has(e.kind));
 assert.equal(legacy.length,534);
 const pair=e=>JSON.stringify([e.a,e.b].sort());
 const oldPairs=new Set(legacy.map(pair));
 const revised=allEdges.filter(e=>e.status==='astra-approved-round2-optional');
 assert.equal(revised.length,8);
 assert.equal(new Set(revised.map(pair)).size,8);
 assert.ok(revised.every(e=>!oldPairs.has(pair(e))&&e.kind==='reviewed-entry-crosslink'&&e.direction==='bidirectional-navigation-not-prerequisite'&&e.primary==='optional-cross-reference'&&!e.pilotOnly));
 assert.ok(!allEdges.some(e=>e.id==='candidate:r2-dienste-lernen-mitbringen'));
 const index=make();
 for(const e of revised){
  assert.ok(e.reason.every(Boolean));assert.equal(e.source.length,2);
  for(const pilot of [false,true]){
   assert.ok(index.neighbors(e.a,{pilot}).find(row=>row.node.id===e.b)?.edges.some(row=>row.id===e.id));
   assert.ok(index.neighbors(e.b,{pilot}).find(row=>row.node.id===e.a)?.edges.some(row=>row.id===e.id));
  }
 }
 const replacement=revised.find(e=>e.id==='astra:r2-dienste-lernen-mitbringen-transfer');
 assert.deepEqual([replacement.a,replacement.b],['finder-07/a1-alltag-k02','module-dienste/dienste-write']);
 assert.equal(index.get(replacement.a).href,'#ueben/finder-07/a1-alltag-k02');assert.equal(index.get(replacement.b).href,'#ueben/module-dienste/dienste-write');
 assert.deepEqual(revised.find(e=>e.id==='candidate:r2-arbeit-freizeit-zeiten').reason,['Im Dienstplan erkennen, wer zu einer bestimmten Uhrzeit arbeitet. In der Ansage unterscheiden, wann sich die Gruppe trifft und wann der Kurs beginnt.','看排班表，找出某一时刻谁在上班；听通知，区分集合时间和开课时间。']);
 assert.deepEqual(make({status:'active',href:''}).neighbors(replacement.a),[]);
});

test('theme overview, focus and owned children agree by exact subtopic ID',()=>{
 for(const pilot of [false,true]){
  const index=make(), overview=index.projection('themes',{pilot});
  for(const theme of overview.nodes.filter(n=>n.kind==='theme')){
   const visible=overview.nodes.filter(n=>n.kind==='subtopic'&&n.themeIds.includes(theme.id)).map(n=>n.id);
   assert.deepEqual(index.ownedSubtopics(theme.id,{pilot}).map(n=>n.id),visible);
   assert.deepEqual(index.children(theme.id,{pilot}).map(n=>n.id),visible);
   const focus=index.projection('themes',{pilot,focusId:theme.id});
   assert.deepEqual(focus.nodes.filter(n=>n.kind==='subtopic').map(n=>n.id),visible);
   assert.ok(focus.nodes.every(n=>['root','theme','subtopic'].includes(n.kind)));
  }
  assert.equal(index.ownedSubtopics('t:arbeit',{pilot}).length,pilot?0:3);
 }
 assert.deepEqual(make({status:'active',href:''}).ownedSubtopics('t:arbeit'),[]);
});

test('reviewed full catalogue: assignments, neutral reachability and shared context provenance',{skip:!fullReview},()=>{
 const index=make();
 const {reviewedEntries,mappedEntries,neutralEntries,nonFormalNotReviewed,protectedEntries,crossThemeEntries,sharedContextPairs,reconsidered}=fullReview;
 assert.deepEqual([reviewedEntries,mappedEntries,neutralEntries,nonFormalNotReviewed,protectedEntries,crossThemeEntries,sharedContextPairs,reconsidered.length],
  [1693,1274,419,16,93,71,25,11]);
 const entries=nodes.filter(n=>n.kind==='entry'), eligible=entries.filter(n=>n.status==='astra-full-entry-reviewed');
 const neutrals=entries.filter(n=>n.status==='astra-full-entry-neutral');
 assert.equal(eligible.length,1274);assert.equal(neutrals.length,419);
 assert.equal(eligible.filter(n=>n.themeIds.length>1).length,71);
 const entrySets=new Map(allEdges.filter(e=>e.kind==='v4-containment').map(e=>[e.b,e.a]));
 const exactSubs=new Map();
 for(const e of allEdges.filter(e=>e.kind==='v4-membership'&&e.a.startsWith('sub:')&&byId.get(e.b).kind==='entry')){
  if(!exactSubs.has(e.b))exactSubs.set(e.b,new Set());
  exactSubs.get(e.b).add(e.a);
 }
 const context=new Map(allEdges.filter(e=>e.kind==='v4-context-package').map(e=>[e.a+'|'+e.b,e]));
 for(const n of eligible){
  const subIds=exactSubs.get(n.id),pkg=entrySets.get(n.id);
  assert.ok(subIds?.size&&pkg&&n.href?.endsWith('/'+n.id));
  const subjects=new Set([...subIds].flatMap(s=>index.get(s).themeIds));
  assert.deepEqual(subjects,new Set(n.themeIds));
  for(const subId of subIds){
   const proof=context.get(subId+'|'+pkg);
   assert.ok(proof?.source.some(x=>x.entryId===n.entryId)||index.children(subId).some(x=>x.id===pkg),subId+' / '+n.id);
   assert.ok(index.children(pkg).some(x=>x.id===n.id));
  }
 }
 for(const n of neutrals){
  assert.deepEqual(n.themeIds,[]);assert.ok(!exactSubs.has(n.id));
  assert.ok(entrySets.has(n.id)&&index.get(n.id).href);
 }
 const edges=allEdges.filter(e=>e.kind==='v4-shared-context');
 assert.equal(edges.length,25);
 const provenEntries=new Set();
 for(const e of edges){
  const a=index.get(e.a),b=index.get(e.b);
  assert.equal(a.themeIds.length,1);assert.equal(b.themeIds.length,1);assert.notEqual(a.themeIds[0],b.themeIds[0]);
  assert.ok(a.layoutThemeIds.includes(b.themeIds[0])&&a.layoutAffinity[b.themeIds[0]]>0);
  assert.ok(b.layoutThemeIds.includes(a.themeIds[0])&&b.layoutAffinity[a.themeIds[0]]>0);
  assert.equal(e.direction,'bidirectional-navigation-not-prerequisite');
  assert.equal(e.source.length,e.supportCount);assert.equal(e.reason.length,2);
  for(const p of e.source){
   const id=p.path.split('/').at(-1).replace(/\.json$/u,'')+'/'+p.entryId;
   assert.ok(exactSubs.get(id)?.has(e.a)&&exactSubs.get(id)?.has(e.b));provenEntries.add(id);
  }
 }
 assert.equal(provenEntries.size,71);
 assert.ok(!index.ownedSubtopics('t:lernen').some(n=>n.id==='sub:lernen:childcare'));
 assert.equal(index.get('module-arbeit/arbeit-word-2').href,'#ueben/module-arbeit/arbeit-word-2');
});
