import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
// Run on the generated private candidate: EDGE_PATH=... node tests/study-browser-a14a-traffic-sequence.mjs .
// Real Chromium, isolated origin/profile; uses actual authored audio, no user data.
const width=Number(process.env.QA_WIDTH||390);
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
 const call=(method,params={})=>new Promise((r,j)=>{
   const id=++next;
   const timer=setTimeout(()=>{pending.delete(id);j(Error('CDP timeout: '+method));},15000);
   pending.set(id,[value=>{clearTimeout(timer);r(value);},error=>{clearTimeout(timer);j(error);}]);
   ws.send(JSON.stringify({id,method,params}));
 });
 const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 async function eventually(exp,msg,ms=8500){const until=Date.now()+ms;while(Date.now()<until){try{const r=await ev(exp);if(r)return r;}catch{}await wait(110);}throw Error(msg);}
 await call('Runtime.enable');await call('Page.enable');await call('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:2,mobile:true});
 await call('Page.addScriptToEvaluateOnNewDocument',{source:`window.mediaRequests=0;try{if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{window.mediaRequests++;return Promise.reject(Error('microphone forbidden'));};}catch{};`});


 const skill='verkehrshinweise-weitergeben';
 const sequence='?folge='+skill;
 const pilot='#lernweg/pilot-zug/';
 const q=JSON.stringify, $=s=>'document.querySelector('+q(s)+')';
 const visible=s=>'Boolean('+$(s)+'?.getClientRects().length)';
 const all=s=>'Array.from(document.querySelectorAll('+q(s)+'))';
 const nextSel='[data-traffic-sequence-next]';
 const countPrimary=()=>ev(all('#inhalt .pilot-primary,#inhalt '+nextSel+',#inhalt [data-study-ordinary-actions] .primary')+'.filter(x=>x.getClientRects().length).length');
 const open=async route=>{
   const result=await call('Page.navigate',{url:home+route});
   assert.ok(!result.errorText,result.errorText);
 };
 const openPilot=async (id,withSequence=false)=>{
   await open((withSequence?sequence:'')+pilot+id);
   await eventually($('[data-pilot-step="'+id+'"]')+'!==null','pilot mounted: '+id);
 };
 const choose=async value=>{
   const option=all('article.panel > .controls button')+'.find(x=>x.textContent.startsWith('+q(value)+'))';
   await eventually(option+'&&!'+option+'.disabled','choice ready: '+value);
   await ev('void '+option+'.click()');
 };
 const click=async (selector,msg=selector)=>{
   await eventually(visible(selector),msg);
   await ev('void '+$(selector)+'.click()');
 };
 const href=async selector=>ev($(selector)+'.getAttribute("href")');
 const assertSequenceAddress=(value,hash)=>{
   const u=new URL(value,home);
   assert.equal(u.searchParams.get('folge'),skill);
   assert.equal(u.searchParams.get('netz-ursprung'),'pilot');
   assert.equal(u.hash,hash);
 };
 const readRecords=()=>ev(`(async()=>{
   const {createLearningProgress}=await import(${q(home+'modules/study/learning-progress-v2.js')});
   const s=createLearningProgress().snapshot();
   return {records:[...s.records], sequences:s.sequences};
 })()`);

 // A bare requested parameter cannot change the ordinary pilot or create activity.
 await openPilot('abfahrt-lesen',true);
 assert.equal(await ev('location.search'),'');
 assert.equal(await countPrimary(),1);
 assert.equal(await href('.pilot-actions .pilot-primary'),pilot+'gleis');
 await choose('09:40');
 const prior=await readRecords();
 assert.equal(prior.records.length,1);
 assert.equal(prior.sequences.length,0);
 assert.equal(await ev(visible('.study-traffic-help')),false);
 // The real free continuation reaches the original glossary (including learning action).
 await click('.pilot-actions .pilot-primary');
 await eventually($('[data-pilot-step="gleis"]')+'!==null','free next remains the original pilot glossary');
 assert.ok(await ev(all('article.panel button')+'.some(x=>x.textContent.startsWith("Gelernt"))'));
 // The free announcement must still continue to Mei without scoring/finishing the traffic sequence.
 await openPilot('gleiswechsel-hoeren');
 assert.equal(await href('.pilot-actions .pilot-primary'),pilot+'nachricht-schreiben');

 // Start the real sequence from its capability page. No fabricated localStorage activity.
 await open('faehigkeiten-baum.html?netz-v4=pilot#faehigkeiten/'+skill);
 const start=all('.capability-detail button')+'.find(x=>x.textContent.startsWith("Übungsfolge starten"))';
 await eventually(start+'?.getClientRects().length','actual start action');
 await ev('void '+start+'.click()');
 await eventually('location.hash.endsWith("/folge")','sequence activated');
 await click('[data-target-id="zug-abfahrt-lesen"] a[href*="folge="]');
 await eventually($('[data-pilot-step="abfahrt-lesen"]')+'!==null','active Bonn route');
 assertSequenceAddress(await ev('location.href'),pilot+'abfahrt-lesen');
 const explicitReturn=all('.study-toolbar a')+'.find(x=>x.textContent.startsWith("Zum Lernnetz zurück"))';
 const returnURL=new URL(await ev(explicitReturn+'.href'),home);
 assert.equal(returnURL.searchParams.get('netz-v4'),'pilot');
 // A genuine capability origin returns to this exact sequence tab, not a map-frame restore.
 assert.equal(returnURL.searchParams.get('netz-zurueck'),null);
 assert.equal(returnURL.hash,'#faehigkeiten/'+skill+'/folge');
 assert.equal(await countPrimary(),0,'prior result is not earned in this sequence');
 assert.match(await ev($('.study-sequence-position')+'.textContent'),/^Schritt 1 von 3/);
 assert.ok(await ev(visible('.pilot-position')));
 assert.ok(await ev('!'+$('.pilot-position')+'.open'));
 const started=await readRecords();
 assert.equal(started.sequences.length,1);
 assert.ok(started.sequences[0].startedAt>prior.records[0][1].at);

 // Help before answering is inline, not a new activity; closing returns focus and route.
 const helpOpen='.study-traffic-help > button';
 const helpPanel='#study-traffic-vocabulary';
 const helpBack=helpPanel+' > button';
 await click(helpOpen);
 await eventually($(helpPanel)+'?.textContent.includes("ɡlaɪ̯s")','actual R11 canonical glossary loaded');
 assert.match(await ev($(helpPanel)+' .textContent'),/das Gleis/);
 assert.equal(await ev('document.activeElement.tagName'),'H3');
 assert.deepEqual(await readRecords(),started);
 await click(helpBack);
 assert.ok(await ev('document.activeElement==='+$(helpOpen)));
 assert.equal(await ev(visible(helpPanel)),false);

 // A wrong answer cannot advance. Then a right answer reveals exactly one highlighted link.
 await choose('09:35');
 assert.equal(await countPrimary(),0);
 await choose('09:40');
 await eventually(visible(nextSel),'one continuation after actual correct answer');
 assert.equal(await countPrimary(),1);
 assert.match(await ev($(nextSel)+'.textContent'),/^Weiter zur Durchsage/);
 assertSequenceAddress(await href(nextSel),pilot+'gleiswechsel-hoeren');
 assert.ok(await ev(all('article.panel > .controls button')+'.some(x=>x.dataset.choiceResult==="correct")'));
 const answered=await readRecords();
 assert.equal(answered.records.length,1,'catalogue alias and pilot share the canonical result');
 assert.equal(answered.records[0][0],prior.records[0][0]);
 const position=await ev('location.href');
 await click(helpOpen);
 await eventually(visible(helpPanel),'R11 opens after answer');
 await click(helpBack);
 assert.equal(await ev('location.href'),position);
 assert.deepEqual(await readRecords(),answered);
 assert.ok(await ev(all('article.panel > .controls button')+'.some(x=>x.dataset.choiceResult==="correct")'));
 assert.equal(await countPrimary(),1);
 await click(nextSel);
 await eventually($('[data-pilot-step="gleiswechsel-hoeren"]')+'!==null','highlighted next actually opens W19');
 assertSequenceAddress(await ev('location.href'),pilot+'gleiswechsel-hoeren');
 assert.deepEqual(await readRecords(),answered,'navigation alone publishes no result');
 assert.equal(await countPrimary(),0);

 // The actual authored track must finish normally to unlock the task.
 const normal='.study-audio .controls > button:first-child';
 await eventually(visible(normal)+'&&!'+$(normal)+'.disabled','normal audio loaded');
 await click(normal);
 await eventually($('.study-audio audio')+'?.ended','authored audio finished normally',45000);
 await choose('Von Gleis sieben.');
 assert.equal(await countPrimary(),1);
 assert.match(await ev($(nextSel)+'.textContent'),/^Nachricht schreiben/);
 assertSequenceAddress(await href(nextSel),'#ueben/goethe-a1-schreiben-alltag/r1-reparatur-verspaetung');
 const heard=await readRecords();
 assert.equal(heard.records.length,2);
 await click(nextSel);
 await eventually($('[data-course-entry="r1-reparatur-verspaetung"]')+'!==null','highlighted next actually opens W20');
 assertSequenceAddress(await ev('location.href'),'#ueben/goethe-a1-schreiben-alltag/r1-reparatur-verspaetung');
 assert.match(await ev($('.study-traffic-transfer')+'.textContent'),/Jetzt fährst du mit dem Bus/);
 assert.equal(await countPrimary(),0);
 assert.deepEqual(await readRecords(),heard);
 await ev($('.study-writing textarea')+'.value="Guten Tag! Mein Bus hat Verspätung. Kann ich später kommen?"');
 await click('.study-writing button');
 assert.equal(await countPrimary(),0,'self-check comparison alone is not a confirmed review');
 const confirm=all('#inhalt button')+'.find(x=>x.textContent.startsWith("Vergleich bestätigen"))';
 await eventually(confirm+'?.getClientRects().length','comparison confirmation available');
 await ev('void '+confirm+'.click()');
 await eventually(visible(nextSel),'primary completion after explicit confirmation');
 assert.equal(await countPrimary(),1);
 assert.match(await ev($(nextSel)+'.textContent'),/^Übungsfolge abschließen/);
 assert.equal((await readRecords()).records.length,3,'R11 and optional traffic message were not required');
 await click(nextSel);
 await eventually('location.hash.endsWith("/abschluss")&&'+$('.capability-detail')+'!==null','actual completion page');
 assert.equal((await readRecords()).sequences.length,0,'existing engine finishes only this sequence');
 assert.equal((await readRecords()).records.length,3);
 assert.equal(await ev('new URL(location.href).searchParams.get("netz-v4")'),'pilot');
 assert.equal(await ev('new URL(location.href).searchParams.has("netz-zurueck")'),false,'Completion must not steal focus back to map');
 const returnFromConclusion=all('.capability-detail a')+'.find(x=>x.textContent.startsWith("Zur Ausgangskarte"))';
 await eventually(returnFromConclusion+'?.getClientRects().length','original map route is visible');
 await ev('void '+returnFromConclusion+'.click()');
 await eventually('!location.hash&&new URL(location.href).searchParams.get("netz-v4")==="pilot"&&new URL(location.href).searchParams.get("netz-zurueck")==="1"','return to the original map scope');
 assert.deepEqual(errors,[]);
 console.log('PASS A14a Chromium '+width+'px: free pilot, validated sequence, R11 before/after with no progress, old and wrong results, exact W19 audio and W20 confirmation, one highlighted action, sequence completion.');
} finally {
 ws?.close();child.kill();server.closeAllConnections();server.close();
 await fs.rm(temp,{recursive:true,force:true}).catch(()=>{});
}
