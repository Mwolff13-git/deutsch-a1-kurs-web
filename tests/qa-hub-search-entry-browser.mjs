#!/usr/bin/env node
// Real mobile Chromium: ordinary Start → map search, plus legacy one-shot URL compatibility.
// EDGE_PATH=/usr/bin/chromium node tests/qa-hub-search-entry-browser.mjs <built-course>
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
   if(/network-v4\/(?:catalog|relations)\.json$/.test(relative))await wait(650);
   const bytes=await fs.readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'private, max-age=0'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetz-hub-search-'));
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
 async function eventually(expression,label,timeout=20000){
   const until=Date.now()+timeout;let fails;
   while(Date.now()<until){
     try{const result=await ev(expression);if(result)return result;}catch(err){fails=err.message;}
     await wait(50);
   }
   const state=await ev('({href:location.href,ready:document.readyState,focus:document.activeElement?.id,status:document.querySelector("#search-status")?.textContent,blocked:document.body.hasAttribute("data-exam-blocked"),partial:document.querySelector("[data-release-error]")?.innerText})').catch(()=>null);
   throw Error(label+' '+JSON.stringify({state,fails}));
 }
 const metrics=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
 // CDP can acknowledge a navigation after discarding the previous context.
 // Every caller separately waits for the precise destination or test state.
 const crossing=async(method,args)=>{
   try{return await cdp(method,args);}catch(error){
     if(!error.message.includes('Inspected target navigated or closed'))throw error;
   }
 };
 const open=relative=>crossing('Page.navigate',{url:home+relative});

 await cdp('Runtime.enable');await cdp('Page.enable');
 await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 const field=$('#search-input'), graph=$('#graph');
 const map='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll';
 const cleaned="!new URL(location.href).searchParams.has('netz-suche')";
 const rootState="JSON.parse(sessionStorage.getItem('a1-kurs-lernnetz-v4:all-v2-full'))";
 const release=JSON.parse(await fs.readFile(path.join(dir,'lernnetz-release.json'),'utf8')).version;
 const routeModule=home+'_lernnetz/'+release+'/modules/study/network-return-route.js';
 const focusCount='window.__qaSearchFocus';
 const active='document.activeElement==='+field;
 const ready=mode=>eventually(graph+'?.dataset.networkV4==="all"&&'+graph+'.dataset.viewMode==='+Q(mode)+'&&!!document.querySelector("#graph > svg [data-network-node]")','Map not mounted: '+mode,18000);
 const row=target=>'#search-results [data-v4-search-row='+Q(target)+']';
 async function touch(selector,{navigation=false}={}){
   await eventually('!!'+$(selector)+'?.getClientRects().length','Touch target absent '+selector);
   const p=await ev('(()=>{const e='+$(selector)+';e.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
   await eventually('!!'+$(selector)+'?.contains(document.elementFromPoint('+p.x+','+p.y+'))','Target clipped '+selector,5000);
   await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
   await (navigation?crossing:cdp)('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 async function typeQuery(text){
   assert.equal(await ev(active),true,'Search must already have keyboard focus');
   await ev(field+'.select()');
   await cdp('Input.insertText',{text});
   await eventually(field+'.value==='+Q(text)+'&&!!'+$(row('verb:abfahren')),'Existing verb result not rendered: '+text,16000);
 }
 const install=await cdp('Page.addScriptToEvaluateOnNewDocument',{source:[
   "window.__qaSearchFocus=0;window.__qaPersisted=false;",
   "addEventListener('pageshow',e=>window.__qaPersisted=e.persisted);",
   "document.addEventListener('focusin',e=>{if(e.target.id==='search-input')window.__qaSearchFocus++});",
   "if(new URL(location.href).searchParams.has('netz-suche'))history.replaceState({qa:'keep-me'},'');"
 ].join('')});
 const evidence=[];
 const flows=process.argv.includes('--guards-only')?[]:[[320,'themes','a','abfahren'],[390,'steps','b','出发']];
 for(const [width,mode,variant,text] of flows){
   console.log('CHECK mobile case',width,mode,variant);
   await metrics(width,720);
   const options='&netz-gesten='+variant;
   await open(map+options);
   await eventually(graph+'?.dataset.networkV4==="all"&&!!document.querySelector("#graph > svg [data-network-node]")','Base map unavailable');
   if(await ev(graph+'.dataset.viewMode')!==mode)await touch('[data-v4-mode="'+mode+'"]');
   await ready(mode);
   await touch('[data-v2-map-search]');
   await typeQuery('abfahren');
   await touch(row('verb:abfahren')+' button[data-v4-search-id]');
   await eventually(rootState+'?.views['+Q(mode)+']?.frame?.focus==="verb:abfahren"','Existing map selection not saved');
   const previous=await ev(rootState+'.views['+Q(mode)+'].frame');
   const scope='?netz-ursprung=all&netz-gruppen=v2-voll&netz-gesten='+variant;
   await open(scope+'#start');
   await eventually('!!document.querySelector(".course-module-grid")','Start unavailable');
   assert.equal(await ev('[...document.querySelectorAll("a[href]")].some(a=>a.href.includes("netz-suche="))'),false,
     'Start must not contain the removed redundant shortcut');
   const legacyHref=await ev('(async()=>{const {networkSearchHref}=await import('+Q(routeModule)+');return networkSearchHref();})()');
   const integrated=await ev('!!document.querySelector(".course-wide-grid > a[data-module-accent=lernnetz]")');
   assert.equal(integrated,true,'real Start Lernnetz tile missing');
   await touch('.course-wide-grid > a[data-module-accent=lernnetz]',{navigation:true});await ready(mode);
   await eventually(cleaned,'ordinary map link must not introduce a search marker');
   if(!await ev(field+'?.getClientRects().length'))await touch('[data-v2-map-search]');
   await touch('#search-input');await typeQuery('abfahren');
   await eventually(active+'&&'+field+'.value==="abfahren"','normal map search did not work from Start');
   // An older retained Start HTML can still issue the one-shot URL.
   // Test that URL directly instead of injecting a fake shortcut in the new Start.
   await crossing('Page.navigate',{url:new URL(legacyHref,home).href});await ready(mode);
   await eventually(cleaned+'&&'+active,'Arrival failed to restore the map and focus search',18000);
   assert.equal(await ev(focusCount),1);
   assert.deepEqual(await ev('history.state'),{qa:'keep-me'});
   assert.equal(await ev(graph+'.dataset.v2Interaction'),variant);
   assert.equal(await ev(field+'.value'),'abfahren','Saved search query was discarded');
   const restored=await ev(rootState+'.views['+Q(mode)+'].frame');
   assert.equal(restored.focus,previous.focus);assert.deepEqual(restored.camera,previous.camera);
   assert.equal(await ev('[...document.querySelectorAll("a[href]")].some(a=>a.href.includes("netz-suche="))'),false,'Marker leaked into an ordinary map link');
   assert.equal(await ev('(()=>{const e='+field+';const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=visualViewport.height&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()'),true,'Focused field is not visibly touchable');
   await typeQuery(text);
   const target=await ev('(()=>{const a='+$(row('verb:abfahren')+' a[href]')+';return a.href})()');
   assert.equal(new URL(target).searchParams.get('verb'),'abfahren');assert.ok(!target.includes('netz-suche='));
   // Open an actual result in the map, then depart to the verb's real entry.
   await touch(row('verb:abfahren')+' button[data-v4-search-id]');
   await touch(row('verb:abfahren')+' a[href]',{navigation:true});
   await eventually('location.pathname.endsWith("/verben/")&&new URL(location.href).searchParams.get("verb")==="abfahren"&&!!document.querySelector("[data-course-nav]")','Real verb did not open');
   await crossing('Runtime.evaluate',{expression:'history.back()'});
   await ready(mode);await eventually(cleaned+'&&'+field+'.value==='+Q(text),'Browser Back lost query or marker still present',18000);
   assert.equal(await ev(active),false,'Search field unexpectedly focused on Back');
   assert.ok((await ev(focusCount))<=1,'Initial search focus repeated on Back');
   const persisted=await ev('window.__qaPersisted');
   await crossing('Page.reload');await ready(mode);
   await eventually(cleaned+'&&'+field+'.value==='+Q(text),'Reload lost existing query');
   assert.equal(await ev(focusCount),0);
   evidence.push({width,mode,variant,text,integrated,persisted});
   console.log('PASS mobile case',JSON.stringify(evidence.at(-1)));
 }
 if(flows.length){
  // Simulate a valid-looking old marker left by an older runtime.
  await ev('(()=>{const u=new URL(location.href);u.searchParams.set("netz-suche","1");history.replaceState({qa:"keep-me"},"",u);})()');
  await crossing('Page.reload');await ready('steps');
  await eventually(cleaned,'Stale reload marker was not removed');
  assert.equal(await ev(focusCount),0);assert.deepEqual(await ev('history.state'),{qa:'keep-me'});
  await open(map+'&netz-suche=1&netz-suche=1');await ready('steps');await eventually(cleaned,'Duplicate marker remained');
  assert.equal(await ev(focusCount),0);
  await open(map+'&netz-zurueck=1&netz-suche=1#faehigkeiten');
  await ready('steps');await eventually(cleaned+'&&document.querySelector("#faehigkeiten").open','Ability hash did not open the native panel');
  assert.equal(await ev(focusCount),0);assert.equal(await ev('location.hash'),'#faehigkeiten');
  assert.equal(await ev('new URL(location.href).searchParams.get("netz-zurueck")'),'1');
 }
 await metrics(390,720);
 await open('faehigkeiten-baum.html?netz-v4=legacy&netz-suche=1');
 await eventually(cleaned+'&&'+active,'Legacy search was not focused');
 assert.equal(await ev(focusCount),1);assert.equal(await ev(graph+'.dataset.networkV4'),undefined);
 await cdp('Input.insertText',{text:'abfahren'});
 await eventually('!!'+$('#search-results [data-verb-search-id="verb:abfahren"]'),'Legacy search did not run');

 const exam=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets/pruefungstraining-modell-a.json'),'utf8'));
 const {createHash}=await import('node:crypto');
 const examRecord={schemaVersion:1,current:{id:'qa-search-active',setId:exam.id,
  fingerprint:createHash('sha256').update(JSON.stringify(exam.entries)).digest('hex'),
  revision:0,status:'active',entries:exam.entries.map(e=>e.id),index:0,answers:{}},completed:{}};
 for(const status of ['active','paused','damaged']){
   examRecord.current.status=status;
   const raw=status==='damaged'?'{':JSON.stringify(examRecord);
   await ev('localStorage.setItem("de-a1.exam-attempts.v1",'+Q(raw)+')');
   await open(map+'&netz-suche=1&qa-protection='+status);
   await eventually('location.href.includes('+Q('qa-protection='+status)+')&&'+cleaned+'&&document.body.hasAttribute("data-exam-blocked")','Search bypassed protected '+status+' exam');
   assert.equal(await ev(focusCount),0);
   assert.equal(await ev('document.querySelector("#search-results").childElementCount'),0);
   assert.equal(await ev('document.querySelector("#graph").hasAttribute("data-network-v4")'),false);
   await ev('localStorage.removeItem("de-a1.exam-attempts.v1")');
 }
 await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier:install.identifier});
 assert.deepEqual(exceptions,[],'Uncaught Chrome exceptions');
 console.log(JSON.stringify({cases:evidence,legacy:true,staleReload:!!flows.length,duplicate:!!flows.length,abilityReturn:!!flows.length,exam:['active','paused','damaged']}));
} finally {
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
