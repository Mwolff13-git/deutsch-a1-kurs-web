import test from 'node:test';
import assert from 'node:assert/strict';
import {assessForm,validateCatalogue,validateSet,checkAnswer,findSets} from '../modules/study/model.js';
import {assetURL} from '../modules/study/assets.js';
import {getProgress,saveProgress} from '../modules/study/progress.js';
const choice={id:'a',type:'listen',prompt:'Höre zu.',options:[{text:'ja'},{text:'nein'}],correct:[1]};
test('rejects unknown exercise types, duplicate IDs and incorrect answer indexes',()=>{
 const set={id:'l1',count:2};
 for(const entries of [[choice,choice],[choice,{...choice,id:'b',type:'recording'}],[choice,{...choice,id:'b',correct:[2]}]])assert.throws(()=>validateSet({id:set.id,entries},set));
 assert.equal(validateSet({id:'l1',entries:[choice]},{id:'l1',count:1}).length,1);
});
test('catalogue preserves module split and supports DE/ZH search',()=>{
 const set={id:'g1',area:'ueben',title:'Äpfel',zh:'苹果',file:'g1.json',count:2};
 const sets=validateCatalogue({schemaVersion:1,sets:[set]});
 assert.deepEqual(findSets(sets,'ueben','苹果'),[set]);
 assert.deepEqual(findSets(sets,'ueben','ÄPFEL'),[set]);
 assert.deepEqual(findSets(sets,'lernweg','äpfel'),[]);
 assert.throws(()=>validateCatalogue({schemaVersion:1,sets:[{...set,file:'../other.json'}]}));
});
test('answers support exact alternatives and sequence with duplicate displayed tokens',()=>{
 assert.equal(checkAnswer(choice,1),true);assert.equal(checkAnswer(choice,0),false);
 const e={type:'text',answers:['Wie geht’s?','Wie geht es?']};
 assert.equal(checkAnswer(e,' WIE  geht es? '),true);
 assert.equal(checkAnswer(e,'Wie gehen es?'),false);
 assert.equal(checkAnswer({type:'order',correct:[0,1,2],options:[{text:'ja'},{text:'nein'},{text:'ja'}]},[2,1,0]),true);
});
test('local media remains inside the web folder and cannot load remote/private paths',()=>{
 for(const p of ['https://example.org/x.wav','medien/lernen/../a.wav','medien/lernen/%2e%2e/a.wav','medien/uhr/a.wav','medien/lernen/a.zip','medien/lernen/a.wav?q=1']) assert.equal(assetURL(p),null,p);
 assert.match(assetURL('medien/lernen/a.wav'),/medien\/lernen\/a.wav$/);
});
test('storage progress does not touch the Uhr key and denial is nonfatal',()=>{
 const data=new Map([['deutsch-a1-web.clock.v1','unchanged']]);const store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 saveProgress(store,'l1','c1','learned');assert.equal(getProgress(store,'l1','c1'),'learned');assert.equal(getProgress(store,'l2','c1'),null);
 assert.equal(data.get('deutsch-a1-web.clock.v1'),'unchanged');assert.doesNotThrow(()=>saveProgress({getItem(){throw Error();}},'l1','c1','learned'));
});

test('form: blank inputs cannot complete, accepted spellings normalize, open answers are never graded',()=>{
 const form=[{answers:['Nela']},{answers:['März','Maerz']},{answers:['drei','3']}];
 assert.deepEqual(assessForm(form,['','','']),{state:['blank','blank','blank'],overall:'incomplete'});
 assert.deepEqual(assessForm(form,[' NELA ','Ma\u0308rz',' 3 ']),{state:['correct','correct','correct'],overall:'correct'});
 assert.deepEqual(assessForm(form,['Nela','Marz','4']),{state:['correct','incorrect','incorrect'],overall:'attempted'});
 assert.deepEqual(assessForm([form[0],{}],['Nela','Ein eigener Text.']),{state:['correct','open'],overall:'reviewed'});
 assert.equal(assessForm([{}],['   ']).overall,'incomplete');
});
test('writing goals require exactly three bilingual instructions',()=>{
 const entry={id:'x',type:'self',prompt:'Schreiben',goals:[{de:'Ort',zh:'地点'},{de:'Zeit',zh:'时间'},{de:'Bitte',zh:'请求'}]};
 assert.equal(validateSet({id:'s',entries:[entry]},{id:'s',count:1})[0],entry);
 assert.throws(()=>validateSet({id:'s',entries:[{...entry,goals:entry.goals.slice(0,2)}]},{id:'s',count:1}),/Invalid writing goals/);
});

