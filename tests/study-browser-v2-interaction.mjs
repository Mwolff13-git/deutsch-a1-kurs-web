#!/usr/bin/env node
// A06–A08 pilot interaction in real Chromium (CDP emulation, not device evidence).
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-interaction.mjs /path/to/built-course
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
 const camera=()=>ev(`JSON.parse(sessionStorage.getItem(${Q(sessionKey)})).views.themes.frame.camera`);
 const node=id=>'#graph [data-network-node='+JSON.stringify(id)+']';
 const key=async value=>{
   const code=value==='Escape'?'Escape':value===' '?'Space':value;
   const vk={Escape:27,Enter:13,Space:32,Tab:9}[code];
   await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:value,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
   await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:value,code,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
 };
 const diagnosis=()=>ev(`(()=>{
   const g=document.querySelector('#graph'),s=g?.querySelector(':scope > svg'),
     a=document.activeElement, r=s?.getBoundingClientRect();
   return {url:location.href,ready:document.readyState,focus:g?.dataset.focusId,
     mode:g?.dataset.viewMode,variant:g?.dataset.v2Interaction,group:g?.dataset.pilotGroup,
     page:g?.dataset.pilotPage,level:g?.dataset.level,
     active:a?.outerHTML.slice(0,160),view:[innerWidth,innerHeight],
     svg:r?[r.left,r.top,r.width,r.height]:null,
     state:JSON.parse(sessionStorage.getItem(${Q(sessionKey)})??'null')?.views?.themes?.frame,
     notice:document.querySelector('[data-v4-load]')?.textContent};
 })()`).catch(e=>({error:e.message}));
 const waitFocus=async id=>{
   try{return await eventually(`${focus}===${Q(id)}&&!${graph}.hasAttribute('data-v4-focus-transition')`,'Wrong map focus: '+id);}
   catch(error){console.error('FOCUS_DIAGNOSTIC '+JSON.stringify(await diagnosis()));throw error;}
 };
 const jump=async id=>{
   const found='#search-results [data-v4-search-id='+Q(id)+']';
   await ev(`${$('#search-input')}.value=${Q(id)}; ${$('#search-input')}.dispatchEvent(new Event('input',{bubbles:true}));`);
   await click(found);await waitFocus(id);
 };
 const scroll=async()=>{await ev(svg+'.scrollIntoView({block:"center",behavior:"instant"})');await wait(100);};
 const touch=(type,points=[])=>cdp('Input.dispatchTouchEvent',{type,touchPoints:points.map(({x,y},i)=>({x,y,id:i+1,radiusX:1,radiusY:1}))});
 const pinch=async(target,start,end,cancel=false)=>{
   const points=radius=>[-radius,radius].map(delta=>({x:target.x+(target.axis==='x'?delta:0),y:target.y+(target.axis==='y'?delta:0)}));
   await touch('touchStart',points(start));
   for(let i=1;i<=8;i++)await touch('touchMove',points(start+(end-start)*i/8));
   await touch(cancel?'touchCancel':'touchEnd');await wait(200);
 };
 const hitSpot=async(selector,radius=36)=>ev(`(()=>{
   const svg=${svg};
   for(const g of svg.querySelectorAll(${Q(selector)})){
     const r=g.querySelector('.v4-dot')?.getBoundingClientRect();if(!r)continue;
     const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
     if(![g,...g.children].includes(document.elementFromPoint(x,y)))continue;
     for(const axis of ['x','y']){
       if([-${radius},${radius}].every(d=>svg.contains(document.elementFromPoint(x+(axis==='x'?d:0),y+(axis==='y'?d:0)))))
         return {x,y,axis,id:g.dataset.networkNode};
     }
   }return null;
 })()`);
 const tap=async({x,y})=>{await touch('touchStart',[{x,y}]);await touch('touchEnd');};
 const tapControl=async selector=>{
   const point=await ev(`(()=>{
     const el=${$(selector)};if(!el?.getClientRects().length)return null;
     for(const block of ['center','start','end']){
       el.scrollIntoView({block,inline:'nearest',behavior:'instant'});
       const r=el.getBoundingClientRect();
       for(const yf of [.5,.25,.75]){
         const x=r.left+r.width/2,y=r.top+r.height*yf;
         if(el.contains(document.elementFromPoint(x,y)))return {x,y};
       }
     }
     return null;
   })()`);
   assert.ok(point,'No visible touch point for '+selector);
   await tap(point);
 };
 async function variant(name,width,height){
   // Leave the preceding view before resizing or clearing storage. Its
   // ResizeObserver/pageshow can otherwise save the old frame back into the
   // key after clear(), particularly when the same B URL is opened at 320px.
   await cdp('Page.navigate',{url:'about:blank'});
   await eventually("location.href==='about:blank'&&document.readyState==='complete'",'fresh blank document absent');
   await metrics(width,height);
   const clear=await cdp('Page.addScriptToEvaluateOnNewDocument',{
     source:'if(location.origin==='+Q(new URL(home).origin)+')sessionStorage.removeItem('+Q(sessionKey)+');'
   });
   try{
     await open('faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2&netz-gesten='+name);
     await waitFocus('a1-root');await eventually(graph+'.dataset.v2Interaction==='+Q(name),'wrong comparison mode');
   }finally{await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier:clear.identifier});}
   console.log('FRESH_VARIANT '+JSON.stringify(await diagnosis()));
 }
 await cdp('Runtime.enable');await cdp('Page.enable');
 await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 let exactId;
 for(const name of ['a','b']){
   await variant(name,390,844);
   await jump('t:person');
   await scroll();
   const selector=exactId?'[data-network-node='+Q(exactId)+']':'[data-v4-next-layer=package]';
   let target=await hitSpot(selector);
   assert.ok(target,'No genuine next-level node touch point in variant '+name);
   exactId=target.id;
   const before=await camera();
   await pinch(target,18,25);
   assert.equal(await ev(focus),'t:person','weak pinch opened an element');
   assert.ok((await camera()).z>before.z,'weak pinch did not alter optical magnification');
   await click('[data-v5-branch-fit]');
   await scroll();
   target=await hitSpot(selector);
   assert.ok(target,'Same touch target not available for the strong gesture '+exactId);
   await pinch(target,10,36,true);
   assert.equal(await ev(focus),'t:person','cancelled pinch changed level or ghost-tapped');
   await click('[data-v5-branch-fit]');
   await scroll();target=await hitSpot(selector);assert.ok(target,'Target lost after cancellation');
   await pinch(target,10,36);
   if(name==='a'){await waitFocus(exactId);}
   else{
     assert.equal(await ev(focus),'t:person','optical-only B jumped to another node');
     await click('[data-v5-branch-fit]');
     await scroll();target=await hitSpot(selector);
     assert.ok(target,'same B target no longer reachable by tap');
     await tap(target);await waitFocus(exactId);
   }
   await click('#zoom-in');await click('#zoom-out');
   assert.equal(await ev(focus),exactId,'minus changed semantic level');
   await click('[data-v2-map-back]');await waitFocus('t:person');
   console.log('PASS weak/strong/cancel/tap, explicit Back, same canonical target',name,exactId,390,844);
 }
 // Same visible toggle on the current branch: real touch, no reload,
 // no semantic or optical position change, stored preference, exact A/B behavior.
 await variant('a',390,844);await jump('t:person');
 const toggle='[data-v2-gesture-toggle]';
 assert.ok(await ev(`(()=>{const b=${$(toggle)},r=b.getBoundingClientRect();return r.width>=44&&r.height>=44&&b.getAttribute('aria-pressed')==='false';})()`),'A/B toggle target missing or under 44px');
 const beforeToggle=await camera(),beforeDoc=await ev('performance.timeOrigin');
 await tapControl(toggle);await eventually(graph+'.dataset.zoomGesture==="b"','A/B touch did not activate B');
 assert.equal(await ev(focus),'t:person');assert.deepEqual(await camera(),beforeToggle);
 assert.equal(await ev('performance.timeOrigin'),beforeDoc);
 assert.equal(await ev(`new URL(location.href).searchParams.get('netz-gesten')`),'b');
 assert.equal(await ev(`${$(toggle)}.getAttribute('aria-pressed')`),'true');
 assert.equal(await ev(`localStorage.getItem('a1-kurs-lernnetz-zoomart-v1')`),'b');
 await scroll();let switchTarget=await hitSpot('[data-v4-next-layer=package]');assert.ok(switchTarget);
 await pinch(switchTarget,10,36);assert.equal(await ev(focus),'t:person','B toggle did not keep zoom optical');
 await click('[data-v5-branch-fit]');await tapControl(toggle);
 await eventually(graph+'.dataset.zoomGesture==="a"','A/B touch did not activate A');
 await scroll();switchTarget=await hitSpot('[data-v4-next-layer=package]');assert.ok(switchTarget);
 await pinch(switchTarget,10,36);await waitFocus(switchTarget.id);
 await click('[data-v2-map-back]');await waitFocus('t:person');
 await tapControl(toggle);await eventually(graph+'.dataset.zoomGesture==="b"','B re-selection failed');
 await open('faehigkeiten-baum.html?netz-v4=all');await eventually(graph+'.dataset.zoomGesture==="b"','Preference did not survive navigation');
 assert.equal(await ev(graph+'.hasAttribute("data-v2-interaction")'),false,'Gesture preference activated semantic pilot');
 assert.equal(await ev(`${$(toggle)}.getAttribute('aria-pressed')`),'true');
 console.log('PASS permanent A/B touch toggle, exact camera and view preserved, A/B semantics, persistence, regular view isolation');
 await variant('b',320,568);
 await jump('t:person');await scroll();
 const landmark=await hitSpot('[data-v4-next-layer=package]',22);
 if(!landmark)console.error('PAN_TARGET_DIAGNOSTIC '+JSON.stringify(await diagnosis()));
 assert.ok(landmark,'No panning landmark in 320 CSS px viewport');
 await touch('touchStart',[landmark]);await touch('touchMove',[{x:landmark.x+19,y:landmark.y}]);await touch('touchEnd');
 assert.equal(await ev(focus),'t:person','one-finger drag opened a node');
 await click('#zoom-courses');
 await eventually("!!document.activeElement.closest('#zoom-course')",'list did not receive keyboard focus');
 await key('Escape');
 assert.equal(await ev('document.activeElement.id'),'zoom-courses');
 await eventually($( '#zoom-courses')+'.getAttribute("aria-expanded")==="false"','Escape did not close list');
 console.log('PASS panning and Escape to list trigger in 320×568');
 await click('[data-v2-map-back]');await waitFocus('a1-root');
 // T11 names the original Fahrplan und Zugpilot branch. Never substitute an
 // empty pilot group or set the input programmatically for this UI journey.
 const timetable='sub:reisen:train-timetable',opts=$('.graph-options'),filter=$('.v2-pilot-cross');
 await jump(timetable);
 assert.match(await ev("document.querySelector('#selection h2').textContent"),/Fahrplan und Zugpilot/);
 const visibleEdges=()=>ev(`[...document.querySelectorAll('#graph svg [data-edge-id]')].map(n=>n.dataset.edgeId).sort()`);
 const checkFilter=async(expectedFocus,mode)=>{
   const allBefore=await visibleEdges();
   assert.ok(allBefore.length,'Branch has no unfiltered lines: '+expectedFocus);
   await tapControl('.graph-options > summary');
   await eventually(opts+'.open','Options did not open by touch');
   await tapControl('#cross-only');
   await eventually(filter+'?.dataset.v2LineFilter!=="all"&&!'+filter+'.hidden','No visible cross-filter state after real checkbox tap');
   await tapControl('.graph-options > summary');
   await eventually('!'+opts+'.open','Options did not close');
   const filterState=await ev(`(()=>{
     const n=${filter},status=n.querySelector('[role=status]');
     return {focus:${focus},checked:${$('#cross-only')}.checked,mode:n.dataset.v2LineFilter,
       visible:!!n.getClientRects().length,copy:status.textContent,zh:status.querySelector('[lang=zh-Hans]')?.textContent,
       invalid:document.querySelectorAll('#graph svg [data-edge-id]:not(.is-cross),#graph svg .v5-view-link').length};
   })()`);
   assert.equal(filterState.focus,expectedFocus);assert.equal(filterState.checked,true);
   assert.equal(filterState.visible,true);assert.equal(filterState.invalid,0);
   assert.match(filterState.copy,/Filter: Nur Querlinien/);assert.match(filterState.zh??'',/只显示跨分支连线/);
   assert.equal(filterState.mode,mode);
   if(mode==='empty')assert.match(filterState.copy,/Keine Querlinie/);
   else assert.doesNotMatch(filterState.copy,/Keine Querlinie/);
   await tapControl('.v2-pilot-cross button');
   await eventually('!'+$('#cross-only')+'.checked&&'+filter+'.hidden','All-lines reset did not switch the filter off');
   assert.equal(await ev(focus),expectedFocus);
   assert.deepEqual(await visibleEdges(),allBefore,'Reset did not restore the same lines at the same node');
   assert.equal(await ev(opts+'.open'),false,'Reset reopened the options');
 };
 await checkFilter(timetable,'empty');
 console.log('PASS T11 exact timetable branch, options closed, bilingual empty hint and all lines restored at same node');
 await click('#zoom-reset');await waitFocus('a1-root');
 await click('[data-v4-mode="steps"]');
 await eventually(graph+'.dataset.viewMode==="steps"&&'+focus+'==="a1-root"','No learning-step overview for nonempty filter regression');
 await checkFilter('a1-root','cross');
 console.log('PASS persistent bilingual filter and reset with visible cross lines, options closed');
 await click('[data-v4-mode="themes"]');
 await eventually(graph+'.dataset.viewMode==="themes"&&'+focus+'==="a1-root"','No themes overview after filter regression');
 // Measure actual SVG text, hit areas and ordered accessible controls. Short
 // landscape frames/large fonts may fall back; none may silently discard IDs.
 await click('[data-pilot-entry="treffen"]');
 await eventually(graph+'.dataset.pilotBranch==="treffen"','meeting pilot not mounted');
 const pilotGroups=await ev("[...document.querySelectorAll('[data-pilot-pick-group]')].map(x=>x.dataset.pilotPickGroup)");
 assert.equal(pilotGroups.length,6);
 const selectGroup=async name=>{
   await click('[data-pilot-pick-group='+Q(name)+']');
   await eventually(graph+'.dataset.pilotGroup==='+Q(name),'Wrong pilot group '+name);
 };
 await selectGroup('Z');
 const ensureList=async()=>{
   if(!await ev(`${$('#zoom-courses')}.getAttribute("aria-expanded")==="true"`))await click('#zoom-courses');
 };
 await ensureList();
 const geometry=()=>ev(`(()=>{
   const s=${svg},r=s.getBoundingClientRect();
   const box=element=>{const b=element.getBoundingClientRect();return [b.left-r.left,b.top-r.top,b.width,b.height]};
   const svgRows=[...s.querySelectorAll('[data-pilot-id]')];
   return {canvas:[r.width,r.height],fallback:!document.querySelector('.v2-pilot-space').hidden,
     map:svgRows.map(g=>g.dataset.pilotId),
     list:[...document.querySelectorAll('#zoom-course [data-pilot-id]')].map(g=>({
       id:g.dataset.pilotId,clicks:[...g.querySelectorAll('button,a')].map(box),zh:!!g.querySelector('[lang=zh-Hans]')
     })),
     hits:svgRows.filter(g=>g.hasAttribute('data-v2-pilot-hit')).map(g=>({
       id:g.dataset.pilotId,hit:box(g.firstElementChild),
       text:[...g.querySelectorAll('text.v2-pilot-label')].map(t=>[box(t),t.lang||t.getAttribute('lang'),getComputedStyle(t).fontSize,t.textContent])
     }))};
 })()`);
 const matrix=[[320,568],[360,800],[390,844],[430,932],[768,1024],[844,390],[1440,900],[390,844,'20px'],[390,405]];
 async function viewportMatrix(branch,group,expected){
   const expectedCount=expected.length;
   const canonicalFocus=await ev(focus);
   const selected=await ev(`(()=>{
     const b=document.querySelector('#zoom-course [data-pilot-id] [data-v4-list-node]');
     b.focus({preventScroll:true});return b.dataset.v4ListNode;
   })()`);
   for(const [w,h,font] of matrix){
   await ev('document.documentElement.style.fontSize='+Q(font??''));
   await metrics(w,h);await wait(250);
   const g=await geometry();
   assert.equal(g.list.length,expectedCount,'Lost a canonical target in the list '+w+'×'+h);
   assert.deepEqual(g.list.map(row=>row.id),expected,'List replaced or reordered canonical IDs');
   assert.equal(new Set(g.list.map(row=>row.id)).size,expectedCount);
   assert.equal(await ev(focus),canonicalFocus,'Viewport resize changed canonical focus');
   assert.equal(await ev(graph+'.dataset.pilotBranch'),branch);
   assert.equal(await ev(graph+'.dataset.pilotGroup'),group);
   assert.equal(await ev(graph+'.dataset.pilotPage'),'0');
   assert.equal(await ev("document.activeElement.dataset.v4ListNode"),selected,'Viewport resize lost keyboard focus');
   for(const row of g.list){
     assert.equal(row.zh,true,'Missing list translation '+row.id);
     assert.ok(row.clicks.length===2&&row.clicks.every(([, ,width,height])=>width>=43.95&&height>=43.95),'List action smaller than 44px '+JSON.stringify(row));
   }
   if(g.fallback){
     assert.ok(await ev("!!document.querySelector('.v2-pilot-space button').getClientRects().length"),'No reachable fallback action');
   }else{
     assert.deepEqual(g.map,g.list.map(r=>r.id),'Map and list lost a shared ID or ordering');
     assert.equal(g.hits.length,expectedCount,'Grid dropped a touch target: '+JSON.stringify(g));
     for(const [i,{id,hit,text}] of g.hits.entries()){
       const [x,y,width,height]=hit;
       assert.ok(width>=43.95&&height>=43.95&&x>=-.1&&y>=-.1&&x+width<=g.canvas[0]+.1&&y+height<=g.canvas[1]+.1,
         'Clipped/undersized touch target '+JSON.stringify({id,hit,canvas:g.canvas}));
       assert.ok(text.some(([,lang])=>lang==='zh-Hans')&&text.some(([,lang])=>lang!=='zh-Hans'),'Unlabelled 44px target '+JSON.stringify({id,text}));
       assert.ok(text.every(([[tx,ty,tw,th],lang,size,copy])=>parseFloat(size)>=(lang==='zh-Hans'?13:15)&&!copy.endsWith('…')&&tx>=-.1&&ty>=-.1&&tx+tw<=g.canvas[0]+.1&&ty+th<=g.canvas[1]+.1),
         'Title clipped or below intended font size '+JSON.stringify({id,text,canvas:g.canvas}));
       for(const {hit:[ox,oy,ow,oh]} of g.hits.slice(i+1))
         assert.ok(x+width<=ox+.1||ox+ow<=x+.1||y+height<=oy+.1||oy+oh<=y+.1,'Touch rectangles overlap');
     }
   }
   if(w===390&&h===844&&!font)assert.equal(g.fallback,false,'The primary Android-sized view needs the map grid');
   const uncovered=await ev(`(()=>{
     const root=document.querySelector('#zoom-course');
     const oldY=window.scrollY,oldListY=root.scrollTop;
     const controls=[...root.querySelectorAll('[data-pilot-id] button,[data-pilot-id] a')];
     if(!document.querySelector('.v2-pilot-space').hidden)controls.push(document.querySelector('.v2-pilot-space button'));
     const misses=[];
     for(const el of controls){
       let hit=false;const attempts=[];
       for(const block of ['center','start','end']){
         el.scrollIntoView({block,inline:'nearest',behavior:'instant'});
         const r=el.getBoundingClientRect(),nav=document.querySelector('[data-course-nav]:not([hidden])')?.getBoundingClientRect();
         const x1=Math.max(0,r.left),x2=Math.min(innerWidth,r.right),
           y1=Math.max(0,r.top),y2=Math.min(innerHeight,r.bottom);
         if(x2>x1&&y2>y1)for(const xf of [.2,.5,.8])for(const yf of [.2,.5,.8]){
           const x=x1+(x2-x1)*xf,y=y1+(y2-y1)*yf,top=document.elementFromPoint(x,y);
           if(el.contains(top))hit=true;
         }
         if(hit)break;
         attempts.push({block,rect:[r.left,r.top,r.width,r.height],nav:nav?[nav.left,nav.top,nav.width,nav.height]:null});
       }
       if(!hit)misses.push({text:el.textContent,tag:el.tagName,id:el.closest('[data-pilot-id]')?.dataset.pilotId,attempts});
     }
     root.scrollTop=oldListY;window.scrollTo({top:oldY,behavior:'instant'});
     return {count:controls.length,misses};
   })()`);
   assert.equal(uncovered.misses.length,0,'List control cannot be reached by genuine scrolling: '+JSON.stringify({branch,w,h,uncovered}));
   console.log('GEOMETRY '+JSON.stringify({branch,group,width:w,height:h,font:font??'default',uncovered,...g}));
   }
 }
 const {pilotDisplayMetadata}=await import('../modules/study/network-v2-pilot-metadata.js');
 const pageIds=(branch,group)=>pilotDisplayMetadata[branch].gruppen.find(g=>g.id===group).eintraege.slice(0,6).map(row=>row.id);
 await viewportMatrix('treffen','Z',pageIds('treffen','Z'));
 await ev("document.documentElement.style.fontSize=''");
 await metrics(390,844);await wait(250);
 await click('[data-pilot-list-next]');
 await eventually(graph+'.dataset.pilotPage==="1"','Inline list pagination did not move the map page');
 assert.equal(await ev("document.activeElement.matches('[data-pilot-list-page]')"),true);
 await click('[data-pilot-group-parent]');
 let sawEmpty=false;
 for(const group of pilotGroups){
   await selectGroup(group);
   await ev(`${$('#cross-only')}.checked=true;${$('#cross-only')}.dispatchEvent(new Event('change',{bubbles:true}));`);
   await wait(100);
   if(await ev("document.querySelector('.v2-pilot-cross').dataset.v2LineFilter==='empty'")){
     await click('.v2-pilot-cross button');
     assert.equal(await ev($('#cross-only')+'.checked'),false);
     assert.equal(await ev(graph+'.dataset.pilotGroup'),group);
     sawEmpty=true;break;
   }
   await click('[data-pilot-group-parent]');
 }
 assert.equal(sawEmpty,true,'No real empty cross-filter state checked');
 console.log('PASS meeting pilot bilingual 44px viewport ladder, parallel pagination and empty filter recovery');
 await click('[data-v4-mode="steps"]');
 await eventually(graph+'.dataset.viewMode==="steps"','Cannot switch to learning-step view');
 await click('#zoom-reset');await waitFocus('a1-root');
 await click('[data-pilot-entry="lesen"]');
 await eventually(graph+'.dataset.pilotBranch==="lesen"','reading pilot not mounted');
 await selectGroup('zugfahrt');await ensureList();
 await viewportMatrix('lesen','zugfahrt',pageIds('lesen','zugfahrt'));
 console.log('PASS reading pilot bilingual 44px viewport ladder; canonical IDs, focus, page and accessible scroll path preserved');
 assert.equal(exceptions.length,0,JSON.stringify(exceptions.map(e=>e.exception?.description??e.text)));
}finally{
 ws?.close();child?.kill();await new Promise(r=>server.close(r));
 await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});
}
