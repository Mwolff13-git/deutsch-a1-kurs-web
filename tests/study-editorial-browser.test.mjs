import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]||'.'), prefix='/deutsch-a1-kurs-web/';
const browser=process.env.EDGE_PATH || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'chromium');
const mime={'.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'), rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const p=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!url.pathname.startsWith(prefix)||!p.startsWith(dir+path.sep))return res.writeHead(404).end();
  const d=await fs.readFile(p);const h={'Content-Type':mime[path.extname(p)]||'application/octet-stream','Content-Length':d.length};
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  if(range&&p.endsWith('.wav')){const a=Number(range[1]),b=range[2]?Math.min(Number(range[2]),d.length-1):d.length-1;
   if(a>b)return res.writeHead(416,{'Content-Range':'bytes */'+d.length}).end();
   return res.writeHead(206,{...h,'Accept-Ranges':'bytes','Content-Length':b-a+1,'Content-Range':'bytes '+a+'-'+b+'/'+d.length}).end(d.subarray(a,b+1));}
  return res.writeHead(200,h).end(d);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
const temp=await fs.mkdtemp(path.join(os.tmpdir(),'de-a1-course-browser-'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const child=spawn(browser,['--headless=new','--disable-gpu','--no-first-run','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0','--user-data-dir='+temp,'about:blank'],{windowsHide:true,stdio:'ignore'});
let launchError;child.on('error',e=>{launchError=e});
let ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+prefix;
 let endpoint, target;
 for(let i=0;i<120&&!target;i++){if(launchError)throw launchError;try{const raw=await fs.readFile(path.join(temp,'DevToolsActivePort'),'utf8'); endpoint='http://127.0.0.1:'+raw.split('\n')[0];const t=await fetch(endpoint+'/json/list');target=(await t.json()).find(x=>x.type==='page');}catch{}if(!target)await wait(100);}
 assert.ok(target,'Edge target');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
 let next=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){const [resolve,reject]=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(JSON.stringify(m.error))):resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
 const call=(method,params={})=>new Promise((r,j)=>{const id=++next;pending.set(id,[r,j]);ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 async function eventually(exp,msg,ms=8500){const until=Date.now()+ms;while(Date.now()<until){try{const r=await ev(exp);if(r)return r;}catch{}await wait(110);}throw Error(msg);}
 await call('Runtime.enable');await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',{width:320,height:800,deviceScaleFactor:2,mobile:true});
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`window.mediaRequests=0;try{if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.mediaRequests++;return Promise.reject(Error('microphone forbidden'));};}catch{};`});

 for(const width of [320,390]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:2,mobile:true});
  await call('Page.navigate',{url:home+'#ueben/a1-m01-l01/m01-l01-read'});
  await eventually("document.querySelector('.phrase')?.innerText.includes('Wie heißt die Lehrerin?')",'beginner reading task');
  assert.ok(await ev("document.body.innerText.includes('老师叫什么名字？')"));
  assert.equal(await ev("document.querySelector('.study-option-feedback')!==null"),false);
  await ev("[...document.querySelectorAll('.controls button')].find(b=>b.innerText.includes('Alina Wolf')).click()");
  await eventually("document.querySelector('[data-choice-result=incorrect]')&&document.querySelector('.study-option-feedback')",'wrong-choice feedback');
  assert.ok(await ev("document.querySelector('.study-option-feedback [lang=zh-Hans]')?.textContent.trim().length>0"));
  assert.equal(await ev("document.documentElement.scrollWidth"),width);
  await ev("location.hash='#ueben/a1-m01-l01/m01-l01-listen'");
  await eventually("document.querySelector('.phrase')?.innerText.includes('Wo treffen sich Tom und Alina?')",'beginner listening task');
  assert.ok(await ev("document.body.innerText.includes('Tom 和 Alina 在哪里见面？')"));
  assert.ok(await ev("document.body.innerText.includes('在咖啡馆。')"));
  assert.equal(await ev("document.body.innerText.includes('Ja, komm rein!')"),false);
  assert.equal(await ev("document.querySelector('.study-option-feedback')!==null"),false);
  await ev("location.hash='#ueben/a1-m01-l03/m01-l03-review-write-1'");
  await eventually("document.body.innerText.includes('根据上面的德语信息')",'answer-bearing form gives generic Chinese directions');
  assert.equal(await ev("document.documentElement.scrollWidth"),width);
  await ev("location.hash='#lernweg/lernweg-tag-06/d06-m04-l02-read-quiz'");
  await eventually("document.querySelector('.phrase')?.innerText.includes('Was gehört nur zum großen Frühstück?')",'guided breakfast task');
  assert.equal(await ev("document.querySelector('.study-option-feedback')!==null"),false);
  await ev("[...document.querySelectorAll('.controls button')].find(b=>b.innerText.includes('Marmelade')).click()");
  await eventually("document.querySelector('[data-choice-result=incorrect]')&&document.querySelector('.study-option-feedback')",'guided individual wrong feedback');
  assert.ok(await ev("document.querySelector('.study-option-feedback').textContent.includes('Marmelade')"));
  assert.ok(await ev("document.querySelector('.study-option-feedback [lang=zh-Hans]')?.textContent.includes('果酱')"));
  await ev("location.hash='#ueben/a1-m07-l04/m07-l04-read'");
  await eventually("document.querySelector('.phrase')?.innerText.includes('Bis wann sollen Sie Herrn Weber anrufen?')",'semantic deadline task');
  const deadlinePairs=[['Bis Mittwoch um 16 Uhr.','最迟星期三16点。'],['Bis Dienstagabend.','最迟星期二晚上。'],['Bis Donnerstagmorgen.','最迟星期四早上。']];
  await eventually('('+JSON.stringify(deadlinePairs)+').every(([de,zh])=>[...document.querySelectorAll(".controls button")].some(b=>b.innerText.includes(de)&&b.querySelector("[lang=zh-Hans]")?.textContent===zh))','all three original deadline options retain exact Chinese labels');
  assert.equal(await ev("document.querySelector('.study-option-feedback')!==null"),false);
  assert.equal(await ev("document.documentElement.scrollWidth"),width);
  console.log(`PASS ${width}px: bilingual beginner and guided tasks, translated semantic deadline/listening options, specific wrong-answer feedback only after response, no early transcript, form instruction and width.`);
 }
 assert.deepEqual(errors,[]);
}finally{try{ws?.close();}catch{}child.kill();server.close();}
