// Actual immutable candidate browser routes. No source path rewrites or real learner data.
// CHROMIUM=/path/chrome node tests/qa-r3-ui-browser.mjs .
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import {resolveNumberGroups} from '../modules/study/course-number-groups.js';
import {resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'),prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.ogg':'audio/ogg','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const file=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!url.pathname.startsWith(prefix)||!file.startsWith(dir+path.sep))return res.writeHead(404).end();
  const data=await readFile(file);
  return res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':data.length,'Cache-Control':'no-store'}).end(data);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix;
const data=async name=>JSON.parse(await readFile(path.join(dir,'inhalte/lernen',name),'utf8'));
const catalogue=(await data('katalog.json')).sets;
const groups=resolveNumberGroups(resolveCourseIndex(await data('kursmenue.json'),new Map(catalogue.map(s=>[s.id,s]))));
const exam=await data('sets/pruefungstraining-modell-a.json');
const release=JSON.parse(await readFile(path.join(dir,'lernnetz-release.json'),'utf8'));
const progressUrl=home+'_lernnetz/'+release.version+'/modules/study/learning-progress-v2.js';
const examKey='de-a1.exam-attempts.v1';
const active={schemaVersion:1,current:{id:'qa-r3-ui-active',setId:exam.id,fingerprint:createHash('sha256').update(JSON.stringify(exam.entries)).digest('hex'),revision:0,status:'active',entries:exam.entries.map(e=>e.id),index:0,answers:{}},completed:{}};
const writePeer=async(peer,key,value)=>peer.evaluate(({key,value})=>{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);},{key,value});
const exercise=(page,row)=>page.locator('[data-course-set="'+row.set.id+'"][data-course-entry="'+row.key.split('/')[1]+'"]');
const ordinary=page=>page.locator('[data-study-ordinary-actions]');
const numbers=row=>row.href+'?modul=zahlen';
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(25000);
  try{
   let available=false,failures=0;
   await page.route('**/inhalte/lernen/kursmenue.json',route=>{
    if(available)return route.continue();
    failures++;return route.fulfill({status:503,contentType:'text/plain',body:'synthetic unavailable index'});
   });
   // Known problematic positions in all five reviewed groups, not invented
   // tasks. Verify the actual native toolbar keeps Zahlenscoped choices.
   for(const group of groups){
    const row=group.rows[Math.min(2,group.rows.length-2)];
    await page.goto(home+numbers(row));
    const view=exercise(page,row);await view.waitFor();
    await view.getByText(/Zahlenauswahl nicht verfügbar/).waitFor();
    assert.equal(await view.locator('.study-toolbar .counter').count(),0);
    assert.equal(await ordinary(page).count(),0);
    assert.equal(await view.getByRole('link',{name:/Zur Auswahl: Zahlen & Mengen/}).getAttribute('href'),'#modul/zahlen');
    assert.equal(new URL(page.url()).hash,numbers(row));
   }
   assert.ok(failures>=5);
   const row=groups[3].rows.find(r=>r.key==='module-lebensmittel/lebensmittel-write');
   const group=groups[3],at=group.rows.indexOf(row);
   await page.goto(home+numbers(row));await exercise(page,row).waitFor();
   const draft='Synthetischer R3-Entwurf für eine Bestellung.';
   await exercise(page,row).locator('textarea').fill(draft);
   available=true;
   await page.getByRole('button',{name:/Übersicht erneut laden/}).click();
   await ordinary(page).waitFor();
   assert.equal(new URL(page.url()).hash,numbers(row));
   assert.equal(await exercise(page,row).locator('textarea').inputValue(),draft);
   assert.match(await exercise(page,row).locator('.study-toolbar .counter').textContent(),new RegExp((at+1)+' / '+group.rows.length));
   await ordinary(page).getByRole('button',{name:/^Weiter/}).click();
   await exercise(page,group.rows[at+1]).waitFor();
   assert.equal(new URL(page.url()).hash,numbers(group.rows[at+1]));
   // A forged marker cannot invent a number group; preserve the existing
   // ordinary route behavior for non-members.
   await page.goto(home+'#lernweg/lernweg-tag-13/d13-m04-l01-review-frage?modul=zahlen');
   const nonNumber=page.locator('[data-course-entry="d13-m04-l01-review-frage"]');await nonNumber.waitFor();
   await nonNumber.getByRole('link',{name:/Alle Themen/}).waitFor();
   assert.equal(await nonNumber.getByRole('link',{name:/Zur Auswahl: Zahlen & Mengen/}).count(),0);
   await ordinary(page).waitFor();
   await page.goto(home+'#lernweg/lernweg-tag-13/d13-m04-l01-review-frage');
   await ordinary(page).waitFor();
   assert.equal(new URL(page.url()).hash,'#lernweg/lernweg-tag-13/d13-m04-l01-review-frage');
   // Seven direct review URLs when no attempt exists: no false active-exam
   // warning, no protected content. A real same-origin peer storage update
   // activates the actual app shield and its subsequent removal restores copy.
   for(const set of catalogue.filter(s=>s.track==='pruefung')){
    await page.goto(home+'#nachbereitung/'+set.id);
    await page.getByText(/Nachbereitung ist nach Abgabe eines vollständigen Versuchs verfügbar/).waitFor();
    assert.equal(await page.locator('[data-course-nav]').isVisible(),true);
    assert.equal(await page.locator('[data-exam-review]').count(),0);
    assert.equal(await page.getByText(/Lernhilfen sind bis zur Abgabe oder zum Abbruch/).count(),0);
   }
   const peer=await context.newPage();await peer.goto(home);
   await page.bringToFront();
   await writePeer(peer,examKey,JSON.stringify(active));
   await page.getByText(/Lernhilfen sind bis zur Abgabe oder zum Abbruch/).waitFor();
   assert.equal(await page.locator('[data-course-nav]').isVisible(),false);
   assert.equal(await page.locator('[data-exam-review]').count(),0);
   await writePeer(peer,examKey,null);
   await page.getByText(/Nachbereitung ist nach Abgabe eines vollständigen Versuchs verfügbar/).waitFor();
   assert.equal(await page.locator('[data-course-nav]').isVisible(),true);
   // Open and focus the actual native disclosure. Check native storage
   // event delivery, then node identity, expanded state and keyboard target.
   await page.goto(home+'#ueben/module-bestellen/bestellen-word-1');
   const details=page.locator('.study-learning-context details').filter({has:page.getByText('Passende Fähigkeiten',{exact:false})}).first();
   await details.locator('summary').click();
   const anchor=details.locator('a').first();await anchor.focus();
   await page.evaluate(()=>{
     window.__qaDisclosure=[...document.querySelectorAll('.study-learning-context details')].find(d=>d.querySelector('summary')?.textContent.includes('Passende Fähigkeiten'));
     window.__qaLink=document.activeElement;
     window.__qaStorage=[];
     window.addEventListener('storage',e=>window.__qaStorage.push(e.key));
   });
   await writePeer(peer,'qa-r3-unrelated','changed');
   await page.waitForFunction(()=>window.__qaStorage.includes('qa-r3-unrelated'));
   const continuity=()=>page.evaluate(()=>window.__qaDisclosure.isConnected&&window.__qaDisclosure.open&&window.__qaLink.isConnected&&document.activeElement===window.__qaLink);
   assert.equal(await continuity(),true,'irrelevant update preserves real DOM focus');
   const saved=await peer.evaluate(async url=>{
    const {createLearningProgress}=await import(url);
    return createLearningProgress({storage:localStorage}).record('module-bestellen/bestellen-word-1','learned');
   },progressUrl);
   assert.equal(saved.ok,true);
   await page.getByRole('status').filter({hasText:/^Gelernt/}).waitFor();
   await page.waitForFunction(()=>window.__qaStorage.some(key=>key?.startsWith('a1-kurs-lernstand-v2:')));
   assert.equal(await continuity(),true,'relevant update still refreshes data, retains permitted disclosure');
   await writePeer(peer,examKey,JSON.stringify(active));
   await page.getByText(/Lernhilfen sind bis zur Abgabe oder zum Abbruch/).waitFor();
   assert.equal(await page.evaluate(()=>!window.__qaLink.isConnected&&document.activeElement!==window.__qaLink),true);
   assert.equal(await details.count(),0);
   await writePeer(peer,examKey,null);await details.waitFor();
   assert.equal(await details.evaluate(node=>node.open),false);
   assert.equal(await page.evaluate(()=>document.activeElement===window.__qaLink),false);
   assert.deepEqual(errors,[]);
   await peer.close();
   console.log('PASS '+width+'px native: five failed numbers-group routes and draft recovery, invalid scope, seven unavailable reviews + peer exam shield, real open disclosure/focus continuity and valid peer learning update.');
  }finally{await context.close();}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
