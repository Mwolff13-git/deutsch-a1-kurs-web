import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {createRouteHistory,ROUTE_HISTORY_SLOT} from '../verben/modules/v16-history.js';
import {resolveCourseEntry,restorableCourseRoute} from '../verben/modules/course-entry.js';
import {blank,availableExtras,finishExtra,settleExtra} from '../verben/modules/learning-model.js';
import {cardMarkup} from '../verben/modules/v16-card.js';
import {ruleMarkup} from '../verben/modules/v20-grammar-view.js';
import {pilot} from '../verben/modules/v20-grammar-pilot.js';
const read=p=>readFile(new URL('../verben/'+p,import.meta.url),'utf8');

test('matching internal history wins after deep-link reload; fresh, wrong URL and stale epoch do not',()=>{
  const context={epoch:3,verbs:new Map([['fahren',{}]]),grammar:new Map([['ort-zeit',{}]])};
  assert.deepEqual(resolveCourseEntry('?verb=fahren',context.verbs,context.grammar),{type:'verb',id:'fahren'});
  assert.deepEqual(resolveCourseEntry('?ansicht=grammatik',context.verbs,context.grammar),{type:'basics'});
  for(const search of ['?verb=fahren','?ansicht=grammatik']){
    const win={location:{href:'https://test/verben/'+search},history:{state:null},addEventListener(){}};
    const rh=createRouteHistory(win);
    assert.equal(rh.current(),null);
    win.history.state={[ROUTE_HISTORY_SLOT]:{version:1,page:win.location.href,snapshot:{view:'overview',routeKey:'overview',epoch:3}}};
    assert.equal(restorableCourseRoute(rh.current(),context),true);
    assert.equal(restorableCourseRoute(rh.current(),{...context,epoch:4}),false);
    win.history.state[ROUTE_HISTORY_SLOT].page='https://test/verben/?verb=gehen';
    assert.equal(rh.current(),null);
  }
  assert.equal(restorableCourseRoute({epoch:3,view:'legacy',routeKey:'legacy:depth:gone',exerciseView:'depth:gone'},context),false);
  assert.equal(restorableCourseRoute({epoch:3,view:'flow',routeKey:'free:fahren:card',manual:{cursor:{id:'fahren',kind:'card'}}},context),true);
});
test('verb lemma and grammar explanations are toggleable, controls stay bilingual',()=>{
  const ui={esc:String,words:(z,d)=>d+' '+z,pair:()=>'',action:()=>'',audio:()=>'',hasAudio:()=>false};
  const v={id:'fahren',de:'fahren',zh:'乘车',forms:['fahre','fährst','fährt','fahren','fahrt','fahren'],examples:[]};
  const markup=cardMarkup(v,{}, {de:'Reise',zh:'旅行'}, 1, 1,ui,false,()=>[]);
  assert.match(markup,/<p class="zh gv-translation" lang="zh-Hans">乘车<\/p>/);
  assert.match(markup,/Person 人称/);
  const rule=ruleMarkup(pilot[0]);
  assert.match(rule,/<summary><span lang="de">Warum\?<\/span> <span lang="zh-Hans">· 为什么？<\/span>/);
  assert.match(rule,/<span lang="zh-Hans" class="zh gv-translation">/);
});
test('incorrect or missed extras stay in retry list without looping the guided round',()=>{
  const group={id:'test',verbIds:['fahren'],contrast:[{options:['fahren']}],dialogueTask:{options:[]}};
  const s=blank();s.status.fahren={attempted:true};
  s.cursor={id:'fahren',kind:'contrastFeedback',extra:'test-c0',next:'gehen'};s.feedback={ok:false};
  finishExtra(s,[group]);
  assert.equal(s.extras['test-c0'],'deferred');assert.equal(s.cursor.extra,'test-dialogue');
  s.cursor.kind='dialogueFeedback';s.feedback={ok:false};finishExtra(s,[group]);
  assert.equal(s.extras['test-dialogue'],'deferred');assert.equal(s.cursor.id,'gehen');
  assert.equal(availableExtras(s,[group]).length,0);assert.equal(availableExtras(s,[group],true).length,2);
  settleExtra(s,{kind:'dialogueFeedback',extra:'test-dialogue'},{ok:true});
  assert.equal(availableExtras(s,[group],true).length,1);
});
function element(){return {dataset:{},style:{},textContent:'',replaceChildren(){},appendChild(){},setAttribute(k,v){this[k]=v;}};}
function legacyFixture(source,exp){
  const elements=new Map(),storage=new Map();let body='',choices=[],scope='';
  const get=k=>{if(!elements.has(k))elements.set(k,element());return elements.get(k);};
  const content={get innerHTML(){return body;},set innerHTML(value){body=value;scope='';
    choices=[...value.matchAll(/data-value="([^"]+)"/g)].map(([,val])=>({...element(),dataset:{value:val}}));},
    querySelectorAll:s=>s==='[data-value]'?choices:[],
    querySelector:s=>s==='article'?{insertAdjacentHTML(_,v){scope=v;}}:get(s)};
  const window={A1CourseVerbsStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
  const document={querySelector:s=>s==='#content'?content:get(s),querySelectorAll:()=>[],createElement:element};
  get('#showZh').checked=true;
  runInNewContext(source,{window,document,console,Math:Object.create(Math,{random:{value:()=>.5}}),confirm:()=>true});
  const legacy=window.A1Legacy;
  legacy.extend(exp.verbs);
  return {legacy,get,status:()=>({body,choices,scope}),storage};
}
const legacySource=await read('modules/legacy.js');
const exp=JSON.parse(await read('data/verb-expansion.json'));
test('Satzbau reaches every one-example expansion and displays the actual 40-verb scope',()=>{
  const {legacy,get,status}=legacyFixture(legacySource,exp);
  legacy.open('order');
  for(let i=0;i<20;i++)get('#nextQ').onclick();
  for(const verb of exp.verbs){
    assert.equal(verb.examples.length,1);
    assert.ok(status().body.includes(verb.examples[0][1]),verb.id);
    assert.match(status().scope,/Auswahl: 40 Verben/);
    get('#nextQ').onclick();
  }
});
test('ordinary Verbtest keeps choices and recorded answer after leaving/returning',()=>{
  const {legacy,get,status,storage}=legacyFixture(legacySource,exp);
  legacy.open('test');
  const options=()=>status().choices.map(x=>x.dataset.value);
  const first=options();assert.ok(first.length>1);
  legacy.open('grammar');legacy.open('test');assert.deepEqual(options(),first);
  status().choices[0].onclick();
  const history=[...storage];
  assert.equal(status().choices[0]['aria-pressed'],'true');
  legacy.open('grammar');legacy.open('test');
  assert.deepEqual(options(),first);assert.equal(status().choices[0]['aria-pressed'],'true');
  assert.ok(status().choices.every(x=>x.disabled));assert.equal(get('#advance').hidden,false);
  status().choices[0].onclick();assert.deepEqual([...storage],history);
  get('#advance').onclick();assert.match(status().body,/第 2 \/ /);
  legacy.open('grammar');legacy.open('test');assert.match(status().body,/第 2 \/ /);
  get('#restartVerbTest').onclick();assert.match(status().body,/第 1 \/ /);
  assert.ok(status().choices.every(x=>!x.disabled));assert.deepEqual([...storage],history);
});
test('embedded verb help provides German and Chinese',async()=>{
  const index=await read('index.html');
  for(const name of ['id="jsWarning"','class="notice"']){
    const start=index.indexOf(name);assert.ok(start>0);
    const excerpt=index.slice(start,start+420);
    assert.match(excerpt,/<span lang="de">/);assert.match(excerpt,/<span lang="zh-Hans">/);
  }
});
