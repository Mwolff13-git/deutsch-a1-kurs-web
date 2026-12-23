import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createLearningProgress} from '../modules/study/learning-progress-v2.js';
import {createCourseSiteBackup,loadVerbBackupCorpus} from '../modules/study/course-site-backup.js';
import {courseRoute,courseNavPosition} from '../modules/study/course-dashboard-model.js';
import {examStateKey} from '../modules/study/exam-attempts.js';
import {importScopeCopy,renderCourseSettings} from '../modules/study/course-settings.js';
import {blank} from '../verben/modules/learning-model.js';
import {blankMixed} from '../verben/modules/v18-mixed.js';
import {LEVELS_KEY} from '../verben/modules/verb-level-store.js';

const NOW=Date.parse('2026-12-22T02:00:00Z');
const prefix='a1-kurs:verben:', mastery='a1-verben-v2', epoch='a1-verben-navigation-epoch-v16';
const corpus=await loadVerbBackupCorpus(async (url,type)=>{
  const text=await readFile(url,'utf8');return type==='json'?JSON.parse(text):text;
});
function browserStorage(initial={}){
  const data=new Map(Object.entries(initial));
  return {get length(){return data.size;},key:i=>[...data.keys()][i]??null,
    getItem:k=>data.get(k)??null,setItem(k,v){data.set(k,String(v));},
    removeItem(k){data.delete(k);},dump:()=>Object.fromEntries(data)};
}
function fixture(storage=browserStorage(), opts={}){
  return {storage, course:createLearningProgress({storage,now:()=>NOW}),
    transfer:createCourseSiteBackup({storage,examState:()=>({ok:true,current:null}),
      coordinate:operation=>Promise.resolve(operation()),loadVerbs:()=>corpus,now:()=>NOW,...opts})};
}
const record=(f,id,result='learned')=>assert.ok(f.course.record(id,result).ok);
function sample(){
  const f=fixture();
  record(f,'lernweg-tag-01/first');
  record(f,'pruefungstraining-gesamt/no-export');
  f.storage.setItem(prefix+mastery,JSON.stringify({sein:true}));
  f.storage.setItem(examStateKey,'not included');
  return f;
}
function packed(source){
  return source.transfer.exportBackup().then(x=>{assert.equal(x.ok,true);return x.json;});
}

test('Einstellungen is directly addressable under Fortschritt',()=>{
  assert.equal(courseRoute('#einstellungen').page,'einstellungen');
  assert.deepEqual(courseNavPosition(courseRoute('#einstellungen')),['fortschritt',false]);
});

test('validator builds all 152 real verb exercise definitions',async()=>{
  assert.equal(corpus.verbs.length,152);
  assert.equal(corpus.exercises.size,152);
  const source=await readFile(new URL('../verben/modules/legacy.js',import.meta.url),'utf8');
  const base=[...source.split('const verbs=[')[1].split('\n];')[0].matchAll(/^\['([^']+)','[^']*',\[([^\]]+)\],/gm)];
  assert.equal(base.length,20);
  for(const [_,name,list] of base){
    const forms=[...list.matchAll(/'([^']+)'/g)].map(match=>match[1]);
    assert.deepEqual(corpus.verbs.find(verb=>verb.id===name).forms,forms,name);
  }
});

