import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createCourseSiteBackup,loadVerbBackupCorpus} from '../modules/study/course-site-backup.js';
import {createLevelStore,LEVELS_KEY} from '../verben/modules/verb-level-store.js';
import {pickLevelRows} from '../verben/modules/verb-level-model.js';
import {newInsightRoundId} from '../verben/modules/verb-insights-model.js';
const prefix='a1-kurs:verben:';
const now=Date.UTC(2026,11,26);
const read=async (url,type)=>{const text=await readFile(url,'utf8');return type==='json'?JSON.parse(text):text;};
const actual=await loadVerbBackupCorpus(read);
assert.equal(actual.verbs.length,152);
function memory(){
 const data=new Map();
 return {get length(){return data.size;},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};
}
function addActive(storage){
 const bank=actual.getLevelBank(), scoped={getItem:k=>storage.getItem(prefix+k),setItem:(k,v)=>storage.setItem(prefix+k,v),removeItem:k=>storage.removeItem(prefix+k)};
 const levels=createLevelStore({storage:scoped,ids:actual.verbs.map(v=>v.id)});
 assert.equal(levels.earnL1(['sein']),true);
 const active={id:'sein',level:2,token:newInsightRoundId(),picked:pickLevelRows(bank.get('sein')[2]),results:[],i:0,feedback:false,objective:false,day:20800};
 assert.equal(active.picked.length,12);assert.equal(levels.start(active),true);
 return active;
}
test('R2 V02 real advanced bank failure produces honest partial then recovers with one shared request and full import',async()=>{
 const storage=memory();const active=addActive(storage);
 let blocked=true,requests=0,loads=0,fail=null;
 const loader=async()=>{loads++;return loadVerbBackupCorpus(async(url,type)=>{
    if(url.pathname.endsWith('verb-levels-v1.json')){
      requests++;if(blocked)throw Error('temporary bank unavailable');
      if(fail)await fail;
    }
    return read(url,type);
 });};
 let exam=false;
 const service=createCourseSiteBackup({storage,loadVerbs:loader,coordinate:f=>Promise.resolve(f()),examState:()=>({ok:true,current:exam?{}:null}),now:()=>now});
 const first=await service.exportBackup();
 assert.equal(first.ok,true);assert.equal(first.scope,'course');assert.equal(requests,1);
 blocked=false;
 let release;fail=new Promise(r=>{release=r;});
 const one=service.exportBackup(),two=service.exportBackup();
 // Release real catalogue request; both callers must share the one loader.
 release();const [whole,second]=await Promise.all([one,two]);
 assert.equal(whole.scope,'whole');assert.equal(second.scope,'whole');
 assert.equal(requests,2);assert.equal(loads,2);
 assert.deepEqual(JSON.parse(whole.json).verbs.payload.guided.levelsV1.active,active);
 // A separate receiver uses this successful bank for the same exact valid
 // active round and no extra synthesis/corpus mutation.
 storage.removeItem(prefix+LEVELS_KEY);
 const preview=await service.previewImport(whole.json);
 assert.equal(preview.ok,true);const applied=await preview.apply();assert.equal(applied.ok,true);
 assert.deepEqual(JSON.parse(storage.getItem(prefix+LEVELS_KEY)).active,active);
 assert.equal(requests,2);
 // Safety is checked again after asynchronous catalogue load.
 exam=true;assert.deepEqual(await service.exportBackup(),{ok:false,reason:'exam'});
});
test('R2 V02 invalid incomplete level catalogue is not cached as complete',async()=>{
 const storage=memory();addActive(storage);
 let invalid=true,requests=0;
 const loadVerbs=()=>loadVerbBackupCorpus(async(url,type)=>{
   const out=await read(url,type);
   if(url.pathname.endsWith('verb-levels-v1.json')){
     requests++;
     if(invalid)return {...out,verbs:{...out.verbs,sein:{3:out.verbs.sein[3]}}};
   }
   return out;
 });
 const transfer=createCourseSiteBackup({storage,loadVerbs,coordinate:f=>Promise.resolve(f()),examState:()=>({ok:true,current:null}),now:()=>now});
 assert.equal((await transfer.exportBackup()).scope,'course');invalid=false;
 assert.equal((await transfer.exportBackup()).scope,'whole');assert.equal(requests,2);
});
