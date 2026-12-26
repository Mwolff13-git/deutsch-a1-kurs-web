// Actual ordinary-course records and renderer, deterministic DOM fixture.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync,readdirSync} from 'node:fs';
import {exercise} from '../modules/study/exercise.js';
import {checkAnswer,answerFeedback} from '../modules/study/model.js';
import reviewedWordTips from '../verben/modules/verb-exercise-editorial-details.js';
const base=new URL('../',import.meta.url);
const bytes=path=>readFileSync(new URL(path,base));
const data=id=>JSON.parse(bytes('inhalte/lernen/sets/'+id+'.json'));
const evidence=JSON.parse(bytes('tests/fixtures/qa-r3-course-content.json'));
const hash=content=>createHash('sha256').update(content).digest('hex');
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
function openEntry(e,opts={}){
 const root=new E('article'),records=[];
 const unlock=exercise(e,root,{unlocked:e.type!=='listen',onResult:result=>{records.push(result);return true;},...opts});
 return {root,records,unlock};
}
const button=(root,label)=>root.findAll('button').find(b=>b.textContent.startsWith(label));
const bilingualNote=(root,cls)=>root.findAll('p').filter(p=>p.className===cls);
const onlyNote=(root,cls,note,id)=>{
 const found=bilingualNote(root,cls);
 assert.equal(found.length,1,id);
 assert.equal(found[0].own,note.de,id);
 const translated=found[0].findAll('span').filter(s=>s.lang==='zh-Hans');
 assert.equal(translated.length,1,id);
 assert.equal(translated[0].textContent,note.zh,id);
};
const input=(field,value)=>{field.value=value;field.dispatchEvent(new Event('input'));};

test('R3-C01: all 12 actual Finder-41 correct-feedback translations appear only after legitimate answer, audio gate and wrong-option semantics preserved',()=>{
 const entries=data('finder-41').entries.filter(e=>['choice','listen'].includes(e.type));
 assert.equal(entries.length,12);
 for(const e of entries){
  const {root,records,unlock}=openEntry(e);
  assert.ok(e.feedback.de&&e.feedback.zh,e.id);
  assert.ok(!root.textContent.includes(e.feedback.de)&&!root.textContent.includes(e.feedback.zh),e.id);
  const correct=e.correct[0],correctButton=button(root,e.options[correct].text);
  if(e.type==='listen'){
   assert.ok(root.findAll('button').every(b=>b.disabled),e.id);
   correctButton.click();
   assert.equal(bilingualNote(root,'study-option-feedback').length,0,e.id);
   assert.deepEqual(records,[],e.id);
   unlock(); // Deterministic model: real player completion is covered by native browser check.
  }
  assert.equal(checkAnswer(e,correct),true,e.id);
  assert.deepEqual(answerFeedback(e,true,correct),e.feedback);
  correctButton.click();
  assert.deepEqual(records,['correct'],e.id);
  onlyNote(root,'study-option-feedback',e.feedback,e.id);
  const wrong=e.options.findIndex((_,i)=>!e.correct.includes(i));
  assert.equal(checkAnswer(e,wrong),false,e.id);
  const wrongNote=e.options[wrong].feedback;
  assert.ok(wrongNote.de&&wrongNote.zh,e.id);
  button(root,e.options[wrong].text).click();
  onlyNote(root,'study-option-feedback',wrongNote,e.id);
  assert.deepEqual(records,['correct','attempted'],e.id);
 }
});

test('R3-C02: 10 complete ordinary self-checks reveal the exact existing bilingual explanation once, never pre-answer or on stale comparison, never auto-grade',()=>{
 const sets=readdirSync(new URL('inhalte/lernen/sets/',base))
   .filter(f=>f.endsWith('.json')&&!f.startsWith('pruefungstraining')).map(f=>data(f.slice(0,-5)));
 const affected=sets.flatMap(s=>s.entries.filter(e=>['self','form'].includes(e.type)&&e.feedback));
 assert.equal(affected.length,10);
 for(const e of affected){
  const {root,records}=openEntry(e);
  assert.ok(e.feedback.de&&e.feedback.zh);
  assert.ok(!root.textContent.includes(e.feedback.de)&&!root.textContent.includes(e.feedback.zh),e.id);
  button(root,'Selbst prüfen').click();assert.equal(bilingualNote(root,'study-self-feedback').length,0,e.id);
  assert.deepEqual(records,[],e.id);
  const field=root.findAll('textarea')[0];
  input(field,'  ');button(root,'Selbst prüfen').click();
  assert.equal(bilingualNote(root,'study-self-feedback').length,0,e.id);
  input(field,'Eigene Antwort.');button(root,'Selbst prüfen').click();
  assert.ok(root.textContent.includes(e.solution),e.id);
  onlyNote(root,'study-self-feedback',e.feedback,e.id);
  assert.deepEqual(records,[],e.id);
  const stale=button(root,'Vergleich bestätigen');
  input(field,'Geändert.');
  assert.equal(bilingualNote(root,'study-self-feedback').length,0,e.id);
  stale.click();assert.deepEqual(records,[],e.id);
  button(root,'Selbst prüfen').click();
  onlyNote(root,'study-self-feedback',e.feedback,e.id);
  button(root,'Vergleich bestätigen').click();
  assert.deepEqual(records,['reviewed'],e.id);
  onlyNote(root,'study-self-feedback',e.feedback,e.id);
  input(field,'Nach Bestätigung geändert.');
  assert.equal(bilingualNote(root,'study-self-feedback').length,0,e.id);
 }
});

