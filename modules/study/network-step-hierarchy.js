// Display-only five-layer curriculum over the canonical ranked steps.
// Memberships and navigation links in this file are not source graph edges.
import {buildStepGroups} from './network-step-groups.js';
import {stepGroupRegister} from './network-step-register.js';
import {skillPaths} from './skill-tree-data.js';
import {pilotSections} from './rail-pilot-data.js';
import {progressState} from './skill-network-progress.js';

export const STEP_STAGES=Object.freeze([
 ['Grundlagen','基础'],['Verstehen','理解'],['Anwenden','应用'],['Transfer','迁移'],['Prüfungsvorbereitung','备考']
]);
export const STEP_LEVELS=Object.freeze([
 ['Übersicht','总览'],['Kompetenzen','技能'],['Inhaltliche Gruppen','内容分组'],['Einzelne Lernschritte','单个学习步骤'],['Lerninhalte & Verbindungen','学习内容与关联']
]);
const familyTitles=new Map([
 ...skillPaths.map(p=>[p.id,p.title]),
 ...pilotSections.map((p,i)=>['pilot-zug-'+(i+1),p.title]),
 ['pruefungsvorbereitung',STEP_STAGES[4]]
]);
export const SEMANTIC_STEP_KEY=/^(?:sstage:[1-5]|sgrp:[1-5]:(?:words|grammar|listening|reading|response)|sfam:[1-5]:(?:words|grammar|listening|reading|response):[a-z0-9-]+)$/;
export const isStepVirtual=n=>['step-stage','step-group','step-family'].includes(n?.kind);
export const stepVirtualLevel=n=>n?.kind==='step-stage'?2:n?.kind==='step-group'?3:n?.kind==='step-family'?4:5;
const byId=rows=>new Map(rows.map(n=>[n.id,n]));
const unique=rows=>[...byId(rows).values()];
const completed=new Set(['correct','learned','reviewed']);
export function stepCompletion(members,nodes,snapshot){
 const ids=members.filter(id=>nodes.has(id));
 return {done:ids.reduce((sum,id)=>sum+Number(completed.has(progressState(snapshot,nodes.get(id).progressId))),0),total:ids.length};
}
export function createStepHierarchy(raw,{permit=()=>true,edgeAllowed=()=>true}={}){
 const grouped=buildStepGroups(raw,{permit,edgeAllowed});
 if(!grouped)return null;
 const canonical=byId(raw.nodes.filter(permit)),stages=[],families=[],groups=grouped.groups.map(g=>({...g,parentId:'sstage:'+g.stage,children:[]}));
 const memberFamily=new Map();
 for(const g of groups){
   const familyRows=new Map();
   for(const {node,family} of g.rows){
     const rows=familyRows.get(family)??[];rows.push(node);familyRows.set(family,rows);
   }
   for(const [family,rows] of familyRows){
     // The audit register supplies each family; never guess a topic from text.
     const title=familyTitles.get(family);
     if(!title)throw Error('Unlabelled step family '+family);
     const id='sfam:'+g.stage+':'+g.lane.id+':'+family;
     const node={kind:'step-family',id,stage:g.stage,title,members:rows.map(n=>n.id),children:rows.map(n=>n.id),parentId:g.id,family};
     g.children.push(id);families.push(node);
     for(const n of rows)memberFamily.set(n.id,id);
   }
 }
 for(const [i,title] of STEP_STAGES.entries()){
   const stage=i+1,children=groups.filter(g=>g.stage===stage);
   const unassigned=grouped.unassigned.filter(n=>n.stage===stage);
   if(children.length||unassigned.length)stages.push({id:'sstage:'+stage,kind:'step-stage',stage,title,
     members:[...children.flatMap(g=>g.members),...unassigned.map(n=>n.id)],children:[...children.map(n=>n.id),...unassigned.map(n=>n.id)]});
 }
 const virtual=byId([...stages,...groups,...families]);
 return {...grouped,canonical,stages,groups,families,virtual,memberFamily,byGroup:byId(groups)};
}
const resourceAliasPrefix='sresource:';
export const embeddedStepId=id=>typeof id==='string'&&id.startsWith(resourceAliasPrefix)?id.slice(resourceAliasPrefix.length):null;
// Existing course entries retain their real entry IDs and routes. Embedded
// steps have no separate canonical entry; a display alias opens the original
// step route with its existing progress key, not a newly manufactured exercise.
export function sourceResource(node,index,permit=()=>true){
 const row=stepGroupRegister[node?.id];if(!row||!permit(node))return null;
 if(node.kind==='entry')return node;
 const source=index.get(row[2]);if(source&&permit(source)&&source.href)return source;
 if(!row[2].startsWith('embedded:')||!node.href)return null;
 return {id:resourceAliasPrefix+node.id,kind:'step-resource',title:row[3]==='card'?['Lernkarte','学习卡']:['Übung','练习'],
   href:node.href,progressId:node.progressId,stage:node.stage,stepOwner:node.id};
}
export function stepHierarchyProjection(h,index,{focusId,virtualId,permit=()=>true,edgeAllowed=()=>true,pilot=false,deep=false}={}){
 const rootId='a1-root',active=h.virtual.get(virtualId)??null,root=!active&&focusId===rootId;
 const get=id=>h.virtual.get(id)??index.get(id);
 const focus=active??get(focusId);if(!focus||!permit(focus))return null;
 let main=[],next=[],navLinks=[],edges=[],evidence=[],parents=[];
 const neighborRows=id=>index.neighbors(id,{pilot}).filter(r=>permit(r.node));
 const exactIncident=id=>neighborRows(id).flatMap(r=>r.edges.filter(e=>edgeAllowed(e,index.get(e.a),index.get(e.b))));
 const nav=(a,b)=>{if(a!==b)navLinks.push({a,b});};
 const linkPreview=(parent,node,relationship=false)=>{
   if(!node||!permit(node)||node.id===parent)return;
   next.push(node);if(!relationship)nav(parent,node.id);
 };
 if(root){
   main=h.stages;
   for(let i=1;i<main.length;i++)nav(main[i-1].id,main[i].id);
   for(const g of main)for(const id of g.children)linkPreview(g.id,get(id));
   evidence=h.exact; // all exact links still individually accessible in the picker
 }else if(active){
   main=[active,...active.children.map(get).filter(permit)];
   for(const child of main.slice(1))nav(active.id,child.id);
   if(active.kind==='step-family'&&deep){
     for(const n of main.slice(1)){
       linkPreview(n.id,sourceResource(n,index,permit));
       for(const r of neighborRows(n.id)){
         if(h.canonical.has(r.node.id)||r.node.kind==='legacy-hub')continue;
         const exact=r.edges.filter(e=>edgeAllowed(e,index.get(e.a),index.get(e.b)));
         if(exact.length){linkPreview(n.id,r.node,true);edges.push(...exact);}
       }
     }
   }else if(active.kind!=='step-family'){
     for(const child of main.slice(1))for(const id of child.children??[])linkPreview(child.id,get(id));
   }
   const membership=new Set(active.members);
   evidence=h.exact.filter(e=>membership.has(e.a)||membership.has(e.b));
   if(active.kind==='step-family')for(const n of main.slice(1))evidence.push(...exactIncident(n.id));
 }else{
   main=[focus,...neighborRows(focus.id).filter(row=>row.edges.some(e=>edgeAllowed(e,index.get(e.a),index.get(e.b)))).map(r=>r.node)];
   const resource=sourceResource(focus,index,permit);
   if(resource&&resource.id!==focus.id){main.push(resource);nav(focus.id,resource.id);}
   edges=exactIncident(focus.id);
   evidence=edges;
 }
 main=unique(main);const mainIds=new Set(main.map(n=>n.id));next=unique(next).filter(n=>!mainIds.has(n.id));
 const nodes=[...main,...next],ids=new Set(nodes.map(n=>n.id));
 edges=unique(edges).filter(e=>ids.has(e.a)&&ids.has(e.b));
 return {mode:'steps',rootId,local:!root,stepOverview:root,stepVirtual:active,stepGroups:h,stepEvidence:unique(evidence),
   nodes,edges,navLinks:navLinks.filter(e=>ids.has(e.a)&&ids.has(e.b)),available:main,byId:byId(nodes),nextIds:new Set(next.map(n=>n.id)),
   nextEdgeIds:new Set(edges.filter(e=>next.some(n=>n.id===e.a||n.id===e.b)).map(e=>e.id)),nextTotal:next.length,
   groups:[],activeGroup:null,groupedEntries:new Set(),packageOptions:[]};
}
// Each stage has its own row. At overview fit the five primary circles and
// the real competency dots all fit at 1:1 CSS pixels. No fabricated relation
// arrows: the four straight links are only an orientation aid.
export function layoutStepHierarchyOverview(h,frame){
 const {width,height}=frame,positions=new Map(),stageX=width*.32,firstY=57,spacing=(height-firstY-24)/4;
 for(const [i,stage] of h.stages.entries()){
   const y=firstY+i*spacing;positions.set(stage.id,{x:stageX,y});
   for(const [j,id] of stage.children.entries()){
     const x=width*.54+(j+.5)*width*.41/stage.children.length;
     positions.set(id,{x,y:y+5});
   }
 }
 return {positions,bounds:{minX:0,minY:0,maxX:width,maxY:height},completeCamera:{x:width/2,y:height/2,z:1}};
}

