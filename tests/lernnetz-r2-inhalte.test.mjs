import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {answerFeedback,checkAnswer,validateSet} from '../modules/study/model.js';
import {stage} from '../tools/stage-study-content.mjs';

async function source(set){
  return JSON.parse(await readFile(new URL('../inhalte/lernen/sets/'+set+'.json',import.meta.url)));
}
const entry=async(set,id)=>(await source(set)).entries.find(e=>e.id===id);
const word=(e,text)=>e.words.find(w=>w.text===text);

test('Termine asks for input, not a non-existent choice, and keeps its answers',async()=>{
  const data=await entry('module-termine','termine-quarter');
  assert.match(data.prompt,/Schreib den Wochentag/);
  assert.match(data.zh,/写出星期几/);
  assert.equal(checkAnswer(data,['Mittwoch','14:15 Uhr']),true);
  assert.equal(checkAnswer(data,['Dienstag','14:15 Uhr']),false);
});

test('Both open writing exercises supply exactly three bilingual goals before their unchanged example',async()=>{
  for(const id of ['a1-d-w2-01','a1-d-w2-02']){
    const e=await entry('finder-41',id);
    assert.deepEqual(e.goals.map(g=>g.de),e.criteria);
    assert.equal(e.goals.length,3);
    assert.ok(e.goals.every(g=>/\p{Script=Han}/u.test(g.zh)&&!e.solution.includes(g.de)));
  }
});

test('Verified noun-only IPA survives staging; full pronunciation is not invented',async()=>{
  const datasets=await Promise.all(['module-kennenlernen','module-familie'].map(source));
  const staged=stage([{schemaVersion:1,sets:datasets}]);
  for(const [idx,id,text,ipa] of [[0,'kennenlernen-word-3','die Stadt','ʃtat'],[1,'familie-word-1','der Bruder','ˈbʁuːdɐ']]){
    const payload=staged.sets[idx].payload;
    const e=payload.entries.find(v=>v.id===id);
    assert.deepEqual({ipa:word(e,text).ipa,scope:word(e,text).ipaScope},{ipa,scope:'noun'});
    const broken={...e,words:[{text,zh:'词',ipaScope:'noun'}]};
    assert.throws(()=>validateSet({...payload,entries:[broken]},{id:payload.id,count:1}),/Invalid word tips/);
  }
});

test('Both library copies preserve their respective answers and refer to the Lesekarte',async()=>{
  for(const [set,id,index] of [['a1-m12-l03','m12-l03-read',1],['lernweg-tag-24','d24-m12-l03-read-quiz',0]]){
    const e=await entry(set,id);
    assert.deepEqual(e.correct,[index]);
    assert.equal(e.options[index].text,'Den Wohnort.');
    assert.match(answerFeedback(e,true,index).de,/Für die Lesekarte/);
    assert.match(answerFeedback(e,true,index).zh,/借书证.*居住地/);
  }
});

test('The three IPA corrections agree with existing card/reference text',async()=>{
  for(const id of ['d02-redaktion-01-b','d02-m01-l04-listen-wort1']){
    const e=await entry('lernweg-tag-02',id);
    assert.equal(word(e,'buchstabieren').ipa,'buːxʃtaˈbiːʁən');
    assert.match(e.ipa,/buːxʃtaˈbiːʁən/);
  }
  const stop=await entry('lernweg-tag-11','d11-m06-l02-listen-wort1');
  assert.equal(stop.ipa,'diː ˈhaltəˌʃtɛlə');
  assert.equal(stop.ipa,stop.words.map(w=>w.ipa).join(' '));
});

test('Both fixed-time contexts use tomorrow and at; the shoe rule asks only what the text forbids',async()=>{
  for(const [set,id] of [['lernweg-tag-19','d19-redaktion-03-b'],['lernweg-tag-30','d30-redaktion-02-b']]){
    const e=await entry(set,id);
    assert.equal(word(e,'Morgen').zh,'明天');
    assert.equal(word(e,'um').zh,'在……点（表示具体时间）');
  }
  const h=await entry('finder-04','a1-alltag-h03');
  assert.match(h.prompt,/Sonntagabend beachten/);
  assert.match(h.zh,/周日晚上要注意什么/);
  assert.match(h.passage,/keine Schuhe vor die Tür/);
  assert.deepEqual(h.correct,[0]);
  assert.deepEqual(h.options[0],{text:'Keine Schuhe vor die Tür stellen.',zh:'不要把鞋放在门外。'});
});
