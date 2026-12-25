import {tapSettled} from './helpers/verb-browser-sync.mjs';
// Browser acceptance uses fresh disposable contexts, real course pages and authored answers.
// EDGE_PATH=/path/to/chrome node tests/study-browser-verb-levels.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadVerbBackupCorpus} from '../modules/study/course-site-backup.js';
import {LEVELS_KEY} from '../verben/modules/verb-level-store.js';
import {examStateKey} from '../modules/study/exam-attempts.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(fileURLToPath(new URL('../',import.meta.url))), prefix='/deutsch-a1-kurs-web/';
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.txt':'text/plain; charset=utf-8','.mp3':'audio/mpeg','.wav':'audio/wav'};
const storageKey='a1-kurs:verben:'+LEVELS_KEY;
const levelSlot=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),storageKey);
const mobile=width=>({viewport:{width,height:820},isMobile:true,hasTouch:true});
const nav=(p,key)=>p.locator('.gv-nav [data-action="'+key+'"]');
const action=(p,key)=>p.locator('#content [data-action="'+key+'"]');
const exact=s=>new RegExp('^'+s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$','u');
const json=async file=>JSON.parse(await readFile(new URL(file,import.meta.url),'utf8'));
const catalogue=await loadVerbBackupCorpus(async (url,type)=>{
  const text=await readFile(url,'utf8');return type==='json'?JSON.parse(text):text;
});
const id='fahren';
const plus=(await json('../verben/data/verb-vertiefung-v1.json')).find(row=>row.verbId===id).items;
const first=[...catalogue.exercises.get(id).rounds.map(item=>item.first.answer),...plus.map(item=>item.choices[item.key])];

const taskAt=(p,bank)=>p.locator('[data-level-task]').getAttribute('data-level-task').then(key=>{
  const item=bank.get(key);assert.ok(item,'rendered task exists in the released content: '+key);return item;
});
const submit=async(p,answer)=>{
  await p.locator('#gv-level-answer').fill(answer);
  const check=p.locator('[data-level-form] button[type=submit]');
  if(await check.isDisabled()){
    // Listening tasks now require every actual prompt to finish. No mocked
    // completion or synthetic answer submission is allowed in this browser suite.
    const clips=p.locator('#content [data-action=levelAudio]');
    const count=await clips.count();assert.ok(count>0);
    for(let i=0;i<count;i++){
      await tapSettled(clips.nth(i));
      await p.waitForFunction(()=>document.querySelector('#mediaStatus')?.textContent.includes('Wiedergabe beendet'),{},{timeout:60000});
    }
  }
  await tapSettled(check);
};
const horizontal=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2));
const resetMarkup=async p=>{
  await tapSettled(nav(p,'progress'));await tapSettled(action(p,'settings'));
  p.once('dialog',dialog=>dialog.accept());await tapSettled(p.locator('#reset'));
  await p.locator('.gv-design-hero').waitFor();
};

