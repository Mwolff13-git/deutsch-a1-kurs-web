import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {createCourseSiteBackup,loadVerbBackupCorpus} from '../modules/study/course-site-backup.js';
import {afterExtras,blank,record,status,verbPerformance} from '../verben/modules/learning-model.js';
import {readRepeatPins,repeatPinKey,reviewVerbIds,useRepeatPins} from '../verben/modules/verb-repeat-pin.js';
const prefix='a1-kurs:verben:';
const pins=id=>prefix+repeatPinKey(id);
const corpus=await loadVerbBackupCorpus(async (url,type)=>{
 const data=await readFile(url,'utf8');return type==='json'?JSON.parse(data):data;
});
function fixture(initial=[]){
 const map=new Map(initial),storage={get length(){return map.size;},key:i=>[...map.keys()][i]??null,
   getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
 const transfer=createCourseSiteBackup({storage,examState:()=>({ok:true,current:null}),coordinate:f=>f(),loadVerbs:()=>corpus});
 return {map,storage,transfer};
}
test('whole course backup retains manual status, both stars/attempts and separate standalone slot',async()=>{
 const s=blank();s.performance={sein:6};record(s,'sein',true);
 const origin=fixture([[pins('sein'),'review'],[pins('öffnen'),'learned'],[prefix+'a1-verben-guided-v15',JSON.stringify(s)]]);
 const out=await origin.transfer.exportBackup();
 assert.equal(out.scope,'whole');
 const doc=JSON.parse(out.json);
 assert.deepEqual(doc.verbs.payload.guided.repeatPins,{sein:'review',öffnen:'learned'});
 const destination=fixture([[repeatPinKey('sein'),'learned'],[pins('gehen'),'review']]);
 const imported=await destination.transfer.previewImport(out.json);
 assert.equal(imported.verbs,1);
 assert.equal((await imported.apply()).ok,true);
 assert.equal(destination.storage.getItem(repeatPinKey('sein')),'learned');
 assert.equal(destination.storage.getItem(pins('gehen')),null);
 const restored=JSON.parse(destination.storage.getItem(prefix+'a1-verben-guided-v15'));
 useRepeatPins(restored,readRepeatPins({getItem:k=>destination.storage.getItem(prefix+k)},['sein','öffnen']));
 assert.deepEqual(reviewVerbIds(restored),['sein']);
 assert.equal(status(restored,'sein'),'review');
 assert.equal(status(restored,'öffnen'),'learned');
 assert.equal(verbPerformance(restored,'sein').stars,5);
});
test('stale backup preview rejects changed mark and marker-free old formats do not erase newer choices',async()=>{
 const origin=fixture([[pins('sein'),'review']]);
 const out=await origin.transfer.exportBackup();
 const dest=fixture();
 const proposal=await dest.transfer.previewImport(out.json);
 dest.storage.setItem(pins('sein'),'learned');
 assert.deepEqual(await proposal.apply(),{ok:false,reason:'changed'});
 assert.equal(dest.storage.getItem(pins('sein')),'learned');
 const old=JSON.parse(out.json);
 delete old.verbs.payload.guided.repeatPins;
 const stale=await dest.transfer.previewImport(JSON.stringify(old.verbs));
 assert.equal(stale.verbs,1);
 dest.storage.setItem(pins('sein'),'review');
 assert.deepEqual(await stale.apply(),{ok:false,reason:'changed'});
 const unchanged=await dest.transfer.previewImport(JSON.stringify(old.verbs));
 assert.equal(unchanged.verbs,0);
 dest.storage.setItem(pins('sein'),'learned');
 const prior=await dest.transfer.previewImport(JSON.stringify(old.verbs));
 assert.equal((await prior.apply()).ok,true);
 assert.equal(dest.storage.getItem(pins('sein')),'learned');
});
test('embedded guided review does not starve second permanent pin',()=>{
 const s=blank();
 useRepeatPins(s,{sein:'review',öffnen:'review'});
 s.count=3;assert.equal(afterExtras(s,'gehen','gehen').id,'sein');
 s.count=6;assert.equal(afterExtras(s,'gehen','gehen').id,'öffnen');
 s.count=9;assert.equal(afterExtras(s,'gehen','gehen').id,'sein');
});
