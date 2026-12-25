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
 for(let i=0;i<450&&!target;i++){if(launchError)throw launchError;if(child.exitCode!==null)throw Error('Browser process exited before DevTools target: '+child.exitCode);try{const raw=await fs.readFile(path.join(temp,'DevToolsActivePort'),'utf8'); endpoint='http://127.0.0.1:'+raw.split('\n')[0];const t=await fetch(endpoint+'/json/list');target=(await t.json()).find(x=>x.type==='page');}catch{}if(!target)await wait(100);}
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
 for(const route of ['?ansicht=grammatik','?grammatik=ort-zeit']){
   await call('Page.navigate',{url:home+'verben/'+route});
   await eventually("document.querySelector('#taskProgress')?.getAttribute('aria-valuemax')==='152'",'correct grammar progress '+route);
   assert.equal(await ev("document.querySelector('#taskProgress').getAttribute('aria-valuenow')"),'0');
   assert.equal(await ev("document.querySelector('#bar').style.width"),'0%');
 }
 await ev("document.querySelector('.gv-nav [data-action=practice]').click()");
 await eventually("document.querySelector('[data-mode=practice]')",'practice mode after coordinated navigation');
 await ev("document.querySelector('[data-mode=practice]').click()");
 await eventually("Array.from(document.querySelectorAll('.choices > button')).find(x=>x.textContent.includes('36 Aufgaben'))",'legacy grammar choices after coordinated navigation');
 await ev("Array.from(document.querySelectorAll('.choices > button')).find(x=>x.textContent.includes('36 Aufgaben')).click()");
 await eventually("document.querySelector('h2 [data-spoken=Ich]')",'grammar gap word');
 assert.equal(await ev("document.querySelector('h2').textContent"),'Ich _____ Deutsch.');
 assert.equal(await ev("document.querySelector('[data-grammar-wordtips] [data-spoken=lerne]')===null"),true);
 await ev("document.querySelector('h2 [data-spoken=Ich]').click()");
 await eventually("document.querySelector('h2 .gv-word-tip .gv-tip-audio')",'known Ich audio in tip');
 await ev("document.querySelector('.choices > button:nth-child(2)').click()");
 await eventually("document.querySelector('[role=status] [data-spoken=lerne]')",'coordinated grammar result visible');
 assert.equal(await ev("document.querySelector('h2 .gv-word-tip')===null"),true);
 await ev("document.querySelector('[role=status] [data-spoken=lerne]').click()");
 await eventually("document.querySelector('[role=status] .gv-word-tip .gv-tip-audio')",'post-answer lerne audio in tip');
 await call('Page.navigate',{url:home+'#lernweg/lernweg-tag-21/d21-transfer-audio-quiz'});
 await eventually("document.body.textContent.includes('课程持续多久？')",'Chinese duration prompt on actual lesson');
 assert.equal(await ev("document.body.textContent.includes('Lesevariante: Lies den Text, statt ihn anzuhören.')"),true);
 assert.equal(await ev("document.querySelectorAll('audio').length"),0);
 assert.deepEqual(errors,[]);
 console.log('PASS Chromium 320px: direct grammar routes 0/152; word tips with audio before/after answer; day 21 neutral reading only.');
}finally{try{ws?.close();}catch{}child.kill();server.close();}