test('only feedback for the chosen option appears, and no untargeted right-answer giveaway',async()=>{
  const {answerFeedback}=await import('../modules/study/model.js');
  const right={de:'Die Zeit bleibt gleich.',zh:'时间不变。'};
  const wrong={de:'Sieh auf die Raumangabe.',zh:'请看教室的信息。'};
  const e={feedback:right,options:[{text:'Richtig',feedback:wrong},{text:'Falsch'},{text:'Übergehen'}]};
  assert.deepEqual(answerFeedback(e,false,0),wrong);
  assert.equal(answerFeedback(e,false,2),null);
  assert.deepEqual(answerFeedback(e,true,1),right);
  assert.equal(answerFeedback({options:[{feedback:'Ein passender Hinweis.'}]},false,0),'Ein passender Hinweis.');
});
test('R2 has eight personal notes, signs and paired-ad exercises with reviewed bilingual hints',async()=>{
  const {readFile}=await import('node:fs/promises');
  const data=JSON.parse(await readFile(new URL('../inhalte/lernen/sets/goethe-a1-lesen-alltag.json',import.meta.url),'utf8'));
  assert.deepEqual(data.entries.map(e=>e.correct[0]),[1,0,1,0,1,0,1,0]);
  for(const [i,e] of data.entries.entries()){
    assert.match(e.zh,/读|选择/);
    assert.ok(e.passage&&e.feedback.de&&e.feedback.zh);
    assert.ok(e.options[1-e.correct[0]].feedback.de&&e.options[1-e.correct[0]].feedback.zh);
    assert.equal(e.passageZh,undefined);
    if(i>=5)assert.match(e.passage,/^A · [\s\S]+\n\nB · /);
  }
});

test('rail pilot reuses existing entries and reserves its final audio for ungraded writing',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {pilotId,pilotSteps,loadPilotStep}=await import('../modules/study/rail-pilot-data.js');
  const data=validateCatalogue(JSON.parse(await readFile(new URL('../inhalte/lernen/katalog.json',import.meta.url),'utf8')));
  const entries=new Map();
  async function findEntry(setId,entryId){
    const set=data.find(candidate=>candidate.id===setId);
    assert.ok(set,setId);
    if(!entries.has(setId)){
      const url=new URL('../inhalte/lernen/sets/'+set.file,import.meta.url);
      entries.set(setId,validateSet(JSON.parse(await readFile(url,'utf8')),set));
    }
    const entry=entries.get(setId).find(candidate=>candidate.id===entryId);
    assert.ok(entry,entryId);
    return entry;
  }
  assert.ok(!data.some(set=>set.id===pilotId));
  assert.equal(new Set(pilotSteps.map(step=>step.id)).size,pilotSteps.length);
  const steps=await Promise.all(pilotSteps.map(step=>loadPilotStep(step.id,findEntry)));
  const final=steps.at(-1);
  assert.equal(final.entry.type,'self');
  assert.equal(final.entry.options,undefined);
  assert.deepEqual(assessForm(final.entry.fields??[{}],['Mein Entwurf.']).overall,'reviewed');
  assert.match(assetURL(final.audio.normal),/\.wav$/);
  for(const step of steps.slice(0,-1)){
    assert.ok(!step.audioSource);
    assert.notEqual(step.entry.audio?.normal,final.audio.normal);
    assert.notEqual(step.entry.audio?.slow,final.audio.normal);
  }
});
