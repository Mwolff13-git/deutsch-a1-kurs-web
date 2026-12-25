import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {learningCapabilities,capabilityById} from '../modules/study/learning-capabilities-v1.js';
import {capabilityTarget, capabilityConclusionVariants, requiredSequenceResult} from '../modules/study/learning-sequence-navigation.js';
import {pilotSteps} from '../modules/study/rail-pilot-data.js';
import {skillPaths} from '../modules/study/skill-tree-data.js';
// Run on the generated private candidate: EDGE_PATH=... node tests/study-browser-full-abilities.mjs .
// Real Chromium, isolated origin/profile; uses actual authored audio, no user data.
const width=Number(process.env.QA_WIDTH||390);
const dir=path.resolve(process.argv[2]||'.'), prefix='/deutsch-a1-kurs-web/';
const browser=process.env.EDGE_PATH || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'chromium');
const mime={'.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'), rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const p=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!url.pathname.startsWith(prefix)||!p.startsWith(dir+path.sep))return res.writeHead(404).end();
  const d=await fs.readFile(p);const h={'Content-Type':mime[path.extname(p)]||'application/octet-stream','Content-Length':d.length};
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  if(range&&p.endsWith('.wav')){const a=Number(range[1]),b=range[2]?Math.min(Number(range[2]),d.length-1):d.length-1;
   if(a>b)return res.writeHead(416,{'Content-Range':'bytes */'+d.length}).end();
   return res.writeHead(206,{...h,'Accept-Ranges':'bytes','Content-Length':b-a+1,'Content-Range':'bytes '+a+'-'+b+'/'+d.length}).end(d.subarray(a,b+1));}
  return res.writeHead(200,h).end(d);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'de-a1-course-browser-'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const child=spawn(browser,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0','--user-data-dir='+temp,'about:blank'],{windowsHide:true,stdio:'ignore'});
let launchError;child.on('error',e=>{launchError=e});
let ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+prefix;
 let endpoint, target;
 for(let i=0;i<120&&!target;i++){if(launchError)throw launchError;try{const raw=await fs.readFile(path.join(temp,'DevToolsActivePort'),'utf8'); endpoint='http://127.0.0.1:'+raw.split('\n')[0];const t=await fetch(endpoint+'/json/list');target=(await t.json()).find(x=>x.type==='page');}catch{}if(!target)await wait(100);}
 assert.ok(target,'Edge target');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
 let next=0;const pending=new Map(),errors=[],failedResources=[];
 ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){const [resolve,reject]=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(JSON.stringify(m.error))):resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push({text:m.params.exceptionDetails.text,description:m.params.exceptionDetails.exception?.description});
 if(m.method==='Network.responseReceived'&&m.params.response.status>=400)failedResources.push({url:m.params.response.url,status:m.params.response.status});
 });
 const call=(method,params={})=>new Promise((r,j)=>{
   const id=++next;
   const timer=setTimeout(()=>{pending.delete(id);j(Error('CDP timeout: '+method));},15000);
   pending.set(id,[value=>{clearTimeout(timer);r(value);},error=>{clearTimeout(timer);j(error);}]);
   ws.send(JSON.stringify({id,method,params}));
 });
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 async function eventually(exp,msg,ms=8500){
   const until=Date.now()+ms;let detail='';
   while(Date.now()<until){try{const r=await ev(exp);if(r)return r;}catch(error){detail=String(error).slice(0,400);}await wait(110);}
   let state={};
   try{state=await ev(`(()=>{const id=x=>document.getElementById(x);return {url:location.href,ready:document.readyState,
     graph:id('graph')?.dataset,searchValue:id('search-input')?.value,searchStatus:id('search-status')?.textContent,
     searchResults:id('search-results')?.innerText?.slice(0,1200),ability:id('faehigkeiten')?.innerText?.slice(0,1200),
     course:id('inhalt')?.innerText?.slice(0,1200)}})()`);}catch{}
   throw Error(msg+' '+JSON.stringify({state,detail,errors,failedResources:failedResources.slice(-10)}));
 }
 await call('Runtime.enable');await call('Page.enable');await call('Network.enable');await call('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:2,mobile:true});
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`window.mediaRequests=0;try{if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.mediaRequests++;return Promise.reject(Error('microphone forbidden'));};}catch{};`});


 const q=JSON.stringify, $=s=>'document.querySelector('+q(s)+')';
 const visible=s=>'Boolean('+$(s)+'?.getClientRects().length)';
 const all=s=>'Array.from(document.querySelectorAll('+q(s)+'))';
 const nextSel='[data-study-sequence-next]';
 const graph='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll';
 const from=new Map([...pilotSteps.map(row=>['zug-'+row.id,row]),...skillPaths.flatMap(p=>p.steps.map(row=>[row.id,row]))]);
 const sets=new Map();
 const file=name=>JSON.parse(readFileSync(path.join(dir,'inhalte/lernen',name)));
 const catalogue=new Map(file('katalog.json').sets.map(row=>[row.id,row]));
 const getSource=id=>{
   const row=from.get(id);
   if(row?.entry)return row.entry;
   const [setId,entryId]=row?.source??id.split('/');
   if(!sets.has(setId))sets.set(setId,file('sets/'+catalogue.get(setId).file));
   return sets.get(setId).entries.find(x=>x.id===entryId);
 };
 const routeFor=id=>new URL(capabilityTarget(id,null,catalogue),home).hash;
 const routeOf='location.hash';
 const primaryLinks=()=>ev(all('#inhalt .pilot-primary,#inhalt '+nextSel+',#inhalt [data-study-ordinary-actions] .primary')+
   '.map(x=>({text:x.textContent,href:x.getAttribute("href"),classes:x.className,visible:Boolean(x.getClientRects().length),ordinaryHidden:x.closest("nav,[data-study-ordinary-actions]")?.hidden??null}))');
 const assertPrimary=async (expected,msg)=>{
   const links=await primaryLinks(), actual=links.filter(x=>x.visible);
   const expectedSeq=await ev('new URL(location.href).searchParams.has("folge")');
   const wrong=expectedSeq&&actual.some(x=>!x.classes.includes('study-sequence-primary'));
   if(actual.length!==expected||wrong){
     const info=JSON.stringify({url:await ev('location.href'),links,progress:await readProgress()});
     assert.fail(msg+': expected '+expected+' primary actions, got '+actual.length+(wrong?' (competing ordinary navigation)':'')+' '+info);
   }
 };
 const readProgress=()=>ev(`(async()=>{
   const {createLearningProgress}=await import(${q(home+'modules/study/learning-progress-v2.js')});
   const s=createLearningProgress().snapshot();
   return {records:[...s.records],sequences:s.sequences};
 })()`);
 const open=async route=>{
   const result=await call('Page.navigate',{url:new URL(route,home).href});
   assert.ok(!result.errorText,result.errorText);
 };
 const click=async selector=>{
   await eventually(visible(selector),'visible: '+selector,15000);
   await ev('void '+$(selector)+'.click()');
 };
 const clickText=async (selector,value)=>{
   const element=all(selector)+'.find(x=>x.firstChild?.textContent==='+q(value)+'&&x.getClientRects().length&&!x.disabled)';
   await eventually(element+'!==undefined','ready text: '+value,12000);
   await ev('void '+element+'.click()');
 };
 const typeValues=async (query,values)=>{
   const js=all(query)+`.forEach((x,i)=>{x.value=${q(values)}[i];x.dispatchEvent(new Event('input',{bubbles:true}));})`;
   await ev('void '+js);
 };
 const selectChoice=async (entry,index)=>{
   assert.ok(entry.options?.[index]);
   await clickText('#inhalt article.panel > .controls > button',entry.options[index].text);
 };
 const start=async ability=>{
   await open(graph+'#faehigkeiten/'+ability.id);
   await eventually('Boolean('+$('.capability-detail [data-target-id="'+ability.steps[0].targetId+'"]')+')&&'+
      $('.capability-detail h3')+'?.firstChild?.textContent==='+q(ability.title[0]),'correct ability mounted '+ability.id);
   await clickText('.capability-detail button','Übungsfolge starten');
   await eventually('location.hash==='+q('#faehigkeiten/'+ability.id+'/folge')+'&&Boolean('+
     $('[data-target-id="'+ability.steps[0].targetId+'"] a[href*="folge="]')+')','started '+ability.id);
 };
 const stepReady=async (ability,index)=>{
   const expected=routeFor(ability.steps[index].targetId);
   await eventually(routeOf+'==='+q(expected)+'&&Boolean('+$('.study-sequence-position')+
     '?.textContent.startsWith('+q('Schritt '+(index+1)+' von 3')+'))&&'+$('.study-sequence-position')+
     '?.parentElement.querySelector("h3")?.firstChild?.textContent==='+q(ability.title[0]),'actual task/position: '+expected,17000);
   assert.equal(await ev('new URL(location.href).searchParams.get("folge")'),ability.id);
   assert.equal(await ev('new URL(location.href).searchParams.get("netz-gruppen")'),'v2-voll');
 };
 const openStep=async (ability,index)=>{
   await click('[data-target-id="'+ability.steps[index].targetId+'"] a[href*="folge="]');
   await stepReady(ability,index);
 };

 if (process.env.QA_FUTURE_IMPORT_ONLY==='1'){
   const ability=capabilityById.get('namen-und-nummern');
   const [first,write,transfer]=ability.steps.map(step=>step.targetId);
   assert.equal(write,'a1-m01-l04/m01-l04-write');
   const backupTime=Date.now();
   async function settingsImport(taskId,offset){
     const at=backupTime+offset,result=requiredSequenceResult(taskId);
     const filePath=path.join(temp,'test-import-'+offset+'.json');
     await fs.writeFile(filePath,JSON.stringify({format:'a1-kurs-lernstand',version:2,exportedAt:at,
       records:[{taskId,result,at,stage:0,dueAt:at+86_400_000}]}));
     await open('#einstellungen');
     const selector='#inhalt input[type=file]';
     const importButton=all('#inhalt button')+
       '.find(x=>x.firstChild?.textContent==="Lernstand importieren"&&x.getClientRects().length&&x.getAttribute("aria-disabled")!=="true")';
     // Settings intentionally hides the native file input. The visible import
     // button is the user-facing entry point; CDP selects the actual file.
     await eventually('Boolean('+$(selector)+')&&Boolean('+importButton+')','real Settings import control');
     const {root}=await call('DOM.getDocument');
     const {nodeId}=await call('DOM.querySelector',{nodeId:root.nodeId,selector});
     assert.ok(nodeId);
     await call('DOM.setFileInputFiles',{nodeId,files:[filePath]});
     await clickText('#inhalt button','Import bestätigen');
     let imported;
     for(let tryCount=0;tryCount<80;tryCount++){
       imported=(await readProgress()).records.find(([key])=>key===taskId)?.[1];
       if(imported?.at===at&&imported.result===result)break;
       await wait(100);
     }
     assert.equal(imported?.at,at,'confirmed real Settings import preserves timestamp');
     assert.equal(imported?.result,result);
   }
   await settingsImport(write,120_000);
   await start(ability);
   await openStep(ability,0);
   await assertPrimary(0,'no continuation before the first actual answer');
   const firstEntry=getSource(first);
   const normal='.study-audio .controls > button:first-child';
   await eventually(visible(normal)+'&&!'+$(normal)+'.disabled','authored audio ready',18000);
   await click(normal);
   await eventually($('.study-audio audio')+'?.ended','authored audio completed',90000);
   await selectChoice(firstEntry,firstEntry.correct[0]);
   await eventually(visible(nextSel),'next after first actual answer');
   assert.equal(new URL(await ev($(nextSel)+'.href')).hash,routeFor(write),'valid imported future answer must not skip writing');
   await settingsImport(transfer,180_000);
   await open('#start');
   const resume='#inhalt .course-hero a[href*="folge='+ability.id+'"]';
   await click(resume);
   await stepReady(ability,1);
   await assertPrimary(0,'unflagged home resume cannot resurrect the imported writing result');
   const entry=getSource(write);
   await typeValues('#inhalt .study-writing input,#inhalt .study-writing textarea',[entry.solution]);
   await click('#inhalt .study-writing button');
   await assertPrimary(0,'comparison alone still does not count');
   await clickText('#inhalt article.panel button','Vergleich bestätigen');
   await eventually(visible(nextSel),'real local writing check counts even when record timestamp is unchanged');
   assert.equal(new URL(await ev($(nextSel)+'.href')).hash,routeFor(transfer));
   assert.equal((await readProgress()).records.find(([id])=>id===write)?.[1].at,backupTime+120_000);
   await click(nextSel);
   await stepReady(ability,2);
   await assertPrimary(0,'future import during run is not a new transfer result');
   const transferEntry=getSource(transfer);
   await selectChoice(transferEntry,transferEntry.correct[0]);
   await eventually(visible(nextSel),'correct real transfer unlocks conclusion');
   assert.match(new URL(await ev($(nextSel)+'.href')).hash,/\/abschluss$/);
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({status:'PASS',width,futureSettingsImports:2,actualPositions:3,realCourseHomeResume:true}));
 } else {
 // Real browser search: the resolver must surface native links, not just an
 // in-memory helper's matches. No installed/real learner progress is used.
 await open(graph+'#faehigkeiten');
 // The static input exists before the versioned script has installed its
 // listeners. Wait for initial V4 rendering before dispatching search input.
 await eventually(visible('#search-input')+'&&Boolean('+$('#graph')+'?.dataset.focusId)','search mounted',22000);
 for (const ability of learningCapabilities) {
   for (const query of ability.title) {
     await ev(`(()=>{const x=${$('#search-input')};x.value=${q(query)};x.dispatchEvent(new InputEvent('input',{bubbles:true}));})()`);
     const target='#search-results .network-search-capabilities a[href="#faehigkeiten/'+ability.id+'"]';
     await eventually(visible(target),'ability result '+query,16000);
   }
 }
 await ev(`(()=>{const x=${$('#search-input')};x.value="Termine vereinbaren";x.dispatchEvent(new InputEvent('input',{bubbles:true}));x.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));x.value="祝";x.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));})()`);
 await wait(300);
 assert.equal(await ev($('#search-results')+'.childElementCount'),0,'no result paints during IME composition');
 const ime=learningCapabilities[0];
 await ev(`(()=>{const x=${$('#search-input')};x.value=${q(ime.title[1])};x.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));x.dispatchEvent(new InputEvent('input',{bubbles:true}));})()`);
 const imeTarget='#search-results .network-search-capabilities a[href="#faehigkeiten/'+ime.id+'"]';
 await click(imeTarget);
 await eventually('location.hash==='+q('#faehigkeiten/'+ime.id)+'&&'+visible('.capability-detail'),'native search opens ability');
 const shared='menschen-transfer-rueckruf', cases=['namen-und-nummern','beschwerden-und-hilfe'].map(id=>capabilityById.get(id));
 for(const ability of cases)await start(ability);
 await open('?netz-gruppen=v2-voll'+routeFor(shared));
 const choiceSel='.study-sequence-choices [data-study-sequence-choice]';
 await eventually(all(choiceSel)+'.length===2','both explicit continuation choices');
 assert.equal(await ev('new URL(location.href).searchParams.get("folge")'),null);
 await assertPrimary(1,'free path keeps native continuation');
 for(const [caseIndex, ability] of cases.entries()){
   await open('?netz-gruppen=v2-voll'+routeFor(shared));
   await click(choiceSel+'[data-study-sequence-choice="'+ability.id+'"]');
   await stepReady(ability,2);
   // A correct result for W04 is one canonical result. Both open runs began
   // before it, so W32 may use that same exact result but must navigate within
   // its selected context, never to W04 or to an ordinary competing action.
   const before=await readProgress(), existing=before.records.find(([id])=>id===shared)?.[1];
   const seq=before.sequences.find(row=>row.skillId===ability.id);
   assert.ok(seq);
   assert.equal(Boolean(existing),caseIndex===1,'only the second selected sequence may reuse the earlier shared result');
   if(existing){
     assert.equal(existing.result,'correct');
     assert.ok(existing.at>=seq.startedAt,'shared success must follow this run start');
     assert.equal(before.records.filter(([id])=>id===shared).length,1);
     await assertPrimary(1,'W32 uses one shared earned result');
     const destination=new URL(await ev($(nextSel)+'.href'));
     assert.equal(destination.searchParams.get('folge'),ability.id);
     assert.equal(destination.hash,routeFor(ability.steps[0].targetId));
   }else await assertPrimary(0,'W04 not yet earned');
   const entry=getSource(shared);
   const wrong=entry.options.findIndex((_option,i)=>!entry.correct.includes(i));
   assert.ok(wrong>=0);
   await selectChoice(entry,wrong);
   await assertPrimary(0,'shared wrong attempt revokes action for selected '+ability.id);
   await selectChoice(entry,entry.correct[0]);
   await eventually(visible(nextSel),'out of order gets named earlier action');
   await assertPrimary(1,'one exact context-specific return for '+ability.id);
   assert.equal(new URL(await ev($(nextSel)+'.href')).hash,routeFor(ability.steps[0].targetId));
   assert.equal(new URL(await ev($(nextSel)+'.href')).searchParams.get('folge'),ability.id);
   assert.equal((await readProgress()).records.filter(([id])=>id===shared).length,1);
   // Actual click must open this sequence's earlier pending task, not the other one.
   await click(nextSel);
   await stepReady(ability,0);
 }

 // Close the two exercise contexts used in the ambiguity test. Each full
 // traversal below must start a fresh real run and ignore prior results.
 for(const ability of cases){
   await open(graph+'#faehigkeiten/'+ability.id+'/folge');
   await clickText('.capability-detail button','Übungsfolge verlassen');
   await eventually('location.hash==='+q('#faehigkeiten/'+ability.id),'shared test context closed');
 }

 let transitions=0, completions=0, heard=0, selfChecks=0, variants=0;
 for(const ability of learningCapabilities) {
   await start(ability);
   await openStep(ability,0);
   for(let index=0;index<3;index++){
     const target=ability.steps[index].targetId;
     const entry=getSource(target);
     await assertPrimary(0,'only newly earned results progress: '+target);
     const isTraffic=target==='zug-abfahrt-lesen';
     if(isTraffic){
       // The independent full-flag direct course alias is the same original
       // Bonn source and must offer exactly the same voluntary glossary.
       const alias='?netz-gruppen=v2-voll&folge='+ability.id+'#ueben/extra-m06-l03-train-timetable/extra-m06-l03-train-timetable-3';
       await open(alias);
       const openHelp='.study-traffic-help > button',panel='#study-traffic-vocabulary';
       await eventually(visible(openHelp),'R11 on canonical Bonn entry');
       const beforeAlias=await readProgress(),aliasUrl=await ev('location.href');
       await click(openHelp);await eventually($(panel)+'?.textContent.includes("ɡlaɪ̯s")','R11 alias glossary');
       await click(panel+' > button');
       assert.equal(await ev('location.href'),aliasUrl);assert.deepEqual(await readProgress(),beforeAlias);
       assert.ok(await ev('document.activeElement==='+$(openHelp)));
       await open('?netz-gruppen=v2-voll&folge='+ability.id+routeFor(target));await stepReady(ability,index);
     }
     if(entry.type==='listen'||entry.listeningSelfCheck===true){
       const normal='.study-audio .controls > button:first-child';
       await eventually(visible(normal)+'&&!'+$(normal)+'.disabled','normal audio ready '+target,18000);
       await click(normal);
       await eventually($('.study-audio audio')+'?.ended','authored audio completed '+target,90000);
       heard++;
     }
     if(entry.type==='card') await clickText('#inhalt article.panel > .controls > button','Gelernt');
     else if(entry.type==='self'||entry.type==='form'){
       const input='#inhalt .study-writing input,#inhalt .study-writing textarea';
       const values=entry.fields?.map(field=>field.answers?.[0]??field.sample??'Heute komme ich später.')??
         [typeof entry.solution==='string'?entry.solution:'Heute komme ich später.'];
       await typeValues(input,values);
       await click('#inhalt .study-writing button');
       await assertPrimary(0,'comparing alone is not a reviewed result '+target);
       await clickText('#inhalt article.panel button','Vergleich bestätigen');
       await eventually(visible(nextSel),'confirmed self check '+target);
       await typeValues(input,values.map(value=>value+' '));
       await assertPrimary(0,'fresh draft invalidates the local continuation '+target);
       await click('#inhalt .study-writing button');
       await clickText('#inhalt article.panel button','Vergleich bestätigen');
       selfChecks++;
     } else if(entry.options){
       if(isTraffic){
         const wrong=entry.options.findIndex((_option,i)=>!entry.correct.includes(i));
         await selectChoice(entry,wrong);
         await assertPrimary(0,'an actual wrong answer does not open W19');
       }
       await selectChoice(entry,entry.correct[0]);
     } else {
       const input='#inhalt article.panel > .controls form input';
       await typeValues(input,entry.fields?.map(field=>field.answers[0])??[entry.answers[0]]);
       await click('#inhalt article.panel > .controls form button');
     }
     await eventually(visible(nextSel),'highlighted completed task '+target);
     await assertPrimary(1,'single visible primary for '+target);
     if(isTraffic){
       const helpOpen='.study-traffic-help > button', helpPanel='#study-traffic-vocabulary', helpBack=helpPanel+' > button';
       const before=await readProgress(), current=await ev('location.href');
       await click(helpOpen);
       await eventually($(helpPanel)+'?.textContent.includes("ɡlaɪ̯s")','R11 exact glossary');
       assert.equal(await ev('document.activeElement.tagName'),'H3');
       await click(helpBack);
       assert.equal(await ev('location.href'),current);
       assert.deepEqual(await readProgress(),before,'R11 adds no progress');
       assert.ok(await ev('document.activeElement==='+$(helpOpen)));
       assert.ok(await ev(visible('button[data-choice-result="correct"]')),'R11 preserves answer');
     }
     await click(nextSel);
     if(index<2){
       await stepReady(ability,index+1);
       transitions++;
     }else{
       await eventually('location.hash==='+q('#faehigkeiten/'+ability.id+'/abschluss')+
         '&&'+visible('.capability-detail'),'actual completion '+ability.id);
       await eventually(`(async()=>{const {createLearningProgress}=await import(${q(home+'modules/study/learning-progress-v2.js')});return !createLearningProgress().snapshot().sequences.some(s=>s.skillId===${q(ability.id)});})()`,'sequence record closed');
       for(const id of capabilityConclusionVariants(ability)){
         await eventually(all('.capability-extra-list a')+'.some(l=>new URL(l.href).hash==='+q(routeFor(id))+')','exact variant href '+id);
         variants++;
       }
       completions++;
     }
   }
 }
 // The voluntary traffic variant exists, but not as another required step.
 const traffic=capabilityById.get('verkehrshinweise-weitergeben');
 await open(graph+'#faehigkeiten/'+traffic.id);
 await clickText('.capability-detail details>summary','Alle Verbindungen');
 await eventually(all('.capability-detail .capability-extra-list a')+
   '.some(l=>new URL(l.href).hash==='+q(routeFor('finder-24/a1-alltag-o04'))+
   '&&!new URL(l.href).searchParams.has("folge"))','voluntary traffic variant stays free');

 const named=[
   ['R09','einkaufen-kleidungsschild','einkaufen-broetchen','Bäckerei'],
   ['R13','organisation-hoertransfer-kalender','organisation-schreiben-arzt','Praxis'],
   ['E074','menschen-hoertransfer-treffpunkt','finder-41/a1-d-h2-01','Hör'],
   ['E080','einkaufen-situation-umtausch','finder-41/a1-d-l2-01','Les'],
   ['E086','unterwegs-transfer-hotelnaechte','finder-41/a1-d-w2-01','Schreib'],
 ];
 for(const [id,source,target] of named){
   await open('?netz-gruppen=v2-voll'+routeFor(source));
   await clickText('#inhalt details>summary','Freiwillig weiterüben');
   const row='[data-study-optional-return="'+id+'"] a';
   await eventually(visible(row),'named optional source '+id);
   const targetHref=new URL(await ev($(row)+'.href'));
   assert.equal(targetHref.hash,routeFor(target));
   assert.equal(targetHref.searchParams.get('folge'),null);
   assert.equal(await ev($(row)+'.target'),'_blank','original exercise remains open');
   assert.ok(await ev($(row)+'.querySelector("[lang=zh-Hans]")?.textContent'));
 }
 assert.deepEqual({transitions,completions,variants},{transitions:32,completions:16,variants:17});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({status:'PASS',width,capabilities:16,bilingualSearches:32,taskPositions:48,transitions,completions,variants,heard,selfChecks,R11:'exact source and focus/answer preserved'}));
 }
} finally {
 ws?.close();child.kill();server.closeAllConnections();server.close();
 await fs.rm(temp,{recursive:true,force:true}).catch(()=>{});
}
