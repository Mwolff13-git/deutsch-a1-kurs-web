import {canOpenNetworkTarget, canUseNetwork, isExamSet} from './exam-network-policy.js';
import {packageInSubtopic} from './network-v4-presentation.js';

export const V5_GROUP_SCHEMA='lernnetz-v5-groups/v1';
export const V5_LARGE_PACKAGE=15;
const GROUP_PREFIX='view-group:';
const packagePattern=/^package:set:([A-Za-z0-9][A-Za-z0-9._-]{0,149})$/u;
const subtopicPattern=/^sub:[a-z0-9:-]{1,150}$/u;
const slicePattern=/^slice:[a-z0-9-]{1,70}$/u;
const entryPart=/^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/u;
const commitPattern=/^[a-f0-9]{40}$/u;
const compare=(a,b)=>a<b?-1:a>b?1:0;
const hasOnly=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const goodTitle=title=>Array.isArray(title)&&title.length===2&&title.every(t=>
 typeof t==='string'&&Boolean(t.trim())&&t===t.trim()&&[...t].length<=100&&!/[\p{Cc}<>]/u.test(t));
const pass=()=>true;
const unavailable=()=>({valid:false,packages:new Map(),byId:new Map()});

function parseData(data,sourceCommit){
 if(!hasOnly(data,['schema','sourceCommit','packages'])||data.schema!==V5_GROUP_SCHEMA||
   typeof sourceCommit!=='string'||!commitPattern.test(sourceCommit)||data.sourceCommit!==sourceCommit||
   !Array.isArray(data.packages)||data.packages.length>250)return unavailable();

 const packages=new Map(),byId=new Map();
 for(const record of data.packages){
   if(!hasOnly(record,['packageId','groups'])||typeof record.packageId!=='string')return unavailable();
   const setId=packagePattern.exec(record.packageId)?.[1];
   if(!setId||isExamSet(setId)||packages.has(record.packageId)||
     !Array.isArray(record.groups)||record.groups.length<2||record.groups.length>40)return unavailable();
   const rows=[];
   for(const row of record.groups){
     if(!hasOnly(row,['key','subtopicId','scope','title','members'])||
       typeof row.subtopicId!=='string'||!subtopicPattern.test(row.subtopicId)||
       typeof row.key!=='string'||!Array.isArray(row.members)||row.members.length<2||row.members.length>250||
       new Set(row.members).size!==row.members.length)return unavailable();
     const broad=row.scope===null;
     if(broad?(row.key!==row.subtopicId||row.title!==null):
       (row.scope!==row.subtopicId||!slicePattern.test(row.key)||!goodTitle(row.title)))return unavailable();
     if(row.members.some(id=>typeof id!=='string'||!id.startsWith(setId+'/')||
       !entryPart.test(id.slice(setId.length+1))))return unavailable();
     const id=GROUP_PREFIX+record.packageId+':'+row.key;
     if(byId.has(id))return unavailable();
     rows.push(Object.freeze({id,key:row.key,subtopicId:row.subtopicId,scope:row.scope,
       title:row.title===null?null:Object.freeze([...row.title]),members:Object.freeze([...row.members])}));
     byId.set(id,record.packageId);
   }
   packages.set(record.packageId,Object.freeze(rows.sort((a,b)=>compare(a.key,b.key))));
 }
 return {valid:true,packages,byId};
}

/**
 * Optional navigation-only sidecar for the ordinary themes projection.
 * No change to canonical entries, routes, relations or progress. Shape errors,
 * missing optional data or a stale pin are strictly flat, never a load barrier.
 * A valid ID alone grants no access: every call checks the live exam policy,
 * current context, the original containment edge and reviewed source membership.
 */
