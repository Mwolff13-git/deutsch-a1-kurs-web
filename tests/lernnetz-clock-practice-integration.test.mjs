import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {CLOCK_PROGRESS_KEY,CLOCK_LESSON_IDS,readClockProgress,validateClockProgress} from '../modules/study/course-clock-progress.js';
import {networkReturnHref} from '../modules/study/network-return-route.js';
import {resolveCourseDialogueAudio} from '../uhr/modules/course-clock-practice-audio.js';
import {CLOCK_PACKAGES,getLessonOrder} from '../uhr/modules/clock-packages.js';
import {validateDialogueCatalogue,createPracticeRound,makeTimePool,selectTimeRound} from '../uhr/modules/clock-practice-model.js';
const read=path=>readFile(new URL('../'+path,import.meta.url));
const json=async path=>JSON.parse(await read(path));
const base=new URL('https://example.test/deutsch-a1-kurs-web/');
test('all 14 course lesson identities remain canonical; navigation orders lesson 13 before 12 without changing progress keys',async()=>{
 const reg=await json('uhr/inhalte/module.json');
 const lessons=await Promise.all(reg.modules[0].lessons.map(p=>json('uhr/inhalte/'+p)));
 assert.deepEqual(lessons.map(l=>l.id),CLOCK_LESSON_IDS);
 assert.equal(CLOCK_PACKAGES.length,4);
 assert.deepEqual(getLessonOrder(lessons),[0,1,2,3,4,5,6,7,8,9,10,12,11,13]);
 assert.deepEqual(CLOCK_PACKAGES.flatMap(p=>p.ids),getLessonOrder(lessons).map(i=>lessons[i].id));
});
test('verified course dialogue media resolve to same-origin roots and match actual bytes; traversal, external host and wrong digest fail closed',async()=>{
 const data=await json('uhr/inhalte/uhr-dialog-quiz.json'),stimuli=validateDialogueCatalogue(data);
 assert.ok(stimuli.length>=13);
 const previews=[base,new URL('https://example.test/'),new URL('https://private.chatgpt.site/')];
 let reused=0;
 for(const s of stimuli)for(const asset of Object.values(s.audio)){
  if(!asset?.sha256)continue;
  const resolution=resolveCourseDialogueAudio(asset,base);
  assert.ok(resolution,'audio available for '+s.id);const u=new URL(resolution);
  assert.equal(u.origin,base.origin);
  for(const preview of previews){const url=new URL(resolveCourseDialogueAudio(asset,preview));assert.equal(url.origin,preview.origin);assert.ok(url.pathname.startsWith(preview.pathname));}
  const physical=decodeURIComponent(u.pathname.slice(base.pathname.length));
  const bytes=await read(physical);
  assert.equal(bytes.length,asset.bytes,s.id);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256,s.id);
  if(physical.startsWith('medien/lernen/'))reused++;
 }
 assert.ok(reused>=26);
 const hash='a'.repeat(64),asset={sha256:hash,bytes:123,url:`medien/lernen/${hash}.wav`};
 for(const bad of ['https://another.test/'+asset.url,'../'+asset.url,asset.url+'?other=1','medien/lernen/'+('b'.repeat(64))+'.wav','medien/lernen/'+hash+'.mp3','medien/uhr-dialog/../'+hash+'.mp3'])assert.equal(resolveCourseDialogueAudio({...asset,url:bad},base),null,bad);
 assert.equal(resolveCourseDialogueAudio({...asset,url:'medien/uhr-dialog/'+hash+'.mp3'},base),base.href+'uhr/medien/uhr-dialog/'+hash+'.mp3');
});
test('all new practice round scores are local memory only; legacy imported clock counters remain exact',async()=>{
 const imported={version:1,lessons:{'halb-acht':{attempts:3,correct:2},'uhr-unterwegs':{attempts:1,correct:0}}};
 assert.deepEqual(JSON.parse(JSON.stringify(validateClockProgress(imported))),imported);
 const original=JSON.stringify(imported),writes=[],storage={getItem:key=>key===CLOCK_PROGRESS_KEY?original:null,setItem:(...args)=>writes.push(args)};
 const pool=makeTimePool(await json('uhr/medien/freie-uhr/index.json'),3,'time-expression');
 const items=selectTimeRound(pool,6,()=>0.314159),round=createPracticeRound(items);
 assert.equal(round.submit(items[0].id,[true]),true);
 assert.equal(round.submit(items[0].id,[true]),false);
 assert.equal(round.submit(items[1].id,[true,false]),false);
 assert.equal(round.summary().correct,1);
 const dialogue=(await json('uhr/inhalte/uhr-dialog-quiz.json')).stimuli[0];
 const dialog=createPracticeRound([dialogue]);
 assert.equal(dialog.submit(dialogue.id,[true]),false);
 const all=dialogue.questions.map(()=>true);
 assert.ok(dialog.submit(dialogue.id,all));assert.equal(dialog.submit(dialogue.id,all),false);
 assert.equal(dialog.summary().correct,all.length);
 assert.equal(dialog.summary().complete,1);
 assert.deepEqual(JSON.parse(JSON.stringify(readClockProgress(storage))),imported);assert.deepEqual(writes,[]);
});
test('native exam guards, V3 return link, course backup and runtime scope remain separated',async()=>{
 const ui=(await read('uhr/modules/clock-ui.js')).toString(),practice=(await read('uhr/modules/clock-practice-ui.js')).toString(),html=(await read('uhr/index.html')).toString();
 assert.match(html,/data-exam-blocked/);assert.match(html,/data-exam-shield/);
 assert.ok(html.indexOf('modules/study/exam-page-shield.js')<html.indexOf('uhr/modules/clock-ui.js'));
 assert.match(ui,/readExamState\(\)/);assert.match(ui,/watchExamState\(protect\)/);assert.match(ui,/allowed:permitted,signal:controller.signal,base,resolveDialogueAudio:/);
 assert.match(ui,/controller.abort\(\);screen\?\.dispose\(\)/);assert.doesNotMatch(practice,/\blocalStorage\b|\bsessionStorage\b|recordAnswer\(|CLOCK_PROGRESS_KEY/);
 assert.match((await read('modules/study/course-site-backup.js')).toString(),/domainNames=\['course','verbs','clock'\]/);
 const current=base.href+'uhr/?netz-ursprung=all&netz-gruppen=v2-voll&netz-schritte=v3&netz-gesten=b';
 const ret=new URL(networkReturnHref('../faehigkeiten-baum.html',current));
 assert.equal(ret.searchParams.get('netz-schritte'),'v3');assert.equal(ret.searchParams.get('netz-gruppen'),'v2-voll');assert.equal(ret.searchParams.get('netz-gesten'),'b');assert.equal(ret.searchParams.get('netz-v4'),'all');
});
