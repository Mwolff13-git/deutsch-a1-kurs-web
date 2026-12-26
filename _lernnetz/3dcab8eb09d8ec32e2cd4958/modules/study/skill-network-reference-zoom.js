// Reverse lookup for exact verb destinations. Only authored relations appear.
export function verbBacklinks(id,skills,assignments,recommendations,origin=null){
 if(typeof id!=='string'||!/^(?:verb|grammar):/u.test(id))return [];
 const [kind,lemma]=id.split(':'),out=[],seen=new Set();
 function add(key,kind){
   if(!key||!skills.has(key)||seen.has(key))return;
   seen.add(key);out.push({id:key,kind});
 }
 if(kind==='verb')for(const [key,ids] of Object.entries(assignments))if(ids.includes(lemma))add(key,'fixed');
 add(origin,'reference');
 for(const [key,rows] of Object.entries(recommendations))if(rows.some(([type,slug])=>type===kind&&slug===lemma))add(key,'reference');
 return out.slice(0,4);
}
// A precise opt-in hit; no fallback to whichever node is near the center.
export function referenceAt(hit,scope){
 const node=hit?.closest?.('[data-reference-zoom]');
 return node&&scope?.contains(node)?node.dataset.referenceZoom||null:null;
}
