import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {courseNetworkP2Title} from '../modules/study/network-v4-course-p2-titles.js';
import {createSemanticPilot} from '../modules/study/network-v2-pilot.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {extraTransferSteps} from '../modules/study/skill-extra-transfers.js';
import {courseModuleTitle} from '../modules/study/course-module-titles.js';
import {restoreBeforeContentP2} from './verb-content-p2-history.mjs';
import {restoreBeforeContentP3} from './verb-content-p3-history.mjs';
const json=path=>JSON.parse(read(new URL(path,import.meta.url)));
const docs=Object.fromEntries(['overview','catalog','relations'].map(k=>[k,json('../inhalte/lernen/network-v4/'+k+'.json')]));
const opts={...docs,full:true,fullData:fullNetworkData};
const index=createV4Index({...opts,context:{status:'none'}});
const reviewed=json('./lernnetz-content-p2-title-contract.json');
test('159 exact titles replace only the reviewed Chinese exercise labels, never route, identity or older reviewed titles',()=>{
 assert.deepEqual(reviewed.counts,{generic:53,hint:106});
 assert.equal(reviewed.rows.length,159);assert.equal(new Set(reviewed.rows.map(x=>x[1])).size,159);
 for(const [route,id,before,zh] of reviewed.rows){
   const entry=index.get(id);
   assert.equal(entry.id,id);assert.equal(entry.progressId,id);assert.equal(entry.kind,'entry');
   assert.equal(entry.href,'#'+route+'/'+id);
   assert.deepEqual(entry.title,[before[0],zh],id);
   assert.equal(entry.setId+'/'+entry.entryId,id);
   for(const [other,title] of [[{...entry,href:'#nachbereitung/'+id},before],[{...entry,progressId:'x'},before],[{...entry,kind:'skill'},before],[entry,[before[0],'Neue Redaktion']]]){
     assert.equal(courseNetworkP2Title(other,title),title);
   }
   const match=index.search(id,{limit:5}).find(n=>n.id===id||n.searchEntrances?.some(e=>e.node.id===id));assert.ok(match,id);
 }
 const laterTitles=new Map(json('./lernnetz-content-p3-title-contract.json').map(([id,,wanted])=>[id,wanted]));
 const p6Id='finder-41/a1-d-h1-02';
 assert.deepEqual(fullNetworkData.titleByAccess[p6Id],['Wohin fährt die Person?','听懂去洗车的路线信息']);
 assert.equal(laterTitles.has(p6Id),false);
 laterTitles.set(p6Id,['Wohin fährt die Person?','听出目的地']);
 for(const [id,title] of Object.entries(fullNetworkData.titleByAccess)){
   if(id!==reviewed.food)assert.deepEqual(index.get(id).title,laterTitles.get(id)??title,id);
 }
 for(const status of ['active','paused']){
   const blocked=createV4Index({...opts,context:{status}});
   assert.deepEqual(blocked.search(reviewed.rows[0][3]),[]);
   assert.equal(blocked.get(reviewed.rows[0][1]),null);
 }
 for(const id of ['a1-m02-l02/m02-l02-write','lernweg-tag-08/d08-redaktion-02-quiz','lernweg-tag-19/d19-m10-l04-listen-quiz']){
  const n=index.get(id);assert.ok(n);
  assert.ok(index.search(n.title[1],{limit:20}).some(v=>v.id===id||v.searchEntrances?.some(e=>e.node.id===id)),id);
 }
});
test('the actual callback, cafe title and food question express exactly what the sources support',()=>{
 const num=extraTransferSteps.menschen.find(x=>x.id==='menschen-transfer-rueckruf').entry;
 assert.deepEqual(num.options.map(x=>x.text),['320 841','302 814','320 814']);
 assert.deepEqual(num.correct,[2]);
 assert.deepEqual(num.feedback,{de:'Die neue Nummer beginnt mit 320 und endet mit 814.',zh:'新号码以 320 开头，以 814 结尾。'});
 const cafe=extraTransferSteps.einkaufen.find(x=>x.id===reviewed.coffee);
 assert.deepEqual(cafe.transferTitle,['Im Café: Kaffee bestellen','在咖啡馆点咖啡']);
 assert.deepEqual(index.get(reviewed.coffee).title,cafe.transferTitle);assert.deepEqual(cafe.entry.correct,[0]);
 const food=json('../inhalte/lernen/sets/a1-m04-l03.json').entries.find(x=>x.id==='m04-l03-lh1');
 assert.equal(food.prompt,'Welches Gericht ist laut Ansage ohne Fleisch?');
 assert.equal(food.options[0].feedback.zh,'米饭配鸡肉，属于含肉菜品。');
 assert.deepEqual(food.correct,[2]);assert.match(food.transcript[0],/Nudeln sind ohne Fleisch/);
 assert.deepEqual(index.get(reviewed.food).title,[food.prompt,'听广播：哪道菜不含肉？']);
 assert.equal(courseModuleTitle('hoeren','a1-m04-l03','m04-l03-lh1')[0],'Ein Gericht ohne Fleisch erkennen');
 const x=json('../inhalte/lernen/sets/lernweg-tag-08.json').entries.find(x=>x.id==='d08-transfer-audio-a');
 assert.equal(x.prompt,'Zuerst die Stunde, dann die Minuten.');assert.equal(x.words[5].ipa,'miˈnuːtən');
});
test('four changed embedded verb inputs reproduce the exact original P1 payload after reversing only the 62 approved Chinese leaves',()=>{
 for(const [scope,p] of Object.entries({levels:'verb-levels-v1.json',extra:'verb-vertiefung-v1.json',practice:'v16-practice.json',batch2:'v17-source/batch-2.txt'}))
  assert.ok(restoreBeforeContentP2(restoreBeforeContentP3(read(new URL('../verben/data/'+p,import.meta.url),'utf8'),scope),scope));
});

test('the exact semantic meeting row keeps its German caption and old search alias while showing the reviewed Chinese wording',()=>{
 const source='a1-m02-l02/m02-l02-write',zh=reviewed.rows.find(row=>row[1]===source)[3];
 const semantic=createSemanticPilot({index,allowAdditions:true});
 const n=semantic.labels.get(source);assert.ok(n);
 assert.equal(n.title[1],zh);assert.equal(n.pilotMapTitle,null);
 assert.ok(n.pilotSearchAliases.includes('写出电影开场和见面时间'));
 assert.equal(n.href,index.get(source).href);
 assert.ok(index.search('写出电影开场和见面时间',{pilotLabels:semantic.labels}).some(x=>x.id===source));
});
