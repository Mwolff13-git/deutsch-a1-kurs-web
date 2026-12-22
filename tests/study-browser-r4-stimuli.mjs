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
 const folder=path.join(dir,'inhalte/lernen/sets');
 const files=(await fs.readdir(folder)).filter(file=>file.startsWith('extra-')&&/(?:addressCheck|postcard-gap|shared-appointment|hotel-nights|postcard-time|course-packing|postal-destination|repair-status|shared-interests|apartment-rent|cinema|exchange|floor-path|parcel-pickup|room-position|shift|route)\.json$/.test(file));
 assert.equal(files.length,17);
 await call('Page.navigate',{url:home+'#ueben'});
 let total=0, bilingual=0;
 for(const file of files){
  const set=JSON.parse(await fs.readFile(path.join(folder,file),'utf8'));
  for(const e of set.entries){
    const q=JSON.stringify(e.id);
    await ev('location.hash='+JSON.stringify('#ueben/'+set.id+'/'+e.id));
    const found=await eventually(`(() => {const view=document.querySelector('[data-course-entry]');if(view?.dataset.courseEntry!==${q})return null; const p=view.querySelector('p.study-answer:not(.phrase):not(.hint)'); if(!p)return null;return {de:p.firstChild.textContent,zh:p.querySelector('span[lang=zh-Hans]')?.textContent||'', state:view.querySelectorAll('article .feedback, article .study-option-feedback, article [data-choice-result]').length};})()`,'open '+e.id);
    assert.equal(found.de,e.passage,e.id);
    assert.equal(found.zh,e.passageZh||'',e.id);
    assert.equal(found.state,0,e.id);
    assert.equal(await ev('document.documentElement.scrollWidth'),320,e.id);
    assert.equal(await ev("document.querySelectorAll('[data-course-entry] article .controls button:not([disabled])').length"),e.options.length,e.id);
    for(const i of [e.options.findIndex((_,i)=>!e.correct.includes(i)),e.correct[0]]){
      await ev(`[...document.querySelectorAll('[data-course-entry] article .controls button')].find(b=>b.firstChild.textContent===${JSON.stringify(e.options[i].text)}).click()`);
      assert.equal(await ev("document.querySelector('[data-course-entry] article .feedback').dataset.correct"),String(e.correct.includes(i)),e.id);
    }
    total++; bilingual+=Number(!!found.zh);
  }
 }
 assert.equal(total,50);
 assert.equal(bilingual,47);
 assert.equal(await ev('window.mediaRequests'),0);
 assert.deepEqual(errors,[]);
 console.log('PASS Chromium 320px: 50/50 changed routes have visible expected comparison materials, 47 bilingual; initial scoring hidden, wrong/right click contracts preserved, no overflow or JS errors.');
}finally{try{ws?.close();}catch{}child.kill();server.close();}
