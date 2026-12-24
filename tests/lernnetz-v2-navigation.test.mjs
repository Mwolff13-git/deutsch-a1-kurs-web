import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createV4Index,BONN_STEP,BONN_ENTRY} from '../modules/study/network-v4-data.js';
import {canonicalTaskId} from '../modules/study/learning-progress-v2.js';
import {cleanNetworkViewUI,readNetworkState,writeNetworkState,resolveNetworkRestore,resolveNetworkSwitch} from '../modules/study/network-v4-session.js';
import {carryNetworkOrigin,markNetworkDeparture,networkReturnHref} from '../modules/study/network-return-route.js';

const files=Object.fromEntries(['overview','catalog','relations'].map(name=>[name,JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+name+'.json',import.meta.url),'utf8'))]));
const make=context=>createV4Index({...files,context:context??{href:''}});
const route=BONN_ENTRY.split('/');
const entry=JSON.parse(readFileSync(new URL('../inhalte/lernen/sets/'+route[0]+'.json',import.meta.url),'utf8')).entries.find(row=>row.id===route[1]);

test('T06a / T16a, index: one verified Bonn search result, both paths, and separate verb',()=>{
 const index=make();
 for(const mode of ['themes','steps'])for(const query of ['abfahren','出发','Abfahrt finden','找出发车时间',entry.prompt,entry.zh]){
   const results=index.search(query,{limit:40,mode}),hits=results.filter(r=>[BONN_STEP,BONN_ENTRY].includes(r.id));
   assert.equal(hits.length,1,mode+' '+query);
   const [hit]=hits;
   assert.ok(results.slice(0,5).includes(hit),mode+' '+query);
   assert.equal(hit.id,mode==='themes'?BONN_ENTRY:BONN_STEP);
   assert.deepEqual(hit.searchTitle,['Abfahrt finden','找出发车时间']);
   assert.deepEqual(hit.searchEntrances.map(x=>[x.mode,x.node.id,x.node.href,x.node.progressId]),[
     ['themes',BONN_ENTRY,'#ueben/'+BONN_ENTRY,BONN_ENTRY],
     ['steps',BONN_STEP,'#lernweg/pilot-zug/abfahrt-lesen',BONN_ENTRY]
   ]);
   if(['abfahren','出发'].includes(query))assert.ok(results.some(n=>n.id==='verb:abfahren'&&!n.searchEntrances));
   assert.doesNotMatch(JSON.stringify(hit),/09:40/u);
 }
 for(const id of [BONN_STEP,BONN_ENTRY])assert.equal(index.search(id,{limit:1})[0].id,id);
 assert.equal(canonicalTaskId(BONN_STEP),BONN_ENTRY);
 assert.equal(canonicalTaskId(BONN_ENTRY),BONN_ENTRY);
});

test('Pilot grouping fails closed for changed source identity and is hidden during exam',()=>{
 const modified={...files,catalog:{...files.catalog,nodes:files.catalog.nodes.map(n=>n.id===BONN_ENTRY?{...n,progressId:'another-set/question'}:n)}};
 const index=createV4Index({...modified,context:{href:''}});
 assert.ok(index.search(entry.prompt).some(row=>row.id===BONN_ENTRY));
 assert.ok(index.search(entry.prompt).every(row=>!row.searchEntrances));
 const context={href:''},runtime=make(()=>context);
 assert.ok(runtime.search('abfahren').some(n=>n.searchEntrances));
 for(const status of ['active','paused']){context.status=status;assert.deepEqual(runtime.search('abfahren'),[]);}
});

const frame=(focus,mode='themes')=>({mode,focus,level:3,camera:{x:145,y:299,z:.72},viewport:{width:390,height:500}});
const themes=frame('sub:reisen:train-timetable'),steps=frame('zug-abfahrt-lesen','steps');
test('T06b / T07, model: persisted mode, camera, path, group, flags, query/paging and focus; no exercise state',()=>{
 const data=new Map(),store={getItem:key=>data.get(key),setItem:(key,val)=>data.set(key,val)};
 const ui={query:'出发',queryLimit:120,group:'t:reisen',cross:true,sequence:true,searchId:BONN_ENTRY,focus:'search',
   listId:BONN_ENTRY,listScroll:180,resultScroll:20,documentScroll:530,answer:'09:40',result:{correct:true},url:'https://wrong.invalid'};
 const state={mode:'themes',views:{themes:{frame:themes,history:[frame('t:reisen')],list:true,ui},
    steps:{frame:steps,history:[],list:false,ui:{group:'stage:3',query:'Lesen'}}}};
 assert.equal(writeNetworkState('all',state,store),true);
 const restored=readNetworkState('all',store);
 assert.deepEqual(restored.views.themes.frame,themes);
 assert.deepEqual(restored.views.themes.history,[frame('t:reisen')]);
 assert.equal(restored.views.themes.list,true);
 assert.deepEqual(restored.views.themes.ui,cleanNetworkViewUI(ui));
 assert.doesNotMatch([...data.values()][0],/09:40|wrong\.invalid|"answer"|"correct"/u);
 const switched=resolveNetworkSwitch(BONN_ENTRY,restored.views.steps,()=>true,'a1-root',{preferPrevious:true});
 assert.deepEqual(switched.frame,steps);assert.equal(switched.ui.group,'stage:3');assert.equal(switched.ui.query,'Lesen');
 assert.deepEqual(readNetworkState('pilot',store).views,{});
});

