#!/usr/bin/env node
// Mobile-emulated course rail integration on a built release.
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
const width=Number(process.argv.find(x=>x.startsWith('--width='))?.split('=')[1]??390);
const height=width===320?568:844;
const map='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b';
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
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-voll-'));
let child,ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+pathPrefix;
 child=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run',
   '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let launchError,stderr='',target;
 child.on('error',e=>launchError=e);
 child.stderr.on('data',value=>stderr=(stderr+value).slice(-1000));
 for(let i=0;!target&&i<300;i++){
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
 const graph=$('#graph');
 const RAIL_PORTAL='unterwegs-zugpilot',RAIL_THEME='sub:reisen:train-timetable';
 const results='[data-v4-search-id='+Q(RAIL_THEME)+']';
 const entrance='[data-train-series-link]';
 const neutral=/Zugpilot|试学/u;
 await cdp('Page.enable');await cdp('Runtime.enable');await metrics(width,height);
 await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 await open(map);
 await eventually(`${graph}?.dataset.focusId==='a1-root'`,'Full network did not mount');
 await click('[data-v4-mode="steps"]');
 await eventually(`${graph}?.dataset.viewMode==='steps'&&document.querySelectorAll('[data-step-group-node]').length===14`,'14 regular step groups were not rendered');
 assert.equal(await ev(`!!document.querySelector('[data-network-node="${RAIL_PORTAL}"]')`),false,'Historic rail portal leaked into Steps');
 await click('[data-v4-mode="themes"]');
 await eventually(`${graph}?.dataset.viewMode==='themes'`,'Themes mode did not open');
 await ev(`(()=>{const s=document.querySelector('#search-input');s.value='Zugpilot';s.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));})()`);
 await eventually(`!!${$(results)}`,'Legacy search did not resolve normal train theme');
 assert.match(await ev(`${$(results)}.textContent`),/Fahrplan und Zugdurchsagen/u);
 await click(results);
 await eventually(`${graph}?.dataset.focusId===${Q(RAIL_THEME)}&&!!${$(entrance)}`,'Normal train subtopic did not expose series entrance');
 assert.match(await ev(`${$(entrance)}.textContent`),/Lernreihe.*学习系列/u);
 const departure=new URL(await ev(`${$(entrance)}.href`));
 assert.equal(departure.hash,'#lernweg/pilot-zug');
 assert.equal(departure.searchParams.get('netz-ursprung'),'all');
 assert.equal(departure.searchParams.get('netz-gruppen'),'v2-voll');
 assert.equal(departure.searchParams.get('netz-gesten'),'b');
 await click(entrance);
 const pilot=key=>'[data-pilot-step='+Q(key)+']';
 await eventually(`!!${$(pilot('uebersicht'))}`,'Normal train entrance did not open original learning series');
 assert.doesNotMatch(await ev(`${$(pilot('uebersicht'))}.innerText`),neutral);
 const begin=pilot('uebersicht')+' .pilot-primary';
 await click(begin);
 await eventually(`!!${$(pilot('ziffern'))}`,'Learning series did not open its real first step');
 assert.match(await ev(`${$(pilot('ziffern'))}.innerText`),/Lernschritt 1 von 19/u);
 const back=await ev(`[...${$(pilot('ziffern'))}.querySelectorAll('a')].find(a=>a.textContent.includes('Zum Lernnetz zurück')).href`);
 assert.equal(new URL(back).searchParams.get('netz-zurueck'),'1');
 await click(pilot('ziffern')+' a[href='+Q(back)+']');
 await eventually(`${graph}?.dataset.viewMode==='themes'&&${graph}.dataset.focusId===${Q(RAIL_THEME)}&&!!${$(entrance)}`,'Return did not restore exact train subtopic');
 for(const [scope,expected] of [['v2-voll',/Lernschritt 3 von 19/u],['v2',/Zugpilot · 3 von 19/u]]){
   await open('?netz-gruppen='+scope+'#lernweg/pilot-zug/zahlwort');
   await eventually(`!!${$(pilot('zahlwort'))}`,'Historic direct route unavailable in '+scope);
   assert.match(await ev(`${$(pilot('zahlwort'))}.innerText`),expected);
 }
 assert.equal(exceptions.length,0,JSON.stringify(exceptions));
 console.log('RAIL_SERIES '+JSON.stringify({width,height,groups:14,normalTheme:true,exactReturn:true,historicScopes:2,physicalDevice:false}));
}finally{
 ws?.close();child?.kill();await new Promise(resolve=>server.close(resolve));
 await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});
}
