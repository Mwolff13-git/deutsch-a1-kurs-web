import {clickSettled,waitVerbWrites} from './helpers/verb-browser-sync.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {INSIGHTS_KEY as k} from '../verben/modules/verb-insights-store.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url))),prefix='/deutsch-a1-kurs-web/';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.txt':'text/plain; charset=utf-8','.mp3':'audio/mpeg','.wav':'audio/wav'};
const nav=(p,key)=>p.locator('.gv-nav [data-action="'+key+'"]');
const key='a1-kurs:verben:'+k;
const answers=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),key);
const click=(p,txt)=>clickSettled(p.locator('#content button').filter({hasText:txt}).first());
test('QA D: actual 320/390 grammar, meter and hints, two-tab insights and deferred quiz evidence',async()=>{
 const server=createServer(async(req,res)=>{
  try{const u=new URL(req.url,'http://localhost'),rel=decodeURIComponent(u.pathname).slice(prefix.length);if(!u.pathname.startsWith(prefix))throw Error('prefix');
   const file=path.resolve(root,rel.endsWith('/')||!rel?rel+'index.html':rel);if(!file.startsWith(root+path.sep))throw Error('path');
   const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||process.env.EDGE_PATH||undefined});
  const course='http://127.0.0.1:'+server.address().port+prefix,url=course+'verben/',ctx=await browser.newContext({viewport:{width:320,height:820},isMobile:true,hasTouch:true});
  const p=await ctx.newPage();p.setDefaultTimeout(20000);const error=[];p.on('pageerror',e=>error.push(e.message));const clips=[];p.on('request',r=>{if(r.url().includes('.mp3'))clips.push(r.url());});
  await p.goto(url);await nav(p,'home').waitFor();
  assert.equal(await p.locator('#counter').isVisible(),true);assert.equal(await p.locator('#taskProgress').isVisible(),true);
  assert.match(await nav(p,'home').innerText(),/Verben-Start/);assert.match(await nav(p,'progress').innerText(),/Verben-Fortschritt/);
  for(const suffix of ['?ansicht=grammatik','?grammatik=ort-zeit']){
   await p.goto(url+suffix);await nav(p,'practice').waitFor();
   assert.equal(await p.locator('#counter').innerText(),'0 / 152');assert.equal(await p.locator('#taskProgress').getAttribute('aria-valuenow'),'0');
  }
  await clickSettled(nav(p,'practice'));await clickSettled(p.locator('[data-mode=practice]'));await click(p,'Alle Themen (36 Aufgaben)');
  assert.match(await p.locator('#content h2').innerText(),/Ich _____ Deutsch/);
  assert.equal(await p.locator('#content [data-spoken=lerne]').count(),0);
  await clickSettled(p.locator('#content h2 [data-spoken=Ich]'));await p.locator('.gv-word-tip').waitFor();
  await p.keyboard.press('Escape');await p.locator('.gv-word-tip').waitFor({state:'hidden'});
  await click(p,'lerne');await p.locator('#content .grammar-next button').waitFor();assert.equal(await p.locator('#content h2 .gv-word-tip').count(),0);
  const clip=p.locator('#content [data-spoken="Ich lerne Deutsch."]');await clip.waitFor();
  await clickSettled(clip);
  await p.waitForFunction(()=>document.querySelector('#mediaStatus')?.textContent.includes('Wiedergabe')||document.querySelector('#mediaStatus')?.textContent.includes('正在播放'),{},{timeout:3000}).catch(()=>{});
  assert.ok(clips.some(s=>s.includes('91c2ccc21a71f1321ef05026.mp3')),'exact grammar sentence requested');
  // Restore selected answer before advancing; then restore Q2.
  await clickSettled(nav(p,'progress'));await p.locator('.gv-nav [data-action=progress][aria-current=page]').waitFor();await p.locator('#gv-insight-analysis').waitFor();await p.goBack();await p.locator('#content .grammar-next button').waitFor();
  assert.ok(await p.locator('.choices button').evaluateAll(xs=>xs.every(x=>x.disabled)));
  await click(p,'Weiter');assert.match(await p.locator('#content h2').innerText(),/Du _____ in Wuhan/);
  await clickSettled(nav(p,'progress'));await p.locator('.gv-nav [data-action=progress][aria-current=page]').waitFor();await p.locator('#gv-insight-analysis').waitFor();await p.goBack();assert.match(await p.locator('#content h2').innerText(),/Du _____ in Wuhan/);
  await click(p,'wohnst');await click(p,'Weiter');
  assert.equal(await answers(p),null,'basic grammar score not falsely added to insights');
  await click(p,'Zur Themenwahl');await click(p,'Bisherige Runde (12 Aufgaben)');
  assert.match(await p.locator('#content h2').innerText(),/Ich _____ Deutsch/);
  await clickSettled(p.locator('[data-choice="0"]'));await clickSettled(nav(p,'progress'));await p.locator('.gv-nav [data-action=progress][aria-current=page]').waitFor();await p.locator('#gv-insight-analysis').waitFor();await p.goBack();await p.locator('#nextGrammar').waitFor();
  assert.ok(await p.locator('#content [data-choice]').evaluateAll(xs=>xs.every(x=>x.disabled)));
  await clickSettled(p.locator('#nextGrammar'));
  for(let i=1;i<4;i++){await clickSettled(p.locator('[data-choice="0"]'));await clickSettled(p.locator('#nextGrammar'));}
  assert.match(await p.locator('#content h2').innerText(),/neutrale Ja\/Nein-Frage/);
  await clickSettled(p.locator('[data-choice="0"]'));assert.match(await p.locator('#feedback').innerText(),/Rückfrage möglich/);
  // Learned-only restricted verb feedback and normal hint visibility.
  await p.goto(url+'?verb=regnen');await p.locator('[data-action=task]').waitFor();await clickSettled(p.locator('[data-action=task]'));
  await p.locator('#content details.gv-translation').waitFor();
  await p.locator('#showZh').uncheck();assert.equal(await p.locator('#content details.gv-translation').isVisible(),false);
  await p.locator('#showZh').check();assert.equal(await p.locator('#content details.gv-translation').isVisible(),true);
  await click(p,'regnet');assert.match(await p.locator('[data-round-feedback]').innerText(),/er\/sie\/es/);
  await ctx.close();
  // Independent fresh context, the passive progress page redraws after an
  // actual objective answer in the second tab, but test evidence is withheld.
  const fresh=await browser.newContext({viewport:{width:390,height:820},isMobile:true,hasTouch:true});
  const a=await fresh.newPage(),b=await fresh.newPage();for(const tab of [a,b]){tab.on('pageerror',e=>error.push(e.message));await tab.goto(url);await nav(tab,'home').waitFor();}
  await clickSettled(nav(a,'progress'));assert.match(await a.locator('#content').innerText(),/Noch keine auswertbaren Erstantworten/);
  await clickSettled(nav(b,'practice'));await clickSettled(b.locator('[data-action=application]'));await clickSettled(b.locator('[data-application-choice="sein"]'));await clickSettled(b.locator('[data-action=applicationTyped]'));
  await b.locator('#gv-application-answer').fill('bin');await b.locator('#gv-application-answer').press('Enter');await waitVerbWrites(b);await b.locator('[data-application-feedback]').waitFor();
  await a.waitForFunction(()=>document.querySelector('[data-insight-key="typed"]')?.getAttribute('data-attempts')==='1');
  const before=await answers(b);
  await clickSettled(nav(b,'practice'));await clickSettled(b.locator('[data-mode=test]'));
  await clickSettled(b.locator('[data-value]').first());await clickSettled(nav(b,'progress'));await b.locator('.gv-nav [data-action=progress][aria-current=page]').waitFor();
  assert.deepEqual(await answers(b),before);await b.goBack();await b.locator('#advance').waitFor();
  await clickSettled(b.locator('#advance'));
  for(let i=1;i<10;i++){await clickSettled(b.locator('[data-value]').first());await clickSettled(b.locator('#advance'));}
  await b.locator('#again').waitFor();const after=await answers(b);assert.ok(after.rounds.filter(x=>x[1]==='test').length>0);
  await clickSettled(nav(b,'progress'));await b.goBack();assert.deepEqual(await answers(b),after,'completed test flush only once');
  assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(error,[]);
  await fresh.close();
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
