import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadCourseVerbMetadata} from '../modules/study/course-verb-metadata.js';
import {readCourseVerbProgress} from '../modules/study/course-verb-progress.js';
import {captureVerbResume,findVerbResume,loadVerbResumeAssets,sameVerbResume,selectVerbResumes,snapshotVerbResume,verbResumeHref} from '../verben/modules/verb-resume-model.js';
import {hasCourseResume,resolveCourseEntry,resolveCourseResume} from '../verben/modules/course-entry.js';
import {GUIDED_KEY,VERB_ROUND_KEY,VERB_NAVIGATION_EPOCH_KEY,passiveStorageSnapshot} from '../verben/modules/verb-passive-progress.js';
import {MIXED_KEY,blankMixed} from '../verben/modules/v18-mixed.js';
import {LEVELS_KEY} from '../verben/modules/verb-level-store.js';
import {createLevelBank,pickLevelRows} from '../verben/modules/verb-level-model.js';
import {firstRound} from '../verben/modules/v16-round-model.js';
import {firstPracticeRound,practicePrompt,answerPracticeRound,advancePracticeRound,settleElevenRound} from '../verben/modules/verb-eleven-round.js';

const read=async(url,type)=>{const text=await readFile(url,'utf8');return type==='json'?JSON.parse(text):text;};
const meta=await loadCourseVerbMetadata(read);
const ids=meta.verbs.map(v=>v.id),byId=new Map(meta.verbs.map(v=>[v.id,v]));
const verb='fahren',mixVerb='gehen',levelVerb='lesen';
const guided=(round,kind='task')=>({[GUIDED_KEY]:{urlVersion:1,cursor:{kind,id:round.id}},[VERB_ROUND_KEY]:round});
const mixed=round=>({[MIXED_KEY]:{...blankMixed(),turn:1,cursor:{kind:'task',id:round.id},round,recent:[round.id],visited:[round.id]}});
function store(data,failed){
  const slots=new Map(Object.entries(data).map(([key,v])=>[key,JSON.stringify(v)]));
  return {getItem:key=>{if(key===failed)throw Error('denied');return slots.get(key)??null;},
    setItem(){assert.fail('Resume must not save');},removeItem(){assert.fail('Resume must not remove');}};
}
const cap=(data,failed)=>captureVerbResume(snapshotVerbResume(store(data,failed)),meta);
const sample=cap(guided(firstPracticeRound(verb,{seed:19})));
const {plus}=await loadVerbResumeAssets(sample,meta,read);
const bank=await read(new URL('../verben/data/verb-levels-v1.json',import.meta.url),'json').then(x=>createLevelBank(x,ids));
const openLevel=(id=levelVerb,level=2,over={})=>({id,level,token:'0000000000-0123456789abcdef01234567',
  picked:pickLevelRows(bank.get(id)[level]),results:[],i:0,feedback:false,objective:false,day:20813,...over});
const withLevel=(active,unlock={l1:true})=>({[LEVELS_KEY]:{version:1,verbs:{[active.id]:unlock},active}});
const descriptor=(mode,id,answered,total,level)=>({mode,id,...(level?{level}:{}),answered,total});
function answer(r,ok=true,advance=true){
  const item=practicePrompt(r,byId.get(r.id),meta.exercises.get(r.id),plus.get(r.id));
  const choice=item.options?(ok?item.options.findIndex(x=>x.toLowerCase()===item.answer.toLowerCase()):
    item.options.findIndex(x=>x.toLowerCase()!==item.answer.toLowerCase())):
    (ok?item.order.indexOf(item.key):item.order.findIndex(x=>x!==item.key));
  assert.ok(answerPracticeRound(r,item,choice));
  if(advance)assert.ok(advancePracticeRound(r,item));
}

