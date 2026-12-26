import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {validateCatalogue,validateSet} from '../modules/study/model.js';
import {resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
import {prepareFullNetwork} from '../modules/study/network-v2-full-overlay.js';
import {fullNetworkData as data} from '../modules/study/network-v2-full-data.js';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {packageInSubtopic} from '../modules/study/network-v4-presentation.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
import {practiceForm,practiceFormLabels} from '../modules/study/course-practice-forms.js';
import {reviewedPracticeMemberships as reviewed} from '../modules/study/practice-memberships-reviewed.js';
import {buildPracticeCatalog,resolvePracticeCatalog,resolvePracticeFallback,projectPracticeTaxonomy,filterPracticeRows} from '../modules/study/course-practice-catalog-model.js';
import {createPracticeCatalogState,practiceHistoryState,rememberPracticeCatalog} from '../modules/study/course-practice-catalog-view.js';
const read=file=>JSON.parse(readFileSync(new URL('../inhalte/lernen/'+file,import.meta.url),'utf8'));
const sets=validateCatalogue(read('katalog.json')),map=new Map(sets.map(s=>[s.id,s]));
const free=sets.filter(s=>s.area==='ueben'&&!isExamSet(s)),exam=sets.filter(isExamSet);
const entries=new Map(free.map(s=>[s.id,validateSet(read('sets/'+s.file),s)]));
const menu=resolveCourseIndex(read('kursmenue.json'),map);
const docs=Object.fromEntries(['overview','catalog','relations'].map(k=>[k,read('network-v4/'+k+'.json')]));
const before=prepareFullNetwork({...docs,data,includePracticeReview:false}),after=prepareFullNetwork({...docs,data});
const payload=read('kursuebungen.json'),index=resolvePracticeCatalog(payload,menu);
const baseline=projectPracticeTaxonomy(before),current=projectPracticeTaxonomy(after);
const request={menu,entries,before,after,reviewed};
const direct=(graph,id)=>graph.edges.filter(e=>e.b===id&&baseline.parent.has(e.a)&&e.kind==='v4-membership'&&e.status==='source-reviewed-membership').map(e=>e.a).sort();
const newIds={'finder-05/a1-alltag-a05':'sub:arbeit:schedule-break','finder-41/a1-d-h3-01':'sub:lernen:language-course','module-arbeit/arbeit-word-2':'sub:arbeit:schedule-break'};

test('all real 1122 free canonical IDs and forms, unique and protected 7/93 excluded',()=>{
 assert.equal(exam.length,7);assert.equal(exam.reduce((n,s)=>n+s.count,0),93);assert.equal(free.length,202);
 assert.equal(index.byId.size,1122);assert.equal(index.byPackage.size,202);
 for(const s of free)for(const e of entries.get(s.id)){
  const id=s.id+'/'+e.id,r=index.byId.get(id);assert.ok(r,id);assert.equal(r.href,'#ueben/'+id);assert.equal(r.form,practiceForm(e),id);
 }
 for(const s of exam)assert.ok(!index.byPackage.has(s.id));
 assert.equal([...practiceFormLabels.keys()].filter(k=>k!=='all').reduce((n,k)=>n+filterPracticeRows(index,{form:k}).length,0),1122);
 assert.deepEqual(buildPracticeCatalog(request),payload);
 assert.ok(gzipSync(JSON.stringify(payload)).length<100000);
});
test('10 actual main themes, 36 directly-owned subtopics; old 1023 identities and 143 multi memberships unchanged',()=>{
 assert.deepEqual(current.themes,baseline.themes);assert.deepEqual(payload.themes,current.themes);assert.equal(current.themes.length,10);assert.equal(current.parent.size,36);
 let mapped=0,multi=0,now=0;
 for(const row of payload.rows){
  const old=direct(before,row.id),fresh=direct(after,row.id);
  mapped+=!!old.length;multi+=old.length>1;now+=!!fresh.length;
  assert.deepEqual(fresh,old.length?old:(newIds[row.id]?[newIds[row.id]]:[]),row.id);
  assert.deepEqual([...row.subIds].sort(),fresh,row.id);
 }
 assert.equal(mapped,1023);assert.equal(multi,143);assert.equal(now,1026);
});
test('exact semantic three direct additions, two singleton contexts, one appended existing witness; no other changes',()=>{
 const oldEdges=new Map(before.edges.map(e=>[e.id,e])),newEdges=new Map(after.edges.map(e=>[e.id,e]));
 const added=after.edges.filter(e=>!oldEdges.has(e.id)),changed=before.edges.filter(e=>JSON.stringify(e)!==JSON.stringify(newEdges.get(e.id)));
 assert.equal(added.length,5);assert.equal(changed.length,1);assert.equal(changed[0].id,'v4:context-package:sub:arbeit:schedule-break:package:set:finder-05');
 for(const e of added.filter(e=>e.kind==='v4-membership'))assert.equal(newIds[e.b],e.a);
 const contexts=added.filter(e=>e.kind==='v4-context-package');assert.equal(contexts.length,2);
 for(const e of contexts){assert.equal(e.source.length,1);const w=e.source[0],id=e.b.slice('package:set:'.length)+'/'+w.entryId;assert.equal(e.a,newIds[id]);assert.equal(w.path,'inhalte/lernen/sets/'+e.b.slice('package:set:'.length)+'.json');}
 const original=changed[0],next=newEdges.get(original.id);assert.deepEqual(next.source.filter(w=>w.entryId!=='a1-alltag-a05'),original.source);
 assert.equal(next.source.length,original.source.length+1);assert.deepEqual(next.source.find(w=>w.entryId==='a1-alltag-a05'),{path:'inhalte/lernen/sets/finder-05.json',entryId:'a1-alltag-a05'});
 const oldNodes=new Map(before.nodes.map(n=>[n.id,n]));assert.equal(oldNodes.size,after.nodes.length);
 const modified=after.nodes.filter(n=>JSON.stringify(n)!==JSON.stringify(oldNodes.get(n.id)));assert.deepEqual(modified.map(n=>n.id).sort(),Object.keys(newIds).sort());
 for(const n of modified){assert.deepEqual(n,{...oldNodes.get(n.id),themeIds:[baseline.parent.get(newIds[n.id])]});}
 const real=createV4Index({...docs,context:{status:'none'},full:true,fullData:data});
 for(const [id,sub] of Object.entries(newIds))assert.ok(packageInSubtopic(real,'package:set:'+id.split('/')[0],sub)?.matchingIds.has(id),id);
});
test('all 99 independently reviewed entries, 33 main-only, 63 cross-cutting, 3 real memberships; no unsupported edges',()=>{
 assert.equal(reviewed.length,99);assert.equal(reviewed.filter(r=>r.type==='thematic').length,3);
 assert.equal(reviewed.filter(r=>r.type==='theme-only').length,33);assert.equal(reviewed.filter(r=>r.type==='cross-cutting').length,63);assert.equal(index.cross.length,63);
 const counts=Object.fromEntries([...index.mainOnly].map(([key,values])=>[key,values.length]).filter(([,n])=>n));
 assert.deepEqual(counts,{'t:wohnen':1,'t:arbeit':1,'t:lernen':2,'t:dienste':29});
 for(const r of reviewed){const x=payload.rows.find(y=>y.id===r.id);assert.ok(x);assert.deepEqual(x.subIds,r.subIds);assert.deepEqual(x.mainOnlyIds,r.type==='theme-only'?r.mainIds:[]);assert.equal(x.crossCutting,r.type==='cross-cutting');}
});
test('filters and DE/ZH search independent of branch and unique; alternate occurrences same canonical object',()=>{
 const row=index.byId.get('finder-06/a1-alltag-f01');const occurrences=[...index.bySub].filter(([,list])=>list.includes(row));assert.ok(occurrences.length>=2);
 for(const [id,list] of occurrences)assert.equal(list.filter(r=>r.id===row.id).length,1,id);
 for(const q of [...row.title,row.id]){
  const results=filterPracticeRows(index,{query:q,form:row.form});
  assert.equal(results.filter(r=>r.id===row.id).length,1,q);
  assert.ok(results.every(r=>r.form===row.form),q);
 }
 assert.equal(filterPracticeRows(index,{query:'zzzzz无意义zzzzz'}).length,0);
 assert.ok(filterPracticeRows(index,{query:'Einkaufen'}).some(r=>r.id==='a1-m04-l01/m04-l01-lr2'));
 assert.ok(filterPracticeRows(index,{query:'邻里'}).some(r=>r.id==='a1-m07-l03/m07-l03-lh1'));
 for(const [key,rows] of index.byMain)assert.equal(new Set(rows.map(r=>r.id)).size,rows.length,key);
});
test('index excludes answers, dialogue text and exam contents, all rows exact allowlisted structure and rejects malformed data',()=>{
 for(const row of payload.rows)assert.deepEqual(Object.keys(row).sort(),['crossCutting','form','id','mainOnlyIds','reviewedTitle','subIds']);
 const sampleId=payload.rows[0].id;
 const invalid=(row)=>({...payload,rows:[row,...payload.rows.slice(1)]});
 assert.throws(()=>resolvePracticeCatalog(invalid({ ...payload.rows[0],answer:'leak'}),menu));
 assert.throws(()=>resolvePracticeCatalog(invalid({...payload.rows[0],id:payload.rows[1].id}),menu));
 assert.throws(()=>resolvePracticeCatalog(invalid({...payload.rows[0],id:exam[0].id+'/not-allowed'}),menu));
 assert.throws(()=>resolvePracticeCatalog(invalid({...payload.rows[0],subIds:['sub:fiction']}),menu));
 assert.throws(()=>buildPracticeCatalog({...request,reviewed:[...reviewed,{id:sampleId,type:'cross-cutting',mainIds:[],subIds:[]}]}));
 const degraded=resolvePracticeFallback(menu);assert.equal(degraded.rows.length,1122);assert.equal(degraded.byPackage.size,202);assert.ok(degraded.rows.every(r=>r.form===null&&r.paths.length===0));
 assert.ok(degraded.degraded);
});
test('history state only within current history entry retains exact focus, query, mode, scroll and other history state',()=>{
 let history={state:{prev:1},replaceState(state,_title,url){assert.equal(url,undefined);this.state=state;}};
 const s=createPracticeCatalogState();s.mode='all';s.query='Nachbar';s.form='read';s.open.add('sub:wohnen:neighborhood');s.limits.set('all',48);s.focus='all|finder-06/a1-alltag-f01';s.scroll=252;
 rememberPracticeCatalog(history,s);assert.equal(history.state.prev,1);const restored=practiceHistoryState(history.state,null);
 assert.deepEqual(restored,s);assert.equal(createPracticeCatalogState({version:1,mode:'madeup',form:'bad',scroll:-1,focus:'<bad>'}).focus,null);
});

test('all colliding visible labels display the actual stable source position, others stay compact',()=>{
 const groups=new Map();
 for(const r of index.rows){
  const key=JSON.stringify([r.title,r.set.title,r.set.zh,r.form]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 let families=0,rows=0;
 for(const group of groups.values()){
  if(group.length===1){assert.equal(group[0].displayPosition,undefined);continue;}
  families++;rows+=group.length;
  for(const r of group){
   assert.deepEqual(r.displayPosition,['Aufgabe '+r.index,'第'+r.index+'题']);
   assert.ok(filterPracticeRows(index,{query:r.displayPosition[0],form:r.form}).some(x=>x===r));
  }
  assert.equal(new Set(group.map(r=>r.displayPosition.join('/'))).size,group.length);
 }
 assert.equal(families,119);assert.equal(rows,367);
 const fallback=resolvePracticeFallback(menu);
 for(const r of fallback.rows.filter(r=>r.displayPosition))assert.ok(r.displayPosition[0].startsWith('Aufgabe '+r.index));
});
