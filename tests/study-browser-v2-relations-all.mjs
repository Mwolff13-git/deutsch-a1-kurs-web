#!/usr/bin/env node
// T20/T21/T19 scope: published-safe full overlay route, relation and reason acceptance.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-relations-all.mjs <built-candidate> [--family=q|b|stage5] [--from=1] [--to=104]
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]??'.');
const release=JSON.parse(await fs.readFile(path.join(dir,'lernnetz-release.json'),'utf8')).version;
assert.match(release,/^[a-f0-9]{24}$/);
const snapshot=path.join(dir,'_lernnetz',release);
const moduleUrl=name=>pathToFileURL(path.join(snapshot,'modules/study',name)).href;
const {fullNetworkData}=await import(moduleUrl('network-v2-full-data.js'));
const {createV4Index}=await import(moduleUrl('network-v4-data.js'));
const raw=Object.fromEntries(await Promise.all(['overview','catalog','relations'].map(async name=>
 [name,JSON.parse(await fs.readFile(path.join(snapshot,'inhalte/lernen/network-v4',name+'.json'),'utf8'))])));
const index=createV4Index({...raw,full:true,fullData:fullNetworkData});
const qRows=fullNetworkData.edgeUpdates.filter(row=>row.kind==='v4-shared-context');
const bRows=fullNetworkData.edgeUpdates.filter(row=>row.kind==='graph-relation'||row.kind==='original-skill-resource-recommendation');
const sRows=fullNetworkData.newEdges.filter(row=>row.id.startsWith('v2full:stage5-'));
assert.equal(qRows.length,25);
assert.equal(bRows.length,76);
assert.equal(bRows.filter(row=>row.fullType==='also-at').length,3);
assert.equal(sRows.length,3);
const family=process.argv.find(x=>x.startsWith('--family='))?.slice(9);
assert.ok(!family||['q','b','stage5'].includes(family));
const from=Number(process.argv.find(x=>x.startsWith('--from='))?.slice(7)??1);
const to=Number(process.argv.find(x=>x.startsWith('--to='))?.slice(5)??104);
const fixtures=[...qRows.map(row=>({...row,family:'q'})),...bRows.map(row=>({...row,family:'b'})),
 ...sRows.map(row=>({...row,family:'stage5'}))].filter(row=>!family||row.family===family).slice(from-1,to);
