import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {learningCapabilities, capabilityById} from '../modules/study/learning-capabilities-v1.js';
import {canonicalTaskId} from '../modules/study/learning-progress-v2.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
import {capabilityConclusionVariants, capabilityTarget, carryFullSequencePreview, isFullSequencePreview,
  requiredSequenceResult, sequenceChoicesForTask, sequenceForTask, sequenceNextStep, sequenceTaskHref,
  studySequenceNavigation} from '../modules/study/learning-sequence-navigation.js';
import {appendCapabilitySearchResults,findCapabilities} from '../modules/study/skill-network-capabilities-ui.js';
import {studySequenceControls} from '../modules/study/learning-sequence-study-ui.js';
import {pilotSteps} from '../modules/study/rail-pilot-data.js';
import {skillPaths} from '../modules/study/skill-tree-data.js';

const json = path => JSON.parse(readFileSync(new URL('../inhalte/lernen/' + path, import.meta.url)));
export const catalogue = new Map(json('katalog.json').sets.map(set => [set.id, set]));
const sourceById = new Map([
  ...pilotSteps.map(row => ['zug-' + row.id, row]),
  ...skillPaths.flatMap(path => path.steps.map(row => [row.id, row])),
]);
const sets = new Map();
export function sourceEntry(targetId) {
  const source = sourceById.get(targetId);
  if (source?.entry) return source.entry;
  const [setId, entryId] = source?.source ?? targetId.split('/');
  const set = catalogue.get(setId);
  assert.ok(set && !isExamSet(set), targetId);
  if (!sets.has(setId)) sets.set(setId, json('sets/' + set.file));
  const entry = sets.get(setId).entries.find(row => row.id === entryId);
  assert.ok(entry, targetId);
  return entry;
}
const ids = ability => ability.steps.map(step => step.targetId);
const run = ability => ({skillId: ability.id, startedAt: 100, taskIds: ids(ability)});
const expectedResult = entry => entry.type === 'card' ? 'learned'
  : entry.type === 'self' || entry.type === 'form' && !entry.fields.every(row=>row.answers?.length) ? 'reviewed'
  : 'correct';
const full = {full:true};

test('16 A14b capabilities found in German and simplified Chinese at exact ability hash', () => {
  assert.equal(learningCapabilities.length, 16);
  for (const ability of learningCapabilities) {
    for (const title of ability.title) {
      assert.ok(findCapabilities(title,16).items.some(row =>
        row.id===ability.id && row.rank===0 && row.href==='#faehigkeiten/'+ability.id), title);
    }
  }
  assert.deepEqual(findCapabilities(''), {count:0,items:[]});
});

test('48 exact task positions -> 32 continuation routes and 16 completions; 47 canonical result types', () => {
  let continuations=0, completions=0;
  const keys = new Set(), totals = {}, variantCount = new Set();
  for (const ability of learningCapabilities) {
    const sequence = run(ability);
    const snapshot = {sequences:[sequence], records:new Map()};
    const visit = index => studySequenceNavigation(snapshot, ids(ability)[index], ability.id, catalogue, full);
    for (const targetId of capabilityConclusionVariants(ability)) variantCount.add(targetId);
    for (const [index, targetId] of ids(ability).entries()) {
      const key = canonicalTaskId(targetId), expected = expectedResult(sourceEntry(targetId));
      assert.equal(requiredSequenceResult(targetId),expected,targetId);
      if (!keys.has(key)) totals[expected] = (totals[expected] ?? 0) + 1;
      keys.add(key);
      assert.equal(visit(index)?.continuation,null,targetId);
      snapshot.records.set(key,{result:expected,at:99});
      assert.equal(visit(index)?.continuation,null,targetId+' old result');
      for (const wrong of ['attempted','learned','correct','reviewed'].filter(x=>x!==expected)) {
        snapshot.records.set(key,{result:wrong,at:101});
        assert.equal(visit(index)?.continuation,null,targetId+' wrong result '+wrong);
      }
      snapshot.records.set(key,{result:expected,at:101});
      const next = visit(index)?.continuation?.href;
      assert.ok(next,targetId);
      if (index < 2) {
        const nextTarget = ids(ability)[index+1];
        assert.equal(next,sequenceTaskHref(capabilityTarget(nextTarget,null,catalogue),ability.id));
        continuations++;
      } else {
        assert.equal(next,'./faehigkeiten-baum.html#faehigkeiten/'+ability.id+'/abschluss');
        completions++;
      }
    }
    const [first,second] = ids(ability);
    snapshot.records.delete(canonicalTaskId(first));
    assert.equal(sequenceNextStep(snapshot,sequence,full).targetId,first);
    assert.equal(visit(1)?.continuation?.href,
      sequenceTaskHref(capabilityTarget(first,null,catalogue),ability.id),second+' out of order');
    assert.equal(studySequenceNavigation(snapshot,first,null,catalogue,full),null,'free stays free');
  }
  assert.deepEqual({continuations,completions,count:keys.size,variants:variantCount.size},
    {continuations:32,completions:16,count:47,variants:17});
  assert.deepEqual(totals,{learned:5, reviewed:17, correct:25});
});

