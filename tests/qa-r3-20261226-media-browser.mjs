// Real browser playback and native DOM, synthetic visibility/fault events;
// serve the actual built course and exact standalone index (no source rewrite,
// external media download, fabricated recordings or new learner data).
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const course=resolve(process.argv[2]||'.'),standalone=process.argv[3]?resolve(process.argv[3]):null;
assert.ok(standalone,'exact standalone clock candidate path required');
const release=JSON.parse(await readFile(resolve(course,'lernnetz-release.json'),'utf8')).version;
assert.match(release,/^[0-9a-f]{24}$/);
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://local'),[_,area,...parts]=url.pathname.split('/');
  const root=area==='course'?course:area==='clock'?standalone:null;
  if(!root)return res.writeHead(404).end();
  const rel=decodeURIComponent(parts.join('/')),file=resolve(root,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!file.startsWith(root+sep))return res.writeHead(404).end();
  const data=await readFile(file),range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  const headers={'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'};
  if(range&&/\.(?:wav|mp3)$/.test(file)){
   const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),data.length-1):data.length-1;
   if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();
   return res.writeHead(206,{...headers,'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${data.length}`,'Content-Length':end-start+1}).end(data.subarray(start,end+1));
  }
  res.writeHead(200,{...headers,'Content-Length':data.length}).end(data);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
let browser;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 // Audited actual long listening pair; length allows an unambiguous live
 // concurrent response check without speeding or otherwise changing the clip.
 {
  const set=JSON.parse(await readFile(resolve(course,'inhalte/lernen/sets/a1-m08-l01.json'),'utf8'));
  const q=set.entries.find(e=>e.id==='m08-l01-listen');
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  let releaseFailure;const delay=new Promise(r=>{releaseFailure=r;});let slowRequests=0;
  await page.route('**/'+q.audio.slow,async route=>{
   if(++slowRequests===1){await delay;await route.fulfill({status:503,body:'Injected optional speed failure'});}
   else await route.fulfill({status:200,contentType:'audio/wav',body:await readFile(resolve(course,q.audio.slow))});
  });
  try{
   await page.goto(origin+'/course/#ueben/a1-m08-l01/m08-l01-listen');
   const view=page.locator('[data-course-entry="m08-l01-listen"]');await view.waitFor();
   const audio=view.locator('article > .study-audio'),state=audio.locator('[role=status]'),hint=audio.locator('p.hint');
   const normal=audio.getByRole('button',{name:/Anhören/}),slow=audio.getByRole('button',{name:/Langsam/});
   const answer=view.getByRole('button',{name:q.options[0].text,exact:true});await answer.waitFor();
   assert.equal(await answer.isDisabled(),true);
   await normal.click();await state.filter({hasText:/Audio läuft/}).waitFor();
   assert.equal(await audio.locator('audio').evaluate(a=>a.paused),false);
   const src=await audio.locator('audio').getAttribute('src');releaseFailure();
   await hint.filter({hasText:/„Langsam“: Tippe erneut/}).waitFor();
   assert.match(await state.textContent(),/Audio läuft/);assert.equal(await audio.locator('audio').evaluate(a=>a.paused),false);
   assert.equal(await answer.isDisabled(),true);
   await slow.click();await page.waitForFunction(()=>!document.querySelector('article > .study-audio .controls button:nth-child(2)').disabled);
   assert.equal(slowRequests,2);assert.equal(await hint.isHidden(),true);
   assert.match(await state.textContent(),/Audio läuft/);assert.equal(await audio.locator('audio').getAttribute('src'),src);assert.equal(await answer.isDisabled(),true);
   await state.filter({hasText:/Audio beendet/}).waitFor({timeout:30000});
   assert.equal(await audio.locator('audio').evaluate(a=>a.ended),true);assert.equal(await answer.isEnabled(),true);
   assert.ok(await page.evaluate(version=>performance.getEntriesByType('resource').some(r=>r.name.includes('/_lernnetz/'+version+'/modules/study/audio.js')),release));
   assert.deepEqual(errors,[]);
   console.log('PASS real course playback with exact unchanged pair, optional speed failure/explicit retry, natural ended and no early listening unlock.');
  }finally{releaseFailure();await context.close();}
 }
 for(const area of ['course','clock'])for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  try{
   if(area==='course')await page.route('https://mwolff13-git.github.io/deutsch-a1-web/medien/**',async route=>{
    const path=new URL(route.request().url()).pathname.replace(/^\/deutsch-a1-web\//,'');
    const file=resolve(standalone,path);assert.ok(file.startsWith(standalone+sep));
    await route.fulfill({status:200,contentType:mime[extname(file)],body:await readFile(file)});
   });
   // Create actual native audio objects. Dispatch a controlled visibility
   // event immediately after the trusted playing event, before a short clip
   // can finish; no fake play/ended events or altered duration.
   await page.addInitScript(()=>{
    const create=document.createElement.bind(document);
    window.r3Hide=()=>{
     Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));
     delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));
    };
    window.r3Players=[];
    document.createElement=(...args)=>{
     const node=create(...args);
     if(args[0]==='audio'){
      window.r3Players.push(node);
      node.addEventListener('playing',()=>{
       if(window.r3InterruptNext){window.r3InterruptNext=false;setTimeout(()=>{
        window.r3InterruptedWhilePlaying=!node.paused&&!node.ended;window.r3Hide();
       },0);}
      });
     }
     return node;
    };
   });
   await page.goto(origin+(area==='course'?'/course/uhr/':'/clock/'));
   const main=page.locator('#inhalt'),mode=name=>page.locator('[data-mode="'+name+'"]');
   const hide=()=>page.evaluate(()=>window.r3Hide());
   const interruptNext=async button=>{
    await page.evaluate(()=>{window.r3InterruptNext=true;window.r3InterruptedWhilePlaying=false;});
    await button.click();await page.waitForFunction(()=>window.r3InterruptedWhilePlaying);
    assert.equal(await page.evaluate(()=>window.r3Players.at(-1).paused),true);
   };
   const normal=main.getByRole('button',{name:/Normal anhören/});
   await normal.click();const lessonStatus=main.locator('p.hint[role=status]').first();
   await lessonStatus.filter({hasText:/Audio vollständig abgespielt/}).waitFor({timeout:20000});
   await hide();assert.match(await lessonStatus.textContent(),/Audio vollständig abgespielt/);
   await interruptNext(normal);assert.match(await lessonStatus.textContent(),/Wiedergabe unterbrochen/);
   assert.equal(await main.getByRole('button',{name:/^Stopp/}).isDisabled(),true);
   await main.getByRole('button',{name:/Zum Hörquiz/}).click();
   await main.getByRole('button',{name:/^Anhören/}).click();
   await page.waitForFunction(()=>[...document.querySelectorAll('#inhalt .choices button')].every(b=>!b.disabled));
   await hide();assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#inhalt .choices button')].every(b=>b.disabled)));
   assert.match(await lessonStatus.textContent(),/noch einmal vollständig/);
   await mode('free').click();
   const freeStatus=main.locator('.free-audio-status'),freePlay=main.getByRole('button',{name:/^Anhören/}).first();
   await freePlay.waitFor();const idle=await freeStatus.textContent();await hide();assert.equal(await freeStatus.textContent(),idle);
   await interruptNext(freePlay);
   assert.match(await freeStatus.textContent(),/Wiedergabe unterbrochen/);assert.equal(await main.locator('audio').count(),0);
   await freePlay.click();await page.waitForFunction(()=>!document.querySelector('#inhalt audio'));
   assert.equal(await freeStatus.textContent(),'');await hide();assert.equal(await freeStatus.textContent(),'');
   await mode('practice').click();await main.locator('[data-practice-mode=time-expression]').click();
   await main.getByRole('button',{name:/Runde starten/}).click();
   await main.locator('.clock-option-list button').first().click();await main.getByRole('button',{name:/Antwort prüfen/}).click();
   const replay=main.getByRole('button',{name:/Audio anhören/}),practiceStatus=main.locator('[role=status]'),feedback=main.locator('.feedback');
   const answer=await feedback.textContent();
   await interruptNext(replay);assert.match(await practiceStatus.textContent(),/Wiedergabe unterbrochen/);
   assert.equal(await feedback.textContent(),answer);assert.equal(await main.getByRole('button',{name:/Antwort prüfen/}).isDisabled(),true);
   await replay.click();await practiceStatus.filter({hasText:/Audio vollständig abgespielt/}).waitFor();
   await hide();assert.match(await practiceStatus.textContent(),/Audio vollständig abgespielt/);assert.equal(await feedback.textContent(),answer);
   await main.getByRole('button',{name:/^Weiter/}).click();await main.getByRole('heading',{name:/Aufgabe 2 \/ 6/}).waitFor();
   const key=area==='course'?'a1-kurs:uhr:deutsch-a1-web.clock.v1':'deutsch-a1-web.clock.v1';
   assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
   assert.deepEqual(errors,[]);
   console.log('PASS '+area+' '+width+'px actual media lesson/free/replay interruption, completed status retained, quiz gate revoked, no stored progress.');
  }finally{await context.close();}
 }
}finally{await browser?.close();server.close();}
