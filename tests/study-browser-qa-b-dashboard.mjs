import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const width=Number(process.env.QA_WIDTH||320);
const dir=path.resolve(process.argv[2]||'.'), prefix='/deutsch-a1-kurs-web/';
const browser=process.env.EDGE_PATH || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'chromium');
const mime={'.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4'};
let holdAudio=false,holdMenu=true,closedAudio=0;
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'), rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const p=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!url.pathname.startsWith(prefix)||!p.startsWith(dir+path.sep))return res.writeHead(404).end();
  if(holdMenu&&url.pathname.endsWith('/kursmenue.json'))return;
  if(holdAudio&&url.pathname.endsWith('.wav')){res.on('close',()=>closedAudio++);return;}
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
const child=spawn(browser,['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--autoplay-policy=no-user-gesture-required','--remote-debugging-port=0','--user-data-dir='+temp,'about:blank'],{windowsHide:true,stdio:'ignore'});
let launchError;child.on('error',e=>{launchError=e});
let ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+prefix;
 let endpoint, target;
 for(let i=0;i<300&&!target;i++){if(launchError)throw launchError;try{const raw=await fs.readFile(path.join(temp,'DevToolsActivePort'),'utf8'); endpoint='http://127.0.0.1:'+raw.split('\n')[0];const t=await fetch(endpoint+'/json/list');target=(await t.json()).find(x=>x.type==='page');}catch{}if(!target)await wait(100);}
 assert.ok(target,'Edge target');
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
 let next=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',ev=>{const m=JSON.parse(ev.data);if(m.id&&pending.has(m.id)){const [resolve,reject]=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(JSON.stringify(m.error))):resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
 const call=(method,params={})=>new Promise((r,j)=>{const id=++next;pending.set(id,[r,j]);ws.send(JSON.stringify({id,method,params}));});
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 async function eventually(exp,msg,ms=8500){const until=Date.now()+ms;while(Date.now()<until){try{const r=await ev(exp);if(r)return r;}catch{}await wait(110);}throw Error(msg);}
 await call('Runtime.enable');await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:2,mobile:true});
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`window.mediaRequests=0;try{if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.mediaRequests++;return Promise.reject(Error('microphone forbidden'));};}catch{};`});


 await call('Page.navigate',{url:home+'#start'});
 await eventually("document.querySelector('#inhalt').textContent.includes('Übersicht lädt')",'menu loading');
 await ev("location.hash='#ueben'");
 await eventually("document.querySelector('#inhalt').textContent.includes('Übungsbereiche laden')||!!document.querySelector('[data-practice-catalog]')||document.querySelector('#inhalt').textContent.includes('Gezielt üben')",'unrelated route while loading');
 await ev("location.hash='#fortschritt'");
 await eventually("document.querySelector('#inhalt').textContent.includes('Übersicht lädt')",'fresh loading under progress nav');
 await eventually("Array.from(document.querySelectorAll('#inhalt button')).some(b=>b.textContent.includes('Übersicht erneut laden'))",'bounded menu deadline');
 holdMenu=false;
 await ev("Array.from(document.querySelectorAll('#inhalt button')).find(b=>b.textContent.includes('Übersicht erneut laden')).click()");
 await eventually("!!document.querySelector('.course-progress-line progress')",'menu retry');
 const first='lernweg-tag-01/'+JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets/lernweg-tag-01.json'),'utf8')).entries[0].id;
 const before=await ev("document.querySelector('.course-progress-line progress').value");
 const createdPeer=await call('Target.createTarget',{url:home+'#start'});
 let peerTarget;for(let i=0;i<50&&!peerTarget;i++){const targets=await (await fetch(endpoint+'/json/list')).json();peerTarget=targets.find(x=>x.id===createdPeer.targetId&&x.url.includes('#start'));if(!peerTarget)await wait(100);}
 assert.ok(peerTarget,'second tab');
 const peer=new WebSocket(peerTarget.webSocketDebuggerUrl);
 await new Promise((r,j)=>{peer.addEventListener('open',r,{once:true});peer.addEventListener('error',j,{once:true});});
 const peerEval=expression=>new Promise((resolve,reject)=>{
   const id=1;peer.onmessage=ev=>{const m=JSON.parse(ev.data);if(m.id===id)m.error||m.result?.exceptionDetails?reject(Error(JSON.stringify(m))):resolve(m.result?.result?.value);};peer.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));
 });
 await peerEval(`(async()=>{const p=(await import(location.origin+'/deutsch-a1-kurs-web/modules/study/learning-progress-v2.js')).createLearningProgress();return p.record(${JSON.stringify(first)},'learned').ok})()`);
 await eventually("document.querySelector('.course-progress-line progress').value==="+(before+1),'actual cross-tab refresh');
 peer.close();
 await call('Target.closeTarget',{targetId:createdPeer.targetId});
 await call('Target.activateTarget',{targetId:target.id});
 await eventually("!document.hidden",'original tab visible after peer closes');
 await ev("location.hash='#modul/zahlen'");
 await eventually("!!document.querySelector('.course-module-view input')",'number search');
 assert.equal(await ev("document.querySelectorAll('.course-module-view details').length"),5);
 assert.equal(await ev("document.querySelectorAll('.course-module-view details[open]').length"),0);
 await ev("document.querySelector('.course-module-view input').value='价格';document.querySelector('.course-module-view input').dispatchEvent(new Event('input'))");
 assert.ok(await ev("Array.from(document.querySelectorAll('.course-module-view details[open]')).length>0"));
 await ev("document.querySelector('.course-module-view input').value='';document.querySelector('.course-module-view input').dispatchEvent(new Event('input'));document.querySelector('.course-module-view summary').click()");
 await ev("document.querySelector('.course-module-view details a').click()");
 await eventually("document.querySelector('[data-course-entry]')?.dataset.courseEntry==='d02-m01-l03-listen-frage'",'numbers first');
 for(const expected of ['d02-m01-l03-listen-wort1','d02-m01-l03-listen-quiz','d03-m02-l01-read-wort2']){
  await ev("Array.from(document.querySelectorAll('.study-area > .controls button')).find(b=>b.textContent.startsWith('Weiter')).click()");
  await eventually("document.querySelector('[data-course-entry]')?.dataset.courseEntry==="+JSON.stringify(expected),'cross-set numeric next '+expected);
 }
 const seq=await ev(`(async()=>{
   const p=(await import(location.origin+'/deutsch-a1-kurs-web/modules/study/learning-progress-v2.js')).createLearningProgress();
   const a=(await import(location.origin+'/deutsch-a1-kurs-web/modules/study/learning-capabilities-v1.js')).learningCapabilities.find(a=>a.id==='namen-und-nummern');
   const nodes=(await import(location.origin+'/deutsch-a1-kurs-web/modules/study/learning-sequence-navigation.js'));
   const ids=a.steps.map(s=>s.targetId);
   if(!p.startSequence(a.id,ids).ok)throw Error('sequence start');
   const catalogue=new Map((await (await fetch(location.origin+'/deutsch-a1-kurs-web/inhalte/lernen/katalog.json')).json()).sets.map(s=>[s.id,s]));
   return nodes.sequenceTaskHref(nodes.capabilityTarget(ids[0],null,catalogue),a.id);
 })()`);
 assert.match(seq,/folge=namen-und-nummern#/);
 await ev("history.pushState(null,'',"+JSON.stringify(seq)+");dispatchEvent(new HashChangeEvent('hashchange'))");
 await eventually("location.search.includes('folge=namen-und-nummern')&&document.querySelector('#inhalt').textContent.includes('Zurück zur Übungsfolge')",'genuine sequence deep link intact');
 await ev("location.hash='#modul/wortschatz'");
 await eventually("document.querySelector('.course-module-view input')&&location.search===''",'stale sequence removed from explicit module');
 await ev("location.hash='#ueben/not-a-real-set/some-task'");
 await eventually("document.querySelector('#inhalt').textContent.includes('Thema nicht gefunden')",'invalid topic not ordinary directory');
 holdAudio=true;
 await ev("location.hash='#lernweg/lernweg-tag-01/d01-q1'");
 await eventually("document.querySelector('.study-audio button')?.disabled",'audio pending');
 await eventually("!document.querySelector('.study-audio button').disabled&&document.querySelector('.study-audio [role=status]').textContent.includes('nicht geladen')",'ordinary audio deadline',12000);
 await ev("document.querySelector('.study-audio button').click()");
 await eventually("document.querySelector('.study-audio button').disabled",'retry pending');
 const closedBefore=closedAudio;
 await wait(300);
 await ev("Array.from(document.querySelectorAll('.study-audio button')).find(b=>b.textContent.startsWith('Stopp')).click()");
 await eventually("!document.querySelector('.study-audio button').disabled",'Stop makes retry available');
 holdAudio=false;
 await ev("document.querySelector('.study-audio button').click()");
 await eventually("!document.querySelector('.study-audio button').disabled",'audio retry loaded');
 await ev("document.querySelector('.study-audio button').click()");
 await eventually("document.querySelector('.study-audio audio')&&!document.querySelector('.study-audio audio').paused",'actual audio playback');
 await eventually("document.querySelector('.study-audio audio')?.ended",'actual verified playback ended',30000);
 assert.ok(await ev("Array.from(document.querySelectorAll('.study-audio [role=status]')).some(p=>p.textContent.includes('Audio beendet'))"));
 assert.ok(closedAudio>closedBefore,'Stop canceled actual request');
 assert.ok(await ev("Array.from(document.querySelectorAll('article.panel > .controls button')).every(button=>!button.disabled)"),'normal clip unlocked choices');assert.deepEqual(errors,[]);
 console.log('PASS QA B Chromium '+width+'px: bounded menu retry, 2-tab progress, scoped numeric route, stale sequence, invalid topic, actual stopped/retried audio.');
} finally {ws?.close();child.kill();server.closeAllConnections();server.close();await fs.rm(temp,{recursive:true,force:true}).catch(()=>{});}
