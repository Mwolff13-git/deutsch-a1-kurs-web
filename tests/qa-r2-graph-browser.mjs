// Run against the built course root: CHROMIUM=/path/chrome node tests/qa-r2-graph-browser.mjs .
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {guidanceCandidates,recommendNext} from '../modules/study/skill-network-guidance.js';
import {themeRecommendationTargets} from '../modules/study/network-v4-view.js';
import {learningCapabilities} from '../modules/study/learning-capabilities-v1.js';
import {requiredSequenceResult} from '../modules/study/learning-sequence-navigation.js';
import {statusLabel} from '../modules/study/skill-network-progress.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const dir=path.resolve(process.argv[2]||'.'),prefix='/deutsch-a1-kurs-web/';
const json=async n=>JSON.parse(await readFile(path.join(dir,'inhalte/lernen',n+'.json'),'utf8'));
const graph=createV4Index({overview:await json('network-v4/overview'),catalog:await json('network-v4/catalog'),
  relations:await json('network-v4/relations'),full:true,fullData:fullNetworkData,stepExpansion:true,stepExpansionRevision:4,context:{status:'none'}});
const projected=graph.projection('steps'),legacy=createNetwork(),index=guidanceCandidates(legacy,undefined,[],projected);
const themes=graph.projection('themes').nodes.filter(n=>n.kind==='theme');
const exam=(await json('katalog')).sets.find(set=>set.track==='pruefung');
const examEntries=JSON.parse(await readFile(path.join(dir,'inhalte/lernen/sets',exam.file),'utf8')).entries;
assert.equal(themes.length,10);assert.equal(index.projected.size,259);
const recommendation=id=>new URL(recommendNext(legacy,{records:new Map(),warnings:[],sequences:[]},
  {selected:id,selectedTargets:themeRecommendationTargets(graph,id,projected),index}).node.href,'https://example.invalid/site/').hash;
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),rel=decodeURIComponent(url.pathname.slice(prefix.length));
  const file=path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!url.pathname.startsWith(prefix)||!file.startsWith(dir+path.sep))return res.writeHead(404).end();
  const data=await readFile(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':data.length,'Cache-Control':'no-store'}).end(data);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix;
const map=home+'faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-schritte=v3&netz-gesten=b';
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(map);
  await page.waitForFunction(()=>document.querySelector('#graph')?.dataset.stepExpansionRevision==='4'&&!!document.querySelector('#next-skill-content a'),{},{timeout:20000});
  await page.locator('[data-v4-mode=themes]').click();
  await page.waitForFunction(()=>document.querySelector('#graph').dataset.viewMode==='themes');
  const rootAdvice=await page.locator('#next-skill-content a').getAttribute('href');
  const themeCases=width===390?themes:themes.filter(n=>['t:arbeit','t:reisen'].includes(n.id));
  for(const theme of themeCases){
   const target=page.locator('[data-network-node="'+theme.id+'"]');
   await target.waitFor();
   await target.press('Enter');
   await page.waitForFunction(id=>document.querySelector('#graph')?.dataset.focusId===id,theme.id);
   await page.waitForFunction(hash=>document.querySelector('#next-skill-content a')?.hash===hash,recommendation(theme.id));
   assert.doesNotMatch(await page.locator('#next-skill-content').textContent(),/außerhalb des gewählten Themenbereichs/);
   assert.equal(new URL(await page.locator('#next-skill-content a').getAttribute('href'),map).searchParams.get('netz-gesten'),'b');
   await page.locator('[data-v2-map-back]').click();
   await page.waitForFunction(()=>document.querySelector('#graph')?.dataset.focusId==='a1-root');
   await page.waitForFunction(href=>document.querySelector('#next-skill-content a')?.getAttribute('href')===href,rootAdvice);
  }
  // Start a real tracked ability using the exact active release's progress
  // module, then inject read failures without changing stored progress.
  const ability=learningCapabilities[0], ids=ability.steps.map(s=>s.targetId);
  const result=requiredSequenceResult(ids[0]);
  assert.ok(result);
  const write=await page.evaluate(async({abilityId,ids,result})=>{
   const root=new URL('.',document.querySelector('link[data-release-style="faehigkeiten-baum.css"]').href);
   const {createLearningProgress}=await import(new URL('modules/study/learning-progress-v2.js',root));
   const store=createLearningProgress();
   const started=store.startSequence(abilityId,ids,{trackActions:true});
   const recorded=store.record(ids[0],result);
   return [started.ok,recorded.ok];
  },{abilityId:ability.id,ids,result});
  assert.deepEqual(write,[true,true]);
  const openAbility=async(id,phase='')=>{
   await page.evaluate(hash=>location.hash=hash,'#faehigkeiten/'+id+(phase?'/'+phase:''));
   const expected=learningCapabilities.find(a=>a.id===id).title[0];
   await page.waitForFunction(title=>document.querySelector('#faehigkeiten .capability-detail h3')?.textContent.startsWith(title)&&document.querySelectorAll('#faehigkeiten [data-progress-target]').length===3,expected);
  };
  await openAbility(ability.id,'folge');
  const labels=page.locator('#faehigkeiten [data-progress-target]');
  await page.waitForFunction(text=>document.querySelector('#faehigkeiten [data-progress-target]')?.textContent.includes(text),statusLabel[result][1]);
  await page.locator('#faehigkeiten .capability-step[aria-current=step]').waitFor();
  const persisted=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('a1-kurs-lernstand-v2:')).sort());
  await page.evaluate(()=>{
   window.__getItem=Storage.prototype.getItem;
   Storage.prototype.getItem=function(key){
    if(this===localStorage&&String(key).startsWith('a1-kurs-lernstand-v2:')&&window.__readFailure==='denied')throw Error('test: blocked progress read');
    if(this===localStorage&&key==='a1-kurs-lernnetz-status-v1'&&window.__readFailure==='damaged')return '{';
    return window.__getItem.call(this,key);
   };
  });
  const cases=width===390?learningCapabilities:[ability];
  for(const failure of ['denied','damaged']){
   await page.evaluate(mode=>{window.__readFailure=mode;window.dispatchEvent(new Event('focus'));},failure);
   for(const row of cases){
    await openAbility(row.id,'folge');
    await page.waitForFunction(()=>[...document.querySelectorAll('#faehigkeiten [data-progress-target]')].length===3&&
      [...document.querySelectorAll('#faehigkeiten [data-progress-target]')].every(el=>el.textContent.includes('Lernstand nicht verfügbar')&&el.textContent.includes('学习进度不可用')));
    assert.equal(await page.locator('#faehigkeiten .capability-step[aria-current=step]').count(),0);
    assert.equal(await page.getByRole('button',{name:/Übungsfolge (starten|verlassen|jetzt beenden)/}).count(),0);
    assert.equal(await page.getByRole('link',{name:/Übungsfolge (fortsetzen|abschließen)/}).count(),0);
   }
   await page.evaluate(()=>{window.__readFailure='';window.dispatchEvent(new Event('focus'));});
   await openAbility(ability.id,'folge');
   await page.waitForFunction(text=>document.querySelector('#faehigkeiten [data-progress-target]')?.textContent.includes(text)&&
    document.querySelector('#faehigkeiten .capability-step[aria-current=step]'),statusLabel[result][1]);
   assert.doesNotMatch((await labels.allTextContents()).join(' '),/Lernstand nicht verfügbar/);
  }
  await page.evaluate(()=>{Storage.prototype.getItem=window.__getItem;delete window.__readFailure;delete window.__getItem;});
  assert.deepEqual(await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('a1-kurs-lernstand-v2:')).sort()),persisted);
  // Activate exam policy on the disposable origin and ensure the capability
  // contents are actually discarded instead of revealing ordinary assistance.
  assert.equal(await page.evaluate(async({setId,entries})=>{
   const root=new URL('.',document.querySelector('link[data-release-style="faehigkeiten-baum.css"]').href);
   const {createExamAttempts,examStateKey,examSetFingerprint}=await import(new URL('modules/study/exam-attempts.js',root));
   const outcome=await createExamAttempts().start(setId,entries.map(entry=>entry.id),await examSetFingerprint(entries));
   window.dispatchEvent(new StorageEvent('storage',{key:examStateKey}));
   return outcome.ok;
  },{setId:exam.id,entries:examEntries}),true);
  await page.waitForFunction(()=>!document.querySelector('#faehigkeiten .capability-detail')&&!document.querySelector('#next-skill-content a'));
  assert.deepEqual(errors,[]);
  await context.close();
  console.log('PASS '+width+'px: '+themeCases.length+' contextual theme recommendations, Back/B, '+(cases.length*3)+' capability labels per read-failure mode, recovery and exam gate');
 }
}finally{await browser?.close();server.close();}
