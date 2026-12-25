import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readReleaseFile} from '../modules/study/release-files.js';
import {loadVerbBackupCorpus} from '../modules/study/course-site-backup.js';
import {createLearningProgress,canonicalTaskId,tracksSequenceActions} from '../modules/study/learning-progress-v2.js';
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

test('S01 pending exam save locks answer editing and restores controls after failed write',async t=>{
  uiGlobals(t);
  const page=new Element('main'),draft=createExamAnswerDraft();
  const set={id:'pruefungstraining-test',title:'Test',zh:'测试'};
  const fingerprint='1'.repeat(64), entry={id:'question',type:'self',prompt:'Text',fields:[{label:'Text',zh:'文本',multiline:true}]};
  const current={id:'try',setId:set.id,fingerprint,status:'active',revision:0,entries:[entry.id],index:0,answers:{}};
  const state={ok:true,current,completed:{}};
  draft.reconcile(state);
  let release,captured,redraws=0;
  const store={answer(_attempt,_id,value){captured=value;return new Promise(resolve=>{release=resolve;});}};
  renderExamAttempt(page,{set,entries:[entry],fingerprint,state,store,draft,dispose:[],mediaFig:()=>null,move:false,redraw:()=>redraws++});
  const input=page.querySelector('textarea'),form=page.querySelector('form');
  input.value='A';input.dispatchEvent(new Event('input'));form.requestSubmit();
  assert.deepEqual(captured,['A']);
  assert.equal(input.disabled,true,'cannot type newer unsaved text while save is pending');
  assert.ok(page.querySelectorAll('button').every(b=>b.disabled),'cannot navigate or discard during save');
  release({ok:false,reason:'storage'});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(input.disabled,false);
  assert.equal(input.value,'A');
  assert.equal(redraws,0);
  input.value='B';input.dispatchEvent(new Event('input'));form.requestSubmit();
  assert.deepEqual(captured,['B']);release({ok:true});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(redraws,1);
});

test('S02 inaccessible or damaged progress never becomes a zero-valued overview',()=>{
  const {storage,progress}=storageFixture();
  const index=resolveCourseIndex(data('inhalte/lernen/kursmenue.json'),byId);
  assert.ok(courseProgressReadable(progress.snapshot()));
  assert.equal(courseOverview(index,progress.snapshot()).counts.get('kurs').done,0);
  storage.getItem=()=>{throw Error('blocked');};
  const unreadable=progress.snapshot();
  assert.equal(courseProgressReadable(unreadable),false);
  assert.equal(courseOverview(index,unreadable),null);
  assert.equal(courseOverview(index,{records:new Map(),warnings:['damaged']}),null);
});

test('S04 malformed or overlong review routes cannot alias the first question',()=>{
  const root='#nachbereitung/pruefungstraining-modell-a';
  assert.equal(courseRoute(root).key,null);
  assert.equal(courseRoute(root+'/a1-exam-a-lesen').key,'a1-exam-a-lesen');
  for(const suffix of ['/%2F','/','/a1-exam-a-lesen/extra','/.','/'+('a'.repeat(130)),'/a?x=1']){
    assert.equal(courseRoute(root+suffix).invalidReview,true,suffix);
  }
});

test('S05 fetch headers, body and caller cancellation independently obey deadline; S10 optional failure never signals global reload',async t=>{
  const signals=[],requests=[],events=[];
  let stage='headers';
  globals(t,{fetch:async(_url,options)=>{
    signals.push(options.signal);requests.push(stage);
    if(stage==='headers')return new Promise(()=>{});
    if(stage==='body')return {ok:true,headers:new Headers(),json:()=>new Promise(()=>{})};
    throw Error('offline');
  },dispatchEvent:event=>{events.push(event.type);return true;}});
  const url=new URL('https://course.test/katalog.json');
  await assert.rejects(readReleaseFile(url,'json',{timeoutMs:15}),{name:'TimeoutError'});
  stage='body';
  await assert.rejects(readReleaseFile(url,'json',{timeoutMs:15}),{name:'TimeoutError'});
  assert.ok(signals.every(s=>s.aborted));
  const caller=new AbortController();
  const waiting=readReleaseFile(url,'json',{signal:caller.signal,timeoutMs:1000});
  caller.abort();await assert.rejects(waiting,{name:'AbortError'});
  assert.deepEqual(events,[]);
  stage='error';
  await assert.rejects(readReleaseFile(url,'json',{recover:false}),/offline/);
  assert.deepEqual(events,[]);
  await assert.rejects(readReleaseFile(url),/offline/);
  assert.deepEqual(events,['lernnetz-release-unavailable']);
  const options=[];
  await assert.rejects(loadVerbBackupCorpus(async(_url,_format,opts)=>{options.push(opts);throw Error('optional');}),/optional/);
  assert.equal(options.length,8);
  assert.ok(options.every(option=>option.recover===false));
});

