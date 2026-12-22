import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {test} from 'node:test';
import {answerFeedback,checkAnswer,findSets} from '../modules/study/model.js';
import {findCourseModuleRows} from '../modules/study/course-dashboard-model.js';
import {exercise} from '../modules/study/exercise.js';

const root=new URL('../',import.meta.url);
const read=async p=>JSON.parse(await readFile(new URL(p,root)));
const data=async set=>read('inhalte/lernen/sets/'+set+'.json');
const entry=async(set,id)=>(await data(set)).entries.find(e=>e.id===id);
const hash=async path=>createHash('sha256').update(await readFile(new URL(path,root))).digest('hex');

test('all 14 module writing tasks retain matching positional Chinese criteria',async()=>{
  const dir=new URL('inhalte/lernen/sets/',root);
  const sets=await Promise.all((await readdir(dir)).filter(name=>/^module-.*\.json$/.test(name)).map(name=>read('inhalte/lernen/sets/'+name)));
  const bilingual=sets.flatMap(set=>set.entries).filter(e=>['self','form'].includes(e.type)&&e.criteriaZh);
  assert.equal(bilingual.length,14);
  for(const e of bilingual){
    assert.equal(e.criteria.length,e.criteriaZh.length,e.id);
    assert.ok(e.criteriaZh.every(line=>/\p{Script=Han}/u.test(line)),e.id);
  }
});

class Element extends EventTarget{
  constructor(tag){super();this.tag=tag;}
  children=[];textContent='';dataset={};disabled=false;open=false;value='';
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.textContent='';this.children=nodes;}
  get childNodes(){return this.children;}
  setAttribute(){}
  removeAttribute(){}
  focus(){}
  *nodes(tag){if(this.tag===tag)yield this;for(const e of this.children)if(e instanceof Element)yield* e.nodes(tag);}
  get text(){return this.textContent+this.children.map(e=>e instanceof Element?e.text:e).join('');}
  requestSubmit(){this.dispatchEvent(new Event('submit',{cancelable:true}));}
  click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
}

test('termine-quarter adopts only its byte-matched transcript and reveals it after a nonblank submission',async t=>{
  const got=await entry('module-termine','termine-quarter');
  const prior=await entry('finder-13','a1-alltag-u04');
  assert.deepEqual(got.audio,prior.audio);
  assert.deepEqual(got.transcript,prior.transcript);
  for(const path of Object.values(got.audio))assert.equal(await hash(path),path.split('/').at(-1).split('.')[0]);
  const restore=Object.getOwnPropertyDescriptor(globalThis,'document');
  globalThis.document={createElement:tag=>new Element(tag)};
  t.after(()=>{if(restore)Object.defineProperty(globalThis,'document',restore);else delete globalThis.document;});
  const box=new Element('article'),results=[];
  const unlock=exercise(got,box,{unlocked:false,onResult:result=>results.push(result)});
  const form=[...box.nodes('form')][0],inputs=[...box.nodes('input')];
  const transcript=()=>[...box.nodes('details')].find(node=>node.text.startsWith('Hörtext anzeigen'));
  inputs[0].value='Mittwoch';inputs[1].value='14:15 Uhr';
  form.requestSubmit();
  assert.equal(transcript(),undefined);
  assert.deepEqual(results,[]);
  unlock();
  inputs[1].value='  ';
  form.requestSubmit();
  assert.equal(transcript(),undefined);
  assert.deepEqual(results,[]);
  inputs[1].value='14:15 Uhr';
  form.requestSubmit();
  assert.deepEqual(results,['correct']);
  assert.equal(transcript().open,false);
  assert.ok(transcript().text.endsWith(prior.transcript[0]));
});

test('mitmachen word tip references only the independently verified WAV for that word',async()=>{
  const got=await entry('themenwortschatz-m12','orig-39997b9cd40a3d22e674');
  const known=Object.values(await read('verben/data/v17-audio-coverage.json')).find(obj=>obj&&Object.hasOwn(obj,'mitmachen')).mitmachen;
  assert.equal(got.words[0].text,got.prompt);
  assert.deepEqual(got.words[0].audio,{normal:got.audio.normal});
  assert.equal(await hash('verben/'+known.path),known.sha256);
  assert.equal(await hash(got.words[0].audio.normal),known.sha256);
  assert.ok((await readFile(new URL('verben/audio-manifest.js',root),'utf8')).includes(JSON.stringify(known.path)));
});

test('wege-frame explains both distractors bilingually, without naming the correct direction',async()=>{
  const e=await entry('module-wege','wege-frame');
  assert.deepEqual(e.correct,[1]);
  for(const i of [0,2]){
    assert.equal(checkAnswer(e,i),false);
    const note=answerFeedback(e,false,i);
    assert.ok(note.de.match(new RegExp(e.options[i].text,'i')));
    assert.match(note.zh,/\p{Script=Han}/u);
    assert.doesNotMatch(note.de,/\blinks\b/i);
    assert.doesNotMatch(note.zh,/向左|左转/);
  }
  assert.equal(checkAnswer(e,1),true);
});

test('bakery reading exercises keep dialogue order without a leading answer quote',async()=>{
  const {entries}=await data('extra-m05-l02-bakery');
  assert.deepEqual(entries.map(e=>e.correct),[[1],[0],[2]]);
  assert.deepEqual(entries.map(e=>e.passage.split('\n').length),[2,2,3]);
  for(const e of entries){
    assert.match(e.passage,/^(Verkäufer|Kundin): „/);
    assert.match(e.passage.split('\n').at(-1),/^Kundin: „/);
  }
});

test('course and directory search accept umlaut aliases without changing answer comparison',()=>{
  const set={area:'ueben',title:'Hören in der Nähe',zh:'听力'};
  assert.deepEqual(findSets([set],'ueben','hoeren naehe'),[set]);
  assert.deepEqual(findSets([set],'ueben','听力'),[set]);
  const row={set,title:'Öffnen',titleZh:'打开'};
  assert.deepEqual(findCourseModuleRows([row],'oeffnen hoeren'),[row]);
  assert.equal(checkAnswer({type:'text',answers:['öffnen']},'oeffnen'),false);
});
