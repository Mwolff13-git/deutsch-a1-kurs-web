
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,mkdirSync,cpSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {assessForm,checkAnswer} from '../modules/study/model.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
import {describeRepairDelta,proposeRepairOverlay,repairBaseCorpus,historicalCorpus,verifyCourseQaOverlay,REPAIR_SCHEMA,REPAIR_BASE,PRIOR_REST_SHA256,QA5_BASE} from '../tools/check-course-qa-overlay.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const source=process.env.COURSE_QA_HISTORICAL_SOURCE??root;
const sha=b=>createHash('sha256').update(b).digest('hex');
const pathOf=id=>'inhalte/lernen/sets/'+id+'.json';
const read=id=>JSON.parse(readFileSync(join(root,pathOf(id)),'utf8'));
const entry=(s,id)=>read(s).entries.find(x=>x.id===id);
const bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
// Independent fixture spellings and near misses anchored in each real form.
// The editor must not rely on broad normalization; all exact source variants
// including existing answers are retained, with real negative cases.
const formCases=[
 {
  "set": "a1-m01-l03",
  "id": "m01-l03-review-write-2",
  "field": 2,
  "positive": [
   "Parkstraße 8",
   "Parkstr. 8",
   "Parkstrasse 8"
  ],
  "negative": [
   "Parkstraße 9",
   "Bahnhofstraße 99"
  ]
 },
 {
  "set": "a1-m02-l04",
  "id": "m02-l04-review-write-1",
  "field": 1,
  "positive": [
   "03.07.",
   "3. Juli",
   "03.07",
   "03.7.",
   "03.7",
   "3.07.",
   "3.07",
   "3.7.",
   "3.7",
   "03. Juli"
  ],
  "negative": [
   "32.07.",
   "4.07."
  ]
 },
 {
  "set": "a1-m02-l04",
  "id": "m02-l04-review-write-1",
  "field": 2,
  "positive": [
   "15:00",
   "15 Uhr",
   "15:00 Uhr",
   "15.00",
   "15.00 Uhr"
  ],
  "negative": [
   "15:01",
   "10:60",
   "3 Uhr"
  ]
 },
 {
  "set": "a1-m02-l04",
  "id": "m02-l04-review-write-2",
  "field": 1,
  "positive": [
   "21.05.",
   "21.05",
   "21.5.",
   "21.5",
   "21. Mai"
  ],
  "negative": [
   "32.05.",
   "22.05."
  ]
 },
 {
  "set": "a1-m02-l04",
  "id": "m02-l04-review-write-2",
  "field": 2,
  "positive": [
   "09:30",
   "9:30",
   "09:30 Uhr",
   "9:30 Uhr",
   "09.30",
   "09.30 Uhr",
   "9.30",
   "9.30 Uhr"
  ],
  "negative": [
   "09:31",
   "10:60"
  ]
 },
 {
  "set": "a1-m02-l04",
  "id": "m02-l04-write",
  "field": 1,
  "positive": [
   "14.06.",
   "14.06",
   "14. Juni",
   "14.6.",
   "14.6"
  ],
  "negative": [
   "32.06.",
   "15.06."
  ]
 },
 {
  "set": "a1-m02-l04",
  "id": "m02-l04-write",
  "field": 2,
  "positive": [
   "18:30",
   "18.30",
   "18:30 Uhr",
   "18.30 Uhr"
  ],
  "negative": [
   "18:31",
   "10:60",
   "6 Uhr"
  ]
 },
 {
  "set": "a1-m05-l02",
  "id": "m05-l02-review-write-1",
  "field": 2,
  "positive": [
   "09:00 Uhr",
   "9 Uhr",
   "09:00",
   "9:00",
   "9:00 Uhr",
   "09.00",
   "09.00 Uhr",
   "09 Uhr",
   "9.00",
   "9.00 Uhr"
  ],
  "negative": [
   "09:01",
   "10:60"
  ]
 },
 {
  "set": "a1-m05-l02",
  "id": "m05-l02-review-write-2",
  "field": 2,
  "positive": [
   "08:00",
   "8 Uhr",
   "08:00 Uhr",
   "8:00",
   "8:00 Uhr",
   "08.00",
   "08.00 Uhr",
   "08 Uhr",
   "8.00",
   "8.00 Uhr"
  ],
  "negative": [
   "08:01",
   "10:60"
  ]
 },
 {
  "set": "a1-m05-l02",
  "id": "m05-l02-write",
  "field": 2,
  "positive": [
   "10 Uhr",
   "10:00",
   "10",
   "zehn Uhr",
   "10:00 Uhr",
   "10.00",
   "10.00 Uhr"
  ],
  "negative": [
   "10:01",
   "10:60"
  ]
 },
 {
  "set": "a1-m06-l04",
  "id": "m06-l04-review-write-1",
  "field": 3,
  "positive": [
   "15:00",
   "15:00 Uhr",
   "15.00",
   "15.00 Uhr",
   "15 Uhr"
  ],
  "negative": [
   "15:01",
   "10:60",
   "3 Uhr"
  ]
 },
 {
  "set": "a1-m06-l04",
  "id": "m06-l04-review-write-2",
  "field": 3,
  "positive": [
   "10:30",
   "10:30 Uhr",
   "10.30",
   "10.30 Uhr"
  ],
  "negative": [
   "10:31",
   "10:60"
  ]
 },
 {
  "set": "a1-m06-l04",
  "id": "m06-l04-write",
  "field": 3,
  "positive": [
   "16 Uhr",
   "16:00",
   "16",
   "16:00 Uhr",
   "16.00",
   "16.00 Uhr"
  ],
  "negative": [
   "16:01",
   "10:60",
   "4 Uhr"
  ]
 },
 {
  "set": "a1-m07-l01",
  "id": "m07-l01-review-write-1",
  "field": 1,
  "positive": [
   "Marktstraße 6",
   "Marktstr. 6",
   "Marktstrasse 6"
  ],
  "negative": [
   "Marktstraße 7",
   "Bahnhofstraße 99"
  ]
 },
 {
  "set": "a1-m10-l01",
  "id": "m10-l01-review-write-2",
  "field": 1,
  "positive": [
   "Ringstraße 8",
   "Ringstr. 8",
   "Ringstrasse 8"
  ],
  "negative": [
   "Ringstraße 9",
   "Bahnhofstraße 99"
  ]
 },
 {
  "set": "a1-m11-l03",
  "id": "m11-l03-review-write-1",
  "field": 3,
  "positive": [
   "18:30",
   "18:30 Uhr",
   "18.30",
   "18.30 Uhr"
  ],
  "negative": [
   "18:31",
   "10:60",
   "6 Uhr"
  ]
 },
 {
  "set": "a1-m11-l03",
  "id": "m11-l03-review-write-2",
  "field": 3,
  "positive": [
   "20:00",
   "20 Uhr",
   "20:00 Uhr",
   "20.00",
   "20.00 Uhr"
  ],
  "negative": [
   "20:01",
   "10:60",
   "8 Uhr"
  ]
 },
 {
  "set": "a1-m11-l03",
  "id": "m11-l03-write",
  "field": 3,
  "positive": [
   "17 Uhr",
   "17:00",
   "17.00",
   "17",
   "17:00 Uhr",
   "17.00 Uhr"
  ],
  "negative": [
   "17:01",
   "10:60",
   "5 Uhr"
  ]
 },
 {
  "set": "a1-m12-l03",
  "id": "m12-l03-review-write-1",
  "field": 2,
  "positive": [
   "12.05.2001",
   "12. Mai 2001",
   "12.5.2001"
  ],
  "negative": [
   "32.05.2001",
   "13.05.2001",
   "12.05.2002",
   "12.05"
  ]
 },
 {
  "set": "a1-m12-l03",
  "id": "m12-l03-review-write-2",
  "field": 2,
  "positive": [
   "18.01.1998",
   "18. Januar 1998",
   "18.1.1998"
  ],
  "negative": [
   "32.01.1998",
   "19.01.1998",
   "18.01.1999",
   "18.01"
  ]
 },
 {
  "set": "a1-m12-l03",
  "id": "m12-l03-write",
  "field": 2,
  "positive": [
   "07.04.1999",
   "7.4.1999",
   "7. April 1999",
   "07. April 1999",
   "07.4.1999",
   "7.04.1999"
  ],
  "negative": [
   "32.04.1999",
   "8.04.1999",
   "07.04.2000",
   "07.04"
  ]
 }
];
test('all 21 repaired ordinary fields accept source-equivalent typed variants and reject wrong answers or blanks',()=>{
 assert.equal(formCases.length,21);
 let accepts=0,rejects=0;
 for(const {set,id,field,positive,negative}of formCases){
  const e=entry(set,id);assert(e);assert.equal(e.type,'self');assert.ok(!isExamSet(set));
  assert.deepEqual(e.fields[field].answers,positive,id+' exact answer roster');
  const values=e.fields.map(f=>f.answers?.[0]??'Beispieltext zur Selbstprüfung');
  const expected=e.fields.some(f=>!f.answers?.length)?'reviewed':'correct';
  for(const value of positive){
   const trial=[...values];trial[field]=value;
   const r=assessForm(e.fields,trial);
   assert.equal(r.state[field],'correct',id+' '+value);
   assert.equal(r.overall,expected,id+' '+value);accepts++;
  }
  for(const value of negative){
   const trial=[...values];trial[field]=value;
   const r=assessForm(e.fields,trial);
   assert.equal(r.state[field],'incorrect',id+' '+value);
   assert.equal(r.overall,'attempted',id+' '+value);rejects++;
  }
  const blank=[...values];blank[field]=' ';
  assert.equal(assessForm(e.fields,blank).state[field],'blank');
  assert.equal(assessForm(e.fields,blank).overall,'incomplete');
 }
 console.log('V4 forms: '+accepts+' accepted spellings; '+rejects+' wrong spellings rejected; 21 blank fields incomplete');
});
test('real regression forms preserve all surrounding facts and reject wrong minutes, hours, dates, years and numbers',()=>{
 for(const [set,id,values,bad,index]of [
  ['a1-m06-l04','m06-l04-review-write-1',['Nia','Lang','Montag','15 Uhr','Ausweis'],'3 Uhr',3],
  ['a1-m06-l04','m06-l04-review-write-2',['Bo','Frank','Dienstag','10.30','Meldebescheinigung'],'10:60',3],
  ['a1-m11-l03','m11-l03-review-write-1',['Dino Kern','Am Meer','2','18:30 Uhr'],'18:03',3],
  ['a1-m02-l04','m02-l04-review-write-1',['Lina Wolf','3.07.','15:00'],'4.07.',1],
  ['a1-m02-l04','m02-l04-review-write-2',['Tom Beck','21.05','09:30'],'20.05',1],
  ['a1-m12-l03','m12-l03-review-write-2',['Hahn','Tim','18.1.1998','Trier'],'18.1.1999',2],
 ]){
  const e=entry(set,id);assert.equal(assessForm(e.fields,values).overall,'correct',id);
  const wrong=[...values];wrong[index]=bad;assert.equal(assessForm(e.fields,wrong).overall,'attempted',id+' '+bad);
 }
});
test('active recall accepts exact synonyms but not different action or missing/wrong article',()=>{
 const opening=entry('themenwortschatz-abruf','orig-9c6aa9a233f93a4736a0-abruf');
 assert.match(opening.prompt,/Tür oder einem Fenster/);assert.match(opening.zh,/门或窗/);
 assert.equal(opening.passageZh,'打开（门或窗）');
 assert.doesNotMatch(opening.prompt,/öffnen|aufmachen/);
 for(const x of ['öffnen','oeffnen','aufmachen'])assert.equal(checkAnswer(opening,x),true);
 for(const x of ['anmachen','aufschließen','schließen','aufmachen Tür',''])assert.equal(checkAnswer(opening,x),false);
 const job=entry('themenwortschatz-abruf','orig-5a9da191db07ef4a7e5f-abruf');
 for(const x of ['der Job','die Arbeit','die Stelle','die Arbeitsstelle'])assert.equal(checkAnswer(job,x),true);
 for(const x of ['Job','Stelle','der Stelle','das Arbeit','die Stellen',''])assert.equal(checkAnswer(job,x),false);
});
test('V4 verifies exact previous approvals and candidate repair pointers, but a draft itself never authorizes publication',t=>{
 const base=repairBaseCorpus(source),original=historicalCorpus(source);
 // The V4 gate must be tested against exactly the V4 release, not later
 // independently approved V5 edits. Keep every former assertion, including
 // raw exam bytes and exact candidate hashes, on the pinned pre-V5 corpus.
 const dir=mkdtempSync(join(tmpdir(),'course-qa-repair-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const site=join(dir,'v4-site');mkdirSync(join(site,'inhalte/lernen/sets'),{recursive:true});mkdirSync(join(site,'tools/inventories'),{recursive:true});
 for(const path of original.sets.keys())writeFileSync(join(site,path),execFileSync('git',['-C',source,'show',QA5_BASE+':'+path]));
 for(const path of ['inhalte/lernen/katalog.json','tools/inventories/course-qa-overlay-v1.json','tools/inventories/course-qa-overlay-v2.json','tools/inventories/course-qa-overlay-v3.json'])writeFileSync(join(site,path),execFileSync('git',['-C',source,'show',QA5_BASE+':'+path]));
 cpSync(join(root,'inhalte/lernen/network-v4'),join(site,'inhalte/lernen/network-v4'),{recursive:true});
 const draft=proposeRepairOverlay({site,source});
 assert.equal(draft.schema,REPAIR_SCHEMA);assert.equal(draft.baseSource,REPAIR_BASE);
 assert.equal(draft.priorRestOverlaySha256,PRIOR_REST_SHA256);assert.equal(draft.status,'draft');
 assert.deepEqual(draft.totals,{sets:237,entries:1802,formalSets:7,formalEntries:93});
 assert.equal(draft.sets.length,9);assert.equal(draft.sets.flatMap(s=>s.entries).length,20);
 assert.equal(draft.sets.flatMap(s=>s.entries.flatMap(e=>e.changes)).length,68);
 const mf=join(dir,'review.json');
 const write=obj=>{const raw=bytes(obj);writeFileSync(mf,raw);return sha(raw);};
 const verify=pin=>verifyCourseQaOverlay({site,source,manifestPath:mf,manifestSha256:pin});
 assert.throws(()=>verify(write(draft)),/draft cannot/);
 // Synthetic fixture checks only verifier mechanics, not release approval.
 const fixture=structuredClone(draft);fixture.status='approved';fixture.review={reviewer:'Synthetic unit-test reviewer',scope:'Fixture only; never a release approval'};
 for(const set of fixture.sets)for(const e of set.entries)for(const c of e.changes)c.qaIssueIds=[c.eligibleQaIssueIds[0]];
 const pin=write(fixture);const gate=verify(pin);
 assert.equal(gate.changedSets,199);
 for(const set of draft.sets){
  const raw=readFileSync(join(site,set.path));assert.equal(sha(raw),set.newSha256);
  assert.ok(gate.allowsPinnedSet(set.path,sha(original.sets.get(set.path)),sha(raw)));
  assert.equal(sha(base.sets.get(set.path)),set.oldSha256);
 }
 assert.throws(()=>verify('0'.repeat(64)),/manifest hash mismatch/);
 const bad=structuredClone(fixture);bad.priorRestOverlaySha256='0'.repeat(64);
 assert.throws(()=>verify(write(bad)),/review header changed/);
 const extra=structuredClone(fixture);extra.sets[0].entries[0].changes[0].qaIssueIds=['OTHER'];
 assert.throws(()=>verify(write(extra)),/missing\/wrong QA approval ID/);
 for(const [path,content]of base.sets){
  const s=JSON.parse(content);if(isExamSet(s))assert.equal(sha(readFileSync(join(site,path))),sha(content),path+' immutable exam');
 }
});
test('repair eligibility rejects altered IDs, protected fields, wrong aliases, partial context, prior-answer removals and unapproved changes',()=>{
 const base=repairBaseCorpus(source);
 const p=pathOf('a1-m06-l04'),before=base.sets.get(p),actual=read('a1-m06-l04');
 assert.ok(describeRepairDelta(p,before,bytes(actual)));
 const edit=fn=>{const x=structuredClone(actual);const e=x.entries.find(e=>e.id==='m06-l04-review-write-1');fn(e);return bytes(x);};
 for(const f of [
  e=>e.fields[3].answers.push('3 Uhr'),
  e=>e.fields[3].answers.splice(0,1),
  e=>e.fields[0].answers.push('Nina'),
  e=>e.prompt='Andere Aufgabe',
  e=>e.id='andere-id',
  e=>e.audio={normal:'test.mp3'},
 ])assert.throws(()=>describeRepairDelta(p,before,edit(f)));
 const rp=pathOf('themenwortschatz-abruf'),rBefore=base.sets.get(rp);
 const rec=read('themenwortschatz-abruf'),mutate=fn=>{const x=structuredClone(rec);fn(x.entries.find(e=>e.id==='orig-9c6aa9a233f93a4736a0-abruf'));return bytes(x);};
 for(const f of [e=>e.answers.push('anmachen'),e=>e.zh='任意动词',e=>e.solution='aufmachen'])assert.throws(()=>describeRepairDelta(rp,rBefore,mutate(f)));
 const exam=[...base.sets].find(([_,b])=>isExamSet(JSON.parse(b)));const ex=JSON.parse(exam[1]);ex.entries[0].prompt+='!';
 assert.throws(()=>describeRepairDelta(exam[0],exam[1],bytes(ex)),/protected exam bytes/);
});
