import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {exercise} from '../modules/study/exercise.js';
import {answerFeedback,checkAnswer} from '../modules/study/model.js';

const cases = [
  ['d01-q3',[0],/\bMia\b/i,/Mia/i],
  ['d01-q5-transfer',[2],/China/i,/中国/],
  ['d01-q7',[1],/Berlin/i,/柏林/],
  ['d02-redaktion-03-quiz',[0,2],/\bW\b/,/\bW\b/],
  ['d02-redaktion-03-quiz-transfer',[0,1],/\bV\b/,/\bV\b/],
  ['d02-m01-l03-listen-quiz',[0,1],/achtzehn|\b18\b/i,/十八|\b18\b/],
  ['d02-m01-l03-read-quiz',[0,1],/E-Mail/i,/电子邮件/],
  ['d03-m10-l01-listen-quiz',[0],/Bonn/i,/波恩/],
  ['d03-m10-l01-read-quiz',[0,2],/Mittwoch/i,/星期三|周三/],
  ['d04-m09-l01-listen-quiz',[0,1],/\bKoch\b/i,/厨师/],
  ['d04-m09-l01-review-quiz',[1,2],/Köchin/i,/女厨师|Köchin/i],
  ['d05-redaktion-01-quiz',[1,2],/\bMai\b/i,/五月|5\s*月/],
  ['d05-redaktion-01-quiz-transfer',[1,2],/\bJuni\b/i,/六月|6\s*月/],
  ['d05-m02-l04-listen-quiz',[0],/\bMai\b|\b05\b/i,/五月|5\s*月|\b05\b/],
  ['d05-m02-l04-read-quiz',[0,2],/Mittwoch/i,/星期三|周三/],
  ['d05-m02-l04-review-quiz',[0],/Freitag/i,/星期五|周五/],
];
const entries = new Map();
for (const day of ['01','02','03','04','05']) {
  const set = JSON.parse(await readFile(
    new URL('../inhalte/lernen/sets/lernweg-tag-'+day+'.json',import.meta.url)));
  for (const e of set.entries) entries.set(e.id,e);
}

test('26 Lernweg distractors keep a bilingual hint without stating the keyed answer', () => {
  assert.equal(cases.length,16);
  assert.equal(cases.reduce((total,[,indices])=>total+indices.length,0),26);
  for (const [id,indices,solutionDe,solutionZh] of cases) {
    const e = entries.get(id);
    assert.ok(e && ['listen','choice'].includes(e.type),id);
    for (const index of indices) {
      assert.equal(checkAnswer(e,index),false,id);
      const note = answerFeedback(e,false,index);
      assert.ok(note?.de?.trim(),id);
      assert.match(note.zh,/\p{Script=Han}/u,id);
      assert.doesNotMatch(note.de,solutionDe,id);
      assert.doesNotMatch(note.zh,solutionZh,id);
    }
    assert.equal(checkAnswer(e,e.correct[0]),true,id);
    assert.ok(answerFeedback(e,true,e.correct[0])?.de,id);
  }
});

class Element extends EventTarget {
  constructor(tag){super();this.tag=tag;}
  children=[];textContent='';dataset={};open=false;disabled=false;
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;this.textContent='';}
  get childNodes(){return this.children;}
  setAttribute(){}
  removeAttribute(){}
  *nodes(tag){if(this.tag===tag)yield this;for(const el of this.children)if(el instanceof Element)yield* el.nodes(tag);}
  click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
}
test('production rendering shows the clicked hint, but keeps the answer disclosure closed', t => {
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  globalThis.document={createElement:(tag)=>new Element(tag)};
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document;});
  for (const [id,indices] of cases) {
    const e=entries.get(id), root=new Element('article'), results=[];
    const listen=e.type==='listen';
    const unlock=exercise(e,root,{unlocked:!listen,onResult:r=>results.push(r)});
    const buttons=[...root.nodes('button')];
    const choose=(i)=>buttons.find(b=>b.textContent===e.options[i].text).click();
    assert.equal([...root.nodes('details')].length,0,id);
    if(listen){choose(indices[0]);assert.deepEqual(results,[],id);unlock();}
    for (const index of indices) {
      choose(index);
      assert.equal(results.at(-1),'attempted',id);
      const note=[...root.nodes('p')].find(p=>p.className==='study-option-feedback');
      assert.equal(note.textContent,e.options[index].feedback.de,id);
      const zh=[...note.nodes('span')][0];
      assert.equal(zh.textContent,e.options[index].feedback.zh,id);
      assert.equal(zh.lang,'zh-Hans',id);
      const disclosure=[...root.nodes('details')].find(el=>el.children[0].textContent==='Lösung ansehen');
      assert.equal(disclosure.open,false,id);
      assert.equal(disclosure.children[1].textContent,e.correct.map(i=>e.options[i].text).join(' / '),id);
    }
    choose(e.correct[0]);
    assert.equal(results.at(-1),'correct',id);
    assert.equal([...root.nodes('details')].some(el=>el.children[0].textContent==='Lösung ansehen'),false,id);
  }
});
