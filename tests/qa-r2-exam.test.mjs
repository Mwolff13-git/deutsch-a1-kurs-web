import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createExamAnswerDraft} from '../modules/study/exam-answer-draft.js';
import {createExamAttempts,examSetFingerprint} from '../modules/study/exam-attempts.js';
import {renderExamAttempt,renderExamReview} from '../modules/study/exam-attempt-ui.js';

const load = model => JSON.parse(readFileSync(new URL('../inhalte/lernen/sets/pruefungstraining-modell-'+model+'.json', import.meta.url)));
function storageFixture() {
  let value = null, unavailable = false;
  const storage={
    getItem(){ if(unavailable)throw Error('Storage unavailable'); return value; },
    setItem(_key,next){ value=String(next); },
    removeItem(){ value=null; },
  };
  return {storage,store:createExamAttempts({storage,coordinate:async action=>action()}),
    raw:()=>value,availability:available=>{unavailable=!available;}};
}
function warned(target) {
  const event=new Event('beforeunload',{cancelable:true});
  // Node's ordinary Event is not a BeforeUnloadEvent; give it the mutable
  // returnValue property the browser supplies on BeforeUnloadEvent.
  Object.defineProperty(event,'returnValue',{value:undefined,writable:true});
  target.dispatchEvent(event);
  if(event.defaultPrevented)assert.equal(event.returnValue,true);
  return event.defaultPrevented;
}
function setupDOM(t,storage) {
  const events=new EventTarget();
  class Element extends EventTarget {
    constructor(tag){super();this.tag=tag;this.dataset={};this.children=[];this.ownText='';this.value='';this.defaultValue='';}
    set textContent(value){this.ownText=value;this.children=[];}
    get textContent(){return this.ownText+this.children.map(c=>c?.textContent??c).join('');}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=[];this.ownText='';this.append(...children);}
    setAttribute(){}
    focus(){}
    get isConnected(){return true;}
    querySelectorAll(selector){
      const tags=selector.split(',').map(tag=>tag.trim());
      return this.children.filter(c=>c instanceof Element).flatMap(c=>[
        ...(tags.includes(c.tag)||tags.some(x=>x.startsWith('.')&&c.className===x.slice(1))?[c]:[]),
        ...c.querySelectorAll(selector),
      ]);
    }
    querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
    reset(){for(const input of this.querySelectorAll('input, textarea'))input.value=input.defaultValue;}
  }
  const bindings={window:events,document:{createElement:name=>new Element(name),body:{hasAttribute:()=>false}},
    localStorage:storage,location:new URL('https://example.test/'),
    addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events)};
  const old=Object.fromEntries(Object.keys(bindings).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const [key,value] of Object.entries(bindings))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  t.after(()=>{for(const [key,descriptor] of Object.entries(old)){
    if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }});
  return {events,Element};
}

test('R2-E01 dirty draft warning remains across cleanup and blocked route, then clears only after explicit discard or save', async t=>{
  const {store,storage,raw}=storageFixture(),{events,Element}=setupDOM(t,storage);
  const draft=createExamAnswerDraft({warningTarget:events}),page=new Element('main'),dispose=[];
  const set=load('a'),entry=set.entries.find(e=>e.id==='modell-a-schreiben');
  const fingerprint=await examSetFingerprint(set.entries);
  await store.start(set.id,set.entries.map(e=>e.id),fingerprint);
  await store.go(store.snapshot().current,set.entries.indexOf(entry));
  const state=store.snapshot();
  const mount=()=>renderExamAttempt(page,{set,entries:set.entries,fingerprint,state,store,draft,dispose,mediaFig:()=>null,move:false,redraw:()=>{}});
  draft.reconcile(state);mount();
  assert.equal(warned(events),false);
  const initial=raw(),answer='Unstored synthetic draft';
  page.querySelector('textarea').value=answer;
  page.querySelector('form').dispatchEvent(new Event('input'));
  assert.equal(warned(events),true);
  assert.equal(raw(),initial,'raw draft must never reach localStorage before save');
  for(const cleanup of dispose.splice(0))cleanup();
  draft.reconcile(store.snapshot());page.replaceChildren(new Element('h2'));
  assert.ok(draft.forQuestion(state.current,entry.id).read());
  assert.equal(warned(events),true,'closed active renderer cannot clear the document warning');
  mount();
  assert.equal(page.querySelector('textarea').value,answer);
  const discard=page.querySelectorAll('button').find(b=>b.textContent.includes('Änderungen verwerfen'));
  discard.dispatchEvent(new Event('click'));
  assert.equal(warned(events),false);
  assert.equal(raw(),initial);
  page.querySelector('textarea').value='Approved synthetic answer';
  page.querySelector('form').dispatchEvent(new Event('input'));
  assert.equal(warned(events),true);
  assert.equal((await store.answer(state.current,entry.id,['Approved synthetic answer'])).ok,true);
  draft.reconcile(store.snapshot());
  assert.equal(warned(events),false);
  assert.deepEqual(store.snapshot().current.answers[entry.id],['Approved synthetic answer']);
  assert.equal(draft.forQuestion(state.current,entry.id).read(),undefined);
});

