import {fitSpreadZoom} from './skill-network-spread.js';
// A focus view shows only real, direct learning links. Membership is navigation,
// not a prerequisite; an incoming transfer is an opportunity to recall.
export function focusLinks(edges,id){
 const result={before:[],after:[],reuseBefore:[],reuseAfter:[]};
 for(const e of edges){
  if(e.a!==id&&e.b!==id)continue;
  const forward=e.a===id, other=forward?e.b:e.a;
  if(e.kind==='sequence')result[forward?'after':'before'].push(other);
  if(e.kind==='relation')result[forward?'reuseAfter':'reuseBefore'].push(other);
 }
 return result;
}
export function focusView(node,peers){
 let dx=0,dy=0;
 for(const n of peers){dx=Math.max(dx,Math.abs(n.x-node.x));dy=Math.max(dy,Math.abs(n.y-node.y));}
 return {x:node.x,y:node.y,z:Math.min(2.85,470/(dx+42),405/(dy+42))};
}

// Do not let an optional, distant transfer shrink the selected learning path.
export function stepFocus(node, links, byId){
 const sequence=[...new Set([...links.before,...links.after])];
 const related=[...new Set([...links.reuseBefore,...links.reuseAfter])];
 const bounds=focusView(node,(sequence.length?sequence:related.slice(0,1)).map(id=>byId.get(id)).filter(Boolean));
 const view={...bounds,z:bounds.z<=1?bounds.z:fitSpreadZoom(bounds.z)};
 const context=new Set(related.filter(id=>!sequence.includes(id)&&id!==node.id));
 return {view,context,hasSequence:sequence.length>0};
}
export function showFocusRelations(focus,z){
 return !focus.hasSequence||z>=focus.view.z*1.22;
}
export function focusStatusParts(node,group,{shown=false,expanded=false}={}){
 if(node?.position&&group?.title){
   const [de,zh]=group.title;
   return [de+' › Schritt '+node.position+(shown?' · Verben':''),zh+' › 第 '+node.position+' 步'+(shown?' · 动词':'')];
 }
 return shown?['3 · Verben am Lernknoten','学习节点的动词']:expanded?['2 · Fähigkeiten','学习技能']:['1 · Übersicht','总览'];
}
export function focusStatus(node,group,options){
 return focusStatusParts(node,group,options).join(' · ');
}