test('S07 after edits a stale answer feedback is removed, no new score written (text, order, match)',t=>{
  uiGlobals(t);
  for(const entry of [
    {id:'text',type:'text',answers:['Ja']},
    {id:'order',type:'order',options:[{text:'Ich'},{text:'lerne'}],correct:[0,1]},
    {id:'match',type:'match',pairs:[{left:'eins',right:'1'},{left:'zwei',right:'2'}]},
  ]){
    const root=new Element('main'),results=[];
    exercise(entry,root,{onResult:result=>results.push(result)});
    if(entry.type==='text'){const input=root.querySelector('input');input.value='Ja';root.querySelector('form').requestSubmit();}
    else{root.querySelectorAll('select').forEach((select,i)=>select.value=String(i));root.find('button','Prüfen').click();}
    assert.deepEqual(results,['correct'],entry.type);
    assert.match(root.textContent,/Richtig/);
    const field=root.querySelector(entry.type==='text'?'input':'select');
    field.value=entry.type==='text'?'Nein':'';
    field.dispatchEvent(new Event(entry.type==='text'?'input':'change'));
    assert.doesNotMatch(root.textContent,/Richtig/);
    assert.deepEqual(results,['correct'],entry.type);
  }
});

test('S09 damaged generation reset discloses remaining old scoped bytes and leaves other modules untouched',()=>{
  const {values,progress}=storageFixture();
  assert.ok(progress.record('finder-01/example','correct').ok);
  const key=[...values.keys()].find(k=>k.includes(':event:'));
  values.set('a1-kurs-lernstand-v2:generation','BAD!');
  values.set('a1-kurs:verben:keep','v');
  assert.deepEqual(progress.reset(),{ok:true,warnings:['cleanup']});
  assert.equal(progress.snapshot().records.size,0);
  assert.ok(values.has(key));
  assert.equal(values.get('a1-kurs:verben:keep'),'v');
});

test('S11 edited legacy traffic writing draft revokes reviewed continuation until reconfirmed',t=>{
  const id='verkehrshinweise-weitergeben';
  const ids=capabilityById.get(id).steps.map(step=>step.targetId);
  uiGlobals(t,'https://course.test/?folge='+id);
  const snapshot={records:new Map(ids.map(task=>[canonicalTaskId(task),{result:requiredSequenceResult(task),at:now+1}])),
    sequences:[{skillId:id,taskIds:ids,startedAt:now}]};
  const screen=[],controls=studySequenceControls(ids.at(-1),{snapshot:()=>snapshot,catalogue:byId,screen});
  // Dispose before restoring globals.
  assert.equal(controls.after.hidden,false);
  const old=controls.after.children[0],panel=new Element('article'),textarea=new Element('textarea');
  controls.watchFields(panel);
  const input=new Event('input');Object.defineProperty(input,'target',{value:textarea});panel.dispatchEvent(input);
  assert.equal(controls.after.hidden,true);
  assert.equal(old.dispatchEvent(new Event('click',{cancelable:true})),false);
  controls.onSaved('reviewed');
  screen.forEach(cleanup=>cleanup());
  assert.equal(controls.after.hidden,false);
});

test('X01 exact catalogue mixed objective keys only; correction and comparison report 1/1, not pure writing',()=>{
  const set=byId.get('a1-m05-l02'),entrySets=new Map([[set.id,data('inhalte/lernen/sets/'+set.file).entries]]);
  const mixed=new Set(courseMixedObjectiveKeys([set],entrySets)),objective=new Set(courseObjectiveKeys([set],entrySets));
  const key='a1-m05-l02/m05-l02-write';
  assert.ok(mixed.has(key)&&objective.has(key));
  const pure='a1-m05-l02/pure-self',unknown='a1-m05-l02/unknown';
  const result=new Map([[key,{result:'attempted'}],[pure,{result:'reviewed'}],[unknown,{result:'reviewed'}]]);
  assert.deepEqual(readPerformance(null,result,objective,mixed).get(set.id),{correct:0,checked:1});
  result.set(key,{result:'reviewed'});
  assert.deepEqual(readPerformance(null,result,objective,mixed).get(set.id),{correct:1,checked:1});
  assert.equal(readPerformance(null,result,objective).size,0,'older menu without mixed proof fails closed');
});

