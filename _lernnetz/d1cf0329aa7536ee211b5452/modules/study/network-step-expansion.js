// Optional, read-only projection sidecar. No change to source entries, IDs,
// theme routing, existing progress records, or capability execution order.
import {stepExpansionV3} from './network-step-expansion-data.js';
import {stepGroupRegister} from './network-step-register.js';
import {stepCompletionRules} from './network-step-completion.js';
const lanes=new Set(['words','grammar','listening','reading','response']);
const rules=new Set(['learned','correct','reviewed']);
export const expandedStepCompletionRules=Object.freeze({...stepCompletionRules,...stepExpansionV3.rules});

export function prepareStepExpansion({overview,nodes,edges,active}){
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

// A backward transition is a dashed, non-prerequisite relation in the free
// map; if the learner chooses that particular capability it is mandatory
// in the authored sequence. Match the reviewed evidence, never infer from
// arbitrary edge IDs or stage numbers alone.
export function isCapabilitySequenceReview(edge){
 return edge?.fullType==='optional'&&stepExpansionV3.evidence.some(row=>
   row.optional&&row.edgeId===edge.id&&row.a===edge.a&&row.b===edge.b);
}
