import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readReleaseFile} from '../modules/study/release-files.js';
import {loadVerbBackupCorpus} from '../modules/study/course-site-backup.js';
import {createLearningProgress,canonicalTaskId,tracksSequenceActions,sequenceRunIdentity} from '../modules/study/learning-progress-v2.js';
import {courseProgressReadable,courseOverview,courseRoute,courseMixedObjectiveKeys,courseObjectiveKeys,resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
import {readPerformance} from '../modules/study/progress.js';
import {capabilityById} from '../modules/study/learning-capabilities-v1.js';
import {requiredSequenceResult,sequenceStepDone} from '../modules/study/learning-sequence-navigation.js';
import {studySequenceControls} from '../modules/study/learning-sequence-study-ui.js';
import {findCapabilities} from '../modules/study/skill-network-capabilities-ui.js';
import {renderExamAttempt} from '../modules/study/exam-attempt-ui.js';
import {createExamAnswerDraft} from '../modules/study/exam-answer-draft.js';
import {exercise} from '../modules/study/exercise.js';

const data=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const catalogue=data('inhalte/lernen/katalog.json').sets, byId=new Map(catalogue.map(set=>[set.id,set]));
const day=86_400_000, now=Date.UTC(2026,11,26);
function storageFixture(){
  const values=new Map();
  const storage={get length(){return values.size;},key:i=>[...values.keys()][i]??null,
    getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
  return {values,storage,progress:createLearningProgress({storage,now:()=>now}),peer:()=>createLearningProgress({storage,now:()=>now+1})};
}
function globals(t,bindings,settle){
  const restore=Object.fromEntries(Object.keys(bindings).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const [key,value] of Object.entries(bindings))Object.defineProperty(globalThis,key,{value,writable:true,configurable:true});
  t.after(async()=>{
    try { if(settle)await settle(); }
    finally {for(const [key,descriptor] of Object.entries(restore)){
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
    }}
  });
}
// The mounted capability detail lazily loads its real catalogue and
// renders task links from a body-read promise. In Node 22 reading the
// Response stream can outlive the assertions. Keep globals installed
// until every started body read and the resulting render microtasks settle.
function trackedCatalogueFetch(){
  const reads=[];
  return {
    fetch:async()=>{
      const response=Response.json(data('inhalte/lernen/katalog.json'));
      return {ok:response.ok,headers:response.headers,json(){
        const read=response.json();reads.push(read);return read;
      }};
    },
    settle:async()=>{
      const turn=()=>new Promise(resolve=>setImmediate(resolve));
      await turn();
      let count;
      do {
        count=reads.length;
        await Promise.all(reads);
        await turn();
      }while(count!==reads.length);
    },
  };
}
class Element extends EventTarget {
  constructor(tag){super();this.tag=tag;this.children=[];this.dataset={};this.attrs=new Map();this.hidden=false;this.disabled=false;this.value='';this.checked=false;this.defaultChecked=false;this.ownText='';this.style={setProperty(){}};this.classList={add:name=>{this.className=(this.className??'')+' '+name;}};}
  append(...children){for(const child of children)if(child instanceof Element)child.parent=this;this.children.push(...children);}
  replaceChildren(...children){this.children=[];this.ownText='';this.append(...children);}
  get childNodes(){return this.children;}
  get firstElementChild(){return this.children.find(c=>c instanceof Element)??null;}
  load(){}
  pause(){}
  play(){return Promise.resolve();}
  get childElementCount(){return this.children.filter(c=>c instanceof Element).length;}
  get isConnected(){return true;}
  set textContent(value){this.ownText=value;this.children=[];}
  get textContent(){return this.ownText+this.children.map(c=>c?.textContent??c).join('');}
  setAttribute(k,v){this.attrs.set(k,v);}
  removeAttribute(k){this.attrs.delete(k);}
  getAttribute(k){return this.attrs.get(k);}
  focus(){this.focused=true;}
  closest(selector){if(selector==='.study-writing'&&this.tag==='textarea')return this;let item=this;while(item){if(selector.startsWith('.')&&(item.className??'').split(' ').includes(selector.slice(1)))return item;item=item.parent;}return null;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  scrollIntoView(){}
  querySelectorAll(selector){
    const tags=selector.split(',').map(x=>x.trim());
    const matches=item=>tags.some(tag=>tag==='input:checked'?(item.tag==='input'&&item.checked):tag.startsWith('.')?(item.className??'').split(' ').includes(tag.slice(1)):tag==='[data-progress-target]'?Object.hasOwn(item.dataset,'progressTarget'):tag===item.tag);
    const walk=el=>el.children.filter(c=>c instanceof Element).flatMap(c=>[...(matches(c)?[c]:[]),...walk(c)]);
    return walk(this);
  }
  querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
  click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
  requestSubmit(){this.dispatchEvent(new Event('submit',{cancelable:true}));}
  reset(){for(const field of this.querySelectorAll('input,textarea')){field.checked=field.defaultChecked;field.value=field.defaultValue??'';}}
  find(tag,prefix=''){if(this.tag===tag&&this.textContent.startsWith(prefix))return this;for(const child of this.children){const match=child.find?.(tag,prefix);if(match)return match;}return null;}
}
function uiGlobals(t,location='https://course.test/'){
  const window=new EventTarget(),storage=storageFixture().storage;
  globals(t,{window,document:{createElement:name=>new Element(name),body:{hasAttribute:()=>false}},
    location:new URL(location),localStorage:storage,addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window)});
  return window;
}

test('R1-S01 stale exit preserves newer run',async t=>{
  const id='namen-und-nummern',ids=capabilityById.get(id).steps.map(step=>step.targetId);
  const shell=new Element('details'),content=new Element('div'),status=new Element('div');
  content.className='capabilities-content';status.className='capabilities-status';shell.append(new Element('summary'),status,content);shell.open=true;
  const window=new EventTarget(),document=new EventTarget(),{storage}=storageFixture();
  document.body={hasAttribute:()=>false};document.querySelector=s=>s==='#faehigkeiten'?shell:null;document.createElement=tag=>new Element(tag);
  const location=new URL('https://course.test/faehigkeiten-baum.html?netz-gruppen=v2-voll#faehigkeiten/'+id+'/folge');
  const lazy=trackedCatalogueFetch();
  globals(t,{window,document,location,localStorage:storage,requestAnimationFrame:fn=>{fn();return 0;},addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),fetch:lazy.fetch},lazy.settle);
  const peer=createLearningProgress({storage});
  assert.ok(peer.startSequence(id,ids,{trackActions:true}).ok);
  await import('file://'+process.cwd()+'/modules/study/skill-network-capabilities-ui.js?r1-stale-exit');
  const stale=content.find('button','Übungsfolge verlassen');assert.ok(stale);
  assert.ok(peer.finishSequence(id).ok);assert.ok(peer.startSequence(id,ids,{trackActions:true,preserveActive:true}).ok);
  assert.ok(peer.record(ids[0],requiredSequenceResult(ids[0])).ok);
  const before=peer.snapshot();assert.ok(sequenceStepDone(before,before.activeSequence,ids[0],{full:true}));
  window.dispatchEvent(new Event('storage'));stale.click();
  assert.ok(peer.snapshot().activeSequence,'stale UI preserves new run');
  assert.equal(peer.snapshot().records.get(canonicalTaskId(ids[0])).result,requiredSequenceResult(ids[0]));
});
test('R1-S02 Lernweg directory stars refresh on peer storage event',async t=>{
  const page=new Element('main'),navigation=new Element('nav'),window=new EventTarget(),document=new EventTarget();
  document.body={hasAttribute:()=>false};document.querySelector=s=>s==='#inhalt'?page:s==='[data-course-nav]'?navigation:null;
  document.querySelectorAll=()=>[];document.createElement=tag=>Object.assign(new Element(tag),{ownerDocument:document});
  const {storage,values}=storageFixture();
  const location=new URL('https://course.test/#lernweg');
  const lazy=trackedCatalogueFetch();
  globals(t,{window,document,location,localStorage:storage,fetch:async input=>{
    const path=new URL(input).pathname.match(/inhalte\/lernen\/(.*)$/)?.[1];if(!path)throw Error('unexpected '+input);
    return Response.json(data('inhalte/lernen/'+path));
  },addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window)},lazy.settle);
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  await import('file://'+process.cwd()+'/modules/study/app.js?r1-stale-rating');
  await tick();await tick();
  const set=byId.get('lernweg-tag-01');
  const task=data('inhalte/lernen/sets/'+set.file).entries.find(x=>['choice','text','listen','order','match'].includes(x.type));
  const href='#lernweg/'+set.id;
  const badge=()=>page.querySelectorAll('a').find(a=>a.href===href).querySelector('.study-rating');
  assert.equal(badge().dataset.scored,'false');
  const peer=createLearningProgress({storage});
  assert.ok(peer.record(set.id+'/'+task.id,'correct').ok);
  const event=new Event('storage');Object.defineProperty(event,'key',{value:[...values.keys()].find(k=>k.includes(':event:'))});window.dispatchEvent(event);await tick();
  assert.equal(badge().dataset.scored,'true','live list updates');
  location.hash='#lernweg/'+set.id;window.dispatchEvent(new Event('hashchange'));await tick();await tick();
  location.hash='#lernweg';window.dispatchEvent(new Event('hashchange'));await tick();await tick();
  assert.equal(badge().dataset.scored,'true','route re-entry reveals correct score');assert.equal(badge().dataset.stars,'5');
});
test('R1-S03 nine locally authored skill/rail writing steps retain in-document drafts',async t=>{
  const page=new Element('main'),navigation=new Element('nav'),window=new EventTarget(),document=new EventTarget();
  document.body={hasAttribute:()=>false};document.querySelector=s=>s==='#inhalt'?page:s==='[data-course-nav]'?navigation:null;
  document.querySelectorAll=()=>[];document.createElement=tag=>Object.assign(new Element(tag),{ownerDocument:document});
  const {storage}=storageFixture(),location=new URL('https://course.test/#lernweg/faehigkeiten/unterwegs/unterwegs-transfer');
  const {skillPaths}=await import('file://'+process.cwd()+'/modules/study/skill-tree-data.js');
  globals(t,{window,document,location,localStorage:storage,fetch:async input=>{
    const url=new URL(input);const path=url.pathname.match(/inhalte\/lernen\/(.*)$/)?.[1];
    if(path)return Response.json(data('inhalte/lernen/'+path));
    if(url.pathname.endsWith('.wav')||url.pathname.endsWith('.mp3'))return new Response(new Uint8Array(32),{headers:{'content-type':'audio/wav'}});
    throw Error('unexpected '+input);
  },addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window)},async()=>{await new Promise(resolve=>setImmediate(resolve));});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const open=async hash=>{location.hash=hash;window.dispatchEvent(new Event('hashchange'));await tick();await tick();};
  await import('file://'+process.cwd()+'/modules/study/app.js?r1-synthetic-writing-draft');await tick();
  const routes=skillPaths.flatMap(p=>p.steps.filter(s=>['self','form'].includes(s.entry?.type)&&!s.source).map(s=>'#lernweg/faehigkeiten/'+p.id+'/'+s.id));
  assert.equal(routes.length,8);
  for(const route of routes){
    await open(route);const field=page.querySelector('textarea');assert.ok(field,route);
    field.value='Mein ungespeicherter Entwurf.';field.dispatchEvent(new Event('input'));
    await open('#lernweg');await open(route);
    assert.equal(page.querySelector('textarea').value,'Mein ungespeicherter Entwurf.','retains draft at '+route);
  }
  // The last rail step is likewise synthetic, though the UI requires audio
  // before typing. Simulate completed playback callback in dependency fixture
  // by dispatching input (the missing draft adapter is independent of gate).
  const rail='#lernweg/pilot-zug/nachricht-schreiben';
  await open(rail);const field=page.querySelector('textarea');assert.ok(field,rail);
  assert.equal(field.disabled,true);
  field.value='Hallo Mei …';field.dispatchEvent(new Event('input'));
  await open('#lernweg');await open(rail);assert.equal(page.querySelector('textarea').value,'Hallo Mei …','rail retains draft');
  window.dispatchEvent(new Event('pagehide'));
});
test('R1-S04 dirty draft preserves finish restriction',async t=>{
  const page=new Element('main'),navigation=new Element('nav'),window=new EventTarget(),document=new EventTarget();
  document.body={hasAttribute:()=>false};document.querySelector=s=>s==='#inhalt'?page:s==='[data-course-nav]'?navigation:null;
  document.querySelectorAll=()=>[];document.createElement=tag=>Object.assign(new Element(tag),{ownerDocument:document});
  const {storage}=storageFixture(),location=new URL('https://course.test/#lernweg/faehigkeiten/grundlagen/grundlagen-profil-schreiben');
  const peer=createLearningProgress({storage});
  assert.ok(peer.record('module-kennenlernen/kennenlernen-write','reviewed').ok);
  globals(t,{window,document,location,localStorage:storage,fetch:async input=>{
    const url=new URL(input);const path=url.pathname.match(/inhalte\/lernen\/(.*)$/)?.[1];
    if(path)return Response.json(data('inhalte/lernen/'+path));
    if(url.pathname.endsWith('.wav'))return new Response(new Uint8Array(32),{headers:{'content-type':'audio/wav'}});
    throw Error('unexpected '+input);
  },addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window)});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const open=async hash=>{location.hash=hash;window.dispatchEvent(new Event('hashchange'));await tick();await tick();};
  await import('file://'+process.cwd()+'/modules/study/app.js?r1-dirty-roundtrip');await tick();
  const route=location.hash,finish=()=>page.querySelectorAll('a').find(a=>a.textContent.startsWith('Abschnitt abschließen'));
  assert.equal(finish().hidden,false,'prior reviewed result permits finish');
  let field=page.querySelector('textarea');field.value='Mein neuer noch nicht gepruefter Entwurf.';field.dispatchEvent(new Event('input'));
  assert.equal(finish().hidden,true,'editing hides finish');
  await open('#lernweg');await open(route);
  assert.equal(page.querySelector('textarea').value,'Mein neuer noch nicht gepruefter Entwurf.');
  assert.equal(finish().hidden,true,'dirty draft blocks finish');
});
test('R1-S04 explicit sequence continuation remains unavailable for dirty draft',async t=>{
  const page=new Element('main'),navigation=new Element('nav'),window=new EventTarget(),document=new EventTarget();
  document.body={hasAttribute:()=>false};document.querySelector=s=>s==='#inhalt'?page:s==='[data-course-nav]'?navigation:null;
  document.querySelectorAll=()=>[];document.createElement=tag=>Object.assign(new Element(tag),{ownerDocument:document});
  const {storage}=storageFixture(),id='verkehrshinweise-weitergeben';
  const peer=createLearningProgress({storage});
  const ids=capabilityById.get(id).steps.map(s=>s.targetId);
  assert.ok(peer.startSequence(id,ids,{trackActions:true}).ok);
  for(const task of ids)assert.ok(peer.record(task,requiredSequenceResult(task)).ok);
  const task=canonicalTaskId(ids.at(-1)),hash='#ueben/'+task;
  const location=new URL('https://course.test/?folge='+id+'&netz-gruppen=v2-voll'+hash);
  const reads=[];
  globals(t,{window,document,location,history:{replaceState(_a,_b,url){location.href=url.href;}},localStorage:storage,fetch:async input=>{
    const url=new URL(input);const path=url.pathname.match(/inhalte\/lernen\/(.*)$/)?.[1];
    if(path)return Response.json(data('inhalte/lernen/'+path));
    if(url.pathname.endsWith('.wav'))return new Response(new Uint8Array(32),{headers:{'content-type':'audio/wav'}});
    throw Error('unexpected '+input);
  },addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window)},async()=>{await new Promise(resolve=>setImmediate(resolve));});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const open=async target=>{location.hash=target;window.dispatchEvent(new Event('hashchange'));await tick();await tick();};
  await import('file://'+process.cwd()+'/modules/study/app.js?r1-seq-dirty-roundtrip');await tick();
  const finish=()=>page.querySelector('.study-sequence-primary');
  assert.ok(finish(),'prior reviewed result permits finish');
  const field=page.querySelector('textarea');field.value='Mein neuer noch nicht gepruefter Entwurf.';field.dispatchEvent(new Event('input'));
  // Native bubbling to the panel.
  let node=field.parent;while(node){const ev=new Event('input');Object.defineProperty(ev,'target',{value:field});node.dispatchEvent(ev);node=node.parent;}
  assert.equal(finish(),null,'editing hides finish');
  await open('#lernweg');location.search='?folge='+id+'&netz-gruppen=v2-voll';await open(hash);
  assert.equal(page.querySelector('textarea').value,'Mein neuer noch nicht gepruefter Entwurf.');
  assert.equal(finish(),null,'dirty draft blocks continuation');
});
test('R1-S05 reset retries failed retired-generation cleanup',()=>{
  const {storage,progress,values}=storageFixture();
  assert.ok(progress.record('module-kennenlernen/kennenlernen-word-1','learned').ok);
  const oldKey=[...values.keys()].find(k=>k.includes(':event:'));
  const remove=storage.removeItem;storage.removeItem=k=>{if(k===oldKey)throw Error('temporary remove denied');remove(k);};
  assert.deepEqual(progress.reset(),{ok:true,warnings:['cleanup']});assert.ok(values.has(oldKey));assert.equal(progress.snapshot().records.size,0);
  storage.removeItem=remove;assert.ok(progress.record('module-kennenlernen/kennenlernen-word-2','learned').ok);
  assert.deepEqual(progress.reset(),{ok:true},'BUG: reports no residual cleanup');
  assert.ok(!values.has(oldKey),'old scope removed by later successful reset');
  assert.equal(progress.snapshot().records.size,0);
});
test('R1-S06 ordinary answer feedback blocked by fresh peer exam',async t=>{
  const page=new Element('main'),navigation=new Element('nav'),window=new EventTarget(),document=new EventTarget();
  document.body={hasAttribute:()=>false};document.querySelector=s=>s==='#inhalt'?page:s==='[data-course-nav]'?navigation:null;
  document.querySelectorAll=()=>[];document.createElement=tag=>Object.assign(new Element(tag),{ownerDocument:document});
  const {storage,values}=storageFixture(),set=byId.get('module-kennenlernen');
  const entry=data('inhalte/lernen/sets/'+set.file).entries.find(e=>e.type==='choice'&&e.options.length>1);
  const location=new URL('https://course.test/#ueben/'+set.id+'/'+entry.id);
  globals(t,{window,document,location,localStorage:storage,fetch:async input=>{
    const path=new URL(input).pathname.match(/inhalte\/lernen\/(.*)$/)?.[1];if(!path)throw Error('unexpected '+input);
    return Response.json(data('inhalte/lernen/'+path));
  },addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window)});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  await import('file://'+process.cwd()+'/modules/study/app.js?r1-stale-ordinary-click');await tick();
  const wrongText=entry.options.find((_x,i)=>!entry.correct.includes(i)).text;
  const button=page.querySelectorAll('button').find(b=>b.textContent.startsWith(wrongText));assert.ok(button,'normal choice button visible');
  const {createExamAttempts,readExamState}=await import('file://'+process.cwd()+'/modules/study/exam-attempts.js');
  const peer=createExamAttempts({storage,coordinate:operation=>Promise.resolve(operation())});
  assert.ok((await peer.start('pruefungstraining-modell-a',['modell-a-formular'],'a'.repeat(64))).ok);
  assert.equal(readExamState(storage).current.status,'active');
  // A queued click is handled after exam state is already active, before
  // the browser's independent storage event triggers re-render.
  button.click();
  assert.doesNotMatch(page.textContent,/Noch nicht richtig/);
  assert.doesNotMatch(page.textContent,/Lösung ansehen/,'no solution disclosed during exam');
  assert.equal([...values.keys()].filter(k=>k.includes(':event:')).length,0,'fresh result guard prevents write but not disclosure');
  window.dispatchEvent(new Event('focus'));await tick();
  assert.match(page.textContent,/Lernhilfen sind bis zur Abgabe/);
});
test('R1-S07 completed full sequence has conclusion action on overview',async t=>{
  const id='namen-und-nummern',ids=capabilityById.get(id).steps.map(step=>step.targetId);
  const shell=new Element('details'),content=new Element('div'),status=new Element('div');
  content.className='capabilities-content';status.className='capabilities-status';shell.append(new Element('summary'),status,content);shell.open=true;
  const window=new EventTarget(),document=new EventTarget(),{storage}=storageFixture();
  document.body={hasAttribute:()=>false};document.querySelector=s=>s==='#faehigkeiten'?shell:null;document.createElement=tag=>new Element(tag);
  const location=new URL('https://course.test/faehigkeiten-baum.html?netz-gruppen=v2-voll#faehigkeiten/'+id+'/folge');
  const lazy=trackedCatalogueFetch();
  globals(t,{window,document,location,localStorage:storage,requestAnimationFrame:fn=>{fn();return 0;},addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),fetch:lazy.fetch},lazy.settle);
  const peer=createLearningProgress({storage});
  assert.ok(peer.startSequence(id,ids,{trackActions:true}).ok);
  for(const task of ids)assert.ok(peer.record(task,requiredSequenceResult(task)).ok);
  const snap=peer.snapshot();assert.ok(ids.every(task=>sequenceStepDone(snap,snap.activeSequence,task,{full:true})));
  await import('file://'+process.cwd()+'/modules/study/skill-network-capabilities-ui.js?r1-full-complete-overview');
  assert.ok(content.find('button','Übungsfolge verlassen'));
  assert.ok(content.querySelectorAll('a').some(a=>a.href.endsWith('/abschluss')));
  location.hash='#faehigkeiten/'+id+'/abschluss';window.dispatchEvent(new Event('hashchange'));
  assert.equal(peer.snapshot().activeSequence,null);
});

