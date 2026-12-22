import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {isExamSet} from '../modules/study/exam-network-policy.js';
import {checkAnswer} from '../modules/study/model.js';
import {createWritingDrafts} from '../modules/study/writing-drafts.js';

const read=name=>JSON.parse(readFileSync(new URL('../inhalte/lernen/'+name+'.json',import.meta.url),'utf8'));
const entry=(set,id)=>read('sets/'+set).entries.find(e=>e.id===id);

test('named ordinary listening tasks translate the visible question without disclosing an answer',()=>{
  assert.deepEqual([
    ['a1-m01-l01','m01-l01-lh1','Wer ist heute neu im Kurs?','今天谁是班上的新同学？'],
    ['a1-m03-l02','m03-l02-lh1','Wann frühstückt die Person?','这个人几点吃早餐？'],
  ].map(([set,id,german,chinese])=>{
    const target=entry(set,id);
    assert.equal(target.prompt,german);
    assert.equal(target.zh,chinese);
    return target.options.some(option=>target.zh.includes(option.text.replace(/[.]$/u,'')));
  }),[false,false]);
});

test('Swiss/keyboard spelling alternatives are accepted only for explicitly curated task answers',()=>{
  for(const [set,id,canonical,variant] of [
    ['finder-30','a1-alltag-ad05','zurück','zurueck'],
    ['themenwortschatz-abruf','orig-d978f8816c7deee0aa1c-abruf','heiß','heiss'],
    ['themenwortschatz-abruf','orig-9c6aa9a233f93a4736a0-abruf','öffnen','oeffnen'],
  ]){
    const question=entry(set,id);
    assert.equal(question.answers[0],canonical);
    assert.equal(checkAnswer(question,variant),true);
    assert.equal(checkAnswer({...question,answers:[canonical]},variant),false);
  }
  assert.equal(checkAnswer({type:'text',answers:['schon']},'schön'),false);
});

test('every ordinary catalog form field has a Chinese label, including context-specific room labels',()=>{
  let checked=0;
  for(const set of read('katalog').sets.filter(row=>!isExamSet(row))){
    const catalog=read('sets/'+set.file.replace(/\.json$/u,''));
    for(const exercise of catalog.entries)for(const field of exercise.fields??[]){
      assert.ok(field.label.trim()&&field.zh?.trim(),[set.id,exercise.id,field.label].join('/'));
      checked++;
    }
  }
  assert.ok(checked>=199);
  assert.deepEqual(entry('a1-m01-l03','m01-l03-write').fields.slice(0,4).map(f=>f.zh),['名','姓','街道和门牌号','居住地']);
  assert.equal(entry('a1-m07-l04','m07-l04-write').fields.find(f=>f.label==='Zimmer').zh,'房间');
  assert.equal(entry('a1-m08-l02','m08-l02-write').fields.find(f=>f.label==='Zimmer').zh,'房型');
});

test('writing drafts are scoped, bounded, copied, clearable and in memory only',()=>{
  const drafts=createWritingDrafts(2);
  const a=drafts.forTask('one','same'),b=drafts.forTask('two','same'),c=drafts.forTask('two','different');
  const text=['original'];
  a.write(text);
  text[0]='replaced';
  const copy=a.read();
  copy[0]='mutated';
  assert.deepEqual(a.read(),['original']);
  assert.equal(b.read(),undefined);
  b.write(['second']);
  c.write(['third']);
  assert.equal(a.read(),undefined);
  assert.deepEqual(b.read(),['second']);
  b.write(['   ']);
  assert.equal(b.read(),undefined);
  drafts.clear();
  assert.equal(c.read(),undefined);
  assert.equal(createWritingDrafts().forTask('two','different').read(),undefined);
});
