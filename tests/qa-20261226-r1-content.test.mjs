import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {validateCatalogue,validateSet,checkAnswer,findSets} from '../modules/study/model.js';

const root=new URL('../',import.meta.url),json=n=>JSON.parse(readFileSync(new URL(n,root)));
const fixture=json('tests/fixtures/qa-r1-content.json');
const catalogue=validateCatalogue(json('inhalte/lernen/katalog.json'));
const sets=new Map(catalogue.map(s=>[s.id,validateSet(json('inhalte/lernen/sets/'+s.file),s)]));
const entry=(s,id)=>{const e=sets.get(s)?.find(e=>e.id===id);assert.ok(e,s+'/'+id);return e;};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

test('C-R1-01 links the exact 33 independently identified existing normal/slow pairs, preserving rate and prompt',()=>{
 assert.equal(fixture.audioRows.length,33);
 const texts=new Set(),paths=new Set();
 for(const row of fixture.audioRows){
  const target=entry(row.targetSet,row.targetId),source=entry(row.sourceSet,row.sourceId);
  assert.equal(target.type,'card'); assert.equal(source.type,'card'); assert.equal(target.prompt,row.text);assert.equal(source.prompt,row.text);
  assert.deepEqual(target.audio,source.audio,row.targetId);
  assert.equal(target.audio.normal,row.normal);assert.equal(target.audio.slow,row.slow);assert.equal(String(target.audio.slowRate??''),row.slowRate);
  texts.add(row.text);
  for(const file of [row.normal,row.slow]){
   assert.match(file,/^medien\/lernen\/[a-f0-9]{64}\.wav$/);
   if(!paths.has(file))assert.equal(sha(readFileSync(new URL(file,root))),file.split('/').at(-1).slice(0,-4));
   paths.add(file);
  }
 }
 assert.equal(texts.size,30);assert.equal(paths.size,60);
});

test('C-R1-02 bilingual reading context gives both platforms and preserves listening variant hidden announcement',()=>{
 const reading=entry('lernnetz-transfer','transfer-gleis-nachricht'),listening=entry('lernnetz-transfer','transfer-gleis-nachricht-hoeren');
 assert.match(reading.passageZh,/原时刻表：波恩，14:40，6 号站台。/);
 assert.match(reading.passageZh,/新广播：今天14:40开往波恩的列车改从4号站台发车，发车时间不变。/);
 assert.match(reading.passage,/Gleis vier/); assert.match(reading.solution,/Gleis 4/);
 assert.equal(listening.passageZh,'原时刻表：波恩，14:40，6 号站台。'); assert.equal(listening.listeningSelfCheck,true);
 assert.match(listening.transcript,/Gleis vier/);
});

test('C-R1-03/TM07 exact 9 tips plus phrase IPA reconciled with no stale contradictory phonetic strings',()=>{
 assert.equal(fixture.ipaRows.length,9);
 for(const [s,id,index,text,before,after]of fixture.ipaRows){
  const w=entry(s,id).words[index];assert.equal(w.text,text);assert.equal(w.ipa,after);assert.notEqual(w.ipa,before);
  if(text.toLocaleLowerCase('de')==='vor')assert.equal(after,'foːɐ̯');
  if(text==='Wohin')assert.equal(after,'voˈhɪn');
  if(text==='Datum')assert.equal(after,'ˈdaːtʊm');
 }
 assert.equal(entry('lernweg-tag-08','d08-m02-l02-review-wort1').ipa,'ˈfiːɾtəl foːɐ̯');
 for(const [,entries] of sets)for(const e of entries)for(const w of e.words??[]) assert.ok(!['ˈdɑtuːm','voːhˈiːn','ˈfɔɾ'].includes(w.ipa),e.id);
});

test('TM06 imported module noun-only IPA gets explicit noun scope without phonetic mutation',()=>{
 assert.equal(fixture.nounRows.length,38);
 for(const [s,id,index,text,ipa]of fixture.nounRows){
  const word=entry(s,id).words[index];assert.equal(word.text,text);assert.equal(word.ipa,ipa);assert.equal(word.ipaScope,'noun');
 }
 assert.equal(entry('module-familie','familie-word-1').words[0].ipaScope,'noun'); // existing, untouched
});

test('TM08 exact authored equivalents for 3.20 Euro; neighbouring amounts still incorrect',()=>{
 const amount=entry('finder-01','a1-alltag-e04');
 for(const a of ['3,20','3,2','3.20','3.2','3,20 €','3.20 Euro','3,2 EUR','3.2 Euro','3,2 Euro'])assert.equal(checkAnswer(amount,a),true,a);
 for(const a of ['3,02 Euro','3,30 Euro','3.02','32 Euro','3 Euro','3,20 CHF',''])assert.equal(checkAnswer(amount,a),false,a);
});

test('UI06 ordinary course directory supports umlaut alternatives without broadening exact grading',()=>{
 for(const q of ['hören','hoeren','horen','HÖREN!'])assert.deepEqual(findSets(catalogue,'ueben',q).map(s=>s.id),['a1-m12-l01']);
 for(const q of ['E-Mail','E Mail','E‐Mail','E‑Mail','E–Mail'])assert.deepEqual(findSets(catalogue,'ueben',q).map(s=>s.id),['a1-m01-l03']);
 assert.deepEqual(findSets(catalogue,'ueben','nichtvorhanden123'),[]);
 const example=[{area:'ueben',title:'Höflich öffnen',zh:'礼貌',topic:'Straße'}];
 for(const q of ['höflich öffnen straße','hoeflich oeffnen strasse','hoflich offnen strasse','礼貌'])assert.equal(findSets(example,'ueben',q).length,1,q);
 assert.equal(findSets(example,'lernweg','hoflich').length,0);
 assert.equal(checkAnswer({type:'text',answers:['hören']},'horen'),false);
});
