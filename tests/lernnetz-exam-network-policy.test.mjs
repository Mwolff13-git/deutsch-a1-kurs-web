import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {isExamSet,isExamCourseRoute,canUseNetwork,canOpenNetworkTarget,canShowNetworkConnection,canDisplayNetwork,canDisplayNetworkTarget} from '../modules/study/exam-network-policy.js';
import {searchCourse} from '../modules/study/skill-network-workflow.js';
import {clearExamAttempts, createExamAttempts, examSetFingerprint, examStateKey} from '../modules/study/exam-attempts.js';
import {completedExam} from '../modules/study/exam-network-policy.js';
import {examReviewLinks, examReviewRoute} from '../modules/study/exam-reviews.js';
import {entryLinks} from '../modules/study/skill-network-entry-links.js';

const read=async file=>JSON.parse(await fs.readFile(new URL('../inhalte/lernen/'+file,import.meta.url),'utf8'));
const {sets}=await read('katalog.json');
const rows=await read('lernnetz-suche.json');
const examSets=sets.filter(set=>set.track==='pruefung');
const practice={id:'finder-41',track:'extra'};

test('collection, exact entry, course route, search result and referenced source use the same policy',()=>{
  assert.equal(examSets.length,7);
  assert.ok(canOpenNetworkTarget(practice));
  assert.ok(canOpenNetworkTarget('./#ueben/finder-41/example'));
  assert.equal(isExamSet(practice),false);
  assert.equal(isExamCourseRoute('#ueben/%broken'),false);
  for(const set of examSets){
    const route='./#ueben/'+set.id+'/example';
    const key=JSON.stringify([set.id,'example']);
    assert.ok(isExamSet(set));
    assert.ok(isExamCourseRoute(route));
    assert.equal(canUseNetwork({href:route}),false);
    for(const target of [set,set.id,key,route,{id:key},{id:'other',set:set},
      {id:'other',href:route},{id:'other',path:['allgemein','exam-1',set.id]},
      {id:'step',step:{source:[set.id,'example']}},{id:'step',step:{audioSource:[set.id,'example']}}]){
      assert.equal(canOpenNetworkTarget(target),false,JSON.stringify(target));
    }
  }
});

test('unknown or invented completion provides no release and active or paused state blocks ordinary help',()=>{
  const ordinary={source:'finder-41',target:'finder-02'};
  assert.ok(canUseNetwork());
  assert.ok(canShowNetworkConnection(ordinary));
  for(const status of [undefined,'completed','review','aborted']){
    assert.equal(canShowNetworkConnection({...ordinary,review:true},{status,href:'#nachbereitung'}),false);
    assert.equal(canShowNetworkConnection({...ordinary,target:[examSets[0].id,'example']},{status}),false);
  }
  for(const status of ['active','paused']){
    assert.equal(canUseNetwork({status}),false);
    assert.equal(canOpenNetworkTarget(practice,{status}),false);
    assert.equal(canShowNetworkConnection(ordinary,{status}),false);
  }
});

test('exam exercises are absent from the shipped index and a stale index cannot restore them',()=>{
  const hidden=new Set(examSets.map(set=>set.id));
  assert.ok(rows.every(row=>!hidden.has(JSON.parse(row.id)[0])&&canOpenNetworkTarget(row)));
  assert.ok(rows.some(row=>JSON.parse(row.id)[0]===practice.id));
  const outdated=[{
    id:JSON.stringify([examSets[0].id,'example']),title:['Prüfungsfrage','考试题'],context:[],
    path:['allgemein','exam-1',examSets[0].id]
  }];
  assert.deepEqual(searchCourse(outdated,'Prüfungsfrage'),{count:0,items:[]});
});

function testStorage() {
  const entries = new Map();
  return {getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key)};
}

const fingerprint = 'f'.repeat(64);
const coordinate = async operation => operation();

test('attempt state is shared by separate tabs and rejected on stale actions', async()=>{
  const storage=testStorage();
  const first=createExamAttempts({storage,coordinate}), second=createExamAttempts({storage,coordinate});
  const set=examSets[0].id;
  assert.ok((await first.start(set,['one','two'],fingerprint)).ok);
  const stale=second.snapshot().current;
  assert.equal(stale.status,'active');
  assert.equal((await second.start(examSets[1].id,['one'],fingerprint)).ok,false);
  assert.equal((await first.finish(stale)).ok,false);
  assert.ok((await first.answer(stale,'one',0)).ok);
  assert.equal((await second.pause(stale)).ok,false);
  assert.ok((await second.pause(second.snapshot().current)).ok);
  assert.equal(first.snapshot().current.status,'paused');
  assert.equal(first.snapshot().current.answers.one,0);
  assert.equal(canOpenNetworkTarget(practice,{storage,href:'#lernweg'}),false);
  assert.equal(completedExam(set,storage),null);
  assert.ok((await first.resume(first.snapshot().current)).ok);
  assert.ok((await second.abort(second.snapshot().current)).ok);
  assert.equal(first.snapshot().current,null);
  assert.equal(completedExam(set,storage),null);
  assert.ok(canOpenNetworkTarget(practice,{storage,href:'#lernweg'}));
  storage.setItem(examStateKey,'{');
  assert.equal(first.snapshot().reason,'damaged');
  assert.equal((await first.start(set,['one'],fingerprint)).ok,false);
  assert.equal(completedExam(set,storage),null);
  assert.ok((await first.recover(first.snapshot())).ok);
  assert.ok((await first.start(set,['one'],fingerprint)).ok);
  assert.equal((await first.recover(first.snapshot())).ok,false);
  assert.ok((await clearExamAttempts({storage,coordinate})).ok);
  assert.equal(second.snapshot().current,null);
});

