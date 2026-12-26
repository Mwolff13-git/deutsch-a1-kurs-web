import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadCourseVerbMetadata,COURSE_VERBS_PREFIX as prefix} from '../modules/study/course-verb-metadata.js';
import {isCourseVerbProgressKey,readCourseVerbProgress} from '../modules/study/course-verb-progress.js';
import {loadVerbBackupCorpus} from '../modules/study/course-site-backup.js';
import {INSIGHTS_KEY} from '../verben/modules/verb-insights-store.js';
import {createInsightsSchema,localReviewDay} from '../verben/modules/verb-insights-model.js';
import {grammarTopics} from '../verben/modules/v20-grammar-registry.js';
import {LEVELS_KEY} from '../verben/modules/verb-level-store.js';
import {repeatPinKey} from '../verben/modules/verb-repeat-pin.js';
import {GUIDED_KEY,LEGACY_MASTERED_KEY,VERB_ROUND_KEY} from '../verben/modules/verb-passive-progress.js';
import {GRAMMAR_HISTORY_KEY} from '../verben/modules/v18-progress-store.js';
import {MIXED_KEY,blankMixed} from '../verben/modules/v18-mixed.js';

const read=async (url,type)=>{
  const text=await readFile(url,'utf8');return type==='json'?JSON.parse(text):text;
};
const metadata=await loadCourseVerbMetadata(read);
const fixture=(entries={}, failures=[])=>{
  const values=new Map(Object.entries(entries));
  const reads=new Map();
  return {reads,values,getItem(key){
    reads.set(key,(reads.get(key)??0)+1);
    assert.ok(key.startsWith(prefix),'never read standalone or exam slots: '+key);
    if(failures.includes(key))throw Error('unavailable');
    return values.get(key)??null;
  },setItem(){assert.fail('dashboard wrote storage');},removeItem(){assert.fail('dashboard removed storage');}};
};
const json=(k,v)=>[prefix+k,JSON.stringify(v)];
const stash=(...entries)=>fixture(Object.fromEntries(entries));
const historyTime=Date.now()-60_000;
const token=n=>historyTime.toString(36).padStart(10,'0')+'-'+n.toString(16).padStart(24,'0');
const round=(n,lane,id,positions,date=null)=>[token(n),lane,id,positions,date];
const grammar=(n,id,positions)=>round(n,'grammar',id,positions);
const history=(rounds=[],cutoff=null)=>({version:1,cutoff,rounds,schedule:{}});
const stat=best=>({best,latest:best,rounds:1,errors:[],errorSlots:[],picked:Array.from({length:12},(_,i)=>'level-'+i),day:20783});
const readout=(storage,meta=metadata)=>readCourseVerbProgress(storage,meta);