test('W04/W32 routes keep their explicit contexts or offer both named choices; never infer from recency', () => {
  const rows = ['namen-und-nummern','beschwerden-und-hilfe'].map(id=>capabilityById.get(id));
  const shared = 'menschen-transfer-rueckruf';
  const snapshot = {sequences:rows.map(run).reverse(),records:new Map()};
  assert.equal(sequenceForTask(snapshot,shared,null,full),null);
  assert.equal(studySequenceNavigation(snapshot,shared,null,catalogue,full),null);
  const options = sequenceChoicesForTask(snapshot,shared,catalogue);
  assert.deepEqual(new Set(options.map(x=>x.id)),new Set(rows.map(x=>x.id)));
  for (const row of rows) {
    const choice=options.find(x=>x.id===row.id);
    assert.deepEqual(choice.title,row.title);
    assert.equal(choice.href,sequenceTaskHref(capabilityTarget(shared,null,catalogue),row.id));
    const route=studySequenceNavigation(snapshot,shared,row.id,catalogue,full);
    assert.equal(route.ability.id,row.id);
    snapshot.records.set(canonicalTaskId(shared),{result:'correct',at:101});
    const next=studySequenceNavigation(snapshot,shared,row.id,catalogue,full);
    assert.equal(next.continuation.href,
      sequenceTaskHref(capabilityTarget(row.steps[0].targetId,null,catalogue),row.id));
    snapshot.records.clear();
  }
  assert.equal(sequenceForTask(snapshot,shared,'ort-weg-richtung',full),null);
  const wrongOrder = {...run(rows[0]),taskIds:ids(rows[0]).reverse()};
  assert.equal(sequenceForTask({...snapshot,sequences:[wrongOrder]},shared,rows[0].id,full),null);
  assert.deepEqual(sequenceChoicesForTask({...snapshot,sequences:[run(rows[0])]},shared,catalogue),[]);
});

test('full mode is opt-in; local continuation carries the flag, and protected routes none', () => {
  const src='https://host.test/kurs/?netz-gruppen=v2-voll#lernweg/abc';
  const read=href=>new URL(carryFullSequencePreview(href,src),src);
  assert.ok(isFullSequencePreview(src));
  assert.equal(isFullSequencePreview(src.replace('v2-voll','v2')),false);
  assert.equal(read('./?folge=zeit-und-datum#ueben/a/b').searchParams.get('netz-gruppen'),'v2-voll');
  const conclusion=read('./faehigkeiten-baum.html#faehigkeiten/zeit-und-datum/abschluss');
  assert.equal(conclusion.searchParams.get('netz-v4'),'all');
  assert.equal(conclusion.searchParams.get('netz-gruppen'),'v2-voll');
  assert.equal(carryFullSequencePreview('https://outside.test/other#ueben/a/b',src),'https://outside.test/other#ueben/a/b');
  const exams=[...catalogue.values()].filter(row=>isExamSet(row));
  assert.equal(exams.length,7);
  for (const exam of exams) assert.equal(capabilityTarget(exam.id+'/first',null,catalogue),null);
});

