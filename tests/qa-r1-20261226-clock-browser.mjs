// Native Chromium on exact source modules (without release rebuild).
// Synthetic browser context only; real audio is the repo-pinned local WAV.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
import {isDeepStrictEqual} from 'node:util';
const {chromium}=createRequire(import.meta.url)('playwright');
const course=resolve(process.argv[2]||'.'),standalone=process.argv[3]?resolve(process.argv[3]):null;
// Follow the actual standalone entry and dependency specifiers rather than
// forcing an obsolete cache token. The tested writer must use the same
// coordinator and progress model URLs as the production clock entry.
let clockEntry='./modules/clock-ui.js',clockImports=null;
if(standalone){
 const html=await readFile(resolve(standalone,'index.html'),'utf8');
 const entry=/<script\s+type=["']module["']\s+src=["'](\.\/modules\/clock-ui\.js(?:\?[^"']+)?)["']/.exec(html);
 assert.ok(entry,'standalone clock module entry present');clockEntry=entry[1];
 const source=await readFile(resolve(standalone,clockEntry.split('?')[0]),'utf8');
 const imported=name=>{
  const matches=[...source.matchAll(/from\s*["'](\.\/[a-z0-9-]+\.js(?:\?[^"']+)?)["']/g)].filter(m=>m[1].split('?')[0]==='./'+name+'.js');
  assert.equal(matches.length,1,'one production import for '+name);
  return './modules/'+matches[0][1].slice(2);
 };
 clockImports={model:imported('clock-model'),coordination:imported('clock-storage-coordination')};
}
const counts={course:0,clock:0};
const mime={'.js':'text/javascript','.json':'application/json','.wav':'audio/wav','.mp3':'audio/mpeg','.html':'text/html','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://local'),[_,area,...parts]=url.pathname.split('/');
  const root=area==='course'?course:area==='clock'?standalone:null;
  if(!root)return res.writeHead(404).end();
  const rel=parts.join('/'),prefix=area==='course'?'uhr/':'';
  if(rel===prefix+'qa-r1-clock.html'){
   return res.writeHead(200,{'Content-Type':'text/html'}).end(`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./styles.css"><body><nav><button data-mode="learn">Lernen</button><button data-mode="free">Uhr frei einstellen</button><button data-mode="practice">Üben</button></nav><main id="inhalt"></main><script type="module" src="${area==='clock'?clockEntry:'./modules/clock-ui.js'}"></script></body></html>`);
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
    // Wait for both tab replicas to observe the deliberate clear and each
    // completed pair. Do not count an intermediate local read as durable.
    const awaitProgress=(p,expected)=>p.waitForFunction(({key,expected})=>{
     try{
      const value=JSON.parse(localStorage.getItem(key));
      if(expected===null)return value===null;
      return value?.version===expected.version&&Object.keys(value).length===2&&value.lessons&&
       Object.keys(value.lessons).length===Object.keys(expected.lessons).length&&
       Object.entries(expected.lessons).every(([id,v])=>value.lessons[id]?.attempts===v.attempts&&value.lessons[id]?.correct===v.correct&&Object.keys(value.lessons[id]).length===2);
     }catch{return false;}
    },{key,expected},{timeout:5000,polling:50});
    const assertConverged=async expected=>{
     const readBoth=()=>Promise.all([page,other].map(p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)));
     try{await Promise.all([awaitProgress(page,expected),awaitProgress(other,expected)]);}
     catch(error){throw Error('clock replicas failed to converge: '+JSON.stringify(await readBoth()),{cause:error});}
     const snapshots=await readBoth();
     for(const snapshot of snapshots)assert.deepEqual(snapshot,expected);
    };
    await assertConverged(null);
    const run=(p,id,correct)=>p.evaluate(async({id,correct,imports})=>{
     const {recordAnswer}=await import(imports.model);
     const {clockStorageCoordinator}=await import(imports.coordination);
     return clockStorageCoordinator()(()=>recordAnswer(localStorage,id,correct));
    },{id,correct,imports:clockImports});
    const snapshot=lessons=>({version:1,lessons});
    const half=(attempts,correct)=>({attempts,correct});
    const differentFinal=snapshot({'halb-acht':half(1,1),'uhr-unterwegs':half(1,0)});
    const sameFinal=snapshot({'halb-acht':half(3,2),'uhr-unterwegs':half(1,0)});
    // Check callback snapshots BEFORE waiting for propagation. Exactly one
    // operation must observe the intermediate result and the other the full
    // merged result. A genuine stale read inside the arbiter or lost write
    // cannot pass merely because a renderer eventually receives an update.
    function assertPair(results,sequenceA,sequenceB){
     assert.ok(results.every(r=>r.saved===true),JSON.stringify(results));
     const writes=results.map(r=>JSON.parse(JSON.stringify(r.progress)));
     assert.ok(isDeepStrictEqual(writes,sequenceA)||isDeepStrictEqual(writes,sequenceB),'non-serial callback snapshots: '+JSON.stringify(writes));
    }
    const result=await Promise.all([run(page,'halb-acht',true),run(other,'uhr-unterwegs',false)]);
    assertPair(result,[snapshot({'halb-acht':half(1,1)}),differentFinal],[differentFinal,snapshot({'uhr-unterwegs':half(1,0)})]);
    await assertConverged(differentFinal);
    const same=await Promise.all([run(page,'halb-acht',true),run(other,'halb-acht',false)]);
    assertPair(same,[snapshot({'halb-acht':half(2,2),'uhr-unterwegs':half(1,0)}),sameFinal],[sameFinal,snapshot({'halb-acht':half(2,1),'uhr-unterwegs':half(1,0)})]);
    await assertConverged(sameFinal);
    await other.close();
    console.log('PASS standalone native two-tab IndexedDB coordinator (distinct and same-ID writes).');
   }
  }finally{await context.close();}
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
