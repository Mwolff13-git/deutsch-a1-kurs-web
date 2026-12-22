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
const format='a1-kurs-website-lernstand', version=1;
const courseFormat='a1-kurs-lernstand', verbFormat='a1-verben-lernstand';
const prefix='a1-kurs:verben:';
const guidedKey='a1-verben-guided-v15', roundKey='a1-verben-round-v16';
const ownVerbKeys=[guidedKey,roundKey,MIXED_KEY,'a1-verben-v2','a1-verben-errors-v3',
  'a1-verben-success-v1','a1-grammar-history-v1','a1-verben-navigation-epoch-v16'];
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
    read(new URL('../../verben/'+name,import.meta.url),i<4?'json':'text')));
  // The original 20 identifiers and display names come from the same release
  // catalogue as the graph. The six exact forms are already in the practice
  // corpus. Example sentences are not needed for state validation.
  const base=index.verbs.slice(0,20).map(verb=>[verb.de,verb.zh,
    practice.verbs[verb.id].round.map(row=>row.answer.toLocaleLowerCase('de-DE')),[]]);
  const original=corpus(base,expansion);
  const {verbs,groups,entries}=extendGoethe(original,meta,batches);
  return {verbs,groups,exercises:new Map([...practiceCorpus(practice,original.verbs),...entries])};
}

function verbTransfer(store, corpusData) {
  const storage={
    getItem:key=>store.getItem(verbValueKey(key)),
    setItem:(key,value)=>store.setItem(verbValueKey(key),value),
    removeItem:key=>store.removeItem(verbValueKey(key)),
  };
  return createProgressTransfer({storage,...corpusData,live(){
    // Do not recover a damaged slot as empty for export. Reuse the canonical
    // validator on the actual round/mixed state, not the UI's salvage defaults.
    for(const key of ownVerbKeys.slice(0,-1))readStoredVerbRecord(storage,key);
    return {guided:readStoredVerbRecord(storage,guidedKey),
      round:readStoredVerbRecord(storage,roundKey),mixed:readStoredVerbRecord(storage,MIXED_KEY)};
  }});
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
  if(file.format!==format||file.version!==version||
      Object.keys(file).sort().join(',')!=='course,format,verbs,version'||
      !plain(file.course)||file.course.format!==courseFormat||
      !plain(file.verbs)||file.verbs.format!==verbFormat)throw Error('format');
  return {course:JSON.stringify(file.course),verbs:JSON.stringify(file.verbs)};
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
    if(!loading)loading=Promise.resolve().then(loadVerbs).catch(error=>{loading=null;throw error;});
    return await loading;
  }
  async function exportBackup(){
    if(!mayStart())return fail('exam');
    let course,verbs;
    try {course=createLearningProgress({storage,now}).exportBackup({include:allowed});}
    catch{return fail('course-storage');}
    if(!course.ok)return fail(course.reason==='size'?'size':'course-storage');
    const partialCourse=course.warnings.length>0;
    const fallback=reason=>({
      ok:true,scope:'course',partialCourse,reason,json:course.json,
      filename:course.filename.replace('lernstand-', 'lernstand-ohne-verben-'),
    });
    let corpusData;
    try {corpusData=await catalogue();}catch{return mayStart()?fallback('catalogue'):fail('exam');}
    if(!mayStart())return fail('exam');
    try {
      const transfer=verbTransfer(storage,corpusData);
      verbs=makeVerbBackup(transfer.read(),transfer.validate,new Date(now()));
    } catch {return fallback('verb-storage');}
    try {
      const json=JSON.stringify({format,version,course:JSON.parse(course.json),verbs:JSON.parse(verbs.json)});
      if(new TextEncoder().encode(json).length>MAX_SITE_BACKUP_BYTES)return fail('size');
      return {ok:true,scope:'whole',json,partialCourse,
        filename:'a1-kurs-gesamter-lernstand-'+new Date(now()).toISOString().slice(0,10)+'.json'};
    } catch {return fail('storage');}
  }
  async function previewImport(json){
    if(!mayStart())return fail('exam');
    let doc, corpusData, verbs=null;
    try{doc=decode(json);}catch{return fail('backup');}
    if(doc.verbs){
      try{corpusData=await catalogue();}catch{return fail('catalogue');}
      try{verbs=parseVerbBackup(doc.verbs,verbTransfer(storage,corpusData).validate);}catch{return fail('backup');}
    }
    if(!mayStart())return fail('exam');
    try {
      const existing=doc.course&&createLearningProgress({storage,now}).previewImport(doc.course);
      if(existing&&!existing.ok)return existing;
      // Old imports also show the retained local choices in their preview.
      const before=verbs?[...ownVerbKeys,...corpusData.verbs.map(v=>repeatPinKey(v.id))]
        .map(verbValueKey).map(key=>[key,storage.getItem(key)]):[];
      return {ok:true,course:existing?.total??null,verbs:verbs?.summary.completed??null,
        async apply(stillHere=()=>true){
          try {
            return await coordinate(()=>{
              if(!stillHere()||!mayStart())return fail('exam');
              if(before.some(([key,value])=>storage.getItem(key)!==value))return fail('changed');
              const plan=transaction(storage);
              const course=doc.course&&createLearningProgress({storage:plan.shadow,now}).stageBackup(doc.course,allowed);
              if(course&&!course.ok)return course;
              if(verbs)verbTransfer(plan.shadow,corpusData).apply(verbs.state);
              const result=plan.commit();
              return result.ok?{ok:true,course:course?.changes??null,verbs:verbs?.summary.completed??null}:result;
            });
          }catch{return fail('storage');}
        }};
    }catch{return fail('storage');}
  }
  return {exportBackup,previewImport,mayStart};
}