test('R3-C02 boundary: genuinely partial/incorrect mixed form reveals no authored self-explanation until complete successful comparison; allowed guard still blocks stale confirm',()=>{
 const exemplar=data('special-m06-l02-transit-reveal').entries[1];
 const e={...exemplar,fields:[{label:'Name',zh:'姓名',answers:['Mia']},{label:'Text',zh:'短文',multiline:true}]};
 let allowed=true;
 const {root,records}=openEntry(e,{allowed:()=>allowed});
 const name=root.findAll('input')[0],text=root.findAll('textarea')[0];
 input(text,'Eigener Text.');button(root,'Prüfen').click();
 assert.deepEqual(records,[]);assert.equal(bilingualNote(root,'study-self-feedback').length,0);
 input(name,'Noah');button(root,'Prüfen').click();
 assert.deepEqual(records,['attempted']);assert.equal(bilingualNote(root,'study-self-feedback').length,0);
 input(name,'Mia');button(root,'Prüfen').click();
 onlyNote(root,'study-self-feedback',e.feedback,e.id);
 assert.deepEqual(records,['attempted']);
 allowed=false;button(root,'Vergleich bestätigen').click();assert.deepEqual(records,['attempted']);
});

test('V8 evidence: exact 12 add and 18 prior-family IPA replace pointers, same-term witness data and unchanged referenced audio bytes',()=>{
 assert.equal(evidence.length,30);
 assert.equal(evidence.filter(row=>row.pointer==='/feedback/zh'&&row.change==='add').length,12);
 assert.equal(evidence.filter(row=>row.pointer.endsWith('/ipa')&&row.change==='replace').length,18);
 assert.equal(new Set(evidence.map(row=>row.setId)).size,10);
 // The historical V8 approval remains tied to the exact R3 corpus. V9's
 // independent chain gate checks current bytes and all new leaf edits.
 const historical=process.env.COURSE_QA_HISTORICAL_SOURCE??fileURLToPath(base);
 const r3='d796e4f526e06f1d8d52c2bf8091058f43f63569';
 const pinned=path=>execFileSync('git',['-C',historical,'show',r3+':'+path],{maxBuffer:16*1024*1024});
 const keys=new Set();
 for(const row of evidence){
  const key=row.setId+'/'+row.entryId+row.pointer;assert.ok(!keys.has(key),key);keys.add(key);
  const sourcePath='inhalte/lernen/sets/'+row.setId+'.json';
  const reviewedBytes=pinned(sourcePath);
  assert.equal(hash(reviewedBytes),row.newFileSha256,sourcePath);
  const entry=JSON.parse(reviewedBytes).entries.find(e=>e.id===row.entryId);
  let val=entry;for(const part of row.pointer.slice(1).split('/'))val=val[part];
  assert.equal(val,row.after,key);assert.equal(hash(JSON.stringify(val)),row.newValueSha256,key);
  if(row.change==='add'){
   assert.equal(entry.feedback.de,row.germanSource,row.entryId);
  }else{
   assert.equal(hash(JSON.stringify(row.before)),row.oldValueSha256,key);
   for(const witness of row.witnesses){
    let src;
    if(witness.sourcePath.endsWith('.js'))src=reviewedWordTips;
    else src=JSON.parse(pinned(witness.sourcePath)).entries.find(e=>e.id===witness.entryId);
    for(const part of witness.pointer.slice(1).split('/'))src=src[part];
    assert.equal(src,witness.ipa,key);
    // Standard IPA affricate tie-bars, article and monosyllabic stress
    // markers need not match a standalone lemma letter for letter.
    const phon=value=>value.replaceAll('͡','').replace(/^((?:das|diː|dɛɾ) )/u,'').replace(/^ˈ/u,'');
    assert.equal(phon(val),phon(src),key);
   }
  }
  for(const [path,expected] of Object.entries(row.unchangedMedia)){
   const file=bytes(path);assert.equal(file.length,expected.bytes,path);assert.equal(hash(file),expected.sha256,path);
  }
 }
});