test('X03 stale start in another tab preserves actual active run and its locally earned first step',()=>{
  const id='namen-und-nummern',ids=capabilityById.get(id).steps.map(step=>step.targetId);
  const {progress,peer,values}=storageFixture();
  const a=progress,b=peer();
  assert.equal(a.snapshot().activeSequence,null);
  assert.ok(b.startSequence(id,ids,{trackActions:true}).ok);
  assert.ok(b.record(ids[0],requiredSequenceResult(ids[0])).ok);
  const before=[...values];
  assert.deepEqual(a.startSequence(id,ids,{trackActions:true,preserveActive:true}),{ok:true,resumed:true});
  assert.deepEqual([...values],before);
  const snapshot=b.snapshot(),sequence=snapshot.activeSequence;
  assert.ok(tracksSequenceActions(snapshot,sequence));
  assert.ok(sequenceStepDone(snapshot,sequence,ids[0],{full:true}));
  assert.ok(a.finishSequence(id).ok);
  assert.deepEqual(a.startSequence(id,ids,{trackActions:true,preserveActive:true}),{ok:true});
});

test('G02 capability query uses common umlaut and transliteration forms',()=>{
  const results=['höflich nachfragen','hoeflich nachfragen','hoflich nachfragen'].map(query=>findCapabilities(query,100).items.map(row=>row.id));
  assert.ok(results[0].length);
  assert.deepEqual(results[1],results[0]);
  assert.deepEqual(results[2],results[0]);
});

test('S06 actual alias routes share writing draft and expose exact listening tips; S12 storage event updates only active badge',async t=>{
  const page=new Element('main'),navigation=new Element('nav');
  const window=new EventTarget(),document=new EventTarget();
  document.body={hasAttribute:()=>false};
  document.querySelector=selector=>selector==='#inhalt'?page:selector==='[data-course-nav]'?navigation:null;
  document.querySelectorAll=()=>[];
  document.createElement=tag=>Object.assign(new Element(tag),{ownerDocument:document});
  const {storage,peer,values}=storageFixture();
  const alias='#lernweg/faehigkeiten/grundlagen/grundlagen-profil-schreiben';
  const direct='#ueben/module-kennenlernen/kennenlernen-write';
  const location=new URL('https://course.test/'+alias);
  const fetch=async input=>{
    const path=new URL(input).pathname;
    const match=path.match(/inhalte\/lernen\/(.*)$/);
    if(match)return Response.json(data('inhalte/lernen/'+match[1]));
    if(path.endsWith('.wav'))return new Response(new Uint8Array(32),{headers:{'content-type':'audio/wav'}});
    throw Error('Unexpected fetch '+path);
  };
  globals(t,{window,document,location,fetch,localStorage:storage,
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window)});
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const open=async hash=>{location.hash=hash;window.dispatchEvent(new Event('hashchange'));await tick();await tick();};
  await import('../modules/study/app.js?qa-20261226-state');
  await tick();
  let field=page.querySelector('textarea');
  assert.ok(field,'aliased writing route loads');
  field.value='Hallo, ich heiße Alex.';field.dispatchEvent(new Event('input'));
  await open(direct);
  assert.equal(page.querySelector('textarea').value,'Hallo, ich heiße Alex.','draft keyed by exact canonical source');
  await open(alias);
  field=page.querySelector('textarea');
  assert.equal(field.value,'Hallo, ich heiße Alex.');
  const taskId='module-kennenlernen/kennenlernen-write';
  assert.ok(createLearningProgress({storage}).record(taskId,'reviewed').ok);
  const event=new Event('storage');
  Object.defineProperty(event,'key',{value:[...values.keys()].find(key=>key.includes(':event:'))});
  window.dispatchEvent(event);
  assert.match(page.textContent,/Selbst geprüft/,'cross-tab canonical result refreshes badge');
  assert.equal(page.querySelector('textarea'),field,'no route redraw on progress event');
  assert.equal(field.value,'Hallo, ich heiße Alex.');
  assert.ok(!JSON.stringify([...values]).includes('Hallo, ich heiße Alex.'),'draft is not persisted');
  await open('#lernweg/pilot-zug/zeit-hoeren');
  const inline=page.querySelector('.study-inline-words');
  assert.ok(inline,'exact inline hearing tips from source preserved on rail alias');
  assert.match(inline.textContent,/Welche/);
  window.dispatchEvent(new Event('pagehide'));
});

