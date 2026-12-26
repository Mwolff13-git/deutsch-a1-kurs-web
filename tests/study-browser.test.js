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
 const progressModule=JSON.stringify(home+'modules/study/learning-progress-v2.js');
 const progressRecords='(await import('+progressModule+')).createLearningProgress().snapshot().records';
 assert.equal(await ev('(async()=>[...('+progressRecords+').values()].some(record=>record.result==="learned"))()'),true);
 const data=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/katalog.json'),'utf8')).sets;
 let listening, ordinary;
 for(const s of data){
  const payload=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',s.file),'utf8'));
  ordinary??=s.area==='ueben'&&payload.entries.find(x=>x.type==='choice')?[s,payload.entries.find(x=>x.type==='choice')]:undefined;
  listening??=s.area==='lernweg'&&payload.entries.find(x=>x.type==='listen'&&x.options&&x.audio)?[s,payload.entries.find(x=>x.type==='listen'&&x.options&&x.audio)]:undefined;
  if(ordinary&&listening)break;
 }
 const move=async([s,e])=>{await ev('location.hash='+JSON.stringify('#'+s.area+'/'+s.id+'/'+e.id));await eventually("(()=>{const prompt=document.querySelector('.phrase')?.cloneNode(true);if(!prompt)return '';prompt.querySelectorAll('.study-word-tip').forEach(tip=>tip.remove());return prompt.textContent.trim();})()==="+JSON.stringify(e.prompt),'open entry '+e.id);};
 // Regular tasks keep optional Chinese directions collapsed and free of solutions.
 const readFinder=async(setId,entryId)=>{
   const set=data.find(s=>s.id===setId);
   const payload=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',set.file),'utf8'));
   return [set,payload.entries.find(item=>item.id===entryId)];
 };
 const orderHint=await readFinder('finder-06','a1-alltag-f05');
 await move(orderHint);
 assert.equal(await ev("document.querySelector('.study-instruction').open"),false);
 assert.equal(await ev("document.body.innerText.includes('留意谁去拜访')"),false);
 await ev("document.querySelector('.study-instruction summary').click()");
 assert.equal(await ev("document.body.innerText.includes('留意谁去拜访')"),true);
 assert.equal(await ev("document.querySelector('.study-instruction-zh').lang"),'zh-Hans');
 assert.equal(await ev("document.querySelectorAll('.study-order select').length"),orderHint[1].options.length);
 const writingHint=await readFinder('finder-41','a1-d-w2-01');
 await move(writingHint);
 await ev("document.querySelector('.study-instruction summary').click()");
 assert.match(await ev("document.querySelector('.study-instruction-zh').textContent"),/30 词.*住几晚.*早餐/);
 assert.equal(await ev('document.body.textContent.includes('+JSON.stringify(writingHint[1].solution.split('\n')[1])+')'),false);
 console.log('PASS 320px: optional Chinese order and writing guidance without early answers.');
 await move(ordinary);
 const [_,choice]=ordinary;
 const wrong=choice.options.find((_,i)=>!choice.correct.includes(i)).text, right=choice.options[choice.correct[0]].text;
 const clickLabel=str=>ev('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.startsWith('+JSON.stringify(str)+')).click()');
 await clickLabel(wrong);assert.equal(await ev("document.querySelector('.feedback').textContent.includes('Noch nicht')"),true);
 await clickLabel(right);assert.equal(await ev("document.querySelector('.feedback').textContent.startsWith('Richtig')"),true);
 // A wrong date choice receives its own bilingual hint, not the solution.
 const dateHint=await readFinder('lernweg-tag-05','d05-redaktion-01-quiz');
 await move(dateHint);
 assert.equal(await ev("!!document.querySelector('.study-option-feedback')"),false);
 await clickLabel('Am 5. Juli.');
 const hint=await ev("document.querySelector('.study-option-feedback').textContent");
 assert.match(hint,/vertauscht.*弄反了/);
 assert.doesNotMatch(hint,/\bMai\b|五月|5\s*月/);
 const answerDisclosure="Array.from(document.querySelectorAll('details')).find(d=>d.querySelector('summary')?.textContent.startsWith('Lösung ansehen'))";
 assert.equal(await ev("("+answerDisclosure+").open"),false);
 await ev("("+answerDisclosure+").querySelector('summary').click()");
 assert.equal(await ev("("+answerDisclosure+").open"),true);
 assert.equal(await ev("("+answerDisclosure+").querySelector('.study-answer').innerText"),'Am 7. Mai.');
 console.log('PASS Chromium 320px: wrong-answer hint stays bilingual and explicit reveal opens the answer.');
 await move(listening);const [__,hear]=listening;
 const locked=()=>ev('Array.from(document.querySelectorAll("button")).find(b=>b.textContent.startsWith('+JSON.stringify(hear.options[0].text)+')).disabled');
 assert.equal(await locked(),true);
 // Audio is prepared asynchronously; a disabled button ignores a click.
 // Wait for the actual media control to be ready, then stop on the real
 // playing event so runner scheduling cannot miss a short recording.
 await eventually("Array.from(document.querySelectorAll('.study-audio button')).some(b=>b.textContent.startsWith('Anhören')&&!b.disabled)",'normal WAV ready');
 await ev(`new Promise((resolve,reject)=>{const audio=document.querySelector('.study-audio audio');
   const controls=[...document.querySelectorAll('.study-audio button')];
   const timer=setTimeout(()=>reject(Error('actual WAV did not start')),8500);
   audio.addEventListener('playing',()=>{clearTimeout(timer);controls.find(b=>b.textContent.startsWith('Stopp')).click();resolve(true);},{once:true});
   controls.find(b=>b.textContent.startsWith('Anhören')).click();})`);
 assert.equal(await locked(),true);
 await clickLabel('Anhören');await eventually("document.querySelector('audio').ended",'actual WAV ended',32000);
 assert.equal(await locked(),false);
 await clickLabel(hear.options[hear.correct[0]].text);
 assert.equal(await ev("document.querySelector('.feedback').textContent.startsWith('Richtig')"),true);

 const stateOf=(s,e)=>ev('(async()=>('+progressRecords+').get('+JSON.stringify(s.id+'/'+e.id)+')?.result??null)()');
 const fillWriting=values=>ev('Array.from(document.querySelectorAll(".study-writing input")).forEach((x,i)=>x.value='+JSON.stringify(values)+'[i])');
 // Formal attempts no longer expose a free-learning view with self-check solutions.
 const model=data.find(s=>s.id==='pruefungstraining-modell-a');
 await call('Page.navigate',{url:home+'#pruefungen'});
 const examLink='.course-exams a[href="#ueben/pruefungstraining-modell-a"]';
 await eventually('!!document.querySelector('+JSON.stringify(examLink)+')','formal test directory');
 await ev('document.querySelector('+JSON.stringify(examLink)+').click()');
 await eventually("Array.from(document.querySelectorAll('button')).some(b=>b.textContent.startsWith('Probeprüfung starten'))",'formal test start');
 await clickLabel('Probeprüfung starten');
 await eventually("document.querySelector('[data-exam-entry]')",'active exam');
 assert.equal(await ev("document.querySelector('[data-course-nav]').hidden"),true);
 assert.equal(await ev("document.querySelector('.study-word-tip, .study-option-feedback')===null"),true);
 // Exercise same-document history in the real formal test, without writing
 // the changed answer to storage until the explicit save.
 const answerRadio="document.querySelectorAll('[data-exam-entry] input[type=radio]')[1]";
 const countAnswers="Object.keys(JSON.parse(localStorage.getItem('de-a1.exam-attempts.v1')).current.answers).length";
 await ev(answerRadio+'.click()');
 await eventually("Array.from(document.querySelectorAll('[role=status]')).some(e=>!e.hidden&&e.textContent.startsWith('Änderungen sind noch nicht gespeichert'))",'unsaved exam choice');
 assert.equal(await ev(countAnswers),0);
 await ev('history.back()');
 await eventually("location.hash==='#pruefungen'&&document.querySelector('#inhalt a')?.getAttribute('href')==="+JSON.stringify('#ueben/'+model.id),'browser Back remains shielded');
 await ev('history.forward()');
 await eventually(answerRadio+'?.checked','browser Forward restores the same unsaved choice');
 assert.equal(await ev(countAnswers),0);
 await clickLabel('Prüfung pausieren');
 await eventually("Array.from(document.querySelectorAll('[role=status]')).some(e=>e.textContent.startsWith('Speichere oder verwirf'))",'dirty exam cannot be paused');
 await clickLabel('Änderungen verwerfen');
 assert.equal(await ev(answerRadio+'.checked'),false);
 await ev(answerRadio+'.click()');
 await clickLabel('Antwort speichern');
 await eventually(countAnswers+'===1 && '+answerRadio+'?.checked && Array.from(document.querySelectorAll("[role=status]")).some(e=>!e.hidden&&e.textContent.startsWith("Antwort gespeichert."))','explicit save stores the exam answer');
 await clickLabel('Prüfung pausieren');
 await eventually("Array.from(document.querySelectorAll('button')).some(b=>b.textContent.startsWith('Prüfung fortsetzen'))",'clean exam can pause');
 await clickLabel('Prüfung fortsetzen');
 await eventually(answerRadio+'?.checked','resuming shows the submitted selection');
 for(const hash of ['#start','#fortschritt','#modul/hoeren','#pruefungen']){
   await ev('location.hash='+JSON.stringify(hash));
   await eventually("document.querySelector('#inhalt a')?.getAttribute('href')==="+JSON.stringify('#ueben/'+model.id),'protected '+hash);
   assert.equal(await ev("document.querySelector('[data-course-nav]').hidden"),true);
 }
 await call('Page.navigate',{url:home+'faehigkeiten-baum.html'});
 await eventually("document.body.hasAttribute('data-exam-blocked')&&!!document.querySelector('[data-exam-shield]:not([hidden]) a')",'protected graph');
 assert.equal(await ev("document.querySelector('[data-exam-content]').checkVisibility()"),false);
 await call('Page.navigate',{url:home+'verben/?verb=fahren'});
 await eventually("document.body.hasAttribute('data-exam-blocked')&&!!document.querySelector('[data-exam-shield]:not([hidden]) a')",'protected verb');
 await call('Page.navigate',{url:home+'#ueben/'+model.id});
 await eventually("document.querySelector('[data-exam-entry]')",'exact exam resume');
 await ev("Array.from(document.querySelectorAll('summary')).find(e=>e.textContent.startsWith('Prüfung abbrechen')).click()");
 await clickLabel('Versuch verwerfen');
 await eventually("location.hash==='#ueben'&&!document.querySelector('[data-course-nav]').hidden",'safe return from exam');
 const lesson=data.find(s=>s.id==='a1-m01-l03');
 const lessonData=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',lesson.file),'utf8'));
 const legacy=lessonData.entries.find(e=>e.id==='m01-l03-write');
 await move([lesson,legacy]);
 assert.equal(await ev("document.querySelectorAll('.study-writing input').length"),4);
 await clickLabel('Prüfen');
 assert.equal(await ev("document.querySelectorAll('.study-writing [aria-invalid=true]').length"),4);
 await fillWriting(['Nila','Roth','Uferweg 8','Kiel']);
 await clickLabel('Prüfen');assert.equal(await stateOf(lesson,legacy),'correct');
 const source=data.find(s=>s.id==='goethe-a1-schreiben-alltag');
 const sourceData=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/sets',source.file),'utf8'));
 assert.equal(source.count,4);
 const newForm=sourceData.entries.find(e=>e.type==='form');
 await move([source,newForm]);
 await fillWriting(['Samira','Yilmaz','A1-07','A1 09','samira.yilmaz@example.org']);
 await clickLabel('Prüfen');assert.equal(await stateOf(source,newForm),'correct');
 console.log('PASS Edge 320px: exam shields all new and old shortcuts; existing and new forms pass field validation.');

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
 const tap=async selector=>{
  const {x,y}=await ev('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');el.scrollIntoView({block:"center"});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 };
 const exerciseDirectory="location.hash==='#ueben'&&document.querySelector('a[data-course-link=start][aria-current=location]')&&document.querySelector('[data-practice-total]')?.dataset.practiceCount==='1122'";
 await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 await call('Page.navigate',{url:home});
 await eventually("document.querySelectorAll('.course-module-grid a').length===9",'all nine module doors including reading and writing');
 const moduleRoutes=['#modul/wortschatz','./verben/','./verben/?ansicht=grammatik','./uhr/','#modul/zahlen','#modul/hoeren','#modul/satzbau','#ueben/goethe-a1-lesen-alltag','#ueben/goethe-a1-schreiben-alltag'];
 const readModuleRoutes=()=>ev("[...document.querySelectorAll('.course-module-grid a')].map(a=>a.href)");
 assert.deepEqual(await readModuleRoutes(),moduleRoutes.map(route=>new URL(route,home).href));
 // The same doors must carry the expanded map's A/B choice and return
 // scope after a course visit, while not copying unrelated URL parameters.
 const contextURL=new URL(home);
 for(const [key,value] of Object.entries({'netz-ursprung':'all','netz-gruppen':'v2-voll','netz-schritte':'v3','netz-gesten':'b','ignored':'1'}))contextURL.searchParams.set(key,value);
 contextURL.hash='#start';
 await call('Page.navigate',{url:contextURL.href});
 await eventually("document.querySelectorAll('.course-module-grid a').length===9&&new URL(location.href).searchParams.get('netz-gesten')==='b'",'scoped module doors');
 const scopedRoutes=await readModuleRoutes();
 for(const i of [1,2,3]){
   const route=new URL(scopedRoutes[i]),expected=new URL(moduleRoutes[i],home);
   for(const key of ['netz-ursprung','netz-gruppen','netz-schritte','netz-gesten'])expected.searchParams.set(key,contextURL.searchParams.get(key));
   route.searchParams.sort();expected.searchParams.sort();
   assert.equal(route.href,expected.href);
 }
 await call('Page.navigate',{url:home});
 await eventually("document.querySelectorAll('.course-module-grid a').length===9&&!new URL(location.href).searchParams.has('netz-gesten')",'plain module doors restored');
 assert.deepEqual(await readModuleRoutes(),moduleRoutes.map(route=>new URL(route,home).href));
 assert.equal(await ev("document.documentElement.scrollWidth"),320);
 // Navigation remains legible and keeps its one-row touch targets.
 for(const width of [320,390]){
   await call('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:2,mobile:true});
   await eventually('innerWidth==='+width,'navigation viewport '+width);
   const nav=await ev(`Array.from(document.querySelectorAll('[data-course-nav] a'),a=>{
     const {x,y,width,height,right}=a.getBoundingClientRect();
     const labels=Array.from(a.querySelectorAll('span[lang]'),label=>{
       const r=label.getBoundingClientRect(),style=getComputedStyle(label);
       return {lang:label.lang,size:parseFloat(style.fontSize),lines:r.height/parseFloat(style.lineHeight),inside:r.x>=x-.1&&r.right<=right+.1};
     });
     return {x,y,width,height,right,labels};
   })`);
   assert.equal(nav.length,4,width+'px: four navigation targets');
   assert.equal(await ev('document.documentElement.scrollWidth'),width);
   for(const [i,item] of nav.entries()){
     assert.ok(item.width>=44&&item.height>=44,width+'px: touch target');
     assert.ok(item.x>=0&&item.right<=width+.1&&Math.abs(item.y-nav[0].y)<.1,width+'px: one row inside viewport');
     if(i)assert.ok(item.x>=nav[i-1].right-.1,width+'px: no overlap');
     assert.deepEqual(item.labels.map(label=>label.lang),['de','zh-Hans']);
     assert.ok(item.labels.every(label=>label.lines<=1.1&&label.inside),width+'px: both captions fit on one line each');
     assert.ok(item.labels[1].size>=14,width+'px: Chinese caption is at least 14 CSS px');
   }
 }
 await call('Emulation.setDeviceMetricsOverride',{width:320,height:800,deviceScaleFactor:2,mobile:true});
 await eventually('innerWidth===320','restore 320px');
 await tap('.course-module-grid a[href="#modul/hoeren"]');
 await eventually("location.hash==='#modul/hoeren'&&document.querySelectorAll('.study-module').length>1",'filtered listening module');
 await call('Page.navigate',{url:home+'#start'});
 const allPractice='.course-home a[href="#ueben"]';
 await eventually('!!document.querySelector('+JSON.stringify(allPractice)+')','all practice shortcut before tapping');
 await tap('.course-home a[href="#ueben"]');
 await eventually(exerciseDirectory,'exercise catalogue via touch');
 assert.equal(await ev('location.pathname'),prefix);
 await ev("(()=>{const s=document.querySelector('[data-practice-form]');s.value='read';s.dispatchEvent(new Event('change'));document.querySelector('[data-practice-query]').value='goethe-a1-lesen-alltag';document.querySelector('[data-practice-query]').dispatchEvent(new Event('input'));})()");
 const readingSetLink='.practice-catalog-entry-link[href^="#ueben/goethe-a1-lesen-alltag/"]';
 await eventually('!!document.querySelector('+JSON.stringify(readingSetLink)+')','reading tasks match independent form/search filter');
 await tap(readingSetLink);
 await eventually("!!document.querySelector('.study-set-title')&&location.hash.startsWith('#ueben/goethe-a1-lesen-alltag')",'reading set from filter via touch');
 await tap('a[data-course-link=lernweg]');
 await eventually("location.hash==='#lernweg'&&document.querySelector('a[data-course-link=lernweg][aria-current=page]')&&document.querySelectorAll('.study-list li').length>20",'learning catalogue via touch');
 await call('Page.navigate',{url:home+'#ueben'});
 await eventually("location.hash==='#ueben'&&document.querySelector('[data-practice-catalog]')",'exercise catalogue via direct link');
 await ev("(()=>{const s=document.querySelector('[data-practice-form]');s.value='all';s.dispatchEvent(new Event('change'));const q=document.querySelector('[data-practice-query]');q.value='';q.dispatchEvent(new Event('input'));document.querySelector('[data-practice-view=themes]').click();})()");
 await eventually(exerciseDirectory,'all exercise areas after clearing filter');
 assert.equal(await ev("document.querySelectorAll('[data-practice-theme]').length"),10);
 const moduleLink='.practice-catalog-entry-link[href="#ueben/module-wege/wege-hear"]';
 await tap('[data-practice-theme="t:reisen"] > summary');
 await tap('[data-practice-subtopic="sub:reisen:directions-transport"] > summary');
 await tap('[data-practice-subtopic="sub:reisen:directions-transport"] .practice-catalog-more');
 await eventually('!!document.querySelector('+JSON.stringify(moduleLink)+')','real topic entry from graph branch');
 await tap(moduleLink);
 await eventually("!!document.querySelector('.study-set-title')&&location.hash==='#ueben/module-wege/wege-hear'",'direct module hearing entry');
 await tap('.study-toolbar a[href="#ueben"]');
 await eventually(exerciseDirectory,'exercise catalogue via local back link');
 await eventually('!!document.querySelector('+JSON.stringify(moduleLink)+')','topic remains open on return');
 await tap('a[data-course-link=fortschritt]');
 await eventually("document.querySelector('.course-progress-line progress')?.value>0",'real local results');
 assert.equal(await ev("document.querySelectorAll('.course-progress-hero').length"),1);
 await tap('a[data-course-link=start]');
 const resumeHash=await eventually("document.querySelector('.study-resume-action')?.hash", 'resume route present');
 assert.match(resumeHash,/^#(?:lernweg|ueben)\//);
 assert.equal(await ev("document.querySelectorAll('.study-resume a').length"),1);
 await tap('.study-resume-action');
 await eventually("location.hash==="+JSON.stringify(resumeHash)+"&&!!document.querySelector('#inhalt h2')",'resume opens real course activity');
 console.log('PASS Chromium 320px: four navigation targets, seven module doors, exact resume and local progress.');
 // This block explicitly exercises the retained legacy map; the default Themen/Lernschritte view has separate browser tests.
 await call('Page.navigate',{url:home+'faehigkeiten-baum.html?netz-v4=legacy'});
 await eventually("document.querySelector('#graph > svg').hasAttribute('viewBox')",'legacy graph initialized');
 const layout=await ev(`(() => {
   const q = s => document.querySelector(s).getBoundingClientRect();
   return {y:q('#graph > svg').top, toolbar:q('.zoom-actions').height,
     graphEnd:q('#graph').bottom, details:q('#selection').top, width:document.documentElement.scrollWidth};
 })()`);
 assert.ok(layout.y<245&&layout.toolbar<=49&&layout.details>=layout.graphEnd);
 assert.equal(layout.width,320);
 assert.equal(await ev("document.querySelector('#zoom-courses').getAttribute('aria-expanded')"),'false');
 const beforeZoom = await ev("document.querySelector('#graph > svg').getAttribute('viewBox')");
 await tap('#zoom-in');
 await eventually("document.querySelector('#graph-zoom-level').textContent.startsWith('2')",'second graph zoom level');
 assert.notEqual(await ev("document.querySelector('#graph > svg').getAttribute('viewBox')"),beforeZoom);
 await tap('#zoom-reset');
 await eventually("document.querySelector('#graph-zoom-level').textContent.startsWith('1')",'return to whole network');
 assert.equal(await ev("document.querySelector('#zoom-courses').getAttribute('aria-expanded')"),'false');
 await tap('#zoom-courses');
 await eventually("document.querySelector('#zoom-courses').getAttribute('aria-expanded')==='true'",'list is an explicit option');
 console.log('PASS Chromium 320px: resume opens a course activity, graph above details, single-row touch toolbar, zoom/reset, list only on request.');

 // R4: a real long result on the graph remains readable without leaving its node.
 const fullNameId=JSON.stringify(['lernweg-tag-01','d01-web-write']);
 const longTitle=JSON.parse(await fs.readFile(path.join(dir,'inhalte/lernen/lernnetz-suche.json'),'utf8')).find(x=>x.id===fullNameId).title;
 const info='[data-map-name-trigger='+JSON.stringify(fullNameId)+']';
 const longNode='[data-map-course-node='+JSON.stringify(fullNameId)+']';
 const esc=async()=>{
   const event={key:'Escape',code:'Escape',windowsVirtualKeyCode:27,nativeVirtualKeyCode:27};
   await call('Input.dispatchKeyEvent',{type:'rawKeyDown',...event});
   await call('Input.dispatchKeyEvent',{type:'keyUp',...event});
 };
 const selector=s=>'document.querySelector('+JSON.stringify(s)+')';
 for(const width of [320,390]){
   await call('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:2,mobile:true});
   await eventually('innerWidth==='+width,'full title viewport '+width);
   await ev("document.dispatchEvent(new CustomEvent('lernnetz:focus-target',{detail:'lernweg-tag-01/d01-web-write'}))");
   await eventually('!!'+selector(info),'long label shortened and independent title button in actual graph at '+width);
   assert.equal(await ev('('+selector(info)+'.querySelector("rect").getBoundingClientRect().width>=43.9)'),true);
   const zoomBefore=await ev("document.querySelector('#graph-zoom-level').textContent");
   const depthBefore=Number(await ev("document.querySelector('#zoom-course').dataset.zoomLevel"));
   const routeBefore=await ev('location.href');
   await tap(info);
   await eventually("!!document.querySelector('.course-map-name-panel')",'touch opens title, no navigation');
   assert.equal(await ev('location.href'),routeBefore);
   assert.equal(await ev("document.querySelector('#graph-zoom-level').textContent"),zoomBefore);
   assert.deepEqual(await ev("Array.from(document.querySelectorAll('.course-map-name-panel p span'),e=>[e.lang,e.textContent])"),[['de',longTitle[0]],['zh-Hans',longTitle[1]]]);
   const panel=await ev("(()=>{const p=document.querySelector('.course-map-name-panel').getBoundingClientRect();return {left:p.left,right:p.right};})()");
   assert.ok(panel.left>=0&&panel.right<=width);
   await esc();
   await eventually("!document.querySelector('.course-map-name-panel')",'Escape closes only title');
   assert.equal(await ev("document.activeElement.getAttribute('data-map-name-trigger')"),fullNameId);
   assert.equal(await ev("document.querySelector('#graph-zoom-level').textContent"),zoomBefore);
   const enter={key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13};
   await call('Input.dispatchKeyEvent',{type:'rawKeyDown',...enter});
   await call('Input.dispatchKeyEvent',{type:'keyUp',...enter});
   await eventually("!!document.querySelector('.course-map-name-panel')",'focused title trigger is keyboard-operable');
   await esc();
   await eventually("!document.querySelector('.course-map-name-panel')",'keyboard title closes independently');
   await ev(selector(longNode)+'.focus({preventScroll:true})');
   await esc();
   await eventually("Number(document.querySelector('#zoom-course').dataset.zoomLevel)==="+(depthBefore-1),'Escape returns exactly one graph zoom step');
   assert.equal(await ev("document.activeElement.getAttribute('data-map-course-node')"),'page-4');
   assert.ok(await ev("document.querySelector('#graph-zoom-level [lang=zh-Hans]').textContent.length>0"));
   await tap('#zoom-courses');
   await eventually("!document.querySelector('#zoom-course').hidden",'list toggle after keyboard back');
   assert.equal(await ev("document.querySelector('#zoom-courses [lang=zh-Hans]').textContent"),'返回学习网络');
   assert.ok(await ev("document.querySelector('.zoom-course-status[role=status] [lang=zh-Hans]').textContent.length>0"));
   await tap('#zoom-courses');
   await eventually("document.querySelector('#zoom-course').hidden",'back to map');
   assert.equal(await ev("document.querySelector('#zoom-courses [lang=zh-Hans]').textContent"),'分支列表');
   // Primary tap still opens a real course route, independently of the title control.
   if(width===390){
     await ev("document.dispatchEvent(new CustomEvent('lernnetz:focus-target',{detail:'lernweg-tag-01/d01-web-write'}))");
     await eventually('!!'+selector(longNode),'return to long exercise node');
     await ev(selector(longNode)+'.querySelector("circle").scrollIntoView({block:"center"})');
     const {x,y}=await ev('(()=>{const r='+selector(longNode)+'.querySelector("circle").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
     await call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
     await call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     await eventually("location.hash==='#lernweg/lernweg-tag-01/d01-web-write'",'primary map node opens original activity');
   }
 }
 console.log('PASS Chromium 320/390px: separate full map title by touch, scoped Escape and focus restoration, bilingual mode/status, original activity route.');
 await call('Page.navigate',{url:home+'faehigkeiten-baum.html?netz-v4=legacy#alle-kursinhalte/module-wege'});
 const catalogGroup='#alle-kursinhalte [data-course-group="unterwegs"]';
 const catalogSet=catalogGroup+' [data-course-set="module-wege"]';
 const catalogQuery=catalogGroup+' input[type="search"]';
 // Loading the full catalogue may involve a cold release fetch on slower test runners.
 await eventually('!!'+selector(catalogSet+' select'),'loaded topic catalog filter',20000);
 await ev('(()=>{const i='+selector(catalogQuery)+';i.value="Wege";i.dispatchEvent(new Event("input"));})()');
 await eventually('!!'+selector(catalogSet+' select'),'topic filters remain reachable after group search');
 await ev('(()=>{const s='+selector(catalogSet+' select')+';s.value="listen";s.dispatchEvent(new Event("change"));})()');
 const filtered=catalogSet+' a[data-course-entry]';
 assert.equal(await ev(selector(filtered)+'.hash'),'#ueben/module-wege/wege-hear');
 await tap(filtered);
 await eventually("location.hash==='#ueben/module-wege/wege-hear'",'catalog filtered activity');
 await ev('history.back()');
 await eventually('('+selector(catalogQuery)+'?.value==="Wege"&&'+selector(catalogSet+' select')+'?.value==="listen")','catalog search and type on browser Back');
 assert.equal(await ev(selector(filtered)+'.hash'),'#ueben/module-wege/wege-hear');
 console.log('PASS Chromium: topic catalogue preserves group query and choice of exercise type on Back.');
 assert.equal(await ev('window.mediaRequests'),0);assert.deepEqual(errors,[]);
 console.log('PASS Edge 320px: catalogue/routing, inline ZH/IPA, persisted progress, wrong/correct options, real WAV stop/complete gating; no microphone or JS errors.');
}finally{try{ws?.close();}catch{}child.kill();server.close();}
