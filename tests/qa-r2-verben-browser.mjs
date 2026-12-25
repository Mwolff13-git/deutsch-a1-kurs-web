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
const standalone=path.resolve(process.env.VERBEN_STANDALONE_ROOT??path.join(course,'../sol-r2-verben-standalone'));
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


const standUrl=base+'/stand/',courseUrl=base+'/kurs/verben/';
const guided='a1-verben-guided-v15',mastered='a1-verben-v2';
const invalid='{"urlVersion":2,"status":{"haben":{"passed":true}},"future":"retain"}';
const old={urlVersion:1,status:{haben:{passed:true}}};
const invalidNotice=p=>p.locator('[data-invalid-verb-progress]');
const raw=(p,k)=>p.evaluate(k=>localStorage.getItem(k),k);
const full=JSON.stringify({format:'a1-verben-lernstand',version:1,exportedAt:new Date(Date.UTC(2026,11,26)).toISOString(),payload:{
 guided:{urlVersion:1,cursor:null,done:{},status:{},count:0,review:[],reviewBlock:0,extras:{},feedback:null},
 round:null,mixed:null,mastered:{sein:true},mistakes:{},successes:{},grammar:{attempts:0,best:0}
}});
function file(page){
 return page.locator('.v18-backup input[type=file]').setInputFiles({name:'qa.json',mimeType:'application/json',buffer:Buffer.from(full)});
}
async function openSettings(p){
 await p.locator('#gv-settings > summary').click();
}
try{
 for(const [kind,url,prefix] of [['kurs',courseUrl,'a1-kurs:verben:'],['stand',standUrl,'']]){
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),a=await ctx.newPage(),b=await ctx.newPage();
  a.setDefaultTimeout(25000);b.setDefaultTimeout(25000);
  const key=prefix+guided;
  await a.addInitScript(({key,invalid})=>{if(!localStorage.getItem(key))localStorage.setItem(key,invalid);},{key,invalid});
  await a.goto(url,{waitUntil:'domcontentloaded'});
  await invalidNotice(a).waitFor();
  await clickSettled(a.locator('#content [data-action=resume]'));
  assert.equal(await raw(a,key),invalid);
  assert.equal(await invalidNotice(a).isVisible(),true);
  // Recovery intentionally requires a reload of valid existing state.
  await a.evaluate(({key,old})=>localStorage.setItem(key,JSON.stringify(old)),{key,old});
  await a.reload({waitUntil:'domcontentloaded'});await a.locator('.gv-nav').waitFor();
  assert.equal(await invalidNotice(a).isVisible(),false);
  await clickSettled(a.locator('#content [data-action=resume]'));
  await a.locator('#content [data-action=task]').waitFor();
  await b.goto(url,{waitUntil:'domcontentloaded'});await b.locator('.gv-nav').waitFor();
  await b.evaluate(({key,invalid})=>localStorage.setItem(key,invalid),{key,invalid});
  await clickSettled(a.locator('#content [data-action=task]'));
  await invalidNotice(a).waitFor();
  assert.equal(await raw(a,key),invalid);
  assert.equal(await a.locator('#content [data-action=roundAnswer]').count(),0);
  await ctx.close();
  console.log(kind,'R2 V01 exact raw future progress at boot and after a peer mutation retained');
 }
 {
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true}),a=await ctx.newPage(),b=await ctx.newPage();
  a.setDefaultTimeout(25000);b.setDefaultTimeout(25000);
  await a.addInitScript(k=>{if(!localStorage.getItem(k))localStorage.setItem(k,'{"haben":true}');},mastered);
  await Promise.all([a.goto(standUrl,{waitUntil:'domcontentloaded'}),b.goto(standUrl,{waitUntil:'domcontentloaded'})]);
  await Promise.all([a.locator('.gv-nav').waitFor(),b.locator('.gv-nav').waitFor()]);
  await openSettings(a);await file(a);await a.locator('.v18-backup-preview').waitFor();
  await b.evaluate(k=>localStorage.setItem(k,'{"haben":true,"machen":true}'),mastered);
  // Real pin write travels through the same arbiter used by the backup.
  await clickSettled(b.locator('.gv-nav [data-action=overview]'));
  await b.locator('#gv-query').fill('sein');
  await clickSettled(b.locator('#content button[data-verb="sein"]'));
  await b.locator('[data-repeat-pin="sein"]').check();await waitVerbWrites(b);
  assert.equal(await raw(b,'a1-verben-repeat-pin-v1:sein'),'review');
  await a.getByRole('button',{name:/Lernstand jetzt ersetzen/}).click();
  await a.locator('.v18-backup [role=status]').filter({hasText:'seit der Vorschau geändert'}).waitFor();
  assert.equal(await raw(a,mastered),'{"haben":true,"machen":true}');
  assert.equal(await raw(a,'a1-verben-repeat-pin-v1:sein'),'review');
  // Hold a genuine IndexedDB transaction in a second tab. The first tab
  // queues its confirmed import, then cancels before its exclusive latch.
  await file(a);await a.locator('.v18-backup-preview').waitFor();
  await b.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('de-a1.exam-coordination',1);
    request.onerror=()=>reject(Error('IDB open'));
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('exam-attempt-guard','readwrite'),store=tx.objectStore('exam-attempt-guard');
      window.__qaR2ReleaseHold=false;
      let started=false;
      function keep(){
        const get=store.get('exclusive');
        get.onsuccess=()=>{
          if(!started){started=true;resolve();}
          if(!window.__qaR2ReleaseHold)keep();else db.close();
        };
        get.onerror=()=>reject(Error('hold'));
      }
      keep();
    };
  }));
  try{
    await a.getByRole('button',{name:/Lernstand jetzt ersetzen/}).click();
    await a.locator('.v18-backup [role=status]').filter({hasText:'Warte auf das Speichern'}).waitFor();
    await a.locator('.v18-backup-preview').getByRole('button',{name:/Abbrechen/}).click();
    await a.locator('.v18-backup [role=status]').filter({hasText:'Import abgebrochen'}).waitFor();
  }finally{await b.evaluate(()=>{window.__qaR2ReleaseHold=true;});}
  await waitVerbWrites(a);
  assert.equal(await raw(a,mastered),'{"haben":true,"machen":true}');
  assert.equal(await raw(a,'a1-verben-repeat-pin-v1:sein'),'review');
  await file(a);await a.locator('.v18-backup-preview').waitFor();
  await a.getByRole('button',{name:/Lernstand jetzt ersetzen/}).click();
  await a.waitForFunction(k=>localStorage.getItem(k)==='{"sein":true}',mastered);
  assert.equal(await raw(a,'a1-verben-repeat-pin-v1:sein'),'review','legacy backup without pins keeps pin');
  await ctx.close();
  console.log('stand R2 stale preview, actual peer pin, queued cancellation and explicit replacement');
 }

 {
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true}),p=await ctx.newPage();
  p.setDefaultTimeout(25000);
  // Real active Level 2 state forces the backup validator to await the
  // exact bank already being fetched for the menu.
  const target='l2-s02-a',verb='rauchen',entry=catalogue.get(verb)[2];
  const picked=pickLevelRows(entry);picked[entry.byId.get(target).slot-1]=target;
  assert.equal(new Set(picked.map(id=>entry.byId.get(id).model.de)).size,12);
  const active={id:verb,level:2,token:'0000000000-'+'a'.repeat(24),picked,results:[1],i:1,feedback:false,objective:false,day:20800};
  await p.addInitScript(active=>localStorage.setItem('a1-verben-levels-v1',JSON.stringify({version:1,verbs:{rauchen:{l1:true}},active})),active);
  let count=0,release,requested;
  const gate=new Promise(r=>{release=r;}),started=new Promise(r=>{requested=r;});
  await p.route('**/data/verb-levels-v1.json',async route=>{count++;requested();await gate;await route.continue();});
  try{
    await p.goto(standUrl,{waitUntil:'domcontentloaded'});await p.locator('.gv-nav').waitFor();
    await clickSettled(p.locator('.gv-nav [data-action=overview]'));await p.locator('#gv-query').fill(verb);
    await clickSettled(p.locator('#content button[data-verb="'+verb+'"]'));await p.locator('.gv-level-menu').waitFor();
    await started;
    await openSettings(p);
    const pending=p.waitForEvent('download',{timeout:18000});
    await p.getByRole('button',{name:/Lernstand exportieren/}).click();
    release();const download=await pending;
    const payload=JSON.parse(await readFile(await download.path(),'utf8')).payload;
    assert.deepEqual(payload.guided.levelsV1.active,active);assert.equal(count,1);
    await p.locator('#showZh').uncheck();
    await p.locator('#gv-settings > summary').click();
    await clickSettled(p.locator('#content [data-action=levelStart]').filter({hasText:'Level 2 üben'}));
    await p.locator('[data-level-task="'+target+'"]').waitFor();
    const cue=p.locator('[data-level-task="'+target+'"] .hint').filter({hasText:'Eine Frau (sie)'});
    await cue.waitFor();
    assert.equal(await p.locator('[data-level-task="'+target+'"] .gv-translation').first().isVisible(),false);
  }finally{release();await ctx.close();}
  console.log('stand R2 V02 pending bank shared by backup; N08 actual German-only person cue');
 }
 {
  const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage();
  p.setDefaultTimeout(30000);
  let count=0,release;
  const stalled=new Promise(r=>{release=r;});
  await p.route('**/data/verb-vertiefung-v1.json',async route=>{
    if(++count===1){await stalled;try{await route.abort();}catch{}}
    else await route.continue();
  });
  try{
    await p.goto(standUrl,{waitUntil:'domcontentloaded'});
    // Genuine 10s production header/body deadline; no route failure injected
    // before the UI reaches full mounting.
    await p.locator('.gv-nav').waitFor({timeout:25000});assert.equal(count,1);
    await clickSettled(p.locator('.gv-nav [data-action=overview]'));
    await p.locator('#gv-count').filter({hasText:'152 Verben'}).waitFor();
    await p.locator('#gv-query').fill('sein');
    await clickSettled(p.locator('#content button[data-verb="sein"]'));
    await clickSettled(p.locator('#content [data-action=task]'));
    await p.locator('[data-action=retryPlusData]').waitFor();
    assert.equal(await p.locator('[data-action=roundAnswer]').count(),0);
    release();
    await p.locator('[data-action=retryPlusData]').click();
    await p.locator('[data-action=roundAnswer]').first().waitFor();
    await p.locator('#content').filter({hasText:'1 von 11'}).waitFor();
    assert.equal(count,2);
  }finally{release();await ctx.close();}
  console.log('stand R2 V03 stalled plus request, 152 mounted, explicit retry to full 11-task round');
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
