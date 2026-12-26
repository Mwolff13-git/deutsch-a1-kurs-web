import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(process.argv[2]||'.'),mount='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
 try{const pathname=new URL(req.url,'http://localhost').pathname;if(!pathname.startsWith(mount))throw Error('path');
  let name=decodeURIComponent(pathname.slice(mount.length));if(!name||name.endsWith('/'))name+='index.html';
  const filename=path.resolve(root,name);if(!filename.startsWith(root+path.sep))throw Error('outside');
  const data=await readFile(filename);
  res.writeHead(200,{'Content-Type':(mime[path.extname(name)]||'application/octet-stream')+'; charset=utf-8','Cache-Control':name.startsWith('_lernnetz/')?'public,max-age=31536000,immutable':'no-cache'}).end(data);
 }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port+mount;
const {version}=JSON.parse(await readFile(path.join(root,'lernnetz-release.json'),'utf8'));
const row='finder-06/a1-alltag-f01',aTheme='t:freizeit',aSub='sub:freizeit:meet-invitations',bTheme='t:umwelt',bSub='sub:umwelt:weather-seasons';
const count=p=>p.locator('[data-practice-total]').getAttribute('data-practice-count');
const query=p=>p.locator('[data-practice-query]'),filter=p=>p.locator('[data-practice-form]');
const theme=(p,id)=>p.locator('[data-practice-theme="'+id+'"]'),sub=(p,id)=>p.locator('[data-practice-subtopic="'+id+'"]');
const task=(scope,id)=>scope.locator('[data-practice-entry="'+id+'"]');
const selectMode=async(p,mode)=>p.locator('[data-practice-view="'+mode+'"]').click();
const toggle=async(scope)=>{if(!(await scope.evaluate(e=>e.open)))await scope.locator(':scope > summary').click()};
const openRow=async(p,t,s,id)=>{await toggle(theme(p,t));await toggle(sub(p,s));const link=task(sub(p,s),id);await link.waitFor();return link;};
const waitExercise=async(p,id)=>{await p.locator('[data-course-entry="'+id.split('/')[1]+'"]').waitFor();assert.ok(p.url().endsWith('#ueben/'+id));};
const progress=p=>p.evaluate(async({base,version,id})=>{
 const m=await import(base+'_lernnetz/'+version+'/modules/study/learning-progress-v2.js');const s=m.createLearningProgress().snapshot();
 return {count:s.records.size,state:m.learningResult(s,id),all:[...s.records.keys()]};
},{base,version,id:row});
const fit=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow: '+p.url());
const widths=(process.env.CATALOG_BROWSER_WIDTHS??'320,390,1280').split(',').filter(Boolean).map(Number);
try{
 for(const width of widths){
  const mobile=width<400,browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
  try{
   const context=await browser.newContext({viewport:{width,height:mobile?800:860},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});
   const p=await context.newPage();p.setDefaultTimeout(20000);const errors=[],requests=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(r.url()));
   await p.goto(base+'#start');await p.locator('.course-home a[href="#ueben"]').click();await query(p).waitFor();
   assert.equal(await count(p),'1122');assert.equal(await p.locator('[data-practice-theme]').count(),10);assert.equal(await p.locator('[data-practice-theme][open]').count(),0);
   assert.equal(await p.locator('[data-practice-cross] > summary [data-practice-count]').getAttribute('data-practice-count'),'63');await fit(p);
   assert.equal(await p.locator('[data-practice-theme] > summary').evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().height>=44)),true);
   if(process.env.CATALOG_SCREENSHOT_DIR&&width===390){await mkdir(process.env.CATALOG_SCREENSHOT_DIR,{recursive:true});await p.screenshot({path:path.join(process.env.CATALOG_SCREENSHOT_DIR,'practice-390.png'),fullPage:true});}
   const entry=await openRow(p,aTheme,aSub,row);
   const second=await openRow(p,bTheme,bSub,row);
   assert.equal(await entry.getAttribute('href'),await second.getAttribute('href'));await fit(p);
   assert.equal(requests.filter(url=>url.includes('/sets/')).length,0,'no source sets loaded while browsing the catalogue');
   const side=await entry.getAttribute('data-practice-occurrence');await entry.scrollIntoViewIfNeeded();
   const scroll=await p.evaluate(()=>window.scrollY);
   await entry.click();await waitExercise(p,row);
   await p.getByRole('button',{name:/Bei ihr zu Hause/}).click();
   await p.waitForFunction(()=>document.querySelector('article .feedback')?.dataset.correct==='true');
   assert.deepEqual(await progress(p),{count:1,state:'correct',all:[row]});
   await p.goBack();await query(p).waitFor();await p.waitForFunction(side=>document.activeElement?.dataset.practiceOccurrence===side,side);
   assert.equal(await theme(p,aTheme).evaluate(el=>el.open),true);assert.equal(await sub(p,aSub).evaluate(el=>el.open),true);
   assert.ok(Math.abs(await p.evaluate(()=>window.scrollY)-scroll)<50,'back restores actual scroll');
   const next=await openRow(p,bTheme,bSub,row);
   await next.click();await waitExercise(p,row);await p.getByRole('button',{name:/Bei ihr zu Hause/}).click();
   await p.waitForFunction(()=>document.querySelector('article .feedback')?.dataset.correct==='true');
   assert.deepEqual(await progress(p),{count:1,state:'correct',all:[row]},'same canonical ID never counted twice');
   await p.goBack();await query(p).waitFor();
   await query(p).fill('Wo feiert Lisa, wenn es regnet?');
   // Titles, not answer fields: exact ID is always a reliable universal search.
   await query(p).fill(row);assert.equal(await count(p),'1');assert.equal(await task(p,row).count(),1);
   await filter(p).selectOption('listen');assert.equal(await count(p),'0');
   await filter(p).selectOption('read');assert.equal(await count(p),'1');
   await query(p).fill('邻里');await filter(p).selectOption('listen');assert.ok(Number(await count(p))>0);
   await query(p).fill('自行车应放在哪里');const zh=task(p,'a1-m07-l03/m07-l03-lh1');await zh.waitFor();assert.equal(await zh.count(),1);
   assert.ok((await p.locator('.practice-catalog-entry-link').allTextContents()).every(s=>s.includes('听')||s.includes('Hören')));
   await query(p).fill('zzzzz无意义');assert.equal(await count(p),'0');await p.getByRole('button',{name:/Filter zurücksetzen/}).click();assert.equal(await count(p),'1122');
   await query(p).fill('Was gilt jetzt?');
   // These formerly looked identical; retain separate canonical direct
   // links and expose the real source position rather than answer text.
   const collisionRows=p.locator('[data-practice-entry]').filter({hasText:/Was gilt jetzt\?/});
   const matches=await collisionRows.evaluateAll(nodes=>nodes.map(a=>({id:a.dataset.practiceEntry,title:a.firstChild.textContent,context:a.querySelector('.practice-catalog-context')?.textContent})));
   assert.ok(matches.some(r=>/Aufgabe \d+/.test(r.context)&&/第\d+题/.test(r.context)));
   assert.equal(new Set(matches.map(r=>r.id)).size,matches.length);
   assert.equal(new Set(matches.map(r=>r.title+r.context)).size,matches.length);
   await p.getByRole('button',{name:/Filter zurücksetzen/}).click();
   await selectMode(p,'all');assert.equal(await p.locator('[data-practice-entry]').count(),24);
   await p.getByRole('button',{name:/Weitere Aufgaben/}).click();assert.equal(await p.locator('[data-practice-entry]').count(),48);
   await selectMode(p,'packages');assert.equal(await p.locator('[data-practice-package]').count(),16);
   const packageMore=p.getByRole('button',{name:/Weitere Pakete/});await packageMore.click();assert.equal(await p.locator('[data-practice-package]').count(),32);
   const original=p.locator('details[data-practice-package]').first();await toggle(original);
   const originalLink=original.getByRole('link',{name:/Ganzes Originalpaket öffnen/});const href=await originalLink.getAttribute('href');
   await originalLink.click();await p.waitForFunction(h=>location.hash.startsWith(h),href);await p.locator('.study-set-title').waitFor();
   await p.goto(base+'#ueben/'+row);await waitExercise(p,row);await fit(p);
   // Actual Settings export, course reset, import saved file; synthetic browser state only.
   if(width===390){
    await p.goto(base+'#einstellungen');
    const downloadPromise=p.waitForEvent('download');await p.getByRole('button',{name:/Lernstand exportieren/}).click();const download=await downloadPromise;
    const backup=await readFile(await download.path());assert.ok(backup.includes(Buffer.from(row)));
    await p.getByRole('button',{name:/Kurs-Lernstand zurücksetzen/}).click();
    await p.getByRole('button',{name:/Kurs-Lernstand zurücksetzen/}).last().click();
    await p.getByText('Der Kurs-Lernstand wurde zurückgesetzt.',{exact:false}).waitFor();assert.equal((await progress(p)).count,0);
    await p.locator('input[type=file]').setInputFiles({name:'synthetic-backup.json',mimeType:'application/json',buffer:backup});
    await p.getByRole('button',{name:/Import bestätigen/}).click();
    await p.waitForFunction(async({base,version,id})=>{const m=await import(base+'_lernnetz/'+version+'/modules/study/learning-progress-v2.js');return m.learningResult(m.createLearningProgress().snapshot(),id)==='correct';},{base,version,id:row});
    assert.deepEqual(await progress(p),{count:1,state:'correct',all:[row]});
    await p.reload();await p.getByRole('button',{name:/Lernstand exportieren/}).waitFor();assert.equal((await progress(p)).count,1);
   }
   assert.deepEqual(errors,[]);console.log('PASS '+width+': actual navigation, thematic duplicate, exact progress, search/forms/pagination, package route, back/focus/scroll, old deep link'+(width===390?', Settings export/reset/import/reload':''));
   await context.close();
  }finally{await browser.close();}
 }
 // New context, index failed → all safe ordinary rows fallback → explicit retry.
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await browser.newContext({viewport:{width:390,height:800},isMobile:true,hasTouch:true}),p=await c.newPage();p.setDefaultTimeout(20000);
  let fail=true,intercepted=0;p.on('pageerror',e=>console.error('guard error',e.message));await p.route('**/kursuebungen.json',route=>{intercepted++;return fail?route.fulfill({status:503,body:'unavailable',contentType:'text/plain'}):route.continue();});
  await p.goto(base+'#ueben');await p.getByText('Die Themen und Übungsformen sind gerade nicht verfügbar.',{exact:false}).waitFor().catch(async error=>{console.error('fallback diagnostic',intercepted,await p.locator('body').innerText());throw error;});
  assert.equal(await count(p),'1122');assert.ok(await filter(p).isDisabled());await query(p).fill(row);assert.equal(await task(p,row).count(),1);
  fail=false;await p.getByRole('button',{name:/Erneut laden/}).click();await p.waitForFunction(()=>!document.querySelector('[data-practice-form]')?.disabled);assert.equal(await count(p),'1');
  const peer=await c.newPage();await peer.goto(base+'#ueben/pruefungstraining-gesamt');await peer.getByRole('button',{name:/Probeprüfung starten/}).click();
  await p.waitForFunction(()=>document.querySelector('[data-course-nav]')?.hidden&&!document.querySelector('[data-practice-catalog]'));
  assert.equal(await p.locator('[data-practice-entry]').count(),0);
  assert.equal(await p.locator('a[href="#pruefungen"]').count(),0);console.log('PASS fallback 503, retry, active exam cross-tab shield');await c.close();
 }finally{await browser.close();}
}finally{await new Promise(resolve=>server.close(resolve));}
