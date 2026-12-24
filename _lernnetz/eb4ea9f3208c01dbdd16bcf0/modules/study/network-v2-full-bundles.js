// The overview gets one undirected visual bundle per pair. The directed,
// typed original relation remains available only as evidence, never rewritten.
export function fullStepPairBundles(bundles){
 const pairs=new Map();
 for(const bundle of bundles??[]){
   if(!bundle?.a||!bundle?.b||bundle.a===bundle.b)continue;
   const [a,b]=[bundle.a,bundle.b].sort();
   const id='step-bundle:full:'+JSON.stringify([a,b]);
   const bucket=pairs.get(id)??{id,a,b,kind:'step-bundle-full',originals:[]};
   const seen=new Set(bucket.originals.map(e=>e.id));
   for(const e of bundle.originals??[])if(e?.id&&!e.localOnly&&!seen.has(e.id)){
     bucket.originals.push(e);seen.add(e.id);
   }
   pairs.set(id,bucket);
 }
 return [...pairs.values()].filter(e=>e.originals.length);
}

const reviewedCrossTypes=new Set(['shared','transfer','also-at','optional','recommendation']);
export const isReviewedCrossType=edge=>reviewedCrossTypes.has(edge?.fullType);
export function fullLessonActionId(edge){
 if(typeof edge?.targetId==='string')return edge.targetId;
 return ['b-to-a','reverse'].includes(edge?.direction)?edge?.a:edge?.b;
}
