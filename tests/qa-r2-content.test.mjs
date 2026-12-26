// Actual lesson records and production renderer; deterministic DOM fixture.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {test} from 'node:test';
import {exercise} from '../modules/study/exercise.js';
const base=new URL('../',import.meta.url);
const read=path=>JSON.parse(readFileSync(new URL(path,base),'utf8'));
const data=id=>read('inhalte/lernen/sets/'+id+'.json');
const evidence=read('tests/fixtures/qa-r2-content.json');
class E extends EventTarget{
 constructor(tag){super();this.tag=tag;this.children=[];this.dataset={};this.disabled=false;this.open=false;this.own='';this.value='';}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=items;this.own='';}
 get childNodes(){return this.children;}
 set textContent(v){this.own=v;this.children=[];}
 get textContent(){return this.own+this.children.map(x=>x?.textContent??String(x)).join('');}
 setAttribute(){} removeAttribute(){} focus(){}
 findAll(tag){return [...(this.tag===tag?[this]:[]),...this.children.flatMap(x=>x?.findAll?.(tag)??[])];}
 requestSubmit(){this.dispatchEvent(new Event('submit',{cancelable:true}));}
 click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
}
globalThis.document={createElement:tag=>new E(tag)};
function openEntry(e,onResult=()=>true,opts={}){
 const root=new E('article');exercise(e,root,{onResult,...opts});return root;
}
const button=(root,label)=>root.findAll('button').find(b=>b.textContent.startsWith(label));
const answers=root=>root.findAll('p').filter(x=>x.className==='study-answer').map(x=>x.textContent);
const compare=(root,value)=>{
 const input=root.findAll('textarea')[0];input.value=value;
 input.dispatchEvent(new Event('input'));button(root,'Selbst prüfen').click();return input;
};

test('TC2-01: all 13 authored module alternative models are shown once after comparison, neutral and explicit confirmation only',()=>{
 let n=0;
 for(const f of readdirSync(new URL('inhalte/lernen/sets/',base)).filter(f=>f.startsWith('module-')&&f.endsWith('.json'))){
  for(const e of data(f.slice(0,-5)).entries.filter(e=>e.type==='self'&&e.examples?.length>1)){
   const count=[],root=openEntry(e,r=>{count.push(r);return true;});
   assert.ok(e.examples.every(text=>!root.textContent.includes(text)),e.id);
   button(root,'Selbst prüfen').click();assert.equal(answers(root).length,0,e.id);
   const input=compare(root,'Eigene Antwort.');
   assert.deepEqual(answers(root),e.examples,e.id);
   assert.match(root.textContent,/Es wird keine Note vergeben\./,e.id);
   assert.match(root.textContent,/Alternatives Beispiel.*另一种示例/,e.id);
   assert.deepEqual(count,[],e.id);
   const previous=button(root,'Vergleich bestätigen');
   input.value='Geändert.';input.dispatchEvent(new Event('input'));
   previous.click();assert.deepEqual(count,[],e.id);
   assert.equal(answers(root).length,0,e.id);
   button(root,'Selbst prüfen').click();button(root,'Vergleich bestätigen').click();
   assert.deepEqual(count,['reviewed'],e.id);
   n++;
  }
 }
 assert.equal(n,13);
});

test('TC2-01: two weather plans are distinct alternatives with aligned translations; both room facts stay one composite model',()=>{
 for(const e of data('special-m08-l03-weather-reveal').entries){
  const root=openEntry(e);compare(root,'Mein eigener Plan.');
  const zh=e.solutionZh.split('\n');
  const p=answers(root);
  assert.deepEqual(p,[e.examples[0],' · '+zh[0],e.examples[1],' · '+zh[1]],e.id);
  assert.equal(root.findAll('h3').filter(x=>x.textContent.startsWith('Alternatives Beispiel')).length,1);
 }
 for(const e of data('special-m07-l02-room-reveal').entries){
  const root=openEntry(e);compare(root,'Meine Beschreibung.');
  assert.deepEqual(answers(root),[e.solution],e.id);
  assert.equal(root.findAll('h3').some(x=>x.textContent.startsWith('Alternatives Beispiel')),false);
 }
});

