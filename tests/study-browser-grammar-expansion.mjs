import {tapSettled} from './helpers/verb-browser-sync.mjs';

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {newGrammarTopics} from '../verben/modules/v20-grammar-registry.js';

const root=fileURLToPath(new URL('../',import.meta.url)), verbRoot=process.env.GRAMMAR_VERB_ROOT;
const executablePath=process.env.CHROMIUM||process.env.EDGE_PATH;
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.mp3':'audio/mpeg','.wav':'audio/wav'};
const shared='https://mwolff13-git.github.io/a1-verben-web/audio/';
const [pronouns,separable]=newGrammarTopics;
const listenIndex=separable.drills.findIndex(d=>d.listen);
const heard=separable.drills[listenIndex];
const server=createServer(async (req,res)=>{
 try{
  const loc=new URL(req.url,'http://localhost'), pieces=decodeURIComponent(loc.pathname).split('/').slice(1), group=pieces.shift();
  const dir=group==='course'?root:group==='verbs'?verbRoot:null;
  if(!dir)throw Error('site');
  const rel=pieces.join('/'), file=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!file.startsWith(path.resolve(dir)+path.sep))throw Error('outside site');
  if(group==='verbs'&&file.endsWith('/'+heard.listen.clip)&&loc.searchParams.has('test404'))throw Error('test 404');
  const bytes=await readFile(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'text/plain','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const site='http://127.0.0.1:'+server.address().port+'/';
const errors=[],browser=await chromium.launch({executablePath,headless:true});
const click=async l=>{await l.waitFor();await tapSettled(l);};
const round=async(p,key)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const begin=p=>click(p.locator('[data-v20=begin]'));
const layout=async p=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page viewport overflow');
try{
 for(const [embedded,base] of [[true,site+'course/verben/'],...(verbRoot?[[false,site+'verbs/']]:[])]){
  for(const width of [320,390]){
   const ctx=await browser.newContext({viewport:{width,height:820},isMobile:true,hasTouch:true});
   const p=await ctx.newPage();p.setDefaultTimeout(13000);p.on('pageerror',e=>errors.push(e.message));
   const prefix=embedded?'a1-kurs:verben:':'', insightKey=prefix+'a1-verben-insights-v1';
   let failure=true,received=0;
   const exactURL=embedded?shared+heard.listen.clip.slice(6):base+heard.listen.clip;
   await p.route(exactURL,async route=>{
    ++received;
    if(failure)return route.fulfill({status:404,contentType:'text/plain',body:'test fixture'});
    if(!embedded||!verbRoot)return route.continue();
    return route.fulfill({status:200,contentType:'audio/mpeg',body:await readFile(path.join(verbRoot,heard.listen.clip))});
   });
   await p.goto(base+'?grammatik='+pronouns.id,{waitUntil:'domcontentloaded'});
   await p.locator('.gv20-case-table').waitFor();
   assert.equal(await p.locator('.gv20-case-table tbody tr').count(),9);
   assert.match(await p.locator('.gv20-case-table tbody tr').last().innerText(),/Ihnen/);
   await layout(p);
   await click(p.locator('.gv20-links a[href="?grammatik=trennbare-verben"]'));
   await p.locator('h2.gv20-head').filter({hasText:'Trennbare Verben'}).waitFor();
   const ein=p.locator('[data-word-sentence="Mia kauft heute ein."][data-spoken="ein"]');
   await click(ein);
   assert.match(await ein.locator('..').innerText(),/可分前缀/);
   await click(p.locator('.gv20-links a[href="?verb=anmelden"]'));
   await p.locator('.gv-card').waitFor();
   assert.ok(await p.locator('.gv-card .gv20-links a[href="?grammatik=personalpronomen"]').isVisible());
   await click(p.locator('.gv-card .gv20-links a[href="?grammatik=personalpronomen"]'));
   await begin(p);
   const first=pronouns.drills[0];
   await click(p.locator('[data-v20=choose]').nth(first.correct));
   assert.match(await p.locator('.gv20-result').innerText(),/Richtig/);
   await p.waitForFunction(({key,id})=>JSON.parse(localStorage.getItem(key)||'null')?.rounds.some(r=>r[1]==='grammar'&&r[2]===id),{key:insightKey,id:pronouns.id});
   assert.ok((await round(p,insightKey)).rounds.some(r=>r[1]==='grammar'&&r[2]===pronouns.id));
   await click(p.locator('[data-v20=back]'));
   assert.equal(await p.locator('[data-v20-rule]').count(),15);
   await p.locator('#gv20-search').fill('Praefix 可分动词');
   assert.ok(await p.locator('[data-v20-rule=trennbare-verben]').isVisible());
   await click(p.locator('[data-v20-rule=trennbare-verben] [data-v20=start]'));
   await begin(p);
   for(let i=0;i<listenIndex;i++)await click(p.locator('[data-v20=skip]'));
   const choices=p.locator('[data-v20=choose]');
   assert.equal(await choices.first().isEnabled(),false);
   assert.ok(!(await p.locator('#content').innerText()).includes(heard.listen.text));
   const before=await round(p,insightKey);
   await click(p.locator('[data-v20=listen]'));
   await p.locator('.gv20-listening [role=status]').filter({hasText:'konnte nicht'}).waitFor();
   assert.equal(await choices.first().isEnabled(),false);
   assert.deepEqual(await round(p,insightKey),before);
   assert.ok(!(await p.locator('#content').innerText()).includes(heard.listen.text));
   failure=false;
   await click(p.locator('[data-v20=listen]'));
   await p.locator('.gv20-listening [role=status]').filter({hasText:'jetzt antworten'}).waitFor();
   assert.equal(await choices.first().isEnabled(),true);
   await click(choices.nth(heard.correct));
   assert.match(await p.locator('.gv20-result').innerText(),/Richtig/);
   assert.ok((await p.locator('.gv20-result').innerText()).includes(heard.listen.text));
   assert.ok(received>=2);
   await p.waitForFunction(({key,id})=>JSON.parse(localStorage.getItem(key)||'null')?.rounds.some(r=>r[1]==='grammar'&&r[2]===id),{key:insightKey,id:separable.id});
   assert.ok((await round(p,insightKey)).rounds.some(r=>r[1]==='grammar'&&r[2]===separable.id));
   await layout(p);
   if(embedded){
    const openGraph=async()=>{
      await p.goto(site+'course/faehigkeiten-baum.html?netz-v4=all');
      await p.locator('#graph > svg g[data-network-node]').first().waitFor();
      await p.locator('#search-input').fill('anmelden');
      await click(p.locator('[data-v4-search-id="verb:anmelden"]').first());
    };
    await openGraph();
    const links=p.locator('[data-v4-related-grammar=anmelden] a[data-grammar-topic]');
    assert.equal(await links.count(),2);
    await click(links.filter({hasText:'Trennbare Verben'}));
    await p.locator('h2.gv20-head').filter({hasText:'Trennbare Verben'}).waitFor();
    await p.goto(site+'course/#einstellungen');
    const [download]=await Promise.all([p.waitForEvent('download'),click(p.getByRole('button',{name:/Lernstand exportieren/}))]);
    const bytes=await readFile(await download.path());
    const evidence=JSON.parse(bytes.toString()).verbs.payload.guided.insightsV1;
    assert.ok(evidence.rounds.some(r=>r[2]===pronouns.id)&&evidence.rounds.some(r=>r[2]===separable.id));
    const next=await ctx.newPage();
    await next.goto(site+'course/#einstellungen');
    await next.locator('input[type=file]').setInputFiles({name:'grammar-check.json',mimeType:'application/json',buffer:bytes});
    await click(next.getByRole('button',{name:/Import bestätigen/}));await next.waitForFunction(k=>localStorage.getItem(k)!==null,insightKey);
    assert.deepEqual(await round(next,insightKey),evidence);
    await next.close();
    await p.goto(site+'course/#ueben/pruefungstraining-modell-a');
    await click(p.getByRole('button',{name:/Probeprüfung starten/}));
    await p.locator('[data-exam-entry]').waitFor();
    await p.goto(base+'?grammatik='+separable.id);
    await p.locator('[data-exam-shield]:not([hidden]) a').first().waitFor();
    assert.equal(await p.locator('.gv20-content').count(),0);
   }
   await ctx.close();
   console.log('PASS',embedded?'embedded course':'standalone',width,'DE/ZH table, search and links, exact audio error/retry, no premature scoring, evidence'+(embedded?', graph, full backup and exam guard':''));
  }
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();await new Promise(r=>server.close(r));}
