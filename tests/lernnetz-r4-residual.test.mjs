import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {openTraining} from '../verben/modules/grammar-training.js';
import {checkAnswer} from '../modules/study/model.js';

const data=name=>JSON.parse(readFileSync(new URL('../inhalte/lernen/sets/'+name+'.json',import.meta.url),'utf8')).entries;

test('day 21 names a duration in both languages and stays a reading replacement',()=>{
  const e=data('lernweg-tag-21').find(e=>e.id==='d21-transfer-audio-quiz');
  assert.equal(e.prompt,'Wie lange dauert der Kurs?');
  assert.equal(e.zh,'课程持续多久？');
  assert.equal(e.helpZh,'请阅读文字，选择课程的时长。');
  assert.equal(e.readingFallback,true);
  assert.equal(e.audio,undefined);
  assert.deepEqual(e.options.map(o=>o.text),['Zwei Stunden.','Eine Minute.','Eine Stunde.']);
  assert.deepEqual(e.correct,[2]);
  const app=readFileSync(new URL('../modules/study/app.js',import.meta.url),'utf8');
  assert.match(app,/if\(e\.readingFallback\).*Lesevariante: Lies den Text.*阅读版：请阅读文字/);
});

test('only definite-article nouns require the article explicitly and scoring stays strict',()=>{
  const entries=data('themenwortschatz-abruf');
  const nouns=entries.filter(e=>e.answers.every(a=>/^(der|die|das) \p{Lu}/u.test(a)));
  assert.equal(entries.length,21);
  assert.equal(nouns.length,12);
  for(const e of entries){
    // Reviewed V4 recall repair: this one ambiguous action is disambiguated.
    if(e.id==='orig-9c6aa9a233f93a4736a0-abruf'){
      assert.equal(e.prompt,'Schreibe das deutsche Verb für die Handlung an einer Tür oder einem Fenster. · 打开（门或窗）');
      assert.equal(e.zh,'请写出表示打开门或窗的德语动词。');
      assert.equal(e.passageZh,'打开（门或窗）');
      assert.equal(checkAnswer(e,'aufmachen'),true);
      assert.equal(checkAnswer(e,'anmachen'),false);
      assert.equal(checkAnswer(e,'aufschließen'),false);
      continue;
    }
    assert.equal(e.prompt, (nouns.includes(e)?'Schreibe das deutsche Nomen mit dem bestimmten Artikel.':'Schreibe den deutschen Ausdruck.')+' · '+e.passageZh);
    assert.equal(e.zh,nouns.includes(e)?'请写出对应的德语名词，并写上正确的定冠词（der、die 或 das）。':'请写出对应的德语表达。');
  }
  const bank=nouns.find(e=>e.solution==='die Bank');
  assert.equal(checkAnswer(bank,'Bank'),false);
  assert.equal(checkAnswer(bank,'die Bank'),true);
  assert.equal(checkAnswer(bank,'der Bank'),false);
});

test('Kurs IPA on card and word tip matches reviewed short-u form',()=>{
  const e=data('lernweg-tag-18').find(e=>e.id==='d18-m09-l03-review-wort1');
  assert.equal(e.ipa,'dɛɾ kʊʁs');
  assert.equal(e.words.find(w=>w.text==='Kurs').ipa,'kʊʁs');
  assert.equal(e.words.find(w=>w.text==='der').ipa,'deːɐ̯');
});

const q={topic:'Regelmäßige Verben',de:'Ich _____ Deutsch.',cn:'我学习德语。',choices:['lerne','lernst','lernen'],answer:'lerne',ex:'Nach ich steht hier -e.',zh:'词尾是 -e。'};
function markup(hasAudio){
  const node=()=>({setAttribute(){},focus(){},classList:{add(){}},querySelector(){return this;}});
  const next={...node(),hidden:true},status={innerHTML:''};
  const choices=q.choices.map(node);
  const mount={querySelector:s=>s==='.grammar-next'?next:s==='[role=status]'?status:node(),querySelectorAll:()=>choices};
  const ui={esc:s=>s.replaceAll('"','&quot;'),hasAudio,audio:s=>'<button data-action="audio">'+s+'</button>'};
  openTraining(mount,[q],'v17-1',()=>true,()=>{},true,()=>{},ui);
  return {before:mount.innerHTML,choices,status};
}
test('grammar training uses existing inline tips in the visible gap stem and reveals resolved sentence only after grading',()=>{
  const t=markup(s=>s==='Ich lerne Deutsch.');
  assert.match(t.before,/data-grammar-wordtips/);
  assert.match(t.before,/data-spoken="Ich"/);
  assert.match(t.before,/data-spoken="Deutsch"/);
  assert.doesNotMatch(t.before,/data-spoken="lerne"|Ich lerne Deutsch\.|data-action="audio"/);
  t.choices[1].onclick();
  assert.match(t.status.innerHTML,/Richtig ist: lerne/);
  assert.match(t.status.innerHTML,/data-spoken="lerne"/);
  assert.match(t.status.innerHTML,/data-action="audio">Ich lerne Deutsch\.<\/button>/);
  const absent=markup(()=>false);
  absent.choices[0].onclick();
  assert.doesNotMatch(absent.status.innerHTML,/data-action="audio"/);
});
