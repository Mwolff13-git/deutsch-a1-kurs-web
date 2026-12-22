import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {courseEntryIndex,courseEntryPosition,courseModuleEntryLabel,courseOverview,findCourseModuleRows,resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
import {courseStartActions,createCourseModuleViewState,renderCourseModule,renderCourseProgress} from '../modules/study/course-dashboard.js';
import {buildTopicFilter} from '../modules/study/learning-topic-navigation.js';
import {learningCapabilities} from '../modules/study/learning-capabilities-v1.js';

const read = async name => JSON.parse(await readFile(new URL('../inhalte/lernen/'+name,import.meta.url)));
const catalogue = new Map((await read('katalog.json')).sets.map(s=>[s.id,s]));
const index = resolveCourseIndex(await read('kursmenue.json'),catalogue);
const blank = {records:new Map(),sequences:[]};
const selected = (root,tag) => [...root.all(tag)][0];
class Element extends EventTarget {
  constructor(tag){super();this.tag=tag;}
  children=[]; dataset={}; value=''; open=false; isConnected=true; textContent='';
  classList={add:()=>{}}; style={setProperty:()=>{}};
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  setAttribute(){}
  *all(tag){if(this.tag===tag)yield this;for(const n of this.children)if(n instanceof Element)yield* n.all(tag);}
  text(){return this.textContent+this.children.map(n=>n instanceof Element?n.text():n).join('');}
}
globalThis.document={createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag)};

test('02 and 08: catalogue dashboard distinguishes completion, attempted items, and excluded scopes',()=>{
  const row=index.byModule.get('wortschatz')[0];
  const snapshot={records:new Map([[row.key,{result:'attempted',at:200}],['grundlagen-wochentage',{result:'correct',at:201}]])};
  const overview=courseOverview(index,snapshot);
  assert.equal(overview.counts.get('kurs').done,0);
  assert.equal(overview.counts.get('kurs').repeat,1);
  const page=new Element('main');
  renderCourseProgress(page,{overview});
  assert.match(page.text(),/0 \/ \d+ abgeschlossen/);
  assert.match(page.text(),/Ein Versuch allein zählt nicht/);
  assert.match(page.text(),/Kurskatalog.*Lernnetz.*Zugpilot.*Prüfungen/);
});

test('03: exact bilingual vocabulary headwords surface without indexing quiz content',()=>{
  const topic=index.byModule.get('wortschatz').filter(row=>row.set.id==='themenwortschatz-m01');
  for(const query of ['Freund','朋友']){
    assert.deepEqual(findCourseModuleRows(topic,query).map(row=>courseModuleEntryLabel(row)[0]),['der Freund','die Freundin']);
  }
  assert.deepEqual(courseModuleEntryLabel(topic[1]),['die Freundin','朋友（女）；女朋友']);
  const rows=courseEntryIndex([{id:'example',area:'ueben'}],new Map([['example',[
    {id:'card',type:'card',prompt:'Hund',zh:'狗',passage:'KEEP OUT',answers:['KEEP OUT']},
    {id:'choice',type:'choice',prompt:'KEEP OUT',zh:'KEEP OUT',passage:'KEEP OUT',answers:['KEEP OUT'],options:[{text:'KEEP OUT'}]},
    {id:'listen',type:'listen',audio:{normal:'clip.wav'},prompt:'KEEP OUT',transcript:'KEEP OUT'},
  ]]]));
  assert.doesNotMatch(JSON.stringify(rows),/KEEP OUT/);
  assert.deepEqual(rows[0][1][0][5],['Hund','狗']);
  assert.equal(rows[0][1][1].length,5);
});

test('04: only the bare topic or an existing explicit entry resolves',async()=>{
  const rows=(await read('sets/module-wege.json')).entries;
  assert.equal(courseEntryPosition('#ueben/module-wege',rows),0);
  assert.equal(courseEntryPosition('#ueben/module-wege/wege-read',rows),rows.findIndex(row=>row.id==='wege-read'));
  for(const target of ['existiert-nicht','%23','wege-read/unexpected',''])assert.equal(courseEntryPosition('#ueben/module-wege/'+target,rows),-1);
});

