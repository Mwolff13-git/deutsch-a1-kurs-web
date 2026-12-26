import {createLevelBank} from '../../verben/modules/verb-level-model.js';
import {INSIGHTS_KEY} from '../../verben/modules/verb-insights-store.js';
import {LEVELS_KEY} from '../../verben/modules/verb-level-store.js';
import {grammarTopics} from '../../verben/modules/v20-grammar-registry.js';
import {CLOCK_PROGRESS_KEY, readClockProgress,validateClockProgress,clockSummary} from './course-clock-progress.js';
import {createLearningProgress} from './learning-progress-v2.js';
import {isExamSet} from './exam-attempts.js';
import {examStorageCoordinator} from './exam-storage-coordination.js';
import {readReleaseFile} from './release-files.js';
import {createBackup as makeVerbBackup,readBackup as parseVerbBackup} from '../../verben/modules/v18-backup.js';
import {createProgressTransfer} from '../../verben/modules/v18-progress-store.js';
import {corpus} from '../../verben/modules/verb-data.js';
import {practiceCorpus} from '../../verben/modules/v16-round-model.js';
import {extendGoethe} from '../../verben/modules/v17-goethe.js';
import {MIXED_KEY} from '../../verben/modules/v18-mixed.js';
import {repeatPinKey} from '../../verben/modules/verb-repeat-pin.js';

export const MAX_SITE_BACKUP_BYTES=4*1024*1024;
const format='a1-kurs-website-lernstand', version=2, partialFormat='a1-kurs-website-lernstand-teil';
const domainNames=['course','verbs','clock'];
const courseFormat='a1-kurs-lernstand', verbFormat='a1-verben-lernstand';
const prefix='a1-kurs:verben:';
const guidedKey='a1-verben-guided-v15', roundKey='a1-verben-round-v16';
const verbRecordKeys=[guidedKey,roundKey,MIXED_KEY,'a1-verben-v2','a1-verben-errors-v3',
  'a1-verben-success-v1','a1-grammar-history-v1',INSIGHTS_KEY,LEVELS_KEY];
const ownVerbKeys=[...verbRecordKeys,'a1-verben-navigation-epoch-v16'];
const verbValueKey=key=>prefix+key;
function readStoredVerbRecord(storage,key){
  const source=storage.getItem(key);
  if(source===null)return null;
  const value=JSON.parse(source);
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid verb record');
  return value;
}
const fail=reason=>({ok:false,reason});

export async function loadVerbBackupCorpus(read=readReleaseFile){
  const names=['catalog-index.json','data/verb-expansion.json','data/v16-practice.json','data/v17-catalogue.json',
    ...[1,2,3,4].map(i=>'data/v17-source/batch-'+i+'.txt')];
  const [index,expansion,practice,meta,...batches]=await Promise.all(names.map((name,i)=>
    read(new URL('../../verben/'+name,import.meta.url),i<4?'json':'text',{recover:false})));
  // The original 20 identifiers and display names come from the same release
  // catalogue as the graph. The six exact forms are already in the practice
  // corpus. Example sentences are not needed for state validation.
  const base=index.verbs.slice(0,20).map(verb=>[verb.de,verb.zh,
    practice.verbs[verb.id].round.map(row=>row.answer.toLocaleLowerCase('de-DE')),[]]);
  const original=corpus(base,expansion);
  const {verbs,groups,entries}=extendGoethe(original,meta,batches);
  let bank=null;try{const bankRaw=await read(new URL('../../verben/data/verb-levels-v1.json',import.meta.url),'json',{recover:false});bank=createLevelBank(bankRaw,verbs.map(v=>v.id));if(bankRaw?.version!==1||bank.size!==verbs.length||verbs.some(v=>!bank.get(v.id)?.[2]||!bank.get(v.id)?.[3]))bank=null;}catch{}
  return {verbs,groups,grammarTopics,getLevelBank:()=>bank,exercises:new Map([...practiceCorpus(practice,original.verbs),...entries])};
}

function verbTransfer(store, corpusData) {
  const storage={
    getItem:key=>store.getItem(verbValueKey(key)),
    setItem:(key,value)=>store.setItem(verbValueKey(key),value),
    removeItem:key=>store.removeItem(verbValueKey(key)),
  };
  return createProgressTransfer({storage,...corpusData});
}

