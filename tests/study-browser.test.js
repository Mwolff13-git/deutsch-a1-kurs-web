import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]||'.'), prefix='/deutsch-a1-kurs-web/';
const browser=process.env.EDGE_PATH || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'chromium');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'), p=path.resolve(dir,decodeURIComponent(url.pathname.slice(prefix.length))||'index.html');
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
 await call('Page.navigate',{url:home+'#lernweg'});
 await eventually("document.querySelectorAll('.study-list li').length>20",'learning catalogue');
 assert.equal(await ev("document.documentElement.scrollWidth"),320);
 await ev("document.querySelector('.study-list a').click()");
 await eventually("document.querySelector('.study-word-button')?.textContent==='Wer'",'first learning card');
 await ev("document.querySelector('.study-word-button').click()");
 assert.equal(await ev("document.querySelector('.study-word-tip:not([hidden])').textContent.includes('谁')"),true);
 await ev("Array.from(document.querySelectorAll('button')).find(e=>e.textContent.startsWith('Gelernt')).click()");
 assert.equal(await ev("Object.values(JSON.parse(localStorage.getItem('deutsch-a1-web.study.v1'))).includes('learned')"),true);
 const data=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/katalog.json'),'utf8')).sets;
 let listening, ordinary;
 for(const s of data){
  const payload=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',s.file),'utf8'));
  ordinary??=s.area==='ueben'&&payload.entries.find(x=>x.type==='choice')?[s,payload.entries.find(x=>x.type==='choice')]:undefined;
  listening??=s.area==='lernweg'&&payload.entries.find(x=>x.type==='listen'&&x.options&&x.audio)?[s,payload.entries.find(x=>x.type==='listen'&&x.options&&x.audio)]:undefined;
  if(ordinary&&listening)break;
 }
 const move=async([s,e])=>{await ev('location.hash='+JSON.stringify('#'+s.area+'/'+s.id+'/'+e.id));await eventually("document.querySelector('.phrase')?.textContent.trim()==="+JSON.stringify(e.prompt),'open entry '+e.id);};
 await move(ordinary);
 const [_,choice]=ordinary;
 const wrong=choice.options.find((_,i)=>!choice.correct.includes(i)).text, right=choice.options[choice.correct[0]].text;
 const clickLabel=str=>ev('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.startsWith('+JSON.stringify(str)+')).click()');
 await clickLabel(wrong);assert.equal(await ev("document.querySelector('.feedback').textContent.includes('Noch nicht')"),true);
 await clickLabel(right);assert.equal(await ev("document.querySelector('.feedback').textContent.startsWith('Richtig')"),true);
 await move(listening);const [__,hear]=listening;
 const locked=()=>ev('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.startsWith('+JSON.stringify(hear.options[0].text)+')).disabled');
 assert.equal(await locked(),true);
 await clickLabel('Anhören');await eventually("!document.querySelector('audio').paused",'audio started');await clickLabel('Stopp');assert.equal(await locked(),true);
 await clickLabel('Anhören');await eventually("document.querySelector('audio').ended",'actual WAV ended',32000);
 assert.equal(await locked(),false);
 await clickLabel(hear.options[hear.correct[0]].text);
 assert.equal(await ev("document.querySelector('.feedback').textContent.startsWith('Richtig')"),true);

 const modelB=data.find(s=>s.id==='pruefungstraining-modell-b');
 const examB=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',modelB.file),'utf8'));
 const modelA=data.find(s=>s.id==='pruefungstraining-modell-a');
 const examA=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',modelA.file),'utf8'));
 const section=(exam,suffix)=>exam.entries.find(e=>e.id.endsWith(suffix));
 const stateOf=(s,e)=>ev('JSON.parse(localStorage.getItem("deutsch-a1-web.study.v1"))['+JSON.stringify(s.id+'/'+e.id)+']??null');
 const modelBWriting=section(examB,'-schreiben');
 await move([modelB,modelBWriting]);
 assert.equal(await ev("document.querySelectorAll('.study-writing-goals li').length"),3);
 assert.equal(await ev("document.querySelector('.study-writing-goals').textContent.includes('询问家庭作业')"),true);
 assert.equal(await ev('document.body.textContent.includes('+JSON.stringify(modelBWriting.solution.split('\n')[0])+')'),false);
 await clickLabel('Selbst prüfen');
 assert.equal(await stateOf(modelB,modelBWriting),null);
 await ev("document.querySelector('.study-writing textarea').value='Am Montag kann ich leider nicht kommen.'");
 await clickLabel('Selbst prüfen');
 assert.equal(await stateOf(modelB,modelBWriting),'reviewed');
 assert.equal(await ev('document.body.textContent.includes('+JSON.stringify(modelBWriting.solution.split('\n')[0])+')'),true);
 const modelAForm=section(examA,'-formular');
 await move([modelA,modelAForm]);
 assert.equal(await ev("document.querySelectorAll('.study-writing input').length"),5);
 await clickLabel('Prüfen');
 assert.equal(await stateOf(modelA,modelAForm),null);
 assert.equal(await ev("document.querySelectorAll('.study-writing [aria-invalid=true]').length"),5);
 const fillWriting=values=>ev('Array.from(document.querySelectorAll(".study-writing input")).forEach((x,i)=>x.value='+JSON.stringify(values)+'[i])');
 await fillWriting(['Orlov','Bremen','14. März 1988','2','pavel@example.org']);
 await clickLabel('Prüfen');assert.equal(await stateOf(modelA,modelAForm),'attempted');
 assert.equal(await ev("document.querySelectorAll('.study-writing [aria-invalid=true]').length"),1);
 await fillWriting(['ORLOV',' Bremen ','14. März 1988','drei','pavel@example.org']);
 await clickLabel('Prüfen');assert.equal(await stateOf(modelA,modelAForm),'correct');
 const lesson=data.find(s=>s.id==='a1-m01-l03');
 const lessonData=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',lesson.file),'utf8'));
 const legacy=lessonData.entries.find(e=>e.id==='m01-l03-write');
 await move([lesson,legacy]);
 assert.equal(await ev("document.querySelectorAll('.study-writing input').length"),4);
 await fillWriting(['Nila','Roth','Uferweg 8','Kiel']);
 await clickLabel('Prüfen');assert.equal(await stateOf(lesson,legacy),'correct');
 const source=data.find(s=>s.id==='goethe-a1-schreiben-alltag');
 const sourceData=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',source.file),'utf8'));
 assert.equal(source.count,4);
 const newForm=sourceData.entries.find(e=>e.type==='form');
 await move([source,newForm]);
 await fillWriting(['Samira','Yilmaz','A1-07','A1 09','samira.yilmaz@example.org']);
 await clickLabel('Prüfen');assert.equal(await stateOf(source,newForm),'correct');
 console.log('PASS Edge 320px: upfront bilingual goals, hidden model until nonempty submission, field-level forms with existing and new data.');

 const readingSet=data.find(s=>s.id==='goethe-a1-lesen-alltag');
 assert.equal(readingSet.track,'lesen');
 const reading=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',readingSet.file),'utf8'));
 assert.equal(reading.entries.length,8);
 for(const readingItem of reading.entries){
   await move([readingSet,readingItem]);
   assert.equal(await ev("document.querySelector('.study-option-feedback')===null"),true);
   assert.equal(await ev('document.body.innerText.includes('+JSON.stringify(readingItem.feedback.de)+')'),false);
   const idx=1-readingItem.correct[0];
   await clickLabel(readingItem.options[idx].text);
   assert.equal(await ev("document.querySelector('.feedback').textContent.includes('Noch nicht')"),true);
   assert.equal(await ev('document.querySelector(".study-option-feedback").textContent.includes('+JSON.stringify(readingItem.options[idx].feedback.zh)+')'),true);
   assert.equal(await stateOf(readingSet,readingItem),'attempted');
   await clickLabel(readingItem.options[readingItem.correct[0]].text);
   assert.equal(await ev('document.querySelector(".study-option-feedback").textContent.includes('+JSON.stringify(readingItem.feedback.de)+')'),true);
   assert.equal(await stateOf(readingSet,readingItem),'correct');
 }
 const original=data.find(s=>s.id==='lernweg-tag-01');
 const existing=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',original.file),'utf8')).entries.find(x=>x.id==='d01-q2-transfer');
 await move([original,existing]);
 await clickLabel('Ich wohne in Bonn.');
 assert.match(await ev("document.querySelector('.study-option-feedback').textContent"),/Wohnort/);
 assert.equal(await ev("document.querySelector('.study-option-feedback').textContent.includes('Ali')"),false);
 console.log('PASS Edge 320px: eight reading cases, no answer before selection, shuffled-option-specific feedback and both locales.');
 await ev("location.hash='#ueben'");
 await eventually("document.querySelectorAll('.study-list li').length>20",'exercise catalogue');
 assert.equal(await ev('window.mediaRequests'),0);assert.deepEqual(errors,[]);
 console.log('PASS Edge 320px: catalogue/routing, inline ZH/IPA, persisted progress, wrong/correct options, real WAV stop/complete gating; no microphone or JS errors.');
}finally{try{ws?.close();}catch{}child.kill();server.close();}