test('all five marked pairs open verified review routes only after the relevant sets are submitted', async()=>{
  const storage=testStorage();
  const store=createExamAttempts({storage,coordinate});
  const reviewLinks=entryLinks.filter(([, , , , review])=>review);
  assert.equal(reviewLinks.length,5);
  for(const [a,b] of reviewLinks){
    assert.deepEqual(examReviewLinks(...a,storage),[]);
    assert.deepEqual(examReviewLinks(...b,storage),[]);
  }
  for(const set of examSets){
    const {entries}=await read('sets/'+set.file);
    assert.ok((await store.start(set.id,entries.map(entry=>entry.id),await examSetFingerprint(entries))).ok);
    for(const [index,entry] of entries.entries()){
      if(index)assert.ok((await store.go(store.snapshot().current,index)).ok);
      const answer=entry.options?0:entry.fields?entry.fields.map(()=> 'Testantwort'):['Testantwort'];
      assert.ok((await store.answer(store.snapshot().current,entry.id,answer)).ok);
    }
    assert.ok((await store.finish(store.snapshot().current,()=>Object.fromEntries(entries.map(entry=>[entry.id,'reviewed'])))).ok);
    assert.equal(completedExam(set.id,storage).status,'completed');
    assert.equal(completedExam(set.id,storage).answers,undefined);
    assert.ok(!storage.getItem(examStateKey).includes('Testantwort'));
  }
  for(const [a,b,de,zh] of reviewLinks){
    for(const [source,target] of [[a,b],[b,a]]){
      const href=isExamSet(target[0])?examReviewRoute(...target):'#ueben/'+target.join('/');
      assert.ok(examReviewLinks(...source,storage).some(link=>link.href===href&&link.title.join('/')===de+'/'+zh));
    }
  }
  const [a,b]=reviewLinks[0];
  assert.ok((await store.start(examSets[0].id,['one'],fingerprint)).ok);
  assert.deepEqual(examReviewLinks(...a,storage),[]);
  assert.deepEqual(examReviewLinks(...b,storage),[]);
});

test('content edits with unchanged stable IDs invalidate the saved fingerprint', async()=>{
  const original=[{id:'same',options:[{text:'A'},{text:'B'}],correct:[1]}];
  const reordered=[{...original[0],options:[...original[0].options].reverse(),correct:[0]}];
  assert.notEqual(await examSetFingerprint(original),await examSetFingerprint(reordered));
});


test('A03 display and action checks follow the live attempt and honor the hidden-page shield',async()=>{
  const storage=testStorage(), context={storage,href:'#lernweg'}, store=createExamAttempts({storage,coordinate});
  const oldDocument=globalThis.document;
  let shield=false;
  globalThis.document={body:{hasAttribute:key=>key==='data-exam-blocked'&&shield}};
  try{
    assert.ok(canDisplayNetwork(context));
    assert.ok(canDisplayNetworkTarget(practice,context));
    shield=true;
    assert.equal(canDisplayNetwork(context),false);
    assert.equal(canDisplayNetworkTarget(practice,context),false);
    shield=false;
    const plan=[practice,{id:'forbidden',href:'#ueben/'+examSets[0].id+'/example'}];
    const loaded=Promise.resolve(plan);
    assert.ok((await store.start(examSets[0].id,['one'],fingerprint)).ok);
    for(const status of ['active','paused']){
      assert.equal(store.snapshot().current.status,status);
      assert.deepEqual((await loaded).filter(row=>canDisplayNetworkTarget(row,context)),[]);
      assert.ok(!canDisplayNetworkTarget(practice,context));
      if(status==='active')assert.ok((await store.pause(store.snapshot().current)).ok);
    }
    assert.ok((await store.abort(store.snapshot().current)).ok);
    assert.deepEqual((await loaded).filter(row=>canDisplayNetworkTarget(row,context)),[practice]);
  }finally{if(oldDocument===undefined)delete globalThis.document;else globalThis.document=oldDocument;}
});
