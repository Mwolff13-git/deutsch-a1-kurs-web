import {stepGroupRegister} from './network-step-register.js';
import {canonicalTaskId} from './learning-progress-v2.js';

export const STEP_LANES=Object.freeze([
 ['words','Wörter & Zahlen','词汇与数字'],
 ['grammar','Grammatik','语法'],
 ['listening','Hören','听力'],
 ['reading','Lesen','阅读'],
 ['response','Schreiben & Antworten','写作与应答']
].map(([id,de,zh],i)=>Object.freeze({id,number:i+1,title:Object.freeze([de,zh])})));
const laneById=new Map(STEP_LANES.map(l=>[l.id,l]));
const compare=(a,b)=>a<b?-1:a>b?1:0;
const ranked=n=>Number.isInteger(n.stage)&&n.stage>=1&&n.stage<=5&&
 (n.kind==='skill'||n.kind==='entry'&&(n.stage===5||n.stepExpansion===true));
export const stepGroupsKey=/^sgrp:[1-5]:(?:words|grammar|listening|reading|response)$/;
export const isStepGroup=n=>n?.kind==='step-group';

/** Pure display derivation of permitted canonical nodes and relations. */
export function buildStepGroups(raw,{permit=()=>true,edgeAllowed=()=>true,register=raw?.stepRegister??stepGroupRegister}={}){
 if(!raw)return null;
 const nodes=raw.nodes.filter(permit), byId=new Map(nodes.map(n=>[n.id,n]));
 const grouped=new Map(),memberGroup=new Map(),interfaceNodes=[],unassigned=[];
 for(const n of nodes){
   if(!ranked(n)){interfaceNodes.push(n);continue;}
   const [laneId,family]=register[n.id]??[],lane=laneById.get(laneId);
   // Missing classification stays individually reachable, never silently
   // classified or included in a misleading group count.
   if(!lane||!family){unassigned.push(n);continue;}
   const key='sgrp:'+n.stage+':'+lane.id;
   const group=grouped.get(key)??{id:key,key,kind:'step-group',stage:n.stage,lane,parentId:raw.rootId,title:lane.title,rows:[],internal:[]};
   group.rows.push({node:n,family});grouped.set(key,group);memberGroup.set(n.id,key);
 }
 const groups=[...grouped.values()].sort((a,b)=>a.stage-b.stage||a.lane.number-b.lane.number);
 for(const g of groups){
   g.rows.sort((a,b)=>compare(a.family,b.family)||(a.node.subrank??0)-(b.node.subrank??0)||
     (a.node.order??0)-(b.node.order??0)||compare(a.node.id,b.node.id));
   g.members=g.rows.map(r=>r.node.id);
   // A displayed access keeps its own context, but aliases share one learning result.
   g.targets=[...new Set(g.rows.map(({node})=>canonicalTaskId(node.progressId??node.id)).filter(Boolean))];
 }
 const byGroup=new Map(groups.map(g=>[g.id,g])), bundles=new Map(), navigational=[], exact=[], seen=new Set();
 for(const e of [...raw.edges].sort((a,b)=>compare(a.id,b.id))){
   const a=byId.get(e.a),b=byId.get(e.b);
   if(!a||!b||seen.has(e.id)||!edgeAllowed(e,a,b))continue;
   seen.add(e.id);exact.push(e);
   const from=memberGroup.get(e.a),to=memberGroup.get(e.b);
   if(!from||!to){navigational.push(e);continue;}
   if(from===to){byGroup.get(from).internal.push(e);continue;}
   const id='step-bundle:'+JSON.stringify([from,to,e.kind,e.direction??'']);
   const bucket=bundles.get(id)??{id,a:from,b:to,kind:e.kind,direction:e.direction,originals:[]};
   bucket.originals.push(e);bundles.set(id,bucket);
 }
 const targets=[...new Set(groups.flatMap(group=>group.targets))];
 return {groups,byGroup,memberGroup,targets,interfaceNodes,unassigned,exact,navigational,bundles:[...bundles.values()]};
}

// Two numbers only where accesses would otherwise overstate learning goals.
export function stepCountLabel(accesses,targets=accesses){
 if(accesses!==targets)return [
   `${accesses} ${accesses===1?'Zugang':'Zugänge'} · ${targets} ${targets===1?'Lernziel':'Lernziele'}`,
   `${accesses} 个入口 · ${targets} 个学习目标`
 ];
 return [`${accesses} ${accesses===1?'Lernschritt':'Lernschritte'}`,`${accesses} 个学习步骤`];
}

/** Compact layout in CSS-pixel world units. The opening camera is 1:1. */
export function layoutStepGroups(grouped,frame,{tracks=false}={}){
 const {width,height}=frame, positions=new Map();
 const bands=[];
 const margin=6,top=tracks?33:66,gap=7,bandHeight=Math.max(1,(height-top-margin-4*gap)/5);
 const gridMargin=Math.max(18,width*.07),spacing=(width-2*gridMargin)/5;
 for(let i=0;i<5;i++){const minY=top+i*(bandHeight+gap);bands.push({stage:i+1,minY,maxY:minY+bandHeight,headingEndY:minY+23});}
 for(const g of grouped.groups){
   const p={x:gridMargin+(g.lane.number-.5)*spacing,y:bands[g.stage-1].minY+bandHeight*(tracks ? .75 : .68)};
   positions.set(g.id,p);
   // Per-group partial preview is seated deterministically by curricular
   // family. Old positions don't change when another lens is revealed.
   g.rows.forEach(({node},i)=>{
     const a=-Math.PI/2+i*2.399963229728653;
     const r=28+14*Math.sqrt(i);
     positions.set(node.id,{x:p.x+r*Math.cos(a),y:p.y+r*Math.sin(a)});
   });
 }
 const portal=grouped.interfaceNodes.find(n=>n.kind==='navigation');
 const root=grouped.interfaceNodes.find(n=>n.kind==='root');
 if(root)positions.set(root.id,{x:tracks?width/2:width*.27,y:tracks?16:19});
 if(portal)positions.set(portal.id,{x:width*.64,y:19});
 const bounds={minX:0,minY:0,maxX:width,maxY:height};
 return {positions,bands,bounds,columns:STEP_LANES.map(l=>gridMargin+(l.number-.5)*spacing),columnY:45,completeCamera:{x:width/2,y:height/2,z:1}};
}