test('R2-UI01: every ordinary objective bilingual authored solution is absent before answering and deliberately disclosed after both outcomes',()=>{
 let n=0;
 for(const id of ['special-m09-l01-workplace-person','special-m08-l03-weather-take']){
  for(const e of data(id).entries){
   const recorded=[],root=openEntry(e,r=>{recorded.push(r);return true;});
   const correct=button(root,e.options[e.correct[0]].text);
   const wrong=root.findAll('button').find(b=>b!==correct);
   assert.ok(correct&&wrong&&e.solutionZh);
   assert.ok(!root.textContent.includes(e.solutionZh),e.id);
   for(const [choice,verdict] of [[wrong,'attempted'],[correct,'correct']]){
    choice.click();assert.equal(recorded.at(-1),verdict);
    const details=root.findAll('details').find(el=>el.children[0].textContent.startsWith('Lösung ansehen'));
    assert.ok(details,e.id);assert.equal(details.open,false,e.id);
    const paragraph=details.children[1];assert.equal(paragraph.own,e.solution);
    const tr=paragraph.findAll('span')[0];
    assert.equal(tr.textContent,e.solutionZh);assert.equal(tr.lang,'zh-Hans');
   }
   n++;
  }
 }
 assert.equal(n,7);
});

test('R2-UI02: false and unacknowledged card saves never announce mastery; honest retry succeeds exactly once',()=>{
 const e=data('module-kennenlernen').entries.find(e=>e.id==='kennenlernen-word-1');
 for(const refusal of [false,undefined]){
  const calls=[];let saved=refusal;
  const root=openEntry(e,r=>{calls.push(r);return saved;});
  const learn=button(root,'Gelernt');learn.click();
  assert.deepEqual(calls,['learned']);
  assert.match(root.textContent,/Lernstand nicht gespeichert.*学习进度未保存/);
  assert.doesNotMatch(root.textContent,/Als gelernt markiert/);
  assert.equal(learn.disabled,false);
  saved=true;learn.click();
  assert.deepEqual(calls,['learned','learned']);
  assert.match(root.textContent,/Als gelernt markiert.*已标记为学过/);
  assert.doesNotMatch(root.textContent,/Lernstand nicht gespeichert/);
 }
});

test('TC2-02 and prior IPA/audio residual: all exact reviewed pointer values, unchanged German time-fronted examples, same-speech original recordings',()=>{
 assert.equal(evidence.length,23);
 for(const row of evidence){
  const entry=data(row.setId).entries.find(e=>e.id===row.entryId);
  let value=entry;for(const k of row.pointer.slice(1).split('/'))value=value[k];
  assert.deepEqual(value,row.after,row.setId+'/'+row.entryId+row.pointer);
 }
 const grammar=data('special-m03-l02-word-order-illustration').entries;
 assert.deepEqual(grammar.map(x=>[x.prompt,x.passage]),[
  ['Ich stehe um sieben Uhr auf.','Um sieben Uhr stehe ich auf.'],
  ['Ich fange um acht Uhr an.','Um acht Uhr fange ich an.'],
  ['Wir frühstücken um halb acht.','Um halb acht frühstücken wir.'],
 ]);
 assert.ok(grammar.every(e=>!e.zh.includes('句首')&&/句首/.test(e.passageZh)&&/第二位置/.test(e.helpZh)));
 const audio=evidence.find(row=>row.source);
 const source=data(audio.source.setId).entries.find(e=>e.id===audio.source.entryId).words[1];
 const target=data(audio.setId).entries.find(e=>e.id===audio.entryId);
 assert.equal(target.prompt,source.text);assert.equal(target.zh,source.zh);assert.deepEqual(target.audio,source.audio);
 for(const f of Object.values(audio.source.files)){
  const bytes=readFileSync(new URL(f.path,base));
  assert.equal(bytes.length,f.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256);
 }
});
