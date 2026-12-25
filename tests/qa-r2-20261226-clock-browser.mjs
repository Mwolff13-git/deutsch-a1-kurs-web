// Real Chromium regression across native input, HTTP partial/retry and
// cross-tab storage + actual IndexedDB transaction deferral on both exact
// candidate source checkouts. Uses the reviewed existing WAV only.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const course=resolve(process.argv[2]||'.'),standalone=process.argv[3]?resolve(process.argv[3]):null;
const registrations=new Map(),substitutions=new Map();
const mime={'.js':'text/javascript','.json':'application/json','.wav':'audio/wav','.mp3':'audio/mpeg','.html':'text/html','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://local'),[_,area,...parts]=url.pathname.split('/');
  const root=area==='course'?course:area==='clock'?standalone:null;
  if(!root)return res.writeHead(404).end();
  const rel=parts.join('/'),prefix=area==='course'?'uhr/':'';
  if(rel===prefix+'r2-clock-test.html'){
   return res.writeHead(200,{'Content-Type':'text/html'}).end(`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./styles.css"><body><nav><button data-mode="learn">Lernen</button><button data-mode="free">Uhr frei einstellen</button><button data-mode="practice">Üben</button></nav><main id="inhalt"></main><script type="module" src="./modules/clock-ui.js"></script></body></html>`);
  }
  if(rel===prefix+'r2-peer.html')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Isolated peer transaction</title>');
  const full=resolve(root,rel);if(!full.startsWith(root+sep))return res.writeHead(404).end();
  let data=await readFile(full);
  if(rel===prefix+'inhalte/module.json'){
   const n=(registrations.get(area)||0)+1;registrations.set(area,n);
   if(n===1){const j=JSON.parse(data);j.modules[0].lessons.pop();data=Buffer.from(JSON.stringify(j));}
  }
  if(rel===prefix+'inhalte/uhr/wiederholung.json'){
   const n=(substitutions.get(area)||0)+1;substitutions.set(area,n);
   if(n===1){const j=JSON.parse(data);j.id='valid-replacement-id';data=Buffer.from(JSON.stringify(j));}
  }
  res.writeHead(200,{'Content-Length':data.length,'Content-Type':mime[extname(full)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
let browser;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const options={headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']};
 if(process.env.CHROMIUM||process.env.EDGE_PATH)options.executablePath=process.env.CHROMIUM||process.env.EDGE_PATH;
 browser=await chromium.launch(options);
 for(const area of standalone?['course','clock']:['course'])for(const width of [320,390]){
  registrations.set(area,0);substitutions.set(area,0);
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true});
  try{
   const errors=[],page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
   const prefix=area==='course'?'uhr/':'',home=origin+'/'+area+'/'+prefix+'r2-clock-test.html',peerURL=origin+'/'+area+'/'+prefix+'r2-peer.html';
   const peer=await context.newPage();await peer.goto(peerURL);
   if(area==='course'){
    await page.route('https://mwolff13-git.github.io/deutsch-a1-web/medien/uhr/volle-stunden.wav',async route=>{
     try{await route.fulfill({path:resolve(standalone??resolve(course,'uhr'),'medien/uhr/volle-stunden.wav'),contentType:'audio/wav'});}catch{await route.abort();}
    });
   }
   await page.goto(home);await page.bringToFront();
   const mode=m=>page.locator('[data-mode='+m+']'),retry=page.getByRole('button',{name:/Lektionen erneut laden/});
   const main=page.locator('#inhalt'),readTime=()=>page.locator('.dial-readout time').textContent();
   await retry.waitFor();assert.equal(await mode('learn').isDisabled(),true);assert.equal(await mode('practice').isDisabled(),true);
   await mode('free').click();
   const fields=page.locator('.free-clock-field select');await fields.nth(0).selectOption('9');await fields.nth(1).selectOption('0');
   await page.getByRole('button',{name:/Minutenzeiger/}).click();
   // Real CDP pointer release is at 6, with preceding move at 3.
   const face=page.locator('.free-clock-face');await face.scrollIntoViewIfNeeded();
   const box=await face.boundingBox();assert.ok(box);
   const cx=box.x+box.width/2,cy=box.y+box.height/2,from={x:cx,y:cy-box.height*.38},mid={x:cx+box.width*.4,y:cy},to={x:cx,y:cy+box.height*.4};
   assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-hand]')?.dataset.hand,from),'minute');
   const cdp=await context.newCDPSession(page);
   await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',x:from.x,y:from.y,button:'left',buttons:1,clickCount:1});
   await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:mid.x,y:mid.y,button:'none',buttons:1});
   assert.equal(await readTime(),'09:15');
   await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:to.x,y:to.y,button:'left',buttons:0,clickCount:1});
   assert.equal(await readTime(),'09:30');await cdp.detach();
   await page.evaluate(()=>{window.sameFreeFace=document.querySelector('.free-clock-face');});
   await retry.click();await page.waitForFunction(()=>!document.querySelector('[data-clock-catalogue-status] button')?.disabled&&!document.querySelector('[data-clock-catalogue-status] button')?.hidden);
   assert.equal(registrations.get(area),2);assert.equal(substitutions.get(area),1);
   assert.equal(await mode('learn').isDisabled(),true);assert.equal(await readTime(),'09:30');
   await retry.click();await page.waitForFunction(()=>!document.querySelector('[data-mode=learn]').disabled);
   assert.equal(registrations.get(area),3);assert.equal(substitutions.get(area),2);
   assert.equal(await readTime(),'09:30');assert.equal(await page.evaluate(()=>window.sameFreeFace===document.querySelector('.free-clock-face')),true);
   await mode('learn').click();assert.equal(await page.locator('.clock-packages button').count(),14);
   console.log('PASS '+area+' '+width+'px native pointer release; partial 13/14 and substitute ID rejected; retry preserved free clock.');
   const key=area==='course'?'a1-kurs:uhr:deutsch-a1-web.clock.v1':'deutsch-a1-web.clock.v1';
   const writePeer=(n,correct=n)=>peer.evaluate(({key,n,correct})=>localStorage.setItem(key,JSON.stringify({version:1,lessons:{'uhr-volle-stunden':{attempts:n,correct}}})),{key,n,correct});
   const attempts=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).lessons['uhr-volle-stunden'].attempts,key);
   const packages=page.locator('.clock-packages');assert.match(await packages.textContent(),/0\/3 versucht/);
   const box0=packages.locator('details').first();await box0.locator('summary').click();
   await page.evaluate(()=>window.samePackage=document.querySelector('.clock-packages details'));
   await writePeer(1);
   await page.waitForFunction(()=>document.querySelector('.clock-packages').textContent.includes('1/3 versucht'));
   assert.equal(await box0.evaluate(el=>!el.open&&el===window.samePackage),true);
   await page.getByRole('button',{name:/Zum Hörquiz/}).click();
   const quizProgress=main.locator('.counter').last(),choice=page.locator('.choices').getByRole('button',{name:'08:00'});
   assert.match(await quizProgress.textContent(),/1 von 1 Hörfragen richtig/);
   await writePeer(2);await page.waitForFunction(()=>[...document.querySelectorAll('main .counter')].at(-1).textContent.includes('2 von 2 Hörfragen richtig'));
   assert.equal(await choice.isDisabled(),true);
   await peer.evaluate(k=>localStorage.setItem(k,'{'),key);
   await page.waitForFunction(()=>[...document.querySelectorAll('main .counter')].at(-1).textContent.includes('Lernstand gerade nicht verfügbar'));
   await writePeer(2);await page.waitForFunction(()=>[...document.querySelectorAll('main .counter')].at(-1).textContent.includes('2 von 2 Hörfragen richtig'));
   const listen=async()=>{await page.bringToFront();await page.getByRole('button',{name:/^Anhören/}).click();await page.waitForFunction(()=>[...document.querySelectorAll('.choices button')].every(b=>!b.disabled),undefined,{timeout:20000});};
   await listen();
   await page.evaluate(()=>window.sameChoice=document.querySelector('.choices button'));
   await writePeer(3);await page.waitForFunction(()=>[...document.querySelectorAll('main .counter')].at(-1).textContent.includes('3 von 3 Hörfragen richtig'));
   assert.equal(await choice.isDisabled(),false);assert.equal(await page.evaluate(()=>window.sameChoice===document.querySelector('.choices button')),true);
   console.log('PASS '+area+' '+width+'px genuine same-origin peer events, failed/recovered storage and unchanged listening gate.');
   const db=area==='course'?'de-a1.exam-coordination':'de-a1.standalone-clock-coordination',store=area==='course'?'exam-attempt-guard':'clock-progress-guard';
   // Hold a real ordered IDB readwrite transaction on the peer tab. Repeated
   // read requests keep the transaction open without any learner-data writes.
   const acquire=()=>peer.evaluate(({db,store})=>new Promise((resolve,reject)=>{
    const open=indexedDB.open(db,1);open.onerror=()=>reject(open.error);
    open.onupgradeneeded=()=>open.result.createObjectStore(store);
    open.onsuccess=()=>{
     const connection=open.result,tx=connection.transaction(store,'readwrite'),bucket=tx.objectStore(store);
     window.r2Hold=true;window.r2Released=false;
     tx.oncomplete=()=>{window.r2Released=true;connection.close();};tx.onabort=()=>{window.r2Released=true;connection.close();reject(tx.error);};
     function tick(first=false){const r=bucket.get('r2-test-lock');r.onsuccess=()=>{if(first)resolve(true);if(window.r2Hold)tick();};}
     tick(true);
    };
   }),{db,store});
   const release=async()=>{await peer.evaluate(()=>{window.r2Hold=false;});await peer.waitForFunction(()=>window.r2Released===true,undefined,{polling:50});};
   const pending=()=>page.getByRole('status').filter({hasText:/Antwort wird gespeichert/});
   const lesson2=page.locator('.lesson-bar').getByRole('button',{name:/^Lektion 2 ·/});
   await acquire();await choice.click();await pending().waitFor();
   assert.equal(await mode('free').isDisabled(),true);assert.equal(await lesson2.isDisabled(),true);
   // Programmatic click attempts must also be rejected; no lesson identity drift.
   await page.evaluate(()=>{document.querySelector('[data-mode=free]').dispatchEvent(new MouseEvent('click'));document.querySelectorAll('.lesson-bar button')[1].dispatchEvent(new MouseEvent('click'));});
   assert.match(await main.locator('.counter').first().textContent(),/Übung 1 \/ 14/);
   assert.equal(await attempts(),3);
   assert.equal(await page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true);
   await release();await page.getByRole('status').filter({hasText:/Frage abgeschlossen/}).waitFor();
   assert.equal(await attempts(),4);assert.equal(await mode('free').isDisabled(),false);assert.equal(await lesson2.isDisabled(),false);
   assert.equal(await page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
   await page.getByRole('button',{name:/Frage wiederholen/}).click();await listen();
   await acquire();await choice.click();await pending().waitFor();
   await page.getByRole('status').filter({hasText:/Frage beantwortet\. Antwort nicht gespeichert/}).waitFor({timeout:10000});
   assert.equal(await attempts(),4);assert.equal(await mode('free').isDisabled(),false);assert.equal(await lesson2.isDisabled(),false);
   await release();assert.equal(await attempts(),4,'late IDB result must not save a timed-out answer');
   await writePeer(5);await page.waitForFunction(()=>[...document.querySelectorAll('main .counter')].at(-1).textContent.includes('5 von 5 Hörfragen richtig (Antwort nicht gespeichert)'));
   console.log('PASS '+area+' '+width+'px native pending answer navigation blocked, exact once save, bounded timeout and no late write.');
   // Exit or protected exam scope must not permit stale callback.
   await page.getByRole('button',{name:/Frage wiederholen/}).click();await listen();await acquire();await choice.click();await pending().waitFor();
   if(area==='course'){
    await peer.evaluate(()=>localStorage.setItem('de-a1.exam-attempts.v1',JSON.stringify({schemaVersion:1,current:{id:'r2-native-exam',setId:'pruefungstraining-r2',fingerprint:'a'.repeat(64),revision:0,status:'active',entries:['q-1'],index:0,answers:{}},completed:{}})));
    await page.waitForFunction(()=>window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
    await release();assert.equal(await attempts(),5);
   }else{
    page.on('dialog',dialog=>dialog.accept());
    await page.goto(peerURL);await release();assert.equal(await attempts(),5);
   }
   assert.deepEqual(errors,[]);
   console.log('PASS '+area+' '+width+'px no stale answer write after exam protection or real document exit.');
  }finally{await context.close();}
 }
}finally{await browser?.close();server.close();}
