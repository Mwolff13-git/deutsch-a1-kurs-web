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
const crossKinds=new Set(['cross','crosslink','related','relation','transfer','recommendation','tool','reference','reviewed-skill','reviewed-entry','v4-shared-context']);
export const isCrossEdge=e=>e?.originals?e.originals.some(isCrossEdge):isReviewedCrossType(e)||crossKinds.has(e?.kind)||/crosslink|relation|reviewed-|original-entry-link|resource-recommendation/.test(e?.kind??'');
export const isSequenceEdge=e=>e?.originals?e.originals.some(isSequenceEdge):(!isReviewedCrossType(e)&&['sequence','graph-sequence','prerequisite'].includes(e?.kind));
// Filter before deriving any display property. The canonical graph and its
// edge IDs are unchanged; only this visual projection drops hidden evidence.
export function visibleBundle(edge,crossOnly){
 if(!crossOnly)return edge;
 if(!edge.originals)return isCrossEdge(edge)?edge:null;
 const originals=edge.originals.filter(isCrossEdge);
 return originals.length?{...edge,originals,filteredCross:true}:null;
}
export function fullLessonActionId(edge){
 if(typeof edge?.targetId==='string')return edge.targetId;
 return ['b-to-a','reverse'].includes(edge?.direction)?edge?.a:edge?.b;
}

// A graph on screen may still hold shallow overview edges even after search
// loads the deeper index. Resolve exactly that scoped edge, not an arbitrary
// neighbour or stale object with missing (or newly excluded) evidence.
export function refreshFullEdge(edge,index,{pilot=false,local=false,mode='themes'}={}){
 const resolve=row=>{
   if(!row?.id||!row.a||!row.b||!index)return null;
   return index.neighbors(row.a,{pilot,mode}).flatMap(peer=>peer.edges).find(next=>
     next.id===row.id&&next.a===row.a&&next.b===row.b&&next.kind===row.kind&&(!next.localOnly||local))??null;
 };
 if(edge?.originals){
   const originals=edge.originals.map(resolve).filter(Boolean);
   return originals.length?{...edge,originals}:null;
 }
 return resolve(edge);
}
