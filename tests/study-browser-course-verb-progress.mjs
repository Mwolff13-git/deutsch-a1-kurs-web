import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {clickSettled} from './helpers/verb-browser-sync.mjs';
import {grammarTopics} from '../verben/modules/v20-grammar-registry.js';
import {loadCourseVerbMetadata} from '../modules/study/course-verb-metadata.js';

// Use fresh Chromium processes for independent groups. After several disposed
// contexts, limited CI workers can stall a new renderer before script startup.
const mode=process.env.PROGRESS_BROWSER_CASE;
const cases=['practice','layout','guards'];
if(!mode){
 for(const section of cases){
   const result=spawnSync(process.execPath,[fileURLToPath(import.meta.url)],{
     env:{...process.env,PROGRESS_BROWSER_CASE:section},stdio:'inherit',
   });
   if(result.status!==0)process.exit(result.status??1);
 }
 process.exit(0);
}
assert.ok(cases.includes(mode),'known browser suite case');
const run=section=>mode===section;
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=fileURLToPath(new URL('..',import.meta.url)),mount='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.txt':'text/plain','.json':'application/json','.css':'text/css'};
const release=JSON.parse(await readFile(path.join(root,'lernnetz-release.json'),'utf8'));
const server=createServer(async(req,res)=>{
 try{
   const target=new URL(req.url,'http://localhost');
   if(!target.pathname.startsWith(mount))throw Error('outside site');
   let rel=decodeURIComponent(target.pathname.slice(mount.length));
   if(!rel||rel.endsWith('/'))rel+='index.html';
   const file=path.resolve(root,rel);
   if(!file.startsWith(path.resolve(root)+path.sep))throw Error('outside site');
   const body=await readFile(file);
   res.writeHead(200,{'Content-Type':(mime[path.extname(file)]??'application/octet-stream')+'; charset=utf-8',
     'Cache-Control':rel.startsWith('_lernnetz/')?'public,max-age=31536000,immutable':'no-cache'}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const site='http://127.0.0.1:'+server.address().port+mount;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||process.env.EDGE_PATH||undefined});
const pfx='a1-kurs:verben:',pin=pfx+'a1-verben-repeat-pin-v1:sein';
const topic=grammarTopics.find(x=>x.id==='personalpronomen');
const catalogue=await loadCourseVerbMetadata(async(url,type)=>{
 const text=await readFile(url,'utf8');return type==='json'?JSON.parse(text):text;
});
const plus=JSON.parse(await readFile(path.join(root,'verben/data/verb-vertiefung-v1.json'),'utf8')).find(r=>r.verbId==='sein');
const answers=[...catalogue.exercises.get('sein').rounds.map(r=>r.first.answer),...plus.items.map(r=>r.choices[r.key])];
const requests=[], errors=[];
const newPage=async ctx=>{
 const p=await ctx.newPage();p.setDefaultTimeout(30_000);
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(r.url()));return p;
};
const metric=(p,id)=>p.locator('[data-verb-progress="'+id+'"]');
async function has(p,id,regex){
 try{await metric(p,id).filter({hasText:regex}).waitFor();}
 catch(error){throw Error(JSON.stringify({url:p.url(),width:p.viewportSize()?.width,id,need:String(regex),
   body:(await p.locator('#inhalt').innerText()).slice(0,950),errors}),{cause:error});}
}
async function homeGrammar(p,done){
  const host=metric(p,'grammatik');
  await host.locator('progress[value="'+done+'"][max="162"]').waitFor();
  assert.equal(await host.locator('progress').count(),1);
  assert.equal(await host.locator('.hint:visible').count(),0);
  assert.match(await host.locator('progress').getAttribute('aria-valuetext'),new RegExp(done+' / 162'));
}
const norm=p=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage).sort()));
async function layout(p){
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'viewport overflows horizontally');
 for(const el of await p.locator('[data-verb-progress]').all()){
   assert.ok(await el.evaluate(x=>x.scrollWidth<=x.clientWidth+2),'metric text overflows its card');
 }
}
try{
 if(run('practice')){
 const ctx=await browser.newContext({viewport:{width:320,height:820},isMobile:true,hasTouch:true,acceptDownloads:true});
 const p=await newPage(ctx);
 await p.goto(site);
 await has(p,'verben',/0 \/ 152 Verben gelernt/);
 await homeGrammar(p,0);
 assert.equal(await p.getByRole('link',{name:'Verben 动词',exact:true}).count(),1);
 const zero=await norm(p);
 assert.ok(!Object.keys(zero).some(k=>k.startsWith(pfx)),'opening the dashboard must not write initialized verb keys');
 assert.ok(requests.some(url=>url.includes('/_lernnetz/'+release.version+'/verben/data/v17-catalogue.json')));
 assert.ok(!requests.some(url=>url.endsWith('/verb-levels-v1.json')),'no higher-level bank on passive home');
 await layout(p);
 // A genuine 11-question round against the immutable deployed module.
 await p.goto(site+'verben/?verb=sein');
 await clickSettled(p.locator('#content [data-action=task]'));
 for(const answer of answers){
   await clickSettled(p.locator('#content [data-action=roundAnswer]').and(p.getByText(answer,{exact:true})));
   await clickSettled(p.locator('#content [data-action=roundNext]'));
 }
 await clickSettled(p.locator('#content [data-action=roundFinish]'));
 await p.waitForFunction(prefix=>JSON.parse(localStorage.getItem(prefix+'a1-verben-levels-v1')||'null')?.verbs.sein.l1,pfx);
 // Complete one real V20 objective question.
 await p.goto(site+'verben/?grammatik='+topic.id);
 await clickSettled(p.locator('[data-v20=begin]'));
 await clickSettled(p.locator('[data-v20=choose]').nth(topic.drills[0].correct));
 await p.waitForFunction(prefix=>JSON.parse(localStorage.getItem(prefix+'a1-verben-insights-v1')||'null')?.rounds.some(r=>r[1]==='grammar'&&r[3][0][2]),pfx);
 // Complete the real retained classical 12-question round.
 await clickSettled(p.locator('.gv-nav [data-action=practice]'));
 await clickSettled(p.locator('[data-mode=practice]'));
 await clickSettled(p.getByRole('button',{name:/Bisherige Runde/}));
 for(let n=0;n<12;n++){
   await clickSettled(p.locator('#content [data-choice]').first());
   await clickSettled(p.locator('#nextGrammar'));
 }
 const classical=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)),pfx+'a1-grammar-history-v1');
 assert.equal(classical.attempts,1);assert.ok(classical.best>=0&&classical.best<=12);
 const saved=await norm(p);
 const requestCount=requests.filter(url=>url.endsWith('/verb-levels-v1.json')).length;
 for(const suffix of ['', '#fortschritt']){
   await p.goto(site+suffix);
   await has(p,'verben',/1 \/ 152 Verben gelernt/);
   if(suffix){
     await has(p,'grammatik',/1 abgeschlossene Runde.*1 Vertiefungsaufgabe/s);
     await has(p,'verben',/Level 1: 1.*Level 2: 0.*Level 3: 0/s);
     assert.equal(await metric(p,'grammatik').locator('progress[aria-label^="Bestwert der klassischen Grammatikrunde"]').getAttribute('value'),String(classical.best));
     assert.equal(await metric(p,'grammatik').locator('progress[max="162"]').getAttribute('value'),'1');
   }else await homeGrammar(p,1);
   assert.deepEqual(await norm(p),saved,'passive routes preserve every stored record');
   await layout(p);
 }
 assert.equal(requests.filter(url=>url.endsWith('/verb-levels-v1.json')).length,requestCount,'no heavy bank for reading progress');
 await p.reload();await has(p,'verben',/1 \/ 152/);
 await p.goBack();await homeGrammar(p,1);
 // Warm tab retains the focused DOM handle and viewport when a second tab changes scoped bytes.
 await p.goto(site);await has(p,'verben',/1 \/ 152/);
 const verbLink=p.getByRole('link',{name:'Verben 动词',exact:true});
 await verbLink.evaluate(el=>{el.focus();window.scrollBy(0,40);window.keepLink=el;window.keepScroll=window.scrollY;});
 const peer=await newPage(ctx);await peer.goto(site);
 await peer.evaluate(({pfx,pin})=>{
   localStorage.setItem('a1-verben-v2','{"haben":true}');
   localStorage.setItem(pin,'review');
 },{pfx,pin});
 await has(p,'verben',/0 \/ 152/);
 assert.ok(await p.evaluate(()=>document.activeElement===window.keepLink&&window.scrollY===window.keepScroll),'metric changed without replacing focus or scroll');
 await p.goto(site+'#fortschritt');await has(p,'verben',/Wiederholen/);
 assert.match(await metric(p,'verben').innerText(),/1 Wiederholen/);
 await peer.evaluate(key=>localStorage.removeItem(key),pin);await has(p,'verben',/1 \/ 152/);

 // Export with old standalone Verb format, clear the origin, then import
 // that real bytestring via Settings. Round, analytics and scores survive.
 await peer.goto(site+'#einstellungen');
 const [exported]=await Promise.all([peer.waitForEvent('download'),peer.getByRole('button',{name:/Lernstand exportieren/}).click()]);
 const whole=JSON.parse(await readFile(await exported.path(),'utf8'));
 assert.equal(whole.verbs.format,'a1-verben-lernstand');
 await peer.evaluate(()=>localStorage.clear());await has(p,'verben',/0 \/ 152/);
 await has(p,'grammatik',/0 abgeschlossene Runden/);
 assert.equal(await metric(p,'grammatik').locator('progress[max="162"]').getAttribute('value'),'0');
 await peer.locator('input[type=file]').setInputFiles({name:'existing-verbs-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(whole.verbs))});
 await peer.getByRole('button',{name:/Import bestätigen/}).click();
 await has(p,'verben',/1 \/ 152/);await has(p,'grammatik',/1 Vertiefungsaufgabe/);
 await peer.goto(site);await has(peer,'verben',/1 \/ 152/);await homeGrammar(peer,1);
 await peer.close();
 await ctx.close();
 console.log('320: real verb and both grammar modes; reload, back, cross-tab focus/clear, existing backup import; no level bank.');
 }

 if(run('layout'))for(const width of [390,1280]){
   const ctx=await browser.newContext({viewport:{width,height:860},...(width<400?{isMobile:true,hasTouch:true}:{})});
   const p=await newPage(ctx);
   for(const suffix of ['', '#fortschritt']){
     await p.goto(site+suffix);await has(p,'verben',/0 \/ 152/);await layout(p);console.log(width,suffix||'Start','layout');
   }
   await ctx.close();
 }

 if(run('guards')){
 const denied=await browser.newContext();
 const disabled=await newPage(denied);
 await disabled.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new DOMException('denied','SecurityError');}}));
 await disabled.goto(site+'#fortschritt');
 await has(disabled,'verben',/Lernstand nicht verfügbar/);
 assert.equal(await metric(disabled,'verben').locator('progress').count(),0);
 await denied.close();

 const missing=await browser.newContext();
 const unavailable=await newPage(missing);
 await unavailable.route('**/inhalte/lernen/kursmenue.json',route=>route.fulfill({status:503,contentType:'application/json',body:'{}'}));
 await unavailable.goto(site+'#fortschritt');
 await has(unavailable,'verben',/0 \/ 152/);
 await has(unavailable,'grammatik',/0 abgeschlossene Runden/);
 assert.match(await unavailable.locator('.course-progress-summary').innerText(),/Übersicht ist gerade nicht verfügbar/);
 await missing.close();
 console.log('Denied learner storage and unavailable optional course index tested independently.');

 const gated=await browser.newContext({viewport:{width:390,height:820}});
 const slow=await newPage(gated),other=await newPage(gated);
 let deliver, started;
 const pending=new Promise(r=>{started=r;});
 let delay=true, retries=0;
 await slow.route('**/verben/data/v17-catalogue.json',async route=>{
   if(delay){started();await new Promise(r=>{deliver=r;});return route.fulfill({status:503,contentType:'application/json',body:'{}'});}
   retries++;return route.continue();
 });
 await slow.goto(site,{waitUntil:'domcontentloaded'});
 await has(slow,'verben',/Lernstand lädt/);await pending;
 await other.goto(site+'#ueben/pruefungstraining-modell-a');
 await other.getByRole('button',{name:/Probeprüfung starten/}).click();
 await other.locator('[data-exam-entry]').waitFor();
 await slow.locator('#inhalt').filter({hasText:/Probeprüfung/}).waitFor();
 assert.equal(await slow.locator('[data-verb-progress]').count(),0,'exam shield replaces passive view while metadata loads');
 // Let the newly permitted Start join the first request before returning
 // its failure. A later independent storage event must not rescue the test.
 await other.evaluate(()=>localStorage.clear());
 await has(slow,'verben',/Lernstand lädt/);
 delay=false;deliver();
 await has(slow,'verben',/0 \/ 152/);
 assert.ok(retries>=1,'failed metadata lookup was retried');
 // Unknown exam data must suppress ordinary progress even on warm cache.
 await other.evaluate(()=>localStorage.setItem('de-a1.exam-attempts.v1','{"schemaVersion":2}'));
 await slow.locator('#inhalt').filter({hasText:/Probeprüfung/}).waitFor();
 assert.equal(await slow.locator('[data-verb-progress]').count(),0);
 await gated.close();
 console.log('Protected/unknown exam: late metadata cannot patch a shield; failed metadata is retried after safe navigation.');
 }
 assert.deepEqual(errors,[]);
}finally{
 await browser.close();await new Promise(r=>server.close(r));
}
