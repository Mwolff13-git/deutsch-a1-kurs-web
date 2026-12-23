import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCourseSiteBackup,loadVerbBackupCorpus} from '../modules/study/course-site-backup.js';
import {createLearningProgress} from '../modules/study/learning-progress-v2.js';
import {importScopeCopy} from '../modules/study/course-settings.js';
import {CLOCK_PROGRESS_KEY} from '../modules/study/course-clock-progress.js';
import {persons} from '../verben/modules/v16-round-model.js';
import {practicePrompt,firstPracticeRound} from '../verben/modules/verb-eleven-round.js';
import {roundMarkup} from '../verben/modules/v16-round-view.js';
import {conjugationRows} from '../verben/modules/v21-conjugation.js';
import {restorableCourseRoute} from '../verben/modules/course-entry.js';

const corpus=await loadVerbBackupCorpus(async (url,type)=>{
 const body=await readFile(url,'utf8');return type==='json'?JSON.parse(body):body;
});
const NOW=Date.parse('2026-12-23T03:00:00Z'),prefix='a1-kurs:verben:',mastery=prefix+'a1-verben-v2';
const clock={version:1,lessons:{'halb-acht':{attempts:6,correct:4}}};
function fixture(initial={},opts={}){
 const data=new Map(Object.entries(initial));
 const storage={get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
 const backup=createCourseSiteBackup({storage,examState:()=>({ok:true,current:null}),coordinate:operation=>Promise.resolve(operation()),loadVerbs:()=>corpus,now:()=>NOW,...opts});
 const course=createLearningProgress({storage,now:()=>NOW});
 return {storage,backup,course,dump:()=>Object.fromEntries(data)};
}
test('EI02: healthy clock + course remain exportable when verb store is corrupt; import omits verbs',async()=>{
 const source=fixture({[mastery]:'null',[CLOCK_PROGRESS_KEY]:JSON.stringify(clock)});
 assert.ok(source.course.record('finder-01/good','correct').ok);
 const before=source.dump(),file=await source.backup.exportBackup();
 assert.equal(file.ok,true);assert.equal(file.scope,'partial');
 assert.deepEqual(file.included,['course','clock']);assert.deepEqual(file.omitted,['verbs']);
 const doc=JSON.parse(file.json);assert.equal(doc.format,'a1-kurs-website-lernstand-teil');assert.deepEqual(doc.domains.clock,clock);
 assert.equal(doc.domains.verbs,undefined);assert.deepEqual(source.dump(),before);
 const target=fixture({[mastery]:'{"sein":true}','deutsch-a1-web.clock.v1':'keep'});
 const preview=await target.backup.previewImport(file.json);assert.equal(preview.verbs,null);assert.equal(preview.clock,1);
 assert.ok((await preview.apply()).ok);assert.equal(target.storage.getItem(mastery),'{"sein":true}');assert.equal(target.storage.getItem('deutsch-a1-web.clock.v1'),'keep');
 assert.deepEqual(JSON.parse(target.storage.getItem(CLOCK_PROGRESS_KEY)),clock);
 assert.equal(target.course.snapshot().records.get('finder-01/good').result,'correct');
});
test('EI02: corrupt clock never prevents healthy course/verbs recovery and omitted clock remains unchanged',async()=>{
 const source=fixture({[mastery]:'{"haben":true}',[CLOCK_PROGRESS_KEY]:'{"version":99}'});
 const before=source.dump(),file=await source.backup.exportBackup();
 assert.equal(file.scope,'partial');assert.deepEqual(file.included,['course','verbs']);assert.deepEqual(file.omitted,['clock']);
 assert.deepEqual(source.dump(),before);const target=fixture({[CLOCK_PROGRESS_KEY]:JSON.stringify(clock)});
 const preview=await target.backup.previewImport(file.json);assert.equal(preview.clock,undefined);assert.ok((await preview.apply()).ok);
 assert.deepEqual(JSON.parse(target.storage.getItem(CLOCK_PROGRESS_KEY)),clock);assert.equal(target.storage.getItem(mastery),'{"haben":true}');
 const doc=JSON.parse(file.json);
 for(const bad of [{...doc,domains:{}},{...doc,domains:{...doc.domains,clock:null}},{...doc,domains:{other:{}}},{...doc,unknown:true},{...doc,domains:{clock:{version:1,lessons:{bad:{attempts:1,correct:1}}}}}]){
  assert.deepEqual(await target.backup.previewImport(JSON.stringify(bad)),{ok:false,reason:'backup'});
 }
});
test('EI02: partial import and recovery still require exam coordination, valid scope and current preview',async()=>{
 let active=false,coordinated=0;
 const target=fixture({[CLOCK_PROGRESS_KEY]:JSON.stringify(clock),[mastery]:'null'},
  {examState:()=>({ok:true,current:active?{}:null}),coordinate:op=>{coordinated++;return Promise.resolve(op());}});
 const partial=await target.backup.exportBackup();assert.equal(coordinated,1);
 const preview=await target.backup.previewImport(partial.json);
 active=true;assert.deepEqual(await target.backup.exportBackup(),{ok:false,reason:'exam'});assert.deepEqual(await preview.apply(),{ok:false,reason:'exam'});
 active=false;target.storage.setItem(CLOCK_PROGRESS_KEY,JSON.stringify({version:1,lessons:{}}));
 assert.deepEqual(await preview.apply(),{ok:false,reason:'changed'});
});
test('UI03: import preview distinguishes replacement/merge/older omissions and local standalone scope',()=>{
 const lines=importScopeCopy({course:1,verbs:2,clock:1});
 assert.match(lines[1][0],/ersetzt.*zusammengeführt.*älteren Dateien.*erhalten/);
 assert.match(lines[1][1],/替换.*合并.*缺少.*保留/);
 assert.match(lines[2][0],/eigenständige Uhr bleibt unverändert/);
});
const esc=x=>String(x);
const ui={esc,words:(z,d)=>d+' · '+z,title:(z,d)=>'<h2>'+d+'</h2>',note:(z,d)=>'<p>'+d+'</p>',action:()=>'',hasAudio:()=>false};
test('VG01 and UI02: all restricted person prompts use authored grammatical person for feedback, stable positions remain distinct',()=>{
 for(const id of ['regnen','dauern','weh-tun','lernen']){
  const verb=corpus.verbs.find(v=>v.id===id),entry=corpus.exercises.get(id);
  for(let pos=0;pos<6;pos++){
   const round=firstPracticeRound(id,{seed:42});round.main=Array(pos).fill(true);const item=practicePrompt(round,verb,entry),actual=entry.rounds[pos].person;
   assert.equal(item.person,pos);assert.equal(item.actualPerson,actual);
   const before=roundMarkup(verb,item,{feedback:null},ui,false);
   assert.match(before,/<details class="gv-translation">/);
   const correct=roundMarkup(verb,item,{feedback:{choice:item.answer,ok:true}},ui,false);
   assert.ok(correct.includes('Das Subjekt steht hier für „'+persons[actual]+'“'));
   const choice=item.options.find(a=>a!==item.answer);
   if(choice){
    const incorrect=roundMarkup(verb,item,{feedback:{choice,ok:false}},ui,false);
    assert.ok(incorrect.includes(id==='regnen'?'dritte Person Singular':'Das Subjekt verlangt die Form für '+persons[actual]));
   }
  }
 }
});
test('historical reflexive reconciliation keeps exact finite exercise answers and teaches real reflexive table',()=>{
 const v=corpus.verbs.find(x=>x.id==='entschuldigen');assert.equal(v.reflexive,true);
 assert.deepEqual(v.showForms,['entschuldige mich','entschuldigst dich','entschuldigt sich','entschuldigen uns','entschuldigt euch','entschuldigen sich']);
 assert.equal(corpus.exercises.get(v.id).rounds[0].first.answer,'entschuldige');
 const html=conjugationRows(v,corpus.exercises.get(v.id).notes,{esc});
 assert.match(html,/data-spoken="mich" data-exact-audio=""/);
 assert.doesNotMatch(html,/data-spoken="entschuldige mich"/);
});
test('VG02: grouped grammar routes restore only known bounded scopes',()=>{
 const context={epoch:1,verbs:new Map(),grammar:new Map()};
 for(const scope of ['all','v17-1','v17-8','artikel']){
  assert.equal(restorableCourseRoute({view:'legacy',epoch:1,exerciseView:'grammar:'+scope,routeKey:'legacy:grammar:'+scope},context),true);
 }
 assert.equal(restorableCourseRoute({view:'legacy',epoch:1,exerciseView:'grammar:unknown',routeKey:'legacy:grammar:unknown'},context),false);
});

test('course level history accepts only genuine canonical menus and current saved active token',()=>{
 const levelToken=NOW.toString(36).padStart(10,'0')+'-0123456789abcdef01234567', levelVerb='fahren';
 const context={epoch:4,verbs:new Map([[levelVerb,{}],['gehen',{}]]),grammar:new Map(),levels:{
  verbs:{fahren:{l1:true}},active:{id:levelVerb,token:levelToken}}};
 const day={view:'levelDay',routeKey:'levelDay',epoch:4};
 const menu={view:'levelMenu',routeKey:'level-menu:'+levelVerb,levelVerb,epoch:4};
 const session={view:'levelSession',routeKey:'level-session:'+levelToken,levelVerb,levelToken,epoch:4};
 for(const e of [day,menu,session])assert.equal(restorableCourseRoute(e,context),true);
 for(const e of [{...menu,levelVerb:'gehen',routeKey:'level-menu:gehen'},
   {...menu,levelVerb:'unknown',routeKey:'level-menu:unknown'},
   {...menu,routeKey:'overview'}, {...session,levelVerb:'gehen'},
   {...session,levelToken:'deadbeef',routeKey:'level-session:deadbeef'},
   {...session,epoch:3},{...session,view:'levelResult'}])assert.equal(restorableCourseRoute(e,context),false);
 assert.equal(restorableCourseRoute(session,{...context,levels:{verbs:context.levels.verbs}}),false);
});