test('guided zero, four initial answers, feedback and exact retry count',()=>{
  const r=firstPracticeRound(verb,{seed:19});
  const check=(n,kind='task')=>assert.deepEqual(selectVerbResumes(cap(guided(r,kind)),{plus}),[descriptor('guided',verb,n,11)]);
  check(0);
  for(let i=0;i<4;i++)answer(r,i>0);
  answer(r,true,false);
  check(4,'feedback');
  assert.ok(advancePracticeRound(r,practicePrompt(r,byId.get(r.id),meta.exercises.get(r.id),plus.get(r.id))));
  for(let i=5;i<11;i++)answer(r);
  check(11,'review');
  answer(r,true,false);check(11,'reviewFeedback');
  assert.ok(advancePracticeRound(r,practicePrompt(r,byId.get(r.id),meta.exercises.get(r.id),plus.get(r.id))));
  settleElevenRound(r,()=>{});
  assert.deepEqual(selectVerbResumes(cap(guided(r)),{plus}),[]);
});

test('existing six-item round, with accurate ungraded retry',()=>{
  const legacy=firstRound(verb,7);
  for(let i=0;i<6;i++)answer(legacy,i!==0);
  assert.deepEqual(selectVerbResumes(cap(guided(legacy))),[descriptor('guided',verb,6,6)]);
  answer(legacy);
  assert.deepEqual(selectVerbResumes(cap(guided(legacy))),[]);
});

test('ordinary empty, missing, foreign, malformed, passive cards and archive-only snapshots fail closed',()=>{
  const r=firstPracticeRound(verb,{seed:19});
  for(const data of [{},guided(r,'card'),guided(r,'feedback'),guided(r,'reviewFeedback'),{[GUIDED_KEY]:{urlVersion:1,cursor:{kind:'task',id:verb}}},
    {...guided(r),[VERB_ROUND_KEY]:{...r,id:'haben'}},guided({...r,id:'nicht-katalogisiert'}),
    guided(firstPracticeRound(verb,{seed:19,cardPending:true}),'review'),
    {...guided(r),[VERB_NAVIGATION_EPOCH_KEY]:'7'},{...guided(r),[VERB_NAVIGATION_EPOCH_KEY]:-1},
    guided({...r,feedback:{choice:'[erfunden]',ok:true}}),
    guided({...r,plus:{...r.plus,choice:9}})]){
    assert.deepEqual(selectVerbResumes(cap(data),{plus}),[]);
  }
  for(const key of [GUIDED_KEY,VERB_ROUND_KEY,MIXED_KEY,VERB_NAVIGATION_EPOCH_KEY])
    assert.deepEqual(selectVerbResumes(cap(guided(r),key),{plus}),[]);
});

test('shared cache preserves original bytes for progress and resume, standalone namespace is ignored',()=>{
  const r=firstPracticeRound(verb,{seed:19});
  const key='a1-kurs:verben:';
  const payload={...guided(firstPracticeRound('sein')),
    ...Object.fromEntries(Object.entries(guided(r)).map(([k,v])=>[key+k,v]))};
  const base=store(payload), calls=new Map();
  const shared=passiveStorageSnapshot({getItem:k=>{calls.set(k,(calls.get(k)??0)+1);return base.getItem(k);}});
  readCourseVerbProgress(shared,meta);
  const state=captureVerbResume({getItem:k=>shared.getItem(key+k)},meta);
  assert.deepEqual(selectVerbResumes(state,{plus}),[descriptor('guided',verb,0,11)]);
  assert.ok([...calls.values()].every(v=>v===1));
});

test('three concurrent modes survive independently, level 12 final feedback is still open',()=>{
  const a=openLevel(levelVerb,2,{i:11,results:Array(12).fill(1),feedback:true});
  const m=firstPracticeRound(mixVerb,{seed:21});answer(m);
  const state=cap({...guided(firstPracticeRound(verb,{seed:19})),...mixed(m),...withLevel(a),[VERB_NAVIGATION_EPOCH_KEY]:2});
  assert.deepEqual(selectVerbResumes(state,{plus,levelBank:bank}),[
    descriptor('guided',verb,0,11),descriptor('mixed',mixVerb,1,11),descriptor('level',levelVerb,12,12,2)]);
  assert.deepEqual(selectVerbResumes(state,{plus}),[
    descriptor('guided',verb,0,11),descriptor('mixed',mixVerb,1,11)]);
  const level=findVerbResume(state,{mode:'level',id:levelVerb,level:2},{levelBank:bank});
  assert.equal(level.round.token,a.token);
  assert.ok(!JSON.stringify(selectVerbResumes(state,{plus,levelBank:bank})).includes(a.token));
});

