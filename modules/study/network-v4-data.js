import {searchForms,searchFormsMatch as compareForms} from './skill-network-search.js';
import {canUseNetwork,isExamCourseRoute,isExamSet} from './exam-network-policy.js';
import {correctedCourseTitle} from './network-v4-course-corrections.js';
import {courseNetworkP2Title} from './network-v4-course-p2-titles.js';
import {courseNetworkP3Title} from './network-v4-course-p3-titles.js';
import {courseNetworkP6Title} from './network-v4-course-p6-titles.js';
import {reviewedV4EntryTitle} from './network-v4-reviewed-titles.js';
import {prepareFullNetwork} from './network-v2-full-overlay.js';
import {RAIL_THEME,RAIL_PORTAL,railThemeTitle,railSeriesTitle,railSeriesLinkTitle,railFamilyTitles} from './rail-series-labels.js';
import {stepGroupRegister} from './network-step-register.js';
import {prepareStepExpansion} from './network-step-expansion.js';

const ROOT='a1-root';
const retention='ret:v4-catalog';
const compare=(a,b)=>a<b?-1:a>b?1:0;
const sortNodes=(a,b)=>(a.order??0)-(b.order??0)||compare(a.id,b.id);
const protectedId=value=>typeof value==='string'&&value.split(/[/:#]/u).some(isExamSet);
const allowedRoute=value=>value==null||/^#(?:lernweg|ueben)\/[\w.-]+(?:\/[\w.-]+)*$/u.test(value)||/^\.\/verben\/\?(?:verb|grammatik)=[\w%.-]+$/u.test(value);
const contains=(text,query)=>text.includes(query);
const equals=(text,query)=>text===query;
const starts=(text,query)=>text.startsWith(query);

// A12a pilot exception. The same Bonn timetable exercise appears via two
// existing routes. Match the exact approved IDs, source and routes; do not
// collapse similar titles or generalise this to unreviewed tasks.
export const BONN_STEP='zug-abfahrt-lesen';
export const BONN_ENTRY='extra-m06-l03-train-timetable/extra-m06-l03-train-timetable-3';
const bonnTitle=Object.freeze(['Abfahrt finden','找出发车时间']);
const bonnAliases=Object.freeze(['abfahren','出发',...bonnTitle,'Wann fährt der Zug in Bonn ab','火车几点从波恩发车']);
export const bonnContextLabel=Object.freeze({
 themes:Object.freeze(['Fahrplan und Zugpilot','时刻表与火车试学']),
 steps:Object.freeze(['Stufe 3 › Lesen › Zugfahrt','第3级 › 阅读 › 火车出行'])
});
const hasVerifiedBonnSource=n=>n?.progressId===BONN_ENTRY&&
 n?.setId==='extra-m06-l03-train-timetable'&&n?.entryId==='extra-m06-l03-train-timetable-3';

/** Read-only projection over allowlisted, separately loaded metadata. Never accepts a raw exercise set. */
export function createV4Index({overview,catalog,relations,context,full=false,fullData=null,stepExpansion=false,stepExpansionRevision=3,stepExpansionV4Data}={}) {
 const sourceCommit=overview?.sourceCommit;
 if(overview?.schema!=='lernnetz-v4-overview/v1'||!sourceCommit||!Array.isArray(overview.nodes))throw Error('Invalid V4 overview');
 for(const [doc,name,field] of [[catalog,'catalog','nodes'],[relations,'relations','edges']]){
  if(doc!=null&&(doc.schema!=='lernnetz-v4-'+name+'/v1'||doc.sourceCommit!==sourceCommit||!Array.isArray(doc[field])))throw Error('Mismatched V4 '+name);
 }
 const expanded=full?prepareFullNetwork({overview,catalog,relations,data:fullData}):null;
 const nodes=new Map(), edges=new Map(), adjacency=new Map(), descendants=new Map(),originalTitles=new Map();
 const pilotThemes=new Set(overview.pilotThemeIds??[]);
 const knownThemes=new Set(overview.nodes.filter(n=>n?.kind==='theme').map(n=>n.id));
 const add=(map,key,value)=>{let list=map.get(key);if(!list)map.set(key,list=[]);list.push(value);};
 for(const row of expanded?.nodes??[...overview.nodes,...(catalog?.nodes??[])]){
  if(!row||typeof row.id!=='string'||!row.id||typeof row.kind!=='string'||!Array.isArray(row.title)||row.title.length!==2||row.title.some(x=>typeof x!=='string'))throw Error('Invalid V4 node');
  if(protectedId(row.id)||isExamSet(row.setId)||isExamCourseRoute(row.href)||row.exam||row.review)continue;
  if(!allowedRoute(row.href)||nodes.has(row.id))throw Error('Invalid or duplicate V4 node: '+row.id);
  const {id,kind,href,stage,subrank,order,status,progressId,setId,entryId,themeIds,layoutThemeIds,layoutAffinity}=row;
  const original=correctedCourseTitle(row)??reviewedV4EntryTitle(row),selected=full&&id===RAIL_THEME?railThemeTitle:
   full&&id===RAIL_PORTAL?railSeriesTitle:expanded?.titles.get(id)??original;
  const p2Title=courseNetworkP2Title(row,selected),p3Title=courseNetworkP3Title(row,p2Title);
  const title=full?courseNetworkP6Title(row,p3Title):p3Title;
  if(selected!==original)originalTitles.set(row.id,original);
  if(p2Title!==selected&&title===p2Title)originalTitles.set(row.id,[...new Set([...(originalTitles.get(row.id)??[]),...selected])]);
  const optional={stage,subrank,order,status,progressId,setId,entryId};
  if(layoutThemeIds!=null||layoutAffinity!=null){
   const items=Object.entries(layoutAffinity??{}),own=new Set(themeIds??[]);
   if(kind!=='subtopic'||own.size!==1||!Array.isArray(layoutThemeIds)||layoutThemeIds.length!==items.length+1||new Set(layoutThemeIds).size!==layoutThemeIds.length||!layoutThemeIds.every(x=>knownThemes.has(x))||![...own].every(x=>layoutThemeIds.includes(x))||!items.length||items.some(([id,w])=>!layoutThemeIds.includes(id)||own.has(id)||!Number.isFinite(w)||w<=0||w>1))throw Error('Invalid V4 layout affinity: '+row.id);
   optional.layoutThemeIds=Object.freeze([...layoutThemeIds]);optional.layoutAffinity=Object.freeze(Object.fromEntries(items));
  }
  nodes.set(id,Object.freeze({id,kind,title:Object.freeze([...title]),href:href??null,themeIds:Object.freeze([...new Set(themeIds??[])]),...Object.fromEntries(Object.entries(optional).filter(([,v])=>v!==undefined))}));
 }
 if(!nodes.has(ROOT))throw Error('Missing V4 root');
 for(const row of expanded?.edges??[...(overview.edges??[]),...(relations?.edges??[])]){
  if(!row||typeof row.id!=='string'||typeof row.kind!=='string')throw Error('Invalid V4 edge');
  if(row.exam||row.review||!nodes.has(row.a)||!nodes.has(row.b))continue;
  if(edges.has(row.id))throw Error('Duplicate V4 edge: '+row.id);
  const {id,a,b,kind,direction,reason,source,status,pilotOnly,primary,layer,supportCount,weight,fullType,evidenceIds,targetId,localOnly}=row;
  if(kind==='v4-shared-context'&&(!Number.isInteger(supportCount)||supportCount<1||!Number.isFinite(weight)||weight<=0||!Array.isArray(source)||source.length!==supportCount||nodes.get(a).kind!=='subtopic'||nodes.get(b).kind!=='subtopic'))throw Error('Invalid V4 shared context: '+id);
  const edge=Object.freeze({id,a,b,kind,direction,status,...(layer?{layer}:{}),...(kind==='v4-shared-context'?{supportCount,weight}:{}),...(reason?{reason:Object.freeze([...reason])}:{}),...(source?{source}:{}),...(pilotOnly?{pilotOnly:true}:{}),...(primary?{primary}: {}),...(fullType?{fullType}:{}),...(Array.isArray(evidenceIds)?{evidenceIds:Object.freeze([...evidenceIds])}:{}),...(targetId?{targetId}:{}),...(localOnly?{localOnly:true}:{})});
  edges.set(id,edge);add(adjacency,a,edge);if(b!==a)add(adjacency,b,edge);
  if(kind==='v4-membership'||kind==='v4-containment'||kind==='v4-retention'||kind==='v4-theme'||kind==='v4-context-package')add(descendants,a,edge);
 }
 const stepProjection=prepareStepExpansion({overview,nodes,edges,active:stepExpansion===true&&expanded?.active===true,revision:stepExpansionRevision,continuation:stepExpansionV4Data});
 const modeNode=(id,mode)=>mode==='steps'&&stepProjection?stepProjection.stepNode(id):nodes.get(id);
 const modeOldEdge=(edge,mode)=>mode!=='steps'||!stepProjection||stepProjection.oldEdgeAllowed(edge);
 const allowed=()=>canUseNetwork(typeof context==='function'?context():context);
 const edgeVisible=(edge,pilot)=>(!edge.pilotOnly||pilot===true)&&!expanded?.hidden.has(edge.id);
 const ownedSubtopics=(themeId,{pilot=false}={})=>{
  if(!allowed()||nodes.get(themeId)?.kind!=='theme'||(pilot&&!pilotThemes.has(themeId)))return [];
  return [...new Set((descendants.get(themeId)??[]).filter(e=>e.kind==='v4-membership'&&edgeVisible(e,pilot)).map(e=>e.b))]
   .map(id=>nodes.get(id)).filter(n=>n.kind==='subtopic'&&n.themeIds.includes(themeId)).sort(sortNodes);
 };
 const localNeighbors=(id,pilot,mode='themes')=>{
  if(pilot)mode='themes';
  const unique=new Map();
  for(const edge of [...(adjacency.get(id)??[]).filter(e=>modeOldEdge(e,mode)),...(mode==='steps'&&!pilot?stepProjection?.adjacency.get(id)??[]:[])]){
   if(!edgeVisible(edge,pilot))continue;
   const peer=edge.a===id?edge.b:edge.a;
   if(peer!==id)add(unique,peer,edge);
  }
  return Array.from(unique,([peer,all])=>({node:modeNode(peer,mode),edge:all[0],edges:all})).sort((a,b)=>sortNodes(a.node,b.node));
 };
 const bonnStep=nodes.get(BONN_STEP),bonnEntry=nodes.get(BONN_ENTRY);
 const verifiedBonn=hasVerifiedBonnSource(bonnStep)&&hasVerifiedBonnSource(bonnEntry)&&
   bonnStep.kind==='skill'&&bonnStep.href==='#lernweg/pilot-zug/abfahrt-lesen'&&
   bonnEntry.kind==='entry'&&bonnEntry.href==='#ueben/'+BONN_ENTRY;
 const isBonn=n=>verifiedBonn&&(n.id===BONN_STEP||n.id===BONN_ENTRY);
 // Full search combines only proven alternative access routes to the exact
 // canonical source entry, never equal display titles from different tasks.
 const shared=new Map(),sharedById=new Map();
 if(expanded?.active){
   for(const n of nodes.values()){
     const source=n.setId&&n.entryId?n.setId+'/'+n.entryId:null;
     const canonical=source&&nodes.get(source);
     const validRoute=n.kind==='entry'?n.id===source&&n.href==='#ueben/'+source||n.id===source&&n.href==='#lernweg/'+source:
       n.kind==='skill'&&n.href?.startsWith('#lernweg/');
     if(!validRoute||!canonical||canonical.kind!=='entry'||canonical.setId!==n.setId||canonical.entryId!==n.entryId||
       n.progressId!==source||canonical.progressId!==source)continue;
     add(shared,source,n);
   }
   for(const [key,rows] of shared){
     if(rows.length<2)continue;
     rows.sort(sortNodes);
     for(const n of rows)sharedById.set(n.id,key);
   }
 }
 const entranceOf=n=>{
   if(n.kind==='entry'){
     const pkg=nodes.get('package:set:'+n.setId),t=pkg?.title??n.title;
     return {mode:'themes',node:n,label:['Themen · '+t[0],'主题 · '+t[1]]};
   }
   const parts=n.href?.split('/')??[], family=parts[1]==='faehigkeiten'?parts[2]:parts[1],label=nodes.get(family)?.title??
    (family==='pilot-zug'?(full?railFamilyTitles[stepGroupRegister[n.id]?.[1]]??railSeriesTitle:['Zugpilot','火车试学']):n.title);
   return {mode:'steps',node:n,label:['Lernschritte'+(n.stage?' · Stufe '+n.stage:'')+' · '+label[0],'学习步骤'+(n.stage?' · 第 '+n.stage+' 级':'')+' · '+label[1]]};
 };
 const searchable=[...nodes.values()].filter(n=>n.kind!=='retention'&&(!full||n.id!==RAIL_PORTAL)).sort(sortNodes);
 const searchText=new Map(searchable.map(n=>{
  const labels=[...n.title,...(originalTitles.get(n.id)??[]),...(expanded?.aliases.get(n.id)??[]),n.id,...(stepProjection?.added.get(n.id)?.title??[]),...(isBonn(n)?bonnAliases:n.id==='verb:abfahren'&&n.href==='./verben/?verb=abfahren'?['出发']:[])];
  if(full&&n.id===RAIL_THEME)labels.push('Zugpilot','火车试学',RAIL_PORTAL,...railSeriesTitle);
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
   }else ids=new Set([focusId,...localNeighbors(focusId,pilot,mode).map(x=>x.node.id)]);
  }else{
   ids=new Set([ROOT]);
   for(const node of overview.nodes){
    if(!nodes.has(node.id))continue;
    if(mode==='themes'){
     if(node.kind==='theme'&&(!pilot||pilotThemes.has(node.id))){
      ids.add(node.id);for(const child of ownedSubtopics(node.id,{pilot}))ids.add(child.id);
     }
    }else if(node.kind==='skill'||node.kind==='navigation'&&(!full||node.id!==RAIL_PORTAL)||node.kind==='entry'&&node.stage===5)ids.add(node.id);
   }
   if(mode==='steps'&&!pilot&&stepProjection)for(const id of stepProjection.added.keys())ids.add(id);
  }
  const isExpanded=mode==='steps'&&!pilot&&stepProjection;
  const projectionMode=pilot?'themes':mode;
  return {mode,rootId:focusId??ROOT,nodes:[...ids].map(id=>modeNode(id,projectionMode)).sort(sortNodes),edges:[...[...edges.values()].filter(e=>modeOldEdge(e,projectionMode)),...(isExpanded?stepProjection.edges:[])].filter(e=>edgeVisible(e,pilot)&&(!e.localOnly||focusId!=null)&&ids.has(e.a)&&ids.has(e.b)),...(isExpanded?{stepRegister:stepProjection.register}:{})};
 }
 return Object.freeze({
  get(id){return allowed()?nodes.get(id)??null:null;},
  get stepExpansionActive(){return allowed()&&!!stepProjection;},
  get stepExpansionRevision(){return allowed()?stepProjection?.revision??null:null;},
  get stepFamilyTitles(){return allowed()?new Map(stepProjection?.familyTitles):new Map();},
  stepNode(id){return allowed()?modeNode(id,'steps')??null:null;},
  neighbors(id,{pilot=false,mode='themes'}={}){return allowed()?localNeighbors(id,pilot,mode):[];},
  ownedSubtopics,
  children(id,{pilot=false}={}){
   if(!allowed())return [];
   if(nodes.get(id)?.kind==='theme')return ownedSubtopics(id,{pilot});
   return [...new Set((descendants.get(id)??[]).filter(e=>edgeVisible(e,pilot)).map(e=>e.b))].map(id=>nodes.get(id)).sort(sortNodes);
  },
  trainSeriesEntrance(id){
   const parent=nodes.get(id),portal=nodes.get(RAIL_PORTAL);
   if(!allowed()||!full||id!==RAIL_THEME||parent?.kind!=='subtopic'||!parent.themeIds.includes('t:reisen')||
     portal?.kind!=='navigation'||portal.href!=='#lernweg/pilot-zug')return null;
   // Use the focused subtopic as the departure identity, not the historic
   // portal, so the browser returns to the normal theme and its link.
   return Object.freeze({id,kind:'navigation',title:railSeriesLinkTitle,href:portal.href});
  },
  search(query,{limit=40,mode='themes',pilotLabels=null}={}){
   const words=String(query??'').trim().split(/\s+/u).filter(Boolean).map(searchForms).filter(([word])=>word);
   if(!words.length||!allowed())return [];
   const wholeQuery=searchForms(query), ranks=[[],[],[]];
   for(const node of searchable){
    let {combined,fields}=searchText.get(node.id);
    const annotation=pilotLabels?.get(node.id);
    if(annotation){
     const aliases=[...(annotation.title??[]),...(annotation.pilotMapTitle??[]),...(annotation.pilotSearchAliases??[])];
     fields=[...fields,...aliases.map(searchForms)];
     const extra=searchForms(aliases.join(' '));
     combined=combined.map((v,i)=>v+' '+extra[i]);
    }
    if(!words.every(term=>compareForms(combined,term,contains)))continue;
    const exact=fields.some(field=>compareForms(field,wholeQuery,equals));
    const prefix=!exact&&fields.some(field=>compareForms(field,wholeQuery,starts));
    ranks[exact?0:prefix?1:2].push(node);
   }
   const results=[],seenShared=new Set();let seenBonn=false;
   for(const node of ranks.flat()){
    if(!isBonn(node)){
      const key=sharedById.get(node.id);
      if(!key){
        const extra=stepProjection?.added.get(node.id);
        if(extra){
          const family=stepProjection.familyTitles.get(stepProjection.register[node.id][1]);
          const steps={mode:'steps',node:extra,label:Object.freeze(['Lernschritte · Stufe '+extra.stage+' · '+family[0],'学习步骤 · 第 '+extra.stage+' 级 · '+family[1]])};
          const theme=entranceOf(node);
          const chosen=mode==='steps'?extra:node;
          results.push(Object.freeze({...chosen,searchEntrances:Object.freeze([Object.freeze(theme),Object.freeze(steps)])}));
        }else results.push(node);
        continue;
      }
      if(seenShared.has(key))continue;
      seenShared.add(key);
      const alternatives=shared.get(key);
      const exact=alternatives.find(n=>compareForms(searchForms(n.id),wholeQuery,equals));
      const primary=exact??alternatives.find(n=>mode==='steps'?n.kind==='skill':n.kind==='entry')??node;
      const list=alternatives.map(entranceOf),counts=[new Map(),new Map()],seen=[new Map(),new Map()];
      for(const choice of list)choice.label.forEach((v,i)=>counts[i].set(v,(counts[i].get(v)||0)+1));
      const entrances=list.map(choice=>Object.freeze({...choice,label:Object.freeze(choice.label.map((v,i)=>{
        if(counts[i].get(v)===1)return v;const ordinal=(seen[i].get(v)||0)+1;seen[i].set(v,ordinal);return v+' ('+ordinal+')';
      }))}));
      results.push(Object.freeze({...primary,searchTitle:primary.title,searchEntrances:Object.freeze(entrances)}));
      continue;
    }
    if(seenBonn)continue;
    seenBonn=true;
    // Direct ID searches keep the requested ID; natural-language searches
    // use the matching view. Both explicit entries always stay available.
    const exactId=[BONN_STEP,BONN_ENTRY].includes(wholeQuery[0]);
    const primary=exactId?node:mode==='steps'?bonnStep:bonnEntry;
    const entrances=Object.freeze([
      Object.freeze({mode:'themes',node:bonnEntry,label:full?railThemeTitle:bonnContextLabel.themes}),
      Object.freeze({mode:'steps',node:bonnStep,label:bonnContextLabel.steps})
    ]);
    results.push(Object.freeze({...primary,searchTitle:bonnTitle,searchEntrances:entrances}));
   }
   return results.slice(0,Math.max(0,limit));
  },
  projection,
  retentionId:retention,
 });
}