test('R1-S01 guarded finish cannot overwrite a peer start during receipt write',()=>{
  const {storage,progress}=storageFixture(),peer=createLearningProgress({storage,now:()=>now});
  const id='namen-und-nummern',ids=capabilityById.get(id).steps.map(s=>s.targetId);
  assert.ok(progress.startSequence(id,ids,{trackActions:true}).ok);
  const snap=progress.snapshot(),expected=sequenceRunIdentity(snap,snap.activeSequence);
  assert.ok(peer.record(ids[0],requiredSequenceResult(ids[0])).ok);
  const originalSet=storage.setItem;
  let interleaved=false;
  storage.setItem=(key,value)=>{
    if(key.includes(':seq-finished:')&&!interleaved){
      interleaved=true;
      const outcome=peer.startSequence(id,ids,{trackActions:true});
      assert.ok(outcome.ok);
      const snap=peer.snapshot();
      assert.equal(sequenceStepDone(snap,snap.activeSequence,ids[0],{full:true}),false);
    }
    originalSet(key,value);
  };
  assert.deepEqual(progress.finishSequence(id,{expected}),{ok:false,reason:'changed'});
  assert.ok(interleaved);
  assert.ok(peer.snapshot().activeSequence);
  let current=peer.snapshot();assert.notEqual(sequenceRunIdentity(current,current.activeSequence),expected);
  assert.ok(peer.record(ids[0],requiredSequenceResult(ids[0])).ok);
  current=peer.snapshot();assert.ok(sequenceStepDone(current,current.activeSequence,ids[0],{full:true}));
  const renewed=sequenceRunIdentity(current,current.activeSequence);
  assert.ok(progress.finishSequence(id,{expected:renewed}).ok);
  assert.equal(peer.snapshot().activeSequence,null);
  assert.ok(peer.startSequence(id,ids,{trackActions:true}).ok);
  current=peer.snapshot();assert.equal(sequenceStepDone(current,current.activeSequence,ids[0],{full:true}),false);
  assert.ok(peer.reset().ok);
  assert.equal(peer.snapshot().activeSequence,null);
});
test('R1-E01 actual A/B completed reviews show bilingual goals only in review', async t=>{
  uiGlobals(t);
  const {examSetFingerprint}=await import('../modules/study/exam-attempts.js');
  const {renderExamReview}=await import('../modules/study/exam-attempt-ui.js');
  for(const model of ['a','b']){
    const set=byId.get('pruefungstraining-modell-'+model);
    const entries=data('inhalte/lernen/sets/'+set.file).entries;
    const entry=entries.find(e=>e.id==='modell-'+model+'-schreiben');
    const fingerprint=await examSetFingerprint(entries);
    const attempt={id:'test-'+model,setId:set.id,entries:entries.map(e=>e.id),fingerprint,revision:1,index:entries.indexOf(entry),status:'completed',results:Object.fromEntries(entries.map(e=>[e.id,'reviewed']))};
    const page=new Element('main');
    renderExamReview(page,{set,entries,fingerprint,attempt,key:entry.id,mediaFig:()=>null,move:false,dispose:[],allowed:()=>true});
    assert.equal(entry.goals.length,3);
    for(const goal of entry.goals){assert.ok(page.textContent.includes(goal.de));assert.ok(page.textContent.includes(goal.zh));}
    const current={...attempt,status:'active',answers:{}};
    const draft=createExamAnswerDraft(),state={ok:true,current,completed:{}};
    renderExamAttempt(page,{set,entries,fingerprint,state,store:{snapshot:()=>state},draft,dispose:[],mediaFig:()=>null,move:false,redraw:()=>{}});
    for(const goal of entry.goals){assert.ok(page.textContent.includes(goal.de));assert.ok(!page.textContent.includes(goal.zh));}
  }
});
