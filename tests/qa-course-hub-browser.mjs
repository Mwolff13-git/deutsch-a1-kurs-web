// Targeted QA against the real immutable course entry and embedded Verben.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {loadCourseVerbMetadata} from '../modules/study/course-verb-metadata.js';
import {firstPracticeRound} from '../verben/modules/verb-eleven-round.js';
import {blankMixed,MIXED_KEY} from '../verben/modules/v18-mixed.js';
import {createLevelBank,pickLevelRows} from '../verben/modules/verb-level-model.js';
import {LEVELS_KEY} from '../verben/modules/verb-level-store.js';
import {GUIDED_KEY,VERB_ROUND_KEY,VERB_NAVIGATION_EPOCH_KEY} from '../verben/modules/verb-passive-progress.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(process.argv[2]||'.'),mount='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain'};
const server=createServer(async(req,res)=>{
  try{
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(!pathname.startsWith(mount))throw Error('not a course path');
    let name=decodeURIComponent(pathname.slice(mount.length));
    if(!name||name.endsWith('/'))name+='index.html';
    const filename=path.resolve(root,name);
    if(!filename.startsWith(root+path.sep))throw Error('outside course');
    const payload=await readFile(filename);
    res.writeHead(200,{'Content-Type':(mime[path.extname(name)]||'application/octet-stream')+'; charset=utf-8',
      'Cache-Control':name.startsWith('_lernnetz/')?'public,max-age=31536000,immutable':'no-cache'}).end(payload);
  }catch{res.writeHead(404).end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port+mount;
const release=JSON.parse(await readFile(path.join(root,'lernnetz-release.json'),'utf8'));
const warmHtml=process.env.HUB_PUBLIC_HTML?await readFile(process.env.HUB_PUBLIC_HTML,'utf8'):null;
const read=async(url,kind)=>{const raw=await readFile(url,'utf8');return kind==='json'?JSON.parse(raw):raw;};
const meta=await loadCourseVerbMetadata(read),ids=meta.verbs.map(v=>v.id);
const bank=createLevelBank(await read(new URL('../verben/data/verb-levels-v1.json',import.meta.url),'json'),ids);
const guided=firstPracticeRound('fahren',{seed:13});
guided.main=[true,false,true,true];
const mixed=firstPracticeRound('gehen',{seed:21});
const level2=pickLevelRows(bank.get('lesen')[2]),level3=pickLevelRows(bank.get('lesen')[3]);
const active=level=>({id:'lesen',level,token:'0000000000-0123456789abcdef01234567',
  picked:level===2?level2:level3,i:0,results:[],feedback:false,objective:false,day:20813});
const levelState=level=>({version:1,verbs:{lesen:{l1:true,2:{best:11,latest:11,rounds:1,errors:[level2[1]],errorSlots:[2],picked:level2,day:20813}}},active:active(level)});
const prefix='a1-kurs:verben:', slots={
  [GUIDED_KEY]:{urlVersion:1,cursor:{kind:'task',id:guided.id}},
  [VERB_ROUND_KEY]:guided,
  [MIXED_KEY]:{...blankMixed(),turn:1,cursor:{kind:'task',id:mixed.id},round:mixed,recent:[mixed.id],visited:[mixed.id]},
  [LEVELS_KEY]:levelState(2),
  [VERB_NAVIGATION_EPOCH_KEY]:3,
};
const snapshot=p=>p.evaluate(prefix=>Object.fromEntries(Object.entries(localStorage).filter(([key])=>key.startsWith(prefix)).sort()),prefix);
const seed=(p,data)=>p.evaluate(({prefix,data})=>{
  for(const [k,v] of Object.entries(data))if(v===null)localStorage.removeItem(prefix+k);else localStorage.setItem(prefix+k,JSON.stringify(v));
},{prefix,data});
const params=href=>Object.fromEntries(new URL(href,base).searchParams);
const practiceLink=p=>p.getByRole('link',{name:'Zur Übungsauswahl · 返回练习选择',exact:true});
const scope=p=>p.locator('[data-course-verb-resumes]');
const actions=p=>scope(p).locator('a');
const practiceHeading=p=>p.locator('#course-free-practice');
async function focusedVisible(p){
  await p.waitForFunction(()=>document.activeElement?.id==='course-free-practice');
  assert.ok(await p.evaluate(()=>{
    const h=document.querySelector('#course-free-practice').getBoundingClientRect();
    const box=document.querySelector('.course-module-grid a').getBoundingClientRect();
    const nav=document.querySelector('[data-course-nav]').getBoundingClientRect();
    return h.top>=0&&h.bottom<box.top&&box.top<nav.top-44&&document.documentElement.scrollWidth<=innerWidth+2;
  }),'focussed heading and first actual tile are visible above navigation');
  assert.equal(await p.locator('[data-course-link=start]').getAttribute('aria-current'),'page');
}
const configuredWidths=(process.env.HUB_BROWSER_WIDTHS??'320,390,1280').split(',').map(Number);
try{
 for(const width of configuredWidths){
  const mobile=width<400,browser=await chromium.launch({executablePath:process.env.CHROMIUM??process.env.EDGE_PATH,args:['--no-sandbox']});
  try{
   const context=await browser.newContext({viewport:{width,height:mobile?770:860},isMobile:mobile,hasTouch:mobile});
   const p=await context.newPage(), errors=[], requests=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(r.url()));
   p.setDefaultTimeout(18_000);
   await p.goto(base+'#start');
   await p.locator('[data-verb-progress=verben]').filter({hasText:/0 \/ 152/}).waitFor();
   assert.equal(await actions(p).count(),0);
   assert.equal(await scope(p).isVisible(),false,'empty resume section takes no space');
   assert.equal(await practiceHeading(p).evaluate(h=>h===document.activeElement),false);
   assert.ok(!requests.some(url=>url.endsWith('/verb-levels-v1.json')||url.endsWith('/verb-vertiefung-v1.json')));
   const regular=await p.locator('.course-hero .study-resume-action').getAttribute('href');
   assert.equal(await p.getByRole('link',{name:'Thema oder Übung finden · 搜索主题或练习'}).count(),0);
   assert.equal(await p.locator('a[href*="netz-suche="]').count(),0);
   const wide=p.locator('.course-wide-grid > a');
   assert.deepEqual(await wide.evaluateAll(links=>links.map(a=>a.dataset.moduleAccent)),
     ['ueben','lernnetz','pruefungen','einstellungen']);
   for(const [id,href] of [['ueben','#ueben'],['einstellungen','#einstellungen']]){
     const card=wide.and(p.locator('[data-module-accent="'+id+'"]'));
     assert.equal(await card.getAttribute('href'),href);
     assert.equal(await card.locator('svg.course-icon path').count(),2);
     assert.ok(await card.evaluate(a=>a.getBoundingClientRect().width===a.parentElement.getBoundingClientRect().width));
     if(mobile)await card.tap();else {await card.focus();await p.keyboard.press('Enter');}
     await p.waitForFunction(hash=>location.hash===hash,href);
     if(id==='ueben')await p.getByRole('searchbox').waitFor();
     else await p.getByRole('button',{name:/Lernstand exportieren/}).waitFor();
     await p.goBack();await p.locator('.course-wide-grid').waitFor();
   }
   for(const [route,query] of [['ueben','Essen'],['modul/wortschatz','Brot'],['modul/hoeren','Montag'],['modul/satzbau','ich'],['modul/zahlen','Uhr']]){
    await p.goto(base+'#'+route);
    const oldInput=p.getByRole('searchbox');await oldInput.fill(query);
    const jump=practiceLink(p);
    assert.equal(await jump.getAttribute('href'),'#start/freies-ueben',route);
    if(mobile)await jump.tap();else {await jump.focus();await p.keyboard.press('Enter');}
    await focusedVisible(p);assert.ok(p.url().endsWith('#start/freies-ueben'));
    if(!mobile){
      await p.keyboard.press('Tab');
      assert.equal(await p.evaluate(()=>document.activeElement?.dataset.moduleAccent),'wortschatz');
    }
    await p.goBack();
    await p.waitForFunction(query=>document.querySelector('#inhalt input[type=search]')?.value===query,query);
    assert.equal(await oldInput.inputValue(),query,route+' Back retains the search state');
   }
   await p.goto(base+'#start/freies-ueben',{waitUntil:'domcontentloaded'});await focusedVisible(p);
   await p.goto(base+'#start/freies-ueben/sicher-nicht');
   await practiceHeading(p).waitFor();
   await p.waitForFunction(()=>document.activeElement?.id!=='course-free-practice');
   await p.goto(base+'#pruefungen');
   await p.getByRole('heading',{name:/Prüfungen/}).first().waitFor();
   assert.equal(await practiceHeading(p).count(),0);
   await p.goto(base+'#start');
   await p.locator('[data-verb-progress=verben]').filter({hasText:/0 \/ 152/}).waitFor();
   const discovery=await snapshot(p);
   assert.deepEqual(discovery,{},'passive Start and D routes did not write verb state');
   const peer=await context.newPage();await peer.goto(base);
   await seed(peer,slots);
   await scope(p).waitFor();
   await p.waitForFunction(()=>document.querySelectorAll('[data-course-verb-resumes] a').length===3);
   assert.equal(await p.locator('.course-hero .study-resume-action').getAttribute('href'),regular,'primary course continue unchanged');
   assert.ok(await scope(p).locator('a').nth(0).evaluate(a=>a.closest('[data-course-verb-resumes]').previousElementSibling.classList.contains('course-hero')));
   assert.equal(await scope(p).locator('a a, button').count(),0);
   assert.ok(requests.some(url=>url.includes('/_lernnetz/'+release.version+'/')&&url.endsWith('/verb-levels-v1.json')));
   assert.deepEqual(await actions(p).evaluateAll(links=>links.map(a=>Object.fromEntries(new URL(a.href).searchParams))),[
     {fortsetzen:'guided','resume-verb':'fahren'},
     {fortsetzen:'mixed','resume-verb':'gehen'},
     {fortsetzen:'level','resume-verb':'lesen','resume-level':'2'},
   ]);
   assert.match(await actions(p).nth(0).innerText(),/fahren.*4 \/ 11/s);
   assert.match(await actions(p).nth(1).innerText(),/gehen.*0 \/ 11/s);
   assert.match(await actions(p).nth(2).innerText(),/Level 2.*lesen.*0 \/ 12/s);
   assert.equal(await actions(p).count(),3);
   const accepted=await snapshot(p);
   for(const [mode,assertion] of [['guided','[data-action=roundAnswer]'],['mixed','[data-action=roundAnswer]'],
     ['level','[data-level-form]']]){
    const action=actions(p).and(p.locator('a[href*="fortsetzen='+mode+'"]'));
    assert.equal(await action.count(),1);
    await action.click();
    await p.locator('#content '+assertion).first().waitFor();
    assert.equal(new URL(p.url()).searchParams.has('fortsetzen'),false,'one-time verb marker consumed');
    assert.deepEqual(await snapshot(p),accepted,'navigation never rewrites the verb state');
    await p.goBack();
    await scope(p).waitFor();
    await p.waitForFunction(()=>document.querySelectorAll('[data-course-verb-resumes] a').length===3);
   }
   await seed(peer,{[LEVELS_KEY]:levelState(3)});
   const l3=actions(p).and(p.locator('a[href*="resume-level=3"]'));await l3.waitFor();
   assert.match(await l3.innerText(),/Level 3.*0 \/ 12/s);
   const stale=await l3.getAttribute('href');
   await seed(peer,{[LEVELS_KEY]:null,[VERB_NAVIGATION_EPOCH_KEY]:4});
   await l3.waitFor({state:'detached'});
   await p.goto(new URL(stale,base).href);
   await p.locator('[data-verb-resume-unavailable]').waitFor();
   const updated=await snapshot(p);
   assert.equal(updated[prefix+LEVELS_KEY],undefined);
   assert.equal(updated[prefix+VERB_NAVIGATION_EPOCH_KEY],'4');
   await p.goto(base+'#fortschritt');
   await p.locator('[data-verb-progress=verben]').filter({hasText:/Level 1/}).waitFor();
   assert.equal(await scope(p).count(),0);
   await p.goto(base+'#start/freies-ueben');
   await actions(p).first().waitFor();await focusedVisible(p);
   await seed(peer,{[VERB_ROUND_KEY]:null,[MIXED_KEY]:'invalid'});
   await scope(p).waitFor({state:'hidden'});
   assert.equal(await actions(p).count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS '+width+' px: exact five return links/Back/focus, normal routes, Start-only passive, guided/mixed/L2 navigation, L3 update, stale guard, local bytes.');
   if(width===390){
    // The completed response of a pending optional bank must not restore
    // Resume links after another same-origin tab starts a practice exam.
    await seed(peer,slots);
    const slow=await context.newPage();
    let started,releaseGate;
    const requested=new Promise(done=>{started=done;});
    const gate=new Promise(done=>{releaseGate=done;});
    await slow.route('**/verb-levels-v1.json*',async route=>{started();await gate;await route.continue();});
    try{
     await slow.goto(base,{waitUntil:'domcontentloaded'});
     await practiceHeading(slow).waitFor({timeout:30_000});
     const reached=await Promise.race([requested.then(()=>true),slow.waitForTimeout(25_000).then(()=>false)]);
     assert.ok(reached,'level bank not requested after real Start mounted: '+JSON.stringify({
       href:slow.url(),course:(await slow.locator('#inhalt').innerText()).slice(0,500),
     }));
     await peer.goto(base+'#ueben/pruefungstraining-modell-a');
     await peer.getByRole('button',{name:/Probeprüfung starten/}).click();
     await peer.locator('[data-exam-entry]').waitFor();
     await slow.locator('#inhalt').filter({hasText:/Probeprüfung/}).waitFor();
     assert.equal(await scope(slow).count(),0);
     const delivered=slow.waitForResponse(response=>response.url().endsWith('/verb-levels-v1.json'));
     releaseGate();await delivered;
     assert.equal(await scope(slow).count(),0);
     console.log('PASS 390 px: cross-tab exam wins over the delayed verb-bank response.');
    }finally{releaseGate();}
   }
   if(width===1280&&warmHtml){
    const cached=await browser.newContext();
    const prior=await cached.newPage(),previousRequests=[];
    prior.on('request',r=>previousRequests.push(r.url()));
    await prior.route(base+'?qa-old=1',route=>route.fulfill({contentType:'text/html',body:warmHtml}));
    await prior.goto(base+'?qa-old=1');
    await prior.getByRole('group',{name:'Lesen und Schreiben · 阅读与写作'}).waitFor();
    assert.ok(previousRequests.some(url=>url.includes('/_lernnetz/5e398575aa0fe9cb1ad02a16/modules/study/app.js')));
    await cached.close();
    console.log('PASS 1280 px: exact previous public HTML still loads its immutable runtime.');
   }
  }finally{await browser.close();}
 }
}finally{await new Promise(done=>server.close(done));}