// Stable, screen-space station layout. Branches keep all points in view
// initially; zoom scales distances instead of re-seating points. Ranked
// predecessor/successor direction remains explicit only at a canonical step.
export function layoutLocalStepHierarchy(projection,frame,focusId){
 const {width:w,height:h}=frame,positions=new Map([[focusId,{x:0,y:0}]]);
 const others=projection.available.filter(n=>n.id!==focusId),focus=projection.byId.get(focusId);
 const x=Math.max(16,w/2-25),y=Math.max(16,h/2-32);
 function ellipse(angle,scale=1){return {x:x*scale*Math.cos(angle),y:y*scale*Math.sin(angle)};}
 if(projection.stepVirtual){
   const count=others.length,angles=new Map();
   others.forEach((node,i)=>{
     // One child is placed underneath. Two or more have circular, consistent
     // seats with headings above, independent of preview visibility.
     const a=count===1?Math.PI/2:-Math.PI/2+(i+.5)*2*Math.PI/count;
     angles.set(node.id,a);positions.set(node.id,ellipse(a,.61));
   });
   const previews=projection.nodes.filter(n=>projection.nextIds.has(n.id));
   const parents=new Map();
   for(const {a,b} of [...projection.navLinks,...projection.edges]){
     const parent=angles.has(a)&&projection.nextIds.has(b)?a:angles.has(b)&&projection.nextIds.has(a)?b:null;
     const child=parent===a?b:a;
     if(parent&&!parents.has(child))parents.set(child,parent);
   }
   // Shared resource appears only once. Group its preview by a real parent;
   // the full exact edge evidence remains available independently.
   previews.sort((a,b)=>(angles.get(parents.get(a.id))??0)-(angles.get(parents.get(b.id))??0)||a.id.localeCompare(b.id));
   previews.forEach((node,i)=>positions.set(node.id,ellipse(-Math.PI/2+(i+.5)*2*Math.PI/previews.length)));
 }else{
   const rank=n=>[n.stage??focus.stage,n.subrank??0];
   const relation=n=>!n.stage||n.kind==='step-resource'?0:(rank(n)[0]-rank(focus)[0]||rank(n)[1]-rank(focus)[1]);
   const before=others.filter(n=>relation(n)<0),after=others.filter(n=>relation(n)>0),peers=others.filter(n=>!relation(n));
   // Top and bottom arc keep every actual ranked predecessor and successor
   // on their chronological side. Unranked tools and resources fan out left/right.
   before.forEach((n,i)=>positions.set(n.id,ellipse(Math.PI+(i+1)*Math.PI/(before.length+1),.89)));
   after.forEach((n,i)=>positions.set(n.id,ellipse((i+1)*Math.PI/(after.length+1),.89)));
   const halves=[peers.filter((_,i)=>i%2===0),peers.filter((_,i)=>i%2)];
   halves.forEach((nodes,side)=>nodes.forEach((n,i)=>{
     const a=-.20*Math.PI+(i+1)*.40*Math.PI/(nodes.length+1);
     positions.set(n.id,ellipse(side?a:Math.PI-a,.83));
   }));
 }
 return {positions,bounds:{minX:-w/2,minY:-h/2,maxX:w/2,maxY:h/2},completeCamera:{x:0,y:0,z:1}};
}
