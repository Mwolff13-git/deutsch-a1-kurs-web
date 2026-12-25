import {waitVerbWrites,clickSettled} from './helpers/verb-browser-sync.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createLevelBank,pickLevelRows} from '../verben/modules/verb-level-model.js';
const {chromium}=createRequire(import.meta.url)('playwright');
const course=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const standalone=path.resolve(process.env.VERBEN_STANDALONE_ROOT??path.join(course,'../sol-r1-verbs-standalone'));
const bank=JSON.parse(await readFile(path.join(course,'verben/data/verb-levels-v1.json'),'utf8'));
const catalogue=createLevelBank(bank,Object.keys(bank.verbs));
const mime={'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.txt':'text/plain','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost'),isCourse=url.pathname.startsWith('/kurs/');
    const root=isCourse?course:standalone,prefix=isCourse?'/kurs/':'/stand/';
    if(!url.pathname.startsWith(prefix))throw Error('prefix');
    let rel=decodeURIComponent(url.pathname.slice(prefix.length));
    // Test-only mapping of immutable release namespace to changed source files.
    if(isCourse)rel=rel.replace(/^_lernnetz\/[a-f0-9]{24}\//,'');
    if(!rel||rel.endsWith('/'))rel+='index.html';
    const file=path.resolve(root,rel);
    if(!file.startsWith(root+path.sep))throw Error('path');
    let bytes=await readFile(file);
    if(isCourse&&rel.endsWith('.js'))bytes=Buffer.from(bytes.toString().replace(/((?:\bfrom\s*|\bimport\s*|\bimport\(\s*)(['"])(?:\.\.?\/)[^\s'"?#]+\.js)\?[^\s'"]+\2/g,'$1$2'));
    const type=mime[path.extname(file)]??'application/octet-stream';
    res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store'}).end(bytes);
  }catch(e){res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||process.env.EDGE_PATH||undefined,args:['--no-sandbox']});

// The actual two tabs share one origin and one storage arbiter. All answer
// choices below use the authored text from the exact bank; no test-only writes
// are used to manufacture a level or an analytics result.
const first=JSON.parse(await readFile(path.join(course,'verben/data/v16-practice.json'),'utf8'));
const extra=JSON.parse(await readFile(path.join(course,'verben/data/verb-vertiefung-v1.json'),'utf8'));
const keys=['a1-verben-guided-v15','a1-verben-round-v16','a1-verben-mixed-v18','a1-verben-insights-v1','a1-verben-levels-v1'];
async function begin(page,kind,id){
 await page.goto(base+(kind==='kurs'?'/kurs/verben/':'/stand/'));
 await clickSettled(page.locator('.gv-nav [data-action=overview]'));
 await page.locator('#gv-query').fill(id);
 await clickSettled(page.locator('#content button[data-verb="'+id+'"]'));
 await clickSettled(page.locator('#content [data-action=task]'));
 await page.locator('#content [data-action=roundAnswer]').first().waitFor();
}
async function finish(page,id){
 const answers=[...first.verbs[id].round.map(row=>row.answer),...extra.find(row=>row.verbId===id).items.map(row=>row.choices[row.key])];
 assert.equal(answers.length,11);
 for(const answer of answers){
  const exact=page.locator('#content [data-action=roundAnswer]').and(page.getByText(answer,{exact:true}));
  await clickSettled(exact);
  await clickSettled(page.locator('#content [data-action=roundNext]'));
 }
 await clickSettled(page.locator('#content [data-action=roundFinish]'));
}
const snapshot=(page,prefix)=>page.evaluate(({keys,prefix})=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(prefix+k)])),{keys,prefix});
try {
 for(const kind of ['kurs','stand']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
  const a=await ctx.newPage(),b=await ctx.newPage();
  const prefix=kind==='kurs'?'a1-kurs:verben:':'';
  const errors=[];for(const p of [a,b])p.on('pageerror',e=>errors.push(e.message));
  await Promise.all([begin(a,kind,'sein'),begin(b,kind,'haben')]);
  await Promise.all([finish(a,'sein'),finish(b,'haben')]);
  await a.waitForFunction(prefix=>{const raw=JSON.parse(localStorage.getItem(prefix+'a1-verben-guided-v15')||'null');return raw?.performance?.sein?.correct===11&&raw?.performance?.haben?.correct===11;},prefix,{timeout:10000});
  const state=await snapshot(a,prefix),levels=JSON.parse(state['a1-verben-levels-v1']),insights=JSON.parse(state['a1-verben-insights-v1']);
  assert.ok(levels.verbs.sein.l1&&levels.verbs.haben.l1,'both earns persisted');
  assert.ok(insights.rounds.length>=2,'distinct analytics both survived');
  {
   if(kind==='kurs')await a.goto(base+'/kurs/#einstellungen');else await a.locator('#gv-settings > summary').click();
   // A stale rendered tab must export newer durable progress, not its in-memory copy.
   const save=a.getByRole('button',{name:/Lernstand exportieren/});
   const [download]=await Promise.all([a.waitForEvent('download'),save.click()]);
   const envelope=JSON.parse(await readFile(await download.path(),'utf8'));
   const doc=kind==='kurs'?envelope.verbs:envelope;
   assert.equal(doc.payload.guided.performance.sein.correct,11);
   assert.equal(doc.payload.guided.performance.haben.correct,11);
   assert.ok(doc.payload.guided.levelsV1.verbs.haben.l1);
   const bogus=structuredClone(envelope),payload=kind==='kurs'?bogus.verbs.payload:bogus.payload;payload.guided.levelsV1.active={
     id:'sein',level:2,token:'0000000000-'+'a'.repeat(24),picked:Array.from({length:12},(_,i)=>'nonexistent-slot-'+i),
     results:[],feedback:false,objective:false,i:0,day:20300};
   await a.locator(kind==='kurs'?'input[type=file]':'.v18-backup input[type=file]').setInputFiles({name:'invalid-level.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bogus))});
   if(kind==='stand'){await a.locator('.v18-backup [role=status]').filter({hasText:/Keine gültige Sicherung dieser App|这不是此应用的有效备份/}).waitFor();assert.equal(await a.locator('.v18-backup-preview').isVisible(),false);}
   else{await a.locator('.course-settings-status').filter({hasText:'keine gültige Lernstandssicherung'}).waitFor();assert.equal(await a.getByRole('button',{name:/Import bestätigen/}).isVisible(),false);}
   assert.deepEqual(await snapshot(a,prefix),state);
  }
  assert.deepEqual(errors,[]);
  await ctx.close();
  console.log(kind,'actual dual-tab rounds, level unlock and analytics preserved; strict backup checked');
 }
 const ctx=await browser.newContext({viewport:{width:390,height:844}});
 // Suppress storage-event refresh only for the stale tab so the test exercises
 // the actual fresh-at-write guard, not simply a disabled/reloaded screen.
 const a=await ctx.newPage(),b=await ctx.newPage();
 await a.addInitScript(()=>window.addEventListener('storage',e=>e.stopImmediatePropagation(),true));
 await begin(a,'kurs','sein');
 await b.goto(base+'/kurs/verben/');
 const before=await snapshot(a,'a1-kurs:verben:');
 const result=await b.evaluate(async base=>{
  const {createExamAttempts}=await import(base+'/kurs/modules/study/exam-attempts.js');
  return createExamAttempts().start('pruefungstraining-qa',['qa-item'],'a'.repeat(64));
 },base);
 assert.equal(result.ok,true);
 // The old UI still contains the old answer. A synthetic click exercises the
 // exact rendered action handler even if a visual exam overlay now hides it.
 await a.locator('#content [data-action=roundAnswer]').first().evaluate(el=>el.click());
 await waitVerbWrites(a);
 assert.deepEqual(await snapshot(a,'a1-kurs:verben:'),before);
 await b.evaluate(async base=>{const {clearExamAttempts}=await import(base+'/kurs/modules/study/exam-attempts.js');await clearExamAttempts();},base);
 await b.reload();await b.locator('.gv-nav').waitFor();
 b.on('dialog',dialog=>dialog.accept());
 await b.locator('#reset').evaluate(el=>el.click());
 await b.waitForFunction(()=>Number(localStorage.getItem('a1-kurs:verben:a1-verben-navigation-epoch-v16'))>0);
 const afterReset=await snapshot(b,'a1-kurs:verben:');
 await a.locator('#content [data-action=roundAnswer]').first().evaluate(el=>el.click());
 await waitVerbWrites(a);
 assert.deepEqual(await snapshot(a,'a1-kurs:verben:'),afterReset);
 await ctx.close();
 console.log('integrated stale answer after actual exam start and reset: blocked');
}finally{await browser.close();server.close();}
