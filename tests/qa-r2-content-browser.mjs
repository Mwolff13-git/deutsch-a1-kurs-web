// Actual built-release route checks. CHROMIUM=/path/chrome node tests/qa-r2-content-browser.mjs .
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'),prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(!url.pathname.startsWith(prefix))return res.writeHead(404).end();
  const rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const file=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!file.startsWith(dir+path.sep))return res.writeHead(404).end();
  const bytes=await readFile(file);
  return res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':bytes.length,'Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const home='http://127.0.0.1:'+server.address().port+prefix;
const data=async id=>JSON.parse(await readFile(path.join(dir,'inhalte/lernen/sets',id+'.json')));
const manifest=JSON.parse(await readFile(path.join(dir,'lernnetz-release.json')));
const progressModule=home+'_lernnetz/'+manifest.version+'/modules/study/learning-progress-v2.js';
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
  // Use the browser's actual storage interface; only deliberately refused
  // course event writes fail. Exam storage, reads and other learner data
  // remain untouched. A toggle enables a retry in the very same view.
  await context.addInitScript(()=>{
   const save=Storage.prototype.setItem;
   window.__qaR2RefuseCourseSave=false;
   Storage.prototype.setItem=function(key,value){
    if(window.__qaR2RefuseCourseSave&&String(key).startsWith('a1-kurs-lernstand-v2:')&&String(key).includes(':event:'))
     throw new DOMException('Synthetic regression quota failure','QuotaExceededError');
    return save.call(this,key,value);
   };
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(20000);
  try{
   const open=async(set,eid)=>{
    await page.goto(home+'#ueben/'+set+'/'+eid);
    const view=page.locator('[data-course-set="'+set+'"][data-course-entry="'+eid+'"]');
    await view.waitFor();return view;
   };
   const lookup=taskId=>page.evaluate(async({url,taskId})=>{
    const {createLearningProgress}=await import(url);
    return createLearningProgress().snapshot().records.get(taskId)?.result??null;
   },{url:progressModule,taskId});
   const refuse=flag=>page.evaluate(flag=>window.__qaR2RefuseCourseSave=flag,flag);
   // The actual first alternative had always rendered; verify both distinct
   // authored answers, and the ungraded comparison/confirmation boundary.
   const e=(await data('module-bestellen')).entries.find(e=>e.id==='bestellen-write');
   let view=await open('module-bestellen',e.id);
   assert.equal(await view.getByText(e.examples[1],{exact:true}).count(),0);
   await view.getByRole('button',{name:/^Selbst prüfen/}).click();
   assert.equal(await view.getByText(e.examples[0],{exact:true}).count(),0);
   await view.locator('textarea').fill('Ich möchte Nudeln ohne Käse.');
   await view.getByRole('button',{name:/^Selbst prüfen/}).click();
   for(const example of e.examples){
    const line=view.getByText(example,{exact:true});await line.waitFor();assert.equal(await line.count(),1);
   }
   await view.getByRole('heading',{name:/Alternatives Beispiel/}).waitFor();
   await view.getByText(/Es wird keine Note vergeben/).waitFor();
   assert.equal(await lookup('module-bestellen/'+e.id),null);
   await view.getByRole('button',{name:/Vergleich bestätigen/}).click();
   assert.equal(await lookup('module-bestellen/'+e.id),'reviewed');
   // Authored weather alternatives are separated rather than treating
   // two contradictory example plans as one answer. Room facts stay paired.
   for(const [set,eid,isAlternative] of [
    ['special-m08-l03-weather-reveal','special-m08-l03-weather-reveal-1',true],
    ['special-m07-l02-room-reveal','special-m07-l02-room-reveal-1',false],
   ]){
    const e=(await data(set)).entries.find(e=>e.id===eid);
    view=await open(set,eid);await view.locator('textarea').fill('Mein Text.');
    await view.getByRole('button',{name:/^Selbst prüfen/}).click();
    const examples=view.getByRole('heading',{name:/Alternatives Beispiel/});
    assert.equal(await examples.count(),Number(isAlternative));
    if(isAlternative){
     for(const de of e.examples)await view.getByText(de,{exact:true}).waitFor();
     for(const zh of e.solutionZh.split('\n'))await view.getByText(zh,{exact:true}).waitFor();
    }else{
     const composite=view.locator('p.study-answer').filter({hasText:e.examples[0]}).filter({hasText:e.examples[1]});
     await composite.waitFor();assert.equal(await composite.count(),1);
    }
   }
   // All seven actual bilingual complete answers are inside a closed
   // solution disclosure after either a wrong or a correct response.
   for(const set of ['special-m09-l01-workplace-person','special-m08-l03-weather-take']){
    for(const e of (await data(set)).entries){
     view=await open(set,e.id);
     assert.equal(await view.getByText(e.solutionZh,{exact:true}).count(),0);
     const wrong=e.options.find((_,i)=>!e.correct.includes(i));
     for(const [option,correct] of [[wrong,false],[e.options[e.correct[0]],true]]){
      await view.getByRole('button',{name:option.text,exact:true}).click();
      await view.locator('.feedback[data-correct="'+correct+'"]').waitFor();
      const details=view.locator('details').filter({has:page.getByText(e.solutionZh,{exact:true})});
      assert.equal(await details.count(),1);
      const solution=details.locator('p.study-answer').filter({has:page.getByText(e.solutionZh,{exact:true})});
      assert.equal(await details.evaluate(el=>el.open),false);
      assert.equal(await solution.isVisible(),false);
      await details.locator('summary').click();
      await solution.waitFor();
      assert.equal(await solution.locator('[lang=zh-Hans]').innerText(),e.solutionZh);
      assert.ok((await solution.innerText()).includes(e.solution));
     }
    }
   }
   const grammar=(await data('special-m03-l02-word-order-illustration')).entries;
   for(const e of grammar){
    view=await open('special-m03-l02-word-order-illustration',e.id);
    await view.getByText(e.zh,{exact:true}).waitFor();
    await view.getByText(e.passageZh,{exact:true}).waitFor();
    await view.locator('summary').filter({hasText:'Hinweis'}).click();
    await view.getByText(e.helpZh,{exact:true}).waitFor();
   }
   // Ordinary card failure and retry in the actual course view.
   view=await open('module-kennenlernen','kennenlernen-word-1');
   await view.locator('article > .study-audio').getByRole('button',{name:/Anhören/}).waitFor();
   const cardRetry=async(view,taskId)=>{
    const learn=view.getByRole('button',{name:/^Gelernt/});
    await refuse(true);await learn.click();
    await view.getByText(/Lernstand nicht gespeichert/).waitFor();
    assert.equal(await view.getByText(/Als gelernt markiert/).count(),0);
    assert.equal(await lookup(taskId),null);
    await refuse(false);await learn.click();
    await view.getByText(/Als gelernt markiert/).waitFor();
    assert.equal(await lookup(taskId),'learned');
   };
   await cardRetry(view,'module-kennenlernen/kennenlernen-word-1');
   // The aliased skill-tree caller must propagate the same boolean from
   // trackEntry, otherwise a real save refusal was swallowed by its wrapper.
   await page.goto(home+'#lernweg/faehigkeiten/grundlagen/grundlagen-ziffern');
   view=page.locator('[data-skill-view="grundlagen-ziffern"]');await view.waitFor();
   await cardRetry(view,'lernweg-tag-03/d03-redaktion-01-b');
   // The rail writing wrapper must also keep comparison pending on save
   // refusal, including its explicit completion link, until a successful retry.
   await page.goto(home+'#lernweg/pilot-zug/nachricht-schreiben');
   view=page.locator('[data-pilot-step="nachricht-schreiben"]');await view.waitFor();
   const input=view.locator('textarea'),play=view.getByRole('button',{name:/Anhören/});
   assert.equal(await input.isDisabled(),true);
   await play.click();await page.waitForFunction(()=>document.querySelector('[data-pilot-step="nachricht-schreiben"] textarea')?.disabled===false,{}, {timeout:25000});
   await input.fill('Hallo Mei, der Zug nach Köln fährt um 11 Uhr von Gleis 6.');
   await view.getByRole('button',{name:/^Selbst prüfen/}).click();
   const confirm=view.getByRole('button',{name:/Vergleich bestätigen/});
   const finish=view.locator('a').filter({hasText:/Pilot abschließen|Lernreihe abschließen/});
   await refuse(true);await confirm.click();
   await view.getByText(/Der Lernstand konnte nicht gespeichert werden/).waitFor();
   assert.equal(await confirm.isEnabled(),true);
   assert.equal(await view.getByText(/Vergleich bestätigt/).count(),0);
   assert.equal(await finish.isVisible(),false);
   assert.equal(await lookup('zug-nachricht-schreiben'),null);
   await refuse(false);await confirm.click();
   await view.getByText(/Vergleich bestätigt/).waitFor();
   assert.equal(await finish.isVisible(),true);
   assert.equal(await lookup('zug-nachricht-schreiben'),'reviewed');
   // A formal active attempt still blocks ordinary route content and these
   // exact post-comparison answers. This uses the actual exam UI, not a
   // synthetic stored attempt or source-byte mutation.
   await page.goto(home+'#ueben/pruefungstraining-modell-a');
   await page.getByRole('button',{name:/Probeprüfung starten/}).click();
   await page.locator('[data-exam-entry]').waitFor();
   await page.goto(home+'#ueben/module-bestellen/bestellen-write');
   await page.getByRole('link',{name:/Zur Probeprüfung/}).waitFor();
   assert.equal(await page.locator('[data-course-entry="bestellen-write"]').count(),0);
   assert.equal(await page.getByText(e.examples[1],{exact:true}).count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS '+width+'px: exact alternatives, guarded bilingual feedback, time-first grammar, failed save retry in ordinary/alias/rail views and formal attempt shield.');
  }finally{await context.close();}
 }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
