#!/usr/bin/env node
// A05/A12a browser regression against a built course and a disposable profile.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-navigation.mjs /path/to/built-course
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
const chapter='extra-m06-l03-train-timetable/extra-m06-l03-train-timetable-3';
const pilot='zug-abfahrt-lesen',verb='verb:abfahren',bonn=[chapter,pilot];
const sessionKey='a1-kurs-lernnetz-v4:all';
let delayDeep=false;
const server=createServer(async(req,res)=>{
 try{
   const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(!p.startsWith(pathPrefix))return res.writeHead(404).end();
   const relative=p.slice(pathPrefix.length),file=path.resolve(dir,relative+(p.endsWith('/')?'index.html':''));
   if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
   if(delayDeep&&/\/network-v4\/(?:catalog|relations)\.json$/.test(p))await wait(800);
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
 const nav='[data-course-nav] [data-course-link="lernnetz"]';
 const graph=$('#graph'),state=`JSON.parse(sessionStorage.getItem(${Q(sessionKey)}))`;
 const ready=mode=>eventually(`${graph}?.dataset.viewMode===${Q(mode)}&&${graph}.dataset.focusId`,'Map did not mount '+mode);
 const queryField=$('#search-input');
 const setQuery=async term=>{await ev(`${queryField}.value=${Q(term)};${queryField}.dispatchEvent(new Event('input',{bubbles:true}));`);};
 const buttonId=nodeId=>'#search-results [data-v4-search-id="'+nodeId+'"]';
 const renderedResults=()=>ev('[...document.querySelectorAll("#search-results [data-v4-search-id]")].map(b=>b.dataset.v4SearchId)');
 const search=async(term,result)=>{
   await setQuery(term);
   await eventually('!!'+$(buttonId(result))+'&&'+queryField+'.value==='+Q(term),'Missing result '+term);
 };
 const capture=async()=>ev(`(()=>{const s=${state};return s.views[s.mode].frame;})()`);
 // Read actual DOM scroll positions; never force an artificial height/overflow.
 // This release's lists can flow into document scroll, or scroll independently.
 const readScroll=()=>ev(`(()=>{
   const measure=selector=>{
     const el=document.querySelector(selector);if(!el)return null;
     const style=getComputedStyle(el);
     return {top:el.scrollTop,max:Math.max(0,el.scrollHeight-el.clientHeight),
       scrollable:/auto|scroll|overlay/.test(style.overflowY)&&el.scrollHeight>el.clientHeight};
   };
   return {document:window.scrollY,list:measure('#zoom-course'),results:measure('#search-results')};
 })()`);
 const storedUI=()=>ev(`(()=>{const s=${state};return s.views[s.mode].ui;})()`);
 const probeClickable=selector=>ev(`(()=>{
   const link=${$(selector)};if(!link)return {missing:true};
   const rect=r=>({left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height});
   const nav=document.querySelector('[data-course-nav]:not([hidden])'),nr=nav?.getBoundingClientRect(),
     style=getComputedStyle(link),rects=[...link.getClientRects()].map(rect);
   const inNav=Boolean(nav?.contains(link)),bottom=!inNav&&nr?.top>0&&nr.top<innerHeight?nr.top:innerHeight;
   const describe=node=>node?{tag:node.tagName,id:node.id,classes:String(node.className?.baseVal??node.className),
     markup:node.outerHTML?.slice(0,180)}:null;
   const diagnostic={selector:${Q(selector)},target:describe(link),targetId:link.dataset.v4Open??link.closest('[data-v4-search-row]')?.dataset.v4SearchRow,
     display:style.display,visibility:style.visibility,pointerEvents:style.pointerEvents,rects,nav:nr?rect(nr):null,
     viewport:[innerWidth,innerHeight],scroll:window.scrollY,hits:[]};
   // Multiple client rectangles and off-center points matter for a wrapped
   // inline action. Count only actual points hit by the intended anchor.
   for(const r of rects){
     const left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),
       top=Math.max(0,r.top),base=Math.min(bottom,r.bottom);
     if(right<=left||base<=top)continue;
     for(const v of [.5,.2,.8])for(const u of [.5,.2,.8]){
       const x=left+(right-left)*u,y=top+(base-top)*v,hit=document.elementFromPoint(x,y);
       if(link.contains(hit))return {point:{x,y},diagnostic};
       diagnostic.hits.push({x,y,hit:describe(hit)});
     }
   }
   return {diagnostic};
 })()`);
 const prepareDeparture=async selector=>{
   await eventually(`!!${$(selector)}?.getClientRects().length`,'Missing departure control '+selector);
   let attempt;
   // Scroll the real target into view. If fixed bars or flex layout cover its
   // center, try legal alternative scroll positions, never a synthetic click.
   for(const alignment of ['center','start','end','center']){
     await ev(`${$(selector)}.scrollIntoView({block:${Q(alignment)},inline:'nearest',behavior:'instant'})`);
     await wait(100);
     if(alignment==='center'){
       attempt=await probeClickable(selector);
       if(attempt.point)return readScroll();
       await ev(`(()=>{
         const el=${$(selector)},nav=document.querySelector('[data-course-nav]:not([hidden])');
         if(nav?.contains(el))return;
         const r=el.getBoundingClientRect(),n=nav?.getBoundingClientRect(),
           usable=n&&n.top>0&&n.top<innerHeight?n.top:innerHeight;
         window.scrollBy({top:r.top+r.height/2-usable*.38,behavior:'instant'});
       })()`);
       await wait(100);
     }
     attempt=await probeClickable(selector);
     if(attempt.point)return readScroll();
   }
   throw Error('Actual launch control has no uncovered clickable point after genuine scrolling: '+JSON.stringify(attempt));
 };
 const nativeClick=async selector=>{
   try{
     const point=await eventually(`(()=>{const link=${$(selector)};return !!link?.getClientRects().length})()`,
       'Missing real clickable control '+selector);
     assert.ok(point);
     // Probe again after capturing the departure scroll, without moving the
     // document. Repaint must not cause a fallback JS .click().
     let observed;
     for(let i=0;i<20;i++){
       observed=await probeClickable(selector);if(observed.point)break;await wait(50);
     }
     if(!observed?.point)throw Error('Actual clickable point unavailable or covered: '+JSON.stringify(observed));
     await cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...observed.point});
     await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...observed.point});
   }catch(error){
     console.error('CLICK_DIAGNOSTIC '+JSON.stringify(await probeClickable(selector)));
     throw error;
   }
 };
 const resizedFocusRect=()=>ev(`(()=>{
   const target=document.activeElement,r=target.getBoundingClientRect(),
     nav=document.querySelector('[data-course-nav]:not([hidden])'),n=nav?.getBoundingClientRect(),
     w=visualViewport?.width??innerWidth,h=visualViewport?.height??innerHeight;
   const bottom=n&&n.height>0&&n.top>0&&n.top<h?Math.min(h,n.top):h;
   return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,
     usableWidth:w,usableBottom:bottom,
     visibleWidth:Math.max(0,Math.min(r.right,w)-Math.max(r.left,0)),
     visibleHeight:Math.max(0,Math.min(r.bottom,bottom)-Math.max(r.top,0))};
 })()`);
 let nonzeroSearchTrips=0,nonzeroListTrips=0;
 const scrollTolerance=8;
 function assertRestoredScroll(before,after){
   assert.ok(Math.abs(before.document-after.document)<=scrollTolerance,
     'Same-size document scroll changed: '+JSON.stringify({before,after}));
   for(const name of ['list','results']){
     if(!before[name]?.scrollable)continue;
     assert.ok(after[name]?.scrollable,'Natural '+name+' scrolling disappeared');
     assert.ok(Math.abs(before[name].top-after[name].top)<=scrollTolerance,
       'Same-size '+name+' scroll changed: '+JSON.stringify({before,after}));
   }
 }

 const exercise=async(mode,expected)=>{
   if(expected===verb){
     await eventually('location.pathname.endsWith("/verben/")&&new URL(location.href).searchParams.get("verb")==="abfahren"&&!!'+$(nav),'Did not open standalone abfahren card');
   }else{
     const hash=mode==='themes'?'#ueben/'+chapter:'#lernweg/pilot-zug/abfahrt-lesen';
     await eventually(`location.hash===${Q(hash)}&&document.querySelector('#inhalt')?.textContent.includes('Wann fährt der Zug in Bonn ab?')`,'Did not open Bonn exercise: '+mode);
   }
 };
 async function runRoundTrip({mode,id,term,viaMap,useList=false,newSize=false}){
   await search(term,id);
   if(viaMap){
     await click(buttonId(id));
     await eventually(`${graph}.dataset.focusId===${Q(id)}`,'Im Netz zeigen did not select '+id);
   }
   if(useList&&await ev($('button#zoom-courses')+'.getAttribute("aria-expanded")')!=='true')await click('#zoom-courses');
   const launch=viaMap?(useList?'[data-v4-list-row="'+id+'"] a':'#selection [data-v4-open]'):
      id===verb?'[data-v4-search-row="'+id+'"] a':'[data-v4-search-row="'+id+'"] [data-v4-search-entrance="'+mode+'"]';
   const beforeScroll=await prepareDeparture(launch);
   const before=await capture();
   await nativeClick(launch);await exercise(mode,id);
   if(newSize)await metrics(430,932);
   if(id===pilot){
     const a='[data-pilot-step] .study-toolbar a[href*="netz-zurueck=1"]';
     await prepareDeparture(a);await nativeClick(a);
   }else {await prepareDeparture(nav);await nativeClick(nav);}
   await ready(mode);
   await eventually(`location.pathname.endsWith('/faehigkeiten-baum.html')&&${queryField}.value===${Q(term)}&&!!${$(buttonId(id))}
     &&${graph}.dataset.focusId===${Q(before.focus)}`,'Wrong return context for '+mode+'/'+id);
   if(viaMap&&useList){
     await eventually(`document.activeElement.dataset.v4ListNode===${Q(id)}`,'Return did not focus list row '+id);
     assert.equal(await ev($('button#zoom-courses')+'.getAttribute("aria-expanded")'),'true');
   }else if(!viaMap){
     await eventually(`document.activeElement.dataset.v4SearchId===${Q(id)}`,'Return did not focus search row '+id);
   }else{
     await eventually(`document.activeElement?.dataset?.networkNode===${Q(id)}||document.activeElement?.id==='zoom-center'`,'Return did not focus map '+id);
   }
   // The saved position is checked against actual DOM positions after the
   // async view rebuild and focus operation, not only against stored JSON.
   await wait(120);
   const after=await capture(),afterScroll=await readScroll();
   if(!newSize){
     assert.deepEqual(after.camera,before.camera,'Same-size return changed camera');
     assertRestoredScroll(beforeScroll,afterScroll);
     const ui=await storedUI();
     assert.ok(Math.abs(ui.documentScroll-afterScroll.document)<=scrollTolerance,'Stored restored document position does not match live page');
     if(!viaMap&&Math.max(beforeScroll.document,beforeScroll.results?.top??0)>0)nonzeroSearchTrips++;
     if(viaMap&&useList&&Math.max(beforeScroll.document,beforeScroll.list?.top??0)>0)nonzeroListTrips++;
   }else{
     assert.notEqual(after.viewport.width,before.viewport.width,'Viewport change was not applied');
     const rect=await resizedFocusRect();
     assert.ok(rect.visibleWidth>=Math.min(20,rect.width)&&rect.visibleHeight>=Math.min(20,rect.height)&&rect.width>0&&rect.height>0,
       'Resized target is outside the usable viewport or covered by bottom navigation: '+JSON.stringify(rect));
     console.log('RESIZED_TARGET '+JSON.stringify(rect));
   }
   console.log('PASS round trip '+mode+' / '+id+' / '+(viaMap?(useList?'branch list':'map'):'direct')+(newSize?' / resize':''));
   console.log('RETURN_SCROLL '+JSON.stringify({mode,id,viaMap,useList,newSize,before:beforeScroll,after:afterScroll}));
 }

 await cdp('Runtime.enable');await cdp('Page.enable');await metrics(390,844);
 await open('faehigkeiten-baum.html?netz-v4=all');await ready('themes');
 for(const mode of ['themes','steps']){
   if(mode==='steps'){await click('[data-v4-mode=steps]');await ready(mode);}
   for(const term of ['abfahren','出发','Abfahrt finden','找出发车时间','Wann fährt der Zug in Bonn ab?','火车几点从波恩发车？']){
     const id=mode==='themes'?chapter:pilot;await search(term,id);
     const ids=await renderedResults();
     assert.equal(ids.filter(id=>bonn.includes(id)).length,1,mode+' '+term);
     assert.ok(ids.slice(0,5).includes(id),mode+' '+term);
     if(['abfahren','出发'].includes(term))assert.ok(ids.includes(verb));
     assert.equal(await ev('document.querySelectorAll("[data-v4-search-row=\\"'+id+'\\"] [data-v4-search-entrance]").length'),2);
   }
   console.log('PASS T06a and T16a browser search for '+mode);
   await runRoundTrip({mode,id:mode==='themes'?chapter:pilot,term:mode==='themes'?'出发':'Abfahrt finden',viaMap:false});
   await runRoundTrip({mode,id:mode==='themes'?chapter:pilot,term:'找出发车时间',viaMap:true,useList:true,newSize:mode==='steps'});
   await runRoundTrip({mode,id:verb,term:'abfahren',viaMap:false});
   await runRoundTrip({mode,id:verb,term:'出发',viaMap:true,useList:false});
 }

 assert.ok(nonzeroSearchTrips>0,'T06b never exercised nonzero actual search scroll');
 assert.ok(nonzeroListTrips>0,'T06b never exercised nonzero actual branch-list scroll');

 // T07: own frame/filter/query after a mode switch, then a removed leaf
 // with a valid remembered ancestor. No map target is invented.
 const sub='sub:reisen:train-timetable';
 await click('[data-v4-mode=themes]');await ready('themes');
 await search(sub,sub);await click(buttonId(sub));
 await eventually(`${graph}.dataset.focusId===${Q(sub)}`,'Travel theme did not open timetable context');
 await click('#cross-only');
 const travel=await capture();
 await click('[data-v4-mode=steps]');await ready('steps');await search('abfahren',pilot);
 await click('[data-v4-mode=themes]');await ready('themes');
 assert.equal(await ev(graph+'.dataset.focusId'),sub);
 assert.equal(await ev(queryField+'.value'),sub);
 assert.equal(await ev($('#cross-only')+'.checked'),true);
 assert.deepEqual((await capture()).camera,travel.camera);
 await ev(`(()=>{const s=${state},v=s.views.themes;v.history.push(v.frame);v.frame={...v.frame,focus:'removed-test-node'};sessionStorage.setItem(${Q(sessionKey)},JSON.stringify(s));})()`);
 await open('faehigkeiten-baum.html?netz-v4=all&netz-zurueck=1');await ready('themes');
 await eventually(`${graph}.dataset.focusId===${Q(sub)}&&!document.querySelector('[data-v2-return-notice]').hidden`,'Missing target did not fall back to previous valid ancestor');

 const blocker=await cdp('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(window,'sessionStorage',{get(){throw new DOMException('Test blocked session storage','SecurityError')}});"});
 await open('faehigkeiten-baum.html?netz-v4=all&netz-zurueck=1');await ready('themes');
 await eventually(`${graph}.dataset.focusId==='a1-root'&&!document.querySelector('[data-v2-return-notice]').hidden`,'Blocked storage: missing safe overview');
 await search(sub,sub);await click(buttonId(sub));await eventually(`${graph}.dataset.focusId===${Q(sub)}`,'Blocked storage: timetable missing');
 await click('[data-v4-mode=steps]');await ready('steps');await click('[data-v4-mode=themes]');await ready('themes');
 assert.equal(await ev(graph+'.dataset.focusId'),sub);
 await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier:blocker.identifier});
 console.log('PASS T07 view context, removed destination, and blocked session storage safe fallback');

 // A newer query must win even when the first query started index loading.
 await ev('void 0'); // no session read while the blocked test document is running
 delayDeep=true;await open('faehigkeiten-baum.html?netz-v4=pilot');await ready('themes');
 await setQuery('abfahren');await setQuery('zztest-no-pilot-result');
 await eventually('document.querySelector("#search-status").textContent.includes("Keine Treffer")','Newer empty query did not win');
 assert.deepEqual(await renderedResults(),[]);
 await wait(1000);assert.deepEqual(await renderedResults(),[]);
 console.log('PASS empty and delayed queries; no stale results after change');
 assert.deepEqual(exceptions.map(x=>x.text),[],'Uncaught browser exceptions');
}catch(error){console.error(error);process.exitCode=1;}
finally{
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();
 await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