test('whole-site file merges course and replaces embedded verbs without touching exams, unrelated keys or local sequence',async()=>{
  const backup=await packed(sample());
  assert.equal(backup.includes('no-export'),false);
  assert.equal(backup.includes('not included'),false);
  const destination=fixture(browserStorage({[examStateKey]:'keep',unknown:'keep',
    [prefix+mastery]:JSON.stringify({haben:true}),[mastery]:'separate'}));
  record(destination,'finder-01/existing');
  assert.ok(destination.course.startSequence('meine-folge',['finder-01/existing']).ok);
  const before=destination.storage.dump();
  const plan=await destination.transfer.previewImport(backup);
  assert.deepEqual(destination.storage.dump(),before);
  assert.equal(plan.course,1);assert.equal(plan.verbs,1);
  assert.deepEqual(await plan.apply(),{ok:true,course:1,verbs:1,clock:0});
  assert.equal(destination.course.snapshot().records.get('lernweg-tag-01/first').result,'learned');
  assert.ok(destination.course.snapshot().records.has('finder-01/existing'));
  assert.equal(destination.course.snapshot().activeSequence.skillId,'meine-folge');
  assert.equal(destination.storage.getItem(examStateKey),'keep');
  assert.equal(destination.storage.getItem('unknown'),'keep');
  assert.equal(destination.storage.getItem(mastery),'separate');
  assert.equal(destination.storage.getItem(prefix+mastery),'{"sein":true}');
  assert.equal(destination.storage.getItem(prefix+epoch),'1');
});

test('accepts the two old file formats without changing the other store',async()=>{
  const source=sample(), both=JSON.parse(await packed(source));
  const destination=fixture(browserStorage({[prefix+mastery]:'{"haben":true}'}));
  const v1=JSON.stringify({format:'a1-kurs-lernstand',version:1,exportedAt:NOW,
    records:{'finder-01/older':'correct','pruefungstraining-gesamt/exam':'correct'}});
  const course=await destination.transfer.previewImport(v1);
  assert.deepEqual(await course.apply(),{ok:true,course:1,verbs:null});
  assert.equal(destination.storage.getItem(prefix+mastery),'{"haben":true}');
  const snapshot=()=>[...destination.course.snapshot().records.entries()];
  const before=snapshot();
  assert.equal(destination.course.snapshot().records.has('pruefungstraining-gesamt/exam'),false);
  const verbs=await destination.transfer.previewImport(JSON.stringify(both.verbs));
  assert.deepEqual(await verbs.apply(),{ok:true,course:null,verbs:1});
  assert.equal(destination.storage.getItem(prefix+mastery),'{"sein":true}');
  assert.deepEqual(snapshot(),before);
});

test('invalid subdocument, changed verb progress, active exam or leaving Settings do not write',async()=>{
  const backup=await packed(sample()), broken=JSON.parse(backup);
  broken.verbs.payload.mastered.foreign=true;
  const store=browserStorage();
  let active=false;
  const target=fixture(store,{examState:()=>({ok:true,current:active?{}:null})});
  assert.deepEqual(await target.transfer.previewImport(JSON.stringify(broken)),{ok:false,reason:'backup'});
  const plan=await target.transfer.previewImport(backup);
  assert.deepEqual(await plan.apply(()=>false),{ok:false,reason:'exam'});
  active=true;
  assert.deepEqual(await plan.apply(),{ok:false,reason:'exam'});
  assert.deepEqual(await target.transfer.exportBackup(),{ok:false,reason:'exam'});
  assert.deepEqual(store.dump(),{});
  active=false;
  store.setItem(prefix+mastery,'{"gehen":true}');
  assert.deepEqual(await plan.apply(),{ok:false,reason:'changed'});
  assert.deepEqual(store.dump(),{[prefix+mastery]:'{"gehen":true}'});
});

test('write failure after course writes rolls back both subdocuments',async()=>{
  const initial={foreign:'keep',[prefix+mastery]:'{"haben":true}'};
  const store=browserStorage(initial), target=fixture(store);
  const backup=await packed(sample());
  const plan=await target.transfer.previewImport(backup);
  const set=store.setItem;
  store.setItem=(key,value)=>{if(key===prefix+epoch)throw Error('quota');set(key,value);};
  assert.deepEqual(await plan.apply(),{ok:false,reason:'storage'});
  assert.deepEqual(store.dump(),initial);
});

