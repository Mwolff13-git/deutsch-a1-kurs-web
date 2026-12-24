#!/usr/bin/env node
// A11 exact 50 branch Chrome matrix; --all-pages additionally scans each
// native page and matched section. CDP touchscreen emulation is not hardware.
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
const height=width===320?568:844,largeFont=process.argv.includes('--large-font'),exhaustive=process.argv.includes('--all-pages');
const wantRoutes=Number(process.argv.find(x=>x.startsWith('--routes='))?.split('=')[1]??8);
const payload=JSON.parse(await fs.readFile(path.join(dir,'lernnetz-release.json'),'utf8'));
const {fullNetworkData}=await import('../modules/study/network-v2-full-data.js');
const {createV4Index}=await import('../modules/study/network-v4-data.js');
const {buildStepGroups}=await import('../modules/study/network-step-groups.js');
const {createSemanticPilot,expandSemanticBranches,semanticPilotPage}=await import('../modules/study/network-v2-pilot.js');
const {readingPilot}=await import('../modules/study/network-v2-pilot-keys.js');
const documents=Object.fromEntries(await Promise.all(['overview','catalog','relations'].map(async key=>[key,JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/network-v4/'+key+'.json'),'utf8'))])));
const index=createV4Index({...documents,full:true,fullData:fullNetworkData});
const groups=buildStepGroups(index.projection('steps'));
const base=createSemanticPilot({index,readingGroup:groups.byGroup.get(readingPilot),allowAdditions:true});
const plan=expandSemanticBranches(base,{index,stepGroups:groups});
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

 const tap=async selector=>{
   await eventually(`!!${$(selector)}?.getClientRects().length`,'No touch control '+selector);
   const at=await ev(`(()=>{const el=${$(selector)};el.scrollIntoView({block:'center'});
    const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
   const reachable=await ev(`!!${$(selector)}?.contains(document.elementFromPoint(${at.x},${at.y}))`);
   assert.ok(reachable,'Touch control clipped or overlapped: '+selector);
   await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]});
   await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 };
 const searchTarget=async item=>{
   await ev(`(()=>{const field=document.querySelector('#search-input');field.value=${Q(item)};
     field.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));})()`);
   await click('[data-v4-search-id='+Q(item)+']');
 };
 const enterStep=async item=>{
   const node='#graph > svg [data-step-group-node='+Q(item)+']';
   await eventually(`!!${$(node)}`,'Step group not rendered '+item);
   await ev(`${$(node)}.focus()`);
   await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
   await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
 };
 const ensureList=async()=>{
   if(!await ev(`!document.querySelector('#zoom-course').hidden`))await click('#zoom-courses');
   await eventually("!document.querySelector('#zoom-course').hidden",'Named list not available');
 };
 const listIds=()=>ev(`[...document.querySelectorAll('#zoom-course [data-v4-list-row]')].map(n=>n.dataset.v4ListRow)`);
 let pageChecks=0,branchChecks=0,tapRoutes=0,grids=0,fallback=0;const routeBranches=new Set();
 const checkPage=async (branch,key,page)=>{
   const value=semanticPilotPage(branch,key,page), ids=value.rows.map(row=>row.id);
   await loaded(branch.key,key??'',page);await ensureList();
   assert.deepEqual(await listIds(),ids,branch.key+'/'+key+'/'+page);
   const entryTargets=await ev(`[...document.querySelectorAll('#zoom-course [data-v4-list-row] :is(button,a)')].map(n=>{
     const r=n.getBoundingClientRect(); return [r.width,r.height,!!(n.getAttribute('aria-label')||n.textContent.trim())];})`);
   assert.ok(entryTargets.every(([w,h,n])=>w>=44&&h>=44&&n), 'Untouchable or unnamed list control '+branch.key);
   // Native touch supported geometry; fallback not conflated with graph hits.
   const mapped=await ev(`({fallback:!document.querySelector('.v2-pilot-space').hidden,
    ids:[...document.querySelectorAll('#graph > svg [data-v2-pilot-hit]')].map(n=>n.dataset.networkNode)})`);
   if(ids.length){
     if(mapped.fallback)fallback++;
     else{
       assert.deepEqual([...mapped.ids].sort(),[...ids].sort(),'Exact 44px map targets missing: '+branch.key);
       grids++;
     }
   }
   pageChecks++;return value;
 };
 async function returnCheck(branch,key,first){
   if(tapRoutes>=wantRoutes||!first?.href||routeBranches.has(branch.key))return;
   if(first.kind!=='entry'&&first.kind!=='skill')return;
   const href=new URL(first.href,home);
   const link='#zoom-course [data-v4-list-row='+Q(first.id)+'] a';
   await tap(link);
   await eventually(`location.hash===${Q(href.hash)}&&!!document.querySelector('#inhalt:not([hidden])')`,
     'Exact existing course route failed '+branch.key+'/'+first.id);
   assert.equal(await ev("new URL(location.href).searchParams.get('netz-gruppen')"),'v2-voll');
   await tap('[data-course-nav] [data-course-link="lernnetz"]');
   await loaded(branch.key,key??'',0);await ensureList();
   assert.ok((await listIds()).includes(first.id),'Return lost source list entry');
   tapRoutes++;routeBranches.add(branch.key);
 }
 assert.equal(plan.branches.size,50);
 await cdp('Page.enable');await cdp('Runtime.enable');await metrics(width,height);
 await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 if(largeFont)await cdp('Page.addScriptToEvaluateOnNewDocument',{source:"document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.fontSize='20px';},{once:true});"});
 await open(map);await ready();
 for(const mode of ['themes','steps']){
   await selectMode(mode);
   for(const branch of plan.branches.values()){
     const effectiveMode=branch.parent.kind==='step-group'?'steps':'themes';
     if(mode!==effectiveMode)continue;
     await goOverview(mode);
     if(mode==='steps')await enterStep(branch.parent.id);else await searchTarget(branch.parent.id);
     const root=await checkPage(branch,null,0);
     if(!root.grouped)await returnCheck(branch,null,root.rows[0]);
     const pages=exhaustive?root.pages:1;
     for(let page=0;page<pages;page++){
       if(page>0){
         await click('#zoom-course [data-pilot-list-next]');
         await checkPage(branch,null,page);
       }
       if(!root.grouped)continue;
       const visible=semanticPilotPage(branch,null,page);
       for(const group of (exhaustive?visible.rows:visible.rows.slice(0,1))){
         await click('[data-pilot-pick-group='+Q(group.key)+']');
         const child=await checkPage(branch,group.key,0);
         await returnCheck(branch,group.key,child.rows[0]);
         if(exhaustive)for(let p=1;p<child.pages;p++){
           await click('#zoom-course [data-pilot-list-next]');
           await checkPage(branch,group.key,p);
         }
         await click('[data-pilot-group-parent]');
         await loaded(branch.key,'',page);
       }
     }
     branchChecks++;
   }
 }
 assert.equal(branchChecks,50);
 if(wantRoutes)assert.ok(tapRoutes>=Math.min(45,wantRoutes),'No broad representative route coverage');
 assert.equal(exceptions.length,0,JSON.stringify(exceptions));
 console.log('A11_FULL_VIEW '+JSON.stringify({release:payload.version,width,height,font:largeFont?20:16,branches:branchChecks,
   pages:pageChecks,gridPages:grids,listFallbackPages:fallback,exactTouchRoundTrips:tapRoutes,routeBranches:[...routeBranches],exhaustive,physicalDevice:false}));
}finally{
 ws?.close();child?.kill();await new Promise(resolve=>server.close(resolve));
 await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});
}
