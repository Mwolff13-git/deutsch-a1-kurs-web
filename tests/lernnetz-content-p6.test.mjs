import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {createSemanticPilot} from '../modules/study/network-v2-pilot.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {courseNetworkP6Title} from '../modules/study/network-v4-course-p6-titles.js';
import {restoreBeforeContentP6} from './verb-content-p6-history.mjs';
import {exerciseWordDetail} from '../verben/modules/verb-exercise-media.js';
import {gradeLevelAnswer} from '../verben/modules/verb-level-model.js';
const text=p=>read(new URL(p,import.meta.url),'utf8'),json=p=>JSON.parse(text(p));
const rows=json('./lernnetz-content-p6-course-contract.json');
const get=(set,id)=>json('../inhalte/lernen/sets/'+set+'.json').entries.find(x=>x.id===id);

test('P6 exactly reviewed IPA, distractor and help leaves preserve lesson words and scoring',()=>{
 assert.equal(rows.length,16); assert.equal(new Set(rows.map(r=>r[0])).size,10);
 assert.equal(new Set(rows.map(r=>r[0]+'/'+r[1])).size,13);
 assert.equal(rows.filter(r=>r[2].startsWith('words/')).length,11);
 for(const [set,id,pointer,,next,word] of rows){
  const e=get(set,id),keys=pointer.split('/');
  assert.equal(keys.reduce((x,k)=>x[k],e),next,set+'/'+id+'/'+pointer);
  if(word){const w=e.words[keys[1]];assert.equal(w.text,word);assert.equal(Number.isInteger(w.start)?e.prompt.slice(w.start,w.start+word.length):e.prompt,word);}
 }
 const cafe=get('a1-m09-l04','m09-l04-lh2');
 assert.deepEqual(cafe.correct,[0]);assert.equal(cafe.options[1].zh,'在咖啡馆。');
 assert.match(cafe.transcript.join(' '),/ersten Stock, Raum zwölf.*Erdgeschoss ist nur das Café/);
 assert.ok(cafe.audio.normal);
 for(const id of ['d13-m04-l01-review-frage','d13-m05-l01-listen-frage']){
  const card=get('lernweg-tag-13',id);
  assert.equal(card.type,'card');assert.equal(card.help,'Suche eine Zahl oder Menge.');
  assert.equal(card.helpZh,'找出一个数字或数量。');
 }
 assert.equal(get('lernweg-tag-22','d22-m08-l02-review-frage').helpZh,'找出一个数字或数量。');
 assert.equal(get('lernweg-tag-27','d27-m12-l02-review-quiz').words[4].ipa,'ɡəˈʃlɔsən');
});

const docs=Object.fromEntries(['overview','catalog','relations'].map(k=>[k,json('../inhalte/lernen/network-v4/'+k+'.json')]));
const opts={...docs,context:{status:'none'},full:true,fullData:fullNetworkData,stepExpansion:true,stepExpansionRevision:4};
const id='finder-41/a1-d-h1-02',before=['Wohin fährt die Person?','听懂去洗车的路线信息'],next=[before[0],'听出目的地'];
test('P6 full network exposes only the new exact destination title, not the old listening hint',()=>{
 const idx=createV4Index(opts),pilot=createSemanticPilot({index:idx,allowAdditions:true});
 const appeared=(q)=>idx.search(q,{limit:250,pilotLabels:pilot.labels}).some(n=>n.id===id||n.searchEntrances?.some(e=>e.node.id===id));
 const n=idx.get(id);
 assert.deepEqual(fullNetworkData.titleByAccess[id],before);
 assert.deepEqual(n.title,next);assert.equal(n.progressId,id);assert.equal(n.href,'#ueben/'+id);
 assert.ok(appeared(next[0]));assert.ok(appeared(next[1]));assert.equal(appeared(before[1]),false);
 assert.equal(pilot.labels.has(id),false,'no pilot caption may reinsert the listening clue');
 assert.deepEqual(createV4Index({...opts,full:false}).get(id)?.title,[before[0],'学习内容']);
 for(const altered of [{...n,id:'another'}, {...n,kind:'skill'},{...n,setId:'finder-01'},
    {...n,entryId:'another'},{...n,progressId:'wrong'},{...n,href:'#lernweg/'+id}]){
  assert.equal(courseNetworkP6Title(altered,before),before);
 }
 for(const changed of [['Anderer Titel',before[1]],[before[0],'别的标题']])assert.equal(courseNetworkP6Title(n,changed),changed);
 for(const status of ['active','paused']){
  const blocked=createV4Index({...opts,context:{status}});
  assert.equal(blocked.get(id),null);assert.deepEqual(blocked.search(next[1]),[]);
 }
 const task=get('finder-41','a1-d-h1-02');assert.deepEqual(task.correct,[2]);assert.equal(task.prompt,before[0]);
 assert.match(task.transcript.join(' '),/Auto waschen/);
});

test('embedded narrow P6 wording and additional IPA apply without changed model, source or score',()=>{
 const raw=text('../verben/data/verb-levels-v1.json');
 const t=JSON.parse(raw).verbs.scheinen[2].find(x=>x.id==='l2-s04-a');
 const old=JSON.parse(restoreBeforeContentP6(raw,'levels')).verbs.scheinen[2].find(x=>x.id===t.id);
 assert.deepEqual({...t,prompt:old.prompt},old);
 assert.match(t.prompt.de,/Ortsangabe „in Frankfurt“ weg.*Zeitangabe „Am Abend“/);
 assert.match(t.prompt.zh,/去掉地点状语.*时间状语 „Am Abend“/);
 assert.equal(gradeLevelAnswer(t,'Am Abend scheint der Mond.',false,2),'right');
 assert.equal(gradeLevelAnswer(t,'Morgen scheint der Mond.',false,2),'wrong');
 assert.equal(gradeLevelAnswer(t,'Am Abend vielleicht eine andere Fortsetzung.',false,2),'unclear');
 const plus=json('../verben/data/verb-vertiefung-v1.json');
 const example=plus.find(x=>x.verbId==='erlauben').items[0].modelDe;
 assert.match(example,/zusätzliche Pause/);
 assert.equal(exerciseWordDetail('zusätzliche',example).ipa,'ˈtsuːˌzɛtslɪçə');
});
