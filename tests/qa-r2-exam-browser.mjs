// Chrome/Playwright on the built immutable candidate, no deployed site or real learner data.
// CHROMIUM=/path/chrome node tests/qa-r2-exam-browser.mjs .
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'),prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.ogg':'audio/ogg','.wav':'audio/wav','.mp3':'audio/mpeg'};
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
const key='de-a1.exam-attempts.v1';
const data=async name=>JSON.parse(await readFile(path.join(dir,'inhalte/lernen/sets/pruefungstraining-modell-'+name+'.json'),'utf8'));
const attempt=(set,entry,status)=>({
 id:'qa-r2-model-'+set.id,setId:set.id,fingerprint:createHash('sha256').update(JSON.stringify(set.entries)).digest('hex'),
 revision:0,status,entries:set.entries.map(e=>e.id),index:set.entries.indexOf(entry),
 ...(status==='completed'?{results:Object.fromEntries(set.entries.map(e=>[e.id,'correct']))}:{answers:{}})
});
const seed=async(context,state)=>context.addInitScript(({key,state})=>{
 // Only synthetic storage in isolated browser contexts.
 if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(state));
},{key,state});
const warned=page=>page.evaluate(()=>{
 const ev=new Event('beforeunload',{cancelable:true});window.dispatchEvent(ev);
 return ev.defaultPrevented;
});
const modelA=await data('a');
const writing=modelA.entries.find(e=>e.id==='modell-a-schreiben');
const formA=modelA.entries.find(e=>e.type==='form');
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const initial={schemaVersion:1,current:attempt(modelA,writing,'active'),completed:{}};
 await seed(context,initial);
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const examHref=home+'#ueben/'+modelA.id;
 const text=page.locator('[data-exam-entry="'+writing.id+'"] textarea');
 await page.goto(examHref);await text.waitFor();
 assert.equal(await warned(page),false,'initial active writing has no unsaved data');
 const raw=await page.evaluate(key=>localStorage.getItem(key),key);
 const unsaved='QA R2 ungeprüfter Entwurf.';
 await text.click();await text.fill(unsaved);
 assert.equal(await warned(page),true);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),raw);
 await page.evaluate(()=>{location.hash='#lernweg';});
 const returnLink=page.getByRole('link',{name:/Zur Probeprüfung/});
 await returnLink.waitFor();
 assert.equal(await text.count(),0);
 assert.equal(await warned(page),true,'warning survives the real blocked route');
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),raw);
 // The genuine browser reload prompt must still fire after the question DOM
 // was removed. Dismiss it, keeping the same document and draft.
 await page.evaluate(()=>{window.__qaR2OriginalDocument='same';});
 const waiting=page.waitForEvent('dialog',{timeout:10000});
 const initiating=page.evaluate(()=>{setTimeout(()=>location.reload(),0);});
 await initiating;
 const dialog=await waiting;
 assert.equal(dialog.type(),'beforeunload');
 await dialog.dismiss();
 assert.equal(await page.evaluate(()=>window.__qaR2OriginalDocument),'same');
 await returnLink.click();await text.waitFor();
 assert.equal(await text.inputValue(),unsaved);
 await page.getByRole('button',{name:/Änderungen verwerfen/}).click();
 assert.equal(await text.inputValue(),'');
 assert.equal(await warned(page),false);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),raw);
 const saved='QA R2 gespeicherter Text.';
 await text.fill(saved);assert.equal(await warned(page),true);
 await page.getByRole('button',{name:/Antwort speichern/}).click();
 await page.waitForFunction(({key,id,saved})=>JSON.parse(localStorage.getItem(key)).current.answers[id]?.[0]===saved,{key,id:writing.id,saved});
 await page.getByText(/Antwort gespeichert\./).waitFor();
 assert.equal(await warned(page),false,'confirmed save clears the warning');
 await text.fill('Unsaved peer-revision test');assert.equal(await warned(page),true);
 // Active exam may navigate to a forbidden review only as the blocked view.
 await page.evaluate(hash=>{location.hash=hash;},'#nachbereitung/'+modelA.id+'/'+formA.id);
 await returnLink.waitFor();
 assert.equal(await page.locator('[data-exam-review]').count(),0);assert.equal(await warned(page),true);
 // A second tab really moves the same active exam to its preceding question.
 const peer=await context.newPage();
 peer.on('pageerror',e=>errors.push(e.message));
 await peer.goto(examHref);await peer.locator('[data-exam-entry="'+writing.id+'"] textarea').waitFor();
 await peer.getByRole('button',{name:/Vorige Aufgabe/}).click();
 await peer.locator('[data-exam-entry="'+formA.id+'"] input').first().waitFor();
 await page.waitForFunction(()=>{const ev=new Event('beforeunload',{cancelable:true});window.dispatchEvent(ev);return !ev.defaultPrevented;});
 assert.equal(await page.locator('[data-exam-review]').count(),0);
 await returnLink.click();await page.locator('[data-exam-entry="'+formA.id+'"] input').first().waitFor();
 // Existing bilingual prompts in active form are not solutions.
 for(const field of formA.fields){
  const label=page.locator('[data-exam-entry] .study-field').filter({hasText:field.label});
  assert.equal(await label.locator('span[lang=zh-Hans]').textContent(),field.zh);
  assert.equal(await label.locator('input').inputValue(),'');
 }
 assert.deepEqual(errors,[]);
 await context.close();
 console.log('PASS Chrome actual writing edit, blocked route, native beforeunload reload dismissal, restored draft, explicit discard/save, peer movement invalidation, active form and review shield.');
 // Seed valid completed synthetic results, bound to the unchanged exact
 // formal source. Exercise the public review renderer for both A/B models,
 // including all ten German+Chinese field rows and no stored raw answers.
 let count=0;
 for(const name of ['a','b']){
  const set=await data(name),entry=set.entries.find(e=>e.type==='form');
  const complete=attempt(set,entry,'completed'),reviewContext=await browser.newContext({viewport:{width:320,height:844},hasTouch:true,isMobile:true});
  await seed(reviewContext,{schemaVersion:1,current:null,completed:{[set.id]:complete}});
  const reviewPage=await reviewContext.newPage(),reviewErrors=[];
  reviewPage.on('pageerror',e=>reviewErrors.push(e.message));
  await reviewPage.goto(home+'#nachbereitung/'+set.id+'/'+entry.id);
  const review=reviewPage.locator('[data-exam-review="'+entry.id+'"]');await review.waitFor();
  for(const field of entry.fields){
   const expected=field.label+': '+field.answers.join(' / ');
   const row=review.locator('p.study-answer').filter({hasText:expected});
   assert.equal(await row.count(),1);
   assert.equal(await row.locator('span[lang=zh-Hans]').textContent(),field.zh);
   count++;
  }
  assert.equal(await warned(reviewPage),false);
  assert.equal(await reviewPage.evaluate(({key,setId})=>Object.hasOwn(JSON.parse(localStorage.getItem(key)).completed[setId],'answers'),{key,setId:set.id}),false);
  assert.deepEqual(reviewErrors,[]);await reviewContext.close();
 }
 assert.equal(count,10);
 console.log('PASS Chrome actual completed-review rendering, 10/10 authored bilingual form solution labels (synthetic valid completed state).');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
