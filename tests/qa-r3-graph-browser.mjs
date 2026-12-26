// Actual built-runtime regression for R3 graph corrections.
// CHROMIUM=/path/to/chrome node tests/qa-r3-graph-browser.mjs .
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'),prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,'http://localhost');
  if(!url.pathname.startsWith(prefix))return res.writeHead(404).end();
  const rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const file=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
  const bytes=await readFile(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':bytes.length,'Cache-Control':'no-store'}).end(bytes);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const home='http://127.0.0.1:'+server.address().port+prefix;
const map=home+'faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-schritte=v3&netz-gesten=b';
const sessionKey='a1-kurs-lernnetz-v4:all-v2-full-v3';
const readingGroup='sgrp:3:reading';
const waitHealthy=page=>page.waitForFunction(()=>document.querySelector('#graph')?.dataset.stepExpansionRevision==='4'&&
 document.querySelector('#graph').dataset.v4Scope==='complete'&&document.querySelector('[data-step-target-total]')?.dataset.stepTargetTotal==='259');
const saved=page=>page.evaluate(key=>sessionStorage.getItem(key),sessionKey);
const notice=page=>page.locator('[data-v4-partial-scope]');
let browser;
try {
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390])for(const variant of ['b','a']){
  const ctx=await browser.newContext({viewport:{width,height:844}});
  const page=await ctx.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try {
    await page.goto(map.replace(/netz-gesten=b$/,'netz-gesten='+variant));await waitHealthy(page);
    await page.locator('[data-v4-mode=themes]').click();
    await page.waitForFunction(()=>document.querySelector('#graph').dataset.viewMode==='themes');
    await page.locator('[data-network-node="t:person"]').press('Enter');
    await page.waitForFunction(()=>document.querySelector('#graph').dataset.focusId==='t:person'&&!document.querySelector('#graph').hasAttribute('data-v4-focus-transition'));
    assert.equal(await page.locator('#graph').getAttribute('data-zoom-gesture'),variant);
    await page.waitForFunction(()=>!!document.querySelector('[data-node-kind=subtopic] .v4-label'));
    // Ensure the same point is a real, named and non-overlapping subtopic.
    const target=await page.evaluate(()=>{
      const svg=document.querySelector('#graph > svg'),box=svg.getBoundingClientRect();
      for(const g of svg.querySelectorAll('[data-node-kind=subtopic]:not([aria-hidden="true"])')){
        const dot=g.querySelector('.v4-dot');
        if(!dot||!g.querySelector('.v4-label'))continue;
        const x=Number(dot.getAttribute('cx')),y=Number(dot.getAttribute('cy'));
        const peers=[...svg.querySelectorAll('[data-network-node]:not([aria-hidden="true"]) .v4-dot')].filter(node=>node!==dot);
        if(peers.some(node=>Math.hypot(x-Number(node.getAttribute('cx')),y-Number(node.getAttribute('cy')))<2))continue;
        if(x>=8&&x<=box.width-8&&y>=8&&y<=box.height-8)return {id:g.dataset.networkNode,x:box.left+x,y:box.top+y};
      }
      return null;
    });assert.ok(target,'named subtopic in the real zoom surface');
    await page.waitForFunction(key=>JSON.parse(sessionStorage.getItem(key)??'null')?.views?.themes?.frame?.focus==='t:person',sessionKey);
    const before=JSON.parse(await saved(page)).views.themes.frame.camera.z;
    const depth=await page.locator('#graph').getAttribute('data-level');
    // Chromium trackpad zoom is Ctrl+wheel; use the actual installed
    // WheelEvent listener at the rendered node's exact center.
    const prevented=await page.evaluate(({x,y})=>!document.querySelector('#graph > svg').dispatchEvent(new WheelEvent('wheel',{ctrlKey:true,deltaY:-100,clientX:x,clientY:y,cancelable:true,bubbles:true})),target);
    assert.equal(prevented,true);
    if(variant==='b'){
      await page.waitForFunction(({key,prior})=>JSON.parse(sessionStorage.getItem(key)??'null')?.views?.themes?.frame?.camera?.z>prior,{key:sessionKey,prior:before});
      assert.equal(await page.locator('#graph').getAttribute('data-focus-id'),'t:person');
      assert.equal(await page.locator('#graph').getAttribute('data-level'),depth);
      // A direct keyboard activation still changes branch in B.
      await page.locator('[data-network-node="'+target.id+'"]').press('Enter');
      await page.waitForFunction(id=>document.querySelector('#graph').dataset.focusId===id,target.id);
    }else{
      // The same named look-ahead node remains a semantic shortcut in A.
      await page.waitForFunction(id=>document.querySelector('#graph').dataset.focusId===id,target.id);
    }
    assert.deepEqual(errors,[]);
    console.log(width+'px '+variant+' actual Ctrl+wheel: '+(variant==='b'?'optical only, explicit activation works':'semantic branch navigation'));
  } finally {await ctx.close();}
 }
 for(const failure of ['network-v2-pilot.js','network-step-expansion-v4-data.js']){
   const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
   const page=await ctx.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   let blocked=0,pattern='**/modules/study/'+failure;
   try {
     // Start from a real persisted, previously healthy map to ensure a
     // temporarily reduced view cannot overwrite the good navigation state.
     await page.goto(map);await waitHealthy(page);
     assert.equal(await notice(page).isVisible(),false);
     await page.waitForFunction(key=>Boolean(sessionStorage.getItem(key)),sessionKey);
     const completeState=await saved(page);
     const fault=route=>{blocked++;return route.fulfill({status:404,contentType:'text/plain',body:'synthetic optional-layer unavailability'});};
     await page.route(pattern,fault);
     await page.reload();
     const semanticFailure=failure==='network-v2-pilot.js',revision=semanticFailure?'4':'3',reason=semanticFailure?'semantic':'expansion';
     await page.waitForFunction(({r,reason})=>{
       const g=document.querySelector('#graph'),v=document.querySelector('[data-v4-partial-scope]');
       return g?.dataset.stepExpansionRevision===r&&g.dataset.v4Scope==='reduced'&&!v?.hidden&&v?.dataset.v4PartialReasons===reason;
     },{r:revision,reason});
     assert.ok(blocked,failure);
     await notice(page).waitFor({state:'visible'});
     assert.match(await notice(page).textContent(),/reduzierte Ansicht/);
     assert.match(await notice(page).textContent(),/精简视图/);
     assert.match(await page.locator('.v4-preview-scope').textContent(),/reduzierter Ansicht/);
     assert.doesNotMatch(await page.locator('.v4-preview-scope').textContent(),/Gesamtes Lernnetz|完整学习网络/);
     assert.equal(await page.locator('[data-release-error],[data-v4-retry],[data-full-metadata-unavailable]').count(),0);
     await page.waitForFunction(count=>document.querySelector('[data-step-target-total]')?.dataset.stepTargetTotal===count,semanticFailure?'259':'216');
     await page.waitForFunction(()=>!!document.querySelector('[data-step-group-node="sgrp:3:reading"]'));
     await page.locator('[data-step-group-node="'+readingGroup+'"]').dispatchEvent('keydown',{key:'Enter',bubbles:true});
     await page.waitForFunction(()=>document.querySelector('#graph')?.dataset.stepGroup==='sgrp:3:reading');
     if(semanticFailure)assert.equal(await page.locator('#graph').getAttribute('data-pilot-branch'),null);
     assert.equal(await notice(page).isVisible(),true);
     assert.equal(await saved(page),completeState,'reduction must not persist a pruned session');
     // Recovery must be an actual document navigation (not a retry of an
     // already rejected import promise in the same document).
     await page.unroute(pattern,fault);
     await Promise.all([page.waitForEvent('framenavigated',{predicate:frame=>frame===page.mainFrame()}),page.locator('[data-v4-retry-reload]').click()]);
     await waitHealthy(page);
     assert.equal(await notice(page).isVisible(),false);
     assert.match(await page.locator('.v4-preview-scope').textContent(),/Gesamtes Lernnetz/);
     await page.locator('[data-step-group-node="'+readingGroup+'"]').dispatchEvent('keydown',{key:'Enter',bubbles:true});
     await page.waitForFunction(()=>document.querySelector('#graph')?.dataset.stepGroup==='sgrp:3:reading'&&Boolean(document.querySelector('#graph')?.dataset.pilotBranch));
     assert.equal(await page.locator('#graph').getAttribute('data-pilot-branch'),'lesen');
     assert.deepEqual(errors,[]);
     console.log(failure+': reduced view clearly identified, available goals remain accessible; retry restores actual V4/reading family');
   }finally{await ctx.close();}
 }
 // Deliberately selecting the older view is not an implicit failed V4.
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 try{
   const page=await ctx.newPage();
   await page.goto(map.replace('&netz-schritte=v3',''));
   await page.waitForFunction(()=>!!document.querySelector('#graph')?.dataset.focusId);
   assert.equal(await notice(page).isVisible(),false);
   assert.equal(await page.locator('#graph').getAttribute('data-v4-scope'),'complete');
 }finally{await ctx.close();}
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
