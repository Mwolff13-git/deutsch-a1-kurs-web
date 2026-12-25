import {waitVerbWrites,clickSettled} from './helpers/verb-browser-sync.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createLevelBank,pickLevelRows} from '../verben/modules/verb-level-model.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const course=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const standalone=path.resolve(process.env.VERBEN_STANDALONE_ROOT??path.join(course,'../sol-r3-verben-standalone'));
const bank=JSON.parse(await readFile(path.join(course,'verben/data/verb-levels-v1.json'),'utf8'));
const catalogue=createLevelBank(bank,Object.keys(bank.verbs));
const mime={'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.txt':'text/plain','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost'),isCourse=url.pathname.startsWith('/kurs/');
    const root=isCourse?course:standalone,prefix=isCourse?'/kurs/':'/stand/';
    if(!url.pathname.startsWith(prefix))throw Error('prefix');
    let rel=decodeURIComponent(url.pathname.slice(prefix.length));
    if(!rel||rel.endsWith('/'))rel+='index.html';
    const file=path.resolve(root,rel);
    if(!file.startsWith(root+path.sep))throw Error('path');
    const bytes=await readFile(file);
    const type=mime[path.extname(file)]??'application/octet-stream';
    res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store'}).end(bytes);
  }catch(e){res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||process.env.EDGE_PATH||undefined,args:['--no-sandbox']});


