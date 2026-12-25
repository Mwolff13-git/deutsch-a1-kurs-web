import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {createRouteHistory,ROUTE_HISTORY_SLOT} from '../verben/modules/v16-history.js';
import {resolveCourseEntry,restorableCourseRoute} from '../verben/modules/course-entry.js';
import {blank,normalizeState,availableExtras,finishExtra,settleExtra,recordVerbPerformance,verbPerformance} from '../verben/modules/learning-model.js';
import {cardMarkup} from '../verben/modules/v16-card.js';
import {ruleMarkup} from '../verben/modules/v20-grammar-view.js';
import {pilot} from '../verben/modules/v20-grammar-pilot.js';
import {blankMixed,pickMixed,scoreMixedMain,validateMixed} from '../verben/modules/v18-mixed.js';
import {contextualGloss} from '../verben/modules/v18-word-gloss.js';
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
function element(){return {dataset:{},style:{},textContent:'',classList:new Set(),focus(){},replaceChildren(){},appendChild(){},setAttribute(k,v){this[k]=v;}};}
function legacyFixture(source,exp,setup){
  const elements=new Map(),storage=new Map();let body='',choices=[],grammarChoices=[],scope='';
  const get=k=>{if(!elements.has(k))elements.set(k,element());return elements.get(k);};
  const content={get innerHTML(){return body;},set innerHTML(value){body=value;scope='';
    choices=[...value.matchAll(/data-value="([^"]+)"/g)].map(([,val])=>({...element(),dataset:{value:val}}));
    grammarChoices=[...value.matchAll(/data-choice="([^"]+)"/g)].map(([,val])=>({...element(),dataset:{choice:val}}));},
    querySelectorAll:s=>s==='[data-value]'?choices:s==='[data-choice]'?grammarChoices:
      s==='.zh, .gv-translation'?[get('legacy-translation'),get('detail-translation')]:[],
    querySelector:s=>s==='article'?{insertAdjacentHTML(_,v){scope=v;}}:get(s)};
  const window={localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}};
  const document={querySelector:s=>s==='#content'?content:get(s),querySelectorAll:()=>[],createElement:element};
  window.document=document;
  setup?.(window,document);
  runInNewContext(courseStorageSource,{window});
  get('#showZh').checked=true;
  runInNewContext(source,{window,document,console,Math:Object.create(Math,{random:{value:()=>.5}}),confirm:()=>true});
  const legacy=window.A1Legacy;
  legacy.extend(exp.verbs);
  return {legacy,get,status:()=>({body,choices,grammarChoices,scope}),storage};
}
const legacySource=await read('modules/legacy.js');
const courseStorageSource=await read('modules/course-storage.js');
const exp=JSON.parse(await read('data/verb-expansion.json'));
test('integrated verb audio stops once on hide, ignores late callbacks and waits for another tap',async()=>{
  const clips=[],pageListeners={},documentListeners={};let hostDocument;
  const playerSrc=await read('audio-player.js');
  const {legacy,get}=legacyFixture(legacySource,exp,(window,document)=>{
    const bind=(handlers)=>(name,fn)=>{(handlers[name]??=[]).push(fn);};
    hostDocument=document;
    window.addEventListener=bind(pageListeners);
    document.addEventListener=bind(documentListeners);
    window.location={href:'https://example.invalid/kurstest/verben/'};
    window.A1_VERBEN_GOOGLE_AUDIO={Ich:'audio/'+'a'.repeat(24)+'.wav'};
    window.Audio=class{
      constructor(){this.pauses=0;this.events={};clips.push(this);}
      addEventListener(name,fn){this.events[name]=fn;}
      play(){return new Promise(resolve=>{this.resolve=resolve;});}
      pause(){this.pauses++;}
    };
    runInNewContext(playerSrc,{window,URL});
  });
  const run=(handlers,name)=>handlers[name]?.forEach(fn=>fn({persisted:true}));
  assert.equal(documentListeners.visibilitychange.length,1);
  assert.equal(pageListeners.pagehide.length,1);
  assert.equal(legacy.play('Ich'),true);
  run(documentListeners,'visibilitychange');
  assert.equal(clips[0].pauses,0,'visibility event while visible must not stop playback');
  hostDocument.hidden=true;
  run(documentListeners,'visibilitychange');
  run(pageListeners,'pagehide');
  assert.equal(clips[0].pauses,1);
  clips[0].resolve();await Promise.resolve();
  clips[0].events.ended();clips[0].events.error();
  assert.equal(get('#mediaStatus').textContent,'');
  hostDocument.hidden=false;
  run(pageListeners,'pageshow');
  run(documentListeners,'visibilitychange');
  assert.equal(clips.length,1,'no implicit bfcache resume');
  assert.equal(legacy.play('Ich'),true);
  clips[1].resolve();await Promise.resolve();
  assert.match(get('#mediaStatus').textContent,/Wiedergabe läuft/);
  assert.equal(clips[1].pauses,0);
});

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
test('mixed draws use latest complete first passes from list redo, preserving old archive and fresh turns',()=>{
  const ids=['sein','haben','fragen'], verbs=ids.map(id=>({id}));
  const s=blank(),mixed=blankMixed();
  scoreMixedMain(mixed,'sein',Array(6).fill(false),'normal');
  scoreMixedMain(mixed,'haben',Array(6).fill(true),'normal');
  const draw=(archive,performance)=>pickMixed(archive,ids,{latestScores:performance,random:()=>.5});
  assert.equal(draw(mixed,undefined),'sein');
  assert.equal(recordVerbPerformance(s,'sein',Array(6).fill(true)),true);
  assert.equal(recordVerbPerformance(s,'haben',Array(6).fill(false)),true);
  assert.equal(draw(mixed,s.performance),'haben');
  assert.equal(recordVerbPerformance(s,'haben',[true,true]),false,'two retry responses cannot re-score');
  const restored=normalizeState(JSON.parse(JSON.stringify(s)),{},verbs);
  const restoredArchive=validateMixed(JSON.parse(JSON.stringify(mixed)),ids);
  assert.deepEqual(restoredArchive.scores,{sein:0,haben:6});
  assert.equal(draw(restoredArchive,restored.performance),'haben');
  assert.equal(verbPerformance(restored,'haben',restoredArchive.scores).stars,0);
  assert.equal(pickMixed({...mixed,turn:2,recent:['sein'],visited:['sein']},ids,{latestScores:restored.performance,random:()=>.5}),'fragen');
  const onlyList=blank();recordVerbPerformance(onlyList,'haben',Array(6).fill(false));
  assert.equal(draw(blankMixed(),onlyList.performance),'haben','list-only reports are known to the mixer');
});
test('legacy expansion gaps use the reviewed abfahren choices and retain the intended answer',()=>{
  const {legacy,get,status}=legacyFixture(legacySource,exp);
  legacy.open('gap');
  const offset=exp.verbs.findIndex(v=>v.de==='abfahren');
  for(let i=0;i<20+offset;i++)get('#nextQ').onclick();
  const {body,choices}=status();
  assert.match(body,/<h2 lang="de">Der Bus ___ um neun Uhr ab\.<\/h2>/);
  assert.deepEqual(choices.map(c=>c.dataset.value).sort(),['abfährt','fahrt','fährt']);
  choices.find(x=>x.dataset.value==='fährt').onclick();
  assert.match(get('#feedback').innerHTML,/<span lang="de">✅ Richtig!<\/span> · <span lang="zh-Hans">回答正确！<\/span>/);
  assert.match(get('#feedback').innerHTML,/<p lang="de"><strong>Der Bus fährt um neun Uhr ab\.<\/strong><\/p>/);
});
test('bilingual legacy German prompts, actions and feedback are semantically tagged',()=>{
  const {legacy,get,status}=legacyFixture(legacySource,exp);
  legacy.open('conj');
  assert.match(status().body,/<span lang="de">Wähle die Verbform zu/);
  assert.match(status().body,/<span lang="zh-Hans">继续<\/span>/);
  status().choices.find(x=>x.dataset.value==='bin').onclick();
  assert.match(get('#feedback').innerHTML,/<span lang="de">ich bin<\/span>/);
  legacy.open('order');
  assert.match(status().body,/<span lang="de">Antwort prüfen ✓<\/span> · <span lang="zh-Hans">检查答案<\/span>/);
  get('#check').onclick();
  assert.match(get('#feedback').innerHTML,/<span lang="de">Bitte alle Wörter auswählen\.<\/span>/);
  legacy.open('practice');
  for(let i=0;i<3;i++){status().grammarChoices[0].onclick();get('#nextGrammar').onclick();}
  assert.match(status().body,/<span lang="de">Wähle die richtige deutsche Wortstellung\.<\/span> · <span lang="zh-Hans">请选择正确的德语语序。<\/span>/);
  status().grammarChoices[0].onclick();
  assert.match(get('#feedback').innerHTML,/<p lang="de">Im normalen Aussagesatz/);
  get('#nextGrammar').onclick();
  for(let i=4;i<12;i++){status().grammarChoices[0].onclick();get('#nextGrammar').onclick();}
  assert.match(status().body,/<span lang="de">Noch einmal üben ↻<\/span>/);
  legacy.open('test');
  for(let i=0;i<10;i++){status().choices[0].onclick();get('#advance').onclick();}
  assert.match(status().body,/<span lang="de">🏆 Verben-Quiz abgeschlossen!<\/span> · <span lang="zh-Hans">小测验完成！<\/span>/);
});
test('legacy translation checkbox updates old and extended translations but preserves instructions',()=>{
  const {legacy,get}=legacyFixture(legacySource,exp);
  legacy.open('grammar');
  get('instruction').hidden=false;
  get('#showZh').checked=false;get('#showZh').onchange();
  assert.equal(get('legacy-translation').hidden,true);
  assert.equal(get('detail-translation').hidden,true);
  assert.equal(get('instruction').hidden,false);
  get('#showZh').checked=true;get('#showZh').onchange();
  assert.equal(get('legacy-translation').hidden,false);
  assert.equal(get('detail-translation').hidden,false);
});
test('a fresh final-list verb still shows zero learned and the aria label distinguishes the meter',()=>{
  const {legacy,get}=legacyFixture(legacySource,exp);
  legacy.header(0,152,'learned');
  assert.equal(get('#counter').textContent,'0 / 152');
  assert.equal(get('#bar').style.width,'0%');
  assert.equal(get('#taskProgress')['aria-label'],'Gelernte Verben · 已学动词');
  assert.equal(get('#taskProgress')['aria-valuetext'],'0 von 152 Verben · 已学 0 / 152 个动词');
  assert.equal(get('#counterKind').hidden,false);
  legacy.open('test');
  assert.equal(get('#taskProgress')['aria-valuemax'],10);
  assert.equal(get('#counterKind').hidden,true);
});
test('only the two exact ein sentences get a contextual separable-particle gloss',()=>{
  assert.match(contextualGloss('ein','Wir steigen hier in den Bus ein.'),/einsteigen（上车）/);
  assert.match(contextualGloss('ein','Ich kaufe im Supermarkt ein.'),/einkaufen（购物）/);
  assert.equal(contextualGloss('ein','Ich kaufe ein Buch.'),null);
  assert.equal(contextualGloss('ein','Wir steigen hier in den Bus ein!'),null);
  const {legacy}=legacyFixture(legacySource,exp);
  assert.equal(legacy.wordMeaning('ein','Ich kaufe ein Buch.'),'一个');
});

test('legacy order builds and scores the exact authorized inverted sentence with correct capitalization',()=>{
 const {legacy,get}=legacyFixture(legacySource+'\nqidx=5;orderRound=0;',exp);
 for(const name of ['#bank','#answer']){
   const node=get(name);
   node.children=[];
   node.replaceChildren=()=>{node.children=[];};
   node.appendChild=child=>{node.children.push(child);};
 }
 legacy.open('order');
 const pick=word=>{
   const chip=get('#bank').children.find(b=>b.textContent===word&&!b.disabled);
   assert.ok(chip,'missing chip '+word);chip.onclick();
 };
 pick('Deutsch');pick('lerne');pick('ich');
 assert.deepEqual(get('#answer').children.map(b=>b.textContent),['Deutsch','lerne','ich']);
 get('#check').onclick();
 assert.match(get('#feedback').innerHTML,/Richtig!/);
 assert.match(get('#feedback').innerHTML,/Diese Reihenfolge ist auch richtig/);
});
