#!/usr/bin/env node
// T12a/T15a: every real direct pilot target, actual Chromium emulated viewports.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-pilot-geometry-all.mjs /path/to/built-course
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
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-alle-geometrie-'));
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
 const graph=$('#graph'),svg=$('#graph > svg');
 const {pilotDisplayMetadata}=await import('../modules/study/network-v2-pilot-metadata.js');
 const loaded=(branch,group='',page=0)=>eventually(
   `${graph}?.dataset.pilotBranch===${Q(branch)}&&${graph}.dataset.pilotGroup===${Q(group)}&&Number(${graph}.dataset.pilotPage)===${page}`,
   'Wrong pilot page '+branch+'/'+group+'/'+page);
 const ensureList=async()=>{
   if(!await ev(`${$('#zoom-courses')}.getAttribute("aria-expanded")==="true"`))await click('#zoom-courses');
 };
 const layoutReady=()=>ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
 const viewport=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true,
   screenOrientation:{type:width>height?'landscapePrimary':'portraitPrimary',angle:width>height?90:0}});
 const fresh=async(width,height,font)=>{
   await cdp('Page.navigate',{url:'about:blank'});
   await eventually("location.href==='about:blank'",'Previous document not released');
   await viewport(width,height);
   const clear=await cdp('Page.addScriptToEvaluateOnNewDocument',{source:'if(location.origin==='+Q(new URL(home).origin)+')sessionStorage.clear();'});
   try{await open('faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2&netz-gesten=b');
     await eventually(graph+'?.dataset.focusId==="a1-root"','Fresh map unavailable');}
   finally{await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier:clear.identifier});}
   await ev('document.documentElement.style.fontSize='+Q(font??''));
   await layoutReady();
 };
 const geometry=()=>ev(`(()=>{
   const s=${svg},r=s.getBoundingClientRect(),list=document.querySelector('#zoom-course'),hint=document.querySelector('.v2-pilot-space');
   const box=element=>{const b=element.getBoundingClientRect();return [b.left-r.left,b.top-r.top,b.width,b.height]};
   const map=[...s.querySelectorAll('[data-pilot-id]')];
   const rows=[...list.querySelectorAll('[data-pilot-id]')].map(row=>({id:row.dataset.pilotId,
     controls:[...row.querySelectorAll('button,a')].map(el=>({box:box(el),copy:el.textContent,zh:!!el.querySelector('[lang=zh-Hans]')})),
     zh:!!row.querySelector('[lang=zh-Hans]')}));
   return {canvas:[r.width,r.height],viewport:[innerWidth,innerHeight,visualViewport?.width,visualViewport?.height],
     orientation:screen.orientation?.type,fallback:!hint.hidden,
     fallbackLabel:hint.querySelector('button').textContent, fallbackZh:!!hint.querySelector('button [lang=zh-Hans]'),
     focus:${graph}.dataset.focusId,group:${graph}.dataset.pilotGroup,page:Number(${graph}.dataset.pilotPage),
     branch:${graph}.dataset.pilotBranch,map:map.map(g=>g.dataset.pilotId),rows,
     hits:map.filter(g=>g.hasAttribute('data-v2-pilot-hit')).map(g=>({
       id:g.dataset.pilotId,hit:box(g.firstElementChild),
       text:[...g.querySelectorAll('text.v2-pilot-label')].map(t=>({rect:box(t),lang:t.getAttribute('lang'),size:parseFloat(getComputedStyle(t).fontSize),copy:t.textContent}))
     }))};
 })()`);
 // Actual scrolling + rendered hit points, not a synthetic click and not
 // just the existence of a hidden control. List and map are tested separately.
 const hitProbe=includeMap=>ev(`(()=>{
   const root=document.querySelector('#zoom-course'),oldY=window.scrollY,oldListY=root.scrollTop;
   const controls=[...root.querySelectorAll('[data-pilot-id] button,[data-pilot-id] a')];
   if(!document.querySelector('.v2-pilot-space').hidden)controls.push(document.querySelector('.v2-pilot-space button'));
   for(const el of root.querySelectorAll('[data-pilot-list-prev]:not([disabled]),[data-pilot-list-next]:not([disabled])'))controls.push(el);
   if(${includeMap})controls.push(...document.querySelectorAll('#graph > svg [data-pilot-id][data-v2-pilot-hit]'));
   const misses=[];
   for(const el of controls){
     const map=el.namespaceURI==='http://www.w3.org/2000/svg',target=map?el.firstElementChild:el;
     const needed=map?2:1;
     let best=0;const attempts=[];
     for(const block of ['center','start','end']){
       target.scrollIntoView({block,inline:'nearest',behavior:'instant'});
       const r=target.getBoundingClientRect(),n=document.querySelector('[data-course-nav]:not([hidden])')?.getBoundingClientRect();
       let good=0;
       // Include both the centre and peripheral points of real 44px targets.
       for(const [xf,yf] of [[.5,.5],[.15,.15],[.85,.85],[.15,.85],[.85,.15]]){
         const x=r.left+r.width*xf,y=r.top+r.height*yf;
         if(el.contains(document.elementFromPoint(x,y)))good++;
       }
       best=Math.max(best,good);
       if(best>=needed)break;
       attempts.push({block,good,rect:[r.left,r.top,r.width,r.height],nav:n?[n.left,n.top,n.width,n.height]:null});
     }
     if(best<needed)misses.push({id:el.closest('[data-pilot-id]')?.dataset.pilotId??el.dataset.pilotListNext??el.dataset.pilotListPrev,
       tag:el.localName,copy:el.textContent.slice(0,120),map,attempts});
   }
   root.scrollTop=oldListY;window.scrollTo({top:oldY,behavior:'instant'});
   return {count:controls.length,misses};
 })()`);
 const inside=([x,y,w,h],[W,H])=>x>=-.1&&y>=-.1&&x+w<=W+.1&&y+h<=H+.1;
 const overlap=([x,y,w,h],[X,Y,W,H])=>Math.min(x+w,X+W)-Math.max(x,X)>.1&&Math.min(y+h,Y+H)-Math.max(y,Y)>.1;
 const normalize=s=>s.replace(/\s+/g,' ').trim();
 let currentCase=null;
 async function verifyPage(branch,group,page,expected,{probe=true}={}){
   currentCase={branch,group,page,expected:expected.map(r=>r.id)};
   await loaded(branch,group,page);await ensureList();await layoutReady();
   const g=await geometry(),ids=expected.map(r=>r.id);
   assert.deepEqual(g.rows.map(r=>r.id),ids,'List membership/order differs from reviewed page');
   assert.equal(new Set(g.map).size,g.map.length,'Map duplicate ID');
   assert.ok(g.map.every(id=>ids.includes(id)),'Map painted a foreign pilot ID');
   for(const row of g.rows){
     assert.equal(row.zh,true,'Missing list Chinese translation '+row.id);
     assert.ok(row.controls.length===2&&row.controls.every(c=>c.copy.trim()&&c.zh&&c.box[2]>=43.95&&c.box[3]>=43.95),
       'Missing or undersized exact list controls '+JSON.stringify(row));
   }
   if(g.fallback){
     assert.ok(g.fallbackLabel.includes('Liste')&&g.fallbackZh,'Explicit bilingual fallback label missing');
   }else{
     assert.deepEqual(g.map,ids,'Grid changed exact ordered membership');
     assert.deepEqual(g.hits.map(row=>row.id),ids,'Grid dropped a 44px target');
     for(const [i,row] of g.hits.entries()){
       const {id,hit,text}=row;
       assert.ok(hit[2]>=43.95&&hit[3]>=43.95&&inside(hit,g.canvas),'Undersized/clipped target '+JSON.stringify({id,hit,canvas:g.canvas}));
       const de=normalize(text.filter(t=>t.lang!=='zh-Hans').map(t=>t.copy).join(' '));
       const zh=text.filter(t=>t.lang==='zh-Hans').map(t=>t.copy).join('').replace(/\s+/g,'');
       assert.equal(de,normalize(expected[i].titel.de),'German map title abbreviated '+id);
       assert.equal(zh,expected[i].titel.zh.replace(/\s+/g,''),'Chinese map title abbreviated '+id);
       assert.ok(text.every(t=>t.size>=(t.lang==='zh-Hans'?13:15)&&inside(t.rect,g.canvas)),
         'Label clipped or undersized '+JSON.stringify(row));
       for(const other of g.hits.slice(i+1)){
         assert.equal(overlap(hit,other.hit),false,'Overlapping targets '+id+'/'+other.id);
         assert.ok(text.every(t=>other.text.every(o=>!overlap(t.rect,o.rect))),'Overlapping title pixels '+id+'/'+other.id);
       }
     }
   }
   const access=probe?await hitProbe(!g.fallback):{count:0,misses:[]};
   assert.deepEqual(access.misses,[],'Control unreachable by scrolling/hit testing '+JSON.stringify(access.misses));
   return {rows:g.rows.length,grid:g.fallback?0:g.hits.length,fallback:g.fallback?g.rows.length:0,
     controls:access.count,canvas:g.canvas,viewport:g.viewport};
 }
 await cdp('Page.enable');await cdp('Runtime.enable');
 try{
   const screens=[[320,568,''],[390,844,''],[320,568,'20px'],[390,844,'20px']];
   for(const [width,height,font] of screens){
     await fresh(width,height,font);
     for(const branch of ['treffen','lesen']){
       if(branch==='lesen'){
         await click('[data-v4-mode="steps"]');
         await eventually(graph+'.dataset.viewMode==="steps"','Reading mode not mounted');
         await click('#zoom-reset');await eventually(graph+'.dataset.focusId==="a1-root"','Reading root absent');
       }
       await click('[data-pilot-entry='+Q(branch)+']');await loaded(branch);
       const summary={width,height,font:font||'default',branch,groups:0,pages:0,rows:0,grid:0,fallback:0,controls:0};
       for(const group of pilotDisplayMetadata[branch].gruppen){
         await click('[data-pilot-pick-group='+Q(group.id)+']');summary.groups++;
         for(let page=0;page<Math.ceil(group.eintraege.length/6);page++){
           const targets=group.eintraege.slice(page*6,page*6+6);
           const result=await verifyPage(branch,group.id,page,targets);
           summary.pages++;for(const key of ['rows','grid','fallback','controls'])summary[key]+=result[key];
           if(page+1<Math.ceil(group.eintraege.length/6))await click('[data-pilot-page-next]');
         }
         await click('[data-pilot-group-parent]');await loaded(branch);
       }
       assert.equal(summary.groups,6);assert.equal(summary.rows,branch==='lesen'?23:109);
       assert.equal(summary.grid+summary.fallback,summary.rows);
       console.log('ALL_PAGES '+JSON.stringify(summary));
     }
   }
   // Actual orientation events + search focus across a reduced visual
   // viewport. This emulates keyboard occlusion, not a physical keyboard.
   await fresh(390,844,'');
   await click('[data-pilot-entry="treffen"]');await loaded('treffen');
   await click('[data-pilot-pick-group="Z"]');await loaded('treffen','Z');await ensureList();
   await click('[data-pilot-list-next]');await loaded('treffen','Z',1);
   const rows=pilotDisplayMetadata.treffen.gruppen.find(g=>g.id==='Z').eintraege.slice(6,12);
   const selected=await ev(graph+'.dataset.focusId');
   const portrait=await verifyPage('treffen','Z',1,rows);
   await viewport(844,390);await layoutReady();
   const landscape=await verifyPage('treffen','Z',1,rows);
   assert.ok(landscape.viewport[0]>landscape.viewport[1]);
   await viewport(390,844);await layoutReady();await verifyPage('treffen','Z',1,rows);
   await ev(`${$('#search-input')}.scrollIntoView({block:'center',behavior:'instant'});${$('#search-input')}.focus({preventScroll:true})`);
   const searchValue=await ev($('#search-input')+'.value');
   await viewport(390,405);await layoutReady();
   const occluded=await verifyPage('treffen','Z',1,rows);
   assert.ok(occluded.viewport[3]<portrait.viewport[3],'Emulated visual viewport did not shrink');
   assert.equal(await ev("document.activeElement.id"),'search-input');
   assert.equal(await ev($('#search-input')+'.value'),searchValue);
   assert.equal(await ev(graph+'.dataset.focusId'),selected);
   await viewport(390,844);await layoutReady();await verifyPage('treffen','Z',1,rows);
   console.log('ORIENTATION_KEYBOARD_EMULATION '+JSON.stringify({portrait,landscape,occluded,focus:'search-input',physicalKeyboard:false}));
   // There is no app-specific fullscreen control. Request the platform
   // Fullscreen API with the trusted CDP evaluation user gesture. Report
   // genuine platform refusal separately, without pretending it passed.
   const fullscreen=await ev(`(async()=>{
     if(!document.fullscreenEnabled||!document.documentElement.requestFullscreen)return {available:false,reason:'Fullscreen API disabled'};
     try{await document.documentElement.requestFullscreen();return {available:!!document.fullscreenElement};}
     catch(e){return {available:false,reason:e.name+': '+e.message};}
   })()`);
   if(fullscreen.available){
     await layoutReady();
     assert.equal(await ev('document.fullscreenElement===document.documentElement'),true);
     const within=await verifyPage('treffen','Z',1,rows);
     assert.equal(await ev(graph+'.dataset.focusId'),selected);
     const breadcrumb=await ev("document.querySelector('[data-v4-trail]').textContent");
     assert.ok(breadcrumb.includes('A1'),'Fullscreen breadcrumb lost');
     await ev('document.exitFullscreen()');await eventually('!document.fullscreenElement','Fullscreen exit pending');
     await layoutReady();await verifyPage('treffen','Z',1,rows);assert.equal(await ev(graph+'.dataset.focusId'),selected);
     console.log('FULLSCREEN_API '+JSON.stringify({available:true,within,breadcrumb,physicalDevice:false}));
   }else console.log('FULLSCREEN_API_LIMITATION '+JSON.stringify(fullscreen));
 }catch(error){
   console.error('GEOMETRY_FAILURE '+JSON.stringify({currentCase,observed:await geometry().catch(e=>({error:e.message}))}));
   throw error;
 }
 assert.equal(exceptions.length,0,JSON.stringify(exceptions.map(e=>e.exception?.description??e.text)));
}finally{
 ws?.close();child?.kill();await new Promise(r=>server.close(r));await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});
}
