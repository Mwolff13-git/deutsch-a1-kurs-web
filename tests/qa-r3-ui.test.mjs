import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {numberIds,resolveNumberGroups} from '../modules/study/course-number-groups.js';
import {resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
import {createExamAttempts,examSetFingerprint,examStateKey} from '../modules/study/exam-attempts.js';
class Element extends EventTarget {
  constructor(tag){super();this.tag=tag;this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attrs=new Map();this.hidden=false;this.disabled=false;this.value='';this.checked=false;this.defaultChecked=false;this.ownText='';this.style={setProperty(){}};this.classList={add:name=>{this.className=(this.className??'')+' '+name;}};}
  append(...children){for(const child of children)if(child instanceof Element)child.parent=this;this.children.push(...children);}
  replaceChildren(...children){
    const focus=this.ownerDocument?.activeElement;
    if(focus&&this.children.some(c=>c instanceof Element&&c.contains(focus)))this.ownerDocument.activeElement=this.ownerDocument.body;
    for(const child of this.children)if(child instanceof Element)child.parent=null;
    this.children=[];this.ownText='';this.append(...children);
  }
  contains(target){return target===this||this.children.some(c=>c instanceof Element&&c.contains(target));}
  get childNodes(){return this.children;}
  get firstElementChild(){return this.children.find(c=>c instanceof Element)??null;}
  load(){}
  pause(){}
  play(){return Promise.resolve();}
  get childElementCount(){return this.children.filter(c=>c instanceof Element).length;}
  get isConnected(){return this.parent!==null;}
  set textContent(value){this.ownText=value;this.children=[];}
  get textContent(){return this.ownText+this.children.map(c=>c?.textContent??c).join('');}
  setAttribute(k,v){this.attrs.set(k,v);}
  removeAttribute(k){this.attrs.delete(k);}
  getAttribute(k){return this.attrs.get(k);}
  focus(){this.focused=true;if(this.ownerDocument)this.ownerDocument.activeElement=this;}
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

const data=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const tick=()=>new Promise(r=>setImmediate(r));
function install(t,hash,initial){
 const page=new Element('main'),navigation=new Element('nav'),window=new EventTarget(),document=new EventTarget();
 document.body={hasAttribute:()=>false};document.activeElement=document.body;page.ownerDocument=navigation.ownerDocument=document; document.querySelector=s=>s==='#inhalt'?page:s==='[data-course-nav]'?navigation:null;
 document.querySelectorAll=()=>[]; document.createElement=tag=>Object.assign(new Element(tag),{ownerDocument:document});
 let menuFailure=true,missingMember=false;const raw=new Map(initial??[]),storage={get length(){return raw.size},key:i=>[...raw.keys()][i]??null,getItem:k=>raw.get(k)??null,setItem:(k,v)=>raw.set(k,String(v)),removeItem:k=>raw.delete(k)};
 const location=new URL('https://course.test/'+hash);
 const globals={window,document,location,localStorage:storage,fetch:async input=>{
  const pathname=new URL(input).pathname,rel=pathname.match(/inhalte\/lernen\/(.*)$/)?.[1];
  if(rel==='kursmenue.json'&&menuFailure)return new Response('unavailable',{status:503});
  if(rel==='kursmenue.json'&&missingMember){
    const payload=data('inhalte/lernen/'+rel);
    const row=payload.sets.find(([id])=>id==='module-lebensmittel')[1].find(row=>row[0]==='lebensmittel-write');
    row[0]='fehlendes-zahlenmitglied';
    // Keep the index structurally valid, but a known reviewed number entry
    // is absent. The group validator must not silently use partial rows.
    payload.objectiveKeys=payload.objectiveKeys.filter(id=>id!=='module-lebensmittel/lebensmittel-write');
    return Response.json(payload);
  }
  if(rel)return Response.json(data('inhalte/lernen/'+rel));
  if(pathname.endsWith('.wav'))return new Response(new Uint8Array(32),{headers:{'content-type':'audio/wav'}});
  throw Error('unexpected '+pathname);
 },addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window)};
 const old=new Map(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 for(const [k,v] of Object.entries(globals))Object.defineProperty(globalThis,k,{value:v,writable:true,configurable:true});
 t.after(()=>{for(const [k,v] of old){if(v)Object.defineProperty(globalThis,k,v);else delete globalThis[k]}});
 return {page,navigation,window,document,location,storage,raw,restoreMenu:()=>{menuFailure=false;missingMember=false;},incompleteMenu:()=>{menuFailure=false;missingMember=true;}};
}

const catalogue=new Map(data('inhalte/lernen/katalog.json').sets.map(set=>[set.id,set]));
const groups=resolveNumberGroups(resolveCourseIndex(data('inhalte/lernen/kursmenue.json'),catalogue));
const event=(window,key)=>{const e=new Event('storage');Object.defineProperty(e,'key',{value:key});window.dispatchEvent(e);};
const settle=async()=>{await tick();await tick();await tick();};
const navigate=async(env,hash)=>{env.location.hash=hash;env.window.dispatchEvent(new Event('hashchange'));await settle();};
const numberHash=row=>row.href+'?modul=zahlen';
const noUnsafeNext=page=>{assert.equal(page.find('button','Weiter'),null);assert.equal(page.find('button','Zurück'),null);assert.equal(page.querySelector('.study-toolbar').querySelector('.counter'),null);};

test('R3-A11Y01: all 65 reviewed number links preserve the exact task on HTTP 503, without unverified navigation; healthy recovery stays scoped',async t=>{
  const rows=groups.flatMap(g=>g.rows);
  const env=install(t,numberHash(rows[0]));
  const {page,location,restoreMenu}=env;
  await import('../modules/study/app.js?r3-ui-numbers');await settle();
  assert.equal(rows.length,65);assert.equal(numberIds.size,65);
  for(const row of rows){
    await navigate(env,numberHash(row));
    assert.equal(page.firstElementChild.dataset.courseSet,row.set.id,row.key);
    assert.equal(page.firstElementChild.dataset.courseEntry,row.key.split('/')[1],row.key);
    assert.match(page.textContent,/Zahlenauswahl nicht verfügbar/,row.key);
    assert.equal(page.find('a','Zur Auswahl: Zahlen & Mengen').href,'#modul/zahlen');
    assert.equal(location.hash,numberHash(row));
    noUnsafeNext(page);
  }
  const writing=rows.find(r=>r.key==='module-lebensmittel/lebensmittel-write');
  await navigate(env,numberHash(writing));
  const before=page.querySelector('textarea');before.value='Nur ein synthetischer Entwurf.';
  before.dispatchEvent(new Event('input'));
  assert.equal([...env.raw.values()].join(' ').includes(before.value),false);
  restoreMenu();
  page.find('button','Übersicht erneut laden').click();await settle();
  assert.equal(page.querySelector('textarea').value,before.value);
  assert.equal(location.hash,numberHash(writing));
  assert.doesNotMatch(page.textContent,/Zahlenauswahl nicht verfügbar/);
  for(const group of groups){
    for(const [index,row] of group.rows.entries()){
      await navigate(env,numberHash(row));
      assert.equal(page.querySelector('.study-toolbar').querySelector('.counter').textContent.startsWith((index+1)+' / '+group.rows.length),true,row.key);
      const previous=page.find('button','Zurück');
      assert.equal(previous.disabled,index===0,row.key);
      if(index>0){previous.click();assert.equal(location.hash,numberHash(group.rows[index-1]));await navigate(env,numberHash(row));}
      if(index===group.rows.length-1){page.find('button','Zur Auswahl: Zahlen & Mengen').click();assert.equal(location.hash,'#modul/zahlen');}
      else {page.find('button','Weiter').click();assert.equal(location.hash,numberHash(group.rows[index+1]));}
    }
  }
  await navigate(env,'#lernweg/lernweg-tag-13/d13-m04-l01-review-frage?modul=zahlen');
  assert.ok(page.find('a','Alle Themen'),'non-number marker never invents a reviewed membership');
  assert.equal(page.find('a','Zur Auswahl: Zahlen & Mengen'),null);
  assert.doesNotMatch(page.textContent,/Zahlenauswahl nicht verfügbar/);
  assert.ok(page.find('button','Weiter'),'existing ordinary navigation for non-members remains unchanged');
  await navigate(env,'#lernweg/lernweg-tag-13/d13-m04-l01-review-frage');
  assert.ok(page.find('button','Weiter'),'ordinary navigation remains unchanged');
});

test('R3-A11Y01: structurally valid but incomplete menu group is not a trusted ordering, allows fresh fetch', async t=>{
  const env=install(t,'#ueben/module-lebensmittel/lebensmittel-write?modul=zahlen');env.incompleteMenu();
  await import('../modules/study/app.js?r3-ui-numbers-incomplete');await settle();
  assert.equal(env.page.firstElementChild.dataset.courseEntry,'lebensmittel-write');
  assert.match(env.page.textContent,/Zahlenauswahl nicht verfügbar/);noUnsafeNext(env.page);
  env.restoreMenu();env.page.find('button','Übersicht erneut laden').click();await settle();
  assert.ok(env.page.find('button','Weiter'));assert.doesNotMatch(env.page.textContent,/Zahlenauswahl nicht verfügbar/);
});

test('R3-EUI01: absent review links display neutral copy; paused and active exams shield, valid completion works, stale deletion returns neutral copy',async t=>{
  const env=install(t,'#nachbereitung/pruefungstraining-modell-a');
  const {page,storage,location,navigation,window}=env;
  await import('../modules/study/app.js?r3-review-no-attempt');await settle();
  const sets=data('inhalte/lernen/katalog.json').sets.filter(e=>e.track==='pruefung');
  assert.equal(sets.length,7);
  for(const set of sets){
    await navigate(env,'#nachbereitung/'+set.id);
    assert.equal(navigation.hidden,false,set.id);
    assert.match(page.textContent,/Nachbereitung ist nach Abgabe eines vollständigen Versuchs verfügbar/,set.id);
    assert.doesNotMatch(page.textContent,/Lernhilfen sind bis zur Abgabe oder zum Abbruch/,set.id);
    assert.equal(page.querySelectorAll('article').length,0,'no protected entry displayed');
  }
  const actual=data('inhalte/lernen/sets/pruefungstraining-modell-a.json'),ids=actual.entries.map(x=>x.id);
  const store=createExamAttempts({storage,coordinate:async fn=>fn()});
  assert.ok((await store.start(actual.id,ids,await examSetFingerprint(actual.entries))).ok);
  event(window,examStateKey);await settle();
  assert.equal(navigation.hidden,true);assert.match(page.textContent,/Lernhilfen sind bis zur Abgabe oder zum Abbruch/);
  const paused={...store.snapshot().current,status:'paused'};
  storage.setItem(examStateKey,JSON.stringify({schemaVersion:1,current:paused,completed:{}}));event(window,examStateKey);await settle();
  assert.equal(navigation.hidden,true);assert.match(page.textContent,/Lernhilfen sind bis zur Abgabe oder zum Abbruch/);
  await store.abort(store.snapshot().current);event(window,examStateKey);await settle();
  assert.equal(navigation.hidden,false);assert.match(page.textContent,/Nachbereitung ist nach Abgabe eines vollständigen Versuchs verfügbar/);
  const result={...paused,status:'completed',results:Object.fromEntries(ids.map(id=>[id,'correct']))};delete result.answers;
  storage.setItem(examStateKey,JSON.stringify({schemaVersion:1,current:null,completed:{[actual.id]:result}}));
  const formId=actual.entries.find(e=>e.type==='form').id;
  await navigate(env,'#nachbereitung/'+actual.id+'/'+formId);
  for(let i=0;i<100&&!page.querySelector('article')&&page.textContent.includes('lädt');i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(page.querySelector('article')?.dataset.examReview,formId,page.textContent);
  storage.removeItem(examStateKey);event(window,examStateKey);await settle();
  assert.equal(page.querySelectorAll('article').length,0);
  assert.match(page.textContent,/Nachbereitung ist nach Abgabe eines vollständigen Versuchs verfügbar/);
  storage.setItem(examStateKey,'{invalid');event(window,examStateKey);await settle();
  assert.equal(navigation.hidden,true);assert.match(page.textContent,/Lernhilfen sind bis zur Abgabe oder zum Abbruch/);
});

test('R3-A11Y02: unrelated and relevant peer updates preserve static disclosure and actual logical keyboard node; true exam block removes it',async t=>{
  const {page,window,storage,document}=install(t,'#ueben/module-bestellen/bestellen-word-1');
  await import('../modules/study/app.js?r3-task-context');await settle();
  const getDetails=()=>page.querySelectorAll('details').find(d=>d.find('summary','Passende Fähigkeiten'));
  const details=getDetails(),link=details.querySelector('a');
  details.open=true;link.focus();
  storage.setItem('qa-unrelated-preference','on');event(window,'qa-unrelated-preference');await settle();
  assert.equal(getDetails(),details);assert.equal(details.open,true);assert.equal(document.activeElement,link);
  assert.equal(details.querySelector('a'),link);assert.ok(page.contains(link));
  event(window,'a1-kurs-lernstand-v2:initial:entry');await settle();
  assert.equal(getDetails(),details);assert.equal(details.open,true);assert.equal(document.activeElement,link);
  event(window,null);await settle();
  assert.equal(getDetails(),details);assert.equal(document.activeElement,link);
  const actual=data('inhalte/lernen/sets/pruefungstraining-modell-a.json');
  const store=createExamAttempts({storage,coordinate:async fn=>fn()});
  await store.start(actual.id,actual.entries.map(x=>x.id),await examSetFingerprint(actual.entries));
  event(window,examStateKey);await settle();
  assert.equal(getDetails(),undefined);assert.equal(page.contains(link),false);assert.notEqual(document.activeElement,link);
  assert.match(page.textContent,/Lernhilfen sind bis zur Abgabe oder zum Abbruch/);
  await store.abort(store.snapshot().current);event(window,examStateKey);await settle();
  const recovered=getDetails();assert.ok(recovered);assert.notEqual(recovered,details);assert.notEqual(recovered.open,true);assert.notEqual(document.activeElement,recovered.querySelector('a'));
});

test('R3-A11Y02: genuine live sequence refresh restores only the still-current logical link and never a revoked next action',async t=>{
  const {studySequenceControls}=await import('../modules/study/learning-sequence-study-ui.js');
  const {capabilityById}=await import('../modules/study/learning-capabilities-v1.js');
  const {canonicalTaskId}=await import('../modules/study/learning-progress-v2.js');
  const env=install(t,'#lernweg/pilot-zug/abfahrt-lesen');
  env.location.searchParams.set('folge','verkehrshinweise-weitergeben');
  const {page,document,window}=env;
  const skillId='verkehrshinweise-weitergeben',ids=capabilityById.get(skillId).steps.map(step=>step.targetId);
  const task=canonicalTaskId(ids[0]);
  const state={sequences:[{skillId,startedAt:100,taskIds:ids}],records:new Map([[task,{result:'correct',at:101}]])};
  const screen=[];
  const controls=studySequenceControls(ids[0],{snapshot:()=>state,catalogue,screen});
  page.append(controls.before,controls.after);
  const previous=controls.after.querySelector('a');assert.ok(previous);previous.focus();
  event(window,'a1-kurs-lernstand-v2:initial:entry');
  const replacement=controls.after.querySelector('a');assert.notEqual(replacement,previous);
  assert.equal(replacement.href,previous.href);assert.equal(document.activeElement,replacement);
  const details=controls.before.querySelector('details');assert.ok(details);
  details.open=true;
  const summary=details.querySelector('summary');summary.focus();
  event(window,'a1-kurs-lernstand-v2:initial:entry');
  assert.equal(controls.before.querySelector('details'),details);
  assert.equal(details.open,true);assert.equal(document.activeElement,summary);
  const next=controls.after.querySelector('a');next.focus();
  state.records.set(task,{result:'attempted',at:102});
  assert.equal(next.dispatchEvent(new Event('click',{cancelable:true})),false,'stale next guard still applies');
  event(window,'a1-kurs-lernstand-v2:initial:entry');
  assert.equal(controls.after.querySelector('a'),null);
  assert.equal(document.activeElement,document.body,'focus is not restored to revoked continuation');
  for(const dispose of screen)dispose();
});
