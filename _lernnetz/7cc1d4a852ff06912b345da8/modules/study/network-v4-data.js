import {canUseNetwork,isExamCourseRoute,isExamSet} from './exam-network-policy.js';
import {reviewedV4EntryTitle} from './network-v4-reviewed-titles.js';

const ROOT='a1-root';
const retention='ret:v4-catalog';
const compare=(a,b)=>a<b?-1:a>b?1:0;
const sortNodes=(a,b)=>(a.order??0)-(b.order??0)||compare(a.id,b.id);
const protectedId=value=>typeof value==='string'&&value.split(/[/:#]/u).some(isExamSet);
const allowedRoute=value=>value==null||/^#(?:lernweg|ueben)\/[\w.-]+(?:\/[\w.-]+)*$/u.test(value)||/^\.\/verben\/\?(?:verb|grammatik)=[\w%.-]+$/u.test(value);
const cleanSearch=value=>String(value??'').trim().toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/ß/gu,'ss');
const searchUmlautAlias=value=>cleanSearch(String(value??'').toLowerCase().normalize('NFKC').replace(/ä/gu,'ae').replace(/ö/gu,'oe').replace(/ü/gu,'ue'));
const searchForms=value=>[cleanSearch(value),searchUmlautAlias(value)];
const compareForms=(a,b,match)=>match(a[0],b[0])||match(a[1],b[1]);
const contains=(text,query)=>text.includes(query);
const equals=(text,query)=>text===query;
const starts=(text,query)=>text.startsWith(query);

/** Read-only projection over allowlisted, separately loaded metadata. Never accepts a raw exercise set. */
export function createV4Index({overview,catalog,relations,context}={}) {
 const sourceCommit=overview?.sourceCommit;
 if(overview?.schema!=='lernnetz-v4-overview/v1'||!sourceCommit||!Array.isArray(overview.nodes))throw Error('Invalid V4 overview');
 for(const [doc,name,field] of [[catalog,'catalog','nodes'],[relations,'relations','edges']]){
  if(doc!=null&&(doc.schema!=='lernnetz-v4-'+name+'/v1'||doc.sourceCommit!==sourceCommit||!Array.isArray(doc[field])))throw Error('Mismatched V4 '+name);
 }
 const nodes=new Map(), edges=new Map(), adjacency=new Map(), descendants=new Map();
 const pilotThemes=new Set(overview.pilotThemeIds??[]);
 const knownThemes=new Set(overview.nodes.filter(n=>n?.kind==='theme').map(n=>n.id));
 const add=(map,key,value)=>{let list=map.get(key);if(!list)map.set(key,list=[]);list.push(value);};
 for(const row of [...overview.nodes,...(catalog?.nodes??[])]){
  if(!row||typeof row.id!=='string'||!row.id||typeof row.kind!=='string'||!Array.isArray(row.title)||row.title.length!==2||row.title.some(x=>typeof x!=='string'))throw Error('Invalid V4 node');
  if(protectedId(row.id)||isExamSet(row.setId)||isExamCourseRoute(row.href)||row.exam||row.review)continue;
  if(!allowedRoute(row.href)||nodes.has(row.id))throw Error('Invalid or duplicate V4 node: '+row.id);
  const {id,kind,href,stage,subrank,order,status,progressId,setId,entryId,themeIds,layoutThemeIds,layoutAffinity}=row;
  const title=reviewedV4EntryTitle(row);
  const optional={stage,subrank,order,status,progressId,setId,entryId};
  if(layoutThemeIds!=null||layoutAffinity!=null){
   const items=Object.entries(layoutAffinity??{}),own=new Set(themeIds??[]);
   if(kind!=='subtopic'||own.size!==1||!Array.isArray(layoutThemeIds)||layoutThemeIds.length!==items.length+1||new Set(layoutThemeIds).size!==layoutThemeIds.length||!layoutThemeIds.every(x=>knownThemes.has(x))||![...own].every(x=>layoutThemeIds.includes(x))||!items.length||items.some(([id,w])=>!layoutThemeIds.includes(id)||own.has(id)||!Number.isFinite(w)||w<=0||w>1))throw Error('Invalid V4 layout affinity: '+row.id);
   optional.layoutThemeIds=Object.freeze([...layoutThemeIds]);optional.layoutAffinity=Object.freeze(Object.fromEntries(items));
  }
  nodes.set(id,Object.freeze({id,kind,title:Object.freeze([...title]),href:href??null,themeIds:Object.freeze([...new Set(themeIds??[])]),...Object.fromEntries(Object.entries(optional).filter(([,v])=>v!==undefined))}));
 }
 if(!nodes.has(ROOT))throw Error('Missing V4 root');
 for(const row of [...(overview.edges??[]),...(relations?.edges??[])]){
  if(!row||typeof row.id!=='string'||typeof row.kind!=='string')throw Error('Invalid V4 edge');
  if(row.exam||row.review||!nodes.has(row.a)||!nodes.has(row.b))continue;
  if(edges.has(row.id))throw Error('Duplicate V4 edge: '+row.id);
  const {id,a,b,kind,direction,reason,source,status,pilotOnly,primary,layer,supportCount,weight}=row;
  if(kind==='v4-shared-context'&&(!Number.isInteger(supportCount)||supportCount<1||!Number.isFinite(weight)||weight<=0||!Array.isArray(source)||source.length!==supportCount||nodes.get(a).kind!=='subtopic'||nodes.get(b).kind!=='subtopic'))throw Error('Invalid V4 shared context: '+id);
  const edge=Object.freeze({id,a,b,kind,direction,status,...(layer?{layer}:{}),...(kind==='v4-shared-context'?{supportCount,weight}:{}),...(reason?{reason:Object.freeze([...reason])}:{}),...(source?{source}:{}),...(pilotOnly?{pilotOnly:true}:{}),...(primary?{primary}: {})});
  edges.set(id,edge);add(adjacency,a,edge);if(b!==a)add(adjacency,b,edge);
  if(kind==='v4-membership'||kind==='v4-containment'||kind==='v4-retention'||kind==='v4-theme'||kind==='v4-context-package')add(descendants,a,edge);
 }
 const allowed=()=>canUseNetwork(typeof context==='function'?context():context);
 const edgeVisible=(edge,pilot)=>!edge.pilotOnly||pilot===true;
 const ownedSubtopics=(themeId,{pilot=false}={})=>{
  if(!allowed()||nodes.get(themeId)?.kind!=='theme'||(pilot&&!pilotThemes.has(themeId)))return [];
  return [...new Set((descendants.get(themeId)??[]).filter(e=>e.kind==='v4-membership'&&edgeVisible(e,pilot)).map(e=>e.b))]
   .map(id=>nodes.get(id)).filter(n=>n.kind==='subtopic'&&n.themeIds.includes(themeId)).sort(sortNodes);
 };
 const localNeighbors=(id,pilot)=>{
  const unique=new Map();
  for(const edge of adjacency.get(id)??[]){
   if(!edgeVisible(edge,pilot))continue;
   const peer=edge.a===id?edge.b:edge.a;
   if(peer!==id)add(unique,peer,edge);
  }
  return Array.from(unique,([peer,all])=>({node:nodes.get(peer),edge:all[0],edges:all})).sort((a,b)=>sortNodes(a.node,b.node));
 };
 const searchable=[...nodes.values()].filter(n=>n.kind!=='retention').sort(sortNodes);
 const searchText=new Map(searchable.map(n=>{
  const labels=[...n.title,n.id];
  return [n.id,{fields:labels.map(searchForms),combined:searchForms(labels.join(' '))}];
 }));
 function projection(mode,{pilot=false,focusId}={}){
  if(mode!=='themes'&&mode!=='steps')throw Error('Invalid V4 projection mode');
  if(!allowed())return {mode,rootId:ROOT,nodes:[],edges:[]};
  let ids;
  if(focusId!=null){
   if(!nodes.has(focusId))return {mode,rootId:focusId,nodes:[],edges:[]};
   if(mode==='themes'&&nodes.get(focusId).kind==='theme'){
    if(pilot&&!pilotThemes.has(focusId))return {mode,rootId:focusId,nodes:[],edges:[]};
    ids=new Set([focusId,ROOT,...ownedSubtopics(focusId,{pilot}).map(n=>n.id)]);
   }else ids=new Set([focusId,...localNeighbors(focusId,pilot).map(x=>x.node.id)]);
  }else{
   ids=new Set([ROOT]);
   for(const node of overview.nodes){
    if(!nodes.has(node.id))continue;
    if(mode==='themes'){
     if(node.kind==='theme'&&(!pilot||pilotThemes.has(node.id))){
      ids.add(node.id);for(const child of ownedSubtopics(node.id,{pilot}))ids.add(child.id);
     }
    }else if(node.kind==='skill'||node.kind==='navigation'||node.kind==='entry'&&node.stage===5)ids.add(node.id);
   }
  }
  return {mode,rootId:focusId??ROOT,nodes:[...ids].map(id=>nodes.get(id)).sort(sortNodes),edges:[...edges.values()].filter(e=>edgeVisible(e,pilot)&&ids.has(e.a)&&ids.has(e.b))};
 }
 return Object.freeze({
  get(id){return allowed()?nodes.get(id)??null:null;},
  neighbors(id,{pilot=false}={}){return allowed()?localNeighbors(id,pilot):[];},
  ownedSubtopics,
  children(id,{pilot=false}={}){
   if(!allowed())return [];
   if(nodes.get(id)?.kind==='theme')return ownedSubtopics(id,{pilot});
   return [...new Set((descendants.get(id)??[]).filter(e=>edgeVisible(e,pilot)).map(e=>e.b))].map(id=>nodes.get(id)).sort(sortNodes);
  },
  search(query,{limit=40}={}){
   const words=String(query??'').trim().split(/\s+/u).filter(Boolean).map(searchForms).filter(([word])=>word);
   if(!words.length||!allowed())return [];
   const full=searchForms(query), ranks=[[],[],[]];
   for(const node of searchable){
    const {combined,fields}=searchText.get(node.id);
    if(!words.every(term=>compareForms(combined,term,contains)))continue;
    const exact=fields.some(field=>compareForms(field,full,equals));
    const prefix=!exact&&fields.some(field=>compareForms(field,full,starts));
    ranks[exact?0:prefix?1:2].push(node);
   }
   return ranks.flat().slice(0,Math.max(0,limit));
  },
  projection,
  retentionId:retention,
 });
}
