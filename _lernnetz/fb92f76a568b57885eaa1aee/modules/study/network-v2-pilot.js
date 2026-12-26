import {pilotDisplayMetadata} from './network-v2-pilot-metadata.js';
import {packageInSubtopic} from './network-v4-presentation.js';
import {canonicalTaskId} from './learning-progress-v2.js';
import {railFamilyTitles} from './rail-series-labels.js';
import {courseNetworkP2Caption} from './network-v4-course-p2-titles.js';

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
export function createSemanticPilot({index,readingGroup,permit=noop,edgeAllowed=noop,data=pilotDisplayMetadata,allowAdditions=false}={}){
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
       const visible=courseNetworkP2Caption(value.node,t),mapCaption=courseNetworkP2Caption(value.node,mapTitle,{distinctMapContext:true});
       const earlierZh=[...new Set([t!==visible?t[1]:null,mapTitle!==mapCaption?mapTitle[1]:null].filter(Boolean))];
       members.push(Object.freeze({...value.node,title:visible,pilotId:row.id,pilotMapTitle:mapCaption,pilotTitleDetails:context,pilotSource:value.source??null,
         ...(earlierZh.length?{pilotSearchAliases:Object.freeze(earlierZh)}:{}),pilotKey:key,pilotGroupKey:groupId}));
     }
     // Canonical translations can deliberately be identical across parallel
     // activities. Keep the previously reviewed short caption as context
     // where it is needed to distinguish two items on the same page.
     for(let start=0;start<members.length;start+=pilotPageSize){
       const page=members.slice(start,start+pilotPageSize),counts=new Map();
       const shown=n=>(n.pilotMapTitle??n.title)[1];
       for(const n of page){const zh=shown(n);counts.set(zh,(counts.get(zh)??0)+1);}
       const occupied=new Set(page.map(shown));
       for(const [offset,n] of page.entries()){
         if(!n.pilotSearchAliases?.length||counts.get(shown(n))<2)continue;
         const key=n.pilotMapTitle?'pilotMapTitle':'title';
         const base=shown(n)+' · '+n.pilotSearchAliases[0];
         let unique=base,ordinal=1;
         while(occupied.has(unique))unique=base+' ('+(++ordinal)+')';
         occupied.add(unique);
         members[start+offset]=Object.freeze({...n,[key]:Object.freeze([n[key][0],unique])});
       }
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
   const exactIds=allowAdditions?new Set((data.treffen.gruppen??[]).flatMap(g=>g.eintraege??[]).map(row=>row.kurs_id)):null;
   const packages=new Map(),targetIds=new Set();let valid=true;
   for(const [key,spec] of Object.entries(data.treffen.pakete)){
     const node=safe(spec?.knoten);
     const ctx=node?.kind==='package'?packageInSubtopic(index,node.id,meetingPilot,{permit,edgeAllowed}):null;
     if(!/^P[0-9]{2}$/u.test(key)||!ctx||ctx.all.length!==spec.gesamtanzahl||!pair(spec.titel)){
       valid=false;break;
     }
     for(const id of ctx.matchingIds)if(!exactIds||exactIds.has(id))targetIds.add(id);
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

// Extension adapter: the original graph remains the sole authority for
// membership. There is no build of new courses, IDs, routes or solutions here.
const familyTitles=Object.freeze({
 einkaufen:['Einkaufen & Essen','购物与饮食'],grundlagen:['Grundlagen','基础'],
 menschen:['Menschen & Kontakte','人际交流'],organisation:['Organisation des Alltags','日常安排'],
 unterwegs:['Unterwegs & Reisen','出行与旅行'],pruefungsvorbereitung:['Prüfungsvorbereitung','备考'],
 ...railFamilyTitles
});

const anonymousTitle=n=>[n.title[0],n.title[1]];
const freezeRows=(rows,branchKey,groupKey,originTitle,reviewedLabels)=>{
 const reviewedTitle=node=>{
   const prior=reviewedLabels?.get(node.id);
   return prior?.progressId===node.progressId&&prior?.href===node.href&&node.title[1]==='学习内容'&&prior.title[1]!=='学习内容'
     ?[...prior.title]:anonymousTitle(node);
 };
 // Contextually duplicate labels must remain distinct in either language,
 // without generating a teaching claim or changing a stored source title.
 const counts=[new Map(),new Map()];
 for(const row of rows)reviewedTitle(row.node).forEach((value,i)=>counts[i].set(value,(counts[i].get(value)??0)+1));
 const ordinal=[new Map(),new Map()];
 return Object.freeze(rows.map(({node,source})=>{
   const baseTitle=reviewedTitle(node);
   const mapTitle=baseTitle.map((value,i)=>{
     if(counts[i].get(value)===1)return value;
     const current=(ordinal[i].get(value)??0)+1;
     ordinal[i].set(value,current);
     return value+' ('+current+')';
   });
   return Object.freeze({...node,title:Object.freeze(baseTitle),pilotId:node.id,pilotKey:branchKey,pilotGroupKey:groupKey,
     pilotTitleDetails:source?.title??originTitle,pilotSource:source??null,
     pilotMapTitle:mapTitle.some((v,i)=>v!==baseTitle[i])?Object.freeze(mapTitle):null});
 }));
};

export function expandSemanticBranches(original,{index,stepGroups,permit=noop,edgeAllowed=noop,pilot=false,stepFamilyTitles=null}={}){
 if(!index)return original;
 const familyTitle=key=>stepFamilyTitles?.get(key)??familyTitles[key];
 const branches=new Map(original.branches),labels=new Map(original.labels);
 const locations=new Map();
 // The earlier pilot titles keep deterministic search priority. Each
 // contextual entrance also retains its own annotation and parent.
 function register(node){
   const rows=locations.get(node.id)??[];
   rows.push(node);locations.set(node.id,rows);
 }
 function attach(key,parent,mode,sections,rows,packages=[]){
   const byKey=new Map(),groups=[];
   const direct=sections.length?null:freezeRows(rows,key,null,parent.title,original.labels);
   for(const [order,part] of sections.entries()){
     const members=freezeRows(part.rows,key,part.key,part.title,original.labels);
     const group=Object.freeze({id:groupPrefix+key+':'+part.key,key:part.key,pilotKey:key,
       parentId:parent.id,kind:'group',title:Object.freeze([...part.title]),members:Object.freeze(members.map(n=>n.id)),
       href:null,themeIds:parent.themeIds??[],order});
     byKey.set(group.key,Object.freeze({group,rows:members}));
     groups.push(group);
   }
   const branch=Object.freeze({key,parent,mode,groups:Object.freeze(groups),byKey,direct,pageSize:3,
     packages:Object.freeze(packages),exactPilot:false});
   branches.set(key,branch);
   for(const n of direct??[...byKey.values()].flatMap(group=>group.rows))register(n);
 }
 for(const old of original.branches.values())for(const group of old.byKey.values())for(const node of group.rows)register(node);
 for(const group of stepGroups?.groups??[]){
   if(!permit(group))continue;
   const rows=group.rows.filter(({node})=>permit(node)&&node.href).map(({node,family})=>({node,family}));
   const byFamily=new Map();
   for(const row of rows){
     const prior=byFamily.get(row.family)??[];prior.push(row);byFamily.set(row.family,prior);
   }
   const reading=group.id===readingPilot?original.branches.get('lesen'):null;
   if(reading){
     if(!stepFamilyTitles)continue;
     const key=reading.key,byKey=new Map(reading.byKey),groups=[...reading.groups];
     const newIds=new Set(group.rows.filter(r=>r.node.stepExpansion).map(r=>r.node.id));
     for(const [family,part] of byFamily){
       const added=part.filter(r=>newIds.has(r.node.id));if(!added.length||!familyTitle(family))continue;
       const groupKey='f:'+family,members=freezeRows(added,key,groupKey,familyTitle(family),original.labels);
       const child=Object.freeze({id:groupPrefix+key+':'+groupKey,key:groupKey,pilotKey:key,parentId:group.id,kind:'group',
         title:Object.freeze([...familyTitle(family)]),members:Object.freeze(members.map(n=>n.id)),href:null,themeIds:group.themeIds??[],order:groups.length});
       byKey.set(groupKey,Object.freeze({group:child,rows:members}));groups.push(child);for(const row of members)register(row);
     }
     branches.set(key,Object.freeze({...reading,parent:group,mode:'steps',groups:Object.freeze(groups),byKey}));
     continue;
   }
   const useFamilies=rows.length>pilotPageSize&&byFamily.size>1&&[...byFamily.keys()].every(k=>familyTitle(k));
   const sections=useFamilies?[...byFamily].map(([key,partRows])=>({key:'f:'+key,title:familyTitle(key),rows:partRows})):[];
   attach('steps:'+group.id,group,'steps',sections,rows);
 }
 const graph=index.projection('themes',{pilot});
 for(const parent of graph.nodes.filter(n=>n.kind==='subtopic'&&permit(n))){
   const meeting=parent.id===meetingPilot?original.branches.get('treffen'):null;
   const previouslyMapped=meeting?[...meeting.byKey.values()].flatMap(group=>group.rows.map(n=>n.id)):[];
   const sections=[],packages=[],seen=new Set(previouslyMapped);
   for(const {node:pkg,edges} of index.neighbors(parent.id,{pilot})){
     if(pkg.kind!=='package'||!permit(pkg)||!edges.some(e=>e.a===parent.id&&e.b===pkg.id&&
       ['v4-context-package','v4-membership'].includes(e.kind)&&edgeAllowed(e,parent,pkg)))continue;
     const context=packageInSubtopic(index,pkg.id,parent.id,{pilot,permit,edgeAllowed});
     const source=Object.freeze({id:pkg.id,title:Object.freeze([...pkg.title]),total:context?.all.length??index.children(pkg.id,{pilot}).filter(n=>n.kind==='entry'&&permit(n)).length});
     packages.push(source);
     if(!context)continue;
     const rows=context.matching.filter(node=>permit(node)&&node.href&&routeMatches(node)&&!seen.has(node.id))
       .map(node=>{seen.add(node.id);return {node,source};});
     if(rows.length)sections.push({key:'p:'+pkg.setId,title:source.title,rows});
   }
   const rows=sections.flatMap(s=>s.rows);
   if(meeting){
     const key=meeting.key,byKey=new Map(meeting.byKey),groups=[...meeting.groups];
     for(const part of sections){
       const members=freezeRows(part.rows,key,part.key,part.title,original.labels);
       const group=Object.freeze({id:groupPrefix+key+':'+part.key,key:part.key,pilotKey:key,parentId:parent.id,kind:'group',
         title:part.title,members:Object.freeze(members.map(n=>n.id)),href:null,themeIds:parent.themeIds??[],order:groups.length});
       byKey.set(group.key,Object.freeze({group,rows:members}));groups.push(group);
       for(const row of members)register(row);
     }
     branches.set(key,Object.freeze({...meeting,mode:'themes',groups:Object.freeze(groups),byKey,packages:Object.freeze(packages)}));
   }else attach('themes:'+parent.id,parent,'themes',rows.length>pilotPageSize&&sections.length>1?sections:[],rows,packages);
 }
 return {branches,labels,locations};
}

export function semanticBranchKey(mode,focusId,stepGroupKey,rootId='a1-root',branches){
 if(mode==='steps'&&focusId===rootId&&stepGroupKey){
   if(stepGroupKey===readingPilot&&branches?.has('lesen'))return 'lesen';
   return 'steps:'+stepGroupKey;
 }
 if(mode==='themes'&&typeof focusId==='string'&&focusId.startsWith('sub:')){
   if(focusId===meetingPilot&&branches?.has('treffen'))return 'treffen';
   return 'themes:'+focusId;
 }
 return null;
}

export function semanticPilotPage(branch,key,page=0){
 if(!branch)return null;
 const found=branch.byKey.get(key),rows=found?.rows??branch.direct??branch.groups;
 const size=branch.pageSize??pilotPageSize;
 const pages=Math.max(1,Math.ceil(rows.length/size));
 const selected=Math.max(0,Math.min(pages-1,Number.isInteger(page)?page:0));
 return {key:branch.key,parent:branch.parent,group:found?.group??null,groups:branch.groups,
   grouped:!found&&branch.direct==null,exactPilot:branch.exactPilot!==false,packages:branch.packages??[],
   page:selected,pages,size,rows:rows.slice(selected*size,(selected+1)*size),allRows:rows};
}
