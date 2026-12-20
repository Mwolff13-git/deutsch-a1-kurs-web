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

test('all fourteen topic modules feed the skill paths or the unchanged rail pilot',async()=>{
  const {access,readFile}=await import('node:fs/promises');
  const {skillPaths,loadSkillStep,skillsRoute}=await import('../modules/study/skill-tree-data.js');
  const {pilotSteps}=await import('../modules/study/rail-pilot-data.js');
  const {readPerformance,starRating}=await import('../modules/study/progress.js');
  const root=new URL('../',import.meta.url);
  const read=async path=>JSON.parse(await readFile(new URL(path,root),'utf8'));
  const catalogue=validateCatalogue(await read('inhalte/lernen/katalog.json'));
  const sets=new Map();
  const used=new Set();
  async function load(setId,id){
    const set=catalogue.find(candidate=>candidate.id===setId);
    assert.ok(set,setId);
    used.add(setId);
    if(!sets.has(setId))sets.set(setId,validateSet(await read('inhalte/lernen/sets/'+set.file),set));
    const entry=sets.get(setId).find(candidate=>candidate.id===id);
    assert.ok(entry,setId+'/'+id);
    for(const media of [entry.audio?.normal,entry.audio?.slow].filter(Boolean))await access(new URL(media,root));
    return entry;
  }
  assert.equal(catalogue.filter(set=>set.area==='lernweg').length,28);
  const storage={getItem:()=>JSON.stringify({'lernweg-tag-01/old':'correct','lernweg-tag-01/old2':'attempted'})};
  assert.equal(starRating(readPerformance(storage).get('lernweg-tag-01')).stars,3);
  assert.deepEqual(skillPaths.map(path=>path.id),['grundlagen','menschen','einkaufen','unterwegs','organisation']);
  const identifiers=new Set();
  for(const path of skillPaths){
    assert.ok(path.title.every(Boolean)&&path.description.every(Boolean));
    for(const step of path.steps){
      assert.ok(!identifiers.has(step.id),step.id);
      identifiers.add(step.id);
      assert.match(skillsRoute(path.id,step.id),new RegExp('/'+step.id+'$'));
      const result=await loadSkillStep(step,load);
      if(step.pilot){assert.equal(path.id,'unterwegs');continue;}
      assert.ok(result.entry.prompt&&result.entry.zh,step.id);
      if(!step.source)validateSet({id:path.id,entries:[{id:step.id,...step.entry}]},{id:path.id,count:1});
    }
    const last=path.steps.at(-1);
    if(path.id==='grundlagen')continue;
    assert.equal(last.entry.type,'self');
    assert.equal(last.entry.fields,undefined);
    assert.equal(last.entry.options,undefined);
    assert.equal(last.entry.audio,undefined);
    assert.ok(last.entry.solution&&last.entry.solutionZh&&last.entry.criteria.every(item=>item.de&&item.zh));
    assert.equal(assessForm([{}],['  ']).overall,'incomplete');
    assert.equal(assessForm([{}],['Mustertext']).overall,'reviewed');
  }
  for(const step of pilotSteps){
    if(step.source)await load(...step.source);
    if(step.audioSource)await load(...step.audioSource);
  }
  assert.deepEqual([...used].filter(id=>id.startsWith('module-')).sort(),
    catalogue.filter(set=>set.track==='modul').map(set=>set.id).sort());
  const appointments=skillPaths.at(-1).steps.map(step=>step.id);
  assert.ok(appointments.indexOf('organisation-zusage-schreiben')<appointments.indexOf('organisation-terminstatus'));
  assert.ok(appointments.indexOf('organisation-viertelstunde-lesen')<appointments.indexOf('organisation-termin-hoeren'));
});
