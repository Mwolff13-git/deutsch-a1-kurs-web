// Built-release mobile Chromium checks: C11, M05, M01 cross-lane UI.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
const root=path.resolve(process.argv[2]||'.');
const {chromium}=createRequire(path.join(root,'package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  if(!url.pathname.startsWith(prefix))return res.writeHead(404).end();
  const rel=decodeURIComponent(url.pathname.slice(prefix.length)),file=path.resolve(root,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
  const body=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':body.length,'Cache-Control':'no-store'}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port+prefix;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',err=>errors.push(err.message));p.setDefaultTimeout(20000);
  try{
   await p.goto(base+'#modul/zahlen');
   const search=p.locator('.course-module-view input[type=search]');await search.waitFor();
   const rows=p.locator('.course-module-view .study-module-items a');
   for(const [q,expected] of [
    ['achtzehn',['lernweg-tag-02/d02-m01-l03-listen-frage']],
    ['achtzig',['lernweg-tag-02/d02-m01-l03-listen-wort1']],
    ['zwei',['lernweg-tag-03/d03-m02-l01-review-wort1']],
    ['fünfte',['lernweg-tag-05/d05-redaktion-01-a','lernweg-tag-05/d05-redaktion-01-b']],
    ['0157000019',[]],
   ]){
    await search.fill(q);
    assert.deepEqual(await rows.evaluateAll(links=>links.map(a=>a.hash.replace(/^#(?:lernweg|ueben)\//,'').split('?')[0]).sort()),expected.sort(),q);
   }
   await search.fill('menütaste');
   assert.equal(await rows.count(),2);
   const ivr=await rows.allTextContents();
   assert.ok(ivr.every(s=>/Menütaste/.test(s)&&/语音菜单按键/.test(s)&&!/电话号码/.test(s)));
   await p.goto(base+'#ueben/finder-06/a1-alltag-f06');
   const selects=p.locator('.study-order select');
   await selects.first().waitFor();assert.equal(await selects.count(),4);
   const options=await selects.first().locator('option').allTextContents();
   assert.ok(options.includes('Heute')&&options.includes('Meine Schwester'));
   const secondOptions=await selects.nth(1).locator('option').allTextContents();
   assert.ok(secondOptions.includes('heute')&&secondOptions.includes('meine Schwester'));
   for(const choice of [[2,3,1,0],[1,3,2,0]]){
    for(const [i,v] of choice.entries())await selects.nth(i).selectOption(String(v));
    await p.getByRole('button',{name:/^Prüfen/}).click();
    assert.equal(await p.locator('[data-correct=true]').count(),1);
    await selects.first().selectOption(String(choice[0]===2?1:2));
    assert.equal(await p.locator('[data-correct=true]').count(),0,'editing removes stale feedback without regrading');
   }
   assert.deepEqual(errors,[]);
   console.log('PASS Chromium '+width+'px: M05 exact written number searches; M01 IVR labels; C11 positional capitalization and both approved orders; S07 stale feedback clears.');
  }finally{await ctx.close();}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
