// Real Chromium integration against the exact modified source modules; no generated
// release, user data, external audio request or new recording is needed.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const course=resolve(process.argv[2]||'.'),standalone=process.argv[3]?resolve(process.argv[3]):null;
const normal='56b64985d57f2645f719d503975ef89913d5bb80cdeca1f3777473787e004899.wav';
const counts={audio:0,course:0,clock:0};
const html=body=>'<html lang="de"><meta charset="utf-8"><body>'+body+'</body></html>';
const mime={'.js':'text/javascript','.json':'application/json','.wav':'audio/wav','.html':'text/html','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://local'),[_,area,...parts]=url.pathname.split('/');
  const root=area==='course'?course:area==='clock'?standalone:null;
  if(!root)return res.writeHead(404).end();
  const rel=parts.join('/');
  if(rel==='qa-audio.html'){
   const media='medien/lernen/'+normal;
   return res.writeHead(200,{'Content-Type':'text/html'}).end(html(`<script type="module">
    import {audioControl} from './modules/study/audio.js';
    window.finishes=0;window.cleaned=[];const revoke=URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL=u=>{cleaned.push(u);revoke(u);};
    document.body.append(audioControl({normal:'${media}'},[],()=>finishes++,{normalOnly:true}));
    </script>`));
  }
  if(rel==='qa-practice.html'){
   const mod=area==='course'?'uhr/modules':'modules';
   return res.writeHead(200,{'Content-Type':'text/html'}).end(html(`<script type="module">
    import {renderClockPractice} from './${mod}/clock-practice-ui.js';
    document.body.append(renderClockPractice({mode:'time-expression'}).panel);
    </script>`));
  }
  if(area==='course'&&rel==='medien/lernen/'+normal){
   ++counts.audio;
   if(counts.audio===1)return res.writeHead(503).end();
   if(counts.audio===2)return res.writeHead(200,{'Content-Type':'audio/wav'}).end(Buffer.from([0]));
  }
  if(rel.endsWith('medien/freie-uhr/index.json')){
   if(++counts[area]===1){
    return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({version:1,source:'uhrzeit-rc10-stimme27',byText:{'null uhr':'clock-0000.mp3'}}));
   }
  }
  const full=resolve(root,rel);
  if(!full.startsWith(root+sep))return res.writeHead(404).end();
  const data=await readFile(full);
  res.writeHead(200,{'Content-Length':data.length,'Content-Type':mime[extname(full)]||'application/octet-stream','Cache-Control':'no-cache'}).end(data);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
let browser;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/';
 const opts={headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']};
 if(process.env.CHROMIUM)opts.executablePath=process.env.CHROMIUM;
 browser=await chromium.launch(opts);
 const page=await browser.newPage({viewport:{width:320,height:800}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(base+'course/qa-audio.html');
 const play=page.getByRole('button',{name:/Anhören/}),status=page.getByRole('status');
 await status.filter({hasText:/konnte nicht geladen/}).waitFor();
 await play.click();await status.filter({hasText:/Audio bereit/}).waitFor();
 assert.equal(await page.locator('audio').getAttribute('src'),null,'retry is preparation only');
 await play.click();await status.filter({hasText:/konnte nicht geladen/}).waitFor();
 await page.waitForFunction(()=>cleaned.length===1);
 assert.equal(await page.evaluate(()=>finishes),0);
 await play.click();await status.filter({hasText:/Audio bereit/}).waitFor();
 assert.equal(counts.audio,3);
 assert.equal(await page.locator('audio').getAttribute('src'),null);
 await play.click();await page.waitForFunction(()=>finishes===1);
 assert.equal(await page.locator('audio').evaluate(a=>a.ended),true);
 assert.equal(await page.evaluate(()=>cleaned.length),1,'one invalid object revoked');
 console.log('PASS native Chromium 320px: failed request, explicit cue, HTTP200 invalid WAV media error, one revocation, fresh refetch, actual ended.');
 for(const area of standalone?['course','clock']:['course']){
  await page.goto(base+area+'/qa-practice.html');
  const start=page.getByRole('button',{name:/Runde starten/});
  await start.click();await page.getByRole('status').filter({hasText:/Aufgaben konnten nicht geladen/}).waitFor();
  assert.equal(await page.locator('[data-clock-practice-question]').count(),0);
  assert.equal(await start.isEnabled(),true);
  await start.click();await page.getByRole('heading',{name:/Aufgabe 1 \/ 6/}).waitFor();
  assert.equal(counts[area],2);
  console.log('PASS native Chromium 320px '+area+': partial index fails closed; fresh correct index yields requested six-item round.');
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close();}
