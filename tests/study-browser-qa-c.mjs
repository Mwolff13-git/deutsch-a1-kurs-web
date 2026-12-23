// Run against an immutable built Pages copy: PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM=/path/to/chrome-headless-shell CLOCK_WAV=/path/volle-stunden.wav node tests/study-browser-qa-c.mjs /path/to/staging
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'),prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  const rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const p=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!url.pathname.startsWith(prefix)||!p.startsWith(dir+path.sep))return res.writeHead(404).end();
  const data=await readFile(p);
  res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
 }catch{res.writeHead(404).end();}
});
const wav=await readFile(process.env.CLOCK_WAV);
assert.equal(createHash('sha256').update(wav).digest('hex'),'3fd2c287abee22a82abf4cf38675c35519f3e7a9cbf2bd41aabba3f455f24705');
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:840},hasTouch:true,isMobile:true});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let failLessons=true,failIndex=true;
  await page.route('**/uhr/inhalte/module.json',async route=>{if(failLessons){await new Promise(r=>setTimeout(r,700));await route.fulfill({status:503,body:'unavailable'});}else await route.continue();});
  await page.route('**/uhr/medien/freie-uhr/index.json*',route=>failIndex?route.fulfill({status:503,body:'unavailable'}):route.continue());
  await page.route('https://mwolff13-git.github.io/deutsch-a1-web/medien/uhr/volle-stunden.wav',route=>route.fulfill({status:200,contentType:'audio/wav',body:wav}));
  await page.goto(home+'uhr/');
  await page.locator('[data-clock-catalogue-status]').waitFor();
  await page.locator('[data-mode=free]').click();
  const hours=page.locator('.free-clock-field select').nth(0),minutes=page.locator('.free-clock-field select').nth(1);
  await hours.selectOption('8');await minutes.selectOption('45');
  const freeRetry=page.getByRole('button',{name:/Aufnahmen erneut laden/}),lessonRetry=page.getByRole('button',{name:/Lektionen erneut laden/});
  await freeRetry.waitFor();await lessonRetry.waitFor();
  assert.equal(await page.locator('[data-mode=learn]').isDisabled(),true);
  failIndex=false;await freeRetry.click();await page.locator('.free-voice-button').first().waitFor();
  assert.equal(await page.locator('.dial-readout time').textContent(),'08:45');
  assert.equal(await lessonRetry.isVisible(),true,'retry must not reset unrelated lesson failure');
  failLessons=false;await lessonRetry.click();
  await page.waitForFunction(()=>!document.querySelector('[data-mode=learn]').disabled);
  assert.equal(await page.locator('.dial-readout time').textContent(),'08:45');
  assert.equal(await page.locator('.free-voice-button').count()>0,true);
  // Real hour-hand drag on the painted line at 08:45, slightly along the
  // same angle. A following +30° drag selects the next hour exactly.
  const dial=page.locator('.free-clock-face');await dial.scrollIntoViewIfNeeded();
  const r=await dial.boundingBox(),cx=r.x+r.width/2,cy=r.y+r.height/2;
  const point=(deg,radius)=>({x:cx+Math.sin(deg*Math.PI/180)*r.width*radius,y:cy-Math.cos(deg*Math.PI/180)*r.width*radius});
  const a=point(262.5,.15),b=point(262.5,.20),c=point(292.5,.20);
  await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y);assert.equal(await page.locator('.dial-readout time').textContent(),'08:45');
  await page.mouse.move(c.x,c.y);await page.mouse.up();assert.equal(await page.locator('.dial-readout time').textContent(),'09:45');
  await page.locator('[data-mode=quiz]').click();
  await page.locator('.controls .primary').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.choices button')].every(b=>!b.disabled),null,{timeout:16000});
  await page.locator('.choices button').filter({hasText:'07:00'}).click();
  const feedback=page.locator('.feedback[data-correct=false]');await feedback.waitFor();
  assert.match(await feedback.textContent(),/Bei vollen Stunden steht/);
  assert.match(await feedback.textContent(),/整点说法/);
  // Both caught failures recovered, and an exam guard prevents fresh fetches.
  await page.evaluate(()=>localStorage.setItem('de-a1.exam-attempts.v1','damaged'));
  let newRequests=0;page.on('request',req=>{if(/\/uhr\/(inhalte\/module\.json|medien\/frei[e]-uhr\/index\.json)/.test(req.url()))newRequests++;});
  await page.goto(home+'uhr/');
  await page.waitForFunction(()=>document.body.hasAttribute('data-exam-blocked')&&!document.querySelector('[data-exam-shield]').hidden);
  assert.equal(newRequests,0);
  await page.evaluate(()=>localStorage.removeItem('de-a1.exam-attempts.v1'));
  await page.goto(home+'faehigkeiten-baum.html?netz-v4=all');
  await page.locator('[data-network-node]').first().waitFor();
  await page.locator('#search-input').fill('Termin');
  const more=page.getByRole('button',{name:/Weitere Treffer/});await more.waitFor();await more.focus();await more.press('Enter');
  await page.waitForFunction(()=>document.querySelectorAll('[data-v4-search-id]').length>40);
  assert.notEqual(await page.evaluate(()=>document.activeElement.tagName),'BODY');
  const edgePicker=page.locator('[data-v4-edge-picker]');await edgePicker.locator('summary').click();
  const select=edgePicker.locator('select');assert.ok(await select.locator('option').count()>1);
  await select.selectOption({index:1});await edgePicker.locator('button').press('Enter');
  assert.equal(await page.locator('#skill-related-notes').isVisible(),true);
  assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H3');
  await page.getByRole('button',{name:/Zur Verbindungsauswahl/}).click();
  assert.equal(await page.evaluate(()=>document.activeElement.hasAttribute('data-v4-edge-select')),true);
  // Test fit→plus→minus inverse and next minus semantic Back.
  await page.locator('.graph-options > summary').click();await page.locator('#group-picker').selectOption('t:person');await page.waitForFunction(()=>document.querySelector('#graph').dataset.focusId==='t:person');
  const frame=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('a1-kurs-lernnetz-v4:all')).views.themes.frame);
  const before=await frame();await page.locator('#zoom-in').click();
  const up=await frame();assert.ok(up.camera.z>before.camera.z);
  await page.locator('#zoom-out').click();const down=await frame();
  assert.equal(down.focus,'t:person');assert.ok(Math.abs(down.camera.z-before.camera.z)<1e-6);
  await page.locator('#zoom-out').click();await page.waitForFunction(()=>document.querySelector('#graph').dataset.focusId==='a1-root');
  assert.deepEqual(errors,[]);await context.close();
  console.log('PASS '+width+'px: separate clock recovery, hour drag, exact quiz rule feedback, exam guard, edge keyboard explanation, pagination focus, +/- inverse and semantic Back.');
 }
}finally{await browser?.close();server.close();}
