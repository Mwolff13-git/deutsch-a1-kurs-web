#!/usr/bin/env node
// T08/T09: real CDP keyboard events and exact canonical list/catalogue routes.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-keyboard-list.mjs /path/to/built-course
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
const sessionKey='a1-kurs-lernnetz-v4:all-v2';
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
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-tastatur-liste-'));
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
 const graph=$('#graph'), mode=graph+'.dataset.viewMode',focus=graph+'.dataset.focusId';
 const node=id=>'#graph svg [data-network-node='+Q(id)+']';
 const realKey=async(key,shift=false)=>{
   const vk={Tab:9,Enter:13,Escape:27,' ':32}[key],modifiers=shift?8:0;
   const physical={key,code:key===' '?'Space':key,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk,modifiers};
   // Enter on an HTML button/summary is a native character/default action,
   // unlike our SVG keydown listener. CDP must send the actual key's text
   // for Chromium to also generate the trusted keypress.
   const character=key==='Enter'?'\r':key===' '?' ':null;
   await cdp('Input.dispatchKeyEvent',{type:'keyDown',...physical,...(character?{text:character,unmodifiedText:character}:{})});
   await cdp('Input.dispatchKeyEvent',{type:'keyUp',...physical});
   await wait(40);
 };
 const selected=()=>ev("document.activeElement?.dataset.networkNode??null");
 const describe=()=>ev(`(()=>{
   const g=${graph},active=document.activeElement,r=active.getBoundingClientRect();
   return {url:location.href,mode:g?.dataset.viewMode,focus:g?.dataset.focusId,group:g?.dataset.pilotGroup,
     key:active.dataset.networkNode??active.dataset.v4ListNode??active.id,active:active.outerHTML.slice(0,200),
     tab:active.tabIndex,bounds:[r.left,r.top,r.width,r.height],viewport:[innerWidth,innerHeight],scroll:window.scrollY};
 })()`);
 const visiblePoint=selector=>ev(`(()=>{
   let el=${$(selector)};
   if(el?.namespaceURI==='http://www.w3.org/2000/svg')el=el.querySelector('.v4-dot')??el;
   if(!el)return false;
   const r=el.getBoundingClientRect();
   for(const u of [.2,.5,.8])for(const v of [.2,.5,.8]){
     const x=r.left+r.width*u,y=r.top+r.height*v;
     if(el.contains(document.elementFromPoint(x,y)))return true;
   }
   return false;
 })()`);
 const focusControl=async selector=>{
   await eventually(`!!${$(selector)}?.getClientRects().length`,'Missing '+selector);
   await ev(`${$(selector)}.scrollIntoView({block:'center',behavior:'instant'});${$(selector)}.focus({preventScroll:true})`);
   assert.equal(await ev(`document.activeElement===${$(selector)}`),true,'Cannot focus '+selector);
   assert.equal(await visiblePoint(selector),true,'Focused control obscured '+selector);
 };
 // Observe trusted event delivery rather than synthesizing an HTML click.
 // Keep a short probe per Enter; navigating away can replace its document.
 const enter=async selector=>{
   await focusControl(selector);
   await ev(`(()=>{
     if(!globalThis.__keyboardProbe){
       const probe=globalThis.__keyboardProbe={events:[]};
       for(const type of ['keydown','keypress','keyup','click'])document.addEventListener(type,e=>{
         if(probe.events.length>=12)return;
         const t=e.target, item={type:e.type,key:e.key,code:e.code,detail:e.detail,trusted:e.isTrusted,
           node:t.closest('[data-network-node]')?.dataset.networkNode??null,
           mode:t.closest('[data-v4-mode]')?.dataset.v4Mode??null,
           tag:t.localName,id:t.id,defaultPrevented:e.defaultPrevented};
         probe.events.push(item);
         queueMicrotask(()=>{item.defaultPrevented=e.defaultPrevented;});
       },true);
     }
     globalThis.__keyboardProbe.events=[];
   })()`);
   await realKey('Enter');
   const events=await ev('globalThis.__keyboardProbe?.events??[]').catch(()=>[]);
   console.log('KEY_DELIVERY '+JSON.stringify({selector,events}));
 };
 const ready=async (m,id)=>eventually(`${mode}===${Q(m)}&&${focus}===${Q(id)}&&!${graph}.hasAttribute('data-v4-focus-transition')`,'Wrong map focus '+m+'/'+id);
 const switchView=async next=>{
   const selector='[data-v4-mode='+Q(next)+']';
   await enter(selector);
   // Mode switching can await the deep catalogue. A following reset
   // increments the frame token, cancelling that still-pending request;
   // test the finished user-visible mode before any further command.
   await eventually(`${mode}===${Q(next)}&&${$(selector)}.getAttribute('aria-pressed')==='true'&&!${graph}.hasAttribute('data-v4-focus-transition')`,
     'Mode switch not completed '+next);
   console.log('MODE_READY '+JSON.stringify(await describe()));
 };
 const search=async(term,id)=>{
   const query=$('#search-input');
   await ev(`${query}.value=${Q(term)};${query}.dispatchEvent(new Event('input',{bubbles:true}));`);
   await enter('[data-v4-search-id='+Q(id)+']');
 };
 const fresh=async opt=>{
   await cdp('Page.navigate',{url:'about:blank'});
   await eventually("location.href==='about:blank'",'Old view still active');
   await metrics(390,844);
   const clear=await cdp('Page.addScriptToEvaluateOnNewDocument',{source:'if(location.origin==='+Q(new URL(home).origin)+')sessionStorage.clear();'});
   try{await open('faehigkeiten-baum.html?netz-v4=all'+(opt?'&netz-gruppen=v2&netz-gesten=b':''));await ready('themes','a1-root');}
   finally{await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier:clear.identifier});}
 };
 // Chromium may expose the interactive SVG group itself as one native
 // keyboard stop, even without an explicit tabindex=0. That is not a loop.
 // Allow exactly that one container boundary, LOG it, and require the next
 // real keypress to leave the SVG. Never skip an unexpected node or accept
 // repeated focus within the SVG.
 const boundaryState=()=>ev(`(()=>{
   const a=document.activeElement,s=document.querySelector('#graph > svg');
   return {tag:a?.localName,id:a?.id??'',node:a?.dataset.networkNode??null,
     inside:!!s?.contains(a),container:a===s,tab:a?.tabIndex,role:a?.getAttribute('role'),
     text:a?.textContent?.trim().slice(0,80)};
 })()`);
 async function exitSvg(label,shift){
   const from=await boundaryState();
   await realKey('Tab',shift);
   const stops=[await boundaryState()];
   if(stops[0].container){
     await realKey('Tab',shift);
     stops.push(await boundaryState());
   }
   console.log('TAB_BOUNDARY '+JSON.stringify({label,shift,from,stops}));
   assert.equal(stops.at(-1).inside,false,label+' keyboard loop at '+(shift?'first':'last')+' SVG boundary');
   assert.notEqual(stops.at(-1).tag,'body',label+' did not reach adjacent page control');
 }
 // The SVG tab order can be inspected but every transition below uses a
 // genuine Tab/Shift+Tab, not scripted focus on the next node.
 async function keyboardWalk(label,wanted=[]){
   const rows=await ev(`[...document.querySelectorAll('#graph > svg [data-network-node][tabindex="0"]:not([aria-hidden="true"])')].map(g=>g.dataset.networkNode)`);
   assert.ok(rows.length>1,label+' has no real sequence');
   assert.equal(new Set(rows).size,rows.length);
   assert.ok(wanted.every(id=>rows.includes(id)),label+' lost a real group');
   await focusControl(node(rows[0]));
   for(const id of rows.slice(1)){
     await realKey('Tab');
     assert.equal(await selected(),id,label+' forward Tab skipped or looped at '+id);
     // Arrow/tab focus must not activate or hide the node.
     assert.equal(await visiblePoint(node(id)),true,label+' invisible focused node '+id);
   }
   await exitSvg(label,false);
   const reverse=[...rows].reverse();
   for(const [i,id] of reverse.entries()){
     await realKey('Tab',true);
     if(i===0&&(await boundaryState()).container){
       console.log('TAB_REENTER_CONTAINER '+JSON.stringify({label,state:await boundaryState()}));
       await realKey('Tab',true);
     }
     assert.equal(await selected(),id,label+' reverse Tab skipped or looped at '+id);
   }
   await exitSvg(label,true);
   console.log('TAB_WALK '+JSON.stringify({label,rows}));
 }
 const stageIds=['sgrp:1:words','sgrp:2:words','sgrp:2:grammar','sgrp:2:reading','sgrp:3:grammar','sgrp:3:listening','sgrp:3:reading','sgrp:3:response','sgrp:4:listening','sgrp:4:reading','sgrp:4:response','sgrp:5:listening','sgrp:5:reading','sgrp:5:response'];
 const listToggle='#zoom-courses',ensureList=async()=>{
   if(!await ev(`${$(listToggle)}.getAttribute('aria-expanded')==='true'`))await enter(listToggle);
 };
 const courseBack='[data-course-nav] [data-course-link="lernnetz"]';
 async function roomRoundTrip(m,id,route,expectedSelector){
   await search('das Zimmer',id);await ready(m,id);
   await ensureList();
   const row='#zoom-course [data-v4-list-row='+Q(id)+']',select=row+' [data-v4-list-node]',link=row+' a';
   await focusControl(select);await realKey('Enter');
   await eventually(`!!${$(link)}`,'Exact list action vanished');
   await enter(link);
   await eventually(`location.hash===${Q(route)}&&!!${$(expectedSelector)}&&document.querySelector('#inhalt')?.textContent.includes('das Zimmer')`,'Wrong original room exercise '+m);
   await enter(courseBack);await ready(m,id);
   await eventually(`document.activeElement.dataset.v4ListNode===${Q(id)}&&${$(listToggle)}.getAttribute('aria-expanded')==='true'`,'Return did not select same list row '+id);
   assert.equal(await visiblePoint(select),true,'Same room row hidden after return');
   console.log('PASS exact room list round trip',m,id);
 }
 await cdp('Runtime.enable');await cdp('Page.enable');
 try{
   for(const opt of [false,true]){
     await fresh(opt);
     await keyboardWalk((opt?'pilot':'regular')+' themes');
     await enter(node('t:person'));await ready('themes','t:person');
     await eventually(`document.activeElement.dataset.networkNode==='t:person'`,'Enter did not focus opened node');
     await realKey('Escape');await ready('themes','a1-root');
     await eventually("document.activeElement.dataset.networkNode==='a1-root'",'Escape did not restore visible parent focus');
     await switchView('steps');await enter('#zoom-reset');await ready('steps','a1-root');
     // Default and opted-in overview retain the original fourteen groups.
     await keyboardWalk((opt?'pilot':'regular')+' steps 14 groups',stageIds);
     await enter(node('sgrp:3:reading'));
     if(opt){
       await eventually(graph+'.dataset.pilotBranch==="lesen"','Reading group did not open via Enter');
       await enter(node('pilot-group:lesen:zugfahrt'));
       await eventually(graph+'.dataset.pilotGroup==="zugfahrt"','Actual reading pilot group not opened');
       await enter('#zoom-in');
       await keyboardWalk('pilot reading group, enlarged');
       // Escape on map closes the branch rather than swallowing Tab.
       await focusControl(node('zug-abfahrt-lesen'));await realKey('Escape');
       await eventually(graph+'.dataset.pilotGroup===""','Escape did not return reading pilot group parent');
     }else{
       await eventually(graph+'.dataset.stepGroup==="sgrp:3:reading"','Regular group changed');
       await enter('#zoom-in');
       const mark=await ev("document.querySelector('#graph > svg [data-network-node][tabindex=\"0\"]:not([aria-hidden=\"true\"])')?.dataset.networkNode");
       assert.ok(mark);await focusControl(node(mark));await realKey('Escape');
       await eventually(`!${graph}.dataset.stepGroup`,'Escape did not close regular group');
     }
     await enter('#zoom-reset');await ready('steps','a1-root');
     if(opt){
       await roomRoundTrip('steps','unterwegs-zimmer','#lernweg/faehigkeiten/unterwegs/unterwegs-zimmer','[data-skill-view="unterwegs-zimmer"]');
       await switchView('themes');
       await roomRoundTrip('themes','module-reisen/reisen-word-1','#ueben/module-reisen/reisen-word-1','[data-course-set="module-reisen"][data-course-entry="reisen-word-1"]');
     }
   }
   const id='a1-m06-l02/m06-l02-lh1',route='#ueben/'+id,trigger='#selection [data-v2-open-catalog]';
   await search('Welche Linie fährt zum Bahnhof?',id);await ready('themes',id);
   await enter(trigger);
   const catalogue='#alle-kursinhalte',summary=catalogue+'>summary';
   await eventually(`document.activeElement===${$(summary)}&&${$(catalogue)}.open`,'Catalog did not open with focus');
   assert.equal(await visiblePoint(summary),true,'Catalog summary is not visible');
   await realKey('Escape');
   await eventually(`document.activeElement===${$(trigger)}&&!${$(catalogue)}.open`,'Catalog Escape did not restore its actual entry trigger');
   assert.equal(await visiblePoint(trigger),true,'Catalog trigger obscured after Escape');
   await enter(trigger);
   const group=catalogue+' [data-course-group="unterwegs"]',pack=group+' [data-course-set="a1-m06-l02"]';
   await eventually('!!'+$(group),'Actual travel catalog group missing');
   if(!await ev($(group)+'.open'))await enter(group+'>summary');
   await eventually('!!'+$(pack),'Actual exercise package missing');
   if(!await ev($(pack)+'.open'))await enter(pack+'>summary');
   const original=pack+' [data-course-entry='+Q(JSON.stringify(['a1-m06-l02','m06-l02-lh1']))+']';
   await enter(original);
   await eventually(`location.hash===${Q(route)}&&!!document.querySelector('[data-course-set="a1-m06-l02"][data-course-entry="m06-l02-lh1"]')`,'Catalog action opened wrong original');
   await ev('history.back()');await ready('themes',id);
   assert.equal(await ev(focus),id,'Catalog browser Back replaced original selection');
   console.log('PASS exact catalog keyboard route, Escape and browser Back',id);
 }catch(error){console.error('KEYBOARD_DIAGNOSTIC '+JSON.stringify(await describe().catch(e=>({error:e.message}))));throw error;}
 assert.equal(exceptions.length,0,JSON.stringify(exceptions.map(e=>e.exception?.description??e.text)));
}finally{
 ws?.close();child?.kill();await new Promise(r=>server.close(r));await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});
}
