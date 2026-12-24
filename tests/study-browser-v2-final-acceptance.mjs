#!/usr/bin/env node
// Built course acceptance in a disposable CDP profile; never the user’s learner data.
// T17/T17b: 152x2 verb titles, 15x2 grammar titles and three alias inputs in actual Chrome.
// T24: optional built predecessor directory serves original bytes at the same origin.
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-final-acceptance.mjs <candidate> [<predecessor>] [--mode=themes|steps] [--only-rollback]
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=path.resolve(process.argv[2]??'.');
const pathPrefix='/deutsch-a1-kurs-web/';
const previous=process.argv.slice(3).find(x=>!x.startsWith('--'));
const predecessor=previous&&path.resolve(previous);
const onlyRollback=process.argv.includes('--only-rollback');
const modes=process.argv.find(x=>x.startsWith('--mode='))?.slice(7);
assert.ok(!modes||['themes','steps'].includes(modes),'Unknown search projection');
assert.ok(!onlyRollback||predecessor,'--only-rollback requires the original built predecessor directory');
const readJson=(root,name)=>fs.readFile(path.join(root,name),'utf8').then(JSON.parse);
const manifest=await readJson(dir,'lernnetz-release.json');
assert.match(manifest.version,/^[a-f0-9]{24}$/);
const predecessorVersion='688de654b4f04c86d97004eb';
if(predecessor){
  assert.equal((await readJson(predecessor,'lernnetz-release.json')).version,predecessorVersion);
  assert.notEqual(manifest.version,predecessorVersion);
  await fs.access(path.join(predecessor,'_lernnetz',predecessorVersion,'modules/study/learning-progress-v2.js'));
}
let served=dir;
const chrome=process.env.EDGE_PATH??'chromium';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
   const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   if(!p.startsWith(pathPrefix))return res.writeHead(404).end();
   const relative=p.slice(pathPrefix.length),file=path.resolve(served,relative+(p.endsWith('/')?'index.html':''));
   if(!file.startsWith(served+path.sep))return res.writeHead(404).end();
   const bytes=await fs.readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 }catch{res.writeHead(404).end();}
});
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'lernnetze-v2-alias-'));
let child,ws;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const home='http://127.0.0.1:'+server.address().port+pathPrefix;
 child=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-extensions','--disable-background-networking','--no-first-run',
   '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let launchError,stderr='',target;
 child.on('error',e=>launchError=e);
 child.stderr.on('data',value=>stderr=(stderr+value).slice(-1000));
 for(let i=0;!target&&i<100;i++){
   if(launchError)throw launchError;
   if(child.exitCode!==null)throw Error('Chrome exited before CDP: '+stderr);
   try{
     const [port]=(await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n');
     target=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(tab=>tab.type==='page');
   }catch{}
   if(!target)await wait(100);
 }
 assert.ok(target,'No CDP target: '+stderr);
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
 const pending=new Map(),exceptions=[];let id=0;
 ws.addEventListener('message',event=>{
   const m=JSON.parse(event.data);
   if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails);
   const call=pending.get(m.id);if(!call)return;
   pending.delete(m.id);clearTimeout(call.timer);
   if(m.error)call.reject(Error(JSON.stringify(m.error)));else call.resolve(m.result);
 });
 const cdp=(method,params={})=>new Promise((resolve,reject)=>{
   const next=++id,timer=setTimeout(()=>{pending.delete(next);reject(Error('CDP timeout '+method));},15000);
   pending.set(next,{resolve,reject,timer});ws.send(JSON.stringify({id:next,method,params}));
 });
 const Q=JSON.stringify,$=selector=>'document.querySelector('+Q(selector)+')';
 const ev=async expression=>{
   const answer=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
   if(answer.exceptionDetails)throw Error('Evaluate '+expression.slice(0,150)+': '+JSON.stringify(answer.exceptionDetails));
   return answer.result.value;
 };
 async function eventually(expression,label,timeout=10000){
   const until=Date.now()+timeout;let fails;
   while(Date.now()<until){
     try{const result=await ev(expression);if(result)return result;}catch(err){fails=err.message;}
     await wait(50);
   }
   throw Error(label+(fails?' ('+fails+')':''));
 }
 const click=async selector=>{await eventually(`!!${$(selector)}?.getClientRects().length`,'Missing or hidden '+selector);await ev($(selector)+'.click()');};
 const metrics=(width,height)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
 const open=relative=>cdp('Page.navigate',{url:home+relative});

 await cdp('Runtime.enable');await cdp('Page.enable');await cdp('DOM.enable');
 await cdp('Network.enable');await cdp('Network.setCacheDisabled',{cacheDisabled:true});
 await metrics(390,844);await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 const map='faehigkeiten-baum.html?netz-v4=all';
 const fullMap=map+'&netz-gruppen=v2-voll&netz-gesten=b';
 const pilotMap=map+'&netz-gruppen=v2&netz-gesten=b';
 const mapGraph=$('#graph');
 const ready=(view,scope)=>eventually(
   `${mapGraph}?.dataset.networkV4==='all'&&${mapGraph}.dataset.viewMode===${Q(view)}&&new URL(location.href).searchParams.get('netz-gruppen')===${Q(scope)}&&!!document.querySelector('#graph > svg [data-network-node]')`,
   'Actual map did not mount '+view+' '+scope,20000);
 const searchRow=id=>'#search-results [data-v4-search-row='+Q(id)+']';
 const searchAction=id=>searchRow(id)+' a';
 const searchInput=$('#search-input');
 async function driveQuery(q,expected,top=5){
   // One browser round trip per real input; respond only when its async UI result
   // status has updated. Use the first five DOM result rows (not model order).
   const actual=await ev(`new Promise((resolve,reject)=>{
     const wanted=${Q(expected)},needle=${Q(q)}, field=${searchInput},
       results=document.querySelector('#search-results'),status=document.querySelector('#search-status');
     if(!field||!results||!status)return reject(new Error('Missing real search UI'));
     let timer;const finish=()=>{observer.disconnect();clearTimeout(timer);};
     const observer=new MutationObserver(()=>{
       const label=status.textContent.trim();
       if(!label||label.includes('Suche läuft'))return;
       finish(); const rows=[...results.children],row=rows.find(n=>n.dataset.v4SearchRow===wanted);
       resolve({rank:rows.indexOf(row)+1,ids:rows.slice(0,5).map(n=>n.dataset.v4SearchRow??n.textContent.trim().slice(0,28)),
         href:row?.querySelector('a')?.href??null,label:row?.querySelector('[data-v4-search-id]')?.innerText??null,status:label});
     });
     timer=setTimeout(()=>{finish();reject(new Error('Timed out looking up '+needle));},8000);
     observer.observe(status,{subtree:true,childList:true,characterData:true});
     field.value=needle;
     field.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:needle}));
   })`);
   assert.ok(actual.rank>=1&&actual.rank<=top,`${expected} q=${q} rank=${actual.rank} top=${JSON.stringify(actual.ids)} status=${actual.status}`);
   assert.ok(actual.label?.trim()&&actual.href,'Search match did not expose a visible result and Open link: '+expected);
   const href=new URL(actual.href);
   assert.equal(href.pathname,pathPrefix+'verben/');
   const [kind,key]=expected.split(':');
   assert.equal(href.searchParams.get(kind==='verb'?'verb':'grammatik'),key);
   assert.equal(href.searchParams.get('netz-ursprung'),'all');
   assert.equal(href.searchParams.get('netz-gruppen'),'v2-voll');
   assert.equal(href.searchParams.get('netz-gesten'),'b');
   return actual.rank;
 }
 async function openGrammarAndReturn(q,topic,view){
   const id='grammar:'+topic.id;
   const lessonTitle=topic.id==='ort-zeit'?'Präpositionen: Ort, Richtung, Zeit und Fälle':topic.de;
   await driveQuery(q,id,topic.id==='ort-zeit'?40:5);
   await click(searchAction(id));
   const content=await eventually(`(()=>{
     if(location.pathname!==${Q(pathPrefix+'verben/')}||new URL(location.href).searchParams.get('grammatik')!==${Q(topic.id)})return false;
     const heading=document.querySelector('.gv20-content h2');
     const norm=s=>s.replace(/\s+/g,' ').trim();
     return heading?.getClientRects().length&&norm(heading.innerText).includes(norm(${Q(lessonTitle)}))&&
       document.querySelector('.gv20-content [data-v20=begin]')?.getClientRects().length&&heading.innerText.trim();
   })()`,'Correct real grammar lesson not open for '+topic.id,20000);
   assert.ok(content);
   const back='[data-course-link="lernnetz"][href*="netz-zurueck=1"]';
   await click(back);
   await ready(view,'v2-voll');
   const target=searchRow(id)+' [data-v4-search-id]';
   await eventually(`new URL(location.href).searchParams.get('netz-zurueck')==='1'&&${searchInput}.value===${Q(q)}&&document.activeElement===${$(target)}`,
     'Return did not restore query and exact search focus '+topic.id,15000);
 }
 if(!onlyRollback){
   // Source titles are taken from the independent canonical Verben-link registry;
   // importing the network search implementation here would create circular proof.
   const {verbs,grammar}=await readJson(dir,'verben/catalog-index.json');
   assert.equal(verbs.length,152);assert.equal(grammar.length,15);
   assert.equal(new Set(verbs.map(x=>x.id)).size,152);assert.equal(new Set(grammar.map(x=>x.id)).size,15);
   const aliases=[['ich mich mir','personalpronomen'],['可分动词','trennbare-verben'],['时态','zeitformen']];
   await open(fullMap);
   await ready('themes','v2-voll');
   for(const view of modes?[modes]:['themes','steps']){
     if(view!==await ev(`${mapGraph}.dataset.viewMode`)){await click('[data-v4-mode='+view+']');await ready(view,'v2-voll');}
     const counts={verbDE:0,verbZH:0,grammarDE:0,grammarZH:0,aliases:0,openedAndReturned:0},failures=[];
     async function verify(q,id,bucket,limit){
       try{await driveQuery(q,id,limit);++counts[bucket];}
       catch(err){failures.push({q,id,error:err.message});}
     }
     for(const v of verbs){await verify(v.de,'verb:'+v.id,'verbDE',5);await verify(v.zh,'verb:'+v.id,'verbZH',5);}
     for(const g of grammar){await verify(g.de,'grammar:'+g.id,'grammarDE',40);await verify(g.zh,'grammar:'+g.id,'grammarZH',40);}
     for(const [q,id] of aliases){await verify(q,'grammar:'+id,'aliases',5);}
     console.log('T17/T17b actual Chrome search '+view+' '+JSON.stringify(counts));
     assert.deepEqual(failures,[],'Search coverage differs from independent registry');
     for(const [q,id] of [[grammar.find(g=>g.id==='ort-zeit').de,'ort-zeit'],...aliases]){
       await openGrammarAndReturn(q,grammar.find(g=>g.id===id),view);
       ++counts.openedAndReturned;
     }
     console.log('T17/T17b actual Chrome rules opened + focus returned '+view+' '+counts.openedAndReturned);
   }
 }
 if(predecessor){
  const storageFor=release=>`(await import(${Q(home+'_lernnetz/'+release+'/modules/study/learning-progress-v2.js')})).createLearningProgress()`;
  let release=predecessorVersion;
  const records=()=>ev(`(async()=>[...(${storageFor(release)}).snapshot().records.entries()].sort(([a],[b])=>a.localeCompare(b)))()`);
  const lookup=async id=>(await records()).find(([key])=>key===id)?.[1];
 const status=$('#inhalt .hint[role=status] > p');
 const clickText=async text=>{
   const el=`[...document.querySelectorAll('#inhalt button')].find(b=>!b.disabled&&b.getClientRects().length&&b.textContent.trim().startsWith(${Q(text)}))`;
   await eventually('!!'+el,'Expected actual course button '+text);await ev(el+'.click()');
 };
 const skill=(branch,id)=>({url:'#lernweg/faehigkeiten/'+branch+'/'+id,selector:`#inhalt [data-skill-view="${id}"]`});
 const pilot=id=>({url:'#lernweg/pilot-zug/'+id,selector:`#inhalt [data-pilot-step="${id}"]`});
 const entry=(area,set,id)=>({url:'#'+area+'/'+set+'/'+id,selector:`#inhalt [data-course-set="${set}"][data-course-entry="${id}"]`});
 // Reviewed source IDs from the handoff; each of the five pairs has two
 // existing course paths that point to the same original card. No generated
 // progress or answer fixtures are injected into the live UI.
 const cases=[
   {id:'lernweg-tag-03/d03-redaktion-01-b',routes:[skill('grundlagen','grundlagen-ziffern'),pilot('ziffern')],label:'Telefonnummern kann man Ziffer für Ziffer nennen.',button:'Gelernt',result:'learned'},
   {id:'lernweg-tag-08/d08-redaktion-01-a',routes:[pilot('volle-stunde'),skill('grundlagen','grundlagen-volle-stunde')],label:'Es ist drei Uhr.',button:'Gelernt',result:'learned'},
   {id:'lernweg-tag-08/d08-redaktion-01-b',routes:[skill('grundlagen','grundlagen-nachmittags'),pilot('nachmittags')],label:'Drei Uhr nachmittags ist fünfzehn Uhr.',button:'Gelernt',result:'learned'},
   {id:'lernweg-tag-09/d09-redaktion-02-a',routes:[pilot('viertel-nach'),skill('organisation','organisation-viertelstunde')],label:'Viertel nach sieben ist 7:15.',button:'Gelernt',result:'learned'},
   {id:'lernweg-tag-09/d09-redaktion-02-b',routes:[skill('organisation','organisation-viertelstunde-vor'),pilot('viertel-vor')],label:'Viertel vor acht ist 7:45.',button:'Gelernt',result:'learned'},
   {id:'extra-m06-l03-train-timetable/extra-m06-l03-train-timetable-3',routes:[entry('ueben','extra-m06-l03-train-timetable','extra-m06-l03-train-timetable-3'),pilot('abfahrt-lesen')],label:'Wann fährt der Zug in Bonn ab?',button:'09:40',result:'correct'},
 ];
 async function go(route){
   await open(route.url);
   await eventually(`location.hash===${Q(route.url)}&&!!${$(route.selector)}?.getClientRects().length&&!!${status}`,'Actual course route unavailable '+route.url);
 }

  async function freshDirectory(root,mapPath,scope,version,expectedFocus='a1-root'){
    // Keep the same Chrome tab/profile/origin, but create a new document and swap
    // the actual server tree. This is a deployment rollback, not a URL flag alone.
    await cdp('Page.navigate',{url:'about:blank'});
    await eventually("location.href==='about:blank'",'Failed to open clean document');
    served=root;release=version;
    await open(mapPath);await ready('themes',scope);
    await eventually(`(async()=>{const r=await fetch(${Q(home+'lernnetz-release.json')});
      return (await r.json()).version===${Q(version)}&&!!document.querySelector('[href*="_lernnetz/'+${Q(version)}+'/"]');})()`,
      'Real page assets are not from '+version);
    await eventually(`${mapGraph}.dataset.focusId===${Q(expectedFocus)}`,'Stale map selection or blank map after switching builds: '+version);
  }
  async function check(test,route){
    await go(route);
    const phrase=await ev(`${$(route.selector)}.querySelector('.panel .phrase')?.innerText`);
    assert.equal(phrase?.replace(/\s+/g,''),test.label.replace(/\s+/g,''),'Canonical task changed '+route.url);
    assert.equal((await lookup(test.id))?.result,test.result,'Canonical result changed '+route.url);
    assert.match(await ev(status+'.textContent'),test.result==='learned'?/Gelernt/:/Geübt/);
  }
  if(!onlyRollback)await ev("sessionStorage.removeItem('a1-kurs-lernnetz-v4:all-v2-full')");
  await freshDirectory(predecessor,pilotMap,'v2',predecessorVersion);
  assert.deepEqual(await records(),[],'Chrome profile is not empty before predecessor test');
  const unrelatedId='module-kennenlernen/kennenlernen-word-1';
  await go(entry('ueben','module-kennenlernen','kennenlernen-word-1'));await clickText('Gelernt');
  for(const test of cases){
    await go(test.routes[0]);await clickText(test.button);
    await eventually(`(async()=> (${storageFor(release)}).snapshot().records.get(${Q(test.id)})?.result===${Q(test.result)})()`,
      'Actual precursor course UI did not save '+test.id);
    await check(test,test.routes[1]);
  }
 const beforeBackup=await records();assert.equal(beforeBackup.length,7);
 // Actual Settings export and two imports, not a handcrafted backup.
 const downloadDir=path.join(profile,'downloads');await fs.mkdir(downloadDir);
 await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir});
 await open('#einstellungen');await eventually('!!'+$('#inhalt input[type=file]'),'Settings import control absent');
 await clickText('Lernstand exportieren');
 let exported,exportedFile;
 for(let i=0;i<100&&!exported;i++){
   const courseOnly=await ev(`[...document.querySelectorAll('#inhalt button')].some(b=>b.textContent.trim().startsWith('Nur Kursdaten exportieren'))`);
   if(courseOnly)await clickText('Nur Kursdaten exportieren');
   const name=(await fs.readdir(downloadDir)).find(file=>file.endsWith('.json'));
   if(name){exportedFile=path.join(downloadDir,name);try{exported=await fs.readFile(exportedFile,'utf8');JSON.parse(exported);}catch{exported=null;}}
   if(!exported)await wait(100);
 }
 assert.ok(exported,'Settings did not export valid JSON');for(const [id] of beforeBackup)assert.ok(exported.includes(id),'Missing backup key '+id);

  assert.ok(exported,'Baseline backup missing');
  async function reImport(){
    await open('#einstellungen');
    await eventually('!!'+$('#inhalt input[type=file]'),'Settings before import unavailable');
    const {root:{nodeId:rootId}}=await cdp('DOM.getDocument');
    const {nodeId}=await cdp('DOM.querySelector',{nodeId:rootId,selector:'#inhalt input[type=file]'});
    assert.ok(nodeId);await cdp('DOM.setFileInputFiles',{nodeId,files:[exportedFile]});
    await clickText('Import bestätigen');
    await eventually(`(async()=> (${storageFor(release)}).snapshot().records.size===7)()`,'Imported count not equal to original seven');
  }
  async function compareAll(){
    for(const test of cases)for(const route of test.routes)await check(test,route);
    assert.deepEqual(await records(),beforeBackup,'Exact canonical progress changed or duplicated on '+release);
    assert.deepEqual(await lookup(unrelatedId),beforeBackup.find(([id])=>id===unrelatedId)?.[1],'Unrelated task changed');
  }
  await freshDirectory(dir,fullMap,'v2-voll',manifest.version);
  await compareAll();
  // Clear only the synthetic browser's data to prove import actually reconstructs it.
  assert.ok(await ev(`(async()=> (${storageFor(release)}).reset().ok)()`));
  assert.deepEqual(await records(),[]);
  await reImport();await reImport();await compareAll();
  const fullOnly='grammar:personalpronomen';
  await open(fullMap);await ready('themes','v2-voll');
  await driveQuery('ich mich mir',fullOnly);
  await click(searchRow(fullOnly)+' [data-v4-search-id]');
  await eventually(`${mapGraph}.dataset.focusId===${Q(fullOnly)}&&!${mapGraph}.hasAttribute('data-v4-focus-transition')`,'Candidate-specific focus not seeded');
  await freshDirectory(predecessor,pilotMap,'v2',predecessorVersion);
  await compareAll();
  await freshDirectory(dir,fullMap,'v2-voll',manifest.version,fullOnly);
  await click('#zoom-reset');
  await eventually(`${mapGraph}.dataset.focusId==='a1-root'`,'Reset did not clear valid saved full-only selection');
  await compareAll();
  console.log('T24 actual Chrome: exact '+predecessorVersion+' → '+manifest.version+' → '+predecessorVersion+' → '+manifest.version+' same-origin/profile; 6 canonical source goals, 12 existing route contexts, unrelated comparator, original real Settings backup and two candidate imports, 7 exact records unchanged; full-only focus not leaked into predecessor and restored only within its own scope.');
 }else console.log('SKIP T24: provide original built predecessor directory; no rollback inferred.');
 assert.deepEqual(exceptions,[],'Uncaught Chrome exceptions');
} finally {
 try{ws?.close();}catch{}
 if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
 server.close();await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
