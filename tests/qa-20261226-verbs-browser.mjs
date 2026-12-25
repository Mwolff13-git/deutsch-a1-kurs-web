import {clickSettled} from './helpers/verb-browser-sync.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createLevelBank,pickLevelRows} from '../verben/modules/verb-level-model.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const course=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const standalone=path.resolve(process.env.VERBEN_STANDALONE_ROOT??path.join(course,'../qa-verbs-standalone'));
const bank=JSON.parse(await readFile(path.join(course,'verben/data/verb-levels-v1.json'),'utf8'));
const catalogue=createLevelBank(bank,Object.keys(bank.verbs));
const mime={'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.txt':'text/plain','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost'),isCourse=url.pathname.startsWith('/kurs/');
    const root=isCourse?course:standalone,prefix=isCourse?'/kurs/':'/stand/';
    if(!url.pathname.startsWith(prefix))throw Error('prefix');
    let rel=decodeURIComponent(url.pathname.slice(prefix.length));
    // Test-only mapping of immutable release namespace to changed source files.
    if(isCourse)rel=rel.replace(/^_lernnetz\/[a-f0-9]{24}\//,'');
    if(!rel||rel.endsWith('/'))rel+='index.html';
    const file=path.resolve(root,rel);
    if(!file.startsWith(root+path.sep))throw Error('path');
    let bytes=await readFile(file);
    if(isCourse&&rel.endsWith('.js'))bytes=Buffer.from(bytes.toString().replace(/((?:\bfrom\s*|\bimport\s*|\bimport\(\s*)(['"])(?:\.\.?\/)[^\s'"?#]+\.js)\?[^\s'"]+\2/g,'$1$2'));
    const type=mime[path.extname(file)]??'application/octet-stream';
    res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store'}).end(bytes);
  }catch(e){res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
function seed(v,n,tid){
 const picked=pickLevelRows(catalogue.get(v)[n]),task=catalogue.get(v)[n].byId.get(tid);assert.ok(task);
 picked[task.slot-1]=tid;assert.equal(new Set(picked.map(id=>catalogue.get(v)[n].byId.get(id).model.de)).size,12);
 const verbs={[v]:{l1:true}};
 if(n===3)verbs[v][2]={best:12,latest:12,rounds:1,errors:[],errorSlots:[],picked:pickLevelRows(catalogue.get(v)[2]),day:20800};
 return {task,store:{version:1,verbs,active:{id:v,level:n,token:'0000000000-'+'1'.repeat(24),picked,results:Array(task.slot-1).fill(1),feedback:false,objective:false,day:20800,i:task.slot-1}}};
}
async function open(page,kind,v,n,tid){
 const storageKey=(kind==='kurs'?'a1-kurs:verben:':'')+'a1-verben-levels-v1',s=seed(v,n,tid);
 await page.addInitScript(({storageKey,seed})=>{
   if(!localStorage.getItem(storageKey))localStorage.setItem(storageKey,JSON.stringify(seed));
   const Original=window.Audio;
   window.Audio=function(...args){const a=new Original(...args);window.__qaMedia=a;return a;};
   window.Audio.prototype=Original.prototype;
 },{storageKey,seed:s.store});
 await page.route('https://mwolff13-git.github.io/a1-verben-web/audio/**',async route=>{
   const file=new URL(route.request().url()).pathname.split('/').at(-1);
   await route.fulfill({status:200,contentType:mime[path.extname(file)],body:await readFile(path.join(standalone,'audio',file))});
 });
 await page.route('https://mwolff13-git.github.io/deutsch-a1-kurs-web/medien/lernen/**',async route=>{
   const file=new URL(route.request().url()).pathname.split('/').at(-1);
   await route.fulfill({status:200,contentType:mime[path.extname(file)],body:await readFile(path.join(course,'medien/lernen',file))});
 });
 await page.goto(base+(kind==='kurs'?'/kurs/verben/':'/stand/'),{waitUntil:'domcontentloaded'});
 await page.locator('.gv-nav [data-action=overview]').click();
 await page.locator('#gv-query').fill(v);
 await page.locator('#content button[data-verb="'+v+'"]').click();
 await page.locator('.gv-level-menu').waitFor();
 await page.locator('#content [data-action=levelStart]').filter({hasText:'Level '+n+' üben'}).click();
 await page.locator('[data-level-task="'+tid+'"]').waitFor();
 return {task:s.task,storageKey};
}
const state=(p,key)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
try{
 for(const kind of ['kurs','stand']){
  for(const [v,n,tid] of [['sein',2,'l2-s11-a'],['abholen',3,'l3-s08-report']]){
   const ctx=await browser.newContext({viewport:{width:390,height:840},hasTouch:true,isMobile:true}),p=await ctx.newPage();
   p.setDefaultTimeout(20000);
   const {task,storageKey}=await open(p,kind,v,n,tid),submit=p.locator('[data-level-form] button[type=submit]');
   assert.equal(await submit.isDisabled(),true);
   const before=await state(p,storageKey);
   await p.locator('#gv-level-answer').fill(task.answers[0]??'unbekannt');
   await p.locator('[data-level-form]').evaluate(form=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
   assert.deepEqual(await state(p,storageKey),before,'direct submit cannot bypass gate');
   const buttons=p.locator('[data-action=levelAudio]');assert.equal(await buttons.count(),task.audio.filter(a=>a.role==='prompt').length);
   await buttons.first().click();
   await p.waitForFunction(()=>window.__qaMedia?.readyState>=1);
   await p.evaluate(()=>{window.__qaMedia.currentTime=Math.max(0.05,window.__qaMedia.duration-0.05)});
   await p.waitForFunction(()=>window.__qaMedia?.ended);
   assert.equal(await submit.isDisabled(),true,'seek completion cannot unlock');
   for(let i=0;i<await buttons.count();i++){
      await buttons.nth(i).click();await p.waitForFunction(()=>window.__qaMedia?.ended,{},{timeout:25000});
      if(i+1<await buttons.count())assert.equal(await submit.isDisabled(),true);
   }
   await p.waitForFunction(()=>!document.querySelector('[data-level-form] button[type=submit]')?.disabled);
   if(task.answers.length){
      await submit.click();await p.locator('[data-level-feedback]').waitFor();assert.equal((await state(p,storageKey)).active.results.at(-1),1);
   }else{
      await submit.click();await p.getByText(/Zeige dieselbe Fertigkeit/).waitFor();
      await p.locator('#gv-level-answer').fill(task.objective.answers[0]);await submit.click();
      await p.locator('[data-level-feedback]').waitFor();assert.equal((await state(p,storageKey)).active.results.at(-1),1);
   }
   console.log(kind,'V01 listening Level',n,'PASS');
   await ctx.close();
  }
  const ctx=await browser.newContext({viewport:{width:390,height:840}}),p=await ctx.newPage();
  await p.goto(base+(kind==='kurs'?'/kurs/verben/':'/stand/'),{waitUntil:'domcontentloaded'});
  await p.locator('.gv-nav [data-action=practice]').click();
  await p.locator('#content [data-mode=order]').click();
  // Deterministic test fixture only: select the exact formerly impossible authored sentence.
  await p.evaluate(()=>{qidx=5;orderRound=0;window.A1Legacy.open('order');});
  await p.locator('#bank').getByRole('button',{name:'Deutsch',exact:true}).click();
  await p.locator('#bank').getByRole('button',{name:'lerne',exact:true}).click();
  await p.locator('#bank').getByRole('button',{name:'ich',exact:true}).click();
  assert.deepEqual(await p.locator('#answer button').allTextContents(),['Deutsch','lerne','ich']);
  await clickSettled(p.locator('#check'));
  await p.locator('#feedback').filter({hasText:/正确|Richtig/}).waitFor();
  assert.match(await p.locator('#feedback').innerText(),/正确|Richtig/);
  assert.doesNotMatch(await p.locator('#feedback').innerText(),/正确顺序：|Richtige Reihenfolge:/);
  console.log(kind,'V07 position-aware legacy order PASS');
  await ctx.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