function transaction(storage){
  const observed=new Map(), changes=new Map();
  const existingKeys=Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>k!==null);
  let keyView=null;
  function getItem(key){
    if(changes.has(key))return changes.get(key);
    if(!observed.has(key))observed.set(key,storage.getItem(key));
    return observed.get(key);
  }
  function change(key,value){getItem(key);changes.set(key,value);keyView=null;}
  const keys=()=>keyView??=[...new Set([...existingKeys,
    ...changes.keys()])].filter(k=>!changes.has(k)||changes.get(k)!==null);
  const shadow={get length(){return keys().length;},key:i=>keys()[i]??null,getItem,
    setItem:(k,v)=>change(k,String(v)),removeItem:k=>change(k,null)};
  function write(key,value){if(value===null)storage.removeItem(key);else storage.setItem(key,value);}
  function commit(){
    const applied=[];
    try {
      for(const [key,old] of observed)if(storage.getItem(key)!==old)return fail('changed');
      for(const [key,value] of changes){
        const previous=observed.get(key);
        if(value===previous)continue;
        if(storage.getItem(key)!==previous)throw Error('changed');
        write(key,value);
        applied.push([key,previous,value]);
      }
      for(const [key,previous,value] of applied)if(storage.getItem(key)!==value)throw Error('changed');
    } catch {
      let restored=true;
      for(const [key,previous,value] of applied.reverse()){
        try {
          if(storage.getItem(key)===value)write(key,previous);
          else restored=false;
        } catch {restored=false;}
      }
      return fail(restored?'storage':'rollback');
    }
    return {ok:true};
  }
  return {shadow,commit};
}

const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function decode(json){
  if(typeof json!=='string'||json.length>MAX_SITE_BACKUP_BYTES||
    new TextEncoder().encode(json).length>MAX_SITE_BACKUP_BYTES)throw Error('size');
  const file=JSON.parse(json.replace(/^\uFEFF/,''));
  if(!plain(file))throw Error('format');
  if(file.format===courseFormat)return {course:JSON.stringify(file),verbs:null};
  if(file.format===verbFormat)return {course:null,verbs:JSON.stringify(file)};
  if(file.format===partialFormat){
    if(file.version!==1||Object.keys(file).sort().join(',')!=='domains,format,version'||!plain(file.domains))throw Error('format');
    const {domains}=file,names=Object.keys(domains);
    if(names.length<1||names.length>=domainNames.length||names.some(name=>!domainNames.includes(name)))throw Error('format');
    if(names.includes('course')&&(!plain(domains.course)||domains.course.format!==courseFormat))throw Error('format');
    if(names.includes('verbs')&&(!plain(domains.verbs)||domains.verbs.format!==verbFormat))throw Error('format');
    return {course:names.includes('course')?JSON.stringify(domains.course):null,
      verbs:names.includes('verbs')?JSON.stringify(domains.verbs):null,
      clock:names.includes('clock')?validateClockProgress(domains.clock):null};
  }
  if(file.format!==format||![1,version].includes(file.version)||
      Object.keys(file).sort().join(',')!==(file.version===1?'course,format,verbs,version':'clock,course,format,verbs,version')||
      !plain(file.course)||file.course.format!==courseFormat||
      !plain(file.verbs)||file.verbs.format!==verbFormat)throw Error('format');
  return {course:JSON.stringify(file.course),verbs:JSON.stringify(file.verbs),clock:file.version===2?validateClockProgress(file.clock):null};
}

