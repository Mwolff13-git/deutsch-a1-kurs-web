#!/usr/bin/env node
// A02 T03/T03b browser regression against a built course and disposable profile.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-alias-progress.mjs /path/to/built-course
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]??'.');
const pathPrefix='/deutsch-a1-kurs-web/';
const chrome=process.env.EDGE_PATH??'chromium';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
   const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(!p.startsWith(pathPrefix))return res.writeHead(404).end();
   const relative=p.slice(pathPrefix.length),file=path.resolve(dir,relative+(p.endsWith('/')?'index.html':''));
   if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
   const bytes=await fs.readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-alias-'));
let child,ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+pathPrefix;
 child=spawn(chrome,['--headless=new','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run',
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
 const manifest=JSON.parse(await fs.readFile(path.join(dir,'lernnetz-release.json'),'utf8'));
 const progressModule=Q(home+'_lernnetz/'+manifest.version+'/modules/study/learning-progress-v2.js');
 const stored=`(await import(${progressModule})).createLearningProgress()`;
 const records=()=>ev(`(async()=>[...(${stored}).snapshot().records.entries()].sort(([a],[b])=>a.localeCompare(b)))()`);
 const lookup=async id=>(await records()).find(([key])=>key===id)?.[1];
 const status=$('#inhalt .hint[role=status] > p');
 const clickText=async text=>{
   const el=`[...document.querySelectorAll('#inhalt button')].find(b=>!b.disabled&&b.getClientRects().length&&b.textContent.trim().startsWith(${Q(text)}))`;
   await eventually('!!'+el,'Expected actual course button '+text);await ev(el+'.click()');
 };
 const skill=(branch,id)=>({url:'#lernweg/faehigkeiten/'+branch+'/'+id,selector:`#inhalt [data-skill-view="${id}"]`});
 const pilot=id=>({url:'#lernweg/pilot-zug/'+id,selector:`#inhalt [data-pilot-step="${id}"]`});
 const entry=(area,set,id)=>({url:'#'+area+'/'+set+'/'+id,selector:`#inhalt [data-course-set="${set}"][data-course-entry="${id}"]`});
 // Reviewed source IDs from the handoff; each of the five pairs has two
 // existing course paths that point to the same original card. No generated
 // progress or answer fixtures are injected into the live UI.
 const cases=[
   {id:'lernweg-tag-03/d03-redaktion-01-b',routes:[skill('grundlagen','grundlagen-ziffern'),pilot('ziffern')],label:'Telefonnummern kann man Ziffer für Ziffer nennen.',button:'Gelernt',result:'learned'},
   {id:'lernweg-tag-08/d08-redaktion-01-a',routes:[pilot('volle-stunde'),skill('grundlagen','grundlagen-volle-stunde')],label:'Es ist drei Uhr.',button:'Gelernt',result:'learned'},
   {id:'lernweg-tag-08/d08-redaktion-01-b',routes:[skill('grundlagen','grundlagen-nachmittags'),pilot('nachmittags')],label:'Drei Uhr nachmittags ist fünfzehn Uhr.',button:'Gelernt',result:'learned'},
   {id:'lernweg-tag-09/d09-redaktion-02-a',routes:[pilot('viertel-nach'),skill('organisation','organisation-viertelstunde')],label:'Viertel nach sieben ist 7:15.',button:'Gelernt',result:'learned'},
   {id:'lernweg-tag-09/d09-redaktion-02-b',routes:[skill('organisation','organisation-viertelstunde-vor'),pilot('viertel-vor')],label:'Viertel vor acht ist 7:45.',button:'Gelernt',result:'learned'},
   {id:'extra-m06-l03-train-timetable/extra-m06-l03-train-timetable-3',routes:[entry('ueben','extra-m06-l03-train-timetable','extra-m06-l03-train-timetable-3'),pilot('abfahrt-lesen')],label:'Wann fährt der Zug in Bonn ab?',button:'09:40',result:'correct'},
 ];
 async function go(route){
   await open(route.url);
   await eventually(`location.hash===${Q(route.url)}&&!!${$(route.selector)}?.getClientRects().length&&!!${status}`,'Actual course route unavailable '+route.url);
 }
 async function checkTask(test,route,existing){
   await go(route);
   // Compare the actual visible phrase, not parent textContent: the inline
   // word-tip spans contain hidden repeated German tokens, IPA and Chinese.
   // Exact equality after whitespace normalization still detects a wrong task.
   const phrase=await ev(`(()=>{const view=${$(route.selector)},e=view?.querySelector('.panel .phrase');return e?{visible:e.innerText,raw:e.textContent,hiddenTips:e.querySelectorAll('.study-word-tip[hidden]').length}:null;})()`);
   const normalize=s=>s.replace(/\s+/g,'').trim();
   assert.ok(phrase,'Visible source phrase missing '+route.url);
   assert.equal(normalize(phrase.visible),normalize(test.label),'Wrong visible source content '+route.url+'; expected '+JSON.stringify(test.label)+'; rendered '+JSON.stringify(phrase));
   if(existing){
     const de=test.result==='learned'?'Gelernt':'Geübt';
     assert.match(await ev(status+'.textContent'),new RegExp(de),'Wrong stored status '+route.url);
     assert.equal((await lookup(test.id))?.result,test.result);
   }else{
     assert.equal(await lookup(test.id),undefined,'Opening an unseen exercise created a result');
     assert.ok(await ev(status+'.hidden'),'Unseen exercise displayed a completed progress label');
   }
 }
 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('DOM.enable');
 await metrics(390,844);await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 // Cold profile: open every context without performing any progress action.
 for(const test of cases)for(const route of test.routes)await checkTask(test,route,false);
 assert.deepEqual(await records(),[],'Read-only opens changed empty progress');
 console.log('PASS T03/T03b: all 12 actual contexts in empty Chrome profile, no records created');
 // A genuinely unrelated learned item establishes the independent comparator.
 const unrelatedId='module-kennenlernen/kennenlernen-word-1';
 await go(entry('ueben','module-kennenlernen','kennenlernen-word-1'));await clickText('Gelernt');
 const unrelated=await lookup(unrelatedId);assert.equal(unrelated?.result,'learned');
 for(const test of cases){
   const before=await records();
   await checkTask(test,test.routes[0],false);await clickText(test.button);
   await eventually(`(async()=>(${stored}).snapshot().records.get(${Q(test.id)})?.result===${Q(test.result)})()`,'UI did not save '+test.id);
   const after=await records();assert.equal(after.length,before.length+1);
   assert.deepEqual(after.filter(([id])=>id!==test.id),before,'Learning one goal changed other records');
   await checkTask(test,test.routes[1],true);
   assert.deepEqual(await records(),after,'Opening the second context created or changed a shared result');
   // Reload the second actual route and verify the status again (no new grade).
   await cdp('Page.reload',{ignoreCache:true});
   await eventually(`document.readyState==='complete'&&!!${$(test.routes[1].selector)}&&!!${status}`,'Reload lost route '+test.routes[1].url);
   await checkTask(test,test.routes[1],true);
   assert.deepEqual(await records(),after,'Reload/navigation altered the record');
   assert.deepEqual(await lookup(unrelatedId),unrelated,'Unrelated progress changed');
   console.log('PASS shared goal '+test.id+' through '+test.routes.map(r=>r.url).join(' and '));
 }
 const beforeBackup=await records();assert.equal(beforeBackup.length,7);
 // Actual Settings export and two imports, not a handcrafted backup.
 const downloadDir=path.join(profile,'downloads');await fs.mkdir(downloadDir);
 await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir});
 await open('#einstellungen');await eventually('!!'+$('#inhalt input[type=file]'),'Settings import control absent');
 await clickText('Lernstand exportieren');
 let exported,exportedFile;
 for(let i=0;i<100&&!exported;i++){
   const courseOnly=await ev(`[...document.querySelectorAll('#inhalt button')].some(b=>b.textContent.trim().startsWith('Nur Kursdaten exportieren'))`);
   if(courseOnly)await clickText('Nur Kursdaten exportieren');
   const name=(await fs.readdir(downloadDir)).find(file=>file.endsWith('.json'));
   if(name){exportedFile=path.join(downloadDir,name);try{exported=await fs.readFile(exportedFile,'utf8');JSON.parse(exported);}catch{exported=null;}}
   if(!exported)await wait(100);
 }
 assert.ok(exported,'Settings did not export valid JSON');for(const [id] of beforeBackup)assert.ok(exported.includes(id),'Missing backup key '+id);
 // Reset only the disposable profile's ordinary course data using the actual
 // progress-store API, then select the real exported file in Settings.
 assert.ok(await ev(`(async()=>(${stored}).reset().ok)()`),'Could not reset disposable course progress');assert.deepEqual(await records(),[]);
 for(let i=0;i<2;i++){
   const {root:{nodeId:rootId}}=await cdp('DOM.getDocument');const {nodeId}=await cdp('DOM.querySelector',{nodeId:rootId,selector:'#inhalt input[type=file]'});
   assert.ok(nodeId,'Settings file input absent');await cdp('DOM.setFileInputFiles',{nodeId,files:[exportedFile]});
   await clickText('Import bestätigen');
   await eventually(`(async()=>(${stored}).snapshot().records.size===7)()`,'Import lost or duplicated canonical results');
   assert.deepEqual(await records(),beforeBackup,'Actual Settings import changed records');
 }
 for(const test of cases)for(const route of test.routes)await checkTask(test,route,true);
 assert.deepEqual(await records(),beforeBackup);assert.deepEqual(await lookup(unrelatedId),unrelated);
 assert.deepEqual(exceptions,[],'Uncaught Chrome exceptions');
 console.log('PASS T03/T03b: five source aliases and Bonn; actual seven typed records, two Settings imports, every real entry re-opened with same result, unrelated record unchanged. 390x844 CDP emulation, not physical device or human test.');
} finally {
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
