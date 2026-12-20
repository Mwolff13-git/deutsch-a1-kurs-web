const KEY = 'deutsch-a1-web.study.v1';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export function getProgress(storage,setId,id){
  try {const d=JSON.parse(storage?.getItem(KEY)||'{}');const k=setId+'/'+id;return own(d,k)?d[k]:null;} catch{return null;}
}
export function saveProgress(storage,setId,id,result){
  try {const d=JSON.parse(storage?.getItem(KEY)||'{}');if(d===null||typeof d!=='object'||Array.isArray(d))return;
    d[setId+'/'+id]=result;storage?.setItem(KEY,JSON.stringify(d));} catch {}
}

// Count the latest stored result per auto-checked exercise, not views or self-assessment.
export function readPerformance(storage){
  const bySet=new Map();
  try{
    const saved=JSON.parse(storage?.getItem(KEY)||'{}');
    if(!saved||typeof saved!=='object'||Array.isArray(saved))return bySet;
    for(const [key,result] of Object.entries(saved)){
      if(result!=='correct'&&result!=='attempted')continue;
      const [setId,itemId,...rest]=key.split('/');
      if(!setId||!itemId||rest.length)continue;
      const score=bySet.get(setId)??{correct:0,checked:0};
      score.checked++;
      if(result==='correct')score.correct++;
      bySet.set(setId,score);
    }
  }catch{}
  return bySet;
}
export function starRating(score){
  const checked=score?.checked??0,correct=score?.correct??0;
  return {correct,checked,stars:checked?Math.round(5*correct/checked):0};
}
