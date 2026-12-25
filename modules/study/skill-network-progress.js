// The graph stores only result markers locally, never a learner's answers.
import {canonicalTaskId,createLearningProgress} from './learning-progress-v2.js?v=netz35';

export const statusLabel={
 unknown:['?','Lernstand nicht verfügbar','学习进度不可用'],
 neu:['○','Neu','未练习'],
 correct:['✓','Geübt','已练习'],
 learned:['✓','Gelernt','已学习'],
 attempted:['↻','Wiederholen','待复习'],
 reviewed:['◇','Selbst geprüft','已自查']
};
const valid=new Set(['correct','learned','attempted','reviewed']);
function local(){try{return globalThis.localStorage;}catch{return undefined;}}
export function progressSnapshot(storage=local()){
 return progressSnapshotFromView(createLearningProgress({storage}).snapshot());
}
const unavailable=Symbol('unavailable progress');
export function progressSnapshotFromView({records,warnings}){
 const result=Object.fromEntries([...records].map(([id,value])=>[id,value.result]));
 if(warnings?.some(w=>['storage','damaged'].includes(w)))Object.defineProperty(result,unavailable,{value:true});
 return result;
}
export function progressState(snapshot,id){
 if(snapshot?.[unavailable])return 'unknown';
 const key=canonicalTaskId(id);
 const value=key&&Object.hasOwn(snapshot,key)?snapshot[key]:key&&Object.hasOwn(snapshot,id)?snapshot[id]:null;
 return valid.has(value)?value:'neu';
}
export function saveSkillResult(id,result,storage=local()){
 return createLearningProgress({storage}).record(id,result).ok;
}
