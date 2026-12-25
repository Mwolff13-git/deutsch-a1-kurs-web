#!/usr/bin/env node
// R12 full-map delayed keyboard focus and practice-exam lifecycle.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-qa-r12-focus-exam.mjs <built-candidate> [--focus-only|--expect-focus-bug]
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]??'.');
const pathPrefix='/deutsch-a1-kurs-web/';
const chrome=process.env.EDGE_PATH??'chromium';
const expectFocusBug=process.argv.includes('--expect-focus-bug');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const requests=[];
let gate=null;
function holdCatalog(){
 let resume;
 const promise=new Promise(resolve=>{resume=resolve;});
 const state={hits:0,aborted:0,released:false,promise,release(){
   state.released=true;if(gate===state)gate=null;resume();
 }};
 gate=state;return state;
}
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
   const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(!p.startsWith(pathPrefix))return res.writeHead(404).end();
   const relative=p.slice(pathPrefix.length),file=path.resolve(dir,relative+(p.endsWith('/')?'index.html':''));
   if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
   requests.push(p);
   const state=gate;
   if(state&&p.endsWith('/inhalte/lernen/network-v4/catalog.json')){
     state.hits++;
     const closed=new Promise(resolve=>res.once('close',()=>{
       if(!state.released)state.aborted++;
       resolve();
     }));
     await Promise.race([state.promise,closed]);
     if(res.destroyed)return;
   }
   const bytes=await fs.readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-r12-'));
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
 const cdp=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
   const next=++id,timer=setTimeout(()=>{pending.delete(next);reject(Error('CDP timeout '+method));},15000);
   pending.set(next,{resolve,reject,timer});ws.send(JSON.stringify({id:next,method,params,...(sessionId?{sessionId}:{})}));
 });
 const Q=JSON.stringify,$=selector=>'document.querySelector('+Q(selector)+')';
 const ev=async (expression,sessionId)=>{
   const answer=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true},sessionId);
   if(answer.exceptionDetails)throw Error('Evaluate '+expression.slice(0,150)+': '+JSON.stringify(answer.exceptionDetails));
   return answer.result.value;
 };
 async function eventually(expression,label,timeout=10000,sessionId){
   const until=Date.now()+timeout;let fails;
   while(Date.now()<until){
     try{const result=await ev(expression,sessionId);if(result)return result;}catch(err){fails=err.message;}
     await wait(50);
   }
   throw Error(label+(fails?' ('+fails+')':''));
 }
 const click=async (selector,sessionId)=>{await eventually(`!!${$(selector)}?.getClientRects().length`,'Missing or hidden '+selector,10000,sessionId);await ev($(selector)+'.click()',sessionId);};
 const metrics=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
 const open=relative=>cdp('Page.navigate',{url:home+relative});

 const map='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b';
 const root=`${$('#graph')}?.dataset.networkV4==='all'&&${$('#graph')}.dataset.focusId==='a1-root'`;
 const note=$('#skill-related-notes'),heading=`${note}?.querySelector('h3')`;
 const picker='[data-v4-edge-picker]',select=$(picker+' [data-v4-edge-select]'),explain=$(picker+' [data-v4-edge-open]');
 const relation='v4:shared-context:sub:freizeit:meet-invitations|sub:umwelt:weather-seasons';
 const exactExample=`[...${note}.querySelectorAll('a')].some(a=>a.innerText.includes('Lernziel öffnen')&&new URL(a.href).hash==='#ueben/a1-m03-l04/m03-l04-read')`;
 const hasReturn=`[...${note}.querySelectorAll('button')].some(b=>b.innerText.includes('Zur Verbindungsauswahl')&&b.innerText.includes('返回关联选择'))`;
 const navigate=(relative,sessionId)=>cdp('Page.navigate',{url:home+relative},sessionId);
 const key=async(k,vk,modifiers=0)=>{
   const physical={key:k,code:k,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk,modifiers};
   const character=k==='Enter'?'\r':null;
   await cdp('Input.dispatchKeyEvent',{type:'keyDown',...physical,...(character?{text:character,unmodifiedText:character}:{})});
   await cdp('Input.dispatchKeyEvent',{type:'keyUp',...physical});
 };
 async function waitServer(predicate,label){
   for(let i=0;i<60;i++){if(predicate())return;await wait(50);}
   throw Error(label);
 }
 async function openColdMap(){
   await ev('window.__r12OldDocument=true');
   await navigate(map);
   await eventually(`!window.__r12OldDocument&&${root}`,'Fresh full V2 map overview not mounted',20000);
   await click('#zoom-reset');
   await eventually(root,'Cold full V2 overview was not reset');
   assert.equal(await ev(`new URL(location.href).searchParams.get('netz-gruppen')`),'v2-voll');
   await ev('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))');
 }
 async function requestRelation(){
   await eventually(`!!${$(picker)}?.getClientRects().length`,'Cold overview relation picker missing');
   if(!await ev(`${$(picker)}.open`))await click(picker+' summary');
   await eventually(`Array.from(${select}.options).some(o=>o.value===${Q(relation)})`,'Cold Q relation missing from picker');
   await ev(`${select}.value=${Q(relation)};${select}.dispatchEvent(new Event('change',{bubbles:true}));${explain}.focus();`);
   assert.equal(await ev(`document.activeElement===${explain}&&!${explain}.disabled`),true,'Cold relation control was not ready');
   await ev(`window.__r12Enter=null;${explain}.addEventListener('click',e=>{window.__r12Enter={trusted:e.isTrusted,detail:e.detail};},{once:true});`);
   await key('Enter',13);
   assert.deepEqual(await ev('window.__r12Enter'),{trusted:true,detail:0},'Native Enter did not trigger cold relation');
 }
 await cdp('Runtime.enable');await cdp('Page.enable');
 await metrics(390,844);
 await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 for(const movement of ['away','away-and-back','none']){
   const state=holdCatalog();
   await openColdMap();
   assert.equal(state.hits,0,'Map had already loaded deep data before activation');
   await requestRelation();
   await waitServer(()=>state.hits===1,'Cold relation did not request a fresh catalogue');
   assert.equal(await ev(`${note}.hidden&&document.activeElement===${explain}`),true,'Relation or focus changed before catalogue release');
   if(movement!=='none'){
     await key('Tab',9);
     await eventually(`document.activeElement!==${explain}&&document.activeElement!==document.body`,'Native Tab did not leave relation button');
     if(movement==='away-and-back'){
       await key('Tab',9,8);
       await eventually(`document.activeElement===${explain}`,'Native Shift+Tab did not return to relation button');
     }
   }
   await ev('window.__r12WantedFocus=document.activeElement');
   state.release();
   await eventually(`!${note}.hidden&&${exactExample}&&${hasReturn}`,'Explanation/keyboard return control never became visible');
   const actual=await ev(`document.activeElement===${movement==='none'||expectFocusBug?heading:'window.__r12WantedFocus'}`);
   assert.equal(actual,true,`Delayed relation changed focus incorrectly (${movement}); active: `+
     await ev('document.activeElement?.outerHTML?.slice(0,180)'));
 }
 console.log(expectFocusBug?'REPRO full V2 delayed native Enter steals focus after Tab away and away/back.':
   'PASS full V2 delayed native Enter; Tab away and away/back keep focus, unchanged focus reaches real explanation, all explanations keep a keyboard return action.');
 if(!expectFocusBug&&!process.argv.includes('--focus-only')){
   const examRoute='#ueben/pruefungstraining-modell-a';
   const examKey='de-a1.exam-attempts.v1';
   const status=(value,sessionId)=>eventually(`JSON.parse(localStorage.getItem(${Q(examKey)}))?.current?.status===${Q(value)}`,'Practice exam state not '+value,10000,sessionId);
   const buttonText=async(tag,copy,sessionId)=>{
     const pick=`[...document.querySelectorAll(${Q('#inhalt '+tag)})].find(e=>e.getClientRects().length&&e.textContent.includes(${Q(copy)}))`;
     await eventually(`!!(${pick})`,'Practice exam control unavailable: '+copy,16000,sessionId);
     await ev(`(${pick}).click()`,sessionId);
   };
   const start=async sessionId=>{
     await navigate(examRoute,sessionId);
     await buttonText('button','Probeprüfung starten',sessionId);
     await status('active',sessionId);
     await eventually('!!document.querySelector("[data-exam-entry]")','Practice exam question not shown',15000,sessionId);
   };
   const abort=async sessionId=>{
     await navigate(examRoute,sessionId);
     await buttonText('summary','Prüfung abbrechen',sessionId);
     await buttonText('button','Versuch verwerfen',sessionId);
     await eventually(`JSON.parse(localStorage.getItem(${Q(examKey)}))?.current===null`,'Practice exam did not discard attempt',15000,sessionId);
   };
   const guard=`document.body.hasAttribute('data-exam-blocked')&&!!document.querySelector('[data-exam-shield]:not([hidden]) a')&&
     !document.querySelector('[data-exam-content]').getClientRects().length&&
     !document.querySelector('#graph [data-network-node],#search-results li,#skill-related-notes a,#direct-node-cross-links a')`;
   await start();
   for(const phase of ['active','paused']){
     const begin=requests.length;
     await navigate(map);
     await eventually(guard,'Full V2 map not blocked in '+phase+' practice exam');
     assert.ok(!requests.slice(begin).some(p=>p.includes('/inhalte/lernen/network-v4/')||p.endsWith('/network-v2-full-data.js')),'Full-network data requested during '+phase+' practice exam');
     if(phase==='active'){
       await navigate(examRoute);
       await buttonText('button','Prüfung pausieren');
       await status('paused');
     }
   }
   await abort();
   await openColdMap();
   assert.equal(await ev(`document.body.hasAttribute('data-exam-blocked')`),false,'Map still blocked after actual exam ended');
   const {targetId}=await cdp('Target.createTarget',{url:'about:blank',background:true});
   const {sessionId}=await cdp('Target.attachToTarget',{targetId,flatten:true});
   await cdp('Page.enable',{},sessionId);
   try{
     for(const pendingLoad of ['relation','search']){
       const state=holdCatalog();
       await openColdMap();
       assert.equal(state.hits,0,'Cold projection hydrated before '+pendingLoad+' request');
       if(pendingLoad==='relation')await requestRelation();
       else await ev(`(()=>{const input=${$('#search-input')};input.value='abfahren';input.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:'abfahren'}));})()`);
       await waitServer(()=>state.hits===1,'Cold '+pendingLoad+' did not request the held catalogue');
       await start(sessionId);
       await eventually(guard,'Cross-tab exam did not remove pending '+pendingLoad+' from the full map');
       await waitServer(()=>state.aborted===1,'Full map did not abort held '+pendingLoad+' when the exam began');
       state.release();
       assert.equal(await ev(guard),true,'Delayed '+pendingLoad+' leaked when released');
       await abort(sessionId);
       await eventually(`${root}&&!document.body.hasAttribute('data-exam-blocked')`,'Cross-tab abort did not restore full map');
       assert.equal(await ev(`${note}.hidden&&!${$('#search-results')}.children.length`),true,'Cold pending UI resumed after exam ended');
     }
   } finally{await cdp('Target.closeTarget',{targetId});}
   console.log('PASS actual practice exam active and paused blocks full V2 without data; actual second-tab start aborts pending relation/search and removes prior map UI; actual exam abort restores clean full map.');
 }
 assert.deepEqual(exceptions,[],'Uncaught browser exceptions');
} finally {
 gate?.release();
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
