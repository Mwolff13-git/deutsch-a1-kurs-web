// Optional, read-only projection sidecar. No change to source entries, IDs,
// theme routing, existing progress records, or capability execution order.
import {stepExpansionV3} from './network-step-expansion-data.js';
import {stepGroupRegister} from './network-step-register.js';
import {stepCompletionRules} from './network-step-completion.js';
// Optional continuation can be unavailable while the intact V3 remains usable.
const stepExpansionV4=(await import('./network-step-expansion-v4-data.js').catch(()=>null))?.stepExpansionV4??null;
const lanes=new Set(['words','grammar','listening','reading','response']);
const rules=new Set(['learned','correct','reviewed']);
const legacyRules=Object.freeze({...stepCompletionRules,...stepExpansionV3.rules});
const reviewedContinuationRules=Object.create(null);
for(const row of Array.isArray(stepExpansionV4?.entries)?stepExpansionV4.entries:[]){
 if(typeof row?.id==='string'&&!Object.hasOwn(legacyRules,row.id)&&rules.has(row.rule)&&stepExpansionV4.rules?.[row.id]===row.rule)reviewedContinuationRules[row.id]=row.rule;
}
export const expandedStepCompletionRules=Object.freeze({...legacyRules,...reviewedContinuationRules});

function prepareStepExpansionV3({overview,nodes,edges,active}){
 if(!active||overview.sourceCommit!==stepExpansionV3.sourceCommit||stepExpansionV3.schema!=='lernnetz-step-expansion/v3')return null;
 const existing=new Set(overview.nodes.filter(n=>n.kind==='skill'||n.kind==='entry'&&n.stage===5).map(n=>n.id));
 const added=new Map(),register={...stepGroupRegister},familyTitles=new Map();
 for(const [key,title] of Object.entries(stepExpansionV3.familyTitles)){
   if(!Array.isArray(title)||title.length!==2||title.some(v=>typeof v!=='string'||!v.trim()))return null;
   familyTitles.set(key,Object.freeze([...title]));
 }
 for(const r of stepExpansionV3.entries){
   const n=nodes.get(r.id);
   if(!n||n.kind!=='entry'||n.href!==r.href||n.progressId!==r.id||existing.has(r.id)||added.has(r.id)||Object.hasOwn(register,r.id)||
      !Number.isInteger(r.stage)||r.stage<1||r.stage>5||!lanes.has(r.lane)||!familyTitles.has(r.family)||!rules.has(r.rule)||
      stepExpansionV3.rules[r.id]!==r.rule||!Number.isInteger(r.order))return null;
   const title=r.title?Object.freeze([...r.title]):n.title;
   added.set(n.id,Object.freeze({...n,title,stage:r.stage,subrank:r.order,order:10000+r.order,stepExpansion:true}));
   register[n.id]=Object.freeze([r.lane,r.family,'reviewed-expansion',r.type]);
 }
 const newEdges=[],adjacency=new Map(),ids=new Set();
 const stepNode=id=>added.get(id)??nodes.get(id);
 for(const r of stepExpansionV3.relations){
   const a=stepNode(r.a),b=stepNode(r.b);
   if(!a||!b||!(existing.has(r.a)||added.has(r.a))||!(existing.has(r.b)||added.has(r.b))||edges.has(r.id)||ids.has(r.id)||
     (r.fullType==='optional'?a.stage<=b.stage:r.kind!=='sequence'||a.stage>b.stage))return null;
   const edge=Object.freeze({...r,reason:Object.freeze([...r.reason])});
   ids.add(edge.id);newEdges.push(edge);
   for(const endpoint of [r.a,r.b]){
     if(!adjacency.has(endpoint))adjacency.set(endpoint,[]);
     adjacency.get(endpoint).push(edge);
   }
 }
 if(added.size!==108||familyTitles.size!==55||newEdges.length!==27)return null;
 return {added,register:Object.freeze(register),familyTitles,edges:newEdges,adjacency,stepNode,
   // Only explicitly reviewed expansion relations are shown for new entries;
   // original relations stay reachable in the topic projection unchanged.
   oldEdgeAllowed:e=>!added.has(e.a)&&!added.has(e.b)};
}

