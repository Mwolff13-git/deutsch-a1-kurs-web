#!/usr/bin/env node
// Opt-in learning-step expansion: real Chromium navigation and touch.
// EDGE_PATH=/path/to/chrome node tests/study-browser-step-expansion.mjs /path/to/built-course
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
const sessionKey='a1-kurs-lernnetz-v4:all-v2-full-v3';
const server=createServer(async(req,res)=>{
 try{
   const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(!p.startsWith(pathPrefix))return res.writeHead(404).end();
   // Test-only inert same-origin document. It has no application scripts
   // or observers that could restore/save a graph frame during fixture reset.
   if(p===pathPrefix+'__qa-session-reset.html')return res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>QA reset</title>');
   const relative=p.slice(pathPrefix.length),file=path.resolve(dir,relative+(p.endsWith('/')?'index.html':''));
   if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
   const bytes=await fs.readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-interaktion-'));
let child,ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+pathPrefix;
 child=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run',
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
 const graph=$('#graph'),svg=$('#graph > svg'),focus=graph+'.dataset.focusId';
 const level=graph+'.dataset.level',mode=graph+'.dataset.viewMode',step=graph+'.dataset.stepGroup',selectedStage=graph+'.dataset.stepField';
 const saved=()=>ev(`JSON.parse(sessionStorage.getItem(${Q(sessionKey)})).views.steps`);
 const settle=()=>ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
 const position=async()=>{
   await ev(svg+'.scrollIntoView({block:"center",behavior:"instant"})');
   await settle();
 };
 const touch=(type,points=[])=>cdp('Input.dispatchTouchEvent',{type,touchPoints:points.map(({x,y},i)=>({x,y,id:i+1,radiusX:1,radiusY:1}))});
 async function pinch({x,y},start,end,{cancel=false,held=null}={}){
   assert.ok(await ev(`[-${Math.max(start,end)},${Math.max(start,end)}].every(v=>${svg}.contains(document.elementFromPoint(${x}+v,${y})))`),
     'touch geometry is obstructed: '+JSON.stringify({x,y,start,end}));
   const points=r=>[{x:x-r,y},{x:x+r,y}];
   await touch('touchStart',points(start));
   for(let i=1;i<=8;i++)await touch('touchMove',points(start+(end-start)*i/8));
   if(held)await held();
   await touch(cancel?'touchCancel':'touchEnd');await settle();
 }
 const bandInfo=()=>ev(`[...${svg}.querySelectorAll('[data-v4-stage-band]')].map(n=>[
   Number(n.dataset.v4StageBand),Number(n.dataset.bandY),Number(n.dataset.bandHeight),n.dataset.stepFieldRole??null])`);
 const groups=()=>ev(`[...${svg}.querySelectorAll('[data-step-group-node]')].map(n=>n.dataset.stepGroupNode).sort()`);
 const list=()=>ev(`[...document.querySelectorAll('#zoom-course [data-v4-list-row]')].map(n=>n.dataset.v4ListRow).sort()`);
 const blank=async(stage,max=40)=>{
   await position();
   const spot=await ev(`(()=>{
     const s=${svg},b=s.querySelector('[data-v4-stage-band="${stage}"]')?.getBoundingClientRect();
     if(!b)return null;
     const inSvg=(x,y)=>s.contains(document.elementFromPoint(x,y));
     for(const fy of [.35,.62,.83])for(const fx of [.8,.7,.58,.88,.52,.36,.25]){
       const x=b.left+b.width*fx,y=b.top+b.height*fy,at=document.elementFromPoint(x,y);
       if(!inSvg(x,y)||!inSvg(x-${max},y)||!inSvg(x+${max},y)||at.closest('[data-network-node],[data-edge-id]'))continue;
       return {x,y};
     }return null;
   })()`);
   assert.ok(spot,'No blank touch midpoint in stage '+stage+'; '+JSON.stringify(await bandInfo()));return spot;
 };
 const hitGroup=async(id=null,max=34)=>{
   await position();
   const p=await ev(`(()=>{
     const s=${svg};
     for(const g of s.querySelectorAll('[data-step-group-node]')){
       if(${Q(id)}&&g.dataset.stepGroupNode!==${Q(id)})continue;
       const r=g.querySelector('.v4-dot').getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
       if(!g.contains(document.elementFromPoint(x,y))||![x-${max},x+${max}].every(v=>s.contains(document.elementFromPoint(v,y))))continue;
       return {x,y,id:g.dataset.stepGroupNode};
     }return null;
   })()`);
   assert.ok(p,'No touchable visible group '+id);return p;
 };
 const centre=async()=>{
   await position();
   return ev(`(()=>{const r=${svg}.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
 };
 const tap=async({x,y})=>{await touch('touchStart',[{x,y}]);await touch('touchEnd');};
 async function load(width,height,variant){
   // A prior test deliberately returned to its family. Blank cross-origin
   // navigation plus an unchecked preload hook could leave that exact saved
   // frame in place. Establish a same-origin inert document, clear the
   // navigation fixture synchronously, and prove it is gone before startup.
   await open('__qa-session-reset.html');
   await eventually("location.pathname.endsWith('/__qa-session-reset.html')&&document.readyState==='complete'&&document.title==='QA reset'",'same-origin QA reset document absent');
   await metrics(width,height);
   const keys=[sessionKey,'a1-kurs-lernnetz-ansicht-v1'];
   const clean=await ev(`(()=>{const keys=${Q(keys)};keys.forEach(k=>sessionStorage.removeItem(k));return keys.every(k=>sessionStorage.getItem(k)===null)})()`);
   assert.equal(clean,true,'fresh view fixture not cleared');
   await open('faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-schritte=v3&netz-gesten='+variant);
   try{
     await eventually(`${focus}==='a1-root'&&${graph}.dataset.zoomGesture===${Q(variant)}`,'full V2 overview absent');
     await eventually(`${mode}==='steps'&&${level}==='1'&&${svg}.querySelectorAll('[data-v4-stage-band]').length===5`,'steps overview not ready');
   }catch(err){
     const diagnostics=await ev(`({href:location.href,graph:{...document.querySelector('#graph')?.dataset},bands:document.querySelectorAll('[data-v4-stage-band]').length,session:sessionStorage.getItem(${Q(sessionKey)}),load:document.querySelector('[data-v4-load]')?.textContent})`).catch(()=>null);
     console.error('STEP_EXPANSION_STARTUP_FAILURE',JSON.stringify({width,height,variant,diagnostics}));
     throw err;
   }
   await settle();
 }

 for(const [width,height,variant] of [[320,640,'a'],[390,844,'b'],[800,390,'b'],[1280,900,'a']]){
   await load(width,height,variant);
   await eventually(`${graph}.dataset.stepExpansion==='v3'&&${graph}.dataset.stepExpansionRevision==='4'&&document.querySelector('[data-step-total]')?.dataset.stepTotal==='264'`,'expanded data not verified');
   assert.equal(await ev("document.querySelector('[data-step-total]').dataset.stepTargetTotal"),'259');
   assert.equal((await groups()).length,22);
   assert.equal(await ev(`${svg}.querySelectorAll('[data-v4-stage-band]').length`),5);
   assert.equal(await ev(`${svg}.querySelectorAll('.step-track-caption').length`),44);
   await click('[data-v4-mode=themes]');
   await eventually(`${mode}==='themes'&&! ${svg}.querySelector('.step-track-caption')`,'track leaked to themes');
   await click('[data-v4-mode=steps]');
   await eventually(`${mode}==='steps'&&${svg}.querySelectorAll('[data-step-group-node]').length===22`,'22 groups missing after mode switch');
   if(height>=640&&width<500){
     // Real two-finger spread on a blank point in a stage keeps the stage
     // local and every other stage as a narrow orientation strip.
     await pinch(await blank(3),20,29);
     await eventually(`${selectedStage}==='3'`,'local stage lens absent');
     await click('[data-v2-map-back]');
     await eventually(`!${selectedStage}&&${level}==='1'`,'Back did not reset local stage lens');
   }
   // SVG group is a keyboard-actionable button; no viewport-specific tap
   // coordinate assumptions for landscape/short layout.
   const readId='sgrp:3:reading';
   await ev(`${$('[data-step-group-node="sgrp:3:reading"]')}.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
   await eventually(`${graph}.dataset.pilotBranch==='lesen'&&${step}===${Q(readId)}`,'reading group not focused');
   const family='f:x-3-reading-01';
   let found=await ev(`[...document.querySelectorAll('[data-pilot-pick-group]')].map(b=>b.dataset.pilotPickGroup)`);
   if(!found.some(x=>x.startsWith('f:'))){
     await click('[data-pilot-page-next]');
     found=await ev(`[...document.querySelectorAll('[data-pilot-pick-group]')].map(b=>b.dataset.pilotPickGroup)`);
   }
   const newFamily=found.find(x=>x.startsWith('f:'));
   assert.ok(newFamily,'new environment reading family missing');
   await click('[data-pilot-pick-group="'+newFamily+'"]');
   await eventually(`${graph}.dataset.pilotGroup===${Q(newFamily)}`,'new family not open');
   const exact=await ev(`(()=>{const n=[...document.querySelectorAll('#graph [data-network-node]')].find(n=>n.dataset.networkNode.includes('/'));return n?.dataset.networkNode})()`);
   assert.ok(exact,'canonical member absent');
   await click('#zoom-courses');
   const row='#zoom-course [data-v4-list-row="'+exact+'"] a';
   await eventually(`!!${$(row)}`,'canonical route missing in list');
   const href=await ev(`${$(row)}.href`);
   assert.equal(new URL(href).searchParams.get('netz-schritte'),'v3');
   await click(row);
   await eventually(`location.href===${Q(href)}&&document.readyState==='complete'`,'task did not open');
   await click('[data-course-nav] [data-course-link="lernnetz"]');
   await eventually(`${graph}?.dataset.stepExpansion==='v3'&&${graph}.dataset.pilotGroup===${Q(newFamily)}`,'exact variant/family not restored after exercise',20000);
   assert.equal(await ev("new URL(location.href).searchParams.get('netz-gesten')"),variant);
   console.log('STEP_EXPANSION PASS '+JSON.stringify({width,height,variant,newFamily,exact,accesses:264,goals:259,groups:22}));
 }

 // Regression check of actual global nav, lane focus, comparison links and
 // dropdown: comparison and lane selection must not silently reset.
 await load(390,844,'a');
 await click('[data-step-track-toggle="reading"]');
 await eventually(`${graph}.dataset.stepTrackFocus==='reading'`,'G09 track focus absent');
 assert.equal((await saved()).ui.selectedTrack,'reading');
 await click('[data-course-link="start"]');
 await eventually("location.hash==='#start'&&new URL(location.href).searchParams.get('netz-schritte')==='v3'",'S03 start dropped V3');
 await click('[data-course-link="lernnetz"]');
 await eventually(`${graph}?.dataset.stepExpansion==='v3'&&${graph}.dataset.stepTrackFocus==='reading'`,'G09/S03 return lost map or track focus');
 await click('#zoom-reset');
 await eventually(`!${graph}.dataset.stepTrackFocus`,'G09 reset left dampened lanes');
 assert.equal((await saved()).ui?.selectedTrack,undefined);
 await click('[data-v2-gesture-toggle]');
 await eventually(`${graph}.dataset.zoomGesture==='b'`,'G12 gesture switch failed');
 for(const selector of ['[data-step-expansion-previous]','[data-pilot-compare]']){
   assert.equal(await ev(`new URL(${$(selector)}.href).searchParams.get('netz-gesten')`),'b');
 }
 // Stage filter must outrank a local family scope for the node picker.
 await ev(`${$('[data-step-group-node="sgrp:3:reading"]')}.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
 await eventually(`${graph}.dataset.pilotBranch==='lesen'`,'G06 reading branch absent');
 await click('[data-pilot-pick-group="zahlen-uhrzeit"]');
 await eventually(`${graph}.dataset.pilotGroup==='zahlen-uhrzeit'`,'G06 family absent');
 await ev(`(()=>{const e=document.getElementById('group-picker');e.value='stage:5';e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 const picked=await ev("[...document.getElementById('node-picker').options].slice(1).map(o=>o.value)");
 assert.equal(picked.length,18,'G06 stage 5 should expose all stage 5 access rows, not the old family');
 assert.ok(!picked.includes('zug-abfahrt-lesen'));
 console.log('GRAPH_QA navigation, track focus, stage filter and gesture comparison pass');
 // Short layout intentionally preserves readable touch targets, so the
 // branch button should advertise a start position, not a false full fit.
 await load(320,380,'b');
 await ev(`${$('[data-step-group-node="sgrp:3:reading"]')}.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
 await eventually(`${graph}.dataset.pilotBranch==='lesen'`,'G13 reading branch absent');
 await click('[data-pilot-pick-group="zahlen-uhrzeit"]');
 await eventually(`${graph}.dataset.pilotGroup==='zahlen-uhrzeit'`,'G13 family absent');
 await eventually(`${$('[data-v5-branch-fit]')}.textContent.includes('Astanfang')`,'G13 scrollable branch misleadingly promises fit');
 await click('[data-v5-branch-fit]');
 assert.equal((await saved()).frame.wholeBranch,undefined);
 console.log('GRAPH_QA scrollable branch start pass');
 // Exact newly reviewed names must be searchable in both languages and lead
 // to their real existing exercise, without creating a new progress route.
 await load(320,640,'b');
 await click('[data-v2-map-search]');
 const samples=[
   ['Hausnummer hören','lernweg-tag-02/d02-m01-l03-listen-quiz'],
   ['听出办公室电话号码','lernweg-tag-03/d03-m02-l01-listen-quiz'],
   ['Nach Balkon und Miete fragen','module-wohnen/wohnen-write'],
   ['听出可使用的电梯','finder-34/a1-alltag-ah02'],
   ['Weg zur Apotheke erklären','module-wege/wege-write']
 ];
 for(const [queryText,target] of samples){
   await ev(`(()=>{const q=document.getElementById('search-input');q.value=${Q(queryText)};q.dispatchEvent(new Event('input',{bubbles:true}));})()`);
   const row='[data-v4-search-row="'+target+'"]';
   await eventually(`!!${$(row)}`,'V4 reviewed search absent: '+target);
   const links=await ev(`[...${$(row)}.querySelectorAll('a[data-v4-search-entrance]')].map(a=>[a.dataset.v4SearchEntrance,a.href])`);
   assert.deepEqual(links.map(x=>x[0]),['themes','steps']);
   const route=new URL(links.find(x=>x[0]==='steps')[1]);
   assert.ok(route.hash.endsWith('/'+target),target);
   assert.equal(route.searchParams.get('netz-schritte'),'v3');
 }
 const lastTarget=samples.at(-1)[1],row='[data-v4-search-row="'+lastTarget+'"] [data-v4-search-entrance="steps"]';
 const href=await ev(`${$(row)}.href`);
 await click(row);await eventually(`location.href===${Q(href)}&&document.readyState==='complete'`,'continued step did not open');
 await click('[data-course-nav] [data-course-link="lernnetz"]');
 await eventually(`${graph}?.dataset.stepExpansionRevision==='4'`,'V4 return absent');
 assert.equal(await ev("new URL(location.href).searchParams.get('netz-gesten')"),'b');
 console.log('STEP_EXPANSION_V4 real bilingual search, canonical links and B return pass');


 // Real DOM: the learning-order emphasis must not reintroduce hidden
 // sequence constituents when the cross-only filter is active.
 await load(1280,900,'b');
 await eventually("!!document.querySelector('#next-skill-content a')",'expanded guidance missing');
 const adviceRoute=new URL(await ev("document.querySelector('#next-skill-content a').href"));
 assert.equal(adviceRoute.searchParams.get('netz-ursprung'),'all');
 assert.equal(adviceRoute.searchParams.get('netz-gesten'),'b');
 assert.equal(adviceRoute.searchParams.get('netz-schritte'),'v3');
 await ev(`${$('[data-step-group-node="sgrp:3:reading"]')}.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
 await eventually(`${graph}.dataset.pilotBranch==='lesen'`,'focused reading competency absent');
 await eventually(`document.querySelector('#next-skill-content a')?.href!==${Q(adviceRoute.href)}`,'guidance did not follow semantic focus');
 await click('[data-v2-map-back]');
 await eventually(`document.querySelector('#next-skill-content a')?.href===${Q(adviceRoute.href)}`,'guidance did not follow Back to root');
 await ev("['cross-only','sequence-toggle'].forEach(id=>{const el=document.getElementById(id);el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}))})");
 await settle();
 const crossing=await ev("[...document.querySelectorAll('#graph [data-step-bundle-count]')].map(e=>({class:e.getAttribute('class'),count:+e.dataset.stepBundleCount,id:e.dataset.edgeId}))");
 assert.ok(crossing.length>0);assert.ok(crossing.every(e=>e.class.includes('is-cross')));
 const mixed=crossing.find(e=>e.id.includes('sgrp:4:listening')&&e.id.includes('sgrp:4:reading'));
 assert.equal(mixed?.count,1);
 assert.ok((await ev("document.getElementById('sequence-status').textContent")).includes('Keine sichtbare Lernreihenfolge'));
 console.log('FOLLOW_R1 scoped guidance and cross-only filtered evidence DOM pass');
 await open('faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll');
 await eventually(`${graph}?.dataset.focusId==='a1-root'`,'prior map missing');
 await click('[data-v4-mode=steps]');
 await eventually(`document.querySelector('[data-step-total]')?.dataset.stepTotal==='113'`,'prior V2 comparison changed');
 assert.equal(await ev(`${graph}.dataset.stepExpansion`),undefined);
 assert.deepEqual(exceptions,[],'Unhandled browser errors');
} finally {
 ws?.close();child?.kill();
 await new Promise(r=>server.close(r));
 await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
