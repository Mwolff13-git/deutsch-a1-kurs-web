// Read-only source QA. PASS means the reported defect was reproduced, not fixed.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]||'.');
const {chromium}=createRequire(path.join(dir,'package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
   const url=new URL(req.url,'http://localhost'),rel=decodeURIComponent(url.pathname.slice(1));
   const file=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
   if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
   const body=await readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+'/';
let browser;
const release=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
   const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(home);
   await page.locator('.lesson-bar button').nth(13).waitFor();
   await page.locator('[data-mode=free]').click();
   const selects=page.locator('.free-clock-field select');
   const setTime=async(h,m)=>{
     await selects.nth(0).selectOption(String(h));
     await selects.nth(1).selectOption(String(m));
   };
   await setTime(7,59);
   await page.getByRole('button',{name:/Stundenzeiger/}).click();
   const face=page.locator('.free-clock-face');
   await face.scrollIntoViewIfNeeded();
   const box=await face.boundingBox();assert.ok(box);
   const cx=box.x+box.width/2,cy=box.y+box.height/2;
   const a=(7+59/60)*Math.PI/6;
   const point=r=>({x:cx+Math.sin(a)*box.width*r/100,y:cy-Math.cos(a)*box.height*r/100});
   const from=point(14),to=point(20);
   // Verify the real painted hit target. Moving only radially must not change time.
   assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-hand]')?.dataset.hand,from),'hour');
   await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(to.x,to.y);await page.mouse.up();
   assert.equal(await page.locator('.dial-readout time').innerText(),'08:59','known hour jump no longer reproduced');
   console.log('REPRO '+width+'px: 07:59 radial hour drag on same painted ray jumps to 08:59 (wrong).');
   await setTime(0,0);
   await page.getByRole('button',{name:/Stundenzeiger/}).click();
   await face.scrollIntoViewIfNeeded();
   const b=await face.boundingBox(),overlap={x:b.x+b.width/2,y:b.y+b.height*.35};
   assert.equal(await face.getAttribute('data-active-hand'),'hour');
   assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-hand]')?.dataset.hand,overlap),'minute');
   await page.mouse.click(overlap.x,overlap.y);
   assert.equal(await face.getAttribute('data-active-hand'),'minute','known overlap issue no longer reproduced');
   console.log('REPRO '+width+'px: 00:00 selected Stundenzeiger, tap coincident hands silently changes to Minutenzeiger (wrong).');
   assert.deepEqual(errors,[]);await context.close();
 }
 // Catalogue failure on Free screen: use a real browser network interception only for the one failing request.
 {
   const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
   const seen=release(),permit=release();let requests=0;
   await page.route('**/inhalte/module.json',async route=>{requests++;seen.resolve();await permit.promise;await route.abort('failed');});
   try{
     await page.goto(home);await seen.promise;
     await page.locator('[data-mode=free]').click();
     assert.equal(await page.locator('[data-mode=learn]').isDisabled(),true);
     assert.equal(await page.locator('[data-mode=quiz]').isDisabled(),true);
     const failed=page.waitForEvent('requestfailed',{predicate:r=>r.url().endsWith('/inhalte/module.json')});
     permit.resolve();await failed;await wait(500);
     assert.equal(await page.locator('[data-mode=learn]').isDisabled(),true);
     assert.equal(await page.locator('[data-mode=quiz]').isDisabled(),true);
     assert.equal(await page.getByRole('button',{name:/Lektionen erneut laden/}).count(),0);
     assert.equal(await page.getByRole('alert').count(),0);
     assert.equal(requests,1);
     console.log('REPRO standalone lesson catalogue network failure on Free: Learn/Hörquiz stay disabled, no error or retry on that screen, no automatic second request.');
   }finally{permit.resolve();await context.close();}
 }
 // A stalled free-clock recording index is a reused pending fetch. This observes <2s only;
 // absence of a bounded timeout/abort is a separately reviewed source fact.
 {
   const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
   const seen=release(),permit=release();let requests=0;
   await page.route('**/medien/freie-uhr/index.json*',async route=>{requests++;seen.resolve();await permit.promise;await route.abort('failed').catch(()=>{});});
   try{
     await page.goto(home);await page.locator('.lesson-bar button').nth(13).waitFor();
     await page.locator('[data-mode=free]').click();await seen.promise;
     await page.locator('[data-mode=learn]').click();
     await page.locator('[data-mode=free]').click();await wait(750);
     assert.equal(requests,1);
     assert.match(await page.locator('.free-audio-status').innerText(),/Aufnahmen werden geladen/);
     assert.equal(await page.getByRole('button',{name:/Aufnahmen erneut laden/}).count(),0);
     console.log('OBSERVED standalone stalled index after Free→Learn→Free: one pending request reused, loading notice remains, no retry; no infinite-duration assertion from short browser observation.');
   }finally{permit.resolve();await context.close();}
 }
}finally{await browser?.close();server.close();}
