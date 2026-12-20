// The graph stores only result markers locally, never a learner's answers.
const key='a1-kurs-lernnetz-status-v1';
export const statusLabel={
 neu:['○','Neu','未练习'],
 correct:['✓','Geübt','已练习'],
 learned:['✓','Geübt','已练习'],
 attempted:['↻','Wiederholen','待复习'],
 reviewed:['◇','Selbst geprüft','已自查']
};
const idOK=id=>typeof id==='string'&&/^[a-z0-9-]{1,100}$/.test(id);
const valid=new Set(['correct','learned','attempted','reviewed']);
const read=storage=>{
 try {const d=JSON.parse(storage?.getItem(key)??'{}');return d&&typeof d==='object'&&!Array.isArray(d)?d:{};}
 catch{return {};}
};
function local(){try{return globalThis.localStorage;}catch{return undefined;}}
export function progressSnapshot(storage=local()){return read(storage);}
export function progressState(snapshot,id){
 const value=idOK(id)&&Object.hasOwn(snapshot,id)?snapshot[id]:null;
 return valid.has(value)?value:'neu';
}
export function saveSkillResult(id,result,storage=local()){
 if(!idOK(id)||!valid.has(result))return false;
 try{if(!storage)return false;const d=read(storage);d[id]=result;storage.setItem(key,JSON.stringify(d));return true;}
 catch{return false;}
}