test('combined export works both on a clean device and with partially readable old course records',async()=>{
  const clean=fixture();
  const first=await clean.transfer.exportBackup();
  assert.ok(first.ok);
  assert.equal(first.partialCourse,false);
  assert.deepEqual(JSON.parse(first.json).course.records,[]);
  const storage=browserStorage({'deutsch-a1-web.study.v1':'{"finder-01/good":"correct","finder-01/unknown":"unreadable"}',
    [prefix+mastery]:'{"sein":true}'});
  const target=fixture(storage), before=storage.dump();
  const backup=await target.transfer.exportBackup();
  assert.ok(backup.ok);
  assert.equal(backup.partialCourse,true);
  assert.deepEqual(JSON.parse(backup.json).course.records.map(r=>r.taskId),['finder-01/good']);
  assert.deepEqual(JSON.parse(backup.json).verbs.payload.mastered,{sein:true});
  assert.deepEqual(storage.dump(),before);
  const plan=await clean.transfer.previewImport(backup.json);
  assert.deepEqual(await plan.apply(),{ok:true,course:1,verbs:1,clock:0});
});

test('unreadable verb slots offer only a clearly named course backup, with no changes to verb storage',async()=>{
  const inputs=[
    ['a1-verben-mixed-v18','{"version":99}'],
    ['a1-verben-v2','null'],
    ['a1-verben-guided-v15','not-json'],
    ['a1-verben-round-v16','{"main":[]}'],
  ];
  for(const [key,value] of inputs){
    const target=fixture(browserStorage({[prefix+key]:value}));
    record(target,'finder-01/good');
    const before=target.storage.dump();
    const result=await target.transfer.exportBackup();
    assert.equal(result.ok,true,key);
    assert.equal(result.scope,'course',key);
    assert.equal(result.reason,'verb-storage',key);
    assert.match(result.filename,/ohne-verben/,key);
    assert.equal(JSON.parse(result.json).format,'a1-kurs-lernstand',key);
    assert.equal(JSON.parse(result.json).verbs,undefined,key);
    assert.deepEqual(target.storage.dump(),before,key);
    assert.equal(target.storage.getItem(prefix+key),value);
  }
});

test('fully valid empty and reset legacy verb data are included, not treated as damaged', async()=>{
  // Exact empty shapes emitted by reset() and the legacy save().
  const target=fixture(browserStorage({
    [prefix+'a1-verben-guided-v15']:JSON.stringify(blank()),
    [prefix+'a1-verben-mixed-v18']:JSON.stringify(blankMixed()),
    [prefix+'a1-verben-v2']:'{}',
    [prefix+'a1-verben-errors-v3']:'{}',
    [prefix+'a1-verben-success-v1']:'{}',
    [prefix+'a1-grammar-history-v1']:'{"attempts":0,"best":0}',
    [prefix+epoch]:'0',
  }));
  const snapshot=target.storage.dump();
  const result=await target.transfer.exportBackup();
  assert.equal(result.scope,'whole');
  assert.deepEqual(JSON.parse(result.json).verbs.payload.mixed,blankMixed());
  assert.deepEqual(JSON.parse(result.json).verbs.payload.grammar,{attempts:0,best:0});
  assert.deepEqual(target.storage.dump(),snapshot);
});

test('confirmation explains both domains for a whole file, including empty but included sections',async()=>{
  const destination=fixture(), combined=await packed(sample());
  const whole=await destination.transfer.previewImport(combined);
  const lines=importScopeCopy(whole);
  assert.match(lines[0][0],/Kurs: 1 Einträge.*neuere/);
  assert.match(lines[0][1],/课程：.*更新|课程：.*较新/);
  assert.match(lines[1][0],/Verben: 1 gelernte.*ersetzt/);
  assert.match(lines[1][1],/动词：.*替换/);
  assert.match(importScopeCopy({course:0,verbs:0})[1][0],/Verben: 0 gelernte/);
  const courseOnly=await destination.transfer.previewImport(JSON.stringify(JSON.parse(combined).course));
  assert.match(importScopeCopy(courseOnly)[1][0],/Verben-Lernstand bleibt unverändert/);
  const verbsOnly=await destination.transfer.previewImport(JSON.stringify(JSON.parse(combined).verbs));
  assert.match(importScopeCopy(verbsOnly)[0][0],/Kurs-Lernstand bleibt unverändert/);
});

