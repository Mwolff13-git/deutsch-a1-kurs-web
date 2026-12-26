import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {reviewedLearningListeningHint} from '../modules/study/course-listening-hints.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';

const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url)));
const corpus=read('inhalte/lernen/katalog.json').sets.map(set=>[set,read('inhalte/lernen/sets/'+set.file).entries]);
const v12=process.env.P5_FIXTURE?JSON.parse(readFileSync(process.env.P5_FIXTURE)):
 read('tools/inventories/course-qa-overlay-v12.json');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const changed=new Map(v12.files.flatMap(file=>file.entries.map(entry=>[
 file.path.slice(file.path.lastIndexOf('/')+1,-5)+'/'+entry.id,entry.pointers
])));

test('P5 approved corpus edits only 138 zh question leaves; no hint, exam, key, transcript, or audio leaf',()=>{
 assert.deepEqual(v12.counts,{files:23,entries:138,pointers:138});
 assert.equal(changed.size,138);
 let choice=0,listen=0;
 for(const [set,entries] of corpus)for(const entry of entries){
  const affected=changed.get(set.id+'/'+entry.id);
  const hint=reviewedLearningListeningHint(set,entry);
  if(!affected){assert.equal(hint,null,set.id+'/'+entry.id);continue;}
  assert.equal(set.area,'lernweg');
  assert.equal(isExamSet(set),false);
  assert.equal(affected.length,1);
  assert.equal(affected[0].pointer,'/zh');
  assert.equal(digest(entry.zh),affected[0].newValueSha256);
  assert.equal(digest(entry.helpZh),affected[0].oldValueSha256,'original generic hint survives');
  if(entry.type==='listen'){
   listen++;
   assert.equal(hint,entry.helpZh);
  }else{
   assert.equal(entry.type,'choice');
   choice++;
   assert.equal(hint,null,'ordinary choice keeps native help, not listening exception');
  }
 }
 assert.deepEqual([choice,listen],[98,40]);
});

test('P5 listening help needs the exact reviewed set, entry, hint and ordinary listening type',()=>{
 const [set,entries]=corpus.find(([s])=>s.id==='lernweg-tag-08');
 const original=entries.find(e=>e.id==='d08-transfer-audio-quiz');
 assert.equal(reviewedLearningListeningHint(set,original),original.helpZh);
 for(const badEntry of [
  {...original,id:'different-id'},
  {...original,type:'self',listeningSelfCheck:true},
  {...original,help:'do not show unreviewed German help'},
  {...original,helpZh:'do not show unreviewed Chinese help'},
  {...original,zh:original.helpZh},
  {...original,zh:''},
 ])assert.equal(reviewedLearningListeningHint(set,badEntry),null);
 for(const badSet of [{...set,id:'another-set'},{...set,area:'ueben'},null])
  assert.equal(reviewedLearningListeningHint(badSet,original),null);
});

test('P5 retained both accurate original prompts and did not pre-translate a time conversion',()=>{
 const row=(setId,entryId)=>corpus.find(([s])=>s.id===setId)[1].find(e=>e.id===entryId);
 assert.equal(row('lernweg-tag-15','d15-m07-l01-read-quiz').zh,'选出符合原话的陈述。');
 assert.equal(row('lernweg-tag-23','d23-m05-l03-read-quiz').zh,'选出符合原话的陈述。');
 const phrase=row('lernweg-tag-08','d08-m02-l02-read-quiz').zh;
 assert.match(phrase,/Viertel nach acht/);
 assert.doesNotMatch(phrase,/八点一刻|8:15/);
});
