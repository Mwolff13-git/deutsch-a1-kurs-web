import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {exercise} from '../modules/study/exercise.js';
import {checkAnswer,validateSet} from '../modules/study/model.js';

const sets = new URL('../inhalte/lernen/sets/',import.meta.url);
const json = async url => JSON.parse(await readFile(url,'utf8'));
const ordinary = entry => ['choice','listen'].includes(entry.type) && entry.options?.length;

test('Lernweg days 6–30 provide Chinese labels for every ordinary choice and listening option', async () => {
  const catalogue = await json(new URL('../katalog.json',sets));
  const files = (await readdir(sets)).filter(name => /^lernweg-tag-\d\d\.json$/.test(name) && Number(name.slice(-7,-5))>=6);
  let count=0, labels=0;
  for (const name of files) {
    const set = await json(new URL(name,sets));
    validateSet(set,catalogue.sets.find(row => row.file===name));
    for (const entry of set.entries.filter(ordinary)) {
      count++;
      for (const option of entry.options) {
        assert.ok(typeof option.zh==='string' && option.zh.trim(),`${set.id}/${entry.id}: ${option.text}`);
        labels++;
      }
    }
  }
  assert.ok(files.length>=23 && count>=145 && labels>=435,`coverage: ${files.length} sets, ${count} tasks, ${labels} options`);
});

class Element {
  constructor(tag) { this.tag=tag; this.childNodes=[]; this.textContent=''; this.dataset={}; this.events={}; }
  append(...children) { this.childNodes.push(...children); }
  replaceChildren(...children) { this.childNodes=children; }
  setAttribute() {}
  removeAttribute(key) { if(key==='data-choice-result') delete this.dataset.choiceResult; }
  addEventListener(name,fn) { this.events[name]=fn; }
}

test('a translated listening question uses bilingual buttons without revealing the correct option or unlocking audio', async () => {
  const set = await json(new URL('lernweg-tag-06.json',sets));
  const entry = set.entries.find(x=>x.id==='d06-m04-l02-listen-quiz');
  const prev=globalThis.document, results=[];
  globalThis.document={createElement:tag=>new Element(tag)};
  try {
    const root=new Element('root');
    const unlock=exercise(entry,root,{unlocked:false,onResult:x=>results.push(x)});
    const [choices,result]=root.childNodes;
    assert.equal(choices.childNodes.length,3);
    for(const button of choices.childNodes){
      const original=entry.options.find(o=>o.text===button.textContent);
      assert.equal(button.childNodes.at(-1).textContent,original.zh);
      assert.equal(button.childNodes.at(-1).lang,'zh-Hans');
      assert.equal(button.disabled,true);
      assert.equal(button.dataset.choiceResult,undefined);
    }
    assert.equal(result.childNodes.length,0);
    assert.deepEqual(results,[]);
    unlock();
    assert.ok(choices.childNodes.every(button=>button.disabled===false));
    for(const button of choices.childNodes){
      const i=entry.options.findIndex(option=>option.text===button.textContent);
      button.events.click();
      assert.equal(results.at(-1),checkAnswer(entry,i)?'correct':'attempted');
    }
  } finally { globalThis.document=prev; }
});
