// Test generated course assets on the existing routes; optional second
// argument is the exact accepted P4 root for actual warm HTTP cache coverage.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const current=path.resolve(process.argv[2]||'.'),prior=process.argv[3]?path.resolve(process.argv[3]):null;
const prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.wav':'audio/wav','.mp3':'audio/mpeg'};
let serving=current,failedClip=null,browser;
const hits=new Map();
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost').pathname,rel=decodeURIComponent(url.slice(prefix.length));
  if(!url.startsWith(prefix))return res.writeHead(404).end();
  hits.set(url,(hits.get(url)||0)+1);
  if(failedClip&&rel===failedClip)return res.writeHead(503,{'Cache-Control':'no-store'}).end();
  const file=path.resolve(serving,rel.endsWith('/')||!rel?rel+'index.html':rel);
  if(!file.startsWith(serving+path.sep))return res.writeHead(404).end();
  const bytes=await readFile(file),ext=path.extname(file);
  return res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream','Content-Length':bytes.length,
   'Cache-Control':ext==='.html'||rel==='lernnetz-release.json'?'no-store':'public,max-age=3600'}).end(bytes);
 }catch{return res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix;
const read=async(root,file)=>JSON.parse(await readFile(path.join(root,file),'utf8'));
const release=(await read(current,'lernnetz-release.json')).version;
const app=version=>prefix+'_lernnetz/'+version+'/modules/study/app.js';
const set=id=>read(current,'inhalte/lernen/sets/'+id+'.json');
const hint=panel=>panel.locator(':scope > details').filter({hasText:/Hinweis · 提示/});
const choices=panel=>panel.locator(':scope > .controls > button');
const snapshot=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)])));
const keypress=async(p,e)=>{await e.focus();await p.keyboard.press('Enter');};
async function task(p,setId,entryId,zh,area='lernweg'){
 await p.goto(home+'#'+area+'/'+setId+'/'+entryId);
 await p.locator('[data-course-set="'+setId+'"][data-course-entry="'+entryId+'"]').waitFor();
 const panel=p.locator('article.panel');
 const e=(await set(setId)).entries.find(e=>e.id===entryId);
 if(zh!==null)assert.equal(await panel.locator('p.hint.study-answer[lang=zh-Hans]').textContent(),zh);
 assert.ok((await panel.locator('.phrase').innerText()).includes(e.prompt));
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 return {panel,e};
}
const status=panel=>panel.locator('.study-audio [role=status]');
const lock=async(panel,value)=>assert.deepEqual(await choices(panel).evaluateAll(a=>a.map(b=>b.disabled)),[value,value,value]);
async function showHint(p,panel,e){
 const before=await snapshot(p),tip=hint(panel),paragraph=tip.locator('p');
 assert.equal(await tip.count(),1);
 assert.equal(await paragraph.isVisible(),false);
 await keypress(p,tip.locator('summary'));
 assert.equal(await paragraph.isVisible(),true);
 assert.equal(await paragraph.textContent(),e.helpZh);
 assert.deepEqual(await snapshot(p),before);
 await keypress(p,tip.locator('summary'));
 assert.equal(await paragraph.isVisible(),false);
}
async function play(panel,slow=false){
 await panel.locator('.study-audio').getByRole('button',{name:slow?/^Langsam/:/^Anhören/}).click();
 await status(panel).getByText(/^Audio läuft/).waitFor();
}
async function audio(p,{panel,e},mode){
 await lock(panel,true); await showHint(p,panel,e);
 if(mode==='slow'){
  await play(panel,true);await status(panel).getByText(/Höre die Aufnahme mit/).waitFor({timeout:60000});
 }else if(mode==='stop'){
  await play(panel);await panel.getByRole('button',{name:/^Stopp/}).click();
  await status(panel).getByText(/^Gestoppt/).waitFor();
 }
 await lock(panel,true);
 assert.equal(await panel.getByText('Hörtext anzeigen · 查看听力原文',{exact:true}).count(),0);
 await play(panel);
 await status(panel).getByText(/^Audio beendet\. ·/).waitFor({timeout:60000});
 await lock(panel,false);
 await choices(panel).filter({hasText:e.options[e.correct[0]].text}).click();
 await panel.locator('[data-correct=true]').waitFor();
 assert.equal(await p.evaluate(async({url,key})=>{
  const {createLearningProgress,learningResult}=await import(url);
  return learningResult(createLearningProgress().snapshot(),key);
 },{url:home+'_lernnetz/'+release+'/modules/study/learning-progress-v2.js',
 key:new URL(p.url()).hash.replace(/^#lernweg\//,'')}),'correct');
}
async function guards(p){
 const {panel}=await task(p,'lernweg-tag-06','d06-m04-l02-listen-quiz','这位顾客想要什么样的咖啡？');
 const old=await hint(panel).locator('summary').elementHandle();
 const twin=await task(p,'a1-m04-l02','m04-l02-listen',null,'ueben');
 assert.equal(await hint(twin.panel).count(),0,'other ID with same prompt does not get the extra hint');
 await old.evaluate(el=>el.click());assert.equal(await old.evaluate(el=>el.parentElement.open),false);
 const transfer=(await set('lernnetz-transfer')).entries.find(e=>e.listeningSelfCheck);
 const writing=await task(p,'lernnetz-transfer',transfer.id,null,'ueben');
 assert.equal(await hint(writing.panel).count(),0);
 assert.equal(await writing.panel.getByRole('button',{name:/^Selbst prüfen/}).isDisabled(),true);
 const exam=await set('pruefungstraining-modell-a');
 for(const status of ['active','paused']){
  await p.evaluate(data=>localStorage.setItem('de-a1.exam-attempts.v1',JSON.stringify(data)),{
   schemaVersion:1,current:{id:'qa-p5-'+status,setId:exam.id,status,revision:0,index:0,answers:{},
    fingerprint:createHash('sha256').update(JSON.stringify(exam.entries)).digest('hex'),entries:exam.entries.map(e=>e.id)},completed:{}});
  await p.goto(home+'#lernweg/lernweg-tag-08/d08-transfer-audio-quiz');
  await p.getByText(/Lernhilfen sind bis zur Abgabe oder zum Abbruch/).waitFor();
  assert.equal(await p.getByText('你听到的是什么时间？',{exact:true}).count(),0);
  assert.equal(await p.locator('[data-course-entry]').count(),0);
  await p.evaluate(()=>localStorage.removeItem('de-a1.exam-attempts.v1'));
 }
}
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390,1280]){
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width<500,isMobile:width<500});
  try{
   const p=await ctx.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(16000);
   if(width===390&&prior){
    serving=prior;
    const old=app((await read(prior,'lernnetz-release.json')).version),initial=hits.get(old)||0;
    await task(p,'lernweg-tag-08','d08-transfer-audio-quiz','注意时间、星期或日期。');
    await p.reload();await p.locator('[data-course-entry="d08-transfer-audio-quiz"]').waitFor();
    assert.equal(hits.get(old),initial+1);
    assert.equal(await hint(p.locator('article.panel')).count(),0);
    serving=current;
    const expected=(hits.get(app(release))||0)+1;
    await p.reload();await p.getByText('你听到的是什么时间？',{exact:true}).waitFor();
    assert.equal(hits.get(app(release)),expected);
    assert.equal(hits.get(old),initial+1);
    console.log('PASS real HTTP cache P4 → P5 immutable module transition');
   }
   await task(p,'lernweg-tag-11','d11-m06-l02-read-quiz','您 8:00 在 Nordbad 站，想去火车站。从这时起，今天最早可以搭几点的公交车去那里？');
   await task(p,'lernweg-tag-14','d14-redaktion-02-quiz','今天不能用哪种方式付款？');
   await task(p,'lernweg-tag-08','d08-m02-l02-read-quiz','课程表中，哪项活动在“Viertel nach acht”开始？');
   await task(p,'lernweg-tag-15','d15-m07-l01-read-quiz','选出符合原话的陈述。');
   if(width===320)await audio(p,await task(p,'lernweg-tag-08','d08-transfer-audio-quiz','你听到的是什么时间？'),'slow');
   if(width===390)await audio(p,await task(p,'lernweg-tag-10','d10-m02-l03-listen-quiz','诊所给您安排的预约时间是什么时候？'),'stop');
   if(width===1280){
    await audio(p,await task(p,'lernweg-tag-22','d22-m08-l02-listen-quiz','在哪里吃早餐？'));
    await p.reload();await p.locator('[data-course-entry="d22-m08-l02-listen-quiz"]').waitFor();
    await lock(p.locator('article.panel'),true);
    await p.getByRole('link',{name:/Kursinhalte im Lernnetz/}).click();
    await p.locator('h1').waitFor();
    await p.goBack();
    await p.locator('[data-course-entry="d22-m08-l02-listen-quiz"]').waitFor();
    await lock(p.locator('article.panel'),true);
   }
   await guards(p);assert.deepEqual(errors,[]);
   console.log('PASS '+width+'px question, scoped bilingual hint, real audio gate/score and exam guards');
  }finally{await ctx.close();}
 }
 const broken=await browser.newContext();
 try{
  const p=await broken.newPage(),e=(await set('lernweg-tag-22')).entries.find(x=>x.id==='d22-m08-l02-listen-quiz');
  failedClip=e.audio.normal;
  const {panel}=await task(p,'lernweg-tag-22',e.id,'在哪里吃早餐？');
  await status(panel).getByText(/^Audio konnte nicht geladen werden/).waitFor();
  await showHint(p,panel,e);await lock(panel,true);
  assert.equal(await panel.locator('[data-correct]').count(),0);
  console.log('PASS failed normal recording plus optional hint does not unlock answer');
 }finally{await broken.close();}
}finally{await browser?.close();await new Promise(r=>server.close(r));}
