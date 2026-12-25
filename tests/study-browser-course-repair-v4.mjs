// Test only against a built Pages snapshot, not the public site or user data.
// PLAYWRIGHT_MODULE=/path/playwright CHROMIUM=/path/chrome node tests/study-browser-course-repair-v4.mjs /path/to/checkout
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'),prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  const rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const p=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!url.pathname.startsWith(prefix)||!p.startsWith(dir+path.sep))return res.writeHead(404).end();
  const data=await readFile(p);
  res.writeHead(200,{'Content-Type':mime[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'}).end(data);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const formId='m06-l04-review-write-1',route='#ueben/a1-m06-l04/'+formId;
  await page.goto(home+route);const area=page.locator('[data-course-entry="'+formId+'"]');await area.waitFor();
  const form=area.locator('.study-writing'),inputs=form.locator('input');
  assert.equal(await inputs.count(),5);
  for(const [i,v]of ['Nia','Lang','Montag','3 Uhr','Ausweis'].entries())await inputs.nth(i).fill(v);
  await form.getByRole('button',{name:/Prüfen/}).click();
  await area.getByText(/4 von 5 prüfbaren Angaben richtig/).waitFor();
  assert.equal(await inputs.nth(3).getAttribute('aria-invalid'),'true');
  await inputs.nth(3).fill('15 Uhr');
  await form.getByRole('button',{name:/Prüfen/}).click();
  await area.getByText(/5 von 5 prüfbaren Angaben richtig/).waitFor();
  assert.notEqual(await inputs.nth(3).getAttribute('aria-invalid'),'true');
  const recall='orig-9c6aa9a233f93a4736a0-abruf';
  await page.goto(home+'#ueben/themenwortschatz-abruf/'+recall);
  const card=page.locator('[data-course-entry="'+recall+'"]');await card.waitFor();
  await card.getByText(/Tür oder einem Fenster/).waitFor();
  const answer=card.locator('form input');await answer.fill('anmachen');
  await card.getByRole('button',{name:/Prüfen/}).click();await card.locator('.feedback[data-correct=false]').waitFor();
  await answer.fill('aufmachen');await card.getByRole('button',{name:/Prüfen/}).click();await card.locator('.feedback[data-correct=true]').waitFor();
  assert.deepEqual(errors,[]);await context.close();
  console.log('PASS '+width+'px ordinary form 3 Uhr rejected/15 Uhr accepted; recall anmachen rejected/aufmachen accepted.');
 }
}finally{await browser?.close();server.close();}
