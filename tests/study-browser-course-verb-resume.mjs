import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadCourseVerbMetadata} from '../modules/study/course-verb-metadata.js';
import {firstPracticeRound} from '../verben/modules/verb-eleven-round.js';
import {createLevelBank,pickLevelRows} from '../verben/modules/verb-level-model.js';
import {blankMixed} from '../verben/modules/v18-mixed.js';

const root=fileURLToPath(new URL('..',import.meta.url)),mount='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.txt':'text/plain','.json':'application/json','.css':'text/css'};
const server=createServer(async(req,res)=>{
  try{
    const p=new URL(req.url,'http://127.0.0.1').pathname;
    if(!p.startsWith(mount))throw Error('outside site');
    let rel=decodeURIComponent(p.slice(mount.length));
    if(!rel||rel.endsWith('/'))rel+='index.html';
    if(rel==='blank.html')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Browser fixture</title>');
    const file=path.resolve(root,rel);
    if(!file.startsWith(path.resolve(root)+path.sep))throw Error('outside site');
    const body=await readFile(file);
    res.writeHead(200,{'Content-Type':(mime[path.extname(file)]??'application/octet-stream')+'; charset=utf-8'}).end(body);
  }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const site='http://127.0.0.1:'+server.address().port+mount;
const prefix='a1-kurs:verben:',key=prefix+'a1-verben-guided-v15',roundKey=prefix+'a1-verben-round-v16',
  mixKey=prefix+'a1-verben-mixed-v18',levelsKey=prefix+'a1-verben-levels-v1',epochKey=prefix+'a1-verben-navigation-epoch-v16';
const read=async(url,type)=>{const text=await readFile(url,'utf8');return type==='json'?JSON.parse(text):text;};
const meta=await loadCourseVerbMetadata(read),ids=meta.verbs.map(v=>v.id);
const bank=createLevelBank(await read(new URL('../verben/data/verb-levels-v1.json',import.meta.url),'json'),ids);
const guided=firstPracticeRound('fahren',{seed:19});guided.main=[true,false,true,true];
const mixed=firstPracticeRound('gehen',{seed:21});
const level={id:'lesen',level:2,token:'0000000000-0123456789abcdef01234567',picked:pickLevelRows(bank.get('lesen')[2]),
  results:Array(12).fill(1),i:11,feedback:true,objective:false,day:20813};
const guidedState={urlVersion:1,cursor:{kind:'task',id:'fahren'},performance:{sein:6}};
const fixture={
  [key]:guidedState,[roundKey]:guided,[mixKey]:{...blankMixed(),turn:1,cursor:{kind:'task',id:'gehen'},round:mixed,recent:['gehen'],visited:['gehen']},
  [levelsKey]:{version:1,verbs:{lesen:{l1:true}},active:level},[epochKey]:4,
};

const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||process.env.EDGE_PATH||undefined, args:['--no-sandbox']});
const errors=[];
const ctx=await browser.newContext({viewport:{width:320,height:850},isMobile:true,hasTouch:true});
await ctx.addInitScript(prefix=>{
  globalThis.fixtureWrites=[];
  for(const name of ['setItem','removeItem']){
    const original=Storage.prototype[name];
    Storage.prototype[name]=function(key,...args){
      if(key.startsWith(prefix))globalThis.fixtureWrites.push([name,key]);
      return original.apply(this,[key,...args]);
    };
  }
},prefix);
try{
  const page=await ctx.newPage(), peer=await ctx.newPage();
  for(const p of [page,peer])p.on('pageerror',e=>errors.push(e.message));
  await peer.goto(site+'blank.html');await page.goto(site+'blank.html');
  const seed=(values=fixture)=>peer.evaluate(input=>{
    for(const [key,value] of Object.entries(input)){
      if(value===null)localStorage.removeItem(key);
      else localStorage.setItem(key,JSON.stringify(value));
    }
  },values);
  const bytes=()=>peer.evaluate(prefix=>Object.entries(localStorage).filter(([k])=>k.startsWith(prefix)).sort(),prefix);
  const noWrites=async(before,p=page)=>{
    assert.deepEqual(await bytes(),before);
    assert.deepEqual(await p.evaluate(()=>globalThis.fixtureWrites),[]);
  };
  const view=(name,p=page)=>p.locator('body[data-verben-view="'+name+'"]').waitFor();
  const route=(mode,id,level)=>site+'verben/?fortsetzen='+mode+'&resume-verb='+id+(level?'&resume-level='+level:'');
  const requestLog=[];page.on('request',r=>requestLog.push(r.url()));
  const levelFetch=()=>requestLog.filter(u=>u.endsWith('/verb-levels-v1.json')).length;
  await seed();const before=await bytes();

  await page.goto(route('guided','fahren'));await view('flow');
  assert.match(await page.locator('#content').innerText(),/fahren.*5 von 11/s);
  await page.locator('button[data-action=roundAnswer]').first().waitFor();
  assert.equal(new URL(page.url()).search,'','the explicit entry is one shot');
  assert.equal(levelFetch(),0,'guided does not request level bank');
  await noWrites(before);
  await page.reload();await view('flow');await noWrites(before);
  await page.locator('.gv-nav button[data-action=home]').click();await view('home');
  await page.goBack();await view('flow');await page.goForward();await view('home');
  await noWrites(before);

  await page.setViewportSize({width:390,height:820});
  await page.goto(route('mixed','gehen'));await view('flow');
  assert.match(await page.locator('#content').innerText(),/Gemischt lernen.*gehen.*1 von 11/s);
  await page.locator('button[data-action=roundAnswer]').first().waitFor();
  assert.equal(levelFetch(),0,'mixed does not request level bank');
  await noWrites(before);

  await page.goto(route('level','lesen',2));await view('levelSession');
  await page.locator('[data-level-task="'+level.picked[11]+'"] [data-level-feedback]').waitFor();
  assert.equal(await page.locator('[data-level-result]').count(),0);
  assert.ok(levelFetch()>0);
  assert.equal(await page.evaluate(()=>JSON.stringify(history.state).includes('0123456789abcdef01234567')),false);
  await noWrites(before);
  await page.reload();await view('levelSession');await noWrites(before);

  await page.setViewportSize({width:1024,height:840});
  await page.goto(route('level','lesen',3));await view('home');
  await page.locator('[data-verb-resume-unavailable]').waitFor();
  await noWrites(before);
  await page.goto(route('guided','fahren')+'&verb=lesen');await view('home');
  await page.locator('[data-verb-resume-unavailable]').waitFor();
  await noWrites(before);
  await page.goto(site+'verben/?verb=lesen');await view('levelMenu');
  await page.locator('[data-level-verb=lesen]').waitFor();

  // A peer closes a matching level round between the initial snapshot and
  // delivery of the immutable catalogue. No new round may be started.
  await seed();
  let waiting, release;
  const started=new Promise(r=>{waiting=r;});
  await page.route('**/verben/data/verb-levels-v1.json',async r=>{
    waiting();await new Promise(resolve=>{release=resolve;});await r.continue();
  });
  await page.goto(route('level','lesen',2),{waitUntil:'domcontentloaded'});
  await started;
  await seed({[levelsKey]:{version:1,verbs:{lesen:{l1:true}}},[epochKey]:5});
  const changed=await bytes();release();
  await view('home');await page.locator('[data-verb-resume-unavailable]').waitFor();
  await noWrites(changed);
  await page.unroute('**/verben/data/verb-levels-v1.json');

  // A newer cross-tab guided round may not grade against the old visible task.
  await seed();
  await page.goto(route('guided','fahren'));await view('flow');
  await seed({[roundKey]:firstPracticeRound('fahren',{seed:33})});
  await page.locator('[data-verb-resume-unavailable]').waitFor();
  await noWrites(await bytes());

  // An import that changes the epoch after the round is visible triggers
  // the normal reload, without turning a stale Resume into an L1 migration.
  await seed();
  await page.goto(route('guided','fahren'));await view('flow');
  const reloaded=page.waitForEvent('domcontentloaded');
  await seed({[epochKey]:6,[levelsKey]:null});
  await reloaded;
  await page.locator('[data-verb-resume-unavailable]').waitFor();
  const afterImport=await bytes();
  assert.equal(afterImport.some(([key])=>key===levelsKey),false);
  await noWrites(afterImport);

  // A paused attempt is created by the real course controls.
  await seed();
  await peer.goto(site+'#ueben/pruefungstraining-modell-a');
  await peer.getByRole('button',{name:/Probeprüfung starten/}).click();
  await peer.locator('[data-exam-entry]').waitFor();
  await peer.getByRole('button',{name:/Unterbrechen|pausieren/i}).first().click();
  await peer.waitForFunction(()=>JSON.parse(localStorage.getItem('de-a1.exam-attempts.v1')??'null')?.current?.status==='paused');
  const paused=await bytes();
  await page.goto(route('guided','fahren'));
  await page.locator('[data-exam-shield]:not([hidden])').waitFor();
  assert.equal(await page.locator('body[data-verben-view=flow]').count(),0);
  await noWrites(paused);
  assert.deepEqual(errors,[]);
  console.log('Embedded Verben runtime: guided/reload/history at 320, mixed and exact 12/12 Level feedback at 390, Desktop invalid and normal verb menu, epoch/cross-tab stale guards, paused exam, unchanged storage.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