test('locked L3, level corruption, mismatched bank slots and nonexistent objective fail',()=>{
  const a=openLevel();
  const swapped=[...a.picked];[swapped[0],swapped[1]]=[swapped[1],swapped[0]];
  for(const data of [withLevel({...a,picked:swapped}),withLevel({...a,objective:true}),withLevel(openLevel(levelVerb,3)),withLevel(a,{l1:false})]){
    assert.deepEqual(selectVerbResumes(cap(data),{levelBank:bank}),[]);
  }
  const stat={best:11,latest:11,rounds:1,picked:a.picked,errors:[],errorSlots:[],day:a.day};
  const state=cap(withLevel(openLevel(levelVerb,3),{l1:true,2:stat}));
  assert.deepEqual(selectVerbResumes(state,{levelBank:bank}),[descriptor('level',levelVerb,0,12,3)]);
  assert.deepEqual(selectVerbResumes(cap(withLevel(a),LEVELS_KEY),{levelBank:bank}),[]);
});

test('load level catalogue only when state is actually open and fail closed on unavailable data',async()=>{
  const calls=[];
  const track=(url,type)=>{calls.push(url.pathname.split('/').at(-1));return read(url,type);};
  await loadVerbResumeAssets(cap({[LEVELS_KEY]:{version:1,verbs:{[levelVerb]:{l1:true}}}}),meta,track);
  await loadVerbResumeAssets(cap(withLevel(openLevel(levelVerb,3))),meta,track);
  assert.deepEqual(calls,[]);
  const active=cap({...guided(firstPracticeRound(verb,{seed:19})),...withLevel(openLevel())});
  const assets=await loadVerbResumeAssets(active,meta,track);
  assert.deepEqual(calls.sort(),['verb-levels-v1.json','verb-vertiefung-v1.json']);
  assert.equal(selectVerbResumes(active,assets).length,2);
  assert.deepEqual(selectVerbResumes(active,await loadVerbResumeAssets(active,meta,()=>{throw Error('busy');})),[]);
});

test('detect round replacement, close, same-mode changed task and epoch between reads',()=>{
  const r=firstPracticeRound(verb,{seed:19}),request={mode:'guided',id:verb};
  const before=cap(guided(r));
  assert.ok(sameVerbResume(before,cap(guided(r)),request));
  assert.equal(sameVerbResume(before,cap({...guided(r),[VERB_NAVIGATION_EPOCH_KEY]:1}),request),false);
  assert.equal(sameVerbResume(before,cap(guided(firstPracticeRound(verb,{seed:20}))),request),false);
  assert.equal(sameVerbResume(before,cap({}),request),false);
  answer(r);assert.equal(sameVerbResume(before,cap(guided(r)),request),false);
});

test('strict course-only link parser accepts one known mode and public identifier',()=>{
  for(const config of [descriptor('guided',verb,0,11),descriptor('mixed',mixVerb,4,11),descriptor('level',levelVerb,2,12,2)]){
    const href=verbResumeHref(config),query=new URL(href,'https://example.invalid/course/').search;
    assert.ok(hasCourseResume(query));
    const {mode,id,level}=config;
    assert.deepEqual(resolveCourseResume(query,byId),{mode,id,...(level?{level}:{})});
  }
  for(const query of [
    '?fortsetzen=guided&resume-verb=fahren&verb=fahren','?fortsetzen=guided&fortsetzen=mixed&resume-verb=fahren',
    '?fortsetzen=guided&resume-verb=fahren&resume-level=2','?fortsetzen=level&resume-verb=fahren',
    '?fortsetzen=level&resume-verb=fahren&resume-level=02','?fortsetzen=no&resume-verb=fahren',
    '?fortsetzen=mixed&resume-verb=fahren&token=leak','?fortsetzen=mixed&resume-verb=foreign',
    '?fortsetzen=mixed&resume-verb=fahren&resume-verb=fahren','?resume-verb=fahren'])
    assert.equal(resolveCourseResume(query,byId),null,query);
  assert.equal(hasCourseResume('?verb=fahren'),false);
  assert.deepEqual(resolveCourseEntry('?verb=fahren',byId,new Map()),{type:'verb',id:verb});
});
