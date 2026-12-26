import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {tapSettled} from './helpers/verb-browser-sync.mjs';
import {newGrammarTopics} from '../verben/modules/v20-grammar-registry.js';
import {grammarWordMeaning} from '../verben/modules/v20-grammar-exact-media.js';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const course=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const standalone=path.resolve(process.env.VERBEN_STANDALONE_ROOT??path.join(course,'../sol-r3-grammar-standalone'));
const topic=newGrammarTopics.find(t=>t.id==='trennbare-verben');
const mime={'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.mp3':'audio/mpeg','.wav':'audio/wav'};
const server=createServer(async(req,res)=>{
 try {
  const u=new URL(req.url,'http://localhost'), isCourse=u.pathname.startsWith('/kurs/');
  const prefix=isCourse?'/kurs/':'/stand/',root=isCourse?course:standalone;
  if(!u.pathname.startsWith(prefix))throw Error('prefix');
  let rel=decodeURIComponent(u.pathname.slice(prefix.length));if(!rel||rel.endsWith('/'))rel+='index.html';
  const file=path.resolve(root,rel);if(!file.startsWith(root+path.sep))throw Error('path');
  // Browser exercises the actual release bytes, including immutable course path.
  const bytes=await readFile(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store'}).end(bytes);
 } catch {res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const site='http://127.0.0.1:'+server.address().port;
let browser;
const orderIndex=topic.drills.findIndex(d=>d.id==='trennbar-satz-tag');
const writeIndex=topic.drills.findIndex(d=>d.id==='trennbar-frage-umform');
const listenIndex=topic.drills.findIndex(d=>d.listen);
const heard=topic.drills[listenIndex];
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const [label,embedded,base,width] of [['course',true,site+'/kurs/verben/',320],['standalone',false,site+'/stand/',390]]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true});
  try{
   const p=await ctx.newPage();p.setDefaultTimeout(25000);
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   const q=sel=>p.locator(sel);
   const hit=async sel=>{const l=q(sel);await l.waitFor();await tapSettled(l);};
   const result=q('.gv20-result');
   const exactURL=embedded?'https://mwolff13-git.github.io/a1-verben-web/'+heard.listen.clip:base+heard.listen.clip;
   let audioRequests=0;
   await p.route(exactURL,async r=>{
    ++audioRequests;
    if(embedded)await r.fulfill({status:200,contentType:'audio/mpeg',body:await readFile(path.join(standalone,heard.listen.clip))});
    else await r.continue();
   });
   await p.goto(base+'?grammatik=trennbare-verben',{waitUntil:'domcontentloaded'});
   await q('.gv20-head').filter({hasText:'Trennbare Verben'}).waitFor();
   await hit('[data-v20=begin]');
   const checkQuestion=async i=>{
    await q('.gv20-task-heading').filter({hasText:topic.drills[i].prompt.de}).waitFor();
    assert.equal(await result.count(),0);
    assert.equal(await q('[data-action=exerciseWord]').count(),0);
    assert.equal(await q('button button').count(),0);
   };
   const seek=async (from,to)=>{
    for(let i=from;i<to;i++){await checkQuestion(i);await hit('[data-v20=skip]');}
    await checkQuestion(to);
   };
   const word= (sentence,token)=>result.locator('[data-word-sentence='+JSON.stringify(sentence)+'][data-spoken='+JSON.stringify(token)+']').first();
   async function assertTip(sentence,token){
    const l=word(sentence,token);await l.waitFor();
    const id=await l.getAttribute('data-word-id'),expected=grammarWordMeaning(sentence,token,id);
    assert.ok(expected,token+' exact tip');
    await tapSettled(l);
    const tip=l.locator('..').locator('.gv-word-tip');await tip.waitFor();
    assert.equal(await l.getAttribute('aria-expanded'),'true');
    assert.ok((await tip.locator('[lang="zh-Hans"]').allTextContents()).includes(expected));
    await tapSettled(l);await tip.waitFor({state:'detached'});
   }
   // Correct multiple choice: authored explanation and correct choice now separate.
   await checkQuestion(0);
   const first=topic.drills[0];
   await hit('[data-v20=choose][data-v20-index="'+first.correct+'"]');
   await result.waitFor();assert.match(await result.innerText(),/Richtig/);
   assert.equal(await result.locator('.gv20-feedback-solutions li').count(),1);
   await assertTip(first.choices[first.correct].de,'aufstehen');
   await assertTip(first.explain.de,'stehe');await assertTip(first.explain.de,'auf');await assertTip(first.explain.de,'Vorsilben');
   assert.ok((await result.innerText()).includes(first.explain.zh));
   assert.equal(await q('button button').count(),0);
   await hit('[data-v20=next]');
   await seek(1,orderIndex);
   // Correct sentence order: the accepted sentence is a separate clickable row.
   const order=topic.drills[orderIndex],remaining=order.tokens.map((t,i)=>({t,i}));
   let suffix=order.answers[0];const ordered=[];
   while(suffix.length){
    const found=remaining.find(x=>suffix===x.t||suffix.startsWith(x.t+' '));assert.ok(found,suffix);
    ordered.push(found.i);remaining.splice(remaining.indexOf(found),1);suffix=suffix.slice(found.t.length).trimStart();
   }
   assert.equal(remaining.length,0);
   for(const i of ordered)await hit('[data-v20=pick][data-v20-index="'+i+'"]');
   await hit('[data-v20=check]');
   await result.waitFor();assert.match(await result.innerText(),/Richtig/);
   await assertTip(order.answers[0],'ein');
   await hit('[data-v20=next]');
   await seek(orderIndex+1,writeIndex);
   // Open writing: neutral comparison and both authored alternatives, never forced incorrect.
   const write=topic.drills[writeIndex];await q('textarea').fill('Meine eigene Antwort.');
   await hit('[data-v20=check]');await result.waitFor();assert.match(await result.innerText(),/Vergleiche deinen Satz/);
   assert.equal(await result.locator('.gv20-feedback-solutions li').count(),2);
   for(const solution of write.answers)await assertTip(solution,'Holst');
   await hit('[data-v20=next]');await seek(writeIndex+1,listenIndex);
   // Hearing gate: no transcript/tips before actual exact playback and answer.
   const choices=q('[data-v20=choose]');assert.equal(await choices.first().isEnabled(),false);
   assert.ok(!(await q('#content').innerText()).includes(heard.listen.text));
   await hit('[data-v20=listen]');
   await q('.gv20-listening [role=status]').filter({hasText:'jetzt antworten'}).waitFor({timeout:30000});
   assert.equal(await choices.first().isEnabled(),true);
   assert.equal(await result.count(),0);assert.equal(await q('[data-action=exerciseWord]').count(),0);
   await hit('[data-v20=choose][data-v20-index="'+heard.correct+'"]');await result.waitFor();
   assert.match(await result.innerText(),/Richtig/);assert.ok((await result.innerText()).includes(heard.listen.text));assert.ok(audioRequests>=1);
   await assertTip(heard.explain.de,'stehst');
   await assertTip(heard.choices[heard.correct].de,'stehst');
   // The authored bilingual instructional explanation remains visible when
   // optional translations are switched off; all exact tips remain usable.
   // The standalone translation control is in the real settings disclosure;
   // the course presents the same control directly in its toolbar.
   const setTranslations=async enabled=>{
    const settings=q('#gv-settings'),summary=settings.locator(':scope > summary'),control=q('#showZh');
    if(!embedded&&await settings.getAttribute('open')===null)await summary.tap();
    await control.waitFor({state:'visible'});
    if(enabled)await control.check();else await control.uncheck();
    assert.equal(await control.isChecked(),enabled);
    if(!embedded){
     if(await settings.getAttribute('open')!==null)await summary.tap();
     assert.equal(await settings.getAttribute('open'),null);
    }
   };
   await setTranslations(false);assert.ok((await result.innerText()).includes(heard.explain.zh));
   await assertTip(heard.explain.de,'auf');
   await setTranslations(true);
   assert.equal(await q('button button').count(),0);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'viewport overflow');
   assert.deepEqual(errors,[]);
   console.log('R3 GDEEP01 '+label+': exact choice/explain/order/writing alternatives and real audio gate, Chinese-toggle and tips verified at '+width+'px');
  }finally{await ctx.close();}
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
