#!/usr/bin/env node
// P2-02 public full-V2 entry/navigation regression against the built course.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-public-routes.mjs /path/to/built-course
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

 const has=selector=>'!!'+$(selector);
 const urlState=()=>ev('(()=>{const u=new URL(location.href);return {path:u.pathname,hash:u.hash,params:Object.fromEntries(u.searchParams)};})()');
 const assertMap=async({hash='',gesture=null,group='v2-voll',scope='all',restore=false}={})=>{
   await eventually("location.pathname.endsWith('/faehigkeiten-baum.html')&&"+graph+".dataset.networkV4==="+Q(scope)+"&&!!"+graph+".dataset.focusId",'Map not mounted');
   const actual=await urlState();
   assert.equal(actual.hash,hash);
   assert.equal(actual.params['netz-v4'],scope);
   assert.equal(actual.params['netz-gruppen']??null,group);
   if(gesture)assert.equal(actual.params['netz-gesten'],gesture);
   assert.equal(actual.params['netz-zurueck']==='1',restore);
   if(group==='v2-voll')assert.equal(await ev('!!document.querySelector("[data-full-metadata-unavailable]")'),false,'full data unavailable');
 };
 const activate=async selector=>{await prepareDeparture(selector);await nativeClick(selector);};
 const assertHref=async (selector,{hash,gesture='b',group='v2-voll',restore=false}={})=>{
   await eventually(has(selector),'Missing real href '+selector);
   const href=new URL(await ev($(selector)+'.href'));
   assert.equal(href.searchParams.get('netz-v4'),'all');
   assert.equal(href.searchParams.get('netz-gruppen'),group);
   if(gesture)assert.equal(href.searchParams.get('netz-gesten'),gesture);
   assert.equal(href.searchParams.get('netz-zurueck')==='1',restore);
   if(hash!==undefined)assert.equal(href.hash,hash);
 };
 const ordinaryTask='#ueben/module-bestellen/bestellen-read';
 const entrySelector='#alle-kursinhalte a[href$="'+ordinaryTask+'"]';
 const headerSelector='.study-toolbar a[href$="#alle-kursinhalte"]';
 const topicSelector='.study-learning-context a[href$="#alle-kursinhalte/module-bestellen"]';
 const homeTile='.course-wide-tile[data-module-accent="lernnetz"]';
 const ability='bestellen-und-zutaten';
 const firstTask='[data-target-id="einkaufen-speisekarte"] a[href*="folge="]';

 await cdp('Runtime.enable');await cdp('Page.enable');await metrics(390,844);
 await open('#start');
 await assertHref(homeTile,{gesture:null,hash:''});
 await assertHref(nav,{gesture:null,hash:''});
 await activate(homeTile);
 await assertMap();
 await open('#start');await assertHref(nav,{gesture:null,hash:''});await activate(nav);await assertMap();
 await open('faehigkeiten-baum.html');await assertMap();
 console.log('PASS bare entry, public home tile and bottom navigation all mount full V2');

 // Open an actual catalogue entry from the map, not a synthetic task fixture.
 for(const variant of ['a','b']){
   await open('faehigkeiten-baum.html?netz-gesten='+variant+'#alle-kursinhalte/module-bestellen');
   await assertMap({hash:'#alle-kursinhalte/module-bestellen',gesture:variant});
   await eventually(has(entrySelector),'Exact catalogue entry not visible');
   const actualDeparture=new URL(await ev($(entrySelector)+'.href'));
   assert.equal(actualDeparture.searchParams.get('netz-ursprung'),'all');
   assert.equal(actualDeparture.searchParams.get('netz-gruppen'),'v2-voll');
   assert.equal(actualDeparture.searchParams.get('netz-gesten'),variant);
   await activate(entrySelector);
   await eventually("location.hash==="+Q(ordinaryTask)+"&&!!document.querySelector('[data-course-entry=\"bestellen-read\"]')",'Actual catalogue task not open');
   assert.equal((await urlState()).params['netz-gesten'],variant);
   await assertHref(headerSelector,{hash:'#alle-kursinhalte',gesture:variant});
   await assertHref(nav,{hash:'',gesture:variant,restore:true});
   await activate(headerSelector);
   await assertMap({hash:'#alle-kursinhalte',gesture:variant});
   await eventually("document.querySelector('#alle-kursinhalte').open",'Explicit catalogue was not opened');
   console.log('PASS actual catalogue task → explicit catalogue exact hash, A/B '+variant);
 }

 // Start a real tracked sequence, then take the markerless resume URL for the
 // canonical alias of its first step. The route is valid and opens the actual
 // ordinary catalogue task; do not write learner/exam state synthetically.
 await open('faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b#faehigkeiten/'+ability);
 await eventually("!!document.querySelector('.capability-detail [data-target-id=\"einkaufen-speisekarte\"]')",'Real ability unavailable');
 const startSelector='.capability-detail button';
 const startExpression='[...document.querySelectorAll('+Q(startSelector)+')].find(x=>x.firstChild?.textContent==="Übungsfolge starten")';
 await eventually(startExpression+'?.getClientRects().length','Start sequence absent');
 await ev(startExpression+'.click()');
 await eventually("location.hash==="+Q('#faehigkeiten/'+ability+'/folge')+"&&"+has(firstTask),'Real tracked sequence did not start');
 const markerless=new URL(await ev($(firstTask)+'.href'));
 assert.equal(markerless.searchParams.get('folge'),ability);
 assert.equal(markerless.searchParams.get('netz-gruppen'),'v2-voll');
 markerless.searchParams.delete('netz-ursprung');markerless.hash=ordinaryTask;
 await cdp('Page.navigate',{url:markerless.href});
 await eventually("location.hash==="+Q(ordinaryTask)+"&&document.querySelector('.study-sequence-position')?.textContent.startsWith('Schritt 1 von 3')",'Markerless real sequence did not open canonical task');
 const actualTask=await urlState();
 assert.equal(actualTask.params['folge'],ability);assert.equal(actualTask.params['netz-ursprung'],undefined);
 await assertHref(headerSelector,{hash:'#alle-kursinhalte',gesture:'b'});
 await assertHref(nav,{hash:'',gesture:'b'});
 const related='[...document.querySelectorAll(".study-learning-context summary")].find(x=>x.firstChild?.textContent==="Passende Fähigkeiten")';
 await eventually(related+'!==undefined','Related links not mounted');
 await ev(related+'.click()');
 await assertHref(topicSelector,{hash:'#alle-kursinhalte/module-bestellen',gesture:'b'});
 await activate(topicSelector);
 await assertMap({hash:'#alle-kursinhalte/module-bestellen',gesture:'b'});
 console.log('PASS markerless real tracked sequence topic navigation retains full B and exact route');

 // Explicit comparison remains old and legacy remains reachable.
 await open('faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b');await assertMap({gesture:'b'});
 await click('[data-v4-map-info] summary');
 const compare='[data-pilot-compare]';
 await assertHref(compare,{group:null,gesture:'b',hash:''});
 await activate(compare);await assertMap({group:null,gesture:'b'});
 await open('faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2&netz-gesten=a');await assertMap({group:'v2',gesture:'a'});
 await open('faehigkeiten-baum.html?netz-v4=legacy');
 await eventually("!!document.querySelector('.legend .key-verb-reference')",'Explicit legacy unavailable');
 console.log('PASS full comparison link, V2 pilot and legacy routes remain accessible');
 assert.deepEqual(exceptions.map(x=>x.text),[],'Uncaught browser exceptions');
}catch(error){console.error(error);process.exitCode=1;}
finally{
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();
 await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
