// Browser probe using the real course root, release loader and ordinary exercise routes.
// CHROMIUM=/path/to/chrome node tests/qa-homepage-direct-entries-browser.mjs /path/to/built/site
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'), prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
const server=createServer(async(req,res)=>{
 try{
  const {pathname}=new URL(req.url,'http://localhost');
  const rel=decodeURIComponent(pathname.slice(prefix.length));
  const file=path.resolve(dir,!rel||rel.endsWith('/')?rel+'index.html':rel);
  if(!pathname.startsWith(prefix)||!file.startsWith(dir+path.sep))return res.writeHead(404).end();
  const data=await readFile(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':data.length}).end(data);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix;
const data=async name=>JSON.parse(await readFile(path.join(dir,'inhalte/lernen/sets',name+'.json'),'utf8'));
const reading=await data('goethe-a1-lesen-alltag'), writing=await data('goethe-a1-schreiben-alltag');
const exam=await data('pruefungstraining-modell-a');
const release=JSON.parse(await readFile(path.join(dir,'lernnetz-release.json'),'utf8'));
const progressURL=home+'_lernnetz/'+release.version+'/modules/study/learning-progress-v2.js';
const active={schemaVersion:1,current:{id:'qa-homepage-active',setId:exam.id,
 fingerprint:createHash('sha256').update(JSON.stringify(exam.entries)).digest('hex'),
 revision:0,status:'active',entries:exam.entries.map(e=>e.id),index:0,answers:{}},completed:{}};

let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const [width,mobile] of [[320,true],[390,true],[1280,false]]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:mobile,isMobile:mobile});
  const page=await context.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  try{
   const group=page.getByRole('group',{name:'Lesen und Schreiben · 阅读与写作'});
   const repeat=page.getByRole('link',{name:'Jetzt wiederholen · 去复习'});
   const starts=page.locator('.course-module-grid > a');
   await page.goto(home+'#start');await group.waitFor();
   assert.equal(await repeat.count(),0);
   assert.deepEqual(await starts.evaluateAll(links=>links.map(a=>a.dataset.moduleAccent)),
     ['wortschatz','verben','grammatik','uhrzeit','zahlen','hoeren','satzbau']);
   assert.equal(await page.locator('.course-module-grid').locator(':scope > *').count(),8);
   assert.ok(await group.evaluate(el=>{
     const a=el.getBoundingClientRect(), b=el.previousElementSibling.getBoundingClientRect();
     return Math.abs(a.top-b.top)<1&&a.left>b.left&&document.documentElement.scrollWidth<=innerWidth;
   }));
   assert.equal(await group.getByRole('link').count(),2);
   assert.deepEqual(await group.locator('span[lang="zh-Hans"]').allTextContents(),['阅读','写作']);
   for(const [set,name,total] of [[reading,'Lesen',8],[writing,'Schreiben',4]]){
    const link=group.getByRole('link',{name:new RegExp('^'+name)});
    assert.equal(await link.getAttribute('href'),'#ueben/'+set.id);
    assert.ok((await link.boundingBox()).height>=44);
    if(mobile)await link.tap();else {await link.focus();await page.keyboard.press('Enter');}
    const entry=page.locator('[data-course-set="'+set.id+'"][data-course-entry="'+set.entries[0].id+'"]');
    await entry.waitFor();
    assert.match(await entry.locator('.counter').textContent(),new RegExp('1 / '+total));
    await page.locator('[data-course-link="start"]').click();await group.waitFor();
   }

   const readKey=reading.id+'/'+reading.entries[0].id, writeKey=writing.id+'/'+writing.entries[0].id;
   const record=async(key,result,age=0)=>page.evaluate(async({url,key,result,age})=>{
    const {createLearningProgress}=await import(url);
    return createLearningProgress({storage:localStorage,now:()=>Date.now()-age}).record(key,result);
   },{url:progressURL,key,result,age});
   assert.equal((await record(writeKey,'correct')).ok,true);
   await page.reload();await group.waitFor();
   assert.equal(await repeat.count(),0,'finished-but-not-due entry does not produce action');
   assert.equal((await record(writeKey,'attempted')).ok,true);
   await page.reload();await repeat.waitFor();
   assert.equal(await repeat.getAttribute('href'),'#ueben/'+writeKey,'same existing revisit fallback for attempted work');
   assert.equal((await record(readKey,'correct',2*86400000)).ok,true);
   await page.reload();await repeat.waitFor();
   const due='#ueben/'+readKey;
   assert.equal(await repeat.getAttribute('href'),due);
   assert.equal(await repeat.evaluate(a=>a.previousElementSibling?.classList.contains('study-resume-action')),true);
   await page.locator('[data-course-link="fortschritt"]').click();
   await page.getByRole('heading',{name:/Zum Wiederholen/}).waitFor();
   assert.equal(await page.locator('.course-home .panel a[href="'+due+'"]').count(),1);
   await page.locator('[data-course-link="start"]').click();await repeat.click();
   await page.locator('[data-course-set="'+reading.id+'"][data-course-entry="'+reading.entries[0].id+'"]').waitFor();
   assert.equal(new URL(page.url()).hash,due);
   const state=await page.evaluate(async({url,readKey,writeKey})=>{
    const {createLearningProgress}=await import(url);
    const {records}=createLearningProgress().snapshot();
    return [records.get(readKey)?.result,records.get(writeKey)?.result];
   },{url:progressURL,readKey,writeKey});
   assert.deepEqual(state,['correct','attempted'],'navigation does not change task IDs or progress');

   // The production guard still takes precedence over the entire homepage.
   await page.evaluate(v=>{localStorage.setItem('de-a1.exam-attempts.v1',JSON.stringify(v));location.hash='#start';},active);
   await page.getByText(/Lernhilfen sind bis zur Abgabe oder zum Abbruch/).waitFor();
   assert.equal(await group.count(),0);assert.equal(await repeat.count(),0);
   await page.evaluate(()=>localStorage.removeItem('de-a1.exam-attempts.v1'));
   await page.reload();await repeat.waitFor();

   await page.addInitScript(()=>{
    const old=Storage.prototype.getItem;
    Storage.prototype.getItem=function(key){
     if(key.startsWith('a1-kurs-lernstand-v2'))throw Error('synthetic unavailable progress');
     return old.call(this,key);
    };
   });
   await page.reload();await group.waitFor();
   await page.getByText(/Der Lernstand ist gerade nicht verfügbar/).waitFor();
   assert.equal(await repeat.count(),0,'unreadable progress does not invent a repeat');
   assert.deepEqual(errors,[]);
   console.log('PASS '+width+' px: two access targets, original exercise IDs and counts, keyboard/touch, due/attempted sharing with Fortschritt, exam and unavailable progress guards.');
  }finally{await context.close();}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
