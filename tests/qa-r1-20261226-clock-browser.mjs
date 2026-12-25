// Native Chromium on exact source modules (without release rebuild).
// Synthetic browser context only; real audio is the repo-pinned local WAV.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const course=resolve(process.argv[2]||'.'),standalone=process.argv[3]?resolve(process.argv[3]):null;
const counts={course:0,clock:0};
const mime={'.js':'text/javascript','.json':'application/json','.wav':'audio/wav','.mp3':'audio/mpeg','.html':'text/html','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://local'),[_,area,...parts]=url.pathname.split('/');
  const root=area==='course'?course:area==='clock'?standalone:null;
  if(!root)return res.writeHead(404).end();
  const rel=parts.join('/'),prefix=area==='course'?'uhr/':'';
  if(rel===prefix+'qa-r1-clock.html'){
   return res.writeHead(200,{'Content-Type':'text/html'}).end(`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./styles.css"><body><nav><button data-mode="learn">Lernen</button><button data-mode="free">Uhr frei einstellen</button><button data-mode="practice">Üben</button></nav><main id="inhalt"></main><script type="module" src="./modules/clock-ui.js"></script></body></html>`);
  }
  const full=resolve(root,rel);if(!full.startsWith(root+sep))return res.writeHead(404).end();
  let data=await readFile(full);
  if(rel===prefix+'inhalte/uhr-dialog-quiz.json'&&++counts[area]===1){
   const partial=JSON.parse(data);partial.stimuli=partial.stimuli.filter(x=>x.level===3).slice(0,1);data=Buffer.from(JSON.stringify(partial));
  }
  res.writeHead(200,{'Content-Length':data.length,'Content-Type':mime[extname(full)]||'application/octet-stream','Cache-Control':'no-cache'}).end(data);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
