// Presentation-only: never modifies progress, navigation, or the course graph.
import {canonicalTaskId} from './learning-progress-v2.js';
import {isReviewedCrossType} from './network-v2-full-bundles.js';
import {expandedStepCompletionRules as stepCompletionRules} from './network-step-expansion.js';

export const stepTrackIcons=Object.freeze({
 words:'M2 3h6l2 2 2-2h6v14h-6l-2 2-2-2H2z M10 5v14',
 grammar:'M3 17l5-13 5 13 M5 12h6 M15 17l3-7 3 7',
 listening:'M3 13v-2a7 7 0 0114 0v2 M3 12h3v6H3z M14 12h3v6h-3z',
 reading:'M5 2h8l4 4v12H5z M8 8h6 M8 11h6 M8 14h6',
 response:'M3 3h14v11H9l-5 4v-4H3z M6 7h8 M6 10h6',
});
const shortTitles={
 words:['Wörter','词汇'],grammar:['Grammatik','语法'],listening:['Hören','听力'],
 reading:['Lesen','阅读'],response:['Schreiben','写作'],
};
export const trackCompactTitle=lane=>shortTitles[lane.id]??lane.title;
// Fit the two complete language labels to a lane's own slot. On narrow
// screens a meaningful abbreviation is preferable to tiny compressed glyphs.
const abbreviations={
 words:['Wort','词汇'],grammar:['Gramm.','语法'],listening:['Hör.','听力'],
 reading:['Les.','阅读'],response:['Schreib.','写作'],
};
const tinyTitles={
 words:['Wort','词汇'],grammar:['Gram.','语法'],listening:['Hör.','听力'],
 reading:['Les.','阅读'],response:['Text','写作'],
};
export function trackCaptionChoice(lane,width,measure){
 const options=[lane.title,trackCompactTitle(lane),abbreviations[lane.id],tinyTitles[lane.id]].filter(Boolean);
 return options.find(copy=>copy.every((word,i)=>measure(word,i===1)<=width-3))
   ??options.at(-1);
}

export const trackStateCopy={
 unknown:['?','Lernstand nicht verfügbar','学习进度不可用'],fresh:['○','Neu','未练习'],active:['↻','In Arbeit / Wiederholen','学习中 / 待复习'],
 learned:['✓','Lernziel erreicht','已完成学习目标'],
};
const sequenceKinds=new Set(['sequence','graph-sequence','prerequisite']);
export const isTrackSequence=edge=>!!edge&&!edge.originals&&!isReviewedCrossType(edge)&&sequenceKinds.has(edge.kind);

export function trackDue(records,id,now=Date.now()){
 const target=canonicalTaskId(id),record=target&&records?.get(target);
 return Boolean(record&&record.dueAt!=null&&record.dueAt<=now);
}

export function trackTaskState(records,id,now=Date.now(),rules=stepCompletionRules){
 const target=canonicalTaskId(id),r=target&&records?.get(target);
 if(!r)return 'fresh';
 if(trackDue(records,id,now))return 'active';
 const expected=Object.hasOwn(rules,target)?rules[target]:undefined;
 return r.result===(expected??'learned')?'learned':'active';
}

export function trackGroupSummary(records,targets,now=Date.now(),rules=stepCompletionRules){
 const canonical=[...new Set(targets.map(canonicalTaskId).filter(Boolean))];
 const states=canonical.map(id=>trackTaskState(records,id,now,rules));
 const learned=states.filter(state=>state==='learned').length,total=canonical.length;
 return {learned,total,state:total>0&&learned===total?'learned':states.some(s=>s!=='fresh')?'active':'fresh'};
}

export function trackEdgeState(a,b){
 return a==='unknown'||b==='unknown'?'unknown':a==='fresh'||b==='fresh'?'fresh':a==='learned'&&b==='learned'?'learned':'active';
}

export function trackRelationState(edge,endpoints,nodeState){
 const state=trackEdgeState(nodeState(endpoints.a),nodeState(endpoints.b));
 if(edge.filteredCross&&edge.originals?.length){
   const states=edge.originals.map(row=>trackEdgeState(nodeState(row.a),nodeState(row.b)));
   return states.includes('unknown')?'unknown':states.includes('fresh')?'fresh':states.includes('active')?'active':'learned';
 }
 if(!edge.originals?.length||state==='fresh'||state==='unknown')return state;
 // Aggregation never promotes a partly new endpoint or conceals an unfinished
 // underlying connection. Evidence stays editable only in the course graph.
 const evidence=edge.originals.map(row=>trackEdgeState(nodeState(row.a),nodeState(row.b)));
 if(evidence.includes('fresh'))return 'fresh';
 return state==='active'||evidence.includes('active')?'active':'learned';
}

export function trackDirection(edge){
 if(!isTrackSequence(edge))return null;
 if(['b-to-a','reverse'].includes(edge.direction))return 'start';
 // The imported legacy graph encodes the authored sequence from a to b.
 return ['a-to-b','forward','as-recorded-not-inferred'].includes(edge.direction)?'end':null;
}
