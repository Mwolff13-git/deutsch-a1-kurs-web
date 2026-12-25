// Built-release regression; real Chromium playback of exact course recordings.
// Usage CHROMIUM=/path/chrome node tests/study-browser-clock-practice.mjs .
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(process.argv[2]||'.');
const {chromium}=createRequire(path.join(root,'package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.mp3':'audio/mpeg','.m4a':'audio/mp4'};
const catalogue=JSON.parse(await readFile(path.join(root,'uhr/inhalte/uhr-dialog-quiz.json'),'utf8'));
const requests=[];
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');if(!url.pathname.startsWith(prefix))return res.writeHead(404).end();
  const rel=decodeURIComponent(url.pathname.slice(prefix.length));requests.push(rel);
  const file=path.resolve(root,rel.endsWith('/')||!rel?rel+'index.html':rel);if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
  const body=await readFile(file),headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':body.length,'Cache-Control':'no-store'};
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  if(range&&/^audio\//.test(headers['Content-Type'])){const a=Number(range[1]),b=range[2]?Math.min(Number(range[2]),body.length-1):body.length-1;
   if(a>b)return res.writeHead(416,{'Content-Range':'bytes */'+body.length}).end();
   return res.writeHead(206,{...headers,'Accept-Ranges':'bytes','Content-Length':b-a+1,'Content-Range':`bytes ${a}-${b}/${body.length}`}).end(body.subarray(a,b+1));}
  res.writeHead(200,headers).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix,route=home+'uhr/?netz-ursprung=all&netz-gruppen=v2-voll&netz-gesten=b';
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
  const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(20000);
  const mode=async m=>{await p.locator('[data-mode=practice]').click();await p.locator('[data-practice-mode='+m+']').click();};
  const setup=async m=>{await mode(m);await p.getByRole('button',{name:/Runde starten/}).click();await p.locator('[data-clock-practice-question]').waitFor();};
  const snapshot=()=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
  try{
   await p.goto(route);await p.locator('.clock-packages details').first().waitFor();
   await p.evaluate(()=>{localStorage.setItem('a1-kurs:uhr:deutsch-a1-web.clock.v1',JSON.stringify({version:1,lessons:{'halb-acht':{attempts:3,correct:2}}}));localStorage.setItem('deutsch-a1-web.clock.v1','standalone-sentinel');});
   await p.reload();await p.locator('.clock-packages details').first().waitFor();
   const before=await snapshot();
   assert.equal(await p.locator('.clock-packages details').count(),4);assert.equal(await p.locator('.clock-packages button').count(),14);
   const lesson=p.locator('[data-clock-lesson-id=uhr-zeitraeume]');await lesson.evaluate(node=>node.closest('details').open=true);await lesson.click();
   await p.getByRole('button',{name:/^Weiter/}).click();await p.locator('[data-clock-lesson-id=uhr-unterwegs][aria-current=true]').waitFor();
   await p.getByRole('button',{name:/^Weiter/}).click();await p.locator('[data-clock-lesson-id=uhr-regional][aria-current=true]').waitFor();
   await setup('time-expression');
   for(let i=0;i<6;i++){
    const check=p.getByRole('button',{name:/^Antwort prüfen/});assert.equal(await check.isDisabled(),true);
    await p.locator('.clock-option-list button').first().click();assert.equal(await check.isEnabled(),true);await check.click();
    assert.equal(await check.isDisabled(),true);await p.getByRole('button',{name:/^Weiter/}).click();
   }
   await p.getByRole('heading',{name:/Rundenergebnis/}).waitFor();assert.deepEqual(await snapshot(),before);
   await setup('dialogue');
   const title=(await p.locator('[data-clock-practice-question] h3').nth(1).innerText());
   const stimulus=catalogue.stimuli.find(s=>title===s.title.de+' · '+s.title.zh);assert.ok(stimulus);
   const selectedPath=stimulus.audio.normal.url;assert.match(selectedPath,/^medien\/lernen\/[a-f0-9]{64}\.wav$/);
   const source=await readFile(path.join(root,selectedPath));assert.equal(createHash('sha256').update(source).digest('hex'),stimulus.audio.normal.sha256);
   const checkAll=p.getByRole('button',{name:/Alle Antworten prüfen/});assert.equal(await checkAll.isDisabled(),true);
   assert.equal(await p.locator('.clock-transcript').count(),0);
   const groups=p.locator('.clock-dialogue-question');assert.equal(await groups.count(),stimulus.questions.length);
   for(let i=0;i<stimulus.questions.length;i++){
    const q=stimulus.questions[i],option=q.options[q.correct];
    await groups.nth(i).getByRole('button',{name:option.de+' · '+option.zh,exact:true}).click();
   }
   assert.equal(await checkAll.isDisabled(),true,'silent answers must not count');
   await p.getByRole('button',{name:/^Audio anhören/}).click();
   await p.waitForFunction(()=>document.querySelector('.clock-practice audio')?.currentTime>0);
   assert.equal(await p.locator('.clock-practice audio').getAttribute('src'),home+selectedPath);
   await p.waitForFunction(()=>document.querySelector('.clock-practice audio')?.ended,undefined,{timeout:40000});
   await p.waitForFunction(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Alle Antworten prüfen'))?.disabled===false);
   await checkAll.click();assert.equal(await checkAll.isDisabled(),true);assert.equal(await p.locator('.clock-transcript').count(),2);await p.locator('.feedback details summary').click();assert.ok(await p.locator('.clock-transcript mark').count()>0);
   assert.deepEqual(await snapshot(),before,'new practice does not mutate stored course or standalone state');
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   const returnHref=await p.locator('[data-course-link=lernnetz]').getAttribute('href');assert.equal(new URL(returnHref,route).searchParams.get('netz-gruppen'),'v2-voll');assert.equal(new URL(returnHref,route).searchParams.get('netz-gesten'),'b');assert.equal(new URL(returnHref,route).searchParams.get('netz-v4'),'all');
   // Actual native exam controller state, via active and paused storage entries;
   // no fake DOM guard and no bypass of exam module's validation.
   const fixture={schemaVersion:1,current:{id:'clock-practice-test',setId:'pruefungstraining-gesamt',fingerprint:'a'.repeat(64),status:'active',revision:0,entries:['one'],index:0,answers:{}},completed:{}};
   for(const status of ['active','paused']){
    fixture.current.status=status;fixture.current.revision++;
    await p.evaluate(f=>localStorage.setItem('de-a1.exam-attempts.v1',JSON.stringify(f)),fixture);
    const mark=requests.length;await p.goto(route);await p.locator('[data-exam-shield]:not([hidden]) a').waitFor();
    assert.equal(await p.locator('[data-exam-content]').isVisible(),false);
    assert.ok(!requests.slice(mark).some(r=>r.endsWith('/uhr/inhalte/module.json')||r.endsWith('/uhr/inhalte/uhr-dialog-quiz.json')||r.endsWith('/uhr/medien/manifest.json')));
   }
   assert.deepEqual(errors,[]);console.log('PASS '+width+'px: native clock practice package order, six dynamic scores, actual byte-identical dialogue audio and gated atomic score, storage and V2 unchanged, active/paused exam guards.');
  }finally{await context.close();}
 }
}finally{await browser?.close();server.close();}