test('embedded levels: real unlock and exact audio, reload, whole-course backup, reset and exam shield at 320/390 px',async()=>{
  const bank=await json('../verben/data/verb-levels-v1.json'),taskMap=new Map(Object.values(bank.verbs[id]).flat().map(item=>[item.id,item]));
  assert.ok(taskMap.size>=24,'requires real Level 2 and Level 3 tasks for fahren');
  const server=createServer(async(req,res)=>{
    try{
      const u=new URL(req.url,'http://localhost');if(!u.pathname.startsWith(prefix))throw Error('prefix');
      const rel=decodeURIComponent(u.pathname).slice(prefix.length);
      const file=path.resolve(root,rel.endsWith('/')||!rel?rel+'index.html':rel);if(!file.startsWith(root+path.sep))throw Error('path');
      const data=await readFile(file),h={'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store','Content-Length':data.length};
      const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      if(range&&file.endsWith('.wav')){
        const a=Number(range[1]),b=range[2]?Math.min(Number(range[2]),data.length-1):data.length-1;
        if(a>b)return res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();
        return res.writeHead(206,{...h,'Accept-Ranges':'bytes','Content-Length':b-a+1,'Content-Range':'bytes '+a+'-'+b+'/'+data.length}).end(data.subarray(a,b+1));
      }
      res.writeHead(200,h).end(data);
    }catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
  try{
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||process.env.EDGE_PATH||undefined});
    const home='http://127.0.0.1:'+server.address().port+prefix, url=home+'verben/?verb='+id, errors=[];
    const ctx=await browser.newContext(mobile(320)), p=await ctx.newPage();p.setDefaultTimeout(20000);
    p.on('pageerror',error=>errors.push(error.message));
    const levelRequests=[];let unavailableOnce=true;
    p.on('request',request=>{if(request.url().endsWith('/verb-levels-v1.json'))levelRequests.push(request.url());});
    await p.route('**/data/verb-levels-v1.json',async route=>{
      if(unavailableOnce){unavailableOnce=false;return route.fulfill({status:503,contentType:'application/json',body:'{}'});}
      return route.continue();
    });
    await p.goto(url,{waitUntil:'domcontentloaded'});await p.locator('.gv-card').waitFor();
    assert.equal(await p.locator('.gv-level-menu').count(),0,'one tap reaches Verbkarte before mastery');
    assert.deepEqual(levelRequests,[],'fresh ordinary card must not download the higher levels');
    await tapSettled(action(p,'task'));
    for(const answer of first){
      await tapSettled(action(p,'roundAnswer').filter({hasText:exact(answer)}));
      await tapSettled(action(p,'roundNext'));
    }
    await p.locator('[data-eleven-phase=done]').waitFor();
    assert.match(await p.locator('[data-eleven-phase=done]').innerText(),/11 von 11 richtig.*5\/5 Sterne/s);
    await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)||'null')?.verbs.fahren.l1,storageKey);
    await tapSettled(action(p,'roundFinish'));
    await p.locator('#content button[data-verb=fahren]').waitFor();
    assert.deepEqual(levelRequests,[],'earned Level 1 on ordinary list does not prefetch content');
    await tapSettled(p.locator('#content button[data-verb=fahren]'));await p.locator('.gv-level-menu').waitFor();
    assert.equal(await action(p,'levelStart').filter({hasText:/Level 3 üben/}).count(),0);
    await tapSettled(action(p,'levelRetry'));
    await tapSettled(action(p,'levelStart').filter({hasText:/Level 2 üben/}));
    assert.equal(levelRequests.length,2,'failed optional fetch and successful explicit retry');
    for(let i=0;i<12;i++){
      const item=await taskAt(p,taskMap);assert.equal(item.slot,i+1);
      if(i===0)await horizontal(p);
      if(item.kind==='listen'){
        const transcript=item.audio.find(a=>a.role==='prompt').text;
        assert.ok(!(await p.locator('#content').innerText()).includes(transcript),'unanswered Hörtext stays hidden');
        assert.equal(await p.locator('#content [data-action=levelAudio]').count()>0,true);
      }
      await submit(p,item.answers[0]);
      const feedback=p.locator('[data-level-feedback]');await feedback.waitFor();assert.match(await feedback.innerText(),/Richtig/);
      await tapSettled(action(p,'levelNext'));
    }
    await p.locator('[data-level-result="2"]').waitFor();
    assert.match(await p.locator('[data-level-result="2"]').innerText(),/12 \/ 12 richtig.*5 \/ 5 Sterne/s);
    await tapSettled(action(p,'levelMenuPause'));await tapSettled(action(p,'levelStart').filter({hasText:/Level 3 üben/}));
    let reusedCourseAudio=false;
    for(let i=0;i<12;i++){
      const t=await taskAt(p,taskMap), j=t.audio?.findIndex(a=>a.role==='prompt'&&a.repo==='kurs')??-1;
      if(j!==-1){
        const a=t.audio[j];assert.ok(!(await p.locator('#content').innerText()).includes(a.text));
        const request=p.waitForResponse(res=>res.url()===home+a.clip&&[200,206].includes(res.status()));
        await tapSettled(action(p,'levelAudio').filter({hasText:/Aufnahme/}).nth(t.audio.slice(0,j).filter(x=>x.role==='prompt').length));
        await request;reusedCourseAudio=true;break;
      }
      if(t.answers.length)await submit(p,t.answers[0]);else await tapSettled(action(p,'levelSkip'));
      await p.locator('[data-level-feedback]').waitFor();await tapSettled(action(p,'levelNext'));
    }
    assert.equal(reusedCourseAudio,true,'tested exact existing course media, not an external stand-in');
    const beforeReload=await levelSlot(p), activeId=beforeReload.active.picked[beforeReload.active.i];
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator(`[data-level-task="${activeId}"]`).waitFor();
    assert.deepEqual(await levelSlot(p),beforeReload,'no duplicate answer on reload');
    await p.goto(home+'#einstellungen',{waitUntil:'domcontentloaded'});
    const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:/Lernstand exportieren/}).tap()]);
    const bytes=await readFile(await download.path()), doc=JSON.parse(bytes.toString());
    assert.equal(doc.version,2);assert.equal(doc.verbs.version,2);
    assert.deepEqual(doc.verbs.payload.guided.levelsV1,beforeReload);
    const target=await browser.newContext(mobile(390)),q=await target.newPage();q.on('pageerror',error=>errors.push(error.message));
    await q.goto(home+'#einstellungen',{waitUntil:'domcontentloaded'});
    await q.locator('input[type=file]').setInputFiles({name:'level-evidence.json',mimeType:'application/json',buffer:bytes});
    await tapSettled(q.getByRole('button',{name:/Import bestätigen/}));
    await q.waitForFunction(k=>localStorage.getItem(k)!==null,storageKey);
    assert.deepEqual(await levelSlot(q),beforeReload);
    const onReturn=[];q.on('request',request=>{if(request.url().endsWith('/verb-levels-v1.json'))onReturn.push(request.url());});
    await q.goto(home+'verben/',{waitUntil:'domcontentloaded'});await nav(q,'progress').waitFor();
    await tapSettled(nav(q,'progress'));
    assert.deepEqual(await q.locator('.gv-level-progress progress').evaluateAll(bars=>bars.map(a=>[a.value,a.max])),[[1,152],[1,152],[0,152]]);
    assert.deepEqual(onReturn,[],'progress and ordinary home with old mastery remain storage-only');
    await q.goto(url,{waitUntil:'domcontentloaded'});await q.locator('.gv-level-menu').waitFor();
    await action(q,'levelStart').filter({hasText:/Level 3 üben/}).waitFor();
    assert.equal(onReturn.length,1,'direct mastered verb card requests the bank once');await horizontal(q);
    // An already active exam loads neither the level bank nor user-accessible learning aids.
    const guardedRequests=[];q.on('request',request=>{if(request.url().includes('verb-levels-v1.json'))guardedRequests.push(request.url());});
    await q.evaluate(k=>localStorage.setItem(k,JSON.stringify({schemaVersion:1,current:{id:'test-level-shield',setId:'pruefungstraining-gesamt',fingerprint:'0'.repeat(64),revision:1,status:'active',entries:['q1'],index:0,answers:{}},completed:{}})),examStateKey);
    await q.reload({waitUntil:'domcontentloaded'});
    await q.locator('body[data-exam-blocked] [data-exam-shield]:not([hidden])').waitFor();
    assert.equal(await q.locator('body[data-exam-blocked] [data-exam-content]').first().isVisible(),false);
    assert.deepEqual(guardedRequests,[]);assert.deepEqual(await levelSlot(q),beforeReload);
    await q.evaluate(k=>localStorage.removeItem(k),examStateKey);
    await q.reload({waitUntil:'domcontentloaded'});await q.locator('.gv-level-menu').waitFor();
    await resetMarkup(q);assert.equal(await levelSlot(q),null);
    await tapSettled(nav(q,'overview'));await tapSettled(q.locator('#content button[data-verb=fahren]'));
    await q.locator('.gv-card').waitFor();assert.equal(await q.locator('.gv-level-menu').count(),0);
    assert.deepEqual(errors,[]);
    await target.close();await ctx.close();
  }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