assert.ok(fixtures.length,'No cases selected');
const pathPrefix='/deutsch-a1-kurs-web/';
const chrome=process.env.EDGE_PATH??'chromium';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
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
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-alias-'));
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


 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Network.enable');await cdp('Network.setCacheDisabled',{cacheDisabled:true});
 await metrics(390,844);await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 const map='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b';
 const g=$('#graph'),noteSel='#skill-related-notes',note=$(noteSel);
 const picker='[data-v4-edge-picker]',select=picker+' [data-v4-edge-select]',explain=picker+' [data-v4-edge-open]';
 const isVisible=s=>`!!${$(s)}?.getClientRects().length`;
 const readRecords=()=>ev(`(async()=>{const {createLearningProgress}=await import(${Q(home+'_lernnetz/'+release+'/modules/study/learning-progress-v2.js')});return [...createLearningProgress().snapshot().records.entries()].sort(([a],[b])=>a.localeCompare(b));})()`);
 async function key(k,vk){
  const physical={key:k,code:k,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk};
  // Native HTML button activation requires the Enter character, not only
  // an SVG-compatible keydown. Keep the trusted Chromium default action.
  const character=k==='Enter'?'\r':null;
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',...physical,...(character?{text:character,unmodifiedText:character}:{})});
  await cdp('Input.dispatchKeyEvent',{type:'keyUp',...physical});
 }
 async function touch(selector){
   await eventually(isVisible(selector),'Tap target absent '+selector,5000);
   const pos=await ev(`(()=>{const n=${$(selector)};n.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
   await eventually(`!!${$(selector)}?.contains(document.elementFromPoint(${pos.x},${pos.y}))`,'Tap target clipped or overlapped '+selector,2500);
   await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pos]});
   await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }
 const mapReady=()=>eventually(`${g}?.dataset.networkV4==='all'&&!!document.querySelector('#graph > svg [data-network-node]')`,'Full map not mounted',20000);
 async function mode(m){
   if(await ev(`${g}.dataset.viewMode`)!==m){
    await click('[data-v4-mode='+m+']');
    await eventually(`${g}.dataset.viewMode===${Q(m)}`,'Map did not change to '+m);
   }
 }
 const hasEdge=id=>`!!${$(select)}&&[...${$(select)}.options].some(o=>o.value===${Q(id)})`;
 async function locate(row){
  // Genuine search and graph navigation only. Either endpoint may be a
  // contextual alias; try both views if a dense semantic page hides it.
  const preferred=row.family==='q'?['themes','steps']:['steps','themes'];
  const attempted=[];
  for(const m of preferred){
   await mode(m);
   for(const endpoint of [row.a,row.b]){
    try{
     const selector='#search-results [data-v4-search-id='+Q(endpoint)+']';
     await ev(`(()=>{const f=${$('#search-input')};f.value=${Q(endpoint)};f.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));})()`);
     // Each real query forces a full catalog/relations data load. A cold
     // overview alone is not accepted as proof of the reviewed edge target.
     await eventually(isVisible(selector),'Exact source not searchable '+endpoint,5000);
     if(await ev(hasEdge(row.id)))return {mode:m,endpoint:'current-after-deep-search'};
     await ev($(selector)+'.click()');
     await eventually(hasEdge(row.id),'Source edge not in current picker',2500);
     return {mode:m,endpoint};
    }catch(e){
      const state=await ev(`({focus:${g}.dataset.focusId,group:${g}.dataset.stepGroup,pilot:${g}.dataset.pilotBranch,page:${g}.dataset.pilotPage,visible:${$(select)}?[...${$(select)}.options].map(o=>o.value).slice(0,8):[]})`);
      attempted.push([m,endpoint,e.message,state]);
    }
   }
  }
  throw Error('Exact source edge absent: '+row.id+' '+JSON.stringify(attempted));
 }
 async function openPicker(row){
   const state=`(()=>{const s=${$(select)},b=${$(explain)};return {
     active:document.activeElement?.outerHTML?.slice(0,250),selected:s?.value,disabled:b?.disabled,
     pickerOpen:${$(picker)}?.open,transition:${g}?.hasAttribute('data-v4-focus-transition')};})()`;
   // The initial deep catalog hydration, camera transition and font frame
   // may replace the picker. Select/focus only once the *same connected*
   // controls and their actual selection survive two animation frames and
   // a short idle interval. No explanation is triggered during retries.
   const until=Date.now()+6000;let stable=false;
   while(Date.now()<until&&!stable){
     if(!await ev(`${$(picker)}?.open`))await click(picker+' summary');
     await eventually(`${isVisible(select)}&&(${hasEdge(row.id)})&&!${g}.hasAttribute('data-v4-focus-transition')`,'Source edge not in stable visible picker '+row.id);
     stable=await ev(`new Promise(resolve=>{
       const s=${$(select)},b=${$(explain)};
       s.value=${Q(row.id)};s.dispatchEvent(new Event('change',{bubbles:true}));b.focus();
       const unchanged=()=>s.isConnected&&b.isConnected&&s===${$(select)}&&b===${$(explain)}&&
         s.value===${Q(row.id)}&&!b.disabled&&document.activeElement===b&&!${g}.hasAttribute('data-v4-focus-transition');
       requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(()=>resolve(unchanged()),150)));
     })`);
   }
   assert.ok(stable,'Picker failed to settle '+JSON.stringify(await ev(state)));
   // Record at the document capture phase, before the application's handler
   // can remove its old button while rendering the explanation. Require the
   // real current control, source ID, a trusted event and keyboard detail=0.
   await ev(`(()=>{
     window.__relationNativeAbort?.abort();window.__relationNativeClick=null;
     window.__relationNativeAbort=new AbortController();
     document.addEventListener('click',event=>{
       const b=event.target.closest?.('[data-v4-edge-open]');
       if(b&&b===${$(explain)})window.__relationNativeClick={trusted:event.isTrusted,detail:event.detail,id:${$(select)}?.value};
     },{capture:true,signal:window.__relationNativeAbort.signal});
   })()`);
   await key('Enter',13);
   let observed;
   try{observed=await eventually('window.__relationNativeClick','Awaited native trusted Enter click',2000);}
   catch(error){throw Error(error.message+' '+JSON.stringify(await ev(state)));}
   assert.deepEqual(observed,{trusted:true,detail:0,id:row.id},'Native Enter did not activate the exact focused explanation control');
   await eventually(`!${note}.hidden&&document.activeElement===${note}.querySelector('h3')`,'Keyboard open did not focus exact explanation '+row.id);
   await ev('window.__relationNativeAbort.abort()');
 }
 function expectedUrl(node){return new URL(node.href,home);}
 function assertURL(actual,node,scoped=true){
  const a=new URL(actual),b=expectedUrl(node);assert.equal(a.pathname,b.pathname);assert.equal(a.hash,b.hash);
  for(const [k,v] of b.searchParams)assert.equal(a.searchParams.get(k),v);
  if(scoped){assert.equal(a.searchParams.get('netz-ursprung'),'all');assert.equal(a.searchParams.get('netz-gruppen'),'v2-voll');}
 }
 const labels={shared:['Gemeinsame Lerninhalte','共同学习内容'],transfer:['Anwendung in einer anderen Situation','在不同情境中应用'],'also-at':['Weiterer Zugang zum selben Lernziel','同一学习目标的另一入口'],optional:['Freiwilliges Beispiel','可选示例'],recommendation:['Passende freiwillige Übung','相关的可选练习']};
 const norm=s=>String(s??'').replace(/\s+/g,' ').trim();
 async function checkExplanation(row,destination){
   const statement=await ev(`(()=>{const e=${note};return {
     heading:e.querySelector('h3')?.innerText,reason:[...e.querySelectorAll('p')].map(p=>p.innerText),
     endpoints:[...e.querySelectorAll('.v4-search-entrances button')].map(b=>b.innerText),
     links:[...e.querySelectorAll('a')].map(a=>({text:a.innerText,href:a.href}))};})()`);
   assert.ok(labels[row.fullType].every(t=>norm(statement.heading).includes(t)),'Wrong bilingual relation type '+JSON.stringify(statement.heading));
   assert.ok(row.reason.every(reason=>statement.reason.some(p=>norm(p).includes(norm(reason)))),'Expected DE/ZH source reason absent');
   assert.equal(statement.endpoints.length,2,'Relation lacks two actual endpoint buttons');
   for(const endpoint of [index.get(row.a),index.get(row.b)])assert.ok(statement.endpoints.some(e=>endpoint.title.every(t=>norm(e).includes(norm(t)))),'Wrong or missing endpoint '+endpoint.id);
   const copy=row.fullType==='also-at'?'Weiteren Zugang öffnen':row.fullType==='optional'?'Freiwilliges Beispiel öffnen':'Lernziel öffnen';
   const actions=statement.links.filter(a=>a.text.includes(copy));
   assert.equal(actions.length,1,'Expected one explicit canonical action '+copy);
   assertURL(actions[0].href,destination);
   // Find the exact link's attribute value via the real document; this keeps
   // CSS special characters in verb/entry identifiers properly escaped.
   const href=await ev(`[...${note}.querySelectorAll('a')].find(a=>a.href===${Q(actions[0].href)}).getAttribute('href')`);
   return noteSel+' a[href='+Q(href)+']';
 }
 async function waitTask(node){
   const goal=expectedUrl(node);
   let selector;
   if(node.kind==='entry')selector='#inhalt [data-course-set='+Q(node.setId)+'][data-course-entry='+Q(node.entryId)+']';
   else if(goal.hash.startsWith('#lernweg/faehigkeiten/'))selector='#inhalt [data-skill-view='+Q(goal.hash.split('/').at(-1))+']';
   else if(goal.hash.startsWith('#lernweg/pilot-zug/'))selector='#inhalt [data-pilot-step='+Q(goal.hash.split('/').at(-1))+']';
   else if(goal.searchParams.has('grammatik'))selector='.gv20-content h2';
   else if(goal.searchParams.has('verb'))selector='.gv-card h2';
   else throw Error('Unrecognised lesson target '+node.id+' '+goal.href);
   const {pathname,hash}=goal;
   await eventually(`location.pathname===${Q(pathname)}&&location.hash===${Q(hash)}&&${isVisible(selector)}`,'Actual target page/card did not open '+node.id+' '+selector,16000);
   assertURL(await ev('location.href'),node);
   if(goal.searchParams.has('verb')||goal.searchParams.has('grammatik'))assert.ok(norm(await ev($(selector)+'.innerText')).toLowerCase().includes(norm(node.title[0]).toLowerCase()),'Wrong real verb card '+node.id);
   const phrase=await ev(`${$(selector)}.querySelector('.panel .phrase')?.innerText??null`);
   return phrase;
 }
 const back='[data-course-link="lernnetz"][href*="netz-zurueck=1"]';
 async function returnMap(){
   await touch(back);await mapReady();
   await eventually("new URL(location.href).searchParams.get('netz-gruppen')==='v2-voll'&&new URL(location.href).searchParams.get('netz-zurueck')==='1'",'Wrong map return scope');
 }
 await open(map);await mapReady();
 const before=await readRecords();assert.deepEqual(before,[],'Expected disposable empty profile');
 const count={q:0,b:0,stage5:0,keyboard:0,touchTargets:0,touchReturns:0,sameGoal:0},failures=[];
 for(const row of fixtures){
  try{
    await mapReady();const located=await locate(row);
    await openPicker(row);++count.keyboard;
    const destination=index.get(row.targetId);assert.ok(destination?.href,'Unknown original target '+row.targetId);
    const launch=await checkExplanation(row,destination);
    await touch(launch);
    const phrase=await waitTask(destination);++count.touchTargets;
    await returnMap();++count.touchReturns;
    if(row.fullType==='also-at'){
      // The independent canonical metadata and both *rendered* source
      // phrases must agree; this opens, but deliberately never grades.
      const a=index.get(row.a),b=index.get(row.b);
      assert.ok(a.progressId&&a.progressId===b.progressId,'Canonical progress keys differ');
      const other=destination.id===a.id?b:a;
      const source='#search-results [data-v4-search-row='+Q(other.id)+']';
      await ev(`(()=>{const v=${$('#search-input')};v.value=${Q(other.id)};v.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));})()`);
      await eventually(`!!${$(source)}`,'Canonical alternate access was not searchable '+other.id);
      // The alternate search may be represented by the unified canonical
      // row; select the actual route rather than assuming every row anchor.
      const h=await ev(`[...${$(source)}.querySelectorAll('a')].find(a=>new URL(a.href).hash===${Q(expectedUrl(other).hash)})?.getAttribute('href')`);
      assert.ok(h,'Missing alternate access href '+other.id);
      await touch(source+' a[href='+Q(h)+']');
      const otherPhrase=await waitTask(other);
      assert.ok(phrase&&otherPhrase,'Canonical pair missing actual visible phrase');
      assert.equal(norm(otherPhrase),norm(phrase),'Canonical aliases render different tasks');
      await returnMap();++count.sameGoal;
    }
    ++count[row.family];
    console.log('RELATION_PASS '+JSON.stringify({family:row.family,id:row.id,target:row.targetId,type:row.fullType,located,keyboard:true,touch:true,returned:true}));
  }catch(error){
    failures.push({family:row.family,id:row.id,target:row.targetId,error:error.message});
    console.error('RELATION_FAIL '+JSON.stringify(failures.at(-1)));
    // Continue the matrix so the exact missing source IDs are actionable.
    await open(map);await mapReady();
  }
 }
 assert.deepEqual(await readRecords(),before,'Navigation changed progress without answering');
 console.log('RELATION_MATRIX_SUMMARY '+JSON.stringify({fixtureCount:fixtures.length,passed:count,failures:failures.length,method:'actual CDP keyboard explain and touch route/return; same-goal keys read from safe runtime metadata, actual phrase match; no grading or hardware device'}));
 assert.deepEqual(exceptions,[],'Uncaught Chrome exceptions');
 assert.deepEqual(failures,[],'Incomplete relation acceptance');
} finally {
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
