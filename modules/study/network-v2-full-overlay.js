import {reviewedPracticeMemberships} from './practice-memberships-reviewed.js';
const safeId=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9:._/-]{0,319}$/u.test(v);
const safeText=(v,max=260)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max&&!/[<>\p{Cc}]/u.test(v);
const pair=v=>Array.isArray(v)&&v.length===2&&v.every(t=>safeText(t));
const types=new Set(['shared','transfer','also-at','optional','recommendation']);
const optionalKind=k=>['graph-relation','original-skill-resource-recommendation','reviewed-skill-resource',
 'original-entry-link','reviewed-entry-crosslink','reviewed-entry-link','fixed-direct-verb',
 'v4-shared-context','crosslink','graph-crosslink'].includes(k);
const newKind=k=>['v4-full-crosslink','v4-full-transfer-crosslink'].includes(k);
const directed=['forward','bidirectional-navigation-not-prerequisite'];
const validGrammar=id=>['grammar:personalpronomen','grammar:trennbare-verben','grammar:zeitformen'].includes(id);
const contextualKey=(a,b)=>a+'\0'+b;
const expectedSource='f6a65e74abbe0a5eefb4f75cf513d1040ccd2f42';

// Only an opt-in expanded graph reads this small, compiled sidecar. It has no
// question text, answer key, transcript, mutable progress or arbitrary route.
// The original graph remains intact and is always available independently.
export function prepareFullNetwork({overview,catalog,relations,data,includePracticeReview=true}={}){
 const baseNodes=[...(overview?.nodes??[]),...(catalog?.nodes??[])];
 const baseEdges=[...(overview?.edges??[]),...(relations?.edges??[])];
 const fallback={nodes:baseNodes,edges:baseEdges,titles:new Map(),aliases:new Map(),hidden:new Set(),active:false};
 if(overview?.sourceCommit!==expectedSource||data?.schema!=='lernnetz-v2-full/v1'||data.sourceCommit!==expectedSource)return fallback;
 const deep=Boolean(catalog&&relations);
 const byId=new Map(baseNodes.map(n=>[n.id,n])), edges=new Map(baseEdges.map(e=>[e.id,e]));
 const titles=new Map(),aliases=new Map(),hidden=new Set();
 const isEntry=id=>safeId(id)&&byId.get(id)?.kind==='entry'&&byId.get(id).id===byId.get(id).setId+'/'+byId.get(id).entryId;
 const isSub=id=>safeId(id)&&byId.get(id)?.kind==='subtopic';
 const typesafe=(id,kind)=>safeId(id)&&byId.get(id)?.kind===kind;
 // Missing rules are loaded exclusively by exact stable registry ID.
 for(const n of deep?data.grammarNodes??[]:[]){
   if(!validGrammar(n?.id)||byId.has(n.id)||!pair(n.title))continue;
   byId.set(n.id,{id:n.id,kind:'tool',title:n.title,href:'./verben/?grammatik='+n.id.slice(8),themeIds:[]});
 }
 for(const [id,title] of Object.entries(deep?data.titleByAccess??{}:{})){
   if(isEntry(id)&&pair(title))titles.set(id,Object.freeze([...title]));
 }
 for(const [id,title] of Object.entries(deep?data.titleByTool??{}:{})){
   if(/^grammar:[a-z0-9-]+$/u.test(id)&&typesafe(id,'tool')&&pair(title))titles.set(id,Object.freeze([...title]));
 }
 for(const [id,terms] of Object.entries(deep?data.aliasByNode??{}:{})){
   if(byId.has(id)&&Array.isArray(terms)&&terms.length<=40&&terms.every(s=>safeText(s,120)))aliases.set(id,[...new Set(terms)]);
 }
 // A reviewed entry always retains its exact package. Additional thematic
 // access requires both an existing under-theme and a canonical containment
 // link from the original package to the exact entry.
 const containment=new Set(baseEdges.filter(e=>e.kind==='v4-containment').map(e=>contextualKey(e.a,e.b)));
 const memberships=new Map(baseEdges.filter(e=>e.kind==='v4-membership'&&e.status==='source-reviewed-membership').map(e=>[contextualKey(e.a,e.b),e.id]));
 const secondary=new Map((data.secondary??[]).filter(r=>isSub(r?.sub)&&isEntry(r?.access)&&pair(r.reason)).map(r=>[contextualKey(r.sub,r.access),r.reason]));
 const contextEdges=new Map(baseEdges.filter(e=>e.kind==='v4-context-package').map(e=>[contextualKey(e.a,e.b),e.id]));
 // The independently reviewed catalogue uses these same three exact direct
 // memberships. Parent-only and cross-cutting list placements never become
 // graph nodes or relations. Context-package witnesses follow the existing
 // derived membership path, not an extra authored association.
 const reviewedParents=new Map(baseEdges.filter(e=>e.kind==='v4-membership'&&e.status==='source-reviewed-membership'&&
   typesafe(e.a,'theme')&&isSub(e.b)).map(e=>[e.b,e.a]));
 const reviewed=deep&&includePracticeReview?reviewedPracticeMemberships.filter(row=>row.type==='thematic'&&isEntry(row.id)&&
   row.subIds.length&&row.subIds.every(id=>isSub(id)&&row.mainIds.includes(reviewedParents.get(id))))
   .map(row=>[row.id,row.subIds]):[];
 for(const [id,themes] of [...Object.entries(deep?data.themeByAccess??{}:{}),...reviewed]){
   if(!isEntry(id)||!Array.isArray(themes)||themes.length>36||!themes.every(isSub))continue;
   const entry=byId.get(id),packageId='package:set:'+entry.setId;
   if(!typesafe(packageId,'package')||!containment.has(contextualKey(packageId,id)))continue;
   const owning=new Set(entry.themeIds??[]);
   for(const sub of new Set(themes)){
     for(const owner of byId.get(sub).themeIds??[])owning.add(owner);
     const memberKey=contextualKey(sub,id),existing=edges.get(memberships.get(memberKey)),secondaryReason=secondary.get(memberKey);
     if(!existing){
       const m={id:'v2full:member:'+sub+':'+id,a:sub,b:id,kind:'v4-membership',direction:'forward',status:'source-reviewed-membership',...(secondaryReason?{reason:secondaryReason,fullType:'also-at',targetId:id}: {})};
       if(!edges.has(m.id)){edges.set(m.id,m);memberships.set(memberKey,m.id);}
     }else if(secondaryReason)edges.set(existing.id,{...existing,reason:secondaryReason,fullType:'also-at',targetId:id});
     const k=contextualKey(sub,packageId),current=edges.get(contextEdges.get(k));
     const witness={path:'inhalte/lernen/sets/'+entry.setId+'.json',entryId:entry.entryId};
     const sources=Array.isArray(current?.source)?[...current.source]:[];
     if(!sources.some(r=>r.path===witness.path&&r.entryId===witness.entryId))sources.push(witness);
     const reason=[sources.length+' geprüfte Einträge in diesem Kontext; der Zugang gilt nicht automatisch für das gesamte Paket.',
       '本主题内已核验 '+sources.length+' 项内容，并非自动包含整个主题包。'];
     const updated=current?{...current,source:sources,reason}:{id:'v2full:context:'+sub+':'+packageId,a:sub,b:packageId,kind:'v4-context-package',direction:'forward',status:'v4-context-access-verified-subset',reason,source:sources};
     edges.set(updated.id,updated);contextEdges.set(k,updated.id);
   }
   if(owning.size!==(entry.themeIds??[]).length)byId.set(id,{...entry,themeIds:[...owning]});
 }
 const evidence=ids=>Array.isArray(ids)&&ids.length<=300&&ids.every(safeId)?[...new Set(ids)].filter(id=>byId.has(id)):[];
 for(const row of data.edgeUpdates??[]){
   const e=edges.get(row?.id);
   if(!e||e.a!==row.a||e.b!==row.b||e.kind!==row.kind||!pair(row.reason)||(!optionalKind(e.kind)&&e.kind!=='graph-sequence'&&e.kind!=='sequence'))continue;
   const example=evidence(row.evidenceIds);
   const fullType=types.has(row.fullType)?row.fullType:null;
   if(fullType==='also-at'){
     const a=byId.get(e.a),b=byId.get(e.b);
     if(!a?.progressId||a.progressId!==b?.progressId)continue;
   }
   edges.set(e.id,{...e,reason:row.reason,...(row.displayDirection==='forward'&&fullType==='optional'&&e.kind==='graph-sequence'?{direction:'forward'}:{}),...(fullType?{fullType}:{}),...(example.length?{evidenceIds:example}:{}),...(safeId(row.targetId)&&byId.has(row.targetId)?{targetId:row.targetId}:{})});
 }
 for(const row of data.edgeExclusions??[]){
   const e=edges.get(row?.id);
   if(e&&e.a===row.a&&e.b===row.b&&e.kind===row.kind&&optionalKind(e.kind))hidden.add(e.id);
 }
 for(const row of deep?data.newEdges??[]:[]){
   if(!safeId(row?.id)||!row.id.startsWith('v2full:')||edges.has(row.id)||!byId.has(row.a)||!byId.has(row.b)||row.a===row.b||
      !newKind(row.kind)||!directed.includes(row.direction)||!pair(row.reason)||!types.has(row.fullType))continue;
   const ids=evidence(row.evidenceIds);
   // A new connection needs a genuine source target in addition to real endpoints.
   if(!ids.length)continue;
   if(row.fullType==='also-at'){
     const a=byId.get(row.a),b=byId.get(row.b);
     if(!a?.progressId||a.progressId!==b?.progressId)continue;
   }
   edges.set(row.id,{id:row.id,a:row.a,b:row.b,kind:row.kind,direction:row.direction,
     reason:row.reason,fullType:row.fullType,evidenceIds:ids,localOnly:true,status:'v2-full-source-reviewed',
     ...(safeId(row.targetId)&&byId.has(row.targetId)?{targetId:row.targetId}:{})});
 }
 return {nodes:[...byId.values()],edges:[...edges.values()],titles,aliases,hidden,active:deep};
}
