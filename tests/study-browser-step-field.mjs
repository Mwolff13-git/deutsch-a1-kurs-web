#!/usr/bin/env node
// Full-preview field zoom and contraction buffer using real browser touch input.
// EDGE_PATH=/path/to/chrome node tests/study-browser-step-field.mjs /path/to/built-course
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
const sessionKey='a1-kurs-lernnetz-v4:all-v2-full';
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
   await cdp('Page.navigate',{url:'about:blank'});
   await eventually("location.href==='about:blank'&&document.readyState==='complete'",'fresh blank document absent');
   await metrics(width,height);
   const clear=await cdp('Page.addScriptToEvaluateOnNewDocument',{
     source:'if(location.origin==='+Q(new URL(home).origin)+')sessionStorage.removeItem('+Q(sessionKey)+');'
   });
   try{
     await open('faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten='+variant);
     await eventually(`${focus}==='a1-root'&&${graph}.dataset.zoomGesture===${Q(variant)}`,'full V2 overview absent');
   }finally{await cdp('Page.removeScriptToEvaluateOnNewDocument',{identifier:clear.identifier});}
   await click('[data-v4-mode=steps]');
   await eventually(`${mode}==='steps'&&${level}==='1'&&${svg}.querySelectorAll('[data-v4-stage-band]').length===5`,'steps overview not ready');
   await settle();
 }
 async function checkTracks(){
   await eventually(`${svg}.querySelectorAll('.step-track-caption').length===28`,'missing two direct captions for each of the 14 groups');
   assert.equal(await ev(`${svg}.querySelectorAll('[data-step-lane-head]').length`),0,'duplicate over-the-map column headings remained');
   assert.equal(await ev(`${svg}.querySelectorAll('[data-step-track-line]').length`),5);
   assert.equal(await ev(`${svg}.querySelectorAll('[data-step-group-node] .step-track-icon').length`),14);
   assert.equal(await ev(`${svg}.querySelectorAll('[data-step-group-node] .step-track-ring-base').length`),14);
   const issues=await ev(`(()=>{
     const view=${svg},bounds=view.getBoundingClientRect(),all=[...view.querySelectorAll('.step-track-caption')];
     const boxes=all.map(label=>[label,label.getBoundingClientRect()]);
     const pairs=boxes.flatMap(([n,a],i)=>boxes.slice(i+1).flatMap(([m,b])=>
       n.closest('[data-step-group-node]')!==m.closest('[data-step-group-node]')&&
       a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom?[n.textContent+' / '+m.textContent]:[]));
     return pairs.concat(boxes.flatMap(([n,a])=>{
       const g=n.closest('[data-step-group-node]');
       const dot=g.querySelector('.v4-dot').getBoundingClientRect();
       return a.left<bounds.left+1||a.right>bounds.right-1||a.top<bounds.top||a.bottom>dot.top+1?[g.dataset.stepGroupNode+': '+n.textContent]:[];
     }));
   })()`);
   assert.deepEqual(issues,[],'direct headings overlap, drift or clip');
   assert.ok(await ev(`![...${svg}.querySelectorAll('[data-step-bundle-count]')].some(e=>e.hasAttribute('marker-end')||e.hasAttribute('marker-start'))`),'aggregate relation invented a direction');
   await click('[data-step-track-toggle="grammar"]');
   await eventually(`${graph}.dataset.stepTrackFocus==='grammar'`,'track did not focus');
   assert.equal(await ev(`${$('[data-step-track-toggle="grammar"]')}.getAttribute('aria-pressed')`),'true');
   assert.ok(await ev(`[...${svg}.querySelectorAll('[data-step-group-node]')].every(n=>n.dataset.stepTrackDim===String(n.dataset.stepLane!=='grammar'))`),'track focus removed or mis-dimmed a group');
   await ev(`${$('[data-step-track-toggle="grammar"]')}.focus()`);
   await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await eventually(`!${graph}.dataset.stepTrackFocus`,'Escape did not reset track focus');
   assert.equal(await ev(`${$('[data-step-track-toggle="grammar"]')}.getAttribute('aria-pressed')`),'false');
   assert.equal(await ev(`[...document.querySelectorAll('[data-step-track-legend] span[lang="zh-Hans"]')].filter(el=>/[\u4e00-\u9fff]/.test(el.textContent)).length`),3,'bilingual progress key incomplete');
 }
 async function checkFixtureProgress(){
   const seeded=await ev(`(async()=>{
     const manifest=await fetch('./lernnetz-release.json').then(r=>r.json());
     const {createLearningProgress}=await import('./_lernnetz/'+manifest.version+'/modules/study/learning-progress-v2.js');
     const progress=createLearningProgress();
     const ids=['module-kennenlernen/kennenlernen-word-1','module-kennenlernen/kennenlernen-word-2','lernweg-tag-02/d02-m01-l04-read-wort1','lernweg-tag-03/d03-redaktion-01-b'];
     const ok=ids.every(id=>progress.record(id,'learned').ok);
     window.dispatchEvent(new PageTransitionEvent('pageshow'));
     return ok;
   })()`);
   assert.ok(seeded,'synthetic progress could not be recorded');
   await eventually(`${$('[data-step-group-node="sgrp:1:words"]')}?.dataset.stepTrackCompletion==='4/8'`,'ring did not reflect canonical progress');
   assert.ok(await ev(`!!${$('[data-step-group-node="sgrp:1:words"] .step-track-ring')}`));
 }
 await cdp('Runtime.enable');await cdp('Page.enable');
 await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
 for(const [width,height] of [[320,640],[390,844]])for(const variant of ['a','b']){
   try{
     await load(width,height,variant);
     const initial=await bandInfo(),originalGroups=await groups(),stage=2;
     assert.equal(originalGroups.length,14);
     await checkTracks();
     await click('#zoom-courses');
     const originalList=await list();assert.ok(originalList.length>100,'full list not accessible');
     await click('#zoom-courses');
     // P2-01: an actual first weak pinch on the second-row competency
     // must not reflow that precise marker outside the clipped field.
     const readingId='sgrp:3:reading';
     const readingVisible=`(()=>{
       const s=${svg},g=s.querySelector('[data-step-group-node="${readingId}"]');
       const band=s.querySelector('[data-v4-stage-band="3"]');
       if(!g||!band)return false;
       const r=g.querySelector('.v4-dot').getBoundingClientRect(), b=band.getBoundingClientRect();
       return r.left>=b.left+5&&r.right<=b.right-5&&r.top>=b.top+21&&r.bottom<=b.bottom-5&&
         !!g.querySelector('.v4-label[lang="zh-Hans"]');
     })()`;
     await pinch(await hitGroup(readingId,26),25,26);
     await eventually(`${selectedStage}==='3'&&${level}==='1'&&${readingVisible}`,'targeted first weak pinch lost Lesen marker or title');
     const weakField=(await saved()).frame;
     await click('[data-v5-pan="down"]');
     await eventually(`JSON.parse(sessionStorage.getItem(${Q(sessionKey)})).views.steps.frame.stepField.panY>${weakField.stepField.panY}`,'field down direction did not pan');
     assert.deepEqual((await saved()).frame.camera,weakField.camera,'direction button moved global camera instead of stage field');
     const readingFamily='[data-step-family][data-step-family-parent="sgrp:3:reading"]';
     await eventually(`!!${$(readingFamily)}`,'first local down pan did not expose reading family');
     const downField=(await saved()).frame;
     await ev($(readingFamily)+'.focus()');
     await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});
     await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});
     await eventually(`JSON.parse(sessionStorage.getItem(${Q(sessionKey)})).views.steps.frame.stepField.panY<${downField.stepField.panY}`,'keyboard up direction did not pan the field');
     assert.deepEqual((await saved()).frame.camera,weakField.camera);
     await click('[data-v2-map-back]');
     await eventually(`!${selectedStage}`,'Back after field panning did not restore overview');
     await pinch(await hitGroup(readingId,26),25,26);
     await eventually(readingVisible,'second targeted opening lost Lesen');
     for(let i=0;i<3;i++){
       await click('#zoom-in');await settle();
       assert.ok(await ev(`!!${svg}.querySelector('[data-step-group-node="${readingId}"],${readingFamily}')`),
         'repeated centered plus hid the reading group and every family marker');
     }
     assert.equal(await ev(level),'1','optical plus changed semantic level');
     await click('[data-v2-map-back]');
     await eventually(`!${selectedStage}`,'Back after local plus failed');
     // Stage 3 is the widest competency row. Both a weak activation and a
     // full spread must give it a usable field instead of a clipped jumble.
     const stage3Groups=originalGroups.filter(id=>id.startsWith('sgrp:3:'));
     assert.equal(stage3Groups.length,4);
     await pinch(await blank(3),30,33,{held:()=>eventually(`${selectedStage}==='3'&&!!${svg}.querySelector('[data-step-group-node] .v4-label[lang="zh-Hans"]')`,'weak stage3 pinch hid all group titles')});
     await pinch(await blank(3,38),22,38);
     assert.equal(await ev(selectedStage),'3');
     assert.ok(await ev(`!!${svg}.querySelector('[data-step-group-node] .v4-label[lang="zh-Hans"]')`),'strong stage3 spread hid all headings');
     const active3=await groups();
     assert.ok(active3.length>=2&&active3.every(id=>stage3Groups.includes(id)),'strong stage3 pinch showed other groups or left the active stage empty');
     await click('[data-v2-map-back]');
     await eventually(`!${selectedStage}`,'Back did not close stage 3');
     assert.deepEqual(await groups(),originalGroups);
     await pinch(await blank(stage),19,33,{held:()=>eventually(`${selectedStage}==='2'&&${level}==='1'`,'blank pinch did not expand during gesture')});
     const expanded=await bandInfo();
     assert.equal(expanded.length,5);
     for(const [i,[id,y,h,role]] of expanded.entries()){
       assert.ok(h>0&&(!i||y>=expanded[i-1][1]+expanded[i-1][2]),'bands overlap');
       if(id===stage){assert.equal(role,'expanded');assert.ok(h>initial[i][2]+18,'field barely expanded');}
       else{assert.equal(role,'orientation');assert.ok(h<=Math.min(27,initial[i][2])+1e-4,'another stage grew');}
     }
     assert.ok(await ev(`[...${svg}.querySelectorAll('[data-step-group-node]')].every(n=>n.dataset.v4Stage==='2')`),'inactive groups still hit-testable');
     assert.ok(await ev(`!!${svg}.querySelector('[data-step-group-node] .v4-label[lang="zh-Hans"]')&&!!${svg}.querySelector('[data-v4-next-layer]')`),'expanded field lacks bilingual group title or preview dots');
     const bounds=expanded[stage-1];
     assert.ok(await ev(`[...${svg}.querySelectorAll('[data-step-group-node],[data-v4-next-layer]')].every(g=>{
       const c=g.querySelector('.v4-dot'),y=Number(c.getAttribute('cy')),r=Number(c.getAttribute('r'));
       const title=g.querySelector('.v4-label');return y-r>=${bounds[1]}&&y+r<=${bounds[1]+bounds[2]}&&(!title||Number(title.getAttribute('y'))<y);
     })`),'detached or clipped stage marks');
     await click('#zoom-courses');assert.deepEqual(await list(),originalList,'field removed canonical list access');await click('#zoom-courses');
     const fieldBefore=(await saved()).frame.stepField;
     // Mode switch and browser reload retain the stage camera, not the entire view.
     await click('[data-v4-mode=themes]');await eventually(`${mode}==='themes'&&! ${selectedStage}`,'field leaked to themes');
     await click('[data-v4-mode=steps]');await eventually(`${mode}==='steps'&&${selectedStage}==='2'`,'field lost on mode switch');
     const other=variant==='a'?'b':'a',pref=Q('a1-kurs-lernnetz-zoomart-v1');
     await click('[data-v2-gesture-toggle]');
     await eventually(`${selectedStage}==='2'&&${graph}.dataset.zoomGesture===${Q(other)}&&localStorage.getItem(${pref})===${Q(other)}`,'A/B toggle changed field or did not retain choice');
     await click('[data-v2-gesture-toggle]');
     const oldDocument=await ev('performance.timeOrigin');
     await cdp('Page.reload',{ignoreCache:true});
     await eventually(`performance.timeOrigin!==${oldDocument}&&${mode}==='steps'&&${selectedStage}==='2'&&${graph}.dataset.zoomGesture===${Q(variant)}&&localStorage.getItem(${pref})===${Q(variant)}`,'new document did not restore field, mode, and gesture preference');
     assert.deepEqual((await saved()).frame.stepField,fieldBefore);
     const point=await hitGroup();
     await pinch(point,11,34,{cancel:true});
     assert.equal(await ev(level),'1','cancelled pinch entered a group');
     assert.deepEqual((await saved()).frame.stepField,fieldBefore,'cancelled pinch changed local field');
     await pinch(await hitGroup(point.id),11,34);
     if(variant==='a'){
       await eventually(`${level}==='2'&&${step}===${Q(point.id)}&&! ${graph}.hasAttribute('data-v4-focus-transition')`,'strong A pinch did not open exact group');
     }else{
       assert.equal(await ev(level),'1','optical B navigated when pinching a named group');
       assert.equal(await ev(selectedStage),'2','B lost stage');
       // Restore a fresh readable field, then open the group by actual tap.
       await click('[data-v2-map-back]');
       await eventually(`!${selectedStage}`,'B explicit Back failed to collapse field');
       await pinch(await blank(stage),19,33);
       assert.deepEqual((await saved()).frame.stepField,fieldBefore);
       await tap(await hitGroup(point.id));
       await eventually(`${level}==='2'&&${step}===${Q(point.id)}`,'tap cannot open exact group in B');
     }
     const from=await saved();
     assert.equal(from.history.length,1);
     if(variant==='a'){
       await pinch(await centre(),40,16,{cancel:true});
       assert.deepEqual((await saved()).frame.camera,from.frame.camera,'cancelled contraction charged the buffer');
       for(let i=1;i<=3;i++){
         await pinch(await centre(),40,34,{held:()=>ev(level).then(v=>assert.equal(v,'2','semantic Back occurred while fingers were held'))});
         if(i<3){
           const stored=await saved();assert.equal(await ev(level),'2','slight contraction left group');
           assert.ok(Math.abs(stored.frame.camera.z/from.frame.camera.z-.85**i)<.035,'small contractions did not accumulate');
           assert.equal(stored.history.length,1);
         }
       }
       await eventually(`${level}==='1'&&${selectedStage}==='2'`,'farther-out A pinch did not restore one prior frame');
     }else{
       await pinch(await centre(),40,15);await pinch(await centre(),40,15);
       assert.equal(await ev(step),point.id,'B left group through contraction');
       await click('[data-v2-map-back]');await eventually(`${level}==='1'&&${selectedStage}==='2'`,'B explicit Back lost field');
     }
     assert.equal((await saved()).history.length,0);
     assert.deepEqual((await saved()).frame.stepField,fieldBefore,'Back did not restore exact expanded parent');
     await pinch(await blank(stage),42,15,{held:()=>ev(level).then(v=>assert.equal(v,'1','field shrink caused semantic Back'))});
     await eventually(`!${selectedStage}`,'field contraction did not restore overview');
     assert.deepEqual(await groups(),originalGroups,'collapse lost grouped learning goals');
     assert.equal(await ev(level),'1');
     // Enter a family directly from a stage field. In A the explicit
     // semantic jump restores that field; in B only its pocket is expanded.
     await pinch(await blank(2),18,34);
     await position();
     const target=await ev(`(()=>{const view=${svg};
       for(const marker of view.querySelectorAll('[data-step-family][data-step-family-parent]')){
         const r=marker.querySelector('.v4-dot').getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
         if(!marker.contains(document.elementFromPoint(x,y))||![-34,34].every(dx=>view.contains(document.elementFromPoint(x+dx,y))))continue;
         return {x,y,id:marker.dataset.networkNode,key:marker.dataset.stepFamily,parent:marker.dataset.stepFamilyParent};
       }
       return null;
     })()`);
     assert.ok(target,'expected a touchable labelled family in the expanded blue field');
     const directBefore=(await saved()).frame.stepField;
     await pinch(target,11,34);
     if(variant==='a'){
       await eventually(`${step}===${Q(target.parent)}&&${graph}.dataset.pilotGroup===${Q(target.key)}`,'direct family pinch lost exact target');
       await click('[data-v2-map-back]');
       await eventually(`${level}==='1'&&${selectedStage}==='2'`,'direct family Back lost expanded field');
       assert.deepEqual((await saved()).frame.stepField,directBefore);
     }else{
       await eventually(`${level}==='1'&&${selectedStage}==='2'&&${graph}.dataset.stepFieldFamily===${Q(target.id)}`,'B did not optically expand the selected family');
       assert.equal((await saved()).frame.stepField.z,directBefore.z,'B changed the whole field scale');
     }
     await click('[data-v2-map-back]');
     await eventually(`!${selectedStage}`,'Back cannot close the stage after direct family navigation');
     // Semantic families are not a new source taxonomy. All six named
     // reading groups are exposed, with an exact exercise action and Back.
     const reading=await hitGroup('sgrp:3:reading');
     await tap(reading);
     await eventually(`${step}==='sgrp:3:reading'&&${graph}.dataset.pilotBranch==='lesen'`,'reading competency did not open');
     const expected=['einkauf-essen','zahlen-uhrzeit','wohnen-alltag','termine-formulare','zugfahrt','wege-unterkunft'];
     assert.deepEqual(await ev(`[...document.querySelectorAll('[data-pilot-pick-group]')].map(n=>n.dataset.pilotPickGroup)`),expected);
     await click('[data-pilot-pick-group="einkauf-essen"]');
     await eventually(`${graph}.dataset.pilotGroup==='einkauf-essen'`,'food family did not open');
     assert.deepEqual(await ev(`[...document.querySelectorAll('[data-step-family-orientation]')].map(n=>n.dataset.stepFamilyOrientation)`),expected);
     assert.equal(await ev(`${$('[data-step-family-orientation="einkauf-essen"]')}.getAttribute('aria-pressed')`),'true');
     await click('#zoom-courses');
     assert.deepEqual(await list(),['einkaufen-kleidungsschild','einkaufen-speisekarte']);
     const soup='#zoom-course [data-v4-list-row="einkaufen-speisekarte"] a';
     const soupHref='#lernweg/faehigkeiten/einkaufen/einkaufen-speisekarte';
     assert.equal(await ev(`new URL(${$(soup)}.href).hash`),soupHref,'incorrect skill entrance');
     await click(soup);
     const soupView='#inhalt:not([hidden]) [data-skill-view="einkaufen-speisekarte"]';
     await eventually(`location.hash===${Q(soupHref)}&&!!${$(soupView)}&&${$(soupView)}.textContent.includes("Welche Suppe ist laut Karte ohne Fleisch?")&&${$(soupView)}.textContent.includes("根据菜单，哪种汤不含肉？")`,'exact soup task not reached');
     const choices=await ev(`[...${$(soupView)}.querySelectorAll('.controls button')].map(n=>n.firstChild.textContent)`);
     assert.deepEqual(choices.sort(),['Die Kürbissuppe.','Die Kartoffelsuppe.','Keine von beiden.'].sort(),'wrong exercise content at the reviewed entrance');
     await ev(`[...${$(soupView)}.querySelectorAll('.controls button')].find(n=>n.firstChild.textContent==='Die Kürbissuppe.').click()`);
     await eventually(`!!${$(soupView+' [data-choice-result="correct"]')}`,'actual soup exercise did not accept its source solution');
     await click('[data-course-nav] [data-course-link="lernnetz"]');
     await eventually(`${graph}.dataset.pilotGroup==='einkauf-essen'`,'return lost selected family');
     assert.equal(await ev("new URL(location.href).searchParams.get('netz-gruppen')"),'v2-voll');
     assert.equal(await ev("new URL(location.href).searchParams.get('netz-gesten')"),variant);
     const opposite=variant==='a'?'b':'a';
     await click('[data-v2-gesture-toggle]');
     await eventually(`new URL(document.querySelector('[data-course-nav] [data-course-link="lernnetz"]').href).searchParams.get('netz-gesten')===${Q(opposite)}`,'map self-link did not reflect changed gesture');
     await click('[data-v2-gesture-toggle]');
     await eventually(`new URL(document.querySelector('[data-course-nav] [data-course-link="lernnetz"]').href).searchParams.get('netz-gesten')===${Q(variant)}`,'map self-link did not restore changed gesture');
     const pageBefore=await ev('performance.timeOrigin');
     await click('[data-course-nav] [data-course-link="lernnetz"]');
     await eventually(`performance.timeOrigin!==${pageBefore}&&${graph}.dataset.pilotGroup==='einkauf-essen'`,'current map link lost family');
     assert.equal(await ev("new URL(location.href).searchParams.get('netz-gruppen')"),'v2-voll');
     assert.equal(await ev("new URL(location.href).searchParams.get('netz-gesten')"),variant);
     await click('[data-step-family-orientation="zahlen-uhrzeit"]');
     await eventually(`${graph}.dataset.pilotGroup==='zahlen-uhrzeit'`,'sibling orientation is not actionable');
     await click('[data-v2-map-back]');
     await eventually(`${graph}.dataset.pilotGroup==='einkauf-essen'`,'Back lost exact sibling origin');
     await click('[data-v2-map-back]');
     await eventually(`${graph}.dataset.pilotBranch==='lesen'&&!${graph}.dataset.pilotGroup`,'Back lost competency');
     await click('[data-v2-map-back]');
     await eventually(`${level}==='1'`,'Back did not restore overview');
     console.log('STEP_FIELD PASS '+JSON.stringify({width,height,variant,groups:originalGroups.length,field:stage,families:expected.length,exactSoupRoute:true}));
   }catch(e){
     console.error('STEP_FIELD_FAILURE',width,height,variant,await bandInfo().catch(()=>null),await saved().catch(()=>null));
     throw e;
   }
 }
 for(const [width,height] of [[320,568],[1280,900]]){
   await load(width,height,'b');
   await checkTracks();
   await click('[data-v4-mode=themes]');
   await eventually(`${mode}==='themes'&&! ${svg}.querySelector('[data-step-track-line], .step-track-caption, [data-step-track-state]')`,'Lernspuren leaked to themes');
   await click('[data-v4-mode=steps]');
   await eventually(`${mode}==='steps'&&!!${svg}.querySelector('.step-track-caption')`,'return lost track rendering');
 }
 await checkFixtureProgress();
 console.log('STEP_TRACKS PASS: mobile 320/390, short 320, desktop 1280, focus/reset, progress and mode scope');
 assert.deepEqual(exceptions,[],'Unhandled browser errors');
} finally {
 ws?.close();child?.kill();
 await new Promise(r=>server.close(r));
 await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