let browser;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const options={headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']};
 if(process.env.CHROMIUM||process.env.EDGE_PATH)options.executablePath=process.env.CHROMIUM||process.env.EDGE_PATH;
 browser=await chromium.launch(options);
 const errors=[];
 for(const area of standalone?['course','clock']:['course']){
  const context=await browser.newContext({viewport:{width:320,height:800},isMobile:true,hasTouch:true});
  try{
   const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
   const prefix=area==='course'?'uhr/':'',home=origin+'/'+area+'/'+prefix+'qa-r1-clock.html';
   // Actual integrated lesson audio is hosted by the standalone site; bind
   // only the exact test path to checked local bytes in this isolated context.
   if(area==='course'){
    const localRoot=standalone??resolve(course,'uhr');
    await page.route('https://mwolff13-git.github.io/deutsch-a1-web/medien/uhr/viertel-vor-acht-morgens.wav',async route=>{
     try{await route.fulfill({path:resolve(localRoot,'medien/uhr/viertel-vor-acht-morgens.wav'),contentType:'audio/wav'});}catch{await route.abort();}
    });
   }
   await page.goto(home);
   await page.locator('.clock-packages button').first().waitFor({state:'attached'});
   assert.equal(await page.locator('.clock-packages button').count(),14);
   // TM01 native touch on the long minute hit area crossing numeral 12.
   await page.locator('[data-mode=free]').click();
   const fields=page.locator('.free-clock-field select');
   await fields.nth(0).selectOption('9');await fields.nth(1).selectOption('0');
   await page.getByRole('button',{name:/Stundenzeiger/}).click();
   const face=page.locator('.free-clock-face');await face.scrollIntoViewIfNeeded();
   let box=await face.boundingBox(),x=box.x+box.width/2,y=box.y+box.height*.17;
   assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-hand]')?.dataset.hand,{x,y}),'minute');
   await page.touchscreen.tap(x,y);
   assert.equal(await page.locator('.dial-readout time').textContent(),'00:00');
   assert.equal(await face.getAttribute('data-active-hand'),'hour');
   await fields.nth(0).selectOption('21');await fields.nth(1).selectOption('0');
   await face.scrollIntoViewIfNeeded();box=await face.boundingBox();
   await page.touchscreen.tap(box.x+box.width/2,box.y+box.height*.17);
   assert.equal(await page.locator('.dial-readout time').textContent(),'12:00');
   console.log('PASS '+area+' native 320px touch: overlap numeral honors selected hour and AM/PM.');
   // TM02 real HTTP partial valid JSON, local failure, retry requires full 3.
   await page.locator('[data-mode=practice]').click();
   await page.getByRole('button',{name:/Zeit im Gespräch/}).click();
   const start=page.getByRole('button',{name:/Runde starten/});
   await page.locator('select').first().selectOption('3');await start.click();
   await page.getByRole('status').filter({hasText:/Aufgaben konnten nicht geladen/}).waitFor();
   assert.equal(await page.locator('[data-clock-practice-question]').count(),0);
   assert.equal(await start.isEnabled(),true);
   await start.click();await page.getByRole('heading',{name:/Aufgabe 1 \/ 3/}).waitFor();
   assert.equal(counts[area],2);
   console.log('PASS '+area+' actual partial dialogue HTTP failure and manual full-corpus retry.');
   // TM05 stable ordered numbering; learning page and quiz use same IDs.
   await page.locator('[data-mode=learn]').click();
   async function lesson(id){
    const b=page.locator('[data-clock-lesson-id="'+id+'"]');
    if(!await b.isVisible())await b.locator('xpath=..').locator('summary').click();
    await b.click();
   }
   await lesson('uhr-unterwegs');
   assert.match(await page.locator('main .counter').first().textContent(),/Übung 12 \/ 14/);
   await page.getByRole('button',{name:/Zum Hörquiz/}).click();
   assert.match(await page.locator('main .counter').first().textContent(),/Übung 12 \/ 14/);
   assert.match(await page.locator('.lesson-bar [aria-current=true]').textContent(),/^Lektion 12 · /);
   await page.locator('.lesson-bar').getByRole('button',{name:/^Lektion 13 · /}).click();
   assert.match(await page.locator('main .counter').first().textContent(),/Übung 13 \/ 14/);
   await page.locator('[data-mode=learn]').click();
   assert.equal(await page.locator('.clock-packages [aria-current=true]').getAttribute('data-clock-lesson-id'),'uhr-regional');
   console.log('PASS '+area+' stable learner / quiz numbered lesson identities.');
   // TM03 + UI08: bad persisted state must stay byte-exact, no 0 score;
   // wrong answer exposes existing bilingual rule only after native ended.
   const key=area==='course'?'a1-kurs:uhr:deutsch-a1-web.clock.v1':'deutsch-a1-web.clock.v1';
   const malformed='{"version":1,"lessons":{"halb-acht":{"attempts":7,"correct":6}}';
   await page.evaluate(({key,malformed})=>localStorage.setItem(key,malformed),{key,malformed});
   await lesson('viertel-vor-acht');
   assert.match(await page.locator('.clock-packages').textContent(),/Lernstand nicht verfügbar/);
   assert.doesNotMatch(await page.locator('.clock-packages').textContent(),/0\/\d+ versucht/);
   await page.getByRole('button',{name:/Zum Hörquiz/}).click();
   assert.match(await page.locator('main').textContent(),/Lernstand gerade nicht verfügbar/);
   assert.equal(await page.locator('.feedback .lesson-rule').count(),0);
   await page.getByRole('button',{name:/^Anhören/}).click();
   const wrong=page.locator('.choices').getByRole('button',{name:'07:15'});
   await wrong.waitFor();await page.waitForFunction(()=>[...document.querySelectorAll('.choices button')].every(b=>!b.disabled),undefined,{timeout:20000});
   await wrong.click();
   const rule=page.locator('.feedback .lesson-rule');await rule.waitFor();
   assert.match(await rule.textContent(),/morgens/i);assert.match(await rule.textContent(),/早上/);
   assert.match(await page.locator('main').textContent(),/Antwort nicht gespeichert/);
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),malformed);
   console.log('PASS '+area+' natural audio ended, standalone parity rule, corrupt state preserved and unavailable UI.');
   if(area==='clock'){
    // Native IndexedDB arbiter across two actual same-origin browser tabs.
    const other=await context.newPage();await other.goto(home);
    await page.evaluate(k=>localStorage.removeItem(k),key);
    const run=(p,id,correct)=>p.evaluate(async({id,correct})=>{
     const {recordAnswer}=await import('./modules/clock-model.js?v=qa-clock-r1-20261226');
     const {clockStorageCoordinator}=await import('./modules/clock-storage-coordination.js?v=qa-clock-r1-20261226');
     return clockStorageCoordinator()(()=>recordAnswer(localStorage,id,correct));
    },{id,correct});
    const result=await Promise.all([run(page,'halb-acht',true),run(other,'uhr-unterwegs',false)]);
    assert.ok(result.every(r=>r.saved));
    const same=await Promise.all([run(page,'halb-acht',true),run(other,'halb-acht',false)]);assert.ok(same.every(r=>r.saved));
    const snap=JSON.parse(await page.evaluate(k=>localStorage.getItem(k),key));
    assert.deepEqual(snap.lessons['halb-acht'],{attempts:3,correct:2});
    assert.deepEqual(snap.lessons['uhr-unterwegs'],{attempts:1,correct:0});
    await other.close();
    console.log('PASS standalone native two-tab IndexedDB coordinator (distinct and same-ID writes).');
   }
  }finally{await context.close();}
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
