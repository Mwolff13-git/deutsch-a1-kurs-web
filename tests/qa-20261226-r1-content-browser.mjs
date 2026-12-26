// Local built candidate only: CHROMIUM=/path/chrome node tests/qa-20261226-r1-content-browser.mjs .
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'),prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const file=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!url.pathname.startsWith(prefix)||!file.startsWith(dir+path.sep))return res.writeHead(404).end();
  const data=await readFile(file);const headers={'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':data.length,'Cache-Control':'no-store'};
  return res.writeHead(200,headers).end(data);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix;
const fixture=JSON.parse(await readFile(path.join(dir,'tests/fixtures/qa-r1-content.json'),'utf8'));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const row=fixture.audioRows.find(x=>x.targetId==='familie-word-4');
  const paths=[];
  page.on('response',r=>{if(r.ok()&&r.url().includes('/medien/lernen/'))paths.push(new URL(r.url()).pathname);});
  await page.goto(home+'#ueben/'+row.targetSet+'/'+row.targetId);
  const card=page.locator('[data-course-entry="'+row.targetId+'"]');await card.waitFor();
  const audio=card.locator('article > .study-audio');
  await audio.getByRole('button',{name:/Anhören/}).waitFor();await audio.getByRole('button',{name:/Langsam/}).waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('article > .study-audio .controls button')].every(b=>!b.disabled),{},{timeout:12000});
  assert.ok(paths.some(x=>x.endsWith('/'+row.normal)));assert.ok(paths.some(x=>x.endsWith('/'+row.slow)));
  await card.getByRole('button',{name:'der Freund',exact:true}).click();
  await card.getByText(/IPA des Nomens · 名词的音标/).waitFor();await card.getByText('名词的音标',{exact:true}).waitFor();
  assert.equal(await card.locator('.study-word-tip .study-ipa').textContent(),'fʁɔʏ̯nt');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  await page.goto(home+'#ueben/lernnetz-transfer/transfer-gleis-nachricht');
  const reading=page.locator('[data-course-entry="transfer-gleis-nachricht"]');await reading.waitFor();
  await reading.getByText(/新广播：今天14:40开往波恩的列车改从4号站台发车，发车时间不变。/).waitFor();
  assert.equal(await reading.locator('article .study-audio').count(),0);
  await page.goto(home+'#ueben/lernnetz-transfer/transfer-gleis-nachricht-hoeren');
  const listening=page.locator('[data-course-entry="transfer-gleis-nachricht-hoeren"]');await listening.waitFor();
  await listening.getByText(/原时刻表：波恩，14:40，6 号站台。/).waitFor();
  assert.equal(await listening.getByText(/新广播：今天14:40开往波恩的列车改从4号站台发车/).count(),0);
  await page.goto(home+'#ueben/finder-01/a1-alltag-e04');
  const amount=page.locator('[data-course-entry="a1-alltag-e04"]');await amount.waitFor();
  const play=amount.getByRole('button',{name:/Anhören/}),input=amount.locator('form input');
  await page.waitForFunction(()=>!document.querySelector('article > .study-audio .controls button')?.disabled,{},{timeout:12000});await play.click();
  await page.waitForFunction(()=>!document.querySelector('[data-course-entry="a1-alltag-e04"] form input')?.disabled,{},{timeout:20000});
  await input.fill('3,02 Euro');await amount.getByRole('button',{name:/Prüfen/}).click();
  await amount.locator('.feedback[data-correct=false]').waitFor();
  await input.fill('3,2 Euro');await amount.getByRole('button',{name:/Prüfen/}).click();await amount.locator('.feedback[data-correct=true]').waitFor();
  assert.deepEqual(errors,[]);await context.close();
  console.log('PASS '+width+'px exact audio responses, noun IPA scope, bilingual railway reading vs hidden listening information, real playback-gated money alias.');
 }
}finally{await browser?.close();server.close();}