export function createV5GroupIndex({data,index,sourceCommit,context}={}){
 const {valid,packages,byId}=parseData(data,sourceCommit);
 const liveContext=()=>typeof context==='function'?context():context;
 function forPackage(packageId,{subtopicId=null,allowedEntryIds=null,pilot=false,permit=pass,edgeAllowed=pass}={}){
   const ctx=liveContext();
   if(!canUseNetwork(ctx)||!index||typeof packageId!=='string'||!packagePattern.test(packageId))return null;
   const safe=n=>canOpenNetworkTarget(n,ctx)&&permit(n);
   const pkg=index.get(packageId);
   if(pkg?.kind!=='package'||pkg.id!=='package:set:'+pkg.setId||!safe(pkg))return null;
   if(allowedEntryIds!==null&&!Array.isArray(allowedEntryIds)&&!(allowedEntryIds instanceof Set))return null;
   const whitelist=allowedEntryIds===null?null:new Set(allowedEntryIds);
   const options={pilot,permit:safe,edgeAllowed};
   const visibleSubtopics=pilot?new Set(index.projection('themes',{pilot:true}).nodes
     .filter(node=>node.kind==='subtopic').map(node=>node.id)):null;
   let scoped=null;
   if(subtopicId!==null){
     if(typeof subtopicId!=='string'||!subtopicPattern.test(subtopicId)||
       visibleSubtopics&&!visibleSubtopics.has(subtopicId))return null;
     scoped=packageInSubtopic(index,pkg.id,subtopicId,options);
     if(!scoped)return null; // Invalid or stale context must never open the whole package.
   }
   const authorized=new Set();
   let packageSize=0;
   for(const {node,edges} of index.neighbors(pkg.id,{pilot})){
     if(node.kind==='entry'&&node.setId===pkg.setId&&node.id===pkg.setId+'/'+node.entryId&&
       safe(node)&&edges.some(e=>e.kind==='v4-containment'&&e.a===pkg.id&&e.b===node.id&&edgeAllowed(e,pkg,node))){
       packageSize++;
       if((!scoped||scoped.matchingIds.has(node.id))&&(!whitelist||whitelist.has(node.id)))authorized.add(node.id);
     }
   }
   const entryIds=Object.freeze([...authorized]);
   const flat=()=>Object.freeze({packageId:pkg.id,subtopicId,entryIds,groups:Object.freeze([]),ungrouped:entryIds});
   if(packageSize<V5_LARGE_PACKAGE||!authorized.size||!packages.has(pkg.id))return flat();

   const evidence=new Map();
   if(scoped)evidence.set(subtopicId,scoped);
   const usable=packages.get(pkg.id).filter(row=>row.scope===subtopicId&&
     (!visibleSubtopics||visibleSubtopics.has(row.subtopicId))).flatMap(row=>{
     if(!evidence.has(row.subtopicId))evidence.set(row.subtopicId,packageInSubtopic(index,pkg.id,row.subtopicId,options));
     const inspected=evidence.get(row.subtopicId);
     if(!inspected)return [];
     const title=row.title??inspected.from.title;
     if(!goodTitle(title))return [];
     const sourceMembers=new Set(row.members);
     const members=entryIds.filter(id=>sourceMembers.has(id)&&inspected.matchingIds.has(id));
     return members.length>=2?[{row,title,members,from:inspected.from}]:[];
   });
   if(usable.length<2)return flat();
   // An ambiguous entry stays reachable directly rather than showing duplicate
   // progress/entry nodes or asserting unsupported priority among real topics.
   const occurrence=new Map();
   for(const {members} of usable)for(const id of members)occurrence.set(id,(occurrence.get(id)??0)+1);
   const assigned=new Set(),groups=[];
   for(const {row,title,members,from} of usable){
     const unique=members.filter(id=>occurrence.get(id)===1);
     if(unique.length<2)continue;
     unique.forEach(id=>assigned.add(id));
     groups.push(Object.freeze({id:row.id,parentId:pkg.id,key:row.key,kind:'group',
       title:Object.freeze([...title]),members:Object.freeze(unique),themeIds:Object.freeze([...from.themeIds]),href:null}));
   }
   if(groups.length<2)return flat();
   return Object.freeze({packageId:pkg.id,subtopicId,entryIds,groups:Object.freeze(groups),
     ungrouped:Object.freeze(entryIds.filter(id=>!assigned.has(id)))});
 }
 return Object.freeze({
   valid,
   forPackage,
   get(groupId,options){
     const packageId=typeof groupId==='string'?byId.get(groupId):null;
     return packageId?forPackage(packageId,options)?.groups.find(group=>group.id===groupId)??null:null;
   },
 });
}