export function createCourseSiteBackup({
  storage, examState, examIds=new Set(), loadVerbs=loadVerbBackupCorpus,
  coordinate=examStorageCoordinator(), now=Date.now,
}){
  const allowed=record=>{
    const id=record.taskId.split('/')[0];
    return !isExamSet(id)&&!examIds.has(id);
  };
  const mayStart=()=>{const state=examState();return state.ok&&!state.current;};
  let loading;
  async function catalogue(){
    // Share the in-flight request, but a resolved base catalogue with a
    // missing level bank is not a permanent cache hit. Subsequent backups
    // retry while options not requiring the bank can still be exported.
    if(!loading){
      const pending=Promise.resolve().then(loadVerbs);
      loading=pending;
      pending.then(value=>{if(loading===pending&&!value?.getLevelBank?.())loading=null;},
        ()=>{if(loading===pending)loading=null;});
    }
    return await loading;
  }
  async function exportBackup(){
    if(!mayStart())return fail('exam');
    let corpusData;
    try{corpusData=await catalogue();}catch{}
    if(!mayStart())return fail('exam');
    try{
      return await coordinate(()=>{
        if(!mayStart())return fail('exam');
        const domains=Object.create(null),missing=Object.create(null);
        let course,partialCourse=false,clockStored=false;
        try {
          course=createLearningProgress({storage,now}).exportBackup({include:allowed});
          if(course.ok){domains.course=JSON.parse(course.json);partialCourse=course.warnings.length>0;}
          else missing.course=course.reason==='size'?'size':'course-storage';
        }catch{missing.course='course-storage';}
        try {
          clockStored=storage.getItem(CLOCK_PROGRESS_KEY)!==null;
          domains.clock=readClockProgress(storage);
        }catch{missing.clock='clock-storage';}
        if(!corpusData)missing.verbs='catalogue';
        else try{
          const transfer=verbTransfer(storage,corpusData);
          domains.verbs=JSON.parse(makeVerbBackup(transfer.read(),transfer.validate,new Date(now())).json);
        }catch{missing.verbs='verb-storage';}
        const complete=domainNames.every(name=>Object.hasOwn(domains,name));
        if(!complete&&!clockStored&&Object.hasOwn(domains,'clock')){
          // A never-initialized clock slot is not progress worth replacing in
          // a selective backup. Preserve the old course-only recovery format.
          delete domains.clock;missing.clock='not-present';
        }
        const included=domainNames.filter(name=>Object.hasOwn(domains,name));
        const omitted=domainNames.filter(name=>!Object.hasOwn(domains,name));
        if(!included.length)return fail(missing.course??missing.verbs??missing.clock??'storage');
        const date=new Date(now()).toISOString().slice(0,10);
        if(complete){
          const json=JSON.stringify({format,version,course:domains.course,verbs:domains.verbs,clock:domains.clock});
          if(new TextEncoder().encode(json).length>MAX_SITE_BACKUP_BYTES)return fail('size');
          return {ok:true,scope:'whole',json,partialCourse,filename:'a1-kurs-gesamter-lernstand-'+date+'.json'};
        }
        if(included.length===1&&included[0]==='course'){
          return {ok:true,scope:'course',partialCourse,reason:missing.verbs??missing.clock,
            included,omitted,json:course.json,filename:course.filename.replace('lernstand-', 'lernstand-nur-kurs-ohne-verben-')};
        }
        const json=JSON.stringify({format:partialFormat,version:1,domains});
        if(new TextEncoder().encode(json).length>MAX_SITE_BACKUP_BYTES)return fail('size');
        return {ok:true,scope:'partial',partialCourse,included,omitted,
          filename:'a1-kurs-teilsicherung-'+date+'.json',json};
      });
    }catch{return fail('storage');}
  }
  async function previewImport(json){
    if(!mayStart())return fail('exam');
    let doc, corpusData, verbs=null;
    try{doc=decode(json);}catch{return fail('backup');}
    if(doc.verbs){
      try{corpusData=await catalogue();}catch{return fail('catalogue');}
      try{verbs=parseVerbBackup(doc.verbs,verbTransfer(storage,corpusData).validate,{now:now()});}catch{return fail('backup');}
    }
    if(!mayStart())return fail('exam');
    try {
      const existing=doc.course&&createLearningProgress({storage,now}).previewImport(doc.course);
      if(existing&&!existing.ok)return existing;
      // Old imports also show the retained local choices in their preview.
      const summary=doc.clock?clockSummary(doc.clock):null;
      const before=verbs?[...ownVerbKeys,...corpusData.verbs.map(v=>repeatPinKey(v.id))]
        .map(verbValueKey).map(key=>[key,storage.getItem(key)]):[];
      if(doc.clock)before.push([CLOCK_PROGRESS_KEY,storage.getItem(CLOCK_PROGRESS_KEY)]);
      return {ok:true,course:existing?.total??null,verbs:verbs?.summary.completed??null,
        ...(verbs?{verbLevels:Object.hasOwn(verbs.state.guided??{},'levelsV1')}:{}),...(summary?{clock:summary.answered}:{}),
        async apply(stillHere=()=>true){
          try {
            return await coordinate(()=>{
              if(!stillHere()||!mayStart())return fail('exam');
              if(before.some(([key,value])=>storage.getItem(key)!==value))return fail('changed');
              const plan=transaction(storage);
              const course=doc.course&&createLearningProgress({storage:plan.shadow,now}).stageBackup(doc.course,allowed);
              if(course&&!course.ok)return course;
              if(verbs)verbTransfer(plan.shadow,corpusData).apply(verbs.state);
              if(doc.clock)plan.shadow.setItem(CLOCK_PROGRESS_KEY,JSON.stringify(doc.clock));
              const result=plan.commit();
              return result.ok?{ok:true,course:course?.changes??null,verbs:verbs?.summary.completed??null,...(summary?{clock:summary.answered}:{})}:result;
            });
          }catch{return fail('storage');}
        }};
    }catch{return fail('storage');}
  }
  return {exportBackup,previewImport,mayStart};
}