const variants=[['kurs',base+'/kurs/verben/','a1-kurs:verben:'],['standalone',base+'/stand/','']];
async function hold(peer){
 await peer.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('de-a1.exam-coordination',1);
  req.onerror=()=>reject(Error('open'));req.onupgradeneeded=()=>req.result.createObjectStore('exam-attempt-guard');
  req.onsuccess=()=>{const db=req.result,tx=db.transaction('exam-attempt-guard','readwrite'),store=tx.objectStore('exam-attempt-guard');
   window.__qaR3Release=false;let first=true;
   function pump(){const get=store.get('exclusive');get.onsuccess=()=>{if(first){first=false;resolve();}if(!window.__qaR3Release)pump();else db.close();};get.onerror=()=>reject(Error('hold'));}pump();
  };
 }));
 return ()=>peer.evaluate(()=>{window.__qaR3Release=true;});
}
const read=(page,key)=>page.evaluate(key=>localStorage.getItem(key),key).then(v=>v===null?null:JSON.parse(v));
async function pending(page,peer,selector,first,unsubmitted){
 const input=page.locator(selector),form=input.locator('xpath=ancestor::form');
 await input.fill(first);const release=await hold(peer);
 try{
   await form.locator('button[type=submit]').click();
   await form.getByRole('status').filter({hasText:'Antwort wird gespeichert'}).waitFor();
   assert.equal(await input.evaluate(el=>el.readOnly),true);
   assert.equal(await form.locator('button[type=submit]').isDisabled(),true);
   // Programmatic edit models an IME/change race even though ordinary input
   // is now locked. A synthetic duplicate submit must also be ignored.
   await input.evaluate((el,raw)=>{el.value=raw;el.form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));},unsubmitted);
 }finally{await release();}
 await waitVerbWrites(page);
}
try{
 for(const [name,url,prefix] of variants){
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),a=await ctx.newPage(),b=await ctx.newPage();
  a.setDefaultTimeout(25000);b.setDefaultTimeout(25000);
  const L=prefix+'a1-verben-levels-v1',I=prefix+'a1-verben-insights-v1',G=prefix+'a1-verben-guided-v15';
  await a.addInitScript(L=>{if(!localStorage.getItem(L))localStorage.setItem(L,JSON.stringify({version:1,verbs:{sein:{l1:true}}}));},L);
  await a.goto(url);await a.locator('.gv-nav').waitFor();await b.goto(url);await b.locator('.gv-nav').waitFor();
  await clickSettled(a.locator('.gv-nav [data-action=overview]'));
  await a.locator('#gv-query').fill('sein');await clickSettled(a.locator('#content button[data-verb="sein"]'));
  await a.locator('.gv-level-menu').waitFor();await clickSettled(a.locator('[data-action=levelStart][data-level="2"]').first());
  const active=(await read(a,L)).active,first=catalogue.get('sein')[2].byId.get(active.picked[active.i]);
  assert.ok(first.answers[0]);await pending(a,b,'#gv-level-answer',first.answers[0],'falsch');
  await a.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).active.results.length===1,L);
  assert.deepEqual((await read(a,L)).active.results,[1],name+' captured Level answer only');
  await clickSettled(a.locator('.gv-nav [data-action=practice]'));
  await clickSettled(a.locator('#content [data-action=application]'));
  await a.locator('[data-application-choice="sein"]').check();await clickSettled(a.locator('[data-action=applicationTyped]'));
  await pending(a,b,'#gv-application-answer','bin','bist');
  await a.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'{}').rounds?.some(r=>r[1]==='typed'),I);
  assert.deepEqual((await read(a,I)).rounds.find(r=>r[1]==='typed')[3],[[0,0,true]],name+' captured typed answer only');
  await clickSettled(a.locator('.gv-nav [data-action=home]'));
  const sparse={urlVersion:1,status:{haben:{seen:true,attempted:true,passed:true}},performance:{haben:{correct:11,total:11}},review:[]};
  await b.evaluate(({G,sparse})=>localStorage.setItem(G,JSON.stringify(sparse)),{G,sparse});
  await a.locator('#content').getByText(/1 von 152 Verben gelernt/).waitFor();
  assert.equal(await a.evaluate(()=>window.A1Flow.learned('haben')),true);
  await clickSettled(a.locator('.gv-nav [data-action=progress]'));
  await a.locator('#content').getByText(/1 bewertetes Verb/).waitFor();assert.deepEqual(await read(a,G),sparse);
  await ctx.close();
  console.log(name,'R3 real IDB latch captures exact Level + application values, no duplicate; ordinary peer mastery refresh');
  const denied=await browser.newContext({viewport:{width:390,height:844}}),p=await denied.newPage();
  p.setDefaultTimeout(25000);
  await p.addInitScript(()=>Object.defineProperty(window,'indexedDB',{value:undefined,configurable:true}));
  await p.goto(url);await p.locator('.gv-nav').waitFor();
  await p.locator('.gv-nav [data-action=overview]').click();await p.locator('#gv-query').waitFor();
  await p.locator('.gv-nav [data-action=progress]').click();await p.locator('.gv-design-progress').waitFor();
  await p.locator('.gv-nav [data-action=home]').click();await p.locator('#content [data-action=resume]').click();
  await p.getByRole('status').filter({hasText:'Lernstand konnte nicht gespeichert werden'}).waitFor();
  assert.equal(await read(p,G),null);await denied.close();
  console.log(name,'R3 denied IDB read-only route, mutation blocked');
  const words=await browser.newContext({viewport:{width:390,height:844}}),w=await words.newPage();
  w.setDefaultTimeout(25000);
  const verb='aussteigen',row=catalogue.get(verb)[2],target='l2-s05-a';
  const picked=pickLevelRows(row);picked[row.byId.get(target).slot-1]=target;
  const turn={id:verb,level:2,token:'0000000000-'+'b'.repeat(24),picked,i:4,results:[1,1,1,1],feedback:false,objective:false,day:20800};
  await w.addInitScript(({L,turn,verb})=>localStorage.setItem(L,JSON.stringify({version:1,verbs:{[verb]:{l1:true}},active:turn})),{L,turn,verb});
  await w.goto(url);await w.locator('.gv-nav').waitFor();await clickSettled(w.locator('.gv-nav [data-action=overview]'));
  await w.locator('#gv-query').fill(verb);await clickSettled(w.locator('#content button[data-verb="'+verb+'"]'));
  await w.locator('.gv-level-menu').waitFor();await clickSettled(w.locator('[data-action=levelStart][data-level="2"]').first());
  await w.locator('#gv-level-answer').fill(row.byId.get(target).answers[0]);await clickSettled(w.locator('[data-level-form] button[type=submit]'));
  const token=w.locator('[data-word-sentence="Wann steigt ihr aus dem Zug aus?"][data-spoken="aus"]');
  await token.first().waitFor();assert.equal(await token.count(),2);
  await token.first().click();await w.locator('#gv-word-tip-current').getByText(/介词/).waitFor();
  await token.last().click();await w.locator('#gv-word-tip-current').getByText(/可分动词的前缀/).waitFor();
  await words.close();console.log(name,'R3 exact rendered first/last occurrence wordtips distinct');
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