test('T07, model: removed targets fall back to nearest permitted parent, blocked storage works only in memory',()=>{
 const previous=frame('t:reisen'),state={frame:frame('removed'),history:[frame('a1-root'),previous,frame('removed-too')]};
 const available=id=>id==='a1-root'||id==='t:reisen';
 assert.deepEqual(resolveNetworkRestore(state,available,'a1-root'),{focus:previous.focus,frame:previous,history:[frame('a1-root')],missing:true});
 assert.deepEqual(resolveNetworkRestore({focus:'removed'},available,'a1-root'),{focus:'a1-root',frame:null,history:[],missing:true});
 const blocked=()=>({getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}});
 const storage=blocked(),snapshot={mode:'themes',views:{themes:{frame:themes,history:[],list:false,ui:{query:'出发'}}}};
 assert.equal(writeNetworkState('pilot',snapshot,storage),false);
 assert.equal(readNetworkState('pilot',storage).views.themes.ui.query,'出发');
 assert.deepEqual(readNetworkState('pilot',blocked()).views,{});
 assert.deepEqual(cleanNetworkViewUI({group:'<bad>',listId:'<img>',searchId:'x',focus:'inject',listScroll:Infinity,answer:'x'}),null);
});

test('Round trip uses only scoped navigation markers and leaves verb and task route intact',()=>{
 const map='https://example.test/course/faehigkeiten-baum.html?netz-v4=pilot';
 const verb=markNetworkDeparture('./verben/?verb=abfahren',map,'pilot');
 assert.equal(new URL(verb).searchParams.get('verb'),'abfahren');
 assert.equal(new URL(verb).searchParams.get('netz-ursprung'),'pilot');
 assert.equal(networkReturnHref('../faehigkeiten-baum.html',verb),map+'&netz-zurueck=1');
 const task=markNetworkDeparture('./#ueben/'+BONN_ENTRY,map,'all');
 assert.equal(new URL(task).hash,'#ueben/'+BONN_ENTRY);
 assert.match(networkReturnHref('./faehigkeiten-baum.html',task),/netz-v4=all&netz-zurueck=1$/u);
 assert.equal(markNetworkDeparture('https://elsewhere.test/c',map,'pilot'),'https://elsewhere.test/c');
 assert.equal(markNetworkDeparture('#faehigkeiten',map,'pilot'),'#faehigkeiten');
 assert.equal(networkReturnHref('../faehigkeiten-baum.html','https://example.test/course/verben/?netz-ursprung=https://wrong.invalid'),'../faehigkeiten-baum.html');
 assert.equal(networkReturnHref('https://wrong.invalid/faehigkeiten-baum.html',verb),'https://wrong.invalid/faehigkeiten-baum.html');
});

test('Sequence preserves the pilot marker across fresh hrefs and does not steal focus from its conclusion',()=>{
 const from='https://example.test/course/?folge=verkehrshinweise-weitergeben&netz-ursprung=pilot#lernweg/pilot-zug/abfahrt-lesen';
 const next=carryNetworkOrigin('./?folge=verkehrshinweise-weitergeben#lernweg/pilot-zug/gleiswechsel-hoeren',from);
 assert.equal(new URL(next).searchParams.get('folge'),'verkehrshinweise-weitergeben');
 assert.equal(new URL(next).searchParams.get('netz-ursprung'),'pilot');
 assert.match(new URL(next).hash,/gleiswechsel-hoeren$/u);
 const workshop=carryNetworkOrigin('./?folge=verkehrshinweise-weitergeben#ueben/goethe-a1-schreiben-alltag/r1-reparatur-verspaetung',next);
 assert.equal(new URL(workshop).searchParams.get('netz-ursprung'),'pilot');
 assert.equal(carryNetworkOrigin('/another-course/#ueben/exercise',from),'/another-course/#ueben/exercise');
 assert.equal(carryNetworkOrigin('https://wrong.invalid/#ueben/exercise',from),'https://wrong.invalid/#ueben/exercise');
 const conclusion=networkReturnHref('./faehigkeiten-baum.html#faehigkeiten/verkehrshinweise-weitergeben/abschluss',workshop,{restore:false});
 assert.equal(new URL(conclusion).searchParams.get('netz-v4'),'pilot');
 assert.equal(new URL(conclusion).searchParams.get('netz-ursprung'),'pilot');
 assert.equal(new URL(conclusion).searchParams.has('netz-zurueck'),false);
 const returned=networkReturnHref('./faehigkeiten-baum.html',conclusion);
 assert.match(returned,/netz-v4=pilot&netz-zurueck=1$/u);
});