test('Settings explains which results travel and which course state stays local in both languages',()=>{
  const original=globalThis.document;
  const element=tag=>({tag,children:[],append(...nodes){this.children.push(...nodes);},
    replaceChildren(...nodes){this.children=nodes;},setAttribute(){},addEventListener(){}});
  globalThis.document={createElement:element};
  try{
    const page=element('main');
    renderCourseSettings(page,{});
    const [included,excluded]=page.children[0].children[2].children.filter(node=>node.tag==='p');
    assert.match(included.textContent,/Ergebnisse aus Kursübungen.*integrierten Verben.*Grammatikübungen/);
    assert.match(included.children[1].textContent,/课程练习结果.*内置动词.*语法练习/);
    assert.match(excluded.textContent,/Kursübungsfolgen.*Startposition.*Prüfungsergebnisse.*nicht in einen anderen Browser/);
    assert.match(excluded.children[1].textContent,/练习流程.*继续学习的位置.*模拟考试结果.*不会导入其他浏览器/);
  }finally{
    if(original===undefined)delete globalThis.document;
    else globalThis.document=original;
  }
});

test('clock v2 backup validates, replaces only integrated clock and protects changed preview; v1 leaves it intact',async()=>{
  const key='a1-kurs:uhr:deutsch-a1-web.clock.v1',standalone='deutsch-a1-web.clock.v1';
  const source=sample(), data={version:1,lessons:{'halb-acht':{attempts:6,correct:4}}};
  source.storage.setItem(key,JSON.stringify(data));
  const file=JSON.parse(await packed(source));
  assert.equal(file.version,2);assert.deepEqual(file.clock,data);
  const destination=fixture(browserStorage({[key]:JSON.stringify({version:1,lessons:{}}),[standalone]:'untouched'}));
  const plan=await destination.transfer.previewImport(JSON.stringify(file));
  assert.equal(plan.clock,1);
  destination.storage.setItem(key,JSON.stringify({version:1,lessons:{'halb-acht':{attempts:1,correct:0}}}));
  assert.deepEqual(await plan.apply(),{ok:false,reason:'changed'});
  assert.ok((await (await destination.transfer.previewImport(JSON.stringify(file))).apply()).ok);
  assert.deepEqual(JSON.parse(destination.storage.getItem(key)),data);
  assert.equal(destination.storage.getItem(standalone),'untouched');
  const bad=structuredClone(file);bad.clock.lessons['unknown']={attempts:1,correct:1};
  assert.deepEqual(await destination.transfer.previewImport(JSON.stringify(bad)),{ok:false,reason:'backup'});
  delete file.clock;file.version=1;
  assert.ok((await (await destination.transfer.previewImport(JSON.stringify(file))).apply()).ok);
  assert.deepEqual(JSON.parse(destination.storage.getItem(key)),data);
});

const levelKey=prefix+LEVELS_KEY;
const fahrLevels={version:1,verbs:{fahren:{l1:true}}};
const altLevels={version:1,verbs:{sein:{l1:true}}};
const levelText=JSON.stringify(fahrLevels), altText=JSON.stringify(altLevels);

test('level-bearing inner v2 backup roundtrips via combined Settings without touching standalone slots',async()=>{
  const source=sample();
  source.storage.setItem(levelKey,levelText);
  const file=JSON.parse(await packed(source));
  assert.equal(file.version,2,'combined envelope retains three domains');
  assert.equal(file.verbs.version,2,'older verb readers must reject the new extension before write');
  assert.deepEqual(file.verbs.payload.guided.levelsV1,fahrLevels);
  const target=fixture(browserStorage({[levelKey]:altText,[LEVELS_KEY]:'separate-standalone'}));
  const before=target.storage.dump();
  const plan=await target.transfer.previewImport(JSON.stringify(file));
  assert.equal(plan.ok,true);
  assert.equal(plan.verbLevels,true);
  assert.match(importScopeCopy(plan)[1][0],/Lernstufen.*ersetzt/);
  assert.match(importScopeCopy(plan)[1][1],/等级.*替换/);
  assert.deepEqual(target.storage.dump(),before,'preview does not write');
  assert.ok((await plan.apply()).ok);
  assert.deepEqual(JSON.parse(target.storage.getItem(levelKey)),fahrLevels);
  assert.equal(target.storage.getItem(LEVELS_KEY),'separate-standalone');
  assert.equal(JSON.parse(target.storage.getItem(prefix+'a1-verben-guided-v15')).levelsV1,undefined);
  assert.deepEqual(JSON.parse(await packed(target)).verbs.payload.guided.levelsV1,fahrLevels);
});

