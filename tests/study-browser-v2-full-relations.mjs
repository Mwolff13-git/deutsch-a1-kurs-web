#!/usr/bin/env node
// T21 targeted A19 smoke against the shipped full map, using rendered SVG and native picker.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-full-relations.mjs <built-candidate>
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

 await cdp('Runtime.enable');await cdp('Page.enable');
 await metrics(390,844);await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 const map='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b';
 const g=$('#graph'),edge='#skill-related-notes',note=$(edge);
 const picker='[data-v4-edge-picker]',select=picker+' [data-v4-edge-select]',explain=picker+' [data-v4-edge-open]';
 const cross='#cross-only';
 const isVisible=s=>`!!${$(s)}?.getClientRects().length`;
 const key=async(k,vk)=>{
   const physical={key:k,code:k,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk};
   // Native HTML button activation requires the Enter character, not only
   // an SVG-compatible keydown. Keep the trusted Chromium default action.
   const character=k==='Enter'?'\r':null;
   await cdp('Input.dispatchKeyEvent',{type:'keyDown',...physical,...(character?{text:character,unmodifiedText:character}:{})});
   await cdp('Input.dispatchKeyEvent',{type:'keyUp',...physical});
 };
 async function viaPicker(id){
   if(!await ev(`${$(picker)}?.open`))await click(picker+' summary');
   await eventually(`${isVisible(select)}&&Array.from(${$(select)}.options).some(o=>o.value===${Q(id)})`,'Relation missing from accessible picker '+id);
   await ev(`${$(select)}.value=${Q(id)};${$(select)}.dispatchEvent(new Event('change',{bubbles:true}));${$(explain)}.focus()`);
   assert.equal(await ev('document.activeElement==='+$(explain)),true,'Explain button not focusable');
   await ev(`window.__relationNativeClick=null;${$(explain)}.addEventListener('click',e=>{window.__relationNativeClick={trusted:e.isTrusted,detail:e.detail};},{once:true});`);
   await key('Enter',13);
   assert.deepEqual(await ev('window.__relationNativeClick'),{trusted:true,detail:0},'Native Enter did not activate focused explanation control');
   await eventually(`! ${note}.hidden&&document.activeElement===${note}.querySelector('h3')`,'Keyboard open did not move focus to explanation');
 }
 const shown=()=>ev(`${note}.innerText`);
 const optional='inventory:01ca47040cada73ff4',sequence='inventory:4941daf5b1dae7a6bc';
 const pairId='step-bundle:full:'+JSON.stringify(['sgrp:3:response','sgrp:4:reading']);
 const line='line[data-edge-id='+Q(pairId)+']';
 const targetHash='#lernweg/faehigkeiten/einkaufen/einkaufen-schreiben-backwaren';
 await open(map);
 await eventually(`${g}?.dataset.networkV4==='all'&&${g}.dataset.focusId==='a1-root'`,'Full map overview not mounted',20000);
 // Cold overview: require the approved Q target to become an actual link
 // when opened before any search or deeper navigation.
 const coldQ='v4:shared-context:sub:freizeit:meet-invitations|sub:umwelt:weather-seasons';
 await viaPicker(coldQ);
 await eventually(`[...${note}.querySelectorAll('a')].some(a=>a.innerText.includes('Lernziel öffnen')&&new URL(a.href).hash==='#ueben/a1-m03-l04/m03-l04-read')`,'Cold Q evidence did not hydrate the exact canonical target');
 await click('[data-v4-mode=steps]');
 await eventually(`${g}.dataset.viewMode==='steps'&&!!${$(line)}`,'No reviewed optional/sequence SVG pair bundle');
 assert.equal(await ev(`document.querySelectorAll(${Q(line)}).length`),1,'Pairs visually duplicated');
 assert.equal(await ev(`${$(line)}.dataset.stepBundleCount`),'2');
 // Detail=0 is the map's delegated assistive-technology SVG activation path.
 await ev(`${$(line)}.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:0}))`);
 await eventually(`! ${note}.hidden&&${note}.querySelector('h3').textContent.includes('2 gebündelte Verbindungen')`,'Pair did not expand to two actual evidence rows');
 const bundle=await shown();
 for(const expected of ['Freiwilliges Beispiel','可选示例','Lernreihenfolge','学习顺序','Eine Jacke umtauschen','换一件夹克','Beim Bäcker vorbestellen','向面包店预订'])assert.ok(bundle.includes(expected),`Pair evidence missing ${expected}`);
 async function checkOptional(showBoth){
   const copy=await shown();
   for(const expected of ['Freiwilliges Beispiel','可选示例','Nächste Einkaufssituation öffnen: beim Bäcker bestellen.','进入下一个购物场景：向面包店预订。'])assert.ok(copy.includes(expected),`Optional reason missing ${expected}`);
   assert.equal(copy.includes('Lernreihenfolge'),showBoth,'Optional and sequence types incorrectly combined');
   const endpoints=await ev(`[...${note}.querySelectorAll('.v4-search-entrances')][0]?.innerText`);
   assert.ok(endpoints?.includes('Eine Jacke umtauschen')&&endpoints.includes('Beim Bäcker vorbestellen')&&endpoints.includes('→'),'Directional endpoints are wrong');
   await eventually(`[...${note}.querySelectorAll('a')].some(a=>a.innerText.includes('Freiwilliges Beispiel öffnen')&&new URL(a.href).hash===${Q(targetHash)})`,'Optional example route missing');
 }
 await click(cross);
 await eventually(`! ${note}.hidden&&${note}.querySelector('h3').textContent.includes('1 gebündelte Verbindung')`,'Mixed pair not narrowed by cross filter');
 await checkOptional(false);
 await click(cross);
 await viaPicker(sequence);
 assert.match(await shown(),/Lernreihenfolge/);
 assert.doesNotMatch(await shown(),/Freiwilliges Beispiel/);
 await click(cross);
 assert.equal(await ev(`${note}.hidden`),true,'Cross-only filter retained non-cross hot edge');
 await click(cross);
 // The former grammar fixture now has six cross-links by reviewed data.
 // Use stage4 response/people, the actual one-sequence-only branch, and
 // verify eligibility before testing the empty filter.
 const group='#graph [data-step-group-node="sgrp:4:response"]';
 await eventually(isVisible(group),'No transfer response group');
 await ev(`${$(group)}.focus()`);await key('Enter',13);
 await eventually(`${g}.dataset.stepGroup==='sgrp:4:response'&&${g}.dataset.level==='2'`,'No accessible transfer branch');
 await click('[data-pilot-pick-group="f:menschen"]');
 await eventually(`${g}.dataset.pilotGroup==='f:menschen'&&!!${$(picker)}&&! ${$(picker)}.hidden`,'No accessible transfer/people relation picker');
 if(!await ev(`${$(picker)}.open`))await click(picker+' summary');
 assert.deepEqual(await ev(`[...${$(select)}.options].map(o=>o.value).filter(Boolean)`),['inventory:f3ae01bfc894e249b3'],'Expected the exact sole sequence before applying the cross-only filter');
 // Force a real visual viewport resize while the one exact relation picker
 // is open and selected. Geometry reflow must not replace this live control.
 await ev(`window.__activeRelationPicker=${$(picker)};${$(select)}.value='inventory:f3ae01bfc894e249b3';${$(select)}.dispatchEvent(new Event('change',{bubbles:true}));${$(select)}.focus();window.__previousMapWidth=${g}.querySelector(':scope > svg').getBoundingClientRect().width`);
 await metrics(360,800);
 await eventually(`${g}.querySelector(':scope > svg').getBoundingClientRect().width!==window.__previousMapWidth&&Number(${g}.querySelector(':scope > svg').viewBox.baseVal.width.toFixed(2))===Number(${g}.querySelector(':scope > svg').getBoundingClientRect().width.toFixed(2))`,'Resized graph geometry was not rendered');
 assert.ok(await ev(`window.__activeRelationPicker===${$(picker)}&&${$(picker)}.open&&${$(select)}.value==='inventory:f3ae01bfc894e249b3'&&document.activeElement===${$(select)}`),'Geometry-only resize replaced picker or lost its open/selection/focus state');
 await click(cross);
 const empty=picker+' [data-v4-edge-empty]';
 await eventually(`${isVisible(empty)}&&${$(empty)}.innerText.includes('keine Querverbindungen')&&${$(empty)}.innerText.includes('此视图没有跨主题关联。')`,'No bilingual empty state in branch with only sequence relation');
 await click(empty+' button');
 await eventually(`! ${$(cross)}.checked&&${isVisible(select)}&&document.activeElement===${$(select)}`,'Empty state action did not clear filter and restore focus');
 assert.deepEqual(await ev(`[...${$(select)}.options].map(o=>o.value).filter(Boolean)`),['inventory:f3ae01bfc894e249b3'],'Recovered relation is not the original sequence');
 await click('#zoom-reset');
 await eventually(`${g}.dataset.level==='1'&&!!${$(line)}`,'Could not return to bundled overview');
 await viaPicker(optional);
 await checkOptional(false);
 const act=edge+' a[href*="einkaufen-schreiben-backwaren"]';
 await click(act);
 await eventually(`location.hash===${Q(targetHash)}&&${isVisible('#inhalt [data-skill-view="einkaufen-schreiben-backwaren"]')}`,'Optional example did not open actual lesson',15000);
 assert.deepEqual(exceptions,[],'Uncaught browser exceptions');
 console.log('T21 Chrome targeted: one 2-relation SVG pair opens 2 evidenced relations; exact bilingual optional reason/endpoints, cross-only leaves 1, real picker sequence/focus, bilingual empty recovery with focus, optional action opens original task. Not full 105-case coverage.');
} finally {
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
