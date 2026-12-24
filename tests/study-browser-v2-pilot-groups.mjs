#!/usr/bin/env node
// A09/A10 Pilot: exercise routes from map and list using the actual built course.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-pilot-groups.mjs /path/to/built-course [--smoke]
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
const smoke=process.argv.includes('--smoke');
const payload=JSON.parse(await fs.readFile(path.join(dir,'lernnetz-release.json'),'utf8'));
const {pilotDisplayMetadata:data}=await import(new URL('../modules/study/network-v2-pilot-metadata.js',import.meta.url));
const {createV4Index}=await import(new URL('../modules/study/network-v4-data.js',import.meta.url));
const index=createV4Index(Object.fromEntries(await Promise.all(['overview','catalog','relations'].map(async key=>[key,JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/network-v4/'+key+'.json'),'utf8'))]))));
const map='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2';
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
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-rueckweg-'));
let child,ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+pathPrefix;
 child=spawn(chrome,['--headless=new','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run',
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
 const loaded=(branch,group='',page=0)=>eventually(
   `${graph}?.dataset.pilotBranch===${Q(branch)}&&${graph}.dataset.pilotGroup===${Q(group)}&&Number(${graph}.dataset.pilotPage)===${page}`,
   `Pilot state not available: ${branch}/${group}/${page}`);
 const entries=where=>ev(`[...document.querySelectorAll(${Q(where)})].map(n=>n.dataset.pilotId)`);
 const ready=()=>eventually(`!!${graph}?.dataset.focusId`,'Map is not mounted');
 const selectMode=async mode=>{
   await click('[data-v4-mode="'+mode+'"]');
   await eventually(`${graph}?.dataset.viewMode===${Q(mode)}`,'Mode switch incomplete: '+mode);
 };
 const goOverview=async mode=>{
   await click('#zoom-reset');
   await eventually(`${graph}?.dataset.viewMode===${Q(mode)}&&${graph}.dataset.focusId==="a1-root"&&${graph}.dataset.level==="1"&&!${graph}.dataset.pilotBranch`,
     'Overview not reached: '+mode);
 };
 const diagnostic=selector=>ev(`(()=>{
   const target=${$(selector)},svg=document.querySelector('#graph svg'),g=${graph};
   const box=n=>n?Object.fromEntries(['x','y','width','height'].map(k=>[k,n.getBoundingClientRect()[k]])):null;
   const item=n=>n?{id:n.dataset.networkNode??n.dataset.v4ListNode??n.id,tab:n.getAttribute('tabindex'),hidden:n.getAttribute('aria-hidden'),rect:box(n)}:null;
   const state=JSON.parse(sessionStorage.getItem('a1-kurs-lernnetz-v4:all-v2')??'null');
   const current=state?.views?.[g?.dataset.viewMode]?.frame;
   return {target:item(target),active:item(document.activeElement),graph:g?{...g.dataset}:null,svg:box(svg),
     map:[...(svg?.querySelectorAll('[data-pilot-id]')??[])].map(n=>({pilot:n.dataset.pilotId,...item(n)})),
     camera:current?.camera,viewport:current?.viewport,scroll:[scrollX,scrollY],inner:[innerWidth,innerHeight],
     visual:[visualViewport?.width,visualViewport?.height],fallback:document.querySelector('.v2-pilot-space')?.hidden===false};
 })()`);
 const tapKey=async selector=>{
   try{
     const mapTarget=selector.startsWith('#graph svg ');
     const visible=`!!${$(selector)}?.getClientRects().length${mapTarget?`&&${$(selector)}.getAttribute('tabindex')==='0'&&${$(selector)}.getAttribute('aria-hidden')!=='true'`:''}`;
     if(mapTarget&&!await ev(visible)){
       // A deliberately panned or restored camera may need the learner's
       // visible fit control; this must still make the exact node focusable.
       await click('[data-v5-branch-fit]');
     }
     await eventually(visible,'Hidden/non-focusable pilot control '+selector);
     const now=await ev(`${$(selector)}.scrollIntoView({block:'center',inline:'nearest'});${$(selector)}.focus({preventScroll:true});document.activeElement===${$(selector)}`);
     assert.equal(now,true,'Target cannot be focused immediately: '+selector);
     // Catch a stale selection callback stealing focus in the next paint.
     await ev('new Promise(resolve=>requestAnimationFrame(()=>resolve(true)))');
     assert.equal(await ev(`document.activeElement===${$(selector)}`),true,'Focus did not survive repaint: '+selector);
     await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
     await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
   }catch(error){console.error('PILOT_FOCUS_DIAGNOSTIC '+JSON.stringify(await diagnostic(selector)));throw error;}
 };
 const ensureList=async()=>{if(!await ev("document.querySelector('#zoom-courses').getAttribute('aria-expanded')==='true'"))await click('#zoom-courses');};
 const launch=async(branch,group,page,row,which)=>{
   const key=branch==='lesen'?row.knoten:row.kurs_id,n=index.get(key);
   assert.ok(n?.href, 'Missing canonical original '+row.id);
   const url=new URL(n.href,home),id=url.hash.split('/').at(-1);
   const expected=branch==='lesen'?(url.hash.startsWith('#lernweg/pilot-zug/')?'[data-pilot-step="'+id+'"]':'[data-skill-view="'+id+'"]'):
     '[data-course-set="'+n.setId+'"][data-course-entry="'+n.entryId+'"]';
   const selector=which==='list'?'#zoom-course [data-pilot-id="'+row.id+'"] a':'#graph svg [data-pilot-id="'+row.id+'"]';
   await tapKey(selector);
   await eventually(`location.hash===${Q(url.hash)}&&!!${$(expected)}&&!!document.querySelector('#inhalt article .study-answer')`,'Original not opened '+row.id+' '+which);
   assert.equal(await ev("new URL(location.href).searchParams.get('netz-gruppen')"),'v2');
   const back='[data-course-nav] [data-course-link="lernnetz"]';
   await tapKey(back);await loaded(branch,group,page);
   await eventually(`document.activeElement?.dataset.networkNode===${Q(key)}||document.activeElement?.dataset.v4ListNode===${Q(key)}`,
      'Return focus did not match '+row.id+' '+which);
 };
 const find=async(title,id)=>{
   await ev(`${$('#search-input')}.value=${Q(title)};${$('#search-input')}.dispatchEvent(new Event('input',{bubbles:true}));`);
   const sel='[data-v4-search-id="'+id+'"]';
   await eventually(`!!${$(sel)}`,'Bilingual pilot result unavailable: '+title);
   return sel;
 };
 await cdp('Page.enable');await cdp('Runtime.enable');await metrics(390,844);
 await open(map);await ready();
 // Navigate from the normal public entry with the explicit draft switch.
 await click('[data-pilot-entry="treffen"]');await loaded('treffen');
 let tested=0,passages=0;
 for(const key of ['treffen','lesen']){
   if(key==='lesen'){
     // A mode can resume its own previous focus or carry the current
     // canonical focus. The pilot entry is intentionally root-only.
     await selectMode('steps');await goOverview('steps');
     await click('[data-pilot-entry="lesen"]');await loaded('lesen');
   }
   assert.equal(await ev(`document.querySelectorAll('#selection [data-pilot-pick-group]').length`),6);
   for(const group of data[key].gruppen){
     await click('[data-pilot-pick-group="'+group.id+'"]');
     const pages=Math.ceil(group.eintraege.length/6);
     for(let page=0;page<pages;page++){
       await loaded(key,group.id,page);await ensureList();
       const pageRows=group.eintraege.slice(page*6,(page+1)*6);
       const ids=pageRows.map(r=>r.id);
       assert.deepEqual(await entries('#zoom-course [data-pilot-id]'),ids,`List order: ${key}/${group.id}/${page}`);
       assert.deepEqual([...(await entries('#graph svg [data-pilot-id]'))].sort(),[...ids].sort(),`Map membership: ${key}/${group.id}/${page}`);
       for(const row of smoke?(page===0?[pageRows[0]]:[]):pageRows){
         await launch(key,group.id,page,row,'map');
         await launch(key,group.id,page,row,'list');
         passages+=2;
       }
       tested+=ids.length;
       if(page+1<pages){
         const next=group.eintraege.slice((page+1)*6,(page+2)*6).map(r=>r.id);
         // Sample in the SAME browser evaluation as the page change, before
         // an animation frame can hide stale interactive SVG membership.
         const actual=await ev(`document.querySelector('[data-pilot-page-next]').click();({page:Number(${graph}.dataset.pilotPage), map:[...document.querySelectorAll('#graph svg [data-pilot-id]')].map(n=>n.dataset.pilotId).sort(), list:[...document.querySelectorAll('#zoom-course [data-pilot-id]')].map(n=>n.dataset.pilotId)})`);
         assert.deepEqual(actual,{page:page+1,map:[...next].sort(),list:next},`Atomic pilot page: ${key}/${group.id}/${page+1}`);
       }
     }
     await click('[data-pilot-group-parent]');await loaded(key);
   }
   console.log('PASS distinct='+tested+' exact map/list routes and returns executed='+passages);
 }
 assert.equal(tested,132);
 if(!smoke)assert.equal(passages,264);
 // Search results use the same reviewed display metadata, open its context,
 // and stay independent of the course exercise's original terms and data.
 for(const [q,id,group] of [
   ['Ankunft finden','zug-ankunft-lesen','zugfahrt'],['找出到达时间','zug-ankunft-lesen','zugfahrt'],
   ['Abfahrt finden','zug-abfahrt-lesen','zugfahrt'],['找出发车时间','zug-abfahrt-lesen','zugfahrt'],
   ['Telefonnummer finden','zug-telefonnummer','zahlen-uhrzeit'],['辨认电话号码','zug-telefonnummer','zahlen-uhrzeit'],
   ['Verabredung verstehen','zug-zeit-umrechnen','zahlen-uhrzeit'],['读懂见面时间','zug-zeit-umrechnen','zahlen-uhrzeit']
 ]){await click(await find(q,id));await loaded('lesen',group);}
 await selectMode('themes');
 for(const [pkg,witness] of [['P04','M010'],['P29','M090'],['P36','M102'],['P37','M104']]){
   const all=data.treffen.gruppen.flatMap(g=>g.eintraege.map(r=>({g:g.id,r})));
   const {g,r}=all.find(x=>x.r.id===witness);
   await click(await find(r.titel.de,r.kurs_id));
   const page=Math.floor(data.treffen.gruppen.find(x=>x.id===g).eintraege.findIndex(x=>x.id===witness)/6);
   await loaded('treffen',g,page);
   const original='[data-pilot-whole-map="'+data.treffen.pakete[pkg].knoten+'"]';
   await ev("document.querySelector('[data-pilot-package-links]').open=true");
   await click(original);
   await eventually(`${graph}.dataset.focusId===${Q(data.treffen.pakete[pkg].knoten)}&&!${graph}.dataset.pilotBranch`,'Whole original package missing '+pkg);
   await click('[data-v2-map-back]');await loaded('treffen',g,page);
   assert.ok((await entries('#zoom-course [data-pilot-id]')).includes(witness),'Scoped page lost '+pkg);
 }
 await open('faehigkeiten-baum.html?netz-v4=all');await ready();
 assert.equal(await ev(`Boolean(${graph}.dataset.pilotBranch||document.querySelector('[data-pilot-entry]'))`),false,'Opt-in pilot escaped its flag');
 assert.deepEqual(exceptions.map(x=>x.text),[],'Uncaught browser exceptions');
 console.log('PASS T13/T14 pilot source and menu parity; exact original package contexts; release '+payload.version+'; '+(smoke?'representative routes only':'all 264 UI routes/returns'));
}catch(error){console.error(error);process.exitCode=1;}
finally{
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();
 await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
