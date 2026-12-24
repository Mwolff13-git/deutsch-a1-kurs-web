#!/usr/bin/env node
// T16 full-overlay search acceptance against the shipped full map, using rendered SVG and native picker.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-search-acceptance.mjs <built-candidate>
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]??'.');
const pathPrefix='/deutsch-a1-kurs-web/';
const chrome=process.env.EDGE_PATH??'chromium';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
let slowDeep=true;
const server=createServer(async(req,res)=>{
 try{
   const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(!p.startsWith(pathPrefix))return res.writeHead(404).end();
   const relative=p.slice(pathPrefix.length),file=path.resolve(dir,relative+(p.endsWith('/')?'index.html':''));
   if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
   if(slowDeep&&/network-v4\/(?:catalog|relations)\.json$/.test(relative))await wait(650);
   const bytes=await fs.readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-alias-'));
let child,ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+pathPrefix;
 child=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run',
   '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let launchError,stderr='',target;
 child.on('error',e=>launchError=e);
 child.stderr.on('data',value=>stderr=(stderr+value).slice(-1000));
 for(let i=0;!target&&i<100;i++){
   if(launchError)throw launchError;
   if(child.exitCode!==null)throw Error('Chrome exited before CDP: '+stderr);
   try{
     const [port]=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n');
     target=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(tab=>tab.type==='page');
   }catch{}
   if(!target)await wait(100);
 }
 assert.ok(target,'No CDP target: '+stderr);
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 const pending=new Map(),exceptions=[];let id=0;
 ws.addEventListener('message',event=>{
   const m=JSON.parse(event.data);
   if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails);
   const call=pending.get(m.id);if(!call)return;
   pending.delete(m.id);clearTimeout(call.timer);
   if(m.error)call.reject(Error(JSON.stringify(m.error)));else call.resolve(m.result);
 });
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{
   const next=++id,timer=setTimeout(()=>{pending.delete(next);reject(Error('CDP timeout '+method));},15000);
   pending.set(next,{resolve,reject,timer});ws.send(JSON.stringify({id:next,method,params}));
 });
 const Q=JSON.stringify,$=selector=>'document.querySelector('+Q(selector)+')';
 const ev=async expression=>{
   const answer=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
   if(answer.exceptionDetails)throw Error('Evaluate '+expression.slice(0,150)+': '+JSON.stringify(answer.exceptionDetails));
   return answer.result.value;
 };
 async function eventually(expression,label,timeout=10000){
   const until=Date.now()+timeout;let fails;
   while(Date.now()<until){
     try{const result=await ev(expression);if(result)return result;}catch(err){fails=err.message;}
     await wait(50);
   }
   throw Error(label+(fails?' ('+fails+')':''));
 }
 const click=async selector=>{await eventually(`!!${$(selector)}?.getClientRects().length`,'Missing or hidden '+selector);await ev($(selector)+'.click()');};
 const metrics=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
 const open=relative=>cdp('Page.navigate',{url:home+relative});

 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Network.enable');await cdp('Network.setCacheDisabled',{cacheDisabled:true});
 await metrics(390,844);await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 const map='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b';
 const graph=$('#graph'),field=$('#search-input'),results=$('#search-results'),status=$('#search-status');
 const ready=mode=>eventually(`${graph}?.dataset.networkV4==='all'&&${graph}.dataset.viewMode===${Q(mode)}&&!!document.querySelector('#graph > svg [data-network-node]')`,'Map not mounted: '+mode,18000);
 const rows=()=>ev(`[...${results}.querySelectorAll('[data-v4-search-row]')].map(x=>x.dataset.v4SearchRow)`);
 const row=id=>'#search-results [data-v4-search-row='+Q(id)+']';
 const btn=id=>row(id)+' [data-v4-search-id]';
 const query=text=>ev(`(()=>{const f=${field};f.value=${Q(text)};f.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:${Q(text)}}));})()`);
 const allReady=(text,id)=>eventually(`${field}.value===${Q(text)}&&!!${$(row(id))}&&!!${status}.textContent.trim()&&!${status}.textContent.includes('Suche läuft')`,'Expected latest result not rendered: '+text+' / '+id);
 const back='[data-course-link="lernnetz"][href*="netz-zurueck=1"]';
 const version=JSON.parse(await fs.readFile(path.join(dir,'lernnetz-release.json'),'utf8')).version;
 const readRecords=()=>ev(`(async()=>{const {createLearningProgress}=await import(${Q(home+'_lernnetz/'+version+'/modules/study/learning-progress-v2.js')});return [...createLearningProgress().snapshot().records.entries()];})()`);
 async function touch(selector){
   await eventually(`!!${$(selector)}?.getClientRects().length`,'Touchable result absent '+selector);
   const p=await ev(`(()=>{const e=${$(selector)};e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
   await eventually(`!!${$(selector)}?.contains(document.elementFromPoint(${p.x},${p.y}))`,'Result clipped or overlapped '+selector,5000);
   await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 const chapter='extra-m06-l03-train-timetable/extra-m06-l03-train-timetable-3',pilot='zug-abfahrt-lesen';
 const clockCanonical='lernweg-tag-08/d08-redaktion-01-a',clockPilot='zug-volle-stunde',verb='verb:abfahren';
 const nextId='lernweg-tag-19/d19-redaktion-03-a';
 const homonyms=['lernweg-tag-09/d09-m06-l04-listen-wort1','lernweg-tag-10/d10-m02-l03-listen-wort1','lernweg-tag-10/d10-m10-l03-listen-wort1','module-gesundheit/gesundheit-word-3'];
 const snapshot=path.join(dir,'_lernnetz',version);
 const moduleUrl=name=>pathToFileURL(path.join(snapshot,'modules/study',name)).href;
 const {fullNetworkData}=await import(moduleUrl('network-v2-full-data.js'));
 const {createV4Index}=await import(moduleUrl('network-v4-data.js'));
 const modelInputs=Object.fromEntries(await Promise.all(['overview','catalog','relations'].map(async name=>
   [name,JSON.parse(await fs.readFile(path.join(snapshot,'inhalte/lernen/network-v4',name+'.json'),'utf8'))])));
 const index=createV4Index({...modelInputs,full:true,fullData:fullNetworkData});
 assert.equal(index.get(chapter).progressId,chapter);assert.equal(index.get(pilot).progressId,chapter);
 assert.equal(index.get(clockPilot).progressId,clockCanonical);assert.equal(index.get('grundlagen-volle-stunde').progressId,clockCanonical);
 assert.equal(new Set(homonyms.map(id=>index.get(id).progressId)).size,homonyms.length);
 assert.notEqual(index.get(verb).progressId,chapter);
 // Checked independently against the safe source registry. The primary
 // search row changes by projection; the canonical exercise ID does not.
 const norm=s=>String(s??'').replace(/\s+/g,' ').trim();
 async function verifyEntrances(id,expectedHrefs){
   const entrances=await ev(`[...${$(row(id))}.querySelectorAll('[data-v4-search-entrance]')].map(x=>new URL(x.href).hash).sort()`);
   assert.deepEqual(entrances,[...expectedHrefs].sort(),'Wrong merged routes '+id);
 }
 async function openReturn({mode,id,text,selector,destination,taskSelector,phrase,expectRows=null}){
   const beforeFocus=await ev(`${graph}.dataset.focusId`);
   const a=await ev($(selector)+'.href');assert.equal(new URL(a).hash,destination);assert.equal(new URL(a).searchParams.get('netz-gruppen'),'v2-voll');
   await touch(selector);
   await eventually(`location.hash===${Q(destination)}&&!!${$(taskSelector)}?.getClientRects().length`,'Actual target content did not open: '+destination,15000);
   const observed=await ev(`${$(taskSelector)}.querySelector('.panel .phrase')?.innerText??null`);
   if(phrase)assert.equal(norm(observed),norm(phrase));
   await touch(back);await ready(mode);await allReady(text,id);
   await eventually(`document.activeElement===${$(btn(id))}&&${graph}.dataset.focusId===${Q(beforeFocus)}&&new URL(location.href).searchParams.get('netz-zurueck')==='1'`,'Exact search focus/context not restored: '+mode+' '+id,18000);
   if(expectRows)assert.deepEqual(await rows(),expectRows,'Paginated search results were lost or reordered');
 }
 await open(map);await ready('themes');
 assert.deepEqual(await readRecords(),[],'Expected empty synthetic profile');
 const evidence=[];
 for(const mode of ['themes','steps']){
   if(mode==='steps'){await click('[data-v4-mode=steps]');await ready(mode);}
   const clockId=mode==='themes'?clockCanonical:clockPilot,bonnId=mode==='themes'?chapter:pilot;
   await ev(`(()=>{const e=${field};e.focus();e.value='Es ist drei Uhr.';e.dispatchEvent(new InputEvent('input',{bubbles:true}));e.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));e.value='预';e.dispatchEvent(new CompositionEvent('compositionupdate',{bubbles:true,data:'预'}));e.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'预'}));})()`);
   await wait(900);
   assert.equal(await ev(`${results}.childElementCount`),0,'Stale/incomplete composition painted search results');
   await ev(`(()=>{const e=${field};e.value='预约';e.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'预约'}));e.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:false,data:'预约'}));})()`);
   await allReady('预约',homonyms[0]);slowDeep=false;
   const firstPage=await rows();assert.equal(firstPage.length,40,'Expected 40 real search rows before further results');
   assert.ok(!firstPage.includes(nextId),'Expected fixture belongs to subsequent page');
   for(const h of homonyms){
     assert.ok(firstPage.includes(h),'Equal-display independent task was deduplicated: '+h);
     const copy=await ev($(btn(h))+'.innerText');assert.match(copy,/der Termin/);assert.match(copy,/预约/);
   }
   assert.equal(new Set(firstPage).size,firstPage.length);
   const moreSel='#search-results li:last-child > button';
   assert.match(await ev($(moreSel)+'.innerText'),/Weitere Treffer/);
   await touch(moreSel);await allReady('预约',nextId);
   const allRows=await rows();
   assert.ok(allRows.length>40&&allRows.indexOf(nextId)>=40,'Additional page missing exact target');
   assert.deepEqual(allRows.slice(0,40),firstPage,'Pagination replaced first-page identity/order');
   await openReturn({mode,id:nextId,text:'预约',selector:row(nextId)+' a',destination:'#lernweg/'+nextId,taskSelector:'#inhalt [data-course-set="lernweg-tag-19"][data-course-entry="d19-redaktion-03-a"]',expectRows:allRows});
   evidence.push({mode,ime:true,homonyms:4,paginatedTarget:nextId,firstPage:40,expanded:allRows.length,returned:true});
   await ev(`(()=>{const e=${field};for(const value of ['预约','火车几点从波恩发车？','Es ist drei Uhr.']){e.value=value;e.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));}})()`);
   await allReady('Es ist drei Uhr.',clockId);await wait(500);
   assert.deepEqual(await rows(),[clockId],'Incomplete/stale result replaced latest full sentence');
   await verifyEntrances(clockId,['#lernweg/'+clockCanonical,'#lernweg/pilot-zug/volle-stunde','#lernweg/faehigkeiten/grundlagen/grundlagen-volle-stunde']);
   evidence.push({mode,rapidOverwrite:true,oneClockRow:clockId,clockRoutes:3});
   for(const text of ['Wann fährt der Zug in Bonn ab?','火车几点从波恩发车？']){
     await query(text);await allReady(text,bonnId);
     assert.deepEqual(await rows(),[bonnId],'Bonn aliases duplicated or unrelated result: '+mode+' '+text);
     await verifyEntrances(bonnId,['#ueben/'+chapter,'#lernweg/pilot-zug/abfahrt-lesen']);
     const destination=mode==='themes'?'#ueben/'+chapter:'#lernweg/pilot-zug/abfahrt-lesen';
     const taskSelector=mode==='themes'?'#inhalt [data-course-set="extra-m06-l03-train-timetable"][data-course-entry="extra-m06-l03-train-timetable-3"]':'#inhalt [data-pilot-step="abfahrt-lesen"]';
     await openReturn({mode,id:bonnId,text,selector:row(bonnId)+' [data-v4-search-entrance='+Q(mode)+']',destination,taskSelector,phrase:'Wann fährt der Zug in Bonn ab?'});
   }
   for(const text of ['abfahren','出发']){
     await query(text);await allReady(text,verb);
     const ids=await rows();
     assert.equal(ids.filter(id=>[chapter,pilot].includes(id)).length,1);
     assert.ok(ids.includes(bonnId)&&ids.includes(verb),'Verb and Bonn no longer independent');
     const href=await ev($(row(verb)+' a')+'.href');assert.equal(new URL(href).searchParams.get('verb'),'abfahren');
     assert.ok(new URL(href).pathname.endsWith('/verben/'));
   }
   evidence.push({mode,bonnDEandZHOpenReturn:2,distinctVerb:true,sourceGoal:chapter});
 }
 assert.deepEqual(await readRecords(),[],'Read-only search and navigation created learning progress');
 assert.deepEqual(exceptions,[],'Uncaught Chrome exceptions');
 console.log('T16_T16a_ACTUAL '+JSON.stringify(evidence));
 console.log('PASS simulated Chinese composition, stale pending query, 4 distinct same-name results, actual page-2 route and full search return, rapid overwrites and grouped exact clock, 4 actual bilingual Bonn round trips with same source phrase, independent verb; no answers or physical IME device.');
} finally {
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