// The continuation is built into independent temporary collections. Any
// invalid row/edge rejects the whole addendum without mutating the V3 maps.
const pairKey=(a,b)=>JSON.stringify([a,b].sort());
const titleOK=title=>Array.isArray(title)&&title.length===2&&title.every(s=>typeof s==='string'&&s.trim())&&title[1]!=='学习内容';
function continueStepExpansion(base,{overview,nodes,edges,data}){
 if(!base||data?.sourceCommit!==overview.sourceCommit||data.schema!=='lernnetz-step-expansion/v4'||
    !Array.isArray(data.entries)||data.entries.length!==43||!data.familyTitles||!data.rules||!Array.isArray(data.relations)||data.relations.length!==24||
    Object.keys(data.familyTitles).length!==22||Object.keys(data.rules).length!==43)return null;
 const existing=new Set(overview.nodes.filter(n=>n.kind==='skill'||n.kind==='entry'&&n.stage===5).map(n=>n.id));
 const usedTargets=new Set([...existing,...base.added.keys()].map(id=>base.stepNode(id)?.progressId??id));
 const added=new Map(base.added),register={...base.register},familyTitles=new Map(base.familyTitles),newIds=new Set();
 const scopes=new Map(stepExpansionV3.entries.map(r=>[r.family,r.stage+':'+r.lane]));
 const introduced=new Set(Object.keys(data.familyTitles)),usedFamilies=new Set();
 for(const [key,title] of Object.entries(data.familyTitles)){
   if(familyTitles.has(key)||!titleOK(title))return null;
   familyTitles.set(key,Object.freeze([...title]));
 }
 for(const [i,r] of data.entries.entries()){
   if(!r||typeof r.id!=='string'||!Number.isInteger(r.stage)||r.stage<1||r.stage>4||
      !lanes.has(r.lane)||!familyTitles.has(r.family)||!rules.has(r.rule)||!titleOK(r.title)||
      data.rules[r.id]!==r.rule||r.order!==108+i||!['card','choice','listen','self','form','order','match','text'].includes(r.type))return null;
   const n=nodes.get(r.id),scope=r.stage+':'+r.lane;
   if(!n||n.kind!=='entry'||n.href!==r.href||n.progressId!==r.id||existing.has(r.id)||added.has(r.id)||usedTargets.has(r.id)||
      Object.hasOwn(register,r.id)||Object.hasOwn(legacyRules,r.id)||scopes.has(r.family)&&scopes.get(r.family)!==scope)return null;
   if(introduced.has(r.family)){
     if(!r.family.startsWith('xt-'+r.stage+'-'+r.lane+'-'))return null;
     usedFamilies.add(r.family);
   }else if(!scopes.has(r.family))return null;
   scopes.set(r.family,scope);
   newIds.add(r.id);usedTargets.add(r.id);
   added.set(r.id,Object.freeze({...n,title:Object.freeze([...r.title]),stage:r.stage,subrank:r.order,order:10000+r.order,stepExpansion:true}));
   register[r.id]=Object.freeze([r.lane,r.family,'reviewed-expansion',r.type]);
 }
 if(newIds.size!==43||usedFamilies.size!==22||familyTitles.size!==77||scopes.size!==77)return null;
 const newEdges=[...base.edges],adjacency=new Map([...base.adjacency].map(([id,list])=>[id,[...list]]));
 const ids=new Set(base.edges.map(e=>e.id)),pairs=new Set([...edges.values(),...base.edges].filter(e=>!newIds.has(e.a)&&!newIds.has(e.b)).map(e=>pairKey(e.a,e.b)));
 const stepNode=id=>added.get(id)??nodes.get(id);
 for(const r of data.relations){
   if(!r||typeof r.id!=='string'||!/^step-expansion:v4-review:\d{2}$/.test(r.id)||edges.has(r.id)||ids.has(r.id)||
      (!newIds.has(r.a)&&!newIds.has(r.b))||r.a===r.b||
      !(existing.has(r.a)||added.has(r.a))||!(existing.has(r.b)||added.has(r.b))||!stepNode(r.a)||!stepNode(r.b)||
      r.kind!=='graph-relation'||r.fullType!=='recommendation'||r.direction!=null||!titleOK(r.reason)||
      r.source!=='astra-curated-content-review:20261226'||pairs.has(pairKey(r.a,r.b)))return null;
   const {id,a,b,kind,fullType,reason,source}=r;
   const edge=Object.freeze({id,a,b,kind,fullType,reason:Object.freeze([...reason]),source});
   ids.add(edge.id);pairs.add(pairKey(a,b));newEdges.push(edge);
   for(const endpoint of [a,b]){
     if(!adjacency.has(endpoint))adjacency.set(endpoint,[]);
     adjacency.get(endpoint).push(edge);
   }
 }
 if(newEdges.length!==51)return null;
 return {added,register:Object.freeze(register),familyTitles,edges:newEdges,adjacency,stepNode,revision:4,
   oldEdgeAllowed:e=>!added.has(e.a)&&!added.has(e.b)};
}

export function prepareStepExpansion({revision=3,continuation=stepExpansionV4,...options}){
 const base=prepareStepExpansionV3(options);
 if(!base)return null;
 if(revision===4){
   try{const next=continueStepExpansion(base,{...options,data:continuation});if(next)return next;}catch{/* Fail closed to the independently validated V3. */}
 }
 return {...base,revision:3};
}

// A backward transition is a dashed, non-prerequisite relation in the free
// map; if the learner chooses that particular capability it is mandatory
// in the authored sequence. Match the reviewed evidence, never infer from
// arbitrary edge IDs or stage numbers alone.
export function isCapabilitySequenceReview(edge){
 return edge?.fullType==='optional'&&stepExpansionV3.evidence.some(row=>
   row.optional&&row.edgeId===edge.id&&row.a===edge.a&&row.b===edge.b);
}
