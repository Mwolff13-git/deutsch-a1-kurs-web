import {pilotDisplayMetadata} from './network-v2-pilot-metadata.js';
import {packageInSubtopic} from './network-v4-presentation.js';
import {canonicalTaskId} from './learning-progress-v2.js';

import {readingPilot,meetingPilot,readGroups,meetGroups} from './network-v2-pilot-keys.js';
export const pilotPageSize=6;
const groupPrefix='pilot-group:';
const pair=title=>title&&[title.de,title.zh].every(t=>typeof t==='string'&&Boolean(t.trim())&&t===t.trim()&&t.length<=120&&!/[\p{Cc}<>]/u.test(t))
 ?Object.freeze([title.de,title.zh]):null;
const sameSet=(a,b)=>a.size===b.size&&[...a].every(x=>b.has(x));
const routeMatches=node=>node.id===node.setId+'/'+node.entryId&&
 ['#ueben/','#lernweg/'].some(p=>node.href===p+node.id);
const noop=()=>true;

/**
 * Display-only annotations over the live canonical graph. No alias, route,
 * course paragraph, answer or progress entry is loaded from the sidecar.
 * Either a complete branch still agrees with its reviewed topology or that
 * branch remains the old, normal graph; partial pilots are never represented.
 */
export function createSemanticPilot({index,readingGroup,permit=noop,edgeAllowed=noop,data=pilotDisplayMetadata}={}){
 const branches=new Map(),labels=new Map();
 if(data?.schema!=='lernnetz-v2-pilot-anzeige-1'||!index)return {branches,labels};
 const safe=id=>{const node=index.get(id);return node&&permit(node)?node:null;};
 function addBranch(key,parent,source,groupIds,targetIds,member){
   if(source?.ast!==parent.id||!Array.isArray(source.gruppen)||source.gruppen.length!==groupIds.length)return;
   const access=new Set(),rows=new Set(),groupNodes=[],byKey=new Map();
   for(const [number,groupId] of groupIds.entries()){
     const group=source.gruppen[number], title=pair(group?.titel);
     if(group?.id!==groupId||!title||!Array.isArray(group.eintraege)||!group.eintraege.length)return;
     const members=[];
     for(const row of group.eintraege){
       const t=pair(row?.titel),value=member(row);
       if(!t||!value||rows.has(row.id)||access.has(value.node.id)||!targetIds.has(value.node.id))return;
       const context=row.kontext?pair(row.kontext):value.source?.title??null;
       const mapTitle=row.kartentitel?pair(row.kartentitel):null;
       if((row.kontext&&!context)||(row.kartentitel&&!mapTitle))return;
       access.add(value.node.id);rows.add(row.id);
       members.push(Object.freeze({...value.node,title:t,pilotId:row.id,pilotMapTitle:mapTitle,pilotTitleDetails:context,pilotSource:value.source??null,
         pilotKey:key,pilotGroupKey:groupId}));
     }
     const g=Object.freeze({id:groupPrefix+key+':'+groupId,key:groupId,pilotKey:key,parentId:parent.id,kind:'group',title,
       members:Object.freeze(members.map(item=>item.id)),href:null,themeIds:parent.themeIds??[],order:number});
     byKey.set(groupId,Object.freeze({group:g,rows:Object.freeze(members)}));groupNodes.push(g);
   }
   if(!sameSet(access,targetIds))return;
   branches.set(key,Object.freeze({key,parent,groups:Object.freeze(groupNodes),byKey}));
   for(const {rows} of byKey.values())for(const row of rows)labels.set(row.id,row);
 }

 if(readingGroup?.id===readingPilot&&readingGroup.members.length===23){
   addBranch('lesen',readingGroup,data.lesen,readGroups,new Set(readingGroup.members),row=>{
     const node=safe(row?.knoten);
     if(!/^L[0-9]{2}$/u.test(row?.id)||node?.kind!=='skill'||node.stage!==3||!node.href?.startsWith('#lernweg/')||
       canonicalTaskId(node.id)!==row.fortschritt||node.progressId!==row.fortschritt||
       (row.kurs_id!=null&&row.kurs_id!==row.fortschritt))return null;
     return {node};
   });
 }
 const meetings=safe(meetingPilot);
 if(meetings?.kind==='subtopic'&&data.treffen?.pakete&&Object.keys(data.treffen.pakete).length===38){
   const packages=new Map(),targetIds=new Set();let valid=true;
   for(const [key,spec] of Object.entries(data.treffen.pakete)){
     const node=safe(spec?.knoten);
     const ctx=node?.kind==='package'?packageInSubtopic(index,node.id,meetingPilot,{permit,edgeAllowed}):null;
     if(!/^P[0-9]{2}$/u.test(key)||!ctx||ctx.all.length!==spec.gesamtanzahl||!pair(spec.titel)){
       valid=false;break;
     }
     for(const id of ctx.matchingIds)targetIds.add(id);
     packages.set(key,{node,ids:ctx.matchingIds,source:Object.freeze({id:node.id,title:pair(spec.titel),total:ctx.all.length})});
   }
   if(valid&&targetIds.size===109)addBranch('treffen',meetings,data.treffen,meetGroups,targetIds,row=>{
     const node=safe(row?.kurs_id),origin=packages.get(row?.paket_id);
     if(!/^M[0-9]{3}$/u.test(row?.id)||node?.kind!=='entry'||!origin?.ids.has(node.id)||
       node.setId!==origin.node.setId||!routeMatches(node)||canonicalTaskId(node.id)!==node.id)return null;
     return {node,source:origin.source};
   });
 }
 return {branches,labels};
}

export function semanticPilotPage(branch,key,page=0){
 if(!branch)return null;
 const found=branch.byKey.get(key),rows=found?.rows??branch.groups;
 const pages=Math.max(1,Math.ceil(rows.length/pilotPageSize));
 const selected=Math.max(0,Math.min(pages-1,Number.isInteger(page)?page:0));
 return {key:branch.key,parent:branch.parent,group:found?.group??null,groups:branch.groups,
   page:selected,pages,rows:rows.slice(selected*pilotPageSize,(selected+1)*pilotPageSize),allRows:rows};
}