function domFixture(t, requested) {
  let shield=false;
  class Element extends EventTarget {
    children=[]; dataset={}; attributes=new Map(); hidden=false; ownText='';
    classList={add:name=>this.className+=' '+name};
    constructor(tag){super();this.tag=tag;}
    append(...rows){this.children.push(...rows);}
    replaceChildren(...rows){this.children=rows;}
    setAttribute(name,value){this.attributes.set(name,value);}
    closest(selector){return selector==='.study-writing'?this:null;}
    get childElementCount(){return this.children.filter(row=>row instanceof Element).length;}
    set textContent(value){this.ownText=value;this.children=[];}
    get textContent(){return this.ownText+this.children.map(row=>row?.textContent??row).join('');}
  }
  const location=new URL('https://example.test/kurs/?netz-gruppen=v2-voll');
  if(requested)location.searchParams.set('folge',requested);
  const overrides={location,window:new EventTarget(),localStorage:{getItem:()=>null,key:()=>null,length:0},
    document:{createElement:tag=>new Element(tag),body:{hasAttribute:()=>shield}}};
  const prior=Object.keys(overrides).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
  for(const [key,value] of Object.entries(overrides))Object.defineProperty(globalThis,key,{value,configurable:true});
  const screen=[];
  t.after(()=>{for(const dispose of screen)dispose();for(const [key,descriptor] of prior){
    if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }});
  const state={sequences:[],records:new Map()};
  return {location,screen,state,make:tag=>new Element(tag),shield:value=>{shield=value;},
    controls:taskId=>studySequenceControls(taskId,{snapshot:()=>state,catalogue,screen}),
    click:element=>element.dispatchEvent(new Event('click',{cancelable:true})),
    record:(id,result,at=101)=>state.records.set(canonicalTaskId(id),{result,at})};
}

test('full DOM uses primary continuation and guards stale clicks and new writing drafts', t=>{
  const ability=capabilityById.get('sich-und-andere-vorstellen');
  const f=domFixture(t,ability.id), n=ability.steps[1].targetId;
  f.state.sequences=[run(ability)];
  f.record(ability.steps[0].targetId,'learned');
  const controls=f.controls(n), panel=f.make('form'), states=[];
  controls.watchFields(panel);
  controls.watchSequenceContext((active,permitted,fullActive)=>states.push([active,permitted,fullActive]));
  assert.deepEqual(states.at(-1),[true,true,true]);
  assert.ok(controls.after.hidden);
  f.record(n,'reviewed');
  controls.onSaved('reviewed');
  let next=controls.after.children[0];
  assert.equal(next.dataset.studySequenceNext,'');
  assert.match(next.className,/study-sequence-primary/);
  assert.match(next.href,/netz-gruppen=v2-voll/);
  assert.ok(f.click(next));
  panel.dispatchEvent(new Event('input',{bubbles:true}));
  assert.equal(f.click(next),false,'old visible action cannot use a draft edited since review');
  assert.ok(controls.after.hidden);
  controls.onSaved('reviewed');
  next=controls.after.children[0];
  assert.equal(next.dataset.studySequenceNext,'');
  f.shield(true);
  assert.equal(f.click(next),false,'guard rechecked before a click on a stale link');
  controls.refresh();
  assert.ok(controls.before.hidden&&controls.after.hidden);
});

test('full DOM preserves free shared entry and exposes only valid named choices; capability results are guarded', t=>{
  const f=domFixture(t), shared='menschen-transfer-rueckruf';
  f.state.sequences=['namen-und-nummern','beschwerden-und-hilfe'].map(id=>run(capabilityById.get(id)));
  const controls=f.controls(shared);
  controls.watchSequenceContext((active,permitted,explicit)=>assert.deepEqual([active,permitted,explicit],[false,true,false]));
  const card=controls.before.children[0].children[0];
  assert.equal(card.className,'study-sequence-choices');
  const [a,b]=card.children.filter(row=>row.tag==='a');
  assert.deepEqual([a.dataset.studySequenceChoice,b.dataset.studySequenceChoice],
    ['namen-und-nummern','beschwerden-und-hilfe']);
  assert.ok(controls.after.hidden);
  assert.ok(f.click(b));
  f.state.sequences.pop();
  assert.equal(f.click(a),false,'choice no longer applies after one of two active contexts closes');
  const results=f.make('ul'), first=learningCapabilities[0];
  assert.ok(appendCapabilitySearchResults(results,first.title[1])>=1);
  const link=results.children[0].children[1].children[0].children[0];
  assert.equal(link.href,'#faehigkeiten/'+first.id);
  f.shield(true);
  assert.equal(f.click(link),false);
  assert.equal(appendCapabilitySearchResults(f.make('ul'),first.title[0]),0);
  f.shield(false);
  f.location.searchParams.delete('netz-gruppen');
  assert.equal(appendCapabilitySearchResults(f.make('ul'),first.title[0]),0);
});
