// Real immutable course runtime and isolated Chromium learning data.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {grammarTopics} from '../verben/modules/v20-grammar-registry.js';
import {clickSettled} from './helpers/verb-browser-sync.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(process.argv[2]||'.'),mount='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(!url.pathname.startsWith(mount))throw Error('not course');
  let rel=decodeURIComponent(url.pathname.slice(mount.length));
  if(!rel||rel.endsWith('/'))rel+='index.html';
  const filename=path.resolve(root,rel);
  if(!filename.startsWith(root+path.sep))throw Error('outside course');
  const body=await readFile(filename);
  res.writeHead(200,{'Content-Type':mime[path.extname(rel)]||'application/octet-stream',
    'Cache-Control':rel.startsWith('_lernnetz/')?'public,max-age=31536000,immutable':'no-cache'}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const site='http://127.0.0.1:'+server.address().port+mount;
const choice=grammarTopics.find(t=>t.id==='personalpronomen');
const storageKey='a1-kurs:verben:a1-verben-insights-v1';
const prior=process.env.HOME_COMPACT_PRIOR_HTML?await readFile(process.env.HOME_COMPACT_PRIOR_HTML,'utf8'):null;
const evidence=process.env.HOME_COMPACT_EVIDENCE;
if(evidence)await mkdir(evidence,{recursive:true});
const widths=(process.env.HOME_COMPACT_WIDTHS||'320,390,1280').split(',').map(Number);
const quant=(p)=>p.locator('.course-module-grid [data-verb-progress=grammatik]');
const freshBar=(p,n)=>quant(p).locator('progress[value="'+n+'"][max="162"]');
const baseline=p=>p.locator('[data-verb-progress=grammatik][data-detail] progress[max="162"]');
const caption=p=>p.locator('.course-module-grid > [data-module-accent=grammatik] .course-copy');
async function meter(p,n){
 const progress=freshBar(p,n);await progress.waitFor({timeout:30_000});
 assert.equal(await quant(p).locator('progress').count(),1);
 assert.match(await progress.getAttribute('aria-valuetext'),new RegExp(n+' / 162'));
 assert.match(await progress.getAttribute('title'),/gespeicherten Verlauf/);
 assert.equal(await quant(p).locator('.hint:visible').count(),0);
 assert.ok(await quant(p).evaluate(e=>{
   const sr=e.querySelector('.course-sr');
   return sr&&sr.clientHeight<=1&&getComputedStyle(sr).clipPath!=='none';
 }),'coverage description is visually hidden but accessible');
}
async function card(p,id){
 const tile=p.locator('.course-wide-grid > a[data-module-accent="'+id+'"]');
 await tile.waitFor();
 assert.equal(await tile.locator('svg.course-icon path').count(),2);
 assert.ok(await tile.evaluate(a=>Math.abs(a.parentElement.getBoundingClientRect().width-a.getBoundingClientRect().width)<1));
 return tile;
}
async function focusPractice(p){
 await p.locator('#course-free-practice').evaluate(h=>h.scrollIntoView({block:'start',behavior:'instant'}));
}
async function objective(p,correct){
 await p.goto(site+'verben/?grammatik='+choice.id);
 await clickSettled(p.locator('[data-v20=begin]'));
 await clickSettled(p.locator('[data-v20=choose]').nth(correct?choice.drills[0].correct:(choice.drills[0].correct+1)%choice.drills[0].choices.length));
}
async function waitRounds(p,expected){
 await p.waitForFunction(({key,n})=>JSON.parse(localStorage.getItem(key)||'null')?.rounds.filter(r=>r[1]==='grammar'&&r[2]==='personalpronomen'&&r[3][0]?.[0]===0).length===n,
  {key:storageKey,n:expected});
}
try{
 for(const width of widths){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width<400,isMobile:width<400,acceptDownloads:true});
  const p=await ctx.newPage();p.setDefaultTimeout(30_000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  try{
   let previousHeight;
   if(prior&&width<400){
    const old=await ctx.newPage();
    await old.route(site+'?qa-before=1',r=>r.fulfill({contentType:'text/html',body:prior}));
    await old.goto(site+'?qa-before=1#start/freies-ueben');
    await quant(old).filter({hasText:/Klassische Grammatikrunde/}).waitFor();
    previousHeight=(await quant(old).locator('..').boundingBox()).height;
    if(evidence){await focusPractice(old);await old.screenshot({path:path.join(evidence,'home-before-'+width+'.png')});}
    await old.close();
   }
   await p.goto(site+'#start');await meter(p,0);
   assert.equal(await p.getByRole('link',{name:/Thema oder Übung finden/}).count(),0);
   assert.equal(await p.locator('a[href*="netz-suche="]').count(),0);
   const geometry=await p.evaluate(()=>{
     const grammar=document.querySelector('.course-module-grid > [data-module-accent=grammatik]');
     const clock=document.querySelector('.course-module-grid > [data-module-accent=uhrzeit]');
     const box=el=>({height:el.getBoundingClientRect().height,width:el.getBoundingClientRect().width,
       top:el.getBoundingClientRect().top,copy:el.querySelector('.course-copy').getBoundingClientRect().top-el.getBoundingClientRect().top});
     const pc=grammar.querySelector('progress');
     return {grammar:box(grammar),clock:box(clock),barHeight:pc.getBoundingClientRect().height,contentHeight:pc.getBoundingClientRect().bottom-grammar.getBoundingClientRect().top,
       accent:getComputedStyle(pc).color,noOverflow:document.documentElement.scrollWidth<=innerWidth+2};
   });
   assert.ok(geometry.noOverflow&&geometry.contentHeight<115,JSON.stringify(geometry));
   assert.ok(geometry.barHeight>=6&&geometry.barHeight<=10);
   assert.equal(geometry.accent,'rgb(182, 108, 255)');
   if(width<400){
    assert.ok(geometry.grammar.height<145,JSON.stringify(geometry));
    assert.equal(geometry.grammar.top,geometry.clock.top);
    assert.equal(geometry.grammar.height,geometry.clock.height);
    assert.ok(Math.abs(geometry.grammar.copy-geometry.clock.copy)<1);
    if(previousHeight)assert.ok(geometry.grammar.height<previousHeight-35,{previousHeight,geometry});
   }
   const all=await card(p,'ueben');assert.equal(await all.getAttribute('href'),'#ueben');
   const settings=await card(p,'einstellungen');assert.equal(await settings.getAttribute('href'),'#einstellungen');
   assert.deepEqual(await p.locator('.course-wide-grid > a').evaluateAll(a=>a.map(x=>x.dataset.moduleAccent)),['ueben','lernnetz','pruefungen','einstellungen']);
   if(evidence&&width<400){
    await focusPractice(p);await p.screenshot({path:path.join(evidence,'home-after-'+width+'.png')});
    await settings.scrollIntoViewIfNeeded();await p.screenshot({path:path.join(evidence,'home-navigation-'+width+'.png')});
   }
   await all.click();await p.getByRole('searchbox').waitFor();
   assert.ok(p.url().endsWith('#ueben'));await p.goBack();await meter(p,0);
   await (await card(p,'einstellungen')).click();await p.getByRole('button',{name:/Lernstand exportieren/}).waitFor();
   assert.ok(p.url().endsWith('#einstellungen'));await p.goBack();await meter(p,0);
   console.log(JSON.stringify({width,previousHeight,geometry,cards:'PASS'}));

   // Actual scored grammar answer, not a fabricated progress value.
   const solver=await ctx.newPage();solver.setDefaultTimeout(30_000);
   if(width===320){
    await objective(solver,false);await waitRounds(solver,1);await meter(p,0);
    await solver.close();
    const correct=await ctx.newPage();await objective(correct,true);await waitRounds(correct,2);
    await meter(p,1);
    const before=await p.evaluate(()=>{const a=document.querySelector('.course-module-grid > [data-module-accent=grammatik]');a.focus();window.savedGrammarLink=a;return window.scrollY;});
    const repeated=await ctx.newPage();await objective(repeated,true);await waitRounds(repeated,3);
    await meter(p,1);assert.ok(await p.evaluate(y=>document.activeElement===window.savedGrammarLink&&scrollY===y,before),'cross-tab same ID must not move layout/focus');
    const exact=await repeated.evaluate(key=>localStorage.getItem(key),storageKey);
    await p.reload();await meter(p,1);
    await repeated.evaluate(key=>localStorage.setItem(key,'{"version":999}'),storageKey);
    await quant(p).locator('.course-compact-meter-unknown').waitFor();
    assert.equal(await quant(p).locator('progress').count(),0);
    await repeated.evaluate(key=>localStorage.setItem(key,JSON.stringify({version:1,cutoff:(Date.now()-60000).toString(36).padStart(10,'0')+'-'+'0'.repeat(24),rounds:[],schedule:{}})),storageKey);
    await meter(p,0);assert.equal(await freshBar(p,0).getAttribute('data-sample-limited'),'');
    assert.match(await freshBar(p,0).getAttribute('title'),/Mindestens 0 \/ 162.*Ältere Versuche/);
    await repeated.evaluate(({key,value})=>localStorage.setItem(key,value),{key:storageKey,value:exact});
    await meter(p,1);
    await p.goto(site+'#fortschritt');await baseline(p).waitFor();
    assert.equal(await baseline(p).getAttribute('value'),'1');
    assert.match(await p.locator('[data-verb-progress=grammatik]').innerText(),/Jede Aufgabe zählt höchstens einmal/);
    // Existing backup/reset/import behavior: actual UI, isolated synthetic profile.
    await p.goto(site+'#einstellungen');
    const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:/Lernstand exportieren/}).click()]);
    const backup=await readFile(await download.path());
    const reset=correct.locator('#reset');
    if(!await reset.isVisible())await correct.locator('.verb-progress-settings summary').click();
    await reset.waitFor();
    correct.once('dialog',d=>d.accept());await correct.locator('#reset:visible').click();
    await p.goto(site+'#start');await meter(p,0);
    await p.goto(site+'#einstellungen');
    await p.locator('input[type=file]').setInputFiles({name:'course-progress.json',mimeType:'application/json',buffer:backup});
    await p.getByRole('button',{name:/Import bestätigen/}).click();
    await waitRounds(p,3);
    await p.goto(site+'#start');await meter(p,1);
    await repeated.close();await correct.close();
    console.log('PASS repeated actual grammar ID, false/true, cross-tab focus, malformed/truncated history, reload, real export/reset/import.');
    const exam=await ctx.newPage();await exam.goto(site+'#ueben/pruefungstraining-modell-a');
    await exam.getByRole('button',{name:/Probeprüfung starten/}).click();await exam.locator('[data-exam-entry]').waitFor();
    await p.waitForFunction(()=>!document.querySelector('.course-module-grid')||document.querySelector('#inhalt').hidden);
    assert.equal(await p.locator('.course-wide-grid:visible').count(),0);
    assert.equal(await quant(p).locator('progress:visible').count(),0);
    await exam.close();console.log('PASS active cross-tab exam hides the actual Start cards and grammar metric.');
   }else{
    await objective(solver,true);await waitRounds(solver,1);await meter(p,1);
    await p.reload();await meter(p,1);await solver.close();
    console.log('PASS '+width+' actual grammar 1/162 and reload.');
   }
   assert.deepEqual(errors,[]);
  }finally{await browser.close();}
 }
}finally{await new Promise(done=>server.close(done));}