test('R2-E01 warning persists on temporary unavailable state and clears on scope invalidation or pagehide',async()=>{
  const {storage,store,availability,raw}=storageFixture(),events=new EventTarget();
  const draft=createExamAnswerDraft({warningTarget:events});
  const fingerprint='1'.repeat(64),set='pruefungstraining-modell-a';
  await store.start(set,['a','b'],fingerprint);
  const old=store.snapshot();
  draft.reconcile(old);draft.forQuestion(old.current,'a').write(0);
  assert.equal(warned(events),true,'radio option zero is a real draft');
  const original=raw();availability(false);draft.reconcile(store.snapshot());
  assert.equal(draft.forQuestion(old.current,'a').read(),undefined);
  assert.equal(warned(events),true,'unknown scope does not prove loss of unsaved answer');
  availability(true);draft.reconcile(store.snapshot());
  assert.deepEqual(draft.forQuestion(old.current,'a').read(),{value:0});
  assert.equal(raw(),original);
  await store.go(old.current,1);draft.reconcile(store.snapshot());
  assert.equal(warned(events),false);
  draft.forQuestion(old.current,'a').write(1);
  assert.equal(warned(events),false,'stale question cannot re-arm warning');
  let next=store.snapshot();draft.forQuestion(next.current,'b').write(1);
  assert.equal(warned(events),true);
  await store.pause(next.current);draft.reconcile(store.snapshot());
  assert.equal(warned(events),false);
  await store.resume(store.snapshot().current);next=store.snapshot();draft.reconcile(next);
  draft.forQuestion(next.current,'b').write(0);assert.equal(warned(events),true);
  draft.clear();assert.equal(warned(events),false,'pagehide clears memory and removes warning');
  draft.reconcile(store.snapshot());assert.equal(draft.forQuestion(next.current,'b').read(),undefined);
  draft.forQuestion(next.current,'b').write(1);assert.equal(warned(events),true);
  await store.abort(next.current);draft.reconcile(store.snapshot());assert.equal(warned(events),false);
});

test('R1-E01 residual: all 10 authored Chinese form labels appear beside solutions only in valid review',async t=>{
  const {storage}=storageFixture(),{Element}=setupDOM(t,storage);let count=0;
  for(const model of ['a','b']){
    const set=load(model),entry=set.entries.find(e=>e.type==='form'),fingerprint=await examSetFingerprint(set.entries);
    const page=new Element('main'),attempt={id:'try-'+model,setId:set.id,fingerprint,status:'completed',revision:1,
      entries:set.entries.map(e=>e.id),index:set.entries.indexOf(entry),results:Object.fromEntries(set.entries.map(e=>[e.id,'correct']))};
    const props={set,entries:set.entries,fingerprint,attempt,key:entry.id,mediaFig:()=>null,move:false};
    renderExamReview(page,{...props,allowed:()=>false});
    assert.equal(page.querySelectorAll('p').filter(p=>p.className==='study-answer').length,0);
    renderExamReview(page,{...props,attempt:{...attempt,status:'active'},allowed:()=>true});
    assert.equal(page.querySelectorAll('p').filter(p=>p.className==='study-answer').length,0);
    renderExamReview(page,{...props,allowed:()=>true});
    for(const field of entry.fields){
      const line=page.querySelectorAll('p').find(p=>p.textContent.startsWith(field.label+': '+field.answers.join(' / ')));
      assert.ok(line,'exact German response remains visible');
      const translation=line.querySelector('span');
      assert.equal(translation.textContent,field.zh);
      assert.equal(translation.lang,'zh-Hans');
      count++;
    }
  }
  assert.equal(count,10);
});
