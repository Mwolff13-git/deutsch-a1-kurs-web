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
 await call('Runtime.enable');await call('Page.enable');
 await call('Network.enable');
 const network=[];
 ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.method==='Network.requestWillBeSent')network.push(m.params.request.url);});
 const exactRoot='https://mwolff13-git.github.io/deutsch-a1-web/medien/';
 const wav=await fs.readFile(process.env.CLOCK_WAV),mp3=await fs.readFile(process.env.CLOCK_MP3);
 const {createHash}=await import('node:crypto');
 assert.equal(createHash('sha256').update(wav).digest('hex'),'3fd2c287abee22a82abf4cf38675c35519f3e7a9cbf2bd41aabba3f455f24705');
 assert.equal(createHash('sha256').update(mp3).digest('hex'),'778beb253b6d7163c06b85041f8d0fc596ee4c977439d885c4e5318d3a981417');
 await call('Fetch.enable',{patterns:[{urlPattern:exactRoot+'*'}]});
 const served=[];
 ws.addEventListener('message',async ev=>{
   const m=JSON.parse(ev.data);if(m.method!=='Fetch.requestPaused')return;
   const {requestId,request}=m.params;
   const d=request.url===exactRoot+'uhr/volle-stunden.wav'?wav:request.url===exactRoot+'freie-uhr/clock-0488.mp3'?mp3:null;
   if(!d){await call('Fetch.failRequest',{requestId,errorReason:'Failed'});return;}
   served.push(request.url);
   await call('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:d===wav?'audio/wav':'audio/mpeg'},{name:'Content-Length',value:String(d.length)}],body:d.toString('base64')});
 });
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`window.capturedAudio=[];
 const real=document.createElement.bind(document);
 document.createElement=function(tag,...args){const elem=real(tag,...args);if(tag==='audio')capturedAudio.push(elem);return elem;};`});
 const select=async (selector,value)=>ev(`(()=>{let el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change'));return true;})()`);
 for(const width of [320,390]){
   await call('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:2,mobile:true});
   await call('Page.navigate',{url:home+'#start'});
   await eventually("document.querySelector('[data-module-accent=uhrzeit]')",'clock home tile');
   assert.equal(await ev("document.querySelector('[data-module-accent=uhrzeit]').getAttribute('href')"),'./uhr/');
   assert.equal(await ev("document.querySelector('[data-module-accent=zahlen]').getAttribute('href')"),'#modul/zahlen');
   await ev("document.querySelector('[data-module-accent=zahlen]').click()");
   await eventually("document.querySelectorAll('.course-module-view details').length===5",'five number groups');
   assert.equal(await ev("document.querySelectorAll('.course-module-view details a').length"),65);
   await ev("location.hash='#start'");
   await eventually("document.querySelector('[data-module-accent=uhrzeit]')",'return from numbers');
   await ev("document.querySelector('[data-module-accent=uhrzeit]').click()");
   await eventually("document.querySelectorAll('.clock-packages button').length===14",'native clock lessons');
   assert.equal(await ev("document.querySelectorAll('[data-course-nav] a').length"),4);
   await ev("document.querySelector('[data-mode=free]').click()");
   await eventually("document.querySelectorAll('.free-clock-field select').length===2",'free clock controls');
   await select('.free-clock-field:first-child select','8');await select('.free-clock-field:nth-child(2) select','8');
   await eventually("document.querySelector('.dial-readout time').textContent==='08:08' && document.querySelectorAll('.free-voice-button').length===3",'08:08 expressions populated');
   assert.equal(await ev("document.documentElement.scrollWidth <= innerWidth"),true,'no horizontal overflow');
   const rect=await ev("(()=>{const face=document.querySelector('.free-clock-face');face.scrollIntoView({block:'center'});const r=face.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width};})()");
   const x=rect.x+rect.w*.34,y=rect.y;
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await eventually("document.querySelector('.dial-readout time').textContent==='08:15'",'direct dial tap moves minute hand');
   await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
   await call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:rect.x,y:rect.y+rect.w*.34,id:1}]});
   await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await eventually("document.querySelector('.dial-readout time').textContent==='08:30'",'direct dial drag moves minute hand');
   await select('.free-clock-field:nth-child(2) select','8');
   await eventually("document.querySelectorAll('.free-voice-button').length===3",'restore 08:08');
   await ev("document.querySelector('.free-voice-button').click()");
   await eventually("capturedAudio.some(a=>!a.paused && a.src.endsWith('clock-0488.mp3'))",'exact free-clock audio begins');
   await eventually("capturedAudio.some(a=>a.currentTime>0 && a.src.endsWith('clock-0488.mp3'))",'actual MP3 decoding',10000);
   assert.ok(served.includes(exactRoot+'freie-uhr/clock-0488.mp3'));
   await select('.free-clock-field:first-child select','0');await select('.free-clock-field:nth-child(2) select','0');
   assert.match(await ev("document.querySelector('.free-expression-list').textContent"),/vierundzwanzig Uhr/);
   await ev("document.querySelector('[data-mode=practice]').click()");
   await eventually("document.querySelector('[data-practice-mode=quiz]')",'practice options');
   await ev("document.querySelector('[data-practice-mode=quiz]').click()");
   await eventually("document.querySelectorAll('.choices button').length===3",'quiz options');
   assert.equal(await ev("[...document.querySelectorAll('.choices button')].every(b=>b.disabled)"),true);
   await ev("document.querySelector('.controls .primary').click()");
   await eventually("[...document.querySelectorAll('.choices button')].every(b=>!b.disabled)",'real clip completed unlock',12000);
   await ev("[...document.querySelectorAll('.choices button')].find(x=>x.textContent==='08:00').click()");
   await eventually("document.querySelector('.feedback[data-correct=true]:not([hidden])')",'feedback');
   assert.ok(await ev("JSON.parse(localStorage.getItem('a1-kurs:uhr:deutsch-a1-web.clock.v1')).lessons['uhr-volle-stunden'].correct>=1"));
   assert.equal(await ev("localStorage.getItem('deutsch-a1-web.clock.v1')"),null);
   await ev("document.querySelector('[data-mode=learn]').click();document.querySelector('.controls .primary').click()");
   await eventually("capturedAudio.some(a=>!a.paused)",'detached normal audio starts');
   await ev("localStorage.setItem('de-a1.exam-attempts.v1','damaged');dispatchEvent(new StorageEvent('storage',{key:'de-a1.exam-attempts.v1'}))");
   await eventually("document.body.hasAttribute('data-exam-blocked') && capturedAudio.every(a=>a.paused)",'exam blocks detached audio');
   const mark=network.length;
   await call('Page.navigate',{url:home+'uhr/'});
   await eventually("document.body.hasAttribute('data-exam-blocked') && !document.querySelector('[data-exam-shield]').hidden",'guarded direct route');
   await wait(750);
   assert.equal(network.slice(mark).some(url=>url.endsWith('/uhr/inhalte/module.json')||url.endsWith('/uhr/medien/manifest.json')),false);
   await ev("localStorage.removeItem('de-a1.exam-attempts.v1')");
   await call('Page.navigate',{url:home});
   console.log('PASS Chromium '+width+'px: two native tiles, 65 real number links, 14 clock lessons, exact local media bytes delivered to canonical request, 08:08 and midnight, quiz gating, integrated storage, exam shield.');
 }
 assert.deepEqual(errors,[]);
}finally{try{ws?.close();}catch{}child.kill();server.close();}