test('older verb-only backup without levels keeps dedicated course level progress',async()=>{
  const source=JSON.parse(await packed(sample())).verbs;
  assert.equal(source.version,1);
  assert.equal(source.payload.guided.levelsV1,undefined);
  const target=fixture(browserStorage({[levelKey]:levelText,[LEVELS_KEY]:'separate-standalone'}));
  const plan=await target.transfer.previewImport(JSON.stringify(source));
  assert.equal(plan.ok,true);
  assert.equal(plan.verbLevels,false);
  assert.match(importScopeCopy(plan)[1][0],/Stufen bleiben erhalten/);
  assert.match(importScopeCopy(plan)[1][1],/等级记录会保留/);
  assert.ok((await plan.apply()).ok);
  assert.equal(target.storage.getItem(levelKey),levelText);
  assert.equal(target.storage.getItem(LEVELS_KEY),'separate-standalone');
});

test('malformed levels and version mismatch reject entire aggregate; newer tab protects level CAS',async()=>{
  const source=sample();source.storage.setItem(levelKey,levelText);
  const file=JSON.parse(await packed(source));
  const target=fixture(browserStorage({[levelKey]:altText}));
  const before=target.storage.dump();
  for(const alter of [
    v=>{v.version=1;},
    v=>{delete v.payload.guided.levelsV1;},
    v=>{v.payload.guided.levelsV1.verbs['not-a-canonical-verb']={l1:true};},
    v=>{v.payload.guided.levelsV1.verbs.fahren.l1='true';},
  ]){
    const broken=structuredClone(file);alter(broken.verbs);
    assert.deepEqual(await target.transfer.previewImport(JSON.stringify(broken)),{ok:false,reason:'backup'});
    assert.deepEqual(target.storage.dump(),before);
  }
  const plan=await target.transfer.previewImport(JSON.stringify(file));
  target.storage.setItem(levelKey,levelText);
  assert.deepEqual(await plan.apply(),{ok:false,reason:'changed'});
  assert.deepEqual(target.storage.dump(),{[levelKey]:levelText});
});

test('failure after level replacement rolls back course, levels and other verb slots',async()=>{
  const source=sample();source.storage.setItem(levelKey,levelText);
  const initial={foreign:'keep',[prefix+mastery]:'{"haben":true}',[levelKey]:altText};
  const target=fixture(browserStorage(initial));
  const plan=await target.transfer.previewImport(await packed(source));
  const set=target.storage.setItem;
  const candidates=[];
  target.storage.setItem=(key,value)=>{
    if(key===levelKey)candidates.push(value);
    if(key===prefix+epoch)throw Error('quota');
    set(key,value);
  };
  assert.deepEqual(await plan.apply(),{ok:false,reason:'storage'});
  assert.deepEqual(candidates.map(s=>JSON.parse(s)),[fahrLevels,altLevels]);
  assert.deepEqual(target.storage.dump(),initial);
});

test('unreadable level slot makes export honestly partial without overwriting progress',async()=>{
  for(const invalid of ['not JSON','{"version":99,"verbs":{}}']){
    const target=fixture(browserStorage({[levelKey]:invalid}));
    record(target,'finder-01/good');
    const before=target.storage.dump();
    const result=await target.transfer.exportBackup();
    assert.equal(result.scope,'course');
    assert.equal(result.reason,'verb-storage');
    assert.deepEqual(result.omitted,['verbs','clock']);
    assert.deepEqual(target.storage.dump(),before);
  }
});
