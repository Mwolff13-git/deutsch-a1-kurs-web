import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {validateSet,checkAnswer,assessForm,orderOptionText} from '../modules/study/model.js';
import {numberGroups,numberIds,resolveNumberGroups} from '../modules/study/course-number-groups.js';
const get=(s,id)=>{
 const set=JSON.parse(readFileSync(new URL('../inhalte/lernen/sets/'+s+'.json',import.meta.url)));
 validateSet(set,{id:s,count:set.entries.length});
 const entry=set.entries.find(e=>e.id===id);assert.ok(entry,s+'/'+id);return entry;
};
test('C01 café scene specifies both drinks in both languages, question still has original key',()=>{
 const e=get('extra-m04-l02-cafe-payment','extra-m04-l02-cafe-payment-1');
 assert.match(e.passage,/Tom hat einen Kaffee bestellt, du einen Tee/);
 assert.match(e.passageZh,/汤姆点了一杯咖啡，你点了一杯茶/);
 assert.equal(e.options[e.correct[0]].text,'Kaffee und Tee');
 assert.equal(checkAnswer(e,2),true); assert.equal(checkAnswer(e,0),false);
});
test('C03 Reparatur stress and Tafel vowel length corrected in both IPA layers',()=>{
 for(const [s,id,word,ipa] of [
  ['lernweg-tag-19','d19-m10-l04-read-wort1','Reparatur','ʁepaʁaˈtuːɐ̯'],
  ['lernweg-tag-18','d18-m09-l03-read-wort2','Tafel','ˈtaːfl̩']]){
  const e=get(s,id);
  assert.equal(e.words.find(w=>w.text===word).ipa,ipa);
  assert.equal(e.ipa,'diː '+ipa);
  for(const clip of Object.values(e.audio))if(typeof clip==='string')assert.ok(existsSync(new URL('../'+clip,import.meta.url)));
 }
});
test('C04 accepted date, time and phone alternatives stay confined to the named fields',()=>{
 const date=get('a1-m08-l01','m08-l01-review-write-1');
 const dates=['Dina Lang','Bremen','1','3.7.','6.7.'];
 assert.equal(assessForm(date.fields,dates).overall,'correct');
 for(const v of ['7.3.','3.8.','03.07.2027']) assert.equal(assessForm(date.fields,[...dates.slice(0,3),v,dates[4]]).state[3],'incorrect');
 const time=get('a1-m07-l04','m07-l04-review-write-1');
 const values=time.fields.map(f=>f.answers[0]);
 const i=time.fields.findIndex(f=>f.label==='Morgen erreichbar ab');
 values[i]='14:00 Uhr';assert.equal(assessForm(time.fields,values).overall,'correct');
 values[i]='14:10 Uhr';assert.equal(assessForm(time.fields,values).state[i],'incorrect');
 const tel=get('a1-m07-l01','m07-l01-write');
 const contacts=tel.fields.map(f=>f.answers?.[0]??'Eigene Nachricht.');
 const t=tel.fields.findIndex(f=>f.label==='Telefon');
 contacts[t]='0157 000019';assert.equal(assessForm(tel.fields,contacts).state[t],'correct');
 assert.equal(assessForm(tel.fields,contacts).overall,'reviewed');
 contacts[t]='157 000019';assert.equal(assessForm(tel.fields,contacts).state[t],'incorrect');
 assert.equal(assessForm([{label:'Artikel',answers:['die Hilfe']}],['die Unterstützung']).overall,'attempted');
});
test('C05 meaningful exact synonym variants are accepted, wrong article/meaning is not',()=>{
 for(const [id,yes,no] of [
  ['orig-1bad0292271ec9e9441f-abruf','erkrankt','gesund'],
  ['orig-b73ee734c4348174689b-abruf','die Unterstützung','der Unterstützung'],
  ['orig-88d476a25c4b708958ae-abruf','untersagt','erlaubt']]){
  const e=get('themenwortschatz-abruf',id);
  assert.equal(checkAnswer(e,e.solution),true);
  assert.equal(checkAnswer(e,yes),true);assert.equal(checkAnswer(e,no),false);
 }
});
test('C06 writing task reachable directly contains its own Friday deadline stimulus',()=>{
 const e=get('lernweg-tag-27','d27-web-write');
 assert.match(e.passage,/bis Freitag.*Montag/);
 assert.match(e.passageZh,/星期五.*星期一/);
 assert.match(e.solution,/bis Freitag.*Montag/);
});
test('C07 both languages contain the decisive no-contact fact',()=>{
 const e=get('ort-1','ort-above');
 assert.match(e.passage,/berührt ihn nicht/);
 assert.match(e.passageZh,/没有碰到桌子/);
 assert.equal(checkAnswer(e,2),true);
});
test('C09 correct definitions at intermediate stops, word offsets and media valid',()=>{
 for(const [id,phrase] of [['d14-redaktion-03-a','Ankunft: Der Zug kommt am Bahnhof an.'],['d14-redaktion-03-b','Abfahrt: Der Zug fährt am Bahnhof ab.']]){
  const e=get('lernweg-tag-14',id);
  assert.equal(e.prompt,phrase);
  assert.match(e.help,/Zwischenbahnhöfen/);
  assert.match(e.helpZh,/中途停靠站/);
  assert.equal(e.audio,undefined,'no unmatched full sentence clip');
  for(const w of e.words){
   assert.equal(e.prompt.slice(w.start,w.start+w.text.length),w.text);
   for(const clip of Object.values(w.audio??{}))if(typeof clip==='string')assert.ok(existsSync(new URL('../'+clip,import.meta.url)));
  }
 }
});
test('C10 example supplies morning doctor appointment and arranged evening meeting',()=>{
 const e=get('lernweg-tag-08','d08-web-write');
 assert.match(e.solution,/morgens.*Arzttermin.*abends.*treffe ich mich mit Anna/);
 assert.match(e.solutionZh,/约了医生.*约了安娜见面/);
});
test('C11 opt-in sentence positions capitalize both valid starts without changing grading',()=>{
 const e=get('finder-06','a1-alltag-f06');
 for(const [order,expected] of [[[2,3,1,0],'Heute fährt meine Schwester mit dem Bus'],[[1,3,2,0],'Meine Schwester fährt heute mit dem Bus']]){
  assert.equal(checkAnswer(e,order),true);
  assert.equal(order.map((o,pos)=>orderOptionText(e,o,pos)).join(' '),expected);
 }
 assert.equal(checkAnswer(e,[1,2,3,0]),false);
 assert.equal(orderOptionText({options:[{text:'heute'}]},0,0),'heute');
});
const index={all:[...numberIds].map(key=>({key}))};
const rows=resolveNumberGroups(index).flatMap(g=>g.rows);
test('M01 IVR keys have bilingual menu labels and not phone numbers',()=>{
 for(const id of ['m02-l01-lh1','m02-l01-lh2']){
  const r=rows.find(r=>r.key==='a1-m02-l01/'+id);
  assert.match(r.numberLabel[0],/Menütaste/);assert.match(r.numberLabel[1],/语音菜单按键/);
  assert.doesNotMatch(r.numberLabel[1],/电话号码/);
 }
});
test('M05 safe number word aliases use source cards only, not assessed answers',()=>{
 const expect=new Map([['achtzehn','lernweg-tag-02/d02-m01-l03-listen-frage'],['achtzig','lernweg-tag-02/d02-m01-l03-listen-wort1'],['zwei','lernweg-tag-03/d03-m02-l01-review-wort1'],['fünfte','lernweg-tag-05/d05-redaktion-01-a']]);
 for(const [alias,key] of expect)assert.ok(rows.find(r=>r.key===key).numberAliases.includes(alias));
 for(const r of rows.filter(r=>r.numberAliases.length)){
  const [s,id]=r.key.split('/');assert.equal(get(s,id).type,'card');
 }
 assert.equal(rows.length,numberIds.size);
});