test('X03 actual mounted ability toolbar reacts to another tab and stale start resumes without resetting baseline',async t=>{
  const id='namen-und-nummern', ids=capabilityById.get(id).steps.map(step=>step.targetId);
  const shell=new Element('details'),content=new Element('div'),status=new Element('div');
  content.className='capabilities-content';status.className='capabilities-status';shell.append(new Element('summary'),status,content);shell.open=true;
  const window=new EventTarget(),document=new EventTarget(),{storage,values}=storageFixture();
  document.body={hasAttribute:()=>false};
  document.querySelector=selector=>selector==='#faehigkeiten'?shell:null;
  document.createElement=tag=>new Element(tag);
  const location=new URL('https://course.test/faehigkeiten-baum.html?netz-gruppen=v2-voll#faehigkeiten/'+id);
  const lazyCatalogue=trackedCatalogueFetch();
  globals(t,{window,document,location,localStorage:storage,requestAnimationFrame:fn=>{fn();return 0;},
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
    fetch:lazyCatalogue.fetch},async()=>{
      await lazyCatalogue.settle();
      assert.doesNotMatch(content.textContent,/Übungslink wird geladen/,'lazy capability links finish before fixture teardown');
    });
  await import('../modules/study/skill-network-capabilities-ui.js?qa-20261226-state');
  const stale=content.find('button','Übungsfolge starten');
  assert.ok(stale);
  const peer=createLearningProgress({storage});
  assert.ok(peer.startSequence(id,ids,{trackActions:true}).ok);
  assert.ok(peer.record(ids[0],requiredSequenceResult(ids[0])).ok);
  window.dispatchEvent(new Event('storage'));
  assert.ok(content.find('a','Übungsfolge fortsetzen'),'toolbar switches to continuation on storage event');
  const before=[...values];
  stale.click();
  assert.equal(location.hash,'#faehigkeiten/'+id+'/folge');
  assert.deepEqual([...values],before,'even an already queued stale click preserves the run');
  const snapshot=peer.snapshot();
  assert.ok(sequenceStepDone(snapshot,snapshot.activeSequence,ids[0],{full:true}));
});

test('X03 finish-page replay expressly starts a fresh baseline rather than preserving the previous run',async t=>{
  const id='namen-und-nummern', ids=capabilityById.get(id).steps.map(step=>step.targetId);
  const shell=new Element('details'),content=new Element('div'),status=new Element('div');
  content.className='capabilities-content';status.className='capabilities-status';shell.append(new Element('summary'),status,content);shell.open=true;
  const window=new EventTarget(),document=new EventTarget(),{storage}=storageFixture();
  document.body={hasAttribute:()=>false};
  document.querySelector=selector=>selector==='#faehigkeiten'?shell:null;
  document.createElement=tag=>new Element(tag);
  const location=new URL('https://course.test/faehigkeiten-baum.html?netz-gruppen=v2-voll#faehigkeiten/'+id+'/abschluss');
  const lazyCatalogue=trackedCatalogueFetch();
  globals(t,{window,document,location,localStorage:storage,requestAnimationFrame:fn=>{fn();return 0;},
    addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),
    fetch:lazyCatalogue.fetch},async()=>{
      await lazyCatalogue.settle();
      assert.doesNotMatch(content.textContent,/Übungslink wird geladen/,'lazy capability links finish before fixture teardown');
    });
  const progress=createLearningProgress({storage});
  assert.ok(progress.startSequence(id,ids,{trackActions:true}).ok);
  for(const task of ids)assert.ok(progress.record(task,requiredSequenceResult(task)).ok);
  await import('../modules/study/skill-network-capabilities-ui.js?qa-20261226-replay');
  const replay=content.find('button','Nochmal üben');
  assert.ok(replay,'completed sequence shows replay');
  assert.equal(progress.snapshot().activeSequence,null,'completed run is closed');
  // A fresh complete peer run can explicitly be repeated.
  assert.ok(progress.startSequence(id,ids,{trackActions:true}).ok);
  for(const task of ids)assert.ok(progress.record(task,requiredSequenceResult(task)).ok);
  replay.click();
  let snapshot=progress.snapshot();
  assert.ok(snapshot.activeSequence);
  assert.equal(sequenceStepDone(snapshot,snapshot.activeSequence,ids[0],{full:true}),false);
  assert.equal(location.hash,'#faehigkeiten/'+id+'/folge');
  // The old conclusion button cannot erase a new unfinished peer baseline.
  assert.ok(progress.record(ids[0],requiredSequenceResult(ids[0])).ok);
  location.hash='#faehigkeiten/'+id+'/abschluss';
  replay.click();
  snapshot=progress.snapshot();
  assert.equal(sequenceStepDone(snapshot,snapshot.activeSequence,ids[0],{full:true}),true);
});
