import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {correctedCourseTitle} from '../modules/study/network-v4-course-corrections.js';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {renderReviewedV4Titles,reviewedV4Titles} from '../tools/build-network-v4-reviewed-titles.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const files=Object.fromEntries(['overview','catalog','relations'].map(name=>[name,JSON.parse(read('inhalte/lernen/network-v4/'+name+'.json'))]));
const allNodes=[...files.overview.nodes,...files.catalog.nodes];
const index=createV4Index({...files,context:{href:''}});
const ids=(query,limit=5000)=>index.search(query,{limit}).map(row=>row.id);

test('exact V2-approved beginner Chinese titles are projected without changing other graph metadata',()=>{
 assert.equal(read('modules/study/network-v4-reviewed-titles.js'),renderReviewedV4Titles());
 const approved=new Map(reviewedV4Titles());
 assert.equal(approved.size,29);
 const p2=JSON.parse(read('tests/lernnetz-content-p2-title-contract.json'));
 const exactP2=new Map(p2.rows.map(([,id,[de],zh])=>[id,[de,zh]]));
 assert.equal(exactP2.size,159);
 for(const id of approved.keys())assert.ok(!exactP2.has(id),'P2 shadows a previously approved V2 title: '+id);
 exactP2.set(p2.food,['Welches Gericht ist laut Ansage ohne Fleisch?','听广播：哪道菜不含肉？']);
 exactP2.set(p2.coffee,['Im Café: Kaffee bestellen','在咖啡馆点咖啡']);
 assert.equal(exactP2.size,161);
 for(const row of allNodes){
  const node=index.get(row.id);
  assert.deepEqual(node?.title,exactP2.get(row.id)??correctedCourseTitle(row)??approved.get(row.id)??row.title,row.id);
  assert.equal(node?.href,row.href??null,row.id);
  assert.equal(node?.progressId,row.progressId,row.id);
 }
 for(const [id,[,zh]] of approved)assert.ok(ids(zh).includes(id),id);
 const example='a1-m01-l01/m01-l01-read';
 assert.deepEqual(index.get(example).title,['Wie heißt die Lehrerin?','老师叫什么名字？']);
 assert.deepEqual(ids('老师叫什么名字'),[example]);
 assert.deepEqual(ids(example,1),[example]);
});

test('ordinary title overlays require the original entry identity and respect the network examination guard',()=>{
 const entry=files.catalog.nodes.find(row=>row.id==='a1-m01-l01/m01-l01-read');
 const stale={...entry,title:[entry.title[0]+' geändert',entry.title[1]]};
 const hidden={...entry,exam:true};
 const context={href:''};
 const make=row=>createV4Index({...files,context:()=>context,catalog:{...files.catalog,nodes:files.catalog.nodes.map(n=>n.id===entry.id?row:n)}});
 assert.deepEqual(make(stale).get(entry.id)?.title,stale.title);
 const protectedIndex=make(hidden);
 assert.equal(protectedIndex.get(entry.id),null);
 assert.deepEqual(protectedIndex.search('老师叫什么名字'),[]);
 const dynamic=make(entry);
 assert.ok(dynamic.get(entry.id));
 context.status='paused';
 assert.equal(dynamic.get(entry.id),null);
 assert.deepEqual(dynamic.search('老师叫什么名字'),[]);
});

test('V4 search keeps the German diacritic-folded form and finds the umlaut and ß transliterations',()=>{
 for(const family of [['höflich','hoflich','hoeflich'],['erzählen','erzahlen','erzaehlen'],['heiße','heisse']]){
  const expected=ids(family[0]);
  assert.ok(expected.length, family[0]);
  for(const query of family.slice(1))assert.deepEqual(ids(query),expected,query);
 }
 // The old diacritic fold also found two literal "fur" substrings
 // (Erfurt and rooms-furniture); "fuer" finds the actual umlaut aliases.
 assert.deepEqual(ids('fur'),ids('für'));
 assert.equal(ids('fuer').length,66);
 assert.ok(ids('fuer').every(id=>ids('für').includes(id)));
});

test('exact title or ID ranks before prefix and partial matches even when the first page is capped',()=>{
 assert.equal(ids('Person').length,114);
 assert.deepEqual(ids('Person',1),['t:person']);
 const root={id:'a1-root',kind:'root',title:['A1','']};
 const partial={id:'early',kind:'entry',title:['Arbeit in Berlin','工作']};
 const prefix={id:'late',kind:'entry',title:['Berlin und Umgebung','柏林']};
 const exact={id:'exact-de',kind:'entry',title:['Berlin','德国城市'],order:3};
 const exactZh={id:'a',kind:'entry',title:['Stadt','柏林']};
 const testIndex=createV4Index({overview:{
  schema:'lernnetz-v4-overview/v1',sourceCommit:'test',nodes:[root,partial,prefix,exact,exactZh]
 },context:{href:''}});
 const search=(query,limit=40)=>testIndex.search(query,{limit}).map(row=>row.id);
 assert.deepEqual(search('Berlin'),['exact-de','late','early']);
 assert.deepEqual(search('柏林'),['a','late']);
 assert.deepEqual(search('early',1),['early']);
});
