import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {assessForm,answerFeedback,checkAnswer,validateSet} from '../modules/study/model.js';
import {exercise} from '../modules/study/exercise.js';
import {renderExamReview} from '../modules/study/exam-attempt-ui.js';
import {isExamSet} from '../modules/study/exam-attempts.js';

const base=new URL('../inhalte/lernen/sets/',import.meta.url);
const catalogue=JSON.parse(readFileSync(new URL('../inhalte/lernen/katalog.json',import.meta.url)));
const sets=new Map(readdirSync(base).filter(n=>n.endsWith('.json')).map(file=>{const set=JSON.parse(readFileSync(new URL(file,base)));return [set.id,set]}));
const get=(s,id)=>sets.get(s).entries.find(e=>e.id===id);
const mixed=['m10-l01','m05-l02','m10-l02','m08-l02','m11-l03','m09-l04','m06-l04','m08-l01','m07-l01','m12-l03','m07-l04'];

test('C01 11 mixed forms require nonempty open text and all objective keys; no automatic self-rating',()=>{
 for(const id of mixed){
  const e=get('a1-'+id,id+'-write'),values=e.fields.map(f=>f.answers?.[0]??'Eigene Nachricht.');
  assert.equal(e.fields.filter(f=>!f.answers).length,1,id);
  assert.ok(e.fields.at(-1).multiline&&e.fields.at(-1).zh,id);
  assert.equal(assessForm(e.fields,values).overall,'reviewed',id);
  assert.equal(assessForm(e.fields,[...values.slice(0,-1),'']).overall,'incomplete',id);
  assert.equal(assessForm(e.fields,['falscher Wert',...values.slice(1)]).overall,'attempted',id);
 }
});
test('C02 exact independently reachable stimuli and historical title',()=>{
 const pool=get('a1-m12-l01','m12-l01-write');
 assert.match(pool.passage,/große Becken schließt um 17 Uhr/);assert.match(pool.passage,/kleine Becken bleibt bis 18 Uhr/);
 const menu=get('a1-m04-l03','m04-l03-write');assert.equal(menu.passage,get('a1-m04-l03','m04-l03-read').passage);assert.match(menu.solution,/Nudeln mit Gemüse/);
 assert.equal(get('finder-18','a1-alltag-c01').title,'Wann ist der Bankschalter offen?');
});
function scoreField(set,id,label,value){const f=get(set,id).fields.find(f=>f.label===label);return assessForm([f],[value]).overall;}
test('C03/C04 scoped phone/time variants preserve wrong digits and incorrect minutes',()=>{
 for(const [set,id,label,yes,no] of [
 ['a1-m07-l01','m07-l01-review-write-1','Telefon','0157 009 702','157009702'],
 ['a1-m07-l01','m07-l01-review-write-2','Telefon','0176 010 656','0176 010 665'],
 ['a1-m05-l02','m05-l02-review-write-1','Uhrzeit','9 Uhr','21 Uhr'],
 ['a1-m05-l02','m05-l02-review-write-2','Uhrzeit','8 Uhr','8:30'],
 ['a1-m02-l04','m02-l04-review-write-2','Uhrzeit (24 Stunden)','9:30','19:30'],
 ['a1-m11-l03','m11-l03-review-write-2','Uhrzeit','20:00 Uhr','20:30 Uhr']]){
  assert.equal(scoreField(set,id,label,yes),'correct');assert.equal(scoreField(set,id,label,no),'attempted');
 }
});
test('C05 synonym variants still distinguish article or different meanings',()=>{
 for(const [id,yes,no] of [['orig-76efbfe418ce09496398-abruf','alleine','gemeinsam'],['orig-5a9da191db07ef4a7e5f-abruf','die Arbeit','der Arbeit'],['orig-39997b9cd40a3d22e674-abruf','teilnehmen','aufhören']]){
  const e=get('themenwortschatz-abruf',id);assert.ok(checkAnswer(e,yes));assert.equal(checkAnswer(e,no),false);
 }
});
test('C07 all 48 A1-lesson and two Finder writing criterion lists are bilingual, positional',()=>{
 let n=0;
 for(const s of sets.values()){
  if(!/^a1-m\d\d-l\d\d$/.test(s.id)&&s.id!=='finder-41')continue;
  for(const e of s.entries.filter(e=>e.criteria?.every(x=>typeof x==='string')&&e.criteria.length)){
   assert.equal(e.criteriaZh?.length,e.criteria.length,e.id);
   for(const zh of e.criteriaZh)assert.match(zh,/\p{Script=Han}/u,e.id);
   n++;
  }
 }
 assert.equal(n,50);
});
const noteIds=['d06-m04-l02-listen-quiz','d08-m02-l02-listen-quiz','d09-m09-l02-listen-quiz','d10-m02-l03-listen-quiz','d11-m06-l01-listen-quiz','d12-m06-l03-listen-quiz','d13-m04-l01-listen-quiz','d14-transfer-audio-quiz','d15-m07-l01-listen-quiz','d16-m03-l03-listen-quiz','d17-m11-l01-listen-quiz','d18-m09-l03-listen-quiz','d19-m07-l04-listen-quiz','d20-m08-l03-listen-quiz','d22-m08-l02-listen-quiz','d23-m05-l02-listen-quiz','d24-m10-l02-listen-quiz'];
test('C06 reviewed 34 wrong-option hints, and C08 every Finder-09 time option translated',()=>{
 let fixed=0;
 for(const id of noteIds){
  const e=get('lernweg-tag-'+id.slice(1,3),id);assert.ok(e.transcript,id);
  for(const [i,o] of e.options.entries()){
   if(e.correct.includes(i))continue;
   const note=answerFeedback(e,false,i);
   assert.ok(note.de?.trim(),id);assert.match(note.zh,/\p{Script=Han}/u,id);
   assert.equal(checkAnswer(e,i),false,id);fixed++;
  }
 }
 assert.equal(fixed,34);
 assert.deepEqual(get('finder-09','a1-alltag-b01').options.map(o=>o.zh),['到十点。','到十七点。','到十八点。']);
});
class Element extends EventTarget {
 constructor(tag){super();this.tag=tag;this.children=[];this.textContent='';this.dataset={};this.attributes={};this.value='';this.open=false;this.disabled=false;this.currentTime=0;}
 append(...e){this.children.push(...e);} replaceChildren(...e){this.children=e;this.textContent='';}
 get childNodes(){return this.children;}
 setAttribute(k,v){this.attributes[k]=v;}removeAttribute(k){delete this.attributes[k];}
 *nodes(tag){if(this.tag===tag)yield this;for(const el of this.children)if(el instanceof Element)yield* el.nodes(tag);}
 click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
 requestSubmit(){this.dispatchEvent(new Event('submit',{cancelable:true}));}
 focus(){}pause(){}load(){}
}
function install(t){const old=globalThis.document;const doc=new EventTarget();doc.createElement=tag=>new Element(tag);globalThis.document=doc;t.after(()=>{globalThis.document=old});}
const contents=e=>typeof e==='string'?e:e.textContent+e.children.map(contents).join('');
test('C01 actual open-form UI requires confirmation and invalidates it when editing',t=>{
 install(t);const e=get('a1-m10-l01','m10-l01-write'),root=new Element('main'),results=[];
 exercise(e,root,{onResult:r=>results.push(r)});
 const fields=[...root.nodes('input'),...root.nodes('textarea')],submit=[...root.nodes('button')].find(b=>b.textContent==='Prüfen');
 function fill(values){fields.forEach((el,i)=>{el.value=values[i];el.dispatchEvent(new Event('input'));});}
 const good=e.fields.map(f=>f.answers?.[0]??'Hallo Tom, das Paket kommt.');
 fill([...good.slice(0,-1),'']);submit.click();assert.deepEqual(results,[]);
 fill(['Unbekannt',...good.slice(1)]);submit.click();assert.deepEqual(results,['attempted']);assert.ok(![...root.nodes('button')].some(b=>b.textContent==='Vergleich bestätigen'));
 fill(good);submit.click();let confirm=[...root.nodes('button')].find(b=>b.textContent==='Vergleich bestätigen');assert.ok(confirm);assert.deepEqual(results,['attempted']);
 fields.at(-1).value='Andere Nachricht';fields.at(-1).dispatchEvent(new Event('input'));confirm.click();assert.deepEqual(results,['attempted']);
 submit.click();confirm=[...root.nodes('button')].find(b=>b.textContent==='Vergleich bestätigen');confirm.click();assert.deepEqual(results,['attempted','reviewed']);
});
test('C09 actual multi-field listening UI keeps gate, gives individual results, reveals correction only after input',t=>{
 install(t);const e=get('module-termine','termine-quarter'),root=new Element('main'),results=[];
 const unlock=exercise(e,root,{unlocked:false,onResult:r=>results.push(r)});
 const inputs=[...root.nodes('input')],submit=[...root.nodes('button')].find(b=>b.textContent==='Prüfen');
 inputs[0].value='Mittwoch';inputs[1].value='14:30';submit.click();assert.deepEqual(results,[]);assert.equal([...root.nodes('details')].length,0);
 unlock();submit.click();assert.deepEqual(results,['attempted']);assert.match(contents(root),/Wochentag: Richtig/);assert.match(contents(root),/Uhrzeit in Ziffern: Überprüfe/);
 const correction=[...root.nodes('details')].find(d=>d.children[0].textContent==='Lösungen zu diesen Eingaben');assert.ok(correction);assert.equal(correction.open,false);assert.match(contents(correction),/14:15/);
 inputs[1].value='14:15';submit.click();assert.deepEqual(results,['attempted','correct']);
 inputs[1].value='';submit.click();assert.deepEqual(results,['attempted','correct']);
});
test('C06 pre-answer solution not mounted, wrong overall feedback only inside deliberate closed disclosure',t=>{
 install(t);const e=get('finder-09','a1-alltag-b01'),root=new Element('main');
 exercise(e,root,{onResult:()=>{}});
 assert.equal([...root.nodes('details')].length,0);
 [...root.nodes('button')].find(b=>b.textContent===e.options[0].text).click();
 const answers=[...root.nodes('details')];const d=answers.find(x=>x.children[0].textContent==='Lösung ansehen');
 assert.equal(d.open,false);assert.match(contents(d),/Der Lesesaal schließt um 17 Uhr/);
});
test('C10 review replay is exact normal-only and requires completed, permitted review',async t=>{
 install(t);const oldFetch=globalThis.fetch;const calls=[];globalThis.fetch=async(url)=>{calls.push(String(url));return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'audio/wav'}})};t.after(()=>{globalThis.fetch=oldFetch});
 const set=sets.get('pruefungstraining-modell-a');const entry=set.entries.find(e=>e.type==='listen');assert.ok(entry.audio.normal);
 const fingerprint='1'.repeat(64),attempt={status:'completed',fingerprint,entries:[entry.id],results:{[entry.id]:'correct'}};
 const page=new Element('main'),model={set,entries:[entry],attempt,fingerprint,key:entry.id,move:false,mediaFig:()=>null};
 renderExamReview(page,{...model,dispose:[],allowed:()=>false});assert.equal(calls.length,0);assert.equal([...page.nodes('audio')].length,0);assert.doesNotMatch(contents(page),/Dein Ergebnis/);
 const dispose=[];renderExamReview(page,{...model,dispose,allowed:()=>true});await Promise.resolve();assert.equal(calls.length,1);assert.ok(calls[0].endsWith(entry.audio.normal));assert.equal([...page.nodes('button')].filter(b=>b.textContent==='Langsam').length,0);assert.equal(dispose.length,1);
 await new Promise(resolve=>setTimeout(resolve,10));dispose.forEach(fn=>fn());
 renderExamReview(page,{...model,attempt:{...attempt,status:'active'},dispose:[],allowed:()=>true});assert.equal(calls.length,1);assert.doesNotMatch(contents(page),/Dein Ergebnis/);
});