test('05: proven active sequence appears beside the latest task, not a duplicate or invented active sequence',()=>{
  const ability=learningCapabilities.find(a=>a.id==='namen-und-nummern');
  const first=ability.steps[0].targetId;
  const latest=index.byModule.get('wortschatz')[0];
  const activeSequence={skillId:ability.id,taskIds:ability.steps.map(step=>step.targetId),startedAt:100};
  const snapshot={records:new Map([[latest.key,{result:'learned',at:200}]]),activeSequence,sequences:[activeSequence]};
  let actions=courseStartActions({overview:{latest},snapshot,catalogue});
  assert.equal(actions.href,latest.href);
  assert.match(actions.sequence.href,/^\.\/\?folge=namen-und-nummern#/);
  assert.equal(actions.sequence.taskId,first);
  const same=index.all.find(row=>row.key===first);
  actions=courseStartActions({overview:{latest:same},snapshot,catalogue});
  assert.match(actions.href,/folge=namen-und-nummern/);
  assert.equal(actions.sequence,null);
  actions=courseStartActions({overview:{latest},snapshot:{...snapshot,activeSequence:null,sequences:[]},catalogue});
  assert.equal(actions.sequence,null);
  const mismatched={...activeSequence,taskIds:['module-wege/wege-read']};
  actions=courseStartActions({overview:{latest},snapshot:{...snapshot,activeSequence:mismatched,sequences:[mismatched]},catalogue});
  assert.equal(actions.sequence,null);
});

test('06: rerender after exiting a result keeps the module-specific query and group state',()=>{
  const page=new Element('main'),state=createCourseModuleViewState();
  const render=()=>renderCourseModule(page,{id:'wortschatz',index,state});
  render();
  const input=selected(page,'input');input.value='Freund';input.dispatchEvent(new Event('input'));
  const matched=[...page.all('details')].find(el=>el.text().includes('die Freundin'));
  assert.ok(matched?.open);
  matched.open=false;matched.dispatchEvent(new Event('toggle'));
  render();
  assert.equal(selected(page,'input').value,'Freund');
  assert.equal([...page.all('details')].find(el=>el.text().includes('die Freundin')).open,false);
  renderCourseModule(page,{id:'hoeren',index,state:createCourseModuleViewState()});
  assert.equal(selected(page,'input').value,'');
});

test('09 and 10: exact filter separates reading from choices, remembers only configured topic state',async()=>{
  const rows=(await read('sets/module-wege.json')).entries;
  const root=new Element('div');
  const add=(parent,tag,copy='')=>{const node=new Element(tag);node.textContent=copy;parent.append(node);return node;};
  const bilingual=(parent,tag,copy)=>add(parent,tag,copy.join(' · '));
  let saved, found;
  const render=(selected)=>buildTopicFilter(root,rows,items=>{found=items.map(({entry})=>entry.id);},
    add,bilingual,{selected,onChange:value=>{saved=value}});
  render();
  const select=selected(root,'select');
  select.value='read';select.dispatchEvent(new Event('change'));assert.deepEqual(found,['wege-read']);
  select.value='choice';select.dispatchEvent(new Event('change'));assert.deepEqual(found,['wege-frame']);
  select.value='listen';select.dispatchEvent(new Event('change'));assert.deepEqual(found,['wege-hear']);
  assert.equal(saved,'listen');
  root.replaceChildren();render(saved);
  assert.equal(selected(root,'select').value,'listen');
  assert.deepEqual(found,['wege-hear']);
  root.replaceChildren();render('unknown');
  assert.equal(selected(root,'select').value,'all');
  assert.equal(found.length,rows.length);
});
