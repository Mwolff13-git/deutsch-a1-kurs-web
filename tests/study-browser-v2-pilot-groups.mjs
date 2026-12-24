#!/usr/bin/env node
// A09/A10 Pilot: exercise routes from map and list using the actual built course.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-pilot-groups.mjs /path/to/built-course [--smoke]
// T12a actual CDP touch (not hardware): append --touch=320 or --touch=390
// and optionally --large-font. Run all four combinations. Unlike the keyboard
// test, use the explicitly offered list when a full 44px map grid does not fit.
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
const smoke=process.argv.includes('--smoke');
const touchArg=process.argv.find(value=>value.startsWith('--touch='));
const touchWidth=touchArg?Number(touchArg.split('=')[1]):null;
assert.ok(touchWidth===null||[320,390].includes(touchWidth),'Use --touch=320 or --touch=390');
const largeFont=process.argv.includes('--large-font');
assert.ok(!largeFont||touchWidth!==null,'--large-font is only supported with --touch');
const payload=JSON.parse(await fs.readFile(path.join(dir,'lernnetz-release.json'),'utf8'));
const {pilotDisplayMetadata:data}=await import(new URL('../modules/study/network-v2-pilot-metadata.js',import.meta.url));
const {createV4Index}=await import(new URL('../modules/study/network-v4-data.js',import.meta.url));
const index=createV4Index(Object.fromEntries(await Promise.all(['overview','catalog','relations'].map(async key=>[key,JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/network-v4/'+key+'.json'),'utf8'))]))));
const map='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2';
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
 const diagnostic=selector=>ev(`(()=>{
   const target=${$(selector)},svg=document.querySelector('#graph > svg'),g=${graph};
   const box=n=>n?Object.fromEntries(['x','y','width','height'].map(k=>[k,n.getBoundingClientRect()[k]])):null;
   const item=n=>n?{id:n.dataset.networkNode??n.dataset.v4ListNode??n.id,tab:n.getAttribute('tabindex'),hidden:n.getAttribute('aria-hidden'),rect:box(n)}:null;
   const state=JSON.parse(sessionStorage.getItem('a1-kurs-lernnetz-v4:all-v2')??'null');
   const current=state?.views?.[g?.dataset.viewMode]?.frame;
   return {target:item(target),active:item(document.activeElement),graph:g?{...g.dataset}:null,svg:box(svg),
     map:[...(svg?.querySelectorAll('[data-pilot-id]')??[])].map(n=>({pilot:n.dataset.pilotId,...item(n)})),
     camera:current?.camera,viewport:current?.viewport,scroll:[scrollX,scrollY],inner:[innerWidth,innerHeight],
     visual:[visualViewport?.width,visualViewport?.height],fallback:document.querySelector('.v2-pilot-space')?.hidden===false};
 })()`);
 const tapKey=async selector=>{
   try{
     const mapTarget=selector.startsWith('#graph > svg ');
     const visible=`!!${$(selector)}?.getClientRects().length${mapTarget?`&&${$(selector)}.getAttribute('tabindex')==='0'&&${$(selector)}.getAttribute('aria-hidden')!=='true'`:''}`;
     if(mapTarget&&!await ev(visible)){
       // A deliberately panned or restored camera may need the learner's
       // visible fit control; this must still make the exact node focusable.
       await click('[data-v5-branch-fit]');
     }
     await eventually(visible,'Hidden/non-focusable pilot control '+selector);
     const now=await ev(`${$(selector)}.scrollIntoView({block:'center',inline:'nearest'});${$(selector)}.focus({preventScroll:true});document.activeElement===${$(selector)}`);
     assert.equal(now,true,'Target cannot be focused immediately: '+selector);
     // Catch a stale selection callback stealing focus in the next paint.
     await ev('new Promise(resolve=>requestAnimationFrame(()=>resolve(true)))');
     assert.equal(await ev(`document.activeElement===${$(selector)}`),true,'Focus did not survive repaint: '+selector);
     await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
     await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
   }catch(error){console.error('PILOT_FOCUS_DIAGNOSTIC '+JSON.stringify(await diagnostic(selector)));throw error;}
 };
 // Dispatch trusted touch down/up at a coordinate whose actual hit is the
 // intended control. Scroll into view only; no synthetic click/focus here.
 const tapTouch=async selector=>{
   try{
     const point=await eventually(`(()=>{
       const el=${$(selector)};if(!el?.getClientRects().length)return null;
       const target=el.namespaceURI==='http://www.w3.org/2000/svg'?el.firstElementChild:el;
       for(const block of ['center','start','end']){
         target.scrollIntoView({block,inline:'nearest',behavior:'instant'});
         const r=target.getBoundingClientRect();
         for(const [xf,yf] of [[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]]){
           const x=r.left+r.width*xf,y=r.top+r.height*yf;
           if(el.contains(document.elementFromPoint(x,y)))return {x,y};
         }
       }
       return null;
     })()`,'No reachable touch point '+selector);
     await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1,radiusX:1,radiusY:1}]});
     await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }catch(error){console.error('PILOT_TOUCH_DIAGNOSTIC '+JSON.stringify(await diagnostic(selector)));throw error;}
 };
 const listOpen=()=>ev("document.querySelector('#zoom-courses').getAttribute('aria-expanded')==='true'");
 const ensureList=async(fallback=false)=>{
   if(await listOpen()){
     if(!touchWidth||!fallback)return;
     await tapTouch('#zoom-courses');
     await eventually(`${$('#zoom-courses')}.getAttribute("aria-expanded")==="false"`,'List toggle did not close by touch');
   }
   if(touchWidth)await tapTouch(fallback?'.v2-pilot-space button':'#zoom-courses');
   else await click('#zoom-courses');
   await eventually(`${$('#zoom-courses')}.getAttribute("aria-expanded")==="true"`,'List did not open');
 };
 const layoutReady=()=>ev(`(async()=>{
   if(document.fonts)await document.fonts.ready;
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   return true;
 })()`);
 const renderTitle=({kartentitel,titel})=>kartentitel??titel;
 const normalize=s=>s.replace(/\s+/g,' ').trim();
 const sameLanguage=(actual,expected,lang)=>lang==='zh'?actual.replace(/\s+/g,'')===expected.replace(/\s+/g,''):normalize(actual)===normalize(expected);
 const pageTargets=async(pageRows)=>{
   const rendered=await ev(`(()=>{
     const root=document.querySelector('#graph > svg'),r=root.getBoundingClientRect(),normalize=s=>s.replace(/\\s+/g,' ').trim();
     const bounds=node=>{const b=node.getBoundingClientRect();return {x:b.x-r.x,y:b.y-r.y,w:b.width,h:b.height};};
     const rows=[...document.querySelectorAll('#zoom-course [data-pilot-id]')].map(n=>{
       const label=n.querySelector('strong');return {id:n.dataset.pilotId,de:normalize(label?.firstChild?.textContent??''),
         zh:normalize(label?.querySelector('[lang=zh-Hans]')?.textContent??''),
         controls:[...n.querySelectorAll('button,a')].map(c=>({bounds:bounds(c),name:c.getAttribute('aria-label')}))};
     });
     const map=[...root.querySelectorAll('[data-pilot-id][data-v2-pilot-hit]')].map(n=>{
       const texts=[...n.querySelectorAll('text.v2-pilot-label')];
       return {id:n.dataset.pilotId,hit:bounds(n.firstElementChild),name:n.getAttribute('aria-label'),
         de:texts.filter(t=>!t.hasAttribute('lang')).map(t=>t.textContent).join(' '),
         zh:texts.filter(t=>t.getAttribute('lang')==='zh-Hans').map(t=>t.textContent).join(''),
         text:texts.map(t=>({bounds:bounds(t),size:parseFloat(getComputedStyle(t).fontSize),zh:t.getAttribute('lang')==='zh-Hans'}))};
     });
     const hint=document.querySelector('.v2-pilot-space'),button=hint.querySelector('button');
     return {rows,map,canvas:[r.width,r.height],viewport:[innerWidth,innerHeight],font:parseFloat(getComputedStyle(document.documentElement).fontSize),
       interaction:document.querySelector('#graph').dataset.v2Interaction,fallback:!hint.hidden,
       fallbackLabel:button.textContent,fallbackZh:!!button.querySelector('[lang=zh-Hans]'),
       allMapRows:[...root.querySelectorAll('[data-pilot-id]')].map(n=>n.dataset.pilotId)};
   })()`);
   const ids=pageRows.map(row=>row.id),rootFont=largeFont?20:16;
   assert.ok(rendered.canvas[0]>100&&rendered.canvas[1]>100,'Measured SVG is not the actual network canvas: '+JSON.stringify(rendered.canvas));
   assert.equal(rendered.viewport[0],touchWidth,'Viewport was not the requested CSS width');
   assert.equal(rendered.font,rootFont,'Root font was not the requested setting');
   assert.deepEqual(rendered.rows.map(n=>n.id),ids,'T12a list membership differs');
   assert.ok(['a','b'].includes(rendered.interaction),'Pilot interaction was not activated');
   const fallback=rendered.fallback;
   if(!fallback)assert.deepEqual(rendered.map.map(n=>n.id),ids,'Full map omitted a 44px touch target '+JSON.stringify({canvas:rendered.canvas,viewport:rendered.viewport,allMapRows:rendered.allMapRows,interaction:rendered.interaction}));
   else assert.ok(rendered.fallbackLabel.includes('Liste')&&rendered.fallbackZh,'Missing explicit bilingual list fallback');
   for(const lang of ['de','zh'])assert.equal(new Set(pageRows.map(row=>renderTitle(row)[lang])).size,ids.length,'Indistinct '+lang+' targets');
   const inside=({x,y,w,h})=>x>=-.1&&y>=-.1&&x+w<=rendered.canvas[0]+.1&&y+h<=rendered.canvas[1]+.1;
   const overlaps=(a,b)=>Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>.1&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>.1;
   for(const [i,row] of pageRows.entries()){
     const label=renderTitle(row),v=rendered.rows[i];
     for(const lang of ['de','zh'])assert.ok(sameLanguage(v[lang],label[lang],lang),'Incorrect displayed list title '+row.id+'/'+lang);
     assert.equal(v.controls.length,2);
     for(const c of v.controls){
       assert.ok(c.bounds.w>=43.95&&c.bounds.h>=43.95,'List action under 44px '+row.id);
       assert.ok(c.name?.includes(label.de)&&c.name?.includes(label.zh),'List action name not contextual '+row.id);
     }
     if(!fallback){
       const p=rendered.map[i];
       assert.ok(p.hit.w>=43.95&&p.hit.h>=43.95&&inside(p.hit),'Clipped or undersized grid target '+row.id);
       for(const lang of ['de','zh'])assert.ok(sameLanguage(p[lang],label[lang],lang),'Truncated or missing map title '+row.id+'/'+lang);
       assert.ok(p.name?.includes(label.de)&&p.name?.includes(label.zh),'Map name not contextual '+row.id);
       assert.ok(p.text.every(t=>inside(t.bounds)&&t.size>=(t.zh?13:15)*rootFont/16),'Map title clipped or below minimum font '+row.id);
       for(const q of rendered.map.slice(i+1)){
         assert.equal(overlaps(p.hit,q.hit),false,'Map targets overlap '+row.id+'/'+q.id);
         assert.ok(p.text.every(t=>q.text.every(u=>!overlaps(t.bounds,u.bounds))),'Map labels overlap '+row.id+'/'+q.id);
       }
     }
   }
   return fallback;
 };
 const launch=async(branch,group,page,row,which)=>{
   const key=branch==='lesen'?row.knoten:row.kurs_id,n=index.get(key);
   assert.ok(n?.href, 'Missing canonical original '+row.id);
   const url=new URL(n.href,home),id=url.hash.split('/').at(-1);
   const expected=branch==='lesen'?(url.hash.startsWith('#lernweg/pilot-zug/')?'[data-pilot-step="'+id+'"]':'[data-skill-view="'+id+'"]'):
     '[data-course-set="'+n.setId+'"][data-course-entry="'+n.entryId+'"]';
   const selector=which==='list'?'#zoom-course [data-pilot-id="'+row.id+'"] a':'#graph > svg [data-pilot-id="'+row.id+'"]';
   await (touchWidth?tapTouch:tapKey)(selector);
   await eventually(`location.hash===${Q(url.hash)}&&!!${$(expected)}&&!!document.querySelector('#inhalt article .study-answer')`,'Original not opened '+row.id+' '+which);
   assert.equal(await ev("new URL(location.href).searchParams.get('netz-gruppen')"),'v2');
   const back='[data-course-nav] [data-course-link="lernnetz"]';
   await (touchWidth?tapTouch:tapKey)(back);await loaded(branch,group,page);
   await eventually(`document.activeElement?.dataset.networkNode===${Q(key)}||document.activeElement?.dataset.v4ListNode===${Q(key)}`,
      'Return focus did not match '+row.id+' '+which);
 };
 const find=async(title,id)=>{
   await ev(`${$('#search-input')}.value=${Q(title)};${$('#search-input')}.dispatchEvent(new Event('input',{bubbles:true}));`);
   const sel='[data-v4-search-id="'+id+'"]';
   await eventually(`!!${$(sel)}`,'Bilingual pilot result unavailable: '+title);
   return sel;
 };
 await cdp('Page.enable');await cdp('Runtime.enable');await metrics(touchWidth??390,touchWidth===320?568:844);
 if(touchWidth){
   await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
   if(largeFont)await cdp('Page.addScriptToEvaluateOnNewDocument',{
     source:"document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.fontSize='20px';},{once:true});"
   });
 }
 await open(map);await ready();
 // Navigate from the normal public entry with the explicit draft switch.
 await click('[data-pilot-entry="treffen"]');await loaded('treffen');
 let tested=0,passages=0,mapTaps=0,listTaps=0,fallbackRows=0;
 for(const key of ['treffen','lesen']){
   if(key==='lesen'){
     // A mode can resume its own previous focus or carry the current
     // canonical focus. The pilot entry is intentionally root-only.
     await selectMode('steps');await goOverview('steps');
     await click('[data-pilot-entry="lesen"]');await loaded('lesen');
   }
   assert.equal(await ev(`document.querySelectorAll('#selection [data-pilot-pick-group]').length`),6);
   for(const group of data[key].gruppen){
     await click('[data-pilot-pick-group="'+group.id+'"]');
     const pages=Math.ceil(group.eintraege.length/6);
     for(let page=0;page<pages;page++){
       await loaded(key,group.id,page);await layoutReady();
       const beforeOpen=touchWidth!==null&&await ev("!document.querySelector('.v2-pilot-space').hidden");
       await ensureList(beforeOpen);
       await layoutReady();
       const pageRows=group.eintraege.slice(page*6,(page+1)*6);
       const ids=pageRows.map(r=>r.id);
       assert.deepEqual(await entries('#zoom-course [data-pilot-id]'),ids,`List order: ${key}/${group.id}/${page}`);
       // The list toggle changes the toolbar caption and can change canvas
       // height. Do not compare pre-toggle fallback state to post-toggle hits.
       const fallback=touchWidth?await pageTargets(pageRows):false;
       if(!touchWidth)assert.deepEqual([...(await entries('#graph > svg [data-pilot-id]'))].sort(),[...ids].sort(),`Map membership: ${key}/${group.id}/${page}`);
       for(const row of smoke?(page===0?[pageRows[0]]:[]):pageRows){
         if(!fallback){await launch(key,group.id,page,row,'map');passages++;if(touchWidth)mapTaps++;}
         else fallbackRows++;
         await launch(key,group.id,page,row,'list');passages++;if(touchWidth)listTaps++;
       }
       tested+=ids.length;
       if(page+1<pages){
         const next=group.eintraege.slice((page+1)*6,(page+2)*6).map(r=>r.id);
         // Sample in the SAME browser evaluation as the page change, before
         // an animation frame can hide stale interactive SVG membership.
         const actual=await ev(`document.querySelector('[data-pilot-page-next]').click();({page:Number(${graph}.dataset.pilotPage), map:[...document.querySelectorAll('#graph > svg [data-pilot-id]')].map(n=>n.dataset.pilotId).sort(), list:[...document.querySelectorAll('#zoom-course [data-pilot-id]')].map(n=>n.dataset.pilotId)})`);
         assert.deepEqual({page:actual.page,list:actual.list},{page:page+1,list:next},`Atomic pilot page: ${key}/${group.id}/${page+1}`);
         assert.ok(touchWidth?actual.map.every(id=>next.includes(id)):JSON.stringify(actual.map)===JSON.stringify([...next].sort()),
           `Atomic pilot map membership: ${key}/${group.id}/${page+1}`);
       }
     }
     await click('[data-pilot-group-parent]');await loaded(key);
   }
   console.log('PASS distinct='+tested+' exact map/list routes and returns executed='+passages);
 }
 assert.equal(tested,132);
 if(touchWidth){
   if(!smoke){assert.equal(listTaps,132);assert.equal(mapTaps+fallbackRows,132);
     if(touchWidth===390&&!largeFont)assert.ok(mapTaps>0,'No actual map touch targets exercised in the primary Android viewport');
   }
   assert.equal(passages,mapTaps+listTaps);
   console.log('T12A_TOUCH '+JSON.stringify({width:touchWidth,height:touchWidth===320?568:844,font:largeFont?20:16,smoke,
     physicalDevice:false,tested,mapTaps,listTaps,fallbackRows,release:payload.version}));
 }else if(!smoke)assert.equal(passages,264);
 // Search results use the same reviewed display metadata, open its context,
 // and stay independent of the course exercise's original terms and data.
 for(const [q,id,group] of [
   ['Ankunft finden','zug-ankunft-lesen','zugfahrt'],['找出到达时间','zug-ankunft-lesen','zugfahrt'],
   ['Abfahrt finden','zug-abfahrt-lesen','zugfahrt'],['找出发车时间','zug-abfahrt-lesen','zugfahrt'],
   ['Telefonnummer finden','zug-telefonnummer','zahlen-uhrzeit'],['辨认电话号码','zug-telefonnummer','zahlen-uhrzeit'],
   ['Verabredung verstehen','zug-zeit-umrechnen','zahlen-uhrzeit'],['读懂见面时间','zug-zeit-umrechnen','zahlen-uhrzeit']
 ]){await click(await find(q,id));await loaded('lesen',group);}
 await selectMode('themes');
 for(const group of data.treffen.gruppen){
   for(const [i,row] of group.eintraege.entries()){
     if(!row.kartentitel)continue;
     for(const query of Object.values(row.kartentitel)){
       const result=await find(query,row.kurs_id);
       const title=await ev(`${$(result)}.textContent`);
       assert.ok(title.includes(row.kartentitel.de)&&title.includes(row.kartentitel.zh),'Search result did not show contextual title '+row.id);
       await click(result);await loaded('treffen',group.id,Math.floor(i/6));
     }
   }
 }
 for(const [pkg,witness] of [['P04','M010'],['P29','M090'],['P36','M102'],['P37','M104']]){
   const all=data.treffen.gruppen.flatMap(g=>g.eintraege.map(r=>({g:g.id,r})));
   const {g,r}=all.find(x=>x.r.id===witness);
   await click(await find(r.titel.de,r.kurs_id));
   const page=Math.floor(data.treffen.gruppen.find(x=>x.id===g).eintraege.findIndex(x=>x.id===witness)/6);
   await loaded('treffen',g,page);
   const original='[data-pilot-whole-map="'+data.treffen.pakete[pkg].knoten+'"]';
   await ev("document.querySelector('[data-pilot-package-links]').open=true");
   await click(original);
   await eventually(`${graph}.dataset.focusId===${Q(data.treffen.pakete[pkg].knoten)}&&!${graph}.dataset.pilotBranch`,'Whole original package missing '+pkg);
   await click('[data-v2-map-back]');await loaded('treffen',g,page);
   assert.ok((await entries('#zoom-course [data-pilot-id]')).includes(witness),'Scoped page lost '+pkg);
 }
 await open('faehigkeiten-baum.html?netz-v4=all');await ready();
 assert.equal(await ev(`Boolean(${graph}.dataset.pilotBranch||document.querySelector('[data-pilot-entry]'))`),false,'Opt-in pilot escaped its flag');
 assert.deepEqual(exceptions.map(x=>x.text),[],'Uncaught browser exceptions');
 console.log('PASS T13/T14 pilot source and menu parity; exact original package contexts; release '+payload.version+'; '+(smoke?'representative routes only':passages+' UI routes/returns'));
}catch(error){console.error(error);process.exitCode=1;}
finally{
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();
 await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
