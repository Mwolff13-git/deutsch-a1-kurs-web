import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {createSemanticPilot} from '../modules/study/network-v2-pilot.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {courseNetworkP3Title} from '../modules/study/network-v4-course-p3-titles.js';
import {restoreBeforeContentP3} from './verb-content-p3-history.mjs';
import {gradeLevelAnswer} from '../verben/modules/verb-level-model.js';
import {exerciseWordDetail} from '../verben/modules/verb-exercise-media.js';
const text=p=>read(new URL(p,import.meta.url),'utf8'),json=p=>JSON.parse(text(p));
const rows=json('./lernnetz-content-p3-course-contract.json');
const get=(set,id)=>json('../inhalte/lernen/sets/'+set+'.json').entries.find(x=>x.id===id);
test('Package 3 precisely approved course leaves are present; context, offsets and deterministic answers remain correct',()=>{
 assert.equal(rows.length,28);
 assert.equal(new Set(rows.map(r=>r.set)).size,14);
 assert.equal(new Set(rows.map(r=>r.set+'/'+r.id)).size,17);
 for(const {set,id,path,next,word} of rows){
  const e=get(set,id);
  assert.equal(path.reduce((x,k)=>x[k],e),next,set+'/'+id+'/'+path.join('/'));
  if(word){const w=e.words[path[1]];assert.equal(w.text,word);assert.equal(e.prompt.slice(w.start,w.start+word.length),word);}
 }
 const visit=get('a1-m07-l01','m07-l01-listen'),day=get('lernweg-tag-15','d15-m07-l01-listen-quiz');
 assert.deepEqual(visit.audio,day.audio);
 for(const r of [visit,day]){
  assert.deepEqual(r.correct,[0]);
  assert.match(r.options[0].text,/17 Uhr/);
  assert.equal(r.options[2].text,'Am ersten Juni um 16 Uhr.');
  assert.match(r.options[2].feedback.de,/17 Uhr, nicht 16 Uhr/,'even if Friday is 1 June, the offered 16:00 is not the agreed visit');
 }
 const luebeck=get('a1-m08-l04','m08-l04-lr2');
 assert.deepEqual(luebeck.correct,[0]);assert.equal(luebeck.audio,undefined);
 assert.match(luebeck.passage,/Heute ist Freitag.*Morgen besuche ich das Museum.*Am Sonntag fahre ich nach Hause/);
 assert.deepEqual(get('finder-04','a1-alltag-h05').correct,[2]);
 assert.deepEqual(get('finder-31','a1-alltag-ae02').correct,[0]);
 assert.equal(get('lernweg-tag-03','d03-m10-l01-listen-wort1').words[1].ipa,'paˈkeːt');
 assert.equal(get('lernweg-tag-04','d04-m03-l01-read-wort1').words[1].ipa,'faˈmiːli̯ə');
});
const docs=Object.fromEntries(['overview','catalog','relations'].map(k=>[k,json('../inhalte/lernen/network-v4/'+k+'.json')]));
const labels=json('./lernnetz-content-p3-title-contract.json');
const opts={...docs,context:{status:'none'},full:true,fullData:fullNetworkData,stepExpansion:true,stepExpansionRevision:4};
test('three exact non-answering labels are visible/searchable, not old answer aliases; protected routes remain protected',()=>{
 const idx=createV4Index(opts),pilot=createSemanticPilot({index:idx,allowAdditions:true});
 const appeared=(q,id)=>idx.search(q,{limit:250,pilotLabels:pilot.labels}).some(n=>n.id===id||n.searchEntrances?.some(e=>e.node.id===id));
 const p2=json('./lernnetz-content-p2-title-contract.json');
 assert.deepEqual(p2.counts,{generic:53,hint:106});assert.equal(p2.rows.length,159);
 for(const [route,id,[de],zh] of p2.rows){const n=idx.get(id);assert.deepEqual(n.title,[de,zh]);assert.equal(n.href,'#'+route+'/'+id);}
 for(const [id,before,next] of labels){
  const n=idx.get(id);assert.deepEqual(before,fullNetworkData.titleByAccess[id]);
  assert.deepEqual(n.title,next);assert.equal(n.progressId,id);assert.equal(n.href,'#ueben/'+id);
  assert.ok(appeared(next[0],id));assert.ok(appeared(next[1],id));
  assert.equal(appeared(before[0],id),false);
  if(before[1]!==next[1])assert.equal(appeared(before[1],id),false);
  assert.equal(pilot.labels.has(id),false,'no pilot caption may reinsert the old title');
  for(const altered of [{...n,kind:'skill'},{...n,progressId:'wrong'},{...n,href:'#lernweg/'+id}]){
   assert.equal(courseNetworkP3Title(altered,before),before);
  }
 }
 for(const status of ['active','paused']){
  const blocked=createV4Index({...opts,context:{status}});
  for(const [id,,next] of labels){assert.equal(blocked.get(id),null);assert.deepEqual(blocked.search(next[0]),[]);}
 }
});
test('embedded verb bank, old P2 identity, Dativ and supported word-tip path are exact',()=>{
 const raw=text('../verben/data/verb-levels-v1.json'),extra=text('../verben/data/verb-vertiefung-v1.json');
 restoreBeforeContentP3(raw,'levels');restoreBeforeContentP3(extra,'extra');
 const t=JSON.parse(raw).verbs.bedeuten[2].find(x=>x.id==='l2-s06-b');
 assert.equal(gradeLevelAnswer(t,'unseren'),'right');assert.equal(gradeLevelAnswer(t,'unsere'),'wrong');
 assert.match(t.why.de,/Dativ Plural/);assert.match(t.why.zh,/第三格复数/);
 const plus=JSON.parse(extra);
 for(const [id,slot,w,ipa] of [['suchen',3,'Familie','faˈmiːli̯ə'],['ausmachen',1,'Musik','muˈziːk'],['abholen',2,'Paket','paˈkeːt']]){
  const sentence=plus.find(r=>r.verbId===id).items[slot-1].modelDe;
  assert.ok(sentence.includes(w));assert.equal(exerciseWordDetail(w,sentence).ipa,ipa);
 }
});
