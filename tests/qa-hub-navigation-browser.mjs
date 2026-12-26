// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM=/path/to/chrome node tests/qa-hub-navigation-browser.mjs .
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'),prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
const manifest=JSON.parse(await readFile(path.join(dir,'lernnetz-release.json'),'utf8'));
const modules=path.join(dir,'_lernnetz',manifest.version,'modules/study');
const payload=await readFile(path.join(modules,'course-study-origin.js'));
const observer=await readFile(path.join(modules,'skill-step-origin.js'));
assert.match(payload.toString(),/export function courseStudyNavigation/u,'test must use the compiled course-side candidate');
assert.match(observer.toString(),/export function rememberSkillMapClick/u,'test must use the compiled lean map observer');
const server=createServer(async(req,res)=>{
 try{
   let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(p==='/other/faehigkeiten-baum.html')return res.writeHead(200,{'Content-Type':'text/html'}).end('<a href="'+prefix+'#lernweg/faehigkeiten/grundlagen/grundlagen-name">Other site</a>');
   if(!p.startsWith(prefix))return res.writeHead(404).end();
   p=p.slice(prefix.length);const file=path.resolve(dir,p+(!p||p.endsWith('/')?'index.html':''));
   if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
   res.writeHead(200,{'Content-Type':(mime[path.extname(file)]||'application/octet-stream')+'; charset=utf-8','Cache-Control':'no-store'}).end(await readFile(file));
 }catch{res.destroy();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port,home=origin+prefix;
const first='grundlagen-name',branch='#lernweg/faehigkeiten/grundlagen',step=branch+'/'+first;
const targetSelector='[data-skill-view="'+first+'"]';
const sampleExam=JSON.parse(await readFile(path.join(dir,'inhalte/lernen/sets/pruefungstraining-modell-a.json'),'utf8'));
const active={schemaVersion:1,current:{id:'qa-skill-nav-exam',setId:sampleExam.id,
 fingerprint:createHash('sha256').update(JSON.stringify(sampleExam.entries)).digest('hex'),
 revision:0,status:'active',entries:sampleExam.entries.map(e=>e.id),index:0,answers:{}},completed:{}};

let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 for(const [width,variant,mode] of [[320,'a','themes'],[390,'b','steps']]){
   const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(35000);
   const series='#lernweg/pilot-zug',railStep=series+'/ziffern',bonn=series+'/abfahrt-lesen';
   const atlas='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten='+variant;
   const railToolbar=(id)=>page.locator('[data-pilot-step="'+id+'"] .study-toolbar');
   const treeToolbar=(id)=>page.locator('[data-skill-view="'+id+'"] .study-toolbar');
   const getNet=toolbar=>toolbar.getByRole('link',{name:'Zum Lernnetz zurück · 返回学习网络'});
   const getOverview=toolbar=>toolbar.getByRole('link',{name:/Übersicht der Lernreihe|Pilotübersicht/u});
   const railReady=async(id,count)=>{
     const t=railToolbar(id);await t.waitFor();assert.equal(await t.getByRole('link').count(),count);return t;
   };
   const pageHash=()=>new URL(page.url()).hash;
   const bottom=page.locator('[data-course-nav]:visible');
   const onScreen=el=>el.evaluate(a=>a.getBoundingClientRect().bottom<document.querySelector('[data-course-nav]').getBoundingClientRect().top);
   try{
     await page.goto(home+railStep);
     const direct=await railReady('ziffern',1);
     assert.match(await direct.locator('.counter').innerText(),/1 von 19/u);
     assert.ok(await onScreen(getOverview(direct)));
     assert.equal(await bottom.getByRole('link').count(),4);
     await getOverview(direct).focus();await page.keyboard.press('Enter');
     await page.locator('[data-pilot-step="uebersicht"] .pilot-sections').waitFor();
     assert.equal(pageHash(),series);
     assert.equal(await railToolbar('uebersicht').count(),0);
     await page.getByRole('link',{name:/Mit Zahlen beginnen/u}).tap();
     await railReady('ziffern',1);

     await page.goto(home+'?netz-ursprung=all&netz-gruppen=v2-voll'+railStep+'?wiederholen=1');
     await railReady('ziffern',1);
     await page.locator('[data-pilot-step="ziffern"] .pilot-actions a').last().tap();
     assert.match(pageHash(),/\?wiederholen=1$/u);
     await page.getByRole('link',{name:/^Zurück · 上一步/u}).tap();
     await railReady('ziffern',1);
     assert.equal(pageHash(),railStep+'?wiederholen=1');
     await page.goto(home+series+'/abschluss');
     const completion=await railReady('abschluss',1);
     assert.equal(await getOverview(completion).getAttribute('href'),series);
     const repeat=page.locator('.pilot-sections a').first();
     assert.equal(await repeat.getAttribute('href'),railStep+'?wiederholen=1');
     await repeat.tap();await railReady('ziffern',1);
     await page.goto(home+branch);
     const directSection=treeToolbar('grundlagen');
     await directSection.waitFor();assert.equal(await directSection.getByRole('link').count(),1);
     await directSection.getByRole('link',{name:/Fähigkeitenbaum/u}).tap();
     await page.getByRole('link',{name:/Animierte Baumansicht/u}).waitFor();
     assert.equal(await treeToolbar('uebersicht').count(),0);
     await page.goto(home+branch+'/abschluss');await treeToolbar('grundlagen-abschluss').waitFor();
     assert.equal(await treeToolbar('grundlagen-abschluss').getByRole('link').count(),1);
     await page.getByRole('link',{name:/Abschnitt wiederholen/u}).tap();
     await treeToolbar('grundlagen').waitFor();assert.equal(pageHash(),branch+'?wiederholen=1');

     await page.goto(home+atlas);
     const graphReady=sel=>page.waitForFunction(sel=>document.querySelector('#graph')?.dataset.viewMode===sel,sel);
     if(mode==='steps'){await page.locator('[data-v4-mode="steps"]').focus();await page.keyboard.press('Enter');}
     await graphReady(mode);
     const query=page.locator('#search-input'),id='zug-abfahrt-lesen';
     await query.fill(id);
     const result=page.locator('[data-v4-search-row="'+id+'"] a[href*="'+bonn+'"]').first();
     await result.scrollIntoViewIfNeeded();
     const scrollBefore=await page.evaluate(()=>window.scrollY);
     await result.tap();
     const fromMap=await railReady('abfahrt-lesen',2),net=getNet(fromMap);
     await net.waitFor();
     assert.ok(await onScreen(net));
     const copied=await context.newPage();await copied.goto(page.url());
     const copiedRail=copied.locator('[data-pilot-step="abfahrt-lesen"] .study-toolbar');await copiedRail.waitFor();
     assert.equal(await copiedRail.getByRole('link').count(),1);await copied.close();
     await page.reload();await net.waitFor();
     await getOverview(fromMap).tap();
     await railReady('uebersicht',1);
     await page.goBack();await railReady('abfahrt-lesen',2);
     await page.goForward();await railReady('uebersicht',1);
     await page.getByRole('link',{name:/Mit Zahlen beginnen/u}).tap();
     const railTop=await railReady('ziffern',2);
     await getNet(railTop).tap();
     await graphReady(mode);await result.waitFor();
     assert.equal(await query.inputValue(),id);
     assert.equal(await page.locator('[data-v2-gesture-mode]').getAttribute('data-v2-gesture-mode'),variant);
     await page.waitForFunction(start=>Math.abs(window.scrollY-start)<=20,scrollBefore);
     const savedUI=await page.evaluate(()=>{
       const s=JSON.parse(sessionStorage.getItem('a1-kurs-lernnetz-v4:all-v2-full'));return s?.views[s.mode]?.ui;
     });
     assert.equal(savedUI.searchId,id);assert.equal(savedUI.focus,'search');
     console.log('PASS '+width+' px '+mode+'/'+variant+': direct/copied rail, real Bonn departure and map search/scroll restoration through local series and forward/back, repeat, section tree, keyboard and bottom navigation');

     const abilityPage=await context.newPage();abilityPage.on('pageerror',e=>errors.push(e.message));abilityPage.setDefaultTimeout(45000);
     const detail='#faehigkeiten/sich-und-andere-vorstellen';
     await abilityPage.goto(home+atlas+detail);
     const launch=abilityPage.locator('.capability-actions a[href*="'+step+'"]').first();
     await launch.tap();
     const localSection=abilityPage.locator(targetSelector+' .study-toolbar');
     await localSection.getByRole('link',{name:/Abschnitt · 学习目录/u}).tap();
     const branchTools=abilityPage.locator('[data-skill-view="grundlagen"] .study-toolbar');
     await branchTools.waitFor();
     assert.equal(await branchTools.getByRole('link').count(),2);
     assert.equal(await branchTools.getByRole('link',{name:/^Fähigkeitenbaum/u}).count(),1);
     const branchNet=branchTools.getByRole('link',{name:/^Zum Lernnetz zurück/u});
     assert.equal(new URL(await branchNet.evaluate(a=>a.href)).hash,detail);
     await branchNet.tap();await launch.waitFor();assert.equal(new URL(abilityPage.url()).hash,detail);
     await abilityPage.evaluate(v=>localStorage.setItem('de-a1.exam-attempts.v1',JSON.stringify(v)),active);
     await page.goto(home+railStep);
     await page.getByText(/Lernhilfen sind bis zur Abgabe oder zum Abbruch/u).waitFor();
     assert.equal(await railToolbar('ziffern').count(),0);assert.equal(await bottom.count(),0);
     await abilityPage.close();assert.deepEqual(errors,[]);
     console.log('PASS '+width+' px: ability to section and back to its actual detail, cross-tab examination suppresses rail navigation');
   }finally{await context.close();}
 }
 console.log('Runtime '+manifest.version+' course-study-origin SHA-256 '+createHash('sha256').update(payload).digest('hex'));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
