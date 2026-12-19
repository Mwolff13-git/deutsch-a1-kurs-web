const KEY = 'deutsch-a1-web.study.v1';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export function getProgress(storage,setId,id){
  try {const d=JSON.parse(storage?.getItem(KEY)||'{}');const k=setId+'/'+id;return own(d,k)?d[k]:null;} catch{return null;}
}
export function saveProgress(storage,setId,id,result){
  try {const d=JSON.parse(storage?.getItem(KEY)||'{}');if(d===null||typeof d!=='object'||Array.isArray(d))return;
    d[setId+'/'+id]=result;storage?.setItem(KEY,JSON.stringify(d));} catch {}
}
