// Built immutable release, actual ordinary routes and real audio completion.
// CHROMIUM=/path/to/chrome node tests/qa-r3-course-content-browser.mjs .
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
  const content=await readFile(file);
  return res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':content.length,'Cache-Control':'no-store'}).end(content);
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const home='http://127.0.0.1:'+server.address().port+prefix;
const data=async id=>JSON.parse(await readFile(path.join(dir,'inhalte/lernen/sets',id+'.json')));
const manifest=JSON.parse(await readFile(path.join(dir,'lernnetz-release.json')));
const progressModule=home+'_lernnetz/'+manifest.version+'/modules/study/learning-progress-v2.js';
const escaped=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(20000);
  try{
   const open=async(set,eid)=>{
    const authored=await data(set);
    assert.ok(['ueben','lernweg'].includes(authored.area)&&authored.entries.some(e=>e.id===eid),set+'/'+eid);
    await page.goto(home+'#'+authored.area+'/'+set+'/'+eid);
    const view=page.locator('[data-course-set="'+set+'"][data-course-entry="'+eid+'"]');
    await view.waitFor();return view;
   };
   const lookup=taskId=>page.evaluate(async({url,taskId})=>{
    const {createLearningProgress}=await import(url);
    return createLearningProgress().snapshot().records.get(taskId)?.result??null;
   },{url:progressModule,taskId});
   const assertNote=async(view,cls,note)=>{
    const p=view.locator('p.'+cls);await p.waitFor();
    assert.equal(await p.count(),1);
    assert.equal(await p.locator('[lang=zh-Hans]').textContent(),note.zh);
    assert.equal(await p.evaluate(el=>el.firstChild.textContent),note.de);
   };
   const entries=(await data('finder-41')).entries.filter(e=>['choice','listen'].includes(e.type));
   assert.equal(entries.length,12);
   for(const e of entries){
    const view=await open('finder-41',e.id);
    assert.equal(await view.locator('.study-option-feedback').count(),0,e.id);
    assert.equal(await view.getByText(e.feedback.zh,{exact:true}).count(),0,e.id);
    const options=view.locator('article > .controls button');
    const choice=o=>options.filter({hasText:new RegExp('^'+escaped(o.text)+'(?:\\s|$)')});
    const right=choice(e.options[e.correct[0]]);
    assert.equal(await right.count(),1,e.id);
    if(e.type==='listen'){
     // A real existing recording must finish before the choice unlocks.
     assert.equal(await right.isDisabled(),true,e.id);
     const play=view.locator('article > .study-audio').getByRole('button',{name:/^Anhören/});
     await play.click();
     await page.waitForFunction(
      ([id,text])=>[...document.querySelectorAll('[data-course-entry="'+id+'"] article > .controls button')]
       .some(b=>b.textContent.startsWith(text)&&!b.disabled),
      [e.id,e.options[e.correct[0]].text],{timeout:35000});
     assert.equal(await right.isEnabled(),true,e.id);
     assert.equal(await view.locator('.study-option-feedback').count(),0,e.id);
    }
    await right.click();
    await view.locator('.feedback[data-correct=true]').waitFor();
    await assertNote(view,'study-option-feedback',e.feedback);
    const wrong=e.options.find((o,i)=>!e.correct.includes(i));
    await choice(wrong).click();
    await view.locator('.feedback[data-correct=false]').waitFor();
    await assertNote(view,'study-option-feedback',wrong.feedback);
   }
   const sets=['special-m10-l01-letter-reveal','special-m09-l01-workplace-reveal','special-m06-l02-transit-reveal','special-m02-l02-clock-reveal'];
   let count=0;
   for(const set of sets){
    for(const e of (await data(set)).entries.filter(e=>e.feedback&&e.type==='self')){
     const view=await open(set,e.id);
     const submit=view.getByRole('button',{name:/^Selbst prüfen/});
     const field=view.locator('textarea');
     assert.equal(await view.locator('.study-self-feedback').count(),0,e.id);
     assert.equal(await view.getByText(e.feedback.zh,{exact:true}).count(),0,e.id);
     await submit.click();
     assert.equal(await view.locator('.study-self-feedback').count(),0,e.id);
     assert.equal(await lookup(set+'/'+e.id),null,e.id);
     await field.fill('Mein eigener Text.');
     await submit.click();
     await assertNote(view,'study-self-feedback',e.feedback);
     await view.getByText(/Es wird keine Note vergeben/).waitFor();
     assert.equal(await lookup(set+'/'+e.id),null,e.id);
     await field.fill('Geändert.');
     assert.equal(await view.locator('.study-self-feedback').count(),0,e.id);
     assert.equal(await view.getByRole('button',{name:/Vergleich bestätigen/}).count(),0,e.id);
     await submit.click();
     await assertNote(view,'study-self-feedback',e.feedback);
     await view.getByRole('button',{name:/Vergleich bestätigen/}).click();
     assert.equal(await lookup(set+'/'+e.id),'reviewed',e.id);
     await assertNote(view,'study-self-feedback',e.feedback);
     await field.fill('Nach Bestätigung geändert.');
     assert.equal(await view.locator('.study-self-feedback').count(),0,e.id);
     count++;
    }
   }
   assert.equal(count,10);
   // Exact corrected Kilo and Rezeption card/tip pairs are visible on the actual route.
   for(const [set,id,term,ipa,tip] of [
    ['lernweg-tag-13','d13-m04-l01-read-wort1','Kilo','das ˈkiːlo','ˈkiːlo'],
    ['lernweg-tag-22','d22-m08-l02-read-wort2','Rezeption','diː ʁet͡sɛpˈt͡si̯oːn','ʁet͡sɛpˈt͡si̯oːn']
   ]){
    const view=await open(set,id);
    await view.getByText(ipa,{exact:true}).waitFor();
    await view.getByRole('button',{name:term,exact:true}).click();
    assert.equal(await view.locator('.study-word-tip:visible .study-ipa').textContent(),tip);
   }
   // Formal active attempt must block ordinary self-comparison route.
   await page.goto(home+'#ueben/pruefungstraining-modell-a');
   await page.getByRole('button',{name:/Probeprüfung starten/}).click();
   await page.locator('[data-exam-entry]').waitFor();
   await page.goto(home+'#ueben/special-m06-l02-transit-reveal/special-m06-l02-transit-reveal-2');
   await page.getByRole('link',{name:/Zur Probeprüfung/}).waitFor();
   assert.equal(await page.locator('[data-course-entry="special-m06-l02-transit-reveal-2"]').count(),0);
   assert.equal(await page.locator('.study-self-feedback').count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS '+width+'px: 12 exact bilingual Finder answers after full real audio as applicable, 10 authored self explanations only after actual comparison, two card/tip pairs, exam shield.');
  }finally{await context.close();}
 }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