test('fresh existing scope is a genuine zero, never mixes the same-origin standalone',()=>{
  const store=stash([LEGACY_MASTERED_KEY,'{"sein":true}'],[GRAMMAR_HISTORY_KEY,'{"attempts":5,"best":12}']);
  assert.deepEqual(readout(store),{verbs:{learned:0,working:0,review:0,new:152,total:152},
    levels:{1:0,2:0,3:0},baseline:{attempts:0,best:0},practice:{attempted:0,correct:0,total:162,truncated:false}});
  assert.ok([...store.reads.values()].every(n=>n===1),'single synchronous capture per consumed key');
});
test('four status counts partition exactly 152 and use the existing manual-pin precedence',()=>{
  const store=stash(json(LEGACY_MASTERED_KEY,{sein:true,haben:true,gehen:false}),
    json(GUIDED_KEY,{urlVersion:1,status:{fahren:{seen:true},kommen:{passed:true},machen:{attempted:true}},
      review:['kommen','sein']}),
    [prefix+repeatPinKey('sein'),'learned'],[prefix+repeatPinKey('haben'),'review']);
  const {verbs}=readout(store);
  assert.deepEqual(verbs,{learned:1,working:2,review:2,new:147,total:152});
  assert.equal(Object.entries(verbs).filter(([k])=>k!=='total').reduce((n,[,v])=>n+v,0),152);
});
test('level counts are cumulative masteries, not unlocked levels, without legacy migration',()=>{
  const archive=blankMixed();archive.normalScored=['fahren','lernen'];archive.scores={fahren:{correct:10,total:11},lernen:{correct:9,total:11}};
  const evidence=history([round(1,'verb','haben',
    Array.from({length:6},(_,i)=>[i,metadata.exercises.get('haben').rounds[i].person,true]),localReviewDay()),
    round(2,'verb','machen',[[0,metadata.exercises.get('machen').rounds[0].person,true]])]);
  const store=stash(json(GUIDED_KEY,{urlVersion:1,performance:{sein:6,gehen:5,trinken:{correct:11,total:11}}}),
    json(MIXED_KEY,archive),json(INSIGHTS_KEY,evidence),
    json(LEVELS_KEY,{version:1,verbs:{'sein':{l1:true,2:stat(10)},'kommen':{l1:true,2:stat(11),3:stat(10)},'sehen':{l1:true,2:stat(12),3:stat(11)}}}));
  const before=[...store.values];
  assert.deepEqual(readout(store).levels,{1:6,2:2,3:1});
  assert.deepEqual([...store.values],before,'read never persists evidence');
});
test('grammar registry resolves canonical IDs across sections, counting only distinct objective correct first answers',()=>{
  const schema=createInsightsSchema({grammarTopics});
  const entries=[...schema.grammar.values()];
  const counts={};
  entries.forEach(({entry})=>entry.drills.forEach(drill=>{counts[drill.kind]=(counts[drill.kind]??0)+1;}));
  assert.deepEqual(counts,{choose:134,order:28,write:32});
  const withSection=entries.find(({entry,topicId})=>entry.id!==topicId&&entry.drills.some(d=>d.kind==='order')).entry;
  const index=withSection.drills.findIndex(d=>d.kind==='order');
  const withWrite=entries.find(({entry})=>entry.drills.some(d=>d.kind==='write')).entry;
  const writeIndex=withWrite.drills.findIndex(d=>d.kind==='write');
  const store=stash(json(GRAMMAR_HISTORY_KEY,{attempts:3,best:9}),json(INSIGHTS_KEY,history([
    grammar(1,'aussage',[[0,0,true]]),grammar(2,'aussage',[[0,0,false]]),
    grammar(3,withSection.id,[[index,0,false]]),grammar(4,withSection.id,[[index,0,true]]),
    grammar(5,withWrite.id,[[writeIndex,0,true]]),grammar(6,'aussage',[[1,0,false]]),
    grammar(7,'aussage',[[0,0,true]]),grammar(8,withSection.id,[[index,0,true]])
  ],token(0))));
  const result=readout(store);
  assert.deepEqual(result.baseline,{attempts:3,best:9});
  assert.deepEqual(result.practice,{correct:2,attempted:3,total:162,truncated:true});
});
test('complete canonical coverage is exactly 162, not a count of attempts or classic round results',()=>{
  const entries=[...createInsightsSchema({grammarTopics}).grammar.values()];
  const ids=new Set(entries.flatMap(({entry})=>entry.drills.filter(d=>['choose','order'].includes(d.kind)).map(d=>d.id)));
  assert.equal(ids.size,162);
  const rows=entries.map(({entry},i)=>grammar(i+1,entry.id,entry.drills.map((_,pos)=>[pos,0,true])));
  const repeated=rows.map((row,i)=>grammar(i+1+rows.length,row[2],row[3]));
  const captured=stash(json(INSIGHTS_KEY,history([...rows,...repeated])),json(GRAMMAR_HISTORY_KEY,{attempts:9,best:12}));
  assert.deepEqual(readout(captured).practice,{attempted:162,correct:162,total:162,truncated:false});
  const classics=stash(json(GRAMMAR_HISTORY_KEY,{attempts:9,best:12}));
  assert.deepEqual(readout(classics).practice,{attempted:0,correct:0,total:162,truncated:false});
});
test('prior cutoff with no retained objectives cannot imply no study; corrupt insights, invalid history and metadata are isolated',()=>{
  const empty=stash(json(INSIGHTS_KEY,history([],token(0))));
  assert.deepEqual(readout(empty).practice,{correct:0,attempted:0,total:162,truncated:true});
  const bad=stash(json(INSIGHTS_KEY,history([grammar(1,'aussage',[[127,0,true]])])),
    json(GRAMMAR_HISTORY_KEY,{attempts:0,best:1}),json(LEVELS_KEY,{version:1,verbs:{sein:{l1:true,2:stat(11)}}}));
  assert.deepEqual(readout(bad),{verbs:{learned:0,working:0,review:0,new:152,total:152},
    levels:{1:null,2:1,3:0},baseline:null,practice:null});
  assert.deepEqual(readCourseVerbProgress(stash(json(GRAMMAR_HISTORY_KEY,{attempts:1,best:0})),null),
    {verbs:null,levels:null,baseline:{attempts:1,best:0},practice:null});
});
test('invalid ordinary, legacy, pin and level slots and getter failures never turn into false zero',()=>{
  for(const entry of [json(GUIDED_KEY,{urlVersion:2}),json(VERB_ROUND_KEY,{id:'sein'}),json(LEGACY_MASTERED_KEY,{sein:1}),
    json(LEGACY_MASTERED_KEY,null),[prefix+repeatPinKey('sein'),'bad']]){
    const result=readout(stash(entry));
    assert.equal(result.verbs,null);assert.deepEqual(result.levels,{1:null,2:0,3:0});
    assert.deepEqual(result.baseline,{attempts:0,best:0});assert.equal(result.practice.correct,0);
  }
  const badLevel=readout(stash(json(LEVELS_KEY,{version:2})));
  assert.equal(badLevel.verbs.total,152);assert.equal(badLevel.levels,null);
  assert.deepEqual(readout({getItem(){throw Error('blocked');}}),{verbs:null,levels:null,baseline:null,practice:null});
  const fail=readout(fixture({},[prefix+GRAMMAR_HISTORY_KEY]));
  assert.equal(fail.baseline,null);assert.equal(fail.verbs.total,152);
});
test('scoped event keys include all inputs and clear, excluding standalone, unrelated or exam keys',()=>{
  for(const k of [null,prefix+GUIDED_KEY,prefix+VERB_ROUND_KEY,prefix+INSIGHTS_KEY,prefix+LEVELS_KEY,prefix+GRAMMAR_HISTORY_KEY,
    prefix+LEGACY_MASTERED_KEY,prefix+repeatPinKey('sein'),prefix+'a1-verben-navigation-epoch-v16',prefix+MIXED_KEY])
    assert.equal(isCourseVerbProgressKey(k),true,String(k));
  for(const k of [GUIDED_KEY,prefix+'a1-verben-errors-v3','de-a1.exam-attempts.v1',repeatPinKey('sein'),'',undefined])
    assert.equal(isCourseVerbProgressKey(k),false,String(k));
});
test('metadata and whole backup share the exact candidate release catalogue; only backup requests level bank',async()=>{
  const targets=[];
  const loader=(url,type)=>{targets.push(url.pathname);return read(url,type);};
  const data=await loadCourseVerbMetadata(loader);
  assert.equal(targets.length,8);assert.ok(targets.every(url=>!url.includes('verb-levels')));
  assert.equal(data.getLevelBank,undefined);
  assert.deepEqual(data.verbs.map(v=>v.id),metadata.verbs.map(v=>v.id));
  await assert.rejects(loadCourseVerbMetadata(async(url,type)=>{
    const value=await read(url,type);
    if(url.pathname.endsWith('catalog-index.json'))value.verbs.pop();
    return value;
  }),/Unvollständiger Verbkatalog/);
  const full=await loadVerbBackupCorpus(loader);
  assert.equal(full.getLevelBank().size,152);
  assert.equal(targets.filter(url=>url.endsWith('verb-levels-v1.json')).length,1);
});
