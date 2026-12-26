import {visibleBundle,isCrossEdge,isSequenceEdge as isSequence} from './network-v2-full-bundles.js';
import {stepHelpLinks} from './network-step-help.js';
import {numberGroups} from './course-number-groups.js';
import {createV4Index,BONN_ENTRY,BONN_STEP} from './network-v4-data.js';
import {buildStepGroups,layoutStepGroups,isStepGroup,STEP_LANES,stepCountLabel} from './network-step-groups.js';
import {cleanStepField,stepFieldAvailable,hitStepBand,layoutStepField,evolveStepField,panStepField,inStepClip,stepBoxInClip,stepGroupCaptionDock,canGrowStepField,evolveStepFamily,stepFieldPanDirections} from './network-step-field.js';
import {stepTrackIcons,trackCaptionChoice,trackStateCopy,trackTaskState,trackDue,trackGroupSummary,trackRelationState,trackDirection} from './network-step-tracks.js';
import {isCapabilitySequenceReview} from './network-step-expansion.js';
import {familyTargetGrid} from './network-step-family-layout.js';
import {layoutV5Graph} from './network-v5-layout.js';
import {createV5GroupIndex} from './network-v5-groups.js';
import {closeThemeOverview,previewSubtopicLabel,pinchFocusCandidate,packageInSubtopic,nextThemeLayer,nextStepLayer,completeBranchFit,initialNetworkFit,stepOverviewBands,chooseAboveLabelBox,reserveThemeOverviewLabels,themeFocusCameraAt,focusHandoffProgress,completedPinchTarget,canAnimateThemeFocus,completedPinchBack,trackedBranchCameraAt,PINCH_BACK_FLOOR,OVERVIEW_LABEL_SCALE} from './network-v4-presentation.js';
import {toScreen,panCamera,zoomCamera,focusCamera,changeCamera} from './network-v4-camera.js';
import {themeSpreadLens} from './network-v4-perspective.js';
import {canDisplayNetwork,canDisplayNetworkTarget,canOpenNetworkTarget,canShowNetworkConnection} from './exam-network-policy.js';
import {watchExamState} from './exam-attempts.js';
import {readReleaseFile} from './release-files.js';
import {readNetworkState,writeNetworkState,resolveNetworkSwitch,resolveNetworkRestore,cleanNetworkViewUI} from './network-v4-session.js';
import {focusNetworkSearch,markNetworkDeparture,networkWithoutSearchHref} from './network-return-route.js';
import {readPilotInteraction,readZoomGesturePreference,writeZoomGesturePreference,opticalZoomState,pilotCanvasHeight,orderedBranchRows,orderNetworkMarks,pilotTargetGrid,squaredPilotHit} from './network-v2-interaction.js';
import {fullStepPairBundles,fullLessonActionId,refreshFullEdge} from './network-v2-full-bundles.js';
import {readingPilot,meetingPilot} from './network-v2-pilot-keys.js';
import {progressSnapshot,progressSnapshotFromView,progressState,statusLabel} from './skill-network-progress.js';
import {canonicalTaskId,createLearningProgress,isLearningProgressKey} from './learning-progress-v2.js';
import {createNetwork} from './skill-network-model.js';
import {mountCourseCatalog} from './skill-network-catalog.js';
import {mountGuidance} from './skill-network-guidance-ui.js';
import {readJSON} from './assets.js';
import {loadVerbIndex} from './skill-network-verb-module.js';
import {readGraphContext} from './skill-network-context.js';

const stages=[['Grundlagen','基础'],['Verstehen','理解'],['Anwenden','应用'],['Transfer','迁移'],['Prüfungsvorbereitung','备考']];
const themePalette=['#b4fa69','#5cebd0','#6acaff','#aea7ff','#fda2e0','#ffab94','#ffda77','#84e9ff','#ff91ac','#d6f57a'];
const stagePalette=['#b4fa69','#72d4ff','#ffda77','#ffa791','#d4abff'];
const captions=[['Übersicht','总览'],['Unterthemen','子主题'],['Themenpakete','主题包'],['Kursinhalte','课程内容']];
const SHARED_CONTEXT='v4-shared-context';
const laneCaptions=[['Wörter','词汇'],['Grammatik','语法'],['Hören','听力'],['Lesen','阅读'],['Antworten','应答']];
const layoutVersion=/\/_lernnetz\/([a-f0-9]{24})\//.exec(import.meta.url)?.[1]??'source-v4-preview';
const ns='http://www.w3.org/2000/svg';
const requiredLoadMs=12000, groupLoadMs=1500, groupRetryMs=4000;
const hierarchyKinds=new Set(['v4-theme','v4-membership','v4-containment','v4-context-package']);
const inFrame=(p,f,pad=0)=>p.x>=-pad&&p.y>=-pad&&p.x<=f.width+pad&&p.y<=f.height+pad;
// Clip tested segments before creating SVG elements. Culling is presentation
// only: projections, navigation, counts and edge evidence stay complete.
function intersectsFrame(a,b,{width,height}){
 let lo=0,hi=1;
 for(const [origin,delta,max] of [[a.x,b.x-a.x,width],[a.y,b.y-a.y,height]]){
   if(!delta){if(origin<0||origin>max)return false;continue;}
   const u=-origin/delta,v=(max-origin)/delta;
   lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
   if(lo>hi)return false;
 }
 return true;
}
const $=id=>document.getElementById(id);
const allowed=canDisplayNetwork;
const permit=canDisplayNetworkTarget;
const add=(target,tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;target.append(e);return e;};
const dual=(target,tag,pair,cls)=>{
 const e=add(target,tag,pair?.[0]??'',cls);if(pair?.[1]){const z=add(e,'span',' '+pair[1],'zh');z.lang='zh-Hans';}return e;
};
const dualText=(target,[de,zh])=>{
 if(target.firstChild?.nodeType===3&&target.firstChild.textContent===de&&target.querySelector(':scope > .zh')?.textContent===' '+zh)return;
 target.textContent=de;
 const translated=add(target,'span',' '+zh,'zh');translated.lang='zh-Hans';
};
const sv=(parent,tag,attrs={})=>{
 const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));parent.append(e);return e;
};
const hrefFor=n=>{
 if(!n?.href||!permit(n))return null;
 try{
   const u=new URL(n.href.startsWith('#')&&!n.href.startsWith('#faehigkeiten')?'./'+n.href:n.href,networkWithoutSearchHref(location.href));
   return u.origin===location.origin&&/^https?:$/.test(u.protocol)&&canOpenNetworkTarget({...n,href:u.href})?u.href:null;
 }catch{return null;}
};
const isLeaf=n=>['entry','tool','verb','grammar'].includes(n?.kind);
const rank=n=>n?.kind==='root'?1:n?.kind==='theme'?2:n?.kind==='subtopic'?3:['package','set','entry','tool','retention','verb','grammar'].includes(n?.kind)?4:2;
const title=n=>n?.kind==='root'?['A1','']:Array.isArray(n?.title)?n.title:[n?.id??'',''];
const visibleTitle=n=>n?.pilotMapTitle??title(n);
const pilotName=n=>[...visibleTitle(n),...(n?.pilotMapTitle?[]:n?.pilotTitleDetails??[])].filter(Boolean);
const getFile=(name,signal)=>{
 if(!allowed()||signal.aborted)throw Error('Graph unavailable');
 return readReleaseFile(new URL('../../inhalte/lernen/network-v4/'+name+'.json',import.meta.url),'json',{recover:false,signal});
};
// Use the drawn surface, not a larger invisible target, and distinguish an
// overlapping circle from a genuinely ambiguous midpoint.
export function hitNetworkTarget(drawn,p){
 const circles=[],labels=[];
 for(const [id,d] of drawn){
   const l=d.label;
   if(l&&p.x>=l.x&&p.x<=l.x+l.w&&p.y>=l.y&&p.y<=l.y+l.h)labels.push(id);
   const distance=Math.hypot(p.x-d.x,p.y-d.y);
   if(d.square?squaredPilotHit(p,d):distance<=d.hit)circles.push({id,distance});
 }
 circles.sort((a,b)=>a.distance-b.distance);
 const [nearest,second]=circles;
 if(nearest&&second&&second.distance-nearest.distance<=1)return null;
 if(nearest?.distance<=1)return nearest.id;
 if(labels.length===1)return labels[0];
 return nearest?.id??null;
}

// For a field lens, DOM order follows root, competency, families and
// their members, not current paint priority or lexicographically unknown IDs.
export function fieldMarkOrder(nodes,groups,families){
 const byId=new Map(nodes.map(n=>[n.id,n]));
 const rows=nodes.filter(n=>n.kind==='root'||n.kind==='navigation');
 for(const group of groups){
   rows.push(group);
   const parts=families?.get(group.id)?.groups??[];
   if(parts.length)for(const part of parts){
     rows.push(part);
     for(const id of part.members)if(byId.has(id))rows.push(byId.get(id));
   }else for(const id of group.members)if(byId.has(id))rows.push(byId.get(id));
 }
 return [...rows,...nodes];
}

// Explicit selection takes priority over the current branch's local rows.
export function stepPickerCandidates(projection,whole,explicitStage,stage){
 const byStage=()=>whole.nodes.filter(n=>n.stage===stage);
 return explicitStage&&stage?byStage():
   projection.pilotRows??(projection.stepGroup?projection.stepGroup.rows.map(({node})=>node):
   stage?byStage():projection.stepOverview?projection.available:projection.nodes.filter(n=>!projection.nextIds.has(n.id)));
}
// A theme is a reviewed hierarchy, not the collection of all incident
// crosslinks. A contextual package is only an entrance to its verified
// subtopic subset, never evidence that all of its exercises belong here.
export function themeRecommendationTargets(index,focusId,projected,{pilot=false,permit=canDisplayNetworkTarget,
    edgeAllowed=()=>true,memberIds=null}={}){
 const focus=index?.get(focusId);
 if(!focus||!permit(focus)||!['theme','subtopic','package','entry','skill'].includes(focus.kind))return null;
 const membership=new Set(),seen=new Set(),members=memberIds===null?null:new Set(memberIds);
 const opts={pilot,permit,edgeAllowed};
 function collect(node){
   if(!node||seen.has(node.id)||!permit(node))return;
   seen.add(node.id);
   if(node.kind==='theme'){
     for(const child of index.ownedSubtopics(node.id,{pilot})){
       const valid=index.neighbors(node.id,{pilot}).find(r=>r.node.id===child.id)?.edges.some(
         e=>e.a===node.id&&e.b===child.id&&e.kind==='v4-membership'&&edgeAllowed(e,node,child));
       if(valid)collect(child);
     }
   }else if(node.kind==='subtopic'){
     for(const {node:child,edges} of index.neighbors(node.id,{pilot})){
       if(!permit(child))continue;
       if(child.kind==='package'){
         for(const entry of packageInSubtopic(index,child.id,node.id,opts)?.matching??[])collect(entry);
       }else if(edges.some(e=>e.a===node.id&&e.b===child.id&&e.kind==='v4-membership'&&edgeAllowed(e,node,child)))collect(child);
     }
   }else if(node.kind==='package'){
     for(const {node:child,edges} of index.neighbors(node.id,{pilot})){
       if(edges.some(e=>e.a===node.id&&e.b===child.id&&e.kind==='v4-containment'&&edgeAllowed(e,node,child)))collect(child);
     }
   }else if(['entry','skill'].includes(node.kind)&&(!members||members.has(node.id))){
     const id=canonicalTaskId(node.progressId??node.id);
     if(id)membership.add(id);
   }
 }
 collect(focus);
 // The projected learning goals (not the whole thematic catalogue) are
 // the source of recommendation identities and difficulty ordering.
 const rows=(projected?.nodes??[]).filter(n=>['entry','skill'].includes(n.kind)&&n.stage&&permit(n));
 rows.sort((a,b)=>a.stage-b.stage);
 return [...new Set(rows.map(n=>canonicalTaskId(n.progressId??n.id)).filter(id=>membership.has(id)))];
}
export const branchFitCopy=(compare,scrollable)=>scrollable?['Astanfang','分支起点']:
 compare?['Ast einpassen','适配整个分支']:['Ast komplett','整个分支'];
export function comparisonGestureHref(href,current,variant,{scope,comparison=false,fullSelf=false}={}){
 try{
   const from=new URL(current),target=new URL(href,from);
   if(target.origin!==from.origin||!['a','b'].includes(variant))return href;
   if(target.searchParams.get('netz-ursprung')!==scope&&!fullSelf&&!(comparison&&target.pathname===from.pathname))return href;
   target.searchParams.set('netz-gesten',variant);
   return target.href;
 }catch{return href;}
}

// A projection can be usable without all optional layers. Report its actual
// scope independently of the requested route and ordinary loading messages.
export function networkScopeLimitations({semanticPreview=false,semanticAvailable=false,
    fullPreview=false,fullAvailable=false,requestedExpansion=false,deepVerified=false,
    stepExpansionRevision=null}={}){
 const reasons=[];
 if(semanticPreview&&!semanticAvailable)reasons.push('semantic');
 if(fullPreview&&!fullAvailable)reasons.push('metadata');
 if(requestedExpansion&&deepVerified&&stepExpansionRevision!==4)reasons.push('expansion');
 return reasons;
}

export async function mountNetworkV4(scope,{afterInitialRestore=null}={}){
 const finishInitialRestore=ready=>{
   const finish=afterInitialRestore;afterInitialRestore=null;
   finish?.(ready);
 };
 if(!allowed()){finishInitialRestore(false);return;}
 const graph=$('graph'),svg=graph.querySelector(':scope > svg'),detail=$('selection'),quick=$('map-quick-step'),
   note=$('direct-node-cross-links'),edgeNote=$('skill-related-notes'),status=$('graph-zoom-level'),
   list=$('zoom-course'),form=$('graph-search'),query=$('search-input'),results=$('search-results'),
   searchStatus=$('search-status'),group=$('group-picker'),picker=$('node-picker'),cross=$('cross-only'),
   sequence=$('sequence-toggle'),sequenceStatus=$('sequence-status'),listToggle=$('zoom-courses');
 const markup=new URL(location.href).searchParams;
 const fullPreview=markup.get('netz-gruppen')==='v2-voll';
 const requestedExpansion=scope==='all'&&fullPreview&&markup.getAll('netz-schritte').length===1&&markup.get('netz-schritte')==='v3';
 const semanticPreview=fullPreview||markup.get('netz-gruppen')==='v2';
 const semanticModule=semanticPreview?await import('./network-v2-pilot.js').then(m=>
   ['createSemanticPilot','expandSemanticBranches','semanticBranchKey','semanticPilotPage'].every(key=>typeof m[key]==='function')?m:null).catch(()=>null):null;
 if(!allowed()){finishInitialRestore(false);return;}
 const fullData=fullPreview?await import('./network-v2-full-data.js').then(m=>m.fullNetworkData?.schema==='lernnetz-v2-full/v1'&&m.fullNetworkData.sourceCommit==='f6a65e74abbe0a5eefb4f75cf513d1040ccd2f42'?m.fullNetworkData:null).catch(()=>null):null;
 if(!allowed()){finishInitialRestore(false);return;}
 const pilot=scope==='pilot', opts={pilot}, sessionScope=requestedExpansion?'all-v2-full-v3':semanticPreview?scope+(fullPreview?'-v2-full':'-v2'):scope;
 const state=readNetworkState(sessionScope), saved=state.views;
 const modes=['themes','steps'];let mode=requestedExpansion&&!saved.themes&&!saved.steps?'steps':state.mode,focusId=null,level=1,camera=null,geometry=null,index=null,packageSubtopicId=null,packageThemeId=null,groupKey=null,stepGroupKey=null,wholeBranch=false;
 let frameToken=0,searchToken=0,indexEpoch=0,loadAbort=new AbortController();
 let overview=null,catalog=null,relations=null,groupIndex=null,pendingOverview=null,pendingDeep=null,listOpen=false;
 let groupsFile=null,groupsPending=null,groupsRetryAfter=0;
 let stack=[],frame={width:1,height:1},projection=null,hotEdge=null,raf=0,queryLimit=40,stepPickerGroup='';
 let drawn=new Map(), activePointers=new Map(), gesture=null, focusMotion=null, svgLayers=null, stepHover=null, stepPreviewAnchor=null, stepPreviewKey=null;
 let stepField=null,selectedTrack=null,recommendedTarget=null,trackRecords=null,trackRecordTime=0;
 let trackUnavailable=false,trackLegacySnapshot=null,trackSummaries=new Map(),trackTasks=new Map();
 let searchSelection=null,listSelection=null,mapSelection=null,focusOrigin=null,uiTicket=0;
 let pilotGroupKey=null,pilotPage=0;
 const returning=markup.get('netz-zurueck')==='1';
 const interaction=readPilotInteraction(markup,scope,readZoomGesturePreference());
 if(interaction.compare)graph.dataset.v2Interaction=interaction.variant;
 const zoomInButton=$('zoom-in'),zoomOutButton=$('zoom-out');
 let listInvoker=null,relatedCatalogInvoker=null;
 const listCache=new Map();let currentList=null;
 function openBranchList(invoker){
   if(!allowed()||!projection)return;
   listInvoker=invoker;
   listOpen=true;paintPanels();focusBranchList(listSelection??visualFocus());save();
 }
 function focusBranchList(id){
   const row=Array.from(list.querySelectorAll('[data-v4-list-node]')).find(x=>x.dataset.v4ListNode===id);
   const target=row??list.querySelector('h3')??listToggle;
   target.focus({preventScroll:true});
   if(interaction.compare)target.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 function closeBranchList(){
   listOpen=false;paintPanels();
   (listInvoker?.isConnected&&listInvoker.getClientRects().length&&!list.contains(listInvoker)?listInvoker:listToggle).focus({preventScroll:true});
   listInvoker=null;save();
 }
 query.maxLength=160;
 const isDeparture=href=>new URL(href).pathname!==location.pathname;
 const scopedHref=href=>markNetworkDeparture(href,location.href,scope);
 const saveDeparture=(id,kind)=>{
   if(!allowed())return;
   focusOrigin=kind;
   if(kind==='search')searchSelection=id;
   else if(kind==='list')listSelection=id;
   else mapSelection=id;
   save();
 };
 const makeLink=(parent,n,copy=title(n),cls,departureId=n.id)=>{
   const href=hrefFor(n);if(!href)return null;
   const a=dual(parent,'a',copy,cls);a.href=scopedHref(href);
   const check=e=>{
     const current=hrefFor(n);
     if(!permit(n)||!current||scopedHref(current)!==a.href){e.preventDefault();return;}
     if(e.type==='contextmenu'||!isDeparture(current))return;
     const searchRow=a.closest('[data-v4-search-row]'),listRow=a.closest('[data-v4-list-row]');
     saveDeparture(searchRow?.dataset.v4SearchRow??listRow?.dataset.v4ListRow??departureId,searchRow?'search':listRow?'list':'map');
   };
   for(const event of ['click','auxclick','contextmenu'])a.addEventListener(event,check);
   return a;
 };

 const button=(parent,copy,fn,attrs={})=>{
   const b=dual(parent,'button',copy);b.type='button';for(const [k,v] of Object.entries(attrs))b.setAttribute(k,v);
   b.addEventListener('click',()=>{if(allowed())void fn();});return b;
 };
 graph.dataset.networkV4=scope;
 const legend=document.querySelector('.graph-options .legend');
 if(legend){
   // Legacy markup and samples remain untouched when V4 is not mounted.
   legend.classList.add('v4-legend');legend.replaceChildren();
   for(const [kind,de,zh] of [
     ['sequence','Lernreihenfolge','学习顺序'],
     ['cross','Querverbindung','跨主题关联'],
     ['membership','Zuordnung im Lernnetz','学习网络中的归属关系'],
     ['group','Orientierung in Themenpaket-Gruppen','主题包分组导航']
   ]){
     const li=add(legend,'li');
     add(li,'span',null,'v4-legend-'+kind).setAttribute('aria-hidden','true');
     dual(li,'span',[de,zh]);
   }
 }
 dual(graph.querySelector(':scope > .map-help'),'p',['Tastatur: Escape geht auf der Karte eine Stufe zurück.','使用键盘时，按 Esc 返回地图的上一级。'],'graph-hint');
 const toolbar=document.createElement('div');toolbar.className='v4-map-toolbar';toolbar.dataset.v4MapToolbar='';
 graph.prepend(toolbar);
 const controls=add(toolbar,'div',null,'v4-modes');controls.setAttribute('role','group');controls.setAttribute('aria-label','Netzansicht und Orientierung · 网络视图与导航');
 toolbar.append(graph.querySelector(':scope > .zoom'));
 const viewButtons=modes.map(m=>button(controls,m==='themes'?['Themen','主题']:['Lernschritte','学习步骤'],()=>switchMode(m),{'data-v4-mode':m}));
 const mapBack=button(controls,['←'],()=>{
   if(stepFieldScene()||stack.length)back();else reset();
   focusPaintedNode({listOrigin:listOpen});
 },{'data-v2-map-back':'','aria-label':'Eine Kartenebene zurück · 返回地图的上一级',title:'Zurück · 返回','aria-controls':'graph'});
 mapBack.disabled=true;
 const mapSearch=button(controls,['⌕'],()=>{
   if(allowed())focusNetworkSearch(query);
 },{'data-v2-map-search':'','aria-label':'Im Lernnetz suchen · 搜索学习网络',title:'Suche · 搜索','aria-controls':'graph-search'});
 mapSearch.classList.add('map-search-shortcut');
 const legacy=new URL(networkWithoutSearchHref(location.href));legacy.searchParams.set('netz-v4','legacy');legacy.searchParams.delete('netz-schritte');legacy.searchParams.delete('netz-zurueck');
 const mapInfo=document.createElement('details');mapInfo.className='map-help v4-map-info';mapInfo.dataset.v4MapInfo='';
 graph.querySelector(':scope > .map-help')?.before(mapInfo);
 dual(mapInfo,'summary',['Karteninfo','地图信息']);
 const counts=add(mapInfo,'div',null,'v4-map-counts');counts.dataset.v4MapCounts='';
 const fallback=dual(add(mapInfo,'p'),'a',['Bisheriges Netz','原网络']);fallback.href=legacy.href;
 fallback.addEventListener('click',e=>{if(!allowed())e.preventDefault();});
 if(semanticModule){
   const compare=new URL(networkWithoutSearchHref(location.href));
   compare.searchParams.delete('netz-schritte');compare.searchParams.delete('netz-gruppen');compare.searchParams.delete('netz-zurueck');
   const previous=dual(add(mapInfo,'p'),'a',['Gleiche Karte ohne Pilotgruppierung','关闭试学分组，查看同一地图']);
   previous.href=compare.href;previous.dataset.pilotCompare='';
 }
 if(requestedExpansion){
   const old=new URL(networkWithoutSearchHref(location.href));old.searchParams.delete('netz-schritte');old.searchParams.delete('netz-zurueck');
   const oldLink=dual(add(mapInfo,'p'),'a',['Bisherige Lernschritte (V2)','原学习步骤（V2）']);oldLink.href=old.href;oldLink.dataset.stepExpansionPrevious='';oldLink.addEventListener('click',e=>{if(!allowed())e.preventDefault();});
 }
 const previewScope=dual(mapInfo,'p',['',''],'v4-preview-scope');
 const loadStatus=add(toolbar,'div');loadStatus.dataset.v4Load='';loadStatus.setAttribute('role','status');
 // Separate, persistent optional-layer status: navigating or loading another
 // branch clears loadStatus, not this notice. A rejected dynamic import is
 // cached for this document; retry must create a new document.
 const partialStatus=add(toolbar,'div');partialStatus.dataset.v4PartialScope='';
 partialStatus.hidden=true;partialStatus.setAttribute('role','alert');
 let partialReasons=[],partialSignature=null;
 function updatePreviewScope(current=null,deepVerified=false){
   if(!allowed())return;
   partialReasons=networkScopeLimitations({semanticPreview,semanticAvailable:Boolean(semanticModule),
     fullPreview,fullAvailable:Boolean(fullData),requestedExpansion,deepVerified,
     stepExpansionRevision:current?.stepExpansionRevision??null});
   const pending=requestedExpansion&&!deepVerified;
   graph.dataset.v4Scope=partialReasons.length?'reduced':pending?'pending':'complete';
   dualText(previewScope,partialReasons.length?['Lernnetz in reduzierter Ansicht','学习网络：精简视图']:
     pending?['Lernnetz wird geprüft …','正在核验学习网络…']:
     pilot&&!fullPreview?['Pilotansicht','试用视图']:['Gesamtes Lernnetz','完整学习网络']);
   const signature=partialReasons.join(' ');
   if(signature===partialSignature)return;
   partialSignature=signature;
   partialStatus.replaceChildren();partialStatus.hidden=!partialReasons.length;
   if(partialReasons.includes('metadata'))partialStatus.dataset.fullMetadataUnavailable='';
   else delete partialStatus.dataset.fullMetadataUnavailable;
   if(!partialReasons.length){delete partialStatus.dataset.v4PartialReasons;return;}
   partialStatus.dataset.v4PartialReasons=signature;
   dual(partialStatus,'p',['Lernnetz unvollständig – reduzierte Ansicht. Verfügbare Inhalte bleiben erreichbar.','学习网络未完整加载：当前为精简视图，仍可访问已加载的内容。']);
   if(partialReasons.includes('semantic'))dual(partialStatus,'p',['Die zusätzlichen Themengruppen konnten nicht geladen werden.','附加主题分组暂未能加载。']);
   if(partialReasons.includes('metadata'))dual(partialStatus,'p',['Erweiterte Informationen konnten nicht geladen werden.','扩展资料未能加载。']);
   if(partialReasons.includes('expansion'))dual(partialStatus,'p',['Nicht alle erweiterten Lernschritte sind verfügbar.','部分扩展学习步骤暂不可用。']);
   button(partialStatus,['Erneut laden','重新加载'],()=>location.reload(),{'data-v4-retry-reload':''});
   if(partialReasons.includes('metadata')){
     const prior=new URL(networkWithoutSearchHref(location.href));prior.searchParams.set('netz-gruppen','v2');prior.searchParams.delete('netz-schritte');
     const link=dual(partialStatus,'a',['Bisherige Pilotansicht','原试用视图']);link.href=prior.href;
     link.addEventListener('click',e=>{if(!allowed())e.preventDefault();});
   }
 }
 updatePreviewScope();
 const trail=document.createElement('nav');trail.className='v4-trail';toolbar.after(trail);
 trail.dataset.v4Trail='';trail.setAttribute('aria-label','Orientierungspfad · 导航路径');
 const restoreNotice=document.createElement('p');restoreNotice.dataset.v2ReturnNotice='';
 restoreNotice.hidden=true;restoreNotice.setAttribute('role','status');trail.after(restoreNotice);
 function returnNotice(copy){
   restoreNotice.replaceChildren();
   restoreNotice.hidden=!copy;
   if(copy&&allowed())dual(restoreNotice,'span',copy);
 }

 const branchTools=add(graph,'div',null,'v5-branch-tools');branchTools.hidden=true;
 svg.after(branchTools);
 const stepLegend=add(graph,'div',null,'step-lane-legend');stepLegend.hidden=true;
 branchTools.after(stepLegend);
 dual(stepLegend,'p',['Die Zahl zeigt die Lernziele im Bereich. Mehrere Zugänge können zum selben Ziel führen. Antippen öffnet die Gruppe.','数字表示该分组的学习目标数。多个入口可以通向同一个目标。点按即可打开分组。']);
 if(fullPreview)dual(stepLegend,'p',['Im Kasten spreizen: Nur diese Lernstufe vergrößert sich. Mit einem Finger kannst du darin verschieben.','在框内张开双指，只放大该学习阶段。可单指拖动查看。']);
 const laneList=add(stepLegend,'ul');
 let trackControls=null;const trackButtons=new Map();
 function setTrackFocus(id){
   selectedTrack=fullPreview&&mode==='steps'&&trackButtons.has(id)?id:null;
   for(const [key,control] of trackButtons)control.setAttribute('aria-pressed',String(key===selectedTrack));
 }
 function toggleTrack(id){
   if(!allowed()||!fullPreview||mode!=='steps')return;
   setTrackFocus(selectedTrack===id?null:id);
   paint();save();
 }
 if(fullPreview){
   trackControls=add(graph,'div',null,'step-track-controls');trackControls.hidden=true;
   trackControls.setAttribute('role','group');trackControls.setAttribute('aria-label','Lernspur hervorheben · 突出学习路线');
   svg.after(trackControls);
   for(const lane of STEP_LANES){
     const b=button(trackControls,lane.title,()=>toggleTrack(lane.id),{'data-step-track-toggle':lane.id,'aria-pressed':'false'});
     trackButtons.set(lane.id,b);
     const icon=sv(b,'svg',{viewBox:'0 0 22 22','aria-hidden':'true'});
     sv(icon,'path',{d:stepTrackIcons[lane.id]});b.prepend(icon);
   }
   trackControls.addEventListener('keydown',e=>{
     if(e.key==='Escape'&&selectedTrack){toggleTrack(selectedTrack);e.preventDefault();}
   });
   for(const [key,[symbol,de,zh]] of Object.entries(trackStateCopy)){
     if(key==='unknown')continue; // Exception is explained on the affected nodes and in guidance.
     dual(add(laneList,'li'),'span',[symbol+' '+de,zh]).dataset.stepTrackLegend=key;
   }
   dual(stepLegend,'p',['Spur antippen oder unten auswählen. Erneut antippen setzt die Hervorhebung zurück.','点按路线或在下方选择；再次点按可取消突出显示。']);
   dual(stepLegend,'p',['Gestrichelt: Querverbindung. Pfeil: belegte Lernreihenfolge.','虚线：跨组关联。箭头：已确认的学习顺序。']);
 }else for(const lane of STEP_LANES)dual(add(laneList,'li'),'span',lane.title);

 const branchFit=button(branchTools,interaction.compare?['Ast einpassen','适配整个分支']:['Ast komplett','整个分支'],toggleBranchFit,{'data-v5-branch-fit':''});
 const familyOrientation=add(graph,'nav',null,'step-family-orientation');familyOrientation.hidden=true;svg.before(familyOrientation);
 const pilotHint=add(graph,'div',null,'v2-pilot-space');pilotHint.hidden=true;svg.after(pilotHint);
 const wideList=button(pilotHint,['Ziele dieses Abschnitts als Liste anzeigen','以列表查看本段目标'],()=>openBranchList(wideList));
 const filterNote=add(graph,'div',null,'v2-pilot-cross');filterNote.hidden=true;svg.after(filterNote);
 const filterStatus=add(filterNote,'span');filterStatus.setAttribute('role','status');
 const allLines=button(filterNote,['Alle Linien anzeigen','显示所有连线'],()=>{
   cross.checked=false;refreshCrossFilter();focusPaintedNode();
 });
 // Permanent, compact toggle next to the current zoom level. No reload,
 // no new session scope, and no changes to selected node or camera.
 const gestureSwitch=button(controls,['A / B'],()=>{
   if(gesture)gesture.cancelled=true;
   interaction.variant=interaction.variant==='a'?'b':'a';
   writeZoomGesturePreference(interaction.variant);
   // Keep explicitly shared URLs and existing guarded exercise links aligned
   // with the selected gesture. All links remain on the original course routes.
   try{
     const url=new URL(location.href);
     if(scope==='pilot'&&!interaction.compare){paintGestureChoice();save();return;}
     url.searchParams.set('netz-gesten',interaction.variant);
     try{history.replaceState(history.state,'',url.href);}catch{/* still update existing links */}
     for(const link of document.querySelectorAll('a[href]')){
       const target=new URL(link.href,location.href);
       const fullSelf=fullPreview&&link.dataset.courseLink==='lernnetz'&&target.pathname===url.pathname&&target.searchParams.get('netz-gruppen')==='v2-voll';
       const comparison=mapInfo.contains(link)||loadStatus.contains(link)||partialStatus.contains(link);
       link.href=comparisonGestureHref(link.href,url.href,interaction.variant,{scope,fullSelf,comparison});
     }
   }catch{/* blocked history/storage must never prevent the current toggle */}
   paintGestureChoice();save();
 },{'data-v2-gesture-toggle':'','aria-label':'Zoomart B: nur optisch zoomen; A: mit Spreizen vertiefen · 缩放模式 B：仅缩放；A：张开双指并深入','aria-pressed':'false'});
 gestureSwitch.replaceChildren();
 const gestureA=add(gestureSwitch,'span','A');gestureA.setAttribute('aria-hidden','true');
 const slash=add(gestureSwitch,'span','/');slash.setAttribute('aria-hidden','true');
 const gestureB=add(gestureSwitch,'span','B');gestureB.setAttribute('aria-hidden','true');
 const gestureMode=dual(mapInfo,'p',['','']);gestureMode.dataset.v2GestureMode='';
 function paintGestureChoice(){
   const b=interaction.variant==='b';
   graph.dataset.zoomGesture=interaction.variant;
   if(interaction.compare)graph.dataset.v2Interaction=interaction.variant;
   gestureSwitch.setAttribute('aria-pressed',String(b));
   gestureSwitch.title=b?'B aktiv: nur optischer Zoom · B 已启用：仅缩放':'A aktiv: Spreizen und vertiefen · A 已启用：张开双指并深入';
   gestureA.dataset.active=String(!b);gestureB.dataset.active=String(b);
   gestureMode.dataset.v2GestureMode=interaction.variant;
   dualText(gestureMode,b?['B · Nur optisch zoomen','B · 双指仅缩放']:['A · Spreizen und vertiefen','A · 张开双指并深入']);
 }
 paintGestureChoice();
 const branchHint=add(branchTools,'p',null,'v5-branch-hint');branchHint.dataset.v5BranchHint='';
 const branchPans=add(branchTools,'div',null,'v5-branch-pan');
 branchPans.setAttribute('role','group');branchPans.setAttribute('aria-label','Weitere Knoten in Richtung · 更多节点方向');
 const panButtons=Object.fromEntries([
   ['left','←',['Links verschieben','向左移动'],-1,0],['right','→',['Rechts verschieben','向右移动'],1,0],
   ['up','↑',['Nach oben verschieben','向上移动'],0,-1],['down','↓',['Nach unten verschieben','向下移动'],0,1]
 ].map(([key,arrow,[de,zh],dx,dy])=>[key,button(branchPans,[arrow],()=>pagePan(dx,dy),{
   'aria-label':de+' · '+zh,title:de+' · '+zh,'data-v5-pan':key})]));
 const anchor=(n)=>({id:n?.id,setId:n?.setId,href:n?.href});
 const isPackageId=id=>typeof id==='string'&&id.startsWith('package:set:');
 function groupLoadFailed(){
   groupsFile=null;groupIndex=null;groupsRetryAfter=Date.now()+groupRetryMs;
 }
 function hydrateGroupIndex(){
   if(!groupsFile||!index||!catalog||!relations){groupIndex=null;return;}
   try{
     const next=createV5GroupIndex({data:groupsFile,index,sourceCommit:overview.sourceCommit,context:()=>({href:location.href})});
     if(!next.valid){groupLoadFailed();return;}
     groupIndex=next;
   }catch{groupLoadFailed();}
 }
 async function boundedFiles(names,timeout){
   const guard=loadAbort.signal;
   if(!allowed()||guard.aborted)throw Error('Graph unavailable');
   const request=new AbortController(),abort=()=>request.abort();
   guard.addEventListener('abort',abort,{once:true});
   const timer=setTimeout(abort,timeout);
   try{return await Promise.all(names.map(name=>getFile(name,request.signal)));}
   finally{clearTimeout(timer);guard.removeEventListener('abort',abort);abort();}
 }
 const rebuild=(data,c,r)=>{
   const next=createV4Index({overview:data,catalog:c,relations:r,full:fullPreview,fullData,stepExpansion:requestedExpansion,stepExpansionRevision:4,context:()=>({href:location.href})});
   updatePreviewScope(next,Boolean(c&&r));
   if(requestedExpansion&&c&&r&&!next.stepExpansionActive)throw Error('Step expansion validation failed');
   if(next.stepExpansionActive){graph.dataset.stepExpansion='v3';graph.dataset.stepExpansionRevision=String(next.stepExpansionRevision);}
   overview=data;catalog=c;relations=r;index=next;indexEpoch++;hydrateGroupIndex();
 };
 function loadGroups(){
   if(!allowed()||loadAbort.signal.aborted||groupsFile)return Promise.resolve();
   if(groupsPending)return groupsPending;
   // Canonical graph loading never waits for this optional request. Entering a
   // package may wait for this bounded, already-started request so its layout
   // is built once. A late result never moves a visible camera or selection.
   if(Date.now()<groupsRetryAfter)return Promise.resolve();
   const guard=loadAbort.signal;
   groupsPending=boundedFiles(['groups'],groupLoadMs).then(([data])=>{
     if(!allowed()||guard.aborted)return;
     if(!data){groupLoadFailed();return;}
     groupsFile=data;hydrateGroupIndex();
   }).catch(()=>{if(allowed()&&!guard.aborted)groupLoadFailed();}).finally(()=>{groupsPending=null;});
   return groupsPending;
 }
 async function requireData(deep){
   if(!allowed())return false;
   deep=deep||requestedExpansion;
   if(!overview){
     const signal=loadAbort.signal;
     pendingOverview??=boundedFiles(['overview'],requiredLoadMs).then(([data])=>{
       if(!allowed()||signal.aborted)return false;
       rebuild(data,null,null);return true;
     }).finally(()=>{pendingOverview=null;});
     if(!await pendingOverview||!allowed())return false;
   }
   if(deep&&(!catalog||!relations)){
     void loadGroups();
     const signal=loadAbort.signal;
     pendingDeep??=boundedFiles(['catalog','relations'],requiredLoadMs).then(([c,r])=>{
       if(!allowed()||signal.aborted)return false;
       rebuild(overview,c,r);return true;
     }).finally(()=>{pendingDeep=null;});
     if(!await pendingDeep||!allowed())return false;
   }
   return allowed()&&(!requestedExpansion||index?.stepExpansionActive===true);
 }
 function nextFrame(){loadStatus.replaceChildren();return ++frameToken;}
 async function withData(deep,fn,{groups=false,retry=()=>withData(deep,fn,{groups})}={}){
   if(!allowed())return false;
   const token=nextFrame();
   const loading=(deep&&(!catalog||!relations))||!overview;
   if(loading)dual(loadStatus,'span',['Netzdaten laden …','正在加载网络数据…']);
   try{
     const ok=await requireData(deep);
     if(ok&&groups&&token===frameToken&&allowed())await loadGroups();
     if(!ok||token!==frameToken||!allowed())return false;
     loadStatus.replaceChildren();fn();return true;
   }catch{
     if(token!==frameToken||!allowed())return false;
     loadStatus.replaceChildren();dual(loadStatus,'p',requestedExpansion?['Erweiterte Lernschritte konnten nicht vollständig geprüft oder geladen werden.','未能完整验证或加载扩展学习步骤。']:['Netzdaten konnten nicht geladen werden.','无法加载网络数据。']);
     button(loadStatus,['Erneut laden','重新加载'],retry,{'data-v4-retry':''});return false;
   }
 }
 function measurePilotViewport(){
   if(!interaction.compare||!allowed())return;
   const visible=window.visualViewport?.height??window.innerHeight;
   const controlsHeight=toolbar.getBoundingClientRect().height+(trail.hidden?0:trail.getBoundingClientRect().height)+(familyOrientation.hidden?0:familyOrientation.getBoundingClientRect().height);
   const bar=document.querySelector('[data-course-nav]:not([hidden])');
   const nav=bar&&['fixed','sticky'].includes(getComputedStyle(bar).position)?bar.getBoundingClientRect().height:0;
   const height=pilotCanvasHeight(visible,controlsHeight,nav),value=height===null?'':height+'px';
   if(value&&graph.style.getPropertyValue('--v2-pilot-canvas')!==value)graph.style.setProperty('--v2-pilot-canvas',value);
 }
 function observedFrame(){
   measurePilotViewport();
   const rect=svg.getBoundingClientRect();return {width:Math.max(1,rect.width),height:Math.max(1,rect.height)};
 }
 const rootFor=(m=mode)=>index?.projection(m,opts)?.rootId??'a1-root';
 const viewNode=(id,m=mode)=>m==='steps'?index?.stepNode?.(id)??index?.get(id):index?.get(id);
 const displayed=(e,a,b)=>permit(a)&&permit(b)&&canShowNetworkConnection({...e,source:anchor(a),target:anchor(b)});
 const owned=themeId=>index.ownedSubtopics(themeId,opts).filter(permit);
 const contextualPackage=(id,from)=>mode==='themes'?packageInSubtopic(index,id,from,{...opts,permit,edgeAllowed:displayed}):null;
 const packageChoices=(id,theme)=>mode==='themes'&&theme?owned(theme).map(s=>contextualPackage(id,s.id)).filter(Boolean):[];
 const packageGroups=(id,context)=>mode==='themes'&&groupIndex&&permit(index.get(id))
   ?groupIndex.forPackage(id,{...opts,permit,edgeAllowed:displayed,subtopicId:context?.from.id??null,allowedEntryIds:context?.matchingIds}):null;
 const visualFocus=()=>projection?.pilotView?.group?.id??projection?.stepGroup?.id??projection?.activeGroup?.id??focusId;
 let cachedStepGroups=null,stepGroupsEpoch=-1;
 function stepGroups(){
   if(stepGroupsEpoch!==indexEpoch){
     cachedStepGroups=buildStepGroups(index?.projection('steps',opts),{permit,edgeAllowed:displayed});
     stepGroupsEpoch=indexEpoch;
   }
   return allowed()?cachedStepGroups:null;
 }
 let pilotCache=null,pilotEpoch=-1;
 function semanticPilot(){
   if(!semanticModule||!allowed()||!index)return null;
   if(pilotEpoch!==indexEpoch){
     const grouped=stepGroups();
     const reading=grouped?.byGroup.get(readingPilot);
     const priorRows=index.stepExpansionActive?reading?.rows.filter(r=>!r.node.stepExpansion):null;
     const readingGroup=priorRows?{...reading,rows:priorRows,members:priorRows.map(r=>r.node.id)}:reading;
     const exact=semanticModule.createSemanticPilot({index,readingGroup,permit,edgeAllowed:displayed,allowAdditions:fullPreview});
     pilotCache=fullPreview?semanticModule.expandSemanticBranches(exact,{index,stepGroups:grouped,permit,edgeAllowed:displayed,pilot,stepFamilyTitles:index.stepExpansionActive?index.stepFamilyTitles:null}):exact;
     pilotEpoch=indexEpoch;
   }
   return pilotCache;
 }
 function pilotBranchFor(m,id,stepKey){
   const branches=semanticPilot()?.branches;
   if(!branches)return null;
   const key=fullPreview?semanticModule.semanticBranchKey(m,id,stepKey,rootFor(m),branches):
     m==='steps'&&id===rootFor(m)&&stepKey===readingPilot?'lesen':m==='themes'&&id===meetingPilot?'treffen':null;
   return key?branches.get(key)??null:null;
 }
 function activePilotBranch(){return pilotBranchFor(mode,focusId,stepGroupKey);}
 let familyEpoch=-1,familyMap=new Map(),familyById=new Map();
 function stepFamilies(){
   if(!fullPreview||mode!=='steps')return null;
   if(familyEpoch!==indexEpoch){
     familyMap=new Map();familyById=new Map();
     for(const parent of stepGroups()?.groups??[]){
       const branch=pilotBranchFor('steps',rootFor('steps'),parent.id);
       if(!branch?.groups.length)continue;
       familyMap.set(parent.id,branch);
       for(const node of branch.groups)familyById.set(node.id,{node,parent,branch});
     }
     familyEpoch=indexEpoch;
   }
   return familyMap;
 }
 function stepFamily(n){
   if(!n||!stepFamilies())return null;
   return familyById.get(n.id)??null;
 }

 function semanticProjection(raw){
   const branch=activePilotBranch();
   if(!branch)return null;
   const pilotView=semanticModule.semanticPilotPage(branch,pilotGroupKey,pilotPage);
   const {parent,group,rows,allRows}=pilotView,anchor=group??parent;
   const nodes=[anchor,...rows],nodeIds=new Set(nodes.map(n=>n.id));
   // Links to the synthetic group only facilitate local navigation. Preserve
   // any real source connection visible in this exact subset as evidence.
   const edges=[],evidence=new Map(),seen=new Set();
   for(const n of fullPreview?[parent,...rows]:rows)for(const {node,edges:neighbors} of index.neighbors(n.id,{...opts,mode})){
     if(!fullPreview&&!nodeIds.has(node.id))continue;
     for(const edge of neighbors){
       if(!displayed(edge,n,node))continue;
       if(fullPreview&&(isCrossEdge(edge)||isSequence(edge)))evidence.set(edge.id,edge);
       if(nodeIds.has(n.id)&&nodeIds.has(node.id)&&!seen.has(edge.id)){
         seen.add(edge.id);edges.push(edge);
       }
     }
   }
   return {mode,rootId:raw.rootId,local:true,themeFocus:false,nodes,edges,pilotView,pilotRows:rows,pilotAllRows:allRows,
     ...(fullPreview?{stepEvidence:[...evidence.values()]}:{}),
     stepGroup:mode==='steps'?parent:null,stepOverview:false,stepGroups:mode==='steps'?stepGroups():null,
     groups:[],activeGroup:null,groupedEntries:new Set(),navLinks:rows.map(n=>({a:anchor.id,b:n.id})),
     available:nodes,byId:new Map(nodes.map(n=>[n.id,n])),nextIds:new Set(),nextEdgeIds:new Set(),nextTotal:0,packageOptions:[]};
 }
 function setPilotPage(page,fromList=false){
   const branch=activePilotBranch();
   if(!allowed()||!branch||!fullPreview&&!pilotGroupKey)return;
   const selected=semanticModule.semanticPilotPage(branch,pilotGroupKey,page);
   if(page!==selected.page||page===pilotPage)return;
   nextFrame();stopFocusMotion();pilotPage=page;wholeBranch=false;camera=null;clearEdge();
   update({reset:true});save();
   const selectedStatus=fromList?list.querySelector('[data-pilot-list-page]'):detail.querySelector('[data-pilot-page-status]');
   selectedStatus?.focus({preventScroll:true});
 }
 function revealPilotMember(id){
   if(!allowed()||!projection?.pilotRows?.some(n=>n.id===id&&n.pilotId))return false;
   if(!drawn.get(id)?.g){wholeBranch=true;camera=initialFit();paintPilotNow();save();}
   if(fullPreview&&(!geometry?.pilotGrid||!drawn.get(id)?.g)){
     listSelection=id;openBranchList(pilotHint.querySelector('button')??listToggle);return true;
   }
   const target=drawn.get(id)?.g??detail.querySelector('h2');
   target?.scrollIntoView({block:'nearest',inline:'nearest'});target?.focus({preventScroll:true});
   return true;
 }
 async function showPilotResult(annotation){
   if(!annotation||!allowed())return false;
   const key=annotation.pilotKey;
   const branch=semanticPilot()?.branches.get(key);
   const targetMode=branch?.mode??(key==='lesen'?'steps':key==='treffen'?'themes':null);
   if(!branch||targetMode!==mode)return false;
   const grouped=annotation.pilotGroupKey==null?null:branch.byKey.get(annotation.pilotGroupKey);
   if(annotation.pilotGroupKey!=null&&!grouped)return false;
   const position=(grouped?.rows??branch.direct??[]).findIndex(n=>n.id===annotation.id);
   if(position<0)return false;
   if(activePilotBranch()?.key!==key){
     if(targetMode==='steps'&&!projection?.stepOverview)reset();
     await focusNode(branch.parent.id);
   }
   if(!allowed()||activePilotBranch()?.key!==key)return false;
   if(grouped&&pilotGroupKey!==grouped.group.key)await focusNode(grouped.group.id);
   if(!allowed()||activePilotBranch()?.key!==key||pilotGroupKey!==(grouped?.group.key??null))return false;
   const page=Math.floor(position/semanticModule.semanticPilotPage(branch,grouped?.group.key).size);
   if(page!==pilotPage)setPilotPage(page);
   return revealPilotMember(annotation.id);
 }
 function stepProjection(raw){
   const grouped=stepGroups();if(!grouped)return null;
   const stepGroup=grouped.byGroup.get(stepGroupKey)??null;
   const nodes=stepGroup?[stepGroup,...stepGroup.rows.map(r=>r.node)]:
     [...grouped.interfaceNodes,...grouped.groups,...grouped.groups.flatMap(g=>g.rows.map(r=>r.node))];
   const nextIds=new Set(stepGroup?[]:grouped.memberGroup.keys());
   const edges=stepGroup?stepGroup.internal:fullPreview?fullStepPairBundles(grouped.bundles):grouped.bundles;
   return {mode,local:Boolean(stepGroup),rootId:raw.rootId,nodes,edges,stepGroup,stepOverview:!stepGroup,stepGroups:grouped,
     stepEvidence:stepGroup?stepGroup.internal:grouped.exact,groups:[],activeGroup:null,groupedEntries:new Set(),
     navLinks:stepGroup?stepGroup.members.map(id=>({a:stepGroup.id,b:id})):[],available:stepGroup?nodes:raw.nodes.filter(permit),
     byId:new Map(nodes.map(n=>[n.id,n])),nextIds,nextEdgeIds:new Set(),nextTotal:0,packageOptions:[]};
 }

 const sceneNode=id=>projection?.byId.get(id)??(stepFamilies()?familyById.get(id)?.node:null)??viewNode(id);
 function getProjection(){
   const root=rootFor(),local=focusId!==root;
   const raw=index?.projection(mode,local?{...opts,focusId}:opts);
   if(!raw||!allowed())return null;
   const semantic=semanticProjection(raw);if(semantic)return semantic;
   if(mode==='steps'&&!local)return stepProjection(raw);
   let available=raw.nodes.filter(permit);
   const themeFocus=local&&mode==='themes'&&viewNode(focusId)?.kind==='theme';
   const packageView=contextualPackage(focusId,packageSubtopicId);
   const containerGroups=local&&mode==='themes'&&viewNode(focusId)?.kind==='package'?packageGroups(focusId,packageView):null;
   const activeGroup=containerGroups?.groups.find(g=>g.key===groupKey)??null;
   const directCross=new Set(raw.edges.flatMap(e=>{
     if(!isCrossEdge(e)||!displayed(e,viewNode(e.a),viewNode(e.b)))return [];
     return e.a===focusId?[e.b]:e.b===focusId?[e.a]:[];
   }));
   if(packageView){
     // Keep the verified curricular subset, but a real connection incident
     // to the focused package is not an unrelated sibling or containment.
     const ids=new Set([focusId,packageView.from.id,...packageView.matchingIds,...directCross]);
     available=available.filter(n=>ids.has(n.id));
   }else if(themeFocus){
     const ids=new Set([focusId,root,...owned(focusId).map(n=>n.id),...directCross]);
     available=available.filter(n=>ids.has(n.id));
   }else if(local&&mode==='themes'&&level===3){
     // Genuine direct teaching crosslinks are not taxonomy children.
     available=available.filter(n=>n.kind!=='entry'||directCross.has(n.id));
   }
   if(activeGroup){
     const members=new Set(activeGroup.members);
     available=available.filter(n=>n.id===focusId||members.has(n.id));
   }
   let nodes=available;
   const currentIds=new Set(nodes.map(n=>n.id));
   const edges=raw.edges.filter(e=>currentIds.has(e.a)&&currentIds.has(e.b)&&displayed(e,viewNode(e.a),viewNode(e.b)));
   const next=!local?{total:0,nodes:[],edges:[]}:(mode==='themes'?nextThemeLayer:nextStepLayer)(index,level,focusId,nodes,{...opts,permit,edgeAllowed:displayed});
   const nextIds=new Set(next.nodes.map(n=>n.id)),nextEdgeIds=new Set(next.edges.map(e=>e.id));
   // A group is a navigation context, not a canonical node. Its links never
   // enter the course index, connection list or source edge set. Members stay
   // individually canonical and available (including a direct pinch).
   const groups=activeGroup?[activeGroup]:containerGroups?.groups.filter(g=>g.members.some(id=>currentIds.has(id)))??[];
   const groupedEntries=new Set();
   const navLinks=[];
   for(const g of groups){
     if(!permit(g))continue;
     navLinks.push({a:focusId,b:g.id});
     for(const id of g.members)if(currentIds.has(id)){
       navLinks.push({a:g.id,b:id});
       if(!activeGroup)groupedEntries.add(id);
     }
   }
   nodes=[...nodes,...groups.filter(permit),...next.nodes];
   return {mode,local,themeFocus,packageView,packageOptions:packageChoices(focusId,packageThemeId),rootId:root,nodes,edges:[...edges,...next.edges],
     groups,activeGroup,groupedEntries,navLinks,available,byId:new Map(nodes.map(n=>[n.id,n])),nextIds,nextEdgeIds,nextTotal:next.total};
 }
 const stepsOverview=()=>mode==='steps'&&level===1&&!stepGroupKey;
 const themeOverview=()=>mode==='themes'&&level===1;
 const frameLayoutVersion=()=>activePilotBranch()?layoutVersion+(fullPreview?'-pv2f':'-pv2'):stepsOverview()?layoutVersion+'-stepgroups':
   mode==='themes'?layoutVersion+'-theme-v6-complete-fit':layoutVersion+'-step-complete-fit';
 function setGeometry(){
   const size=[Math.round(frame.width),Math.round(frame.height),document.fonts?.status??''];
   const groupsReady=mode==='themes'&&isPackageId(focusId)&&groupIndex?.valid===true;
   const key=JSON.stringify([indexEpoch,mode,focusId,packageSubtopicId,packageThemeId,groupKey,stepGroupKey,pilotGroupKey,pilotPage,groupsReady,frameLayoutVersion(),size]);
   if(geometry?.key===key)return;
   projection=getProjection();
   if(!projection){geometry=null;return;}
   if(projection.stepOverview){
     geometry={key,...layoutStepGroups(projection.stepGroups,frame,{tracks:fullPreview})};return;
   }
   const parentIdsByChild=new Map();
   const parent=({a,b})=>{if(!parentIdsByChild.has(b))parentIdsByChild.set(b,new Set());parentIdsByChild.get(b).add(a);};
   for(const edge of projection.edges)if(hierarchyKinds.has(edge.kind))parent(edge);
   for(const link of projection.navLinks)parent(link);
   const layoutEdges=projection.edges.map(e=>({...e,kind:e.kind.replace(/^graph-/,''),confirmed:projection.nextEdgeIds.has(e.id)||!/^v4-(view-access-only|context-access-verified-subset)$/.test(e.status??'')}));
   // Synthetic links affect layout only. The source projection remains exact.
   const viewParents=projection.navLinks.map(({a,b})=>({a,b,kind:'v5-view-navigation',confirmed:true}));
   const labelBoxes=new Map(projection.nodes.map(n=>[n.id,labelVariants(n)[0]??{w:0,h:0}]));
   const familyRows=fullPreview&&mode==='steps'&&projection.pilotView?.group;
   const grid=interaction.compare&&projection.pilotRows?.length?
     (familyRows?familyTargetGrid(projection.pilotRows,projection.byId.get(visualFocus()),frame,pilotLabel,projection.edges):
       pilotTargetGrid(projection.pilotRows,projection.byId.get(visualFocus()),frame,pilotLabel)):null;
   if(grid){geometry={key,groupsReady,pilotGrid:grid,positions:grid.positions,bounds:grid.bounds,completeCamera:grid.camera};return;}
   geometry={key,groupsReady,...layoutV5Graph({...projection,edges:[...layoutEdges,...viewParents],parentIdsByChild,
     frame,labelBoxes,completeFit:projection.local,level,focusId:visualFocus(),local:projection.local,nextEdgeIds:projection.nextEdgeIds,
     previewIds:new Set([...projection.nextIds,...projection.groupedEntries])})};
   if(themeOverview()){
     geometry.overviewPockets=new Map();
     geometry.positions=reserveThemeOverviewLabels(geometry,projection.nodes,frame,labelVariants,geometry.overviewPockets);
   }
   if(projection.local){
     const center=geometry.positions.get(visualFocus());
     geometry.completeCamera=completeBranchFit(geometry.positions,center,frame);
   }
 }
 const cacheMetrics=document.createElement('canvas').getContext('2d'), textWidths=new Map();
 function labelWidth(s,zh=false){
   if(!cacheMetrics)return [...s].length*(zh?11:7);
   const compact=matchMedia('(max-width:420px)').matches;
   const root=interaction.compare&&projection?.pilotRows?parseFloat(getComputedStyle(document.documentElement).fontSize)||16:null;
   const size=root?(zh?13:15)*root/16:(zh?(compact?11:12):(compact?12:13));
   const font=(zh?'500 ':'600 ')+size+'px system-ui';
   const key=font+':'+(document.fonts?.status??'')+':'+s;
   if(!textWidths.has(key)){
     if(textWidths.size>6000)textWidths.clear();
     cacheMetrics.font=font;textWidths.set(key,cacheMetrics.measureText(s).width);
   }
   return textWidths.get(key);
 }
 function fitted(s,max,zh){
   if(labelWidth(s,zh)<=max)return s;
   let t='';for(const c of s){if(labelWidth(t+c+'…',zh)>max)break;t+=c;}return t+'…';
 }
 function wrapTitle(text,max,zh){
   if(!text)return [];
   if(labelWidth(text,zh)<=max)return [text];
   const parts=zh?[...text]:text.split(/\s+/), separator=zh?'':' ';
   const lines=[];let line='';
   for(const part of parts){
     if(labelWidth(part,zh)>max)return null;
     const next=line?line+separator+part:part;
     if(labelWidth(next,zh)>max){lines.push(line);line=part;}else line=next;
   }
   if(line)lines.push(line);
   return lines.length<=3?lines:null;
 }
 function pilotLabel(n,width){
   const [de,zh]=visibleTitle(n),d=wrapTitle(de,width-6,false),z=wrapTitle(zh,width-6,true);
   if(!d?.length||!z?.length)return null;
   const lines=[...d.map(text=>({text,zh:false})),...z.map(text=>({text,zh:true}))];
   const root=parseFloat(getComputedStyle(document.documentElement).fontSize)||16;
   const lineHeight=Math.ceil(root*1.125);
   return {lines,w:Math.ceil(Math.max(...lines.map(line=>labelWidth(line.text,line.zh))))+6,h:lines.length*lineHeight,lineHeight};
 }
 function labelVariants(n,{reading=false}={}){
   const [de,zh='']=visibleTitle(n),selected=n.id===visualFocus();
   const cap=Math.min(frame.width*(selected ? .37 : .28),144);
   const variants=[];
   const add=(d,z)=>{
     if(!d||!z)return;
     const lines=[...d.map(text=>({text,zh:false})),...z.map(text=>({text,zh:true}))].filter(line=>line.text);
     if(!lines.length)return;
     const w=Math.ceil(Math.max(...lines.map(line=>labelWidth(line.text,line.zh))))+4,h=lines.length*15;
     if(!variants.some(previous=>JSON.stringify(previous.lines)===JSON.stringify(lines)))variants.push({w,h,lines});
   };
   // On a small branch or closer reading zoom, prefer the actual two-language
   // title. A shorter form remains optional for a crowded edge of the screen.
   if((mode==='themes'||projection.stepGroup)&&projection.local&&(reading||projection.nodes.length<=8)){
     for(const ratio of [selected ? .68 : .56,selected ? .53 : .42]){
       const width=Math.min(frame.width*ratio,280);
       add(wrapTitle(de,width,false),wrapTitle(zh,width,true));
     }
   }
   for(const width of [cap,Math.max(42,cap*.70),...(themeOverview()&&n.kind==='theme'?[36]:[])])add([fitted(de,width,false)],[fitted(zh,width,true)]);
   return variants;
 }
 function labelAt(n,p,rects,allDots,{reading=false,clip=null,width=null}={}){
   let candidates;
   if(width){
     const parts=visibleTitle(n).map((text,i)=>wrapTitle(text,width-4,i===1));
     const wrapped=parts.every(Boolean)&&parts.flatMap((lines,i)=>lines.map(text=>({text,zh:i===1})));
     candidates=[
       ...(wrapped&&wrapped.length<=3?[{w:width,h:wrapped.length*15,lines:wrapped}]:[]),
       {w:width,h:30,lines:visibleTitle(n).map((text,i)=>({text:fitted(text,width-4,i===1),zh:i===1}))},
     ];
   }else candidates=labelVariants(n,{reading});
   for(const {w,h,lines} of candidates){
     const best=chooseAboveLabelBox(p,w,h,frame,rects,allDots,{radius:p.r});
     if(!best||clip&&!stepBoxInClip(best,clip))continue;
     rects.push(best);return {...best,lines};
   }
   return null;
 }
 function replaceAttrs(el,attrs){
   for(const name of el.getAttributeNames())if(!Object.hasOwn(attrs,name))el.removeAttribute(name);
   for(const [name,value] of Object.entries(attrs))if(el.getAttribute(name)!==String(value))el.setAttribute(name,String(value));
 }
 // Key visible elements, not the whole world. Unchanged visible marks keep
 // their DOM identity and keyboard focus through requestAnimationFrame.
 function syncSvg(layer,cache,rows,create,update){
   const wanted=new Set(rows.map(r=>r.id));
   for(const [id,item] of cache)if(!wanted.has(id)){item.el.remove();cache.delete(id);}
   let cursor=layer.firstElementChild;
   for(const row of rows){
     let item=cache.get(row.id);
     if(!item){item=create();cache.set(row.id,item);}
     update(item,row);
     if(item.el!==cursor)layer.insertBefore(item.el,cursor);
     cursor=item.el.nextElementSibling;
   }
 }
 function paintBranchTools(allDots,field){
   const adaptive=Boolean(geometry.density?.adaptive);
   branchTools.hidden=!projection.local&&!field;
   graph.dataset.v5Adaptive=String(adaptive);
   graph.dataset.v5SceneNodes=String(projection.nodes.length-projection.groups.length);
   graph.dataset.v5SceneGroups=String(projection.groups.length);
   graph.dataset.v4DirectCount=String(projection.stepGroup?.members.length??projection.available.length-1);
   graph.dataset.v5SceneEdges=String(projection.edges.length);
   if(field){
     dualText(branchFit,['Feldanfang','区域起点']);
     branchFit.setAttribute('aria-pressed',String(stepField.panY===0&&stepField.panX===.5));
     const outside=[...field.positions].filter(([id,p])=>!inStepClip(p,field.clip,field.groupIds.includes(id)?16:field.familyIds.includes(id)?12:9)).length;
     dualText(branchHint,outside?[outside+' Knoten außerhalb des Kastens; mit Pfeilen verschieben.',''+outside+' 个节点在框外，用方向键移动。']:['Kasteninhalt vollständig sichtbar.','框内内容完整可见。']);
     const directions=stepFieldPanDirections(stepField,field);
     for(const [key,b] of Object.entries(panButtons)){
       if(!directions[key]&&document.activeElement===b)branchFit.focus({preventScroll:true});
       b.hidden=!directions[key];
     }
     return;
   }
   if(!projection.local)return;
   const scrollable=Boolean(geometry.pilotGrid?.scrollable);
   dualText(branchFit,branchFitCopy(interaction.compare,scrollable));
   const fit=initialFit();
   branchFit.setAttribute('aria-pressed',String(scrollable?Math.abs(camera.x-fit.x)<1e-6&&Math.abs(camera.y-fit.y)<1e-6&&Math.abs(camera.z-fit.z)<1e-6:wholeBranch));
   const misses=allDots.filter(p=>!inFrame(p,frame));
   const canonical=misses.filter(p=>p.n.kind!=='group').length;
   const message=canonical?[canonical+' Knoten außerhalb des Ausschnitts ·',canonical+' 个节点在视野外']:
     ['Gesamter Ast ·','整个分支'];
   dualText(branchHint,message);
   for(const [key,check] of [['left',p=>p.x<0],['right',p=>p.x>frame.width],['up',p=>p.y<0],['down',p=>p.y>frame.height]]){
     const hide=!misses.some(check);
     if(hide&&document.activeElement===panButtons[key])branchFit.focus({preventScroll:true});
     panButtons[key].hidden=hide;
   }
 }
 function nearStepGroup(point){
   if(!projection?.stepOverview||!point)return null;
   const nearest=projection.stepGroups.groups.flatMap(g=>{
     const p=toScreen(geometry.positions.get(g.id),camera,frame);
     return inFrame(p,frame,20)?[{id:g.id,d:dist(p,point)}]:[];
   }).sort((a,b)=>a.d-b.d||a.id.localeCompare(b.id))[0];
   return nearest?.d<=Math.max(72,Math.min(frame.width,frame.height)*.34)?nearest.id:null;
 }
 function laneEdgeOffset(edge,a,b){
   const d=Math.hypot(b.x-a.x,b.y-a.y)||1;
   const n=edge.kind==='graph-sequence'?1:edge.kind==='graph-relation'?3:5;
   return {x:(a.y-b.y)*n/d,y:(b.x-a.x)*n/d};
 }
 const trackTask=n=>n&&['skill','entry'].includes(n.kind)?canonicalTaskId(n.progressId??n.id):null;
 function tracksLane(n){
   if(isStepGroup(n))return n.lane.id;
   const family=stepFamily(n);if(family)return family.parent.lane.id;
   const grouped=projection?.stepGroups??stepGroups();
   return grouped?.byGroup.get(grouped.memberGroup.get(n.id))?.lane.id??null;
 }
 function taskStatus(id){
   if(trackUnavailable)return 'unknown';
   if(!trackTasks.has(id))trackTasks.set(id,trackTaskState(trackRecords,id,trackRecordTime));
   return trackTasks.get(id);
 }
 function groupStatus(n){
   if(!trackSummaries.has(n))trackSummaries.set(n,trackGroupSummary(trackRecords,n.targets??n.members,trackRecordTime));
   return trackUnavailable?{...trackSummaries.get(n),learned:'?',state:'unknown'}:trackSummaries.get(n);
 }
 const trackNodeState=n=>isStepGroup(n)||stepFamily(n)?groupStatus(n).state:taskStatus(trackTask(n));
 const isRecommended=n=>Boolean(recommendedTarget&&((isStepGroup(n)||stepFamily(n))?(n.targets??n.members.map(canonicalTaskId)).includes(recommendedTarget):trackTask(n)===recommendedTarget));
 function paintSpurs(layer,{stepMap,field,lens,bands}){
   layer.replaceChildren();
   if(!fullPreview||!stepMap||!bands.length||field)return;
   const first=bands[0].rect,last=bands.at(-1).rect;
   const a=first.y+20,b=last.y+last.h-5;
   if(b<=a)return;
   const worldY=y=>camera.y+(y-frame.height/2)/camera.z;
   for(const [i,lane] of STEP_LANES.entries()){
     const world=y=>({x:geometry.columns[i],y:worldY(y)});
     const point=y=>toScreen(lens?lens.forward(world(y),camera.z):world(y),camera,frame);
     const from=point(a),to=point(b);
     if(!intersectsFrame(from,to,frame))continue;
     const attr={x1:from.x,y1:a,x2:to.x,y2:b};
     sv(layer,'line',{...attr,class:'v4-step-track-hit','data-step-track-rail':lane.id});
     sv(layer,'line',{...attr,class:'v4-step-track-line','data-step-track-line':lane.id,'data-active':selectedTrack===lane.id});
     // Signal the status of a band segment, not a prerequisite between bands.
     for(const band of bands){
       const group=projection.stepGroups.byGroup.get('sgrp:'+band.stage+':'+lane.id);
       const state=group?groupStatus(group).state:'fresh';
       if(state==='fresh'||state==='unknown')continue;
       const begin=Math.max(a,band.rect.y+18),end=Math.min(b,band.rect.y+band.rect.h-4);
       if(end<=begin)continue;
       sv(layer,'line',{x1:point(begin).x,y1:begin,x2:point(end).x,y2:end,
         class:'v4-step-track-progress','data-step-track-state':state,'data-step-track-dim':Boolean(selectedTrack&&selectedTrack!==lane.id)});
     }
   }
 }
 function trackOverviewLabel(n,p,bands,rects,dots){
   const band=bands.find(x=>x.stage===n.stage)?.rect;
   if(!band)return null;
   const pitch=(geometry.columns[1]-geometry.columns[0])*camera.z;
   const width=Math.min(170,pitch-4,2*Math.min(p.x-3,frame.width-p.x-3));
   if(width<27)return null;
   const copy=trackCaptionChoice(n.lane,width,labelWidth);
   const height=22,x=p.x-width/2,y=p.y-p.r-height-4;
   if(y<band.y+17||y+height>band.y+band.h+1||y<0||y+height>frame.height||dots.some(q=>q!==p&&!q.ghost&&
       q.x+q.r>=x&&q.x-q.r<=x+width&&q.y+q.r>=y&&q.y-q.r<=y+height))return null;
   const box={x,y,w:width,h:height,textX:p.x,lines:copy.map((text,i)=>({text,zh:i===1})),lineHeight:11,track:true};
   rects.push(box);return box;
 }
 function paintSvg(){
   if(!allowed()||!geometry||!projection||!camera)return;
   const active=document.activeElement?.closest?.('[data-network-node]')?.dataset.networkNode;
   const box='0 0 '+frame.width+' '+frame.height;
   if(svg.getAttribute('viewBox')!==box)svg.setAttribute('viewBox',box);
   if(!svgLayers?.stage.isConnected){
     svg.replaceChildren();
     if(fullPreview){
       const defs=sv(svg,'defs');
       const marker=sv(defs,'marker',{id:'step-order-arrow',viewBox:'0 0 10 10',markerWidth:7,markerHeight:7,markerUnits:'userSpaceOnUse',refX:9,refY:5,orient:'auto-start-reverse'});
       sv(marker,'path',{d:'M0 0L10 5 0 10Z',fill:'context-stroke'});
     }
     svgLayers={stage:sv(svg,'g',{'aria-hidden':'true'}),spurs:sv(svg,'g',{'aria-hidden':'true'}),lines:sv(svg,'g'),dots:sv(svg,'g'),edgeCache:new Map(),nodeCache:new Map()};
   }
   const {stage:svgStage,spurs,lines,dots,edgeCache,nodeCache}=svgLayers;
   if(svgStage.firstChild)svgStage.replaceChildren();
   drawn=new Map();
   const lens=activeGraphLens(), visual=visualFocus(), adaptive=Boolean(geometry.density?.adaptive);
   const stepMap=stepsOverview(), field=stepFieldScene(), zoomPreview=previewReady(), labelRects=[];
   const tracks=fullPreview&&mode==='steps',bands=stepMap?(field?.bands??stepOverviewBands(geometry,camera,frame,lens)):[];
   if(tracks&&selectedTrack)graph.dataset.stepTrackFocus=selectedTrack;else delete graph.dataset.stepTrackFocus;
   if(field){graph.dataset.stepField=String(stepField.stage);graph.dataset.stepFieldZoom=String(stepField.z);
     if(stepField.familyId){graph.dataset.stepFieldFamily=stepField.familyId;graph.dataset.stepFieldFamilyZoom=String(stepField.familyZ);}else{delete graph.dataset.stepFieldFamily;delete graph.dataset.stepFieldFamilyZoom;}}
   else{delete graph.dataset.stepField;delete graph.dataset.stepFieldZoom;delete graph.dataset.stepFieldFamily;delete graph.dataset.stepFieldFamilyZoom;}
   if(fullPreview)mapBack.disabled=!field&&!projection.local&&!stack.length;
   const middle={x:frame.width/2,y:frame.height/2};
   const trackedGroup=stepMap&&focusMotion?.returning?projection.stepGroups.memberGroup.get(focusMotion.trackId):null;
   const previewGroup=trackedGroup??(stepMap&&zoomPreview?(stepPreviewKey??nearStepGroup(stepPreviewAnchor??middle)):null);
   const previewEdges=field?field.groupIds.flatMap(id=>projection.stepGroups.byGroup.get(id)?.internal??[]):
     previewGroup?projection.stepGroups.byGroup.get(previewGroup)?.internal??[]:[];
   const fieldFamilies=field?.familyIds.map(id=>familyById.get(id)?.node).filter(Boolean)??[];
   const allDots=[...projection.nodes,...fieldFamilies].flatMap(n=>{
     if(!field&&stepMap&&projection.nextIds.has(n.id)&&projection.stepGroups.memberGroup.get(n.id)!==previewGroup)return [];
     const world=geometry.positions.get(n.id)??(field?field.positions.get(n.id):null);if(!world)return [];
     const fieldNode=Boolean(field&&n.kind!=='root'&&n.kind!=='navigation');
     const p=field?(fieldNode?field.positions.get(n.id):world):
       toScreen(lens?lens.forward(world,camera.z):world,camera,frame);
     if(!p||fieldNode&&!inStepClip(p,field.clip,isStepGroup(n)?16:stepFamily(n)?12:9))return [];
     const tilt=lens?.marker&&n.stage?lens.marker(world.y,camera.z):1;
     const ghost=projection.nextIds.has(n.id)||projection.groupedEntries.has(n.id)||!projection.local&&!stepMap&&n.kind!=='root'&&n.kind!=='theme';
     const base=stepMap&&isStepGroup(n)?15:field&&stepFamily(n)?9:stepMap&&n.kind==='navigation'?9:n.id===visual?8:ghost?3.5:6;
     const r=(n.id===focusMotion?.trackId?focusMotion.radius+(base-focusMotion.radius)*focusMotion.progress:base)*tilt;
     return Number.isFinite(p.x)&&Number.isFinite(p.y)?[{...p,n,r,ghost}]:[];
   });
   if(stepMap&&!tracks&&!field&&camera.z<=1.18)for(const [i,caption] of laneCaptions.entries()){
     const point=toScreen({x:geometry.columns[i],y:geometry.columnY},camera,frame);
     if(!inFrame(point,frame))continue;
     const label=sv(svgStage,'text',{x:point.x,y:point.y,class:'step-lane-caption','text-anchor':'middle','data-step-lane-head':STEP_LANES[i].id});
     label.textContent=caption[0];sv(label,'tspan',{x:point.x,dy:12,lang:'zh-Hans'}).textContent=caption[1];
   }
   for(const {stage,rect,header,polygon} of bands){
     const style='--v4-stage-color:'+stagePalette[stage-1];
     const bandAttrs={class:'v4-stage',style,'data-v4-stage-band':stage,'data-band-y':rect.y,'data-band-height':rect.h,
       ...(field?{'data-step-field-role':stage===stepField.stage?'expanded':'orientation'}:{})};
     if(polygon)sv(svgStage,'polygon',{...bandAttrs,points:polygon.map(p=>p.join(',')).join(' '),'stroke-linejoin':'round'});
     else sv(svgStage,'rect',{...bandAttrs,x:rect.x,y:rect.y,width:rect.w,height:rect.h,rx:6});
     if(!header)continue;
     const [de,zh]=stages[stage-1],text=sv(svgStage,'text',{x:header.x,y:header.y+11,class:'v4-stage-label',style,'data-v4-stage-header':stage});
     text.textContent=stage+' '+de+' · ';
     sv(text,'tspan',{lang:'zh-Hans'}).textContent=zh;
     const copy=stage+' '+de+' · '+zh;
     if(cacheMetrics)cacheMetrics.font='600 11px system-ui';
     const w=Math.ceil(cacheMetrics?.measureText(copy).width??copy.length*7)+5;
     labelRects.push({...header,x:header.x-1,w:Math.min(header.w,w)});
   }
   if(field)for(const [id,rect] of field.boxes){
     // Clip pocket frames to their own band, even during local pan.
     const x=Math.max(rect.x,field.clip.x),y=Math.max(rect.y,field.clip.y),
       w=Math.min(rect.x+rect.w,field.clip.x+field.clip.w)-x,
       h=Math.min(rect.y+rect.h,field.clip.y+field.clip.h)-y;
     if(w>0&&h>0)sv(svgStage,'rect',{x,y,width:w,height:h,rx:6,class:'step-family-pocket','data-step-family-pocket':id,'data-family-expanded':String(stepField.familyId===id)});
   }
   paintSpurs(spurs,{stepMap,field,lens,bands});
   paintBranchTools(allDots,field);
   const where=new Map(allDots.map(p=>[p.n.id,p]));
   const visible=allDots.filter(p=>inFrame(p,frame,20));
   const onscreen=new Set(visible.filter(p=>!adaptive||inFrame(p,frame)).map(p=>p.n.id));
   const nearby=adaptive&&!wholeBranch?visible.filter(p=>!p.ghost&&p.n.id!==visual&&p.n.id!==focusId)
     .sort((a,b)=>dist(a,middle)-dist(b,middle)||a.n.id.localeCompare(b.n.id))[0]?.n.id:null;
   // Shared context behind membership; late emphasis does not mutate edge IDs.
   const edgeLayer=e=>e.kind===SHARED_CONTEXT?0:1;
   const edgeRows=[];
   let visibleSequence=false,visibleCross=false;
   for(const original of [...projection.edges,...previewEdges].sort((a,b)=>edgeLayer(a)-edgeLayer(b))){
     const edge=visibleBundle(original,cross.checked);
     if(!edge)continue;
     const a=where.get(edge.a),b=where.get(edge.b),isCross=isCrossEdge(edge);
     if(!a||!b||fullPreview&&edge.localOnly&&!projection.local||(cross.checked&&!isCross))continue;
     const emphasize=hotEdge?.id===edge.id||sequence.checked&&isSequence(edge);
     const highlighted=stepMap&&(edge.a===(stepHover??previewGroup)||edge.b===(stepHover??previewGroup));
     if(stepMap&&!intersectsFrame(a,b,frame))continue;
     const next=projection.nextEdgeIds.has(edge.id)||projection.groupedEntries.has(edge.b)||stepMap&&!edge.originals;
     const activeEdge=emphasize||(!wholeBranch&&(edge.a===visual||edge.b===visual||edge.a===nearby||edge.b===nearby));
     if(adaptive){
       if(!intersectsFrame(a,b,frame))continue;
       // Show distant overview dots without up to a hundred competing spokes.
       // Attention follows the viewport, not a newly selected branch.
       if(!emphasize&&!cross.checked&&!wholeBranch&&next&&!activeEdge&&(!zoomPreview||!onscreen.has(edge.a)||!onscreen.has(edge.b)))continue;
     }
     if(intersectsFrame(a,b,frame)){
       if(sequence.checked&&isSequence(edge))visibleSequence=true;
       if(isCross)visibleCross=true;
     }
     const shift=edge.originals?laneEdgeOffset(edge,a,b):{x:0,y:0};
     const trackEdge=tracks&&(isStepGroup(a.n)||trackTask(a.n)||stepFamily(a.n))&&(isStepGroup(b.n)||trackTask(b.n)||stepFamily(b.n));
     const faded=trackEdge&&selectedTrack&&![tracksLane(a.n),tracksLane(b.n)].includes(selectedTrack);
     const dash=trackEdge&&edge.originals?edge.originals.every(isCrossEdge):isCross;
     const arrow=trackEdge?trackDirection(edge):null;
     let x1=a.x+shift.x,y1=a.y+shift.y,x2=b.x+shift.x,y2=b.y+shift.y;
     const d=Math.hypot(x2-x1,y2-y1),endpoint=arrow==='start'?a:b,marker=arrow&&d>a.r+b.r+15;
     if(marker){
       const pad=(endpoint.r+3)/d,dx=(x2-x1)*pad,dy=(y2-y1)*pad;
       if(arrow==='end'){x2-=dx;y2-=dy;}else{x1+=dx;y1+=dy;}
     }
     edgeRows.push({id:edge.id,attrs:{x1,y1,x2,y2,'data-edge-id':edge.id,'data-edge-kind':edge.kind,
       ...(edge.originals?{'data-step-bundle-count':edge.originals.length}:{}),
       ...(trackEdge?{'data-step-edge-state':trackRelationState(edge,edge,id=>trackNodeState(where.get(id)?.n??index.get(id))),
         'data-step-edge-focus':emphasize||highlighted||Boolean(selectedTrack&&!faded)?'focus':faded?'dim':'idle'}:{}),
       ...(marker?{['marker-'+arrow]:'url(#step-order-arrow)'}:{}),
       class:'v4-edge'+(dash?' is-cross':'')+(next?' v4-next-edge':'')+(edge.originals?' step-bundle'+(highlighted?' step-bundle-active':''):'')+
         (edge.kind===SHARED_CONTEXT&&!projection.local&&!cross.checked?' v4-context-overview':'')+
         (emphasize?' v4-hot-edge':adaptive?(activeEdge&&!next?' v5-edge-active':!activeEdge?' v5-edge-muted':''):'')}});
   }
   if(!cross.checked)for(const {a:from,b:to} of projection.navLinks){
     const a=where.get(from),b=where.get(to);
     if(!a||!b||!intersectsFrame(a,b,frame))continue;
     if(!projection.activeGroup&&projection.groupedEntries.has(to)&&!zoomPreview&&from!==nearby)continue;
     edgeRows.push({id:JSON.stringify(['view',from,to]),attrs:{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:'v5-view-link','aria-hidden':'true'}});
   }
   syncSvg(lines,edgeCache,edgeRows,()=>({el:document.createElementNS(ns,'line')}),(item,row)=>replaceAttrs(item.el,row.attrs));
   if(sequence.checked)dualText(sequenceStatus,visibleSequence?
     ['Lernreihenfolge hervorgehoben ·','已突出学习顺序']:
     ['Keine sichtbare Lernreihenfolge in dieser Ansicht ·','当前视图中没有可见的学习顺序']);
   else if(sequenceStatus.firstChild)sequenceStatus.replaceChildren();
   const filterActive=interaction.compare&&cross.checked;
   const filterMode=filterActive?(visibleCross?'cross':'empty'):'all';
   filterNote.hidden=!filterActive;
   if(filterNote.dataset.v2LineFilter!==filterMode){
     filterNote.dataset.v2LineFilter=filterMode;
     if(filterActive)dualText(filterStatus,visibleCross?
       ['Filter: Nur Querlinien','筛选：只显示跨分支连线']:
       ['Filter: Nur Querlinien. Keine Querlinie in diesem Bereich.','筛选：只显示跨分支连线。此区域没有交叉连线。']);
     else filterStatus.replaceChildren();
   }
   if(filterActive&&!visibleCross)filterNote.dataset.v2NoCross=focusId;else delete filterNote.dataset.v2NoCross;
   if(interaction.compare){
     const buttons=opticalZoomState(camera,initialFit());
     zoomOutButton.disabled=!field&&!buttons.canOut;zoomInButton.disabled=field?!canGrowStepField(stepField):!buttons.canIn;
   }
   pilotHint.hidden=!interaction.compare||!projection.pilotRows?.length||Boolean(geometry.pilotGrid&&!geometry.pilotGrid.scrollable);
   const snapshot=tracks&&trackLegacySnapshot?trackLegacySnapshot:progressSnapshot();
   const themeOrder=new Map(overview.nodes.filter(n=>n.kind==='theme').sort((a,b)=>(a.order??0)-(b.order??0)||a.id.localeCompare(b.id)).map((n,i)=>[n.id,themePalette[i%themePalette.length]]));
   const color=n=>{
     if(n.kind==='root')return '#e1f5ff';
     if(stepFamily(n))return stagePalette[stepFamily(n).parent.stage-1];
     if(n.kind==='group')return '#e5bdff';
     if(mode==='steps'&&stagePalette[n.stage-1])return stagePalette[n.stage-1];
     const ids=n.kind==='theme'?[n.id]:n.themeIds??[];
     return ids.length===1?themeOrder.get(ids[0])??'#b7c8d9':'#b7c8d9';
   };
   const priority=n=>n.id===visual?5:n.id===active?4:field&&isStepGroup(n)?3:field&&stepFamily(n)?2:n.id===nearby?3:n.kind==='theme'?2:projection.nextIds.has(n.id)||projection.groupedEntries.has(n.id)?0:1;
   visible.sort((a,b)=>priority(b.n)-priority(a.n)||(zoomPreview||adaptive?dist(a,middle)-dist(b,middle):0));
   const rows=[];
   const home=themeOverview()?initialFit():null;
   const reserved=home&&Math.abs(camera.z-home.z)<1e-8&&Math.abs(camera.x-home.x)<1e-6&&Math.abs(camera.y-home.y)<1e-6?geometry.overviewPockets:null;
   for(const p of adaptive?visible:[...visible,...allDots.filter(p=>projection.nextIds.has(p.n.id)&&!onscreen.has(p.n.id))]){
     const {n,ghost,r}=p,lookAhead=projection.nextIds.has(n.id)||projection.groupedEntries.has(n.id),selected=n.id===visual;
     const canPreview=onscreen.has(n.id)&&ghost&&(field?stepField.z>=1.6:zoomPreview)&&(stepMap||lookAhead||n.kind==='subtopic')&&previewSubtopicLabel(p,visible,frame,{step:mode==='steps'});
     const pocket=reserved?.get(n.id);
     if(pocket)labelRects.push(pocket);
     const compact=stepMap&&!ghost;
     const family=tracks?stepFamily(n):null;
     const fieldGroup=field&&(isStepGroup(n)||family);
     const dock=fieldGroup&&stepGroupCaptionDock(p,field.clip,field.cellWidth);
     const groupLabel=dock&&labelAt(n,{...p,x:dock.x},labelRects,visible,{clip:field.clip,width:dock.width});
     const gridMetrics=geometry.pilotGrid?.labels.get(n.id);
     const gridBox=gridMetrics&&onscreen.has(n.id)?chooseAboveLabelBox(p,gridMetrics.w,gridMetrics.h,frame,labelRects,visible,{radius:p.r}):null;
     if(gridBox)labelRects.push(gridBox);
     const trackGroup=tracks&&(isStepGroup(n)||family);
      const overviewLabel=trackGroup&&stepMap&&!field&&onscreen.has(n.id)?trackOverviewLabel(n,p,bands,labelRects,visible):null;
      const labels=gridMetrics?gridBox?{...gridBox,lines:gridMetrics.lines,lineHeight:gridMetrics.lineHeight}:null:
        fieldGroup?groupLabel:compact?overviewLabel:pocket??((!ghost||canPreview)&&onscreen.has(n.id)?labelAt(n,p,labelRects,visible,{reading:zoomPreview,clip:field?.clip}):null);
      const summary=trackGroup?groupStatus(n):null, task=tracks?trackTask(n):null;
      const trackState=summary?.state??(task?taskStatus(task):null);
      const trackLane=tracks?tracksLane(n):null;
      const recommended=tracks&&isRecommended(n);
      const dim=trackLane&&selectedTrack&&selectedTrack!==trackLane;
      const progressCopy=summary&&trackState!=='unknown'?[summary.learned+'/'+summary.total+' Lernziele erreicht',summary.learned+'/'+summary.total+' 个学习目标已完成']:
        trackState?trackStateCopy[trackState].slice(1):[];
      const recommendationCopy=recommended?['Empfohlener nächster Schritt'+(trackGroup?' in dieser Gruppe':''),'建议的下一步'+(trackGroup?'在此分组':'')]:[];
     const ownedCount=mode==='themes'&&n.kind==='theme'?owned(n.id).length:null;
     const accessible=[...pilotName(n),...(ownedCount==null?[]:[ownedCount+' Unterthemen',ownedCount+' 个子主题']),
       ...(family?stepCountLabel(n.members.length,summary?.total??n.members.length):n.kind==='group'?[n.members.length+' Kursinhalte',n.members.length+' 项课程内容']:[]),
       ...(isStepGroup(n)?[stages[n.stage-1].join(' · '),...stepCountLabel(n.members.length,n.targets.length)]:[])].join(' · ');
     const result=n.progressId?statusLabel[progressState(snapshot,n.progressId)]:null;
     // Aim for a 44px active target when the scene is actually separated.
     // Miniature/ghost targets must never expand into a different node.
     const separated=adaptive&&(!ghost||canPreview)&&visible.every(q=>q===p||dist(p,q)>=45);
     const square=Boolean(gridMetrics)&&visible.every(q=>q===p||!geometry.pilotGrid.labels.has(q.n.id)||
       Math.abs(p.x-q.x)>=44||Math.abs(p.y-q.y)>=44);
     const wideHit=square||compact&&isStepGroup(n)?22:separated?22:ghost?8:14;
     const hit=field&&field.positions.has(n.id)&&!inStepClip(p,field.clip,wideHit)?Math.min(wideHit,16):wideHit;
     rows.push({id:n.id,p,n,ghost,r,hit,labels,accessible,result,selected,square,summary,trackState,recommended,
       attrs:{'data-network-node':n.id,'data-node-kind':n.kind,role:'button',tabindex:!onscreen.has(n.id)||ghost&&!labels?'-1':'0',
         ...(onscreen.has(n.id)?{}:{'aria-hidden':'true'}),'aria-label':[accessible,...(trackState?[...progressCopy,...recommendationCopy]:result?result.slice(1):[])].join(' · '),'aria-pressed':selected,class:ghost?'v4-ghost':'',
          ...(trackState?{'data-step-track-state':trackState}:{}),
          ...(summary?{'data-step-track-completion':summary.learned+'/'+summary.total}:{}),
          ...(trackLane?{'data-step-track-node':trackLane,'data-step-track-dim':Boolean(dim)}:{}),
          ...(recommended?{'data-step-recommended':''}:{}),
         style:'--v4-color:'+color(n),...(focusMotion?.returning&&focusMotion.trackId===n.id?{'data-v4-back-track':''}:{}),...(n.stage?{'data-v4-stage':n.stage}:{}),
         ...(n.kind==='group'?{'data-v5-group-node':n.key}:{}),...(n.pilotId?{'data-pilot-id':n.pilotId}:{}),
         ...(isStepGroup(n)?{'data-step-group-node':n.id,'data-step-member-count':n.members.length,'data-step-target-count':n.targets.length,'data-step-lane':n.lane.id}:{}),
         ...(ownedCount==null?{}:{'data-v4-owned-count':ownedCount}),
         ...(family?{'data-step-family':n.key,'data-step-family-parent':family.parent.id,'data-step-family-count':n.members.length}:{}),
         ...(square?{'data-v2-pilot-hit':'44'}:{}),...(canPreview&&labels?{'data-v4-zoom-label':''}:{}),...(lookAhead?{'data-v4-next-layer':n.kind}:{}),
         ...(labels?.side?{'data-v4-label-side':labels.side}:{}),
         ...(projection.packageView?.matchingIds.has(n.id)?{'data-v4-in-subtopic':''}:{})}});
   }
   // A regular learning-step overview also repaints on focusin. Keep
   // its DOM Tab order independent of active-node paint priority, without
   // changing the earlier layout, label placement or hit calculations.
   if(interaction.compare||stepMap){
     const source=field?fieldMarkOrder(projection.nodes,projection.stepGroups.groups,stepFamilies()):projection.pilotRows??projection.nodes;
     orderNetworkMarks(rows,source,permit);
   }
   syncSvg(dots,nodeCache,rows,()=>{
     const el=document.createElementNS(ns,'g');
     return {el,hit:sv(el,'circle'),dot:sv(el,'circle'),title:sv(el,'title'),extra:[]};
   },(item,{id,p,n,ghost,r,hit,labels,accessible,result,selected,attrs,square,summary,trackState,recommended})=>{
     replaceAttrs(item.el,attrs);
     const hitTag=square?'rect':'circle';
     if(item.hit.localName!==hitTag){
       item.hit.remove();item.hit=document.createElementNS(ns,hitTag);item.el.prepend(item.hit);
     }
     replaceAttrs(item.hit,square?{x:p.x-hit,y:p.y-hit,width:2*hit,height:2*hit,fill:'transparent'}:{cx:p.x,cy:p.y,r:hit,fill:'transparent'});
     replaceAttrs(item.dot,{cx:p.x,cy:p.y,r,class:'v4-dot'});
     if(item.title.textContent!==accessible)item.title.textContent=accessible;
     const extras=[];
     if(summary){
        const radius=r+2.3;
        extras.push(['circle',{cx:p.x,cy:p.y,r:radius,class:'step-track-ring-base','aria-hidden':'true'},'']);
        if(typeof summary.learned==='number'&&summary.learned)extras.push(['circle',{cx:p.x,cy:p.y,r:radius,pathLength:100,
          'stroke-dasharray':summary.learned/summary.total*100+' 100',transform:'rotate(-90 '+p.x+' '+p.y+')',class:'step-track-ring','aria-hidden':'true'},'']);
      }
      if(recommended)extras.push(['circle',{cx:p.x,cy:p.y,r:r+5,class:'step-track-next','aria-hidden':'true'},'']);
      if(field&&stepFamily(n)){
        extras.push(['text',{x:p.x,y:p.y+3.3,class:'step-group-count step-family-count','text-anchor':'middle'},String(n.members.length)]);
      }
      if(stepMap&&isStepGroup(n)){
        extras.push(['text',{x:p.x,y:p.y+(summary?9:4),class:summary?'step-group-count step-track-count':'step-group-count','text-anchor':'middle'},
          summary?summary.learned+'/'+summary.total:String(n.targets.length)]);
        if(summary)extras.push(['path',{d:stepTrackIcons[n.lane.id],class:'step-track-icon','aria-hidden':'true',
          transform:'translate('+(p.x-4.8)+' '+(p.y-11)+') scale(.5)'},'']);
      }
     if(fullPreview&&mode==='steps'&&projection.pilotView?.grouped&&stepFamily(n)){
       const total=n.members.length,cols=Math.min(total,8),rowGap=5;
       n.members.forEach((_,i)=>{
         const row=Math.floor(i/cols),len=Math.min(cols,total-row*cols);
         extras.push(['circle',{cx:p.x+((i%cols)-(len-1)/2)*5,cy:p.y+12+row*rowGap,r:1.8,
           class:'step-family-mini','aria-hidden':'true'},'']);
       });
     }
     if(stepMap&&n.kind==='root')extras.push(['text',{x:p.x+13,y:p.y+4,class:'step-lane-caption'},'A1']);
     if(stepMap&&n.kind==='navigation'){
       extras.push(['text',{x:p.x+13,y:p.y+4,class:'step-lane-caption'},'Zugpilot']);
       extras.push(['text',{x:p.x+13,y:p.y+16,class:'step-lane-caption',lang:'zh-Hans'},'火车试学']);
     }
     if(labels){
       extras.push(['rect',{x:labels.x,y:labels.y,width:labels.w,height:labels.h,fill:'transparent'},'']);
       const lineHeight=labels.lineHeight??15;
       labels.lines.forEach(({text,zh},i)=>extras.push(['text',{x:labels.textX,y:labels.y+lineHeight-3+lineHeight*i,class:'v4-label'+(zh?' v4-zh':'')+(labels.track?' step-track-caption':labels.lineHeight?' v2-pilot-label':''),
         'text-anchor':'middle',...(zh?{lang:'zh-Hans'}:{})},text]));
     }
     if(trackState&&!summary&&(selected||!ghost||labels)&&trackState!=='fresh')
        extras.push(['text',{x:p.x+8,y:p.y-6,class:'step-track-step-symbol','aria-hidden':'true'},trackStateCopy[trackState][0]]);
      else if(!trackState&&result&&(selected||!ghost))
        extras.push(['text',{x:p.x+8,y:p.y-8,class:'v4-stage-label','data-state':progressState(snapshot,n.progressId)},result[0]]);
     for(const [i,[tag,attributes,copy]] of extras.entries()){
       let element=item.extra[i];
       if(element?.localName!==tag){element?.remove();element=document.createElementNS(ns,tag);item.extra[i]=element;}
       replaceAttrs(element,attributes);if(element.textContent!==copy)element.textContent=copy;
       // A replacement belongs before existing later siblings.
       const next=item.extra[i+1];
       if(element.parentNode!==item.el)item.el.insertBefore(element,next?.parentNode===item.el?next:null);
     }
     for(const element of item.extra.splice(extras.length))element.remove();
     if(onscreen.has(id))drawn.set(id,{x:p.x,y:p.y,hit,label:labels,g:item.el,square});
   });
   if(active&&document.activeElement!==drawn.get(active)?.g){
     const stillDrawn=drawn.get(active)?.g;
     if(stillDrawn)stillDrawn.focus({preventScroll:true});
     else if(interaction.compare&&document.activeElement===document.body){
       (drawn.get(visualFocus())?.g??zoomInButton).focus({preventScroll:true});
     }
   }
 }
 function save(){
   if(!allowed()||!camera||!focusId)return;
   const ui=cleanNetworkViewUI({query:query.value,queryLimit,group:mode==='steps'?stepPickerGroup:group.value,selectedTrack:mode==='steps'?selectedTrack:null,cross:cross.checked,sequence:sequence.checked,
     searchId:searchSelection,listId:listSelection,mapId:mapSelection,focus:focusOrigin,
     documentScroll:window.scrollY,listScroll:list.scrollTop,resultScroll:results.scrollTop});
   saved[mode]={frame:capture(),history:stack.slice(-24),list:listOpen,...(ui?{ui}:{})};
   // A temporary reduction must not overwrite a previously complete map's
   // navigation frame. Keep changes in this document until a fresh load.
   if(!partialReasons.length&&(!requestedExpansion||index?.stepExpansionRevision===4))writeNetworkState(sessionScope,{mode,views:saved});
 }
 function capture(){
   const stepPreview=stepsOverview()&&previewReady()?
     stepPreviewKey??nearStepGroup(stepPreviewAnchor??{x:frame.width/2,y:frame.height/2}):null;
   return {mode,focus:focusId,level,camera:{...camera},viewport:{...frame},layoutVersion:frameLayoutVersion(),
     packageSubtopicId,packageThemeId,groupKey,stepGroupKey,stepPreview,wholeBranch,...(stepFieldScene()?{stepField:{...stepField}}:{}),...(pilotGroupKey?{pilotGroupKey,pilotPage}:fullPreview&&activePilotBranch()?{pilotPage}:{})};
 }

 function canStepField(){return fullPreview&&stepsOverview()&&projection?.stepOverview&&stepFieldAvailable(frame);}
 function stepFieldScene(){
   return canStepField()&&stepField?layoutStepField(geometry,projection.stepGroups,stepField,frame,stepFamilies()):null;
 }
 function stepFieldHit(p){
   if(!canStepField()||!geometry||!camera)return null;
   return hitStepBand(p,stepFieldScene()?.bands??stepOverviewBands(geometry,camera,frame));
 }
 function initialFit(){
   return geometry.completeCamera??initialNetworkFit(geometry,frame,{local:projection.local,center:geometry.positions.get(visualFocus()),level});
 }
 function activeGraphLens(){
   if(stepsOverview()||geometry?.pilotGrid)return null;
   if(!projection.local)return null;
   return themeSpreadLens({mode,local:true,level,center:geometry.positions.get(visualFocus()),fitScale:initialFit().z,frame,complete:true});
 }
 const cameraBounds=(view,lens=activeGraphLens())=>lens?.boundsAtScale?.(geometry.bounds,view.z)??geometry.bounds;
 function previewReady(){
   if(!camera||!geometry||!projection)return false;
   const fitScale=initialFit().z;
   if(mode==='steps')return camera.z/fitScale>=OVERVIEW_LABEL_SCALE;
   const lens=activeGraphLens();
   return closeThemeOverview({mode,zoom:camera.z*(lens?.boundsAtScale?lens.scale(camera.z):1),fitScale});
 }
 function setCamera(reset=false,snapshot=null){
   if(!geometry)return;
   const fit=initialFit(), center=geometry.positions.get(visualFocus());
   const adaptive=projection.local;
   const home=()=>{wholeBranch=projection.local;return fit;};
   if(snapshot){
     const same=snapshot.viewport?.width===frame.width&&snapshot.viewport?.height===frame.height;
     if(snapshot.layoutVersion!==frameLayoutVersion()||(adaptive||stepsOverview())&&!same){camera=home();return;}
     const previousFit=!same&&(level===1||projection.local)&&snapshot.viewport?
       initialNetworkFit(geometry,snapshot.viewport,{local:projection.local,center,level}):null;
     const resized=previousFit?{...snapshot.camera,
       ...(themeOverview()?{x:snapshot.camera.x-previousFit.x+fit.x,y:snapshot.camera.y-previousFit.y+fit.y}:{}),
       z:fit.z*snapshot.camera.z/previousFit.z}:snapshot.camera;
     const old=panCamera(resized,{x:0,y:0},frame,cameraBounds(resized));
     camera=same||!projection.local||!center?old:focusCamera(center,old,frame,cameraBounds(old));
   }else if(reset||!camera)camera=home();
 }
 function toggleBranchFit(){
   if(!allowed()||!projection||!camera)return;
   if(stepFieldScene()){
     stopFocusMotion();stepField={...stepField,panX:.5,panY:0};paint();save();return;
   }
   if(!projection.local)return;
   stopFocusMotion();wholeBranch=!geometry.pilotGrid?.scrollable;
   camera=initialFit();
   paint();save();
 }
 function pagePan(dx,dy){
   if(!allowed()||!camera||!geometry)return;
   stopFocusMotion();wholeBranch=false;
   const field=stepFieldScene();
   if(field){
     stepField=panStepField(stepField,field,-dx*field.clip.w*.55,-dy*field.clip.h*.55);
     paint();save();return;
   }
   camera=panCamera(camera,{x:-dx*frame.width*.55,y:-dy*frame.height*.55},frame,cameraBounds(camera));
   paint();save();
 }
 function paint(){
   if(!allowed())return;
   if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(allowed())paintSvg();});
 }
 // Pilot pages and their routes are published as one discrete scene. Never
 // leave the previous page's actionable SVG or hit map behind new list controls.
 function paintPilotNow(){
   cancelAnimationFrame(raf);raf=0;paintSvg();
 }
 function clearEdge(){hotEdge=null;edgeNote.hidden=true;edgeNote.replaceChildren();}
 function edgeKindLabel(edge){
   return edge.fullType==='also-at'?['Weiterer Zugang zum selben Lernziel','同一学习目标的另一入口']:
     isCapabilitySequenceReview(edge)?['Wiederholung in der gewählten Fähigkeitsfolge (Pflichtschritt); auf der freien Karte eine Querverbindung','所选能力序列中的必做复习步骤；在自由学习地图中是跨组关联']:
     edge.fullType==='optional'?['Freiwilliges Beispiel','可选示例']:
     edge.fullType==='recommendation'?['Passende freiwillige Übung','相关的可选练习']:
     edge.fullType==='transfer'?['Anwendung in einer anderen Situation','在不同情境中应用']:
     edge.kind===SHARED_CONTEXT||edge.fullType==='shared'?['Gemeinsame Lerninhalte','共同学习内容']:
     isSequence(edge)?['Lernreihenfolge','学习顺序']:isCrossEdge(edge)?['Querverbindung','跨主题关联']:['Verbindung','关联'];
 }
 function addEdgeExamples(parent,edge,excludeId){
   if(!fullPreview||!Array.isArray(edge.evidenceIds)||!allowed())return;
   const matches=[...new Set(edge.evidenceIds)].filter(id=>id!==excludeId).map(id=>index.get(id)).filter(n=>permit(n)&&hrefFor(n));
   if(!matches.length)return;
   const examples=add(parent,'div');examples.dataset.fullEdgeExamples='';
   for(const n of matches.slice(0,2))makeLink(add(examples,'p'),n,['Beispiel öffnen: '+title(n)[0],'打开示例：'+title(n)[1]]);
   if(matches.length>2){
     const more=add(examples,'details');
     dual(more,'summary',['Weitere geprüfte Beispiele ('+(matches.length-2)+')','其他已核验示例（'+(matches.length-2)+'）']);
     for(const n of matches.slice(2))makeLink(add(more,'p'),n,title(n));
   }
 }
 function renderFullEdge(parent,e){
   const a=viewNode(e.a),b=viewNode(e.b);
   if(!displayed(e,a,b))return;
   dual(parent,'small',edgeKindLabel(e));
   const nodes=add(parent,'div',null,'v4-search-entrances');
   const reverse=['b-to-a','reverse'].includes(e.direction),from=reverse?b:a,to=reverse?a:b;
   button(nodes,title(from),()=>focusNode(from.id));
   const directed=['forward','reverse','a-to-b','b-to-a'].includes(e.direction);
   const both=['both','bidirectional','runtime-offers-both-directions','bidirectional-navigation-not-prerequisite'].includes(e.direction);
   nodes.append(document.createTextNode(directed?' → ':both?' ↔ ':' · '));
   button(nodes,title(to),()=>focusNode(to.id));
   if(e.reason?.some(Boolean))dual(parent,'p',e.reason);
   // Same-goal aliases are alternate access points, not a recommendation
   // to repeat the same grading operation or a newly invented sequence.
   const action=index.get(fullLessonActionId(e));
   const actionCopy=e.fullType==='also-at'?['Weiteren Zugang öffnen','打开另一入口']:
     isCapabilitySequenceReview(e)?['Wiederholung öffnen','打开复习步骤']:
     e.fullType==='optional'?['Freiwilliges Beispiel öffnen','打开可选示例']:['Lernziel öffnen','打开学习目标'];
   const launched=hrefFor(action)?makeLink(add(parent,'p'),action,actionCopy):null;
   addEdgeExamples(parent,e,launched?action.id:null);
 }
 function focusEdgePicker(){
   const section=detail.querySelector('[data-v4-edge-picker]');
   if(!section||section.hidden){cross.focus({preventScroll:true});return;}
   section.open=true;
   const target=section.querySelector('[data-v4-edge-empty]:not([hidden]) button')??section.querySelector('[data-v4-edge-select]');
   target?.focus();
 }
 let edgeFocusEpoch=0;
 if(fullPreview)document.addEventListener('focusout',()=>{++edgeFocusEpoch;},true);
 function showEdge(edge,{keyboard=false,moveFocus=keyboard}={}){
   if(!allowed())return;
   if(fullPreview){
     // A cold overview knows endpoints but not all approved example routes.
     // withData owns the frame token: navigating away or entering an exam
     // while the catalogue is loading invalidates this explanation request.
     if(!catalog||!relations){
       // Keep the keyboard return control, but move focus only if the
       // learner has not left the initiating control during hydration.
       const anchor=document.activeElement,epoch=edgeFocusEpoch;
       clearEdge();
       void withData(true,()=>showEdge(edge,{keyboard,moveFocus:moveFocus&&
         anchor?.isConnected&&document.activeElement===anchor&&edgeFocusEpoch===epoch}));
       return;
     }
     edge=refreshFullEdge(edge,index,{...opts,mode,local:projection?.local===true});
     if(!edge){clearEdge();if(moveFocus)focusEdgePicker();return;}
   }
   if(cross.checked&&!isCrossEdge(edge))return;
   const a=index?.get(edge.a),b=index?.get(edge.b);
   if(edge.originals){
     const evidence=edge.originals.filter(e=>(!fullPreview||!cross.checked||isCrossEdge(e))&&displayed(e,viewNode(e.a),viewNode(e.b)));
     if(!evidence.length)return;
     hotEdge=edge;edgeNote.hidden=false;edgeNote.replaceChildren();
     const heading=dual(edgeNote,'h3',[evidence.length+' gebündelte Verbindungen',evidence.length+' 条合并显示的关联']);
     const ul=add(edgeNote,'ul');
     if(fullPreview){
       const ordered=[...evidence].sort((a,b)=>Number(Boolean(b.fullType))-Number(Boolean(a.fullType))||
         Number(Boolean(b.reason?.length))-Number(Boolean(a.reason?.length))||a.id.localeCompare(b.id));
       for(const e of ordered.slice(0,2))renderFullEdge(add(ul,'li'),e);
       if(ordered.length>2){
         const more=add(edgeNote,'details');dual(more,'summary',
           ['Weitere Verbindungen ('+(ordered.length-2)+')','其他关联（'+(ordered.length-2)+'）']);
         const rest=add(more,'ul');
         for(const e of ordered.slice(2))renderFullEdge(add(rest,'li'),e);
       }
     }else for(const e of evidence){
       const li=add(ul,'li');li.dataset.stepSourceEdge=e.id;li.dataset.stepSourceDirection=e.direction??'';
       button(li,title(viewNode(e.a)),()=>focusNode(e.a));
       li.append(document.createTextNode(isSequence(e)?' → ':' · '));
       button(li,title(viewNode(e.b)),()=>focusNode(e.b));
       if(e.reason?.some(Boolean))dual(li,'small',e.reason);
     }
     if(keyboard){
       if(fullPreview)button(edgeNote,['Zur Verbindungsauswahl','返回关联选择'],focusEdgePicker);
     }
     if(moveFocus){
       heading.tabIndex=-1;heading.focus();
     }
     paint();return;
   }
   if(!displayed(edge,a,b))return;
   hotEdge=edge;edgeNote.hidden=false;edgeNote.replaceChildren();
   const heading=dual(edgeNote,'h3',fullPreview?edgeKindLabel(edge):edge.kind===SHARED_CONTEXT?['Gemeinsame Lerninhalte','共同学习内容']:['Verbindung','关联']);
   if(fullPreview)renderFullEdge(edgeNote,edge);
   else{
     if(Array.isArray(edge.reason))dual(edgeNote,'p',edge.reason);
     for(const n of [a,b])button(edgeNote,title(n),()=>focusNode(n.id));
   }
   if(keyboard){
     button(edgeNote,['Zur Verbindungsauswahl','返回关联选择'],fullPreview?focusEdgePicker:()=>{const section=detail.querySelector('[data-v4-edge-picker]');if(section){section.open=true;section.querySelector('[data-v4-edge-select]')?.focus();}});
   }
   if(moveFocus){
     heading.tabIndex=-1;heading.focus();
   }
   paint();
 }
 // One native select and button expose every permitted relation in the
 // current projection without adding scores of SVG tab stops.
 function fillEdgePicker(section){
   const select=section.querySelector('[data-v4-edge-select]'),open=section.querySelector('[data-v4-edge-open]');
   const old=select.value;select.replaceChildren();
   const eligible=(projection?.stepEvidence??projection?.edges??[]).filter(e=>
     (!fullPreview||!e.localOnly||projection.local)&&displayed(e,viewNode(e.a),viewNode(e.b)));
   const rows=cross.checked?eligible.filter(isCrossEdge):eligible;
   const prompt=add(select,'option','Verbindung wählen · 选择关联');prompt.value='';
   const labels=rows.map(e=>{
     const from=title(viewNode(e.a)),to=title(viewNode(e.b));
     const kind=fullPreview?edgeKindLabel(e).join(' · '):e.kind===SHARED_CONTEXT?'Gemeinsame Lerninhalte · 共同学习内容':isSequence(e)?'Lernreihenfolge · 学习顺序':isCrossEdge(e)?'Querverbindung · 跨主题关联':'Verbindung · 关联';
     return from[0]+' — '+to[0]+' · '+from[1]+' — '+to[1]+' · '+kind;
   });
   const totals=new Map(),seen=new Map();
   for(const copy of labels)totals.set(copy,(totals.get(copy)??0)+1);
   for(const [i,e] of rows.entries()){
     const copy=labels[i],n=(seen.get(copy)??0)+1;seen.set(copy,n);
     const opt=add(select,'option',copy+(totals.get(copy)>1?' ('+n+'/'+totals.get(copy)+')':''));
     opt.value=e.id;
   }
   if(rows.some(e=>e.id===old))select.value=old;
   open.disabled=!select.value;
   const empty=fullPreview&&cross.checked&&eligible.length>0&&!rows.length;
   if(fullPreview){
     section.querySelector('[data-v4-edge-empty]').hidden=!empty;
     select.closest('label').hidden=open.hidden=empty;
   }
   section.hidden=!rows.length&&!empty;
 }
 function addEdgePicker(){
   const section=add(detail,'details');section.dataset.v4EdgePicker='';
   dual(section,'summary',['Verbindungen dieser Ansicht','此视图中的关联']);
   const label=dual(section,'label',['Verbindung wählen','选择关联']);
   const select=add(label,'select');select.dataset.v4EdgeSelect='';
   const open=button(section,['Verbindung erklären','解释关联'],()=>{
     const edge=(projection?.stepEvidence??projection?.edges)?.find(e=>e.id===select.value);
     if(edge&&(!fullPreview||!edge.localOnly||projection.local))showEdge(edge,{keyboard:true});
   },{'data-v4-edge-open':''});
   select.addEventListener('change',()=>{open.disabled=!select.value;});
   if(fullPreview){
     const empty=add(section,'div');empty.dataset.v4EdgeEmpty='';
     dual(empty,'p',['In dieser Ansicht gibt es keine Querverbindungen.','此视图没有跨主题关联。']).role='status';
     button(empty,['Alle Verbindungen zeigen','显示所有关联'],()=>{
       if(!allowed())return;
       cross.checked=false;refreshCrossFilter();focusEdgePicker();
     });
   }
   fillEdgePicker(section);
 }
 function buildOptions(){
   const whole=index.projection(mode,opts);
   const start=mode==='themes'?whole.nodes.filter(n=>n.kind==='theme'&&permit(n)):[];
   const current=viewNode(focusId);
   const themeIds=projection.packageView?.from.themeIds??current?.themeIds??[];
   const chosen=mode==='themes'?themeIds.length===1?themeIds[0]:packageThemeId??'':
     stepPickerGroup||((projection.stepGroup?.stage??current?.stage)?'stage:'+(projection.stepGroup?.stage??current.stage):'');
   group.replaceChildren();
   function opt(el,value,label){const o=add(el,'option',label);o.value=value;return o;}
   opt(group,'','Gesamtes Netz · 全部');
   for(const n of start)opt(group,n.id,title(n).join(' · '));
   if(mode==='steps')for(const [i,copy] of stages.entries())opt(group,'stage:'+(i+1),copy.join(' · '));
   if([...group.options].some(o=>o.value===chosen))group.value=chosen;
   const stage=mode==='steps'&&group.value.startsWith('stage:')?Number(group.value.slice(6)):null;
   const candidates=stepPickerCandidates(projection,whole,mode==='steps'&&Boolean(stepPickerGroup),stage);
   picker.replaceChildren();opt(picker,'','Knoten auswählen · 选择节点');
   for(const n of candidates.filter(permit))opt(picker,n.id,title(n).filter(Boolean).join(' · '));
   if([...picker.options].some(o=>o.value===visualFocus()))picker.value=visualFocus();
 }
 function paintTrail(){
   const active=document.activeElement?.closest('[data-v4-trail-step]');
   trail.replaceChildren();trail.hidden=!projection.local;
   if(trail.hidden)return;
   const list=add(trail,'ol');
   const hasRoot=stack.some(f=>f.focus===rootFor()&&!f.stepGroupKey);
   const addCrumb=(copy,idx,callback)=>{
     const li=add(list,'li');
     return button(li,copy,callback,{'data-v4-trail-step':idx});
   };
   if(!hasRoot)addCrumb(['A1'],'root',()=>{reset();focusPaintedNode();});
   stack.forEach((f,i)=>{
     const n=viewNode(f.focus,f.mode);if(!permit(n))return;
     const branch=f.pilotGroupKey&&pilotBranchFor(f.mode,f.focus,f.stepGroupKey);
     const group=branch?.byKey.get(f.pilotGroupKey)?.group??(f.stepGroupKey?stepGroups()?.byGroup.get(f.stepGroupKey):
       f.groupKey?packageGroups(f.focus,contextualPackage(f.focus,f.packageSubtopicId))?.groups.find(g=>g.key===f.groupKey):null);
     addCrumb(title(group??n),i,()=>{
       nextFrame();
       restore({frame:f,history:stack.slice(0,i),list:listOpen});
       focusPaintedNode({listOrigin:listOpen});
     });
   });
   dual(add(list,'li'),'span',title(sceneNode(visualFocus()))).setAttribute('aria-current','location');
   const restored=active&&trail.querySelector('[data-v4-trail-step="'+active.dataset.v4TrailStep+'"]');
   if(restored)restored.focus({preventScroll:true});
   else list.scrollLeft=list.scrollWidth;
 }
 const targetAction=n=>n.kind==='root'?['A1-Lernweg öffnen','打开 A1 学习路径']:
   n.kind==='tool'?['Lernwerkzeug öffnen','打开学习工具']:['Lerninhalt öffnen','打开学习内容'];
 function branchRows(n,peers){
   return projection.pilotRows??(projection.stepGroup?projection.stepGroup.rows.map(r=>r.node):projection.stepOverview?projection.available:projection.activeGroup?[...projection.available,projection.activeGroup]:
     projection.packageView?[...projection.groups,...projection.packageView.matching]:projection.themeFocus||mode==='themes'&&level===3?projection.available:
     projection.local?[n,...projection.groups,...peers.map(v=>v.node),...index.children(n.id,opts)]:projection.nodes);
 }
 function paintBranchList(n,peers){
   const v=projection.pilotView;
   const caption=v?title(v.group??v.parent):projection.activeGroup?['In dieser Gruppe','当前分组']:
     projection.packageView?['In diesem Unterthema','当前子主题']:['Knoten in dieser Ansicht','此视图中的节点'];
   if(!interaction.compare){
     list.replaceChildren();
     const h=dual(list,'h3',caption);h.tabIndex=-1;
     const ul=add(list,'ul');
     for(const a of orderedBranchRows(branchRows(n,peers),permit)){
       const li=add(ul,'li');li.dataset.v4ListRow=a.id;
       button(li,title(a),()=>focusNode(a.id,{keyboard:true,fromGraph:true}),{'data-v4-list-node':a.id});makeLink(li,a,['Öffnen','打开']);
     }
     return;
   }
   const active=document.activeElement;
   const activeId=list.contains(active)?active.closest('[data-v4-list-row]')?.dataset.v4ListRow:null;
   const fromAction=active?.matches?.('a');
   if(!currentList?.isConnected){
     list.replaceChildren();listCache.clear();
     const h=dual(list,'h3',caption);h.tabIndex=-1;
     currentList=add(list,'ul');currentList.className='v2-pilot-list';
   }else dualText(list.querySelector('h3'),caption);
   let pagination=list.querySelector('[data-pilot-list-pages]');
   if((fullPreview||v?.group)&&v?.pages>1){
     if(!pagination){
       pagination=add(list,'div');pagination.dataset.pilotListPages='';
       const summary=dual(pagination,'p',['','']);summary.dataset.pilotListPage='';summary.tabIndex=-1;
       summary.setAttribute('role','status');
       button(pagination,['Vorheriger Abschnitt','上一部分'],()=>setPilotPage(projection.pilotView.page-1,true),{'data-pilot-list-prev':''});
       button(pagination,['Nächster Abschnitt','下一部分'],()=>setPilotPage(projection.pilotView.page+1,true),{'data-pilot-list-next':''});
     }
     dualText(pagination.querySelector('[data-pilot-list-page]'),[`Abschnitt ${v.page+1} von ${v.pages}`, `第 ${v.page+1} 部分，共 ${v.pages} 部分`]);
     pagination.querySelector('[data-pilot-list-prev]').disabled=v.page===0;
     pagination.querySelector('[data-pilot-list-next]').disabled=v.page+1>=v.pages;
   }else pagination?.remove();
   const ids=orderedBranchRows(branchRows(n,peers),permit);
   syncSvg(currentList,listCache,ids.map(a=>({id:a.id,node:a})),()=>({
     el:document.createElement('li'),signature:null
   }),(item,{id,node:a})=>{
     const li=item.el;
     li.dataset.v4ListRow=id;
     if(v)li.dataset.pilotListRow=id;else delete li.dataset.pilotListRow;
     if(a.pilotId)li.dataset.pilotId=a.pilotId;else delete li.dataset.pilotId;
     li.dataset.selected=String(id===visualFocus()||id===listSelection);
     const copy=visibleTitle(a),from=a.setId&&index.get('package:set:'+a.setId);
     const context=a.pilotMapTitle?null:a.pilotTitleDetails??(from&&permit(from)?title(from):null);
     const signature=JSON.stringify([copy,context,hrefFor(a),a.pilotId]);
     if(signature===item.signature)return;
     item.signature=signature;li.replaceChildren();
     const showLabel=hrefFor(a)?['Im Netz zeigen','在学习网络中显示']:copy;
     if(hrefFor(a))dual(li,'strong',copy);
     if(Array.isArray(context)&&context.some(Boolean))dual(li,'small',context,a.pilotTitleDetails?'pilot-source-context':undefined);
     button(li,showLabel,async()=>{
       listSelection=id;
       if(a.pilotId){revealPilotMember(id);return;}
       const moved=await focusNode(id,{keyboard:false,fromGraph:true});
       if(moved&&allowed()&&listOpen){focusBranchList(id);save();}
     },{'data-v4-list-node':id,'aria-label':[...showLabel,...(hrefFor(a)?pilotName(a):[])].filter(Boolean).join(' · ')});
     const action=targetAction(a),link=makeLink(li,a,action);
     if(a.pilotId&&link)link.setAttribute('aria-label',[...action,...pilotName(a)].filter(Boolean).join(' · '));
   });
   if(activeId&&document.activeElement!==active){
     const row=listCache.get(activeId)?.el;
     const target=row?.querySelector(fromAction?'a':'[data-v4-list-node]')??list.querySelector('h3');
     target?.focus({preventScroll:true});
   }
 }
 function paintPanels(){
   if(!allowed()||!projection)return;
   graph.dataset.viewMode=mode;graph.dataset.focusId=focusId;graph.dataset.level=String(level);
   stepLegend.hidden=!projection.stepOverview;
   if(trackControls)trackControls.hidden=!projection.stepOverview;
   if(projection.stepGroup)graph.dataset.stepGroup=projection.stepGroup.id;else delete graph.dataset.stepGroup;
   if(projection.packageView)graph.dataset.packageSubtopic=projection.packageView.from.id;
   else delete graph.dataset.packageSubtopic;
   familyOrientation.replaceChildren();familyOrientation.hidden=true;
   if(fullPreview&&mode==='steps'&&projection.pilotView?.group){
     familyOrientation.hidden=false;
     familyOrientation.setAttribute('aria-label','Fachgruppen · 学习分组');
     for(const g of projection.pilotView.groups){
       button(familyOrientation,title(g),()=>focusNode(g.id,{keyboard:true}),{'data-step-family-orientation':g.key,
         'aria-pressed':String(g.key===pilotGroupKey)});
     }
   }
   if(projection.pilotView){graph.dataset.pilotBranch=projection.pilotView.key;graph.dataset.pilotGroup=projection.pilotView.group?.key??'';graph.dataset.pilotPage=String(projection.pilotView.page);}
   else{delete graph.dataset.pilotBranch;delete graph.dataset.pilotGroup;delete graph.dataset.pilotPage;}
   if(projection.activeGroup)graph.dataset.v5Group=projection.activeGroup.id;
   else delete graph.dataset.v5Group;
   viewButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(modes[i]===mode)));
   paintTrail();
   status.replaceChildren();counts.replaceChildren();
   const n=viewNode(focusId);
   const stageNumber=mode==='steps'?(projection.stepGroup?.stage??n?.stage):null;
   const stage=stages[stageNumber-1];
   mapBack.disabled=!projection.local&&!stack.length;
   if(stage){
     dual(status,'span',[`Lernstufe ${stageNumber} · ${stage[0]}`,`学习阶段 ${stageNumber} · ${stage[1]}`]).dataset.learningStage=String(stageNumber);
     dual(counts,'small',[`Kartenebene ${level}`,`地图层级 ${level}`]);
   }else{
     const caption=projection.activeGroup?['Gruppe','分组']:captions[level-1];
     dual(status,'span',[`Karte ${level} · ${caption[0]}`,`地图 ${level} · ${caption[1]}`]);
   }
   if(projection.themeFocus){
     const count=owned(focusId).length;
     dual(counts,'small',[count+' Unterthemen',count+' 个子主题']).dataset.v4OwnedCount=String(count);
   }
   if(projection.stepOverview){
     const total=projection.stepGroups.memberGroup.size;
     const goals=projection.stepGroups.targets.length;
     const [de,zh]=stepCountLabel(total,goals);
     const summary=dual(counts,'small',[de,zh]);summary.dataset.stepTotal=String(total);summary.dataset.stepTargetTotal=String(goals);
   }
   if(projection.nextTotal){
     const shown=projection.nextIds.size, kind=mode==='steps'?['Lernschritte','学习步骤']:level===2?['Themenpakete','主题包']:['Kursinhalte','课程内容'];
     dual(counts,'small',['Vorschau: '+shown+' '+kind[0],'预览：'+shown+' '+kind[1]]).dataset.v4NextCount=String(shown);
   }
   buildOptions();
   detail.replaceChildren();quick.replaceChildren();quick.hidden=true;
   note.replaceChildren();note.hidden=true;
   if(!permit(n))return;
   const heading=dual(detail,'h2',title(projection.pilotView?.group??projection.stepGroup??projection.activeGroup??n));heading.tabIndex=-1;
   const trainSeries=index.trainSeriesEntrance?.(n.id);
   if(mode==='themes'&&trainSeries)makeLink(add(detail,'p'),trainSeries)?.setAttribute('data-train-series-link','');
   if(projection.pilotView){
     const v=projection.pilotView;
     if(v.grouped){
       const row=add(detail,'div',null,'v4-search-entrances');
       for(const g of v.rows)button(row,title(g),()=>focusNode(g.id,{keyboard:true}),{'data-pilot-pick-group':g.key});
     }
     if(fullPreview&&!v.allRows.length)dual(detail,'p',['Kein bestätigtes Lernziel in diesem Abschnitt.','此部分没有已核验的学习目标。']);
     if(fullPreview&&!v.group&&!v.grouped&&v.rows.length){
       // Direct action, especially when there is a single real target.
       const links=add(detail,'div',null,'v4-search-entrances');links.dataset.fullDirectTargets='';
       for(const item of v.rows)makeLink(links,item,visibleTitle(item));
     }
     if(v.group||fullPreview&&v.pages>1){
       const pages=add(detail,'nav',null,'v4-search-entrances');
       pages.setAttribute('aria-label',fullPreview?'Abschnitte dieser Ansicht · 此视图的各部分':'Pilotabschnitte · 试学部分');
       const unit=v.grouped?['Gruppen','个分组']:['Übungen','项练习'];
       const pageStatus=dual(pages,'p',[`Abschnitt ${v.page+1} von ${v.pages} · ${v.allRows.length} ${unit[0]}`,`第 ${v.page+1} 部分，共 ${v.pages} 部分 · ${v.allRows.length} ${unit[1]}`]);
       pageStatus.dataset.pilotPageStatus='';pageStatus.tabIndex=-1;
       button(pages,['Vorheriger Abschnitt','上一部分'],()=>setPilotPage(v.page-1),{'data-pilot-page-prev':''}).disabled=v.page===0;
       button(pages,['Nächster Abschnitt','下一部分'],()=>setPilotPage(v.page+1),{'data-pilot-page-next':''}).disabled=v.page+1>=v.pages;
       if(v.group)button(pages,['Zu den Gruppen','返回分组'],()=>{
         const parent=stack.map(f=>f.focus===focusId&&f.stepGroupKey===stepGroupKey&&!f.pilotGroupKey).lastIndexOf(true);
         if(parent>=0){nextFrame();restore({frame:stack[parent],history:stack.slice(0,parent),list:listOpen});}
         else{pilotGroupKey=null;pilotPage=0;update({reset:true});save();}
         focusPaintedNode();
       },{'data-pilot-group-parent':''});
       // Keep original whole-package access alongside the scoped exercise
       // choices. Showing it does not discard this group's saved page.
     }
     if(v.group||fullPreview){
       const sources=new Map([...(fullPreview&&!v.group?v.packages:[]).map(src=>[src.id,src]),
         ...v.rows.flatMap(row=>row.pilotSource?[[row.pilotSource.id,row.pilotSource]]:[])]);
       if(sources.size){
         const original=add(detail,'details');original.dataset.pilotPackageLinks='';
         dual(original,'summary',['Originale Themenpakete','原主题包']);
         for(const src of sources.values()){
           const pack=index.get(src.id);if(!permit(pack))continue;
           const part=add(original,'section');
           dual(part,'h3',src.title);
           const all=makeLink(part,pack,[`Alle ${src.total} Aufgaben`,`全部 ${src.total} 项练习`]);
           if(all)all.dataset.pilotWholePackage=src.id;
           button(part,['Ganzes Paket im Netz anzeigen','在网络中显示整个主题包'],()=>focusNode(src.id,{keyboard:true}),
             {'data-pilot-whole-map':src.id});
         }
       }
     }
   }else if(semanticModule&&level===1){
     if(mode==='themes')button(detail,['Pilot: Treffen und Einladungen','试学：见面与邀请'],()=>focusNode(meetingPilot,{keyboard:true,reveal:true}),{'data-pilot-entry':'treffen'});
     else button(detail,['Pilot: Lesen','试学：阅读'],()=>focusNode(readingPilot,{keyboard:true,reveal:true}),{'data-pilot-entry':'lesen'});
   }
   if(projection.stepGroup&&!projection.pilotView){
     const {members,targets,stage}=projection.stepGroup;
     const [de,zh]=stepCountLabel(members.length,targets.length);
     dual(detail,'p',[stages[stage-1][0]+' · '+de,stages[stage-1][1]+' · '+zh]);
     button(detail,['Zur Lernschritt-Übersicht','返回学习步骤总览'],()=>{if(stack.length)back();else reset();focusPaintedNode();},{'data-step-group-parent':''});
   }else if(projection.stepOverview){
     const portal=projection.stepGroups.interfaceNodes.find(n=>n.kind==='navigation');
     if(portal)makeLink(add(detail,'p'),portal,['Zugpilot öffnen','打开火车试学'])?.setAttribute('data-step-portal-link','');
   }
   if(projection.activeGroup){
     dual(detail,'p',[projection.activeGroup.members.length+' Kursinhalte in dieser Gruppe',projection.activeGroup.members.length+' 项课程内容']);
     button(detail,['Zum Themenpaket','返回主题包'],()=>{
       const parent=stack.at(-1);
       if(parent?.focus===n.id&&!parent.groupKey&&(parent.packageSubtopicId??null)===packageSubtopicId){back();return;}
       return focusNode(n.id,{packageUnder:packageSubtopicId,keyboard:true});
     },{'data-v5-group-parent':n.id});
   }else if(projection.groups.length){
     const groups=add(detail,'section');groups.dataset.v5PackageGroups=String(projection.groups.length);
     dual(groups,'h3',['Gruppen im Themenpaket','主题包分组']);
     const ul=add(groups,'ul');
     for(const g of projection.groups)button(add(ul,'li'),title(g),()=>focusNode(g.id,{keyboard:true}),{'data-v5-package-group':g.id});
     button(groups,['Einzelne Kursinhalte anzeigen','查看各项课程内容'],()=>{
       listOpen=true;paintPanels();list.querySelector('h3')?.focus();save();
     },{'data-v5-show-individual':''});
   }
   const openLabel=targetAction(n);
   const link=projection.activeGroup||projection.stepGroup||projection.pilotView?null:makeLink(detail,n,openLabel,'open-step');if(link){link.dataset.v4Open=n.id;link.dataset.canonicalTarget=n.id;}
   if(link&&n.kind!=='root'){
     const fast=makeLink(quick,n,openLabel,'focus-open-step');if(fast){fast.dataset.v4QuickOpen=n.id;quick.hidden=false;}
   }
   if(projection.packageView&&!projection.activeGroup){
     const {from,all,matching}=projection.packageView;
     const section=add(detail,'section');section.dataset.v4PackageContext=from.id;
     dual(section,'h3',['In diesem Unterthema','当前子主题']);
     dual(section,'p',[title(from)[0]+' · '+matching.length+' geprüfte Einträge',title(from)[1]+' · '+matching.length+' 项已核验内容']);
     const disclosure=add(section,'details');
     dual(disclosure,'summary',['Alle Paketinhalte ('+all.length+')','主题包全部内容（'+all.length+'）']);
     button(disclosure,['Ganzes Paket im Netz anzeigen','在网络中显示整个主题包'],()=>focusNode(n.id),{'data-v4-whole-package':''});
     const original=add(disclosure,'ul');
     for(const entry of all){
       const row=add(original,'li');
       const link=makeLink(row,entry);if(link)link.dataset.v4OriginalEntry=entry.id;
     }
   }else if(mode==='themes'&&n.kind==='package'&&!projection.activeGroup){
     dual(detail,'h3',['Alle Paketinhalte','主题包全部内容']);
     if(projection.packageOptions.length>1){
       const alternatives=add(detail,'section');alternatives.dataset.v4PackageMultiple=String(projection.packageOptions.length);
       dual(alternatives,'h4',['Mehrere passende Unterthemen','多个相关子主题']);
       const ul=add(alternatives,'ul');
       for(const ctx of projection.packageOptions)button(add(ul,'li'),title(ctx.from),
         ()=>focusNode(n.id,{packageUnder:ctx.from.id}),{'data-v4-package-under':ctx.from.id});
     }
   }
   // Native course tools are related views of already-existing content.
   // These navigation links leave the reviewed graph/edge catalogue and progress identity untouched.
   if(index.stepExpansionActive&&mode==='steps'&&projection.stepGroup){
     const family=projection.pilotView?.group;
     const rows=family?projection.pilotView.allRows:projection.stepGroup.rows;
     const helpers=stepHelpLinks({group:projection.stepGroup,family,rows,numberIds:new Set(numberGroups.flatMap(g=>g.ids))});
     if(helpers.length){
       const section=add(detail,'section');section.dataset.stepModuleHelp='';
       dual(section,'h3',['Passende Lernhilfen (freiwillig)','相关学习帮助（自愿）']);
       dual(section,'p',['Diese Hilfen zählen nicht als Lernziel.','这些学习帮助不计入学习目标。']);
       for(const target of helpers)makeLink(add(section,'p'),target,target.title,undefined,visualFocus())?.setAttribute('data-step-help',target.id);
     }
   }
   const numberRelated=numberGroups.some(g=>g.ids.includes(n.id));
   const clockRelated=n.kind==='entry'&&/^(?:lernweg-tag-(08|09|10|14)|module-termine|special-m02-l02-clock-reveal)\//u.test(n.id)
     && /Uhrzeit|halb (acht|neun)|Zeit|Beginn/i.test(title(n)[0]);
   if(!projection.stepGroup&&(n.kind==='root'||numberRelated||clockRelated)){
     const section=add(detail,'section');section.dataset.v4RelatedTools='';
     dual(section,'h3',['Verwandte Lernwerkzeuge','相关学习工具']);
     const tools=[{id:'tool:course-numbers',kind:'tool',href:'./#modul/zahlen',title:['Zahlen & Mengen','数字与数量']},
       {id:'tool:course-clock',kind:'tool',href:'./uhr/',title:['Uhrzeit','时间']}];
     for(const tool of tools)makeLink(add(section,'p'),tool);
   }
   if(!projection.stepGroup&&(n.kind==='tool'||n.kind==='verb')&&n.id.startsWith('verb:')){
     const verbId=n.id.slice(5);
     const lessons=[
       {id:'personalpronomen',de:'Personalpronomen: ich, mich, mir',zh:'人称代词：第一格、第四格和第三格',
        verbs:['sehen','fragen','besuchen','helfen','danken','antworten','geben','anmelden']},
       {id:'trennbare-verben',de:'Trennbare Verben',zh:'可分动词',
        verbs:['aufstehen','anrufen','anmelden','abholen','einkaufen','ausfüllen','ankommen','abfahren','verstehen','bezahlen','besuchen']}
     ].filter(topic=>topic.verbs.includes(verbId));
     if(lessons.length){
       const section=add(detail,'section');section.dataset.v4RelatedGrammar=verbId;
       dual(section,'h3',['Passende Grammatik','相关语法']);
       for(const topic of lessons){
         const target={id:'grammar:'+topic.id,kind:'grammar',href:'./verben/?grammatik='+encodeURIComponent(topic.id),title:[topic.de,topic.zh]};
         const grammarLink=makeLink(add(section,'p'),target);
         if(grammarLink)grammarLink.dataset.grammarTopic=topic.id;
       }
     }
   }
   if(n.progressId){add(detail,'p').id='selected-progress';refreshSelectedProgress();}
   if(n.status&&/propos|unreview|provision|neutral|ungepr|inherited|needs-content-evidence/i.test(n.status)){
     dual(detail,'p',['Zuordnung noch nicht fachlich bestätigt. Der Inhalt bleibt erreichbar.','分类尚未审核；仍可打开此内容。']);
   }else if(n.status?.includes('partial-sample')){
     dual(detail,'p',['Teilaspekt belegt, noch nicht vollständig geprüft.','仅部分主题有例证，尚未完整核验。']);
   }else if(n.status?.includes('translation-candidate')){
     dual(detail,'p',['Quellenbeispiel geprüft; chinesischer Kurztitel noch redaktionell zu prüfen.','已核验来源示例；中文标题仍需审核。']);
   }else if(n.status?.includes('source-reviewed-round2')){
     dual(detail,'p',['Geprüftes Beispiel; keine vollständige Paketfreigabe.','已核验示例；不代表整个主题包已审核。']);
   }
   const peers=(projection.stepGroup?[]:index.neighbors(n.id,{...opts,mode})).filter(row=>permit(row.node)&&displayed(row.edge,n,row.node));
   const crossLinks=peers.filter(row=>projection.byId.has(row.node.id)&&row.edges.some(e=>isCrossEdge(e)&&displayed(e,n,row.node)));
   if(projection.themeFocus){
     const own=owned(n.id), ownIds=new Set(own.map(s=>s.id)), seen=new Map();
     for(const from of own)for(const row of index.neighbors(from.id,opts)){
       if(ownIds.has(row.node.id)||row.node.kind!=='subtopic')continue;
       for(const e of row.edges)if(e.kind===SHARED_CONTEXT&&displayed(e,from,row.node)){
         seen.set(e.id,{from,to:row.node,edge:e});
       }
     }
     if(seen.size){
       note.hidden=false;
       const disclosure=add(note,'details');
       dual(disclosure,'summary',['Themenübergreifende Verbindungen ('+seen.size+')','跨主题联系（'+seen.size+'）']);
       const ul=add(disclosure,'ul');
       for(const {from,to,edge} of seen.values()){
         const li=add(ul,'li');
         dual(li,'small',title(from));
         button(li,title(to),()=>focusNode(to.id),{'data-v4-neighbor':to.id,'data-v4-shared-edge':edge.id});
         if(Array.isArray(edge.reason))dual(li,'small',edge.reason);
       }
     }
   }else if(projection.local&&crossLinks.length){
     note.hidden=false;dual(note,'h3',['Querverbindungen','关联练习']);
     const ul=add(note,'ul');
     for(const row of crossLinks){
       const li=add(ul,'li');button(li,title(row.node),()=>focusNode(row.node.id),{'data-v4-neighbor':row.node.id});
       const why=row.edges.find(e=>isCrossEdge(e)&&displayed(e,n,row.node)&&Array.isArray(e.reason));if(why)dual(li,'small',why.reason);
     }
   }
   addEdgePicker();
   if(!projection.local&&index.get('ret:v4-catalog'))button(detail,['Weitere Kursinhalte','更多课程内容'],()=>focusNode('ret:v4-catalog'));
   if(interaction.compare&&n.kind!=='root'){
     const openCatalog=button(detail,['Kurskatalog öffnen','打开课程目录'],async()=>{
       relatedCatalogInvoker=openCatalog;
       await courseCatalog.open();
       if(allowed())document.activeElement?.scrollIntoView({block:'nearest',inline:'nearest'});
     },{'data-v2-open-catalog':''});
   }
   list.hidden=!listOpen;listToggle.setAttribute('aria-expanded',String(listOpen));
   dualText(listToggle,listOpen?['Astliste schließen','关闭分支列表']:['Ast als Liste','分支列表']);
   if(listOpen)paintBranchList(n,peers);
 }
 function refreshSelectedProgress(){
   const current=sceneNode(visualFocus())??index?.get(focusId),element=$('selected-progress');
   if(element&&current?.progressId){
     const view=progress.snapshot(),records=view.records;
     const state=view.warnings?.some(w=>['storage','damaged'].includes(w))?'unknown':progressState(Object.fromEntries([...records].map(([id,r])=>[id,r.result])),current.progressId);
     const [,de,zh]=statusLabel[state];
     const copy=state!=='unknown'&&trackDue(records,current.progressId)?['Wiederholen fällig · Letztes Ergebnis: '+de,'待复习 · 上次结果：'+zh]:[de,zh];
     dualText(element,copy);
   }
 }
 function update({reset=false,previous=null,panels=true}={}){
   if(!allowed())return;
   const wasPilot=Boolean(projection?.pilotView);
   graph.toggleAttribute('data-step-track-overview',fullPreview&&stepsOverview());
   frame=observedFrame();setGeometry();setCamera(reset,previous);
   if(!canStepField())stepField=null;
   if(panels)paintPanels();
   if(wasPilot||projection?.pilotView)paintPilotNow();else paint();
   refreshAdviceForView();
 }
 function stopFocusMotion(){
   if(!focusMotion)return;
   cancelAnimationFrame(focusMotion.raf);focusMotion=null;
   delete graph.dataset.v4FocusTransition;
 }
 function beginFocusMotion(handoff){
   if(!camera||!canAnimateThemeFocus(handoff,frame,globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches))return false;
   const {point,radius,returning=false,trackId=visualFocus()}=handoff;
   const world=geometry.positions.get(trackId);
   if(!world)return false;
   const final={...camera}, initialFrame={...frame}, started=performance.now();
   // The field owns its coordinates. Do not animate the hidden global
   // camera on return to a saved field; that would record an unrelated pose.
   if(stepFieldScene())return false;
   const lens=returning?activeGraphLens():null;
   const pose=progress=>(returning?trackedBranchCameraAt:themeFocusCameraAt)({point,world,final,frame:initialFrame,progress,lens});
   const motion={raf:0,progress:0,radius,trackId,returning};focusMotion=motion;
   graph.dataset.v4FocusTransition='';camera=pose(0);
   const tick=now=>{
     if(focusMotion!==motion)return;
     if(!allowed()){stopFocusMotion();return;}
     const progress=Math.max(0,Math.min(1,(now-started)/220));
     motion.progress=focusHandoffProgress(progress);camera=pose(progress);
     if(progress>=1){stopFocusMotion();save();}
     else motion.raf=requestAnimationFrame(tick);
     paint();
   };
   motion.raf=requestAnimationFrame(tick);paint();return true;
 }
 function restore(s,{write=true,viewUI=false,returnFocus=false,afterRestore=null}={}){
   if(!allowed()||!index){afterRestore?.(false);return;}
   stopFocusMotion();
   if(fullPreview){activePointers.clear();gesture=null;}
   const {focus,frame:v,history,missing}=resolveNetworkRestore(s,id=>permit(viewNode(id)),rootFor());
   focusId=focus;
   const ui=viewUI?s?.ui:null;
   if(viewUI){
     ++uiTicket;++searchToken;results.replaceChildren();searchStatus.replaceChildren();
     query.value=ui?.query??'';queryLimit=ui?.queryLimit??40;
     searchSelection=ui?.searchId??null;listSelection=ui?.listId??null;mapSelection=ui?.mapId??null;focusOrigin=ui?.focus??null;
     cross.checked=ui?.cross===true;sequence.checked=ui?.sequence===true;setTrackFocus(ui?.selectedTrack);
   }
   stepGroupKey=mode==='steps'&&focusId===rootFor()?stepGroups()?.byGroup.get(v?.stepGroupKey)?.id??null:null;
   level=focusId===rootFor()?(stepGroupKey?2:1):v?.level??rank(viewNode(focusId));
   packageSubtopicId=contextualPackage(focusId,v?.packageSubtopicId)?.from.id??null;
   packageThemeId=!packageSubtopicId&&packageChoices(focusId,v?.packageThemeId).length>1?v.packageThemeId:null;
   const groups=v?.groupKey?packageGroups(focusId,contextualPackage(focusId,packageSubtopicId)):null;
   groupKey=groups?.groups.find(g=>g.key===v.groupKey)?.key??null;
   const branch=activePilotBranch();
   pilotGroupKey=branch?.byKey.has(v?.pilotGroupKey)?v.pilotGroupKey:null;
   pilotPage=branch&&(pilotGroupKey||fullPreview&&!v?.pilotGroupKey)?
     semanticModule.semanticPilotPage(branch,pilotGroupKey,v?.pilotPage).page:0;
   const staleGroup=Boolean(v?.groupKey&&!groupKey||v?.stepGroupKey&&!stepGroupKey||v?.pilotGroupKey&&!pilotGroupKey);
   wholeBranch=!staleGroup&&v?.wholeBranch===true;
   stack=history.filter(f=>f.mode===mode);
   listOpen=Boolean(s?.list);group.value='';stepPickerGroup=mode==='steps'&&/^stage:[1-5]$/.test(ui?.group??'')?ui.group:'';
   stepPreviewAnchor=null;stepHover=null;
   stepField=fullPreview&&stepsOverview()&&v?.layoutVersion===frameLayoutVersion()?cleanStepField(v.stepField):null;
   stepPreviewKey=stepsOverview()&&stepGroups()?.byGroup.has(v?.stepPreview)?v.stepPreview:null;clearEdge();camera=null;
   update({reset:true,previous:!staleGroup&&v?.focus===focusId?v:null});
   if(viewUI||missing||s?.missing||staleGroup){
     const copy=missing||s?.missing||staleGroup?['Der frühere Knoten ist nicht mehr verfügbar. Die nächste gültige Ansicht wurde geöffnet.','原来的节点已不可用，已打开最近的有效视图。']:
       returnFocus&&!s?.frame?['Der frühere Kartenausschnitt ist nicht verfügbar. Die Übersicht wurde geöffnet.','原来的地图位置不可用，已打开总览。']:null;
     returnNotice(copy);
   }
   if(viewUI)void restoreViewUI(ui,{v,returnFocus,write,afterRestore});
   else if(write)save();
 }
 async function restoreViewUI(ui,{v,returnFocus,write,afterRestore}){
   const ticket=uiTicket,token=frameToken,originalMode=mode;
   // Do not put old results back after a newer query, mode change, navigation,
   // or the start of a protected exam while the index is being loaded.
   if(query.value.trim())await search({saveState:false,viewTicket:ticket});
   if(!allowed()||ticket!==uiTicket||token!==frameToken||mode!==originalMode){afterRestore?.(false);return;}
   requestAnimationFrame(()=>{
     if(!allowed()||ticket!==uiTicket||token!==frameToken||mode!==originalMode){afterRestore?.(false);return;}
     if(ui&&returnFocus){
       const exact=(container,selector,key,value)=>[...container.querySelectorAll(selector)].find(node=>node.dataset[key]===value);
       const target=ui.focus==='search'?exact(results,'[data-v4-search-id]','v4SearchId',ui.searchId)??query:
         ui.focus==='list'?exact(list,'[data-v4-list-node]','v4ListNode',ui.listId)??list.querySelector('h3'):
         drawn.get(ui.mapId)?.g??drawn.get(visualFocus())?.g??$('zoom-center');
       const same=v?.viewport?.width===frame.width&&v?.viewport?.height===frame.height&&v?.layoutVersion===frameLayoutVersion();
       if(ui.listScroll!=null)list.scrollTop=ui.listScroll;
       if(ui.resultScroll!=null)results.scrollTop=ui.resultScroll;
       if(same&&ui.documentScroll!=null)window.scrollTo(0,ui.documentScroll);
       else target?.scrollIntoView({block:'nearest',inline:'nearest'});
       target?.focus({preventScroll:true});
     }
     if(write)save();
     afterRestore?.(true);
   });
 }
 function focusPaintedNode({reveal=false,listOrigin=false}={}){
   const token=frameToken;
   const move=()=>{
     if(!allowed()||token!==frameToken)return;
     if(reveal)svg.scrollIntoView({block:'nearest',inline:'nearest'});
     const target=listOrigin?(list.querySelector('h3')??listToggle):drawn.get(visualFocus())?.g??$('zoom-center');
     target?.focus({preventScroll:true});
   };
   // Semantic pilot transitions already rendered in update(). Do not defer
   // their focus handoff until a frame after the next learner interaction.
   if(projection?.pilotView&&!raf)move();else requestAnimationFrame(move);
 }
 async function focusNode(id,{keyboard=false,prior=null,fromGraph=false,packageUnder=null,handoff=null,refreshPackage=false,reveal=false}={}){
   if(!allowed())return;
   stopFocusMotion();
   const currentRoot=rootFor();
   if(id===currentRoot){reset();if(reveal)focusPaintedNode({reveal});return;}
   const last=prior??(camera&&focusId?capture():null);
   const fieldFamily=stepFieldScene()&&stepFamily(sceneNode(id));
   if(fieldFamily&&permit(fieldFamily.node)){
     nextFrame();
     if(last?.mode===mode)stack=[...stack,last].slice(-24);
     stepGroupKey=fieldFamily.parent.id;pilotGroupKey=fieldFamily.node.key;pilotPage=0;level=2;
     wholeBranch=false;clearEdge();camera=null;update({reset:true});save();
     if(keyboard||reveal)focusPaintedNode({reveal});
     return true;
   }
   const scoped=projection?.pilotView?.groups.find(n=>n.id===id);
   if(scoped&&permit(scoped)){
     if(scoped.key===pilotGroupKey)return true;
     nextFrame();
     if(last?.mode===mode)stack=[...stack,last].slice(-24);
     pilotGroupKey=scoped.key;pilotPage=0;wholeBranch=false;clearEdge();camera=null;
     update({reset:true});save();
     if(keyboard||reveal)focusPaintedNode({reveal});
     return true;
   }
   const stepVirtual=projection?.stepOverview&&projection.stepGroups.byGroup.get(id);
   if(stepVirtual&&permit(stepVirtual)){
     nextFrame();
     if(last?.mode===mode)stack=[...stack,last].slice(-24);
     stepGroupKey=stepVirtual.id;pilotGroupKey=null;pilotPage=0;level=2;wholeBranch=false;clearEdge();camera=null;
     update({reset:true});save();beginFocusMotion(handoff);
     if(keyboard||reveal)focusPaintedNode({reveal});
     return true;
   }
   const virtual=projection?.groups.find(g=>g.id===id&&g.parentId===focusId&&permit(g));
   if(virtual){
     if(virtual.key===groupKey)return true;
     nextFrame();
     if(last?.mode===mode)stack=[...stack,last].slice(-24);
     groupKey=virtual.key;wholeBranch=false;clearEdge();camera=null;
     update({reset:true});save();beginFocusMotion(handoff);
     if(keyboard||reveal)focusPaintedNode({reveal});
     return true;
   }
   return withData(true,()=>{
     const target=viewNode(id);if(!permit(target))return;
     const nextChoices=fromGraph&&projection?.nextIds.has(id)?packageChoices(id,last?.focus):[];
     const nextSubtopic=contextualPackage(id,packageUnder??(fromGraph?last?.focus:null))?.from.id??
       (nextChoices.length===1?nextChoices[0].from.id:null);
     const nextTheme=!nextSubtopic&&nextChoices.length>1?last.focus:null;
     const sameScope=packageSubtopicId===nextSubtopic&&packageThemeId===nextTheme;
     if(mode==='themes'&&isPackageId(id)&&focusId===id&&!groupKey&&camera&&
        geometry?.groupsReady===false&&groupIndex?.valid===true&&(sameScope||refreshPackage)){
       // A deliberate return can hydrate a previously flat package. Keep the
       // actual current camera and contextual scope; never redraw on fetch
       // completion alone or add a history frame for a metadata refresh.
       const same=capture();wholeBranch=false;update({previous:same});save();
       if(keyboard||reveal)focusPaintedNode({reveal});
       return;
     }
     if((focusId!==id||packageSubtopicId!==nextSubtopic||packageThemeId!==nextTheme||groupKey||stepGroupKey)&&last?.mode===mode)
       stack=[...stack,last].slice(-24);
     packageSubtopicId=nextSubtopic;packageThemeId=nextTheme;groupKey=null;stepGroupKey=null;pilotGroupKey=null;pilotPage=0;wholeBranch=false;
     focusId=id;level=rank(target);stepPickerGroup='';clearEdge();camera=null;
     update({reset:true});save();beginFocusMotion(handoff);
     if(keyboard||reveal)focusPaintedNode({reveal});
   },{groups:mode==='themes'&&isPackageId(id)});
 }
 function activateNode(n,{keyboard=false,prior=null}={}){
   if(!permit(n))return;
   const url=(isLeaf(n)||n.pilotId&&projection?.pilotView)?hrefFor(n):null;
   if(!url)return focusNode(n.id,{keyboard,prior,fromGraph:true});
   // Save the canvas that was actually visible before a leaf opened.
   if(!allowed()||hrefFor(n)!==url)return;
   saveDeparture(n.id,'map');
   location.assign(scopedHref(url));
 }
 function back({trackFocus=false}={}){
   if(!allowed()||!camera||!geometry)return;
   if(stepFieldScene()){activePointers.clear();gesture=null;stepField=null;paint();save();return;}
   const trackId=trackFocus?visualFocus():null,world=trackId&&geometry.positions.get(trackId);
   const lens=world?activeGraphLens():null;
   const point=world?toScreen(lens?lens.forward(world,camera.z):world,camera,frame):null;
   stopFocusMotion();nextFrame();
   const f=stack.pop();
   if(f){
     restore({frame:f,history:stack,list:listOpen});
     if(point)beginFocusMotion({point,trackId,radius:8,returning:true});
     return;
   }
   wholeBranch=false;camera=zoomCamera(camera,1/1.28,{x:frame.width/2,y:frame.height/2},frame,geometry.bounds,activeGraphLens());paint();save();
 }
 function zoomOut(){
   if(!allowed()||!camera||!geometry)return;
   if(stepFieldScene()){zoom(1/1.28,undefined,false);return;}
   // A semantic focus handoff can be transiently magnified. It isn't
   // a learner-operated optical zoom and keeps its exact Back action.
   if(focusMotion&&!interaction.compare){back();return;}
   const fit=initialFit().z;
   if(camera.z>fit*1.000001){
     zoom(Math.max(1/1.28,fit/camera.z),undefined,false);
   }else if(!interaction.compare)back();
 }
 function reset(){
   if(!allowed()||!index)return;
   nextFrame();group.value='';cross.checked=false;sequence.checked=false;setTrackFocus(null);
   restore({list:listOpen,history:[]});
 }
 async function switchMode(next){
   if(!allowed()||next===mode||!modes.includes(next))return;
   stopFocusMotion();
   ++uiTicket;++searchToken;
   const current=focusId, target=saved[next];save();
   await withData(Boolean((current&&current!==rootFor())||target?.frame?.level>1),()=>{
     const root=rootFor(next);
     const valid=id=>typeof id==='string'&&permit(viewNode(id,next))&&
       index.projection(next,id===root?opts:{...opts,focusId:id}).nodes.some(n=>n.id===id&&permit(n));
     const pair=(current===BONN_ENTRY||current===BONN_STEP)&&
       index.get(BONN_ENTRY)?.progressId===BONN_ENTRY&&index.get(BONN_STEP)?.progressId===BONN_ENTRY;
     const carry=pair?(next==='steps'?BONN_STEP:BONN_ENTRY):current;
     const nextState=resolveNetworkSwitch(carry,target,valid,root,{preferPrevious:true});
     mode=next;group.value='';restore(nextState,{viewUI:true});
   },{groups:next==='themes'&&(isPackageId(current)||isPackageId(target?.frame?.focus))});
 }
 function zoom(factor,point={x:frame.width/2,y:frame.height/2},allowHit=true){
   if(!allowed()||!camera||!geometry)return;
   stopFocusMotion();
   const field=stepFieldScene(), stage=field?stepField.stage:allowHit?stepFieldHit(point):null;
   if(stage&&(field||factor>1)){
     const family=field&&allowHit&&interaction.variant==='b'&&stepFamily(sceneNode(hitAt(point)));
     stepField=family?evolveStepFamily(geometry,projection.stepGroups,stepField,family.node.id,factor,point,point,frame,stepFamilies()):
       evolveStepField(geometry,projection.stepGroups,stage,stepField,factor,point,point,frame,stepFamilies(),allowHit?hitAt(point):null);
     paint();save();return;
   }
   if(stepsOverview()){stepPreviewAnchor=point;stepPreviewKey=null;}
   // Ctrl+wheel (including trackpad pinch) respects B just like a two-finger
   // gesture. Only semantic A may enter a different branch by zooming.
   if(factor>1&&allowHit&&interaction.variant!=='b'){
     const hit=pinchHit(point);
     if(hit&&hit!==visualFocus()){void focusNode(hit,{fromGraph:true});return;}
   }
   wholeBranch=false;camera=zoomCamera(camera,factor,point,frame,geometry.bounds,activeGraphLens());paint();save();
 }
 const hitAt=p=>hitNetworkTarget(drawn,p);
 function pinchContext(point){
   const hit=hitAt(point),labelled=Boolean(drawn.get(hit)?.label),local=projection?.local;
   if(stepsOverview()&&hit&&(isStepGroup(sceneNode(hit))||stepFamily(sceneNode(hit))))return {hit,mode,local,previewReady:previewReady(),labelled:false,lookAhead:true};
   const thematicGhost=Boolean(mode==='themes'&&hit&&(projection?.nextIds.has(hit)||projection?.groupedEntries.has(hit)||
     !local&&index.get(hit)?.kind==='subtopic'));
   const lookAhead=thematicGhost||projection?.nextIds.has(hit)||Boolean(mode==='themes'&&local&&hit&&hit!==visualFocus()&&!labelled);
   return {hit,mode,local,previewReady:previewReady(),labelled,lookAhead,thematicGhost};
 }
 function pinchHit(point){
   const c=pinchContext(point);
   // Keep the separate precision Ctrl+wheel shortcut on already named dots.
   return c.lookAhead&&c.labelled&&c.previewReady?c.hit:pinchFocusCandidate(c);
 }
 function pt(e){const r=svg.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
 const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 svg.addEventListener('pointerdown',e=>{
   if(!allowed()||!camera||e.button!==0)return;
   if(activePointers.size>=2){
     if(fullPreview&&gesture)gesture.cancelled=true;
     return;
   }
   stopFocusMotion();
   const p=pt(e);activePointers.set(e.pointerId,p);
   if(activePointers.size===1)gesture={start:p,original:capture(),frameToken,hit:hitAt(p),edge:e.target.closest('[data-edge-id]')?.dataset.edgeId,rail:e.target.closest('[data-step-track-rail]')?.dataset.stepTrackRail,moved:false,pinch:false};
   else{
     if(interaction.compare&&gesture.pinch){gesture.cancelled=true;return;}
     const [a,b]=activePointers.values(),center=mid(a,b),distance=Math.max(2,dist(a,b));
     const stage=stepFieldHit(center),fieldStart=stepFieldScene()?{...stepField}:null;
     const target=pinchContext(center);
     const familyTarget=interaction.variant==='b'&&fieldStart&&stepFamily(sceneNode(target.hit))?target.hit:null;
     const opticalFamily=familyTarget??(interaction.variant==='b'&&fieldStart?.familyId&&stage===fieldStart.stage?fieldStart.familyId:null);
     Object.assign(gesture,{pinch:true,target,opticalFamily,variant:interaction.variant,
       branchFit:stack.length&&(projection.local||fullPreview&&mode==='steps'&&level>1)?initialFit().z:null,
       fieldScoped:Boolean(stage||fieldStart),stage,fieldStart,fieldOrigin:center,initial:distance,distance,center,ratio:1});
   }
   try{svg.setPointerCapture(e.pointerId);}catch{/* synthetic input or pointer ended */}
 });
 svg.addEventListener('pointermove',e=>{
   if(!allowed()||!gesture||gesture.cancelled||fullPreview&&gesture.frameToken!==frameToken||!activePointers.has(e.pointerId)||!camera||!geometry)return;
   const was=activePointers.get(e.pointerId),p=pt(e);activePointers.set(e.pointerId,p);
   if(activePointers.size===2){
     wholeBranch=false;
     const [a,b]=activePointers.values(),center=mid(a,b),distance=Math.max(2,dist(a,b));
     if(gesture.fieldScoped){
       const ratio=distance/gesture.initial;
       if(gesture.opticalFamily){
         stepField=evolveStepFamily(geometry,projection.stepGroups,gesture.fieldStart,gesture.opticalFamily,ratio,gesture.fieldOrigin,center,frame,stepFamilies());
       }else if(gesture.stage===gesture.fieldStart?.stage||gesture.stage&&ratio>=1.025){
         stepField=evolveStepField(geometry,projection.stepGroups,gesture.stage,gesture.fieldStart,ratio,gesture.fieldOrigin,center,frame,stepFamilies(),gesture.target.hit);
       }else stepField=gesture.fieldStart;
       if(gesture.fieldStart&&!stepField)gesture.collapsedField=true;
       Object.assign(gesture,{center,distance,ratio,moved:true});paint();return;
     }
     const lens=activeGraphLens(),delta=distance/gesture.distance;
     const optical=interaction.variant==='b';
     let factor=optical?Math.max(delta,Math.min(gesture.original.camera.z,initialFit().z)/camera.z):delta;
     if(fullPreview&&mode==='steps'&&!optical&&gesture.branchFit){
       factor=Math.max(factor,Math.min(camera.z,gesture.branchFit*PINCH_BACK_FLOOR)/camera.z);
     }
     if(stepsOverview()){stepPreviewAnchor=center;stepPreviewKey=null;}
     const minZoom=gesture.branchFit?gesture.branchFit*PINCH_BACK_FLOOR:Infinity;
     camera=changeCamera(camera,factor,gesture.center,center,frame,geometry.bounds,lens,minZoom);
     Object.assign(gesture,{center,distance,ratio:distance/gesture.initial,moved:true});paint();
   }else if(!gesture.pinch&&(gesture.moved||dist(p,gesture.start)>interaction.panThreshold)){
     const origin=gesture.moved?was:gesture.start;gesture.moved=true;wholeBranch=false;
     const field=stepFieldScene();
     if(field){if(inStepClip(gesture.start,field.clip))stepField=panStepField(stepField,field,p.x-origin.x,p.y-origin.y);paint();return;}
     if(stepsOverview()){stepPreviewAnchor=null;stepPreviewKey=null;}
     camera=panCamera(camera,{x:p.x-origin.x,y:p.y-origin.y},frame,cameraBounds(camera));paint();
   }
 });
 function finish(e,cancel=false){
   if(!activePointers.has(e.pointerId))return;
   activePointers.delete(e.pointerId);
   if(cancel&&gesture)gesture.cancelled=true;
   if(activePointers.size)return;
   const action=gesture;gesture=null;
   if(!allowed()||!action||fullPreview&&action.frameToken!==frameToken)return;
   if(action.cancelled){
     if(fullPreview&&action.pinch&&action.frameToken===frameToken&&action.original.viewport.width===frame.width&&
        action.original.viewport.height===frame.height){
       camera=action.original.camera;stepField=cleanStepField(action.original.stepField);wholeBranch=action.original.wholeBranch===true;paint();
     }
     save();return;
   }
   if(action.pinch){
     if(interaction.variant==='b'||action.collapsedField){save();return;}
     const target=completedPinchTarget(action);
     if(target&&target!==visualFocus()){
       const world=action.target.thematicGhost||stepsOverview()?geometry.positions.get(target):null,lens=activeGraphLens();
       const fieldPoint=stepFieldScene()?.positions.get(target);
       const handoff=fieldPoint?{point:fieldPoint,radius:3.5}:world?{point:toScreen(lens?lens.forward(world,camera.z):world,camera,frame),radius:3.5}:null;
       void focusNode(target,{prior:action.original,fromGraph:true,handoff});
     }else if(!action.fieldScoped&&stack.length&&completedPinchBack(action,camera.z))back({trackFocus:true});else save();
   }else if(!action.moved&&(!interaction.compare||dist(pt(e),action.start)<=interaction.panThreshold)&&action.hit&&hitAt(pt(e))===action.hit){
     const n=sceneNode(action.hit);
     if(n&&(projection.nextIds.has(n.id)||projection.groupedEntries.has(n.id)))void focusNode(n.id,{prior:action.original,fromGraph:true});
     else if(n&&(action.hit!==visualFocus()||isLeaf(n)))void activateNode(n,{prior:action.original});
     else save();
   }else if(!action.moved&&(!interaction.compare||dist(pt(e),action.start)<=interaction.panThreshold)&&action.edge){
     const edge=projection.edges.find(v=>v.id===action.edge)??projection.stepEvidence?.find(v=>v.id===action.edge);if(edge)showEdge(edge);
   }else if(action.rail&&!action.moved&&!hitAt(pt(e))&&dist(pt(e),action.start)<=interaction.panThreshold)toggleTrack(action.rail);
   else save();
 }
 // Delegate keyed marks; repainting never reattaches listeners.
 svg.addEventListener('click',e=>{
   // Pointer input already ran above. A compatibility event must not
   // activate a second target or undo a cancelled pinch. A real keyboard
   // or assistive click has detail=0 and no pointer type.
   if(!allowed()||e.detail!==0||interaction.compare&&e.pointerType)return;
   const id=e.target.closest('[data-network-node]')?.dataset.networkNode, n=id?sceneNode(id):null;
   if(n&&drawn.has(id)){
     if(projection.nextIds.has(id)||projection.groupedEntries.has(id))void focusNode(id,{keyboard:true,fromGraph:true});
     else void activateNode(n,{keyboard:true});
   }else{
     const id=e.target.closest('[data-edge-id]')?.dataset.edgeId;
     const edge=projection.edges.find(row=>row.id===id)??projection.stepEvidence?.find(row=>row.id===id);if(edge)showEdge(edge);
   }
 });
 svg.addEventListener('keydown',e=>{
   if(!allowed())return;
   const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(dir&&stepFieldScene()){
     e.preventDefault();pagePan(...dir);return;
   }
   if(!['Enter',' '].includes(e.key))return;
   const id=e.target.closest('[data-network-node]')?.dataset.networkNode, n=id?sceneNode(id):null;
   if(!n||!drawn.has(id))return;
   e.preventDefault();
   if((e.key==='Enter'||n.pilotId&&projection.pilotView)&&!projection.nextIds.has(id)&&!projection.groupedEntries.has(id))void activateNode(n,{keyboard:true});
   else void focusNode(id,{keyboard:true,fromGraph:true});
 });
 graph.addEventListener('keydown',e=>{
   // Do not steal Escape from search, filters, links, or another page section.
   const listOrigin=list.contains(e.target);
   if(!allowed()||e.key!=='Escape'||e.defaultPrevented||!listOrigin&&!svg.contains(e.target)&&!branchTools.contains(e.target)||!camera||!geometry)return;
   if(interaction.compare&&listOrigin&&listOpen){
     e.preventDefault();closeBranchList();return;
   }
   if(selectedTrack&&mode==='steps'&&!stepFieldScene()&&!stack.length&&camera.z<=initialFit().z*1.000001){
     toggleTrack(selectedTrack);e.preventDefault();return;
   }
   if(stepFieldScene()||stack.length||camera.z>initialFit().z*1.000001||loadStatus.firstChild){
     e.preventDefault();back();focusPaintedNode({listOrigin});
   }else if(listOrigin&&listOpen){
     e.preventDefault();listOpen=false;paintPanels();listToggle.focus({preventScroll:true});save();
   }
 });
 svg.addEventListener('pointerover',e=>{
   if(!stepsOverview()||e.pointerType==='touch')return;
   const next=e.target.closest('[data-step-group-node]')?.dataset.stepGroupNode??null;
   if(next!==stepHover){stepHover=next;paint();}
 });
 svg.addEventListener('focusin',e=>{
   if(!stepsOverview())return;
   const next=e.target.closest('[data-step-group-node]')?.dataset.stepGroupNode??null;
   if(next!==stepHover){stepHover=next;paint();}
 });
 svg.addEventListener('pointerleave',()=>{if(stepHover){stepHover=null;paint();}});
 svg.addEventListener('pointerup',e=>finish(e));
 for(const t of ['pointercancel','lostpointercapture'])svg.addEventListener(t,e=>finish(e,true));
 svg.addEventListener('wheel',e=>{if(!allowed()||!e.ctrlKey)return;e.preventDefault();zoom(e.deltaY<0?1.18:1/1.18,pt(e));},{passive:false});
 zoomInButton.addEventListener('click',()=>zoom(1.28,undefined,false));zoomOutButton.addEventListener('click',zoomOut);
 $('zoom-center').addEventListener('click',()=>{
   if(!allowed()||!geometry||!camera)return;
   stopFocusMotion();
   if(stepFieldScene()){stepField={...stepField,panX:.5,panY:0};paint();save();return;}
   const point=geometry.positions.get(visualFocus());if(point){wholeBranch=false;camera=focusCamera(point,camera,frame,cameraBounds(camera));paint();save();}
 });
 $('zoom-reset').addEventListener('click',reset);
 listToggle.addEventListener('click',()=>{
   if(!allowed()||!projection)return;
   if(interaction.compare){if(listOpen)closeBranchList();else openBranchList(listToggle);return;}
   listOpen=!listOpen;paintPanels();if(listOpen)list.querySelector('h3')?.focus();save();
 });
 group.addEventListener('change',()=>{if(allowed()&&index){
   if(group.value.startsWith('stage:')){stepPickerGroup=group.value;buildOptions();save();}
   else if(group.value)void focusNode(group.value);else reset();
 }});
 picker.addEventListener('change',()=>{if(allowed()&&picker.value)void focusNode(picker.value,{keyboard:true,fromGraph:true});});
 function refreshCrossFilter(){
   if(!allowed())return;
   if(hotEdge){
     const focused=edgeNote.contains(document.activeElement);
     if(cross.checked&&!isCrossEdge(hotEdge)){clearEdge();if(focused)cross.focus({preventScroll:true});}
     else if(fullPreview&&hotEdge.originals)showEdge(hotEdge,{keyboard:focused});
   }
   const section=detail.querySelector('[data-v4-edge-picker]');if(section)fillEdgePicker(section);paint();save();
 }
 cross.addEventListener('change',refreshCrossFilter);
 sequence.addEventListener('change',()=>{if(allowed()){paint();save();}});
 document.addEventListener('lernnetz:focus-target',event=>{
   if(!allowed()||typeof event.detail!=='string'||!canOpenNetworkTarget(event.detail))return;
   const key=event.detail;
   void withData(true,()=>{
     const [set,entry,...rest]=key.split('/');const id=index.get(key)?.id??(!rest.length&&entry?index.get(JSON.stringify([set,entry]))?.id:null);
     if(id)void focusNode(id,{keyboard:true,reveal:true});
   });
 });
 let capabilitySearchModule=null;
 async function search({pageFrom=null,saveState=true,viewTicket=null}={}){
   if(!allowed())return;
   const token=++searchToken,q=query.value.trim();results.replaceChildren();searchStatus.replaceChildren();
   if(!q){if(saveState)save();return;}
   dual(searchStatus,'span',['Suche läuft …','正在搜索…']);
   try{
     if(!await requireData(true)||token!==searchToken||viewTicket!==null&&viewTicket!==uiTicket||!allowed())return;
     const semantic=semanticPilot(),pilotLabels=semantic?.labels;
     const rows=index.search(q,{...opts,mode,limit:queryLimit+1,pilotLabels}).filter(permit);
     let capabilities=0;
     if(fullPreview){
       const module=await (capabilitySearchModule??=import('./skill-network-capabilities-ui.js').catch(()=>null));
       if(token!==searchToken||viewTicket!==null&&viewTicket!==uiTicket||!allowed())return;
       capabilities=module?.appendCapabilitySearchResults?.(results,q)??0;
     }
     searchStatus.replaceChildren();dual(searchStatus,'span',rows.length||capabilities?['Treffer','搜索结果']:['Keine Treffer','未找到结果']);
     for(const n of rows.slice(0,queryLimit)){
       const li=add(results,'li');li.dataset.v4SearchRow=n.id;
       const matches=fullPreview?(semantic?.locations?.get(n.id)??[]).filter(item=>{
         const branch=semantic.branches.get(item.pilotKey);
         return (branch?.mode??(item.pilotKey==='lesen'?'steps':'themes'))===mode&&permit(branch?.parent);
       }):[];
       const annotation=fullPreview?matches.find(item=>item.pilotKey===activePilotBranch()?.key)??matches[0]:pilotLabels?.get(n.id);
       const show=button(li,n.searchTitle??visibleTitle(annotation??n),async()=>{
         searchSelection=n.id;focusOrigin='search';
         if(await showPilotResult(annotation))return;
         return focusNode(n.id,{keyboard:true,refreshPackage:true,reveal:true});
       },{'data-v4-search-id':n.id});
       show.title='Im Netz zeigen · 在网络图中显示';
       if(annotation?.pilotTitleDetails&&!annotation.pilotMapTitle)dual(li,'small',annotation.pilotTitleDetails,'pilot-source-context');
       if(n.searchEntrances||n.id==='verb:abfahren')dual(show,'small',['Im Netz zeigen','在网络图中显示']);
       if(fullPreview&&matches.length>1&&!n.searchEntrances){
         const other=add(li,'details');dual(other,'summary',['Weitere Unterthemen anzeigen','显示其他子主题']);
         for(const context of matches.filter(item=>item!==annotation)){
           const branch=semantic.branches.get(context.pilotKey);
           if(!permit(branch?.parent))continue;
           button(other,title(branch.parent),async()=>{
             searchSelection=n.id;focusOrigin='search';await showPilotResult(context);
           },{'data-v2-search-branch':branch.parent.id});
         }
       }
       if(n.searchEntrances){
         dual(li,'small',title(n),'v4-search-question');
         const paths=add(li,'div',null,'v4-search-entrances');
         for(const entrance of n.searchEntrances){
           const entry=makeLink(paths,entrance.node,entrance.label);
           if(entry)entry.dataset.v4SearchEntrance=entrance.mode;
         }
       }else{
         const action=['Öffnen','打开'],link=makeLink(li,n,action);
         if(annotation?.pilotId&&link)link.setAttribute('aria-label',[...action,...pilotName(annotation)].join(' · '));
       }
     }
     let more=null;
     if(rows.length>queryLimit&&queryLimit<4000)more=button(add(results,'li'),['Weitere Treffer','更多结果'],()=>{const from=queryLimit;queryLimit+=40;return search({pageFrom:from});});
     if(saveState)save();
     if(pageFrom!==null&&document.activeElement===document.body){
       (results.querySelectorAll('[data-v4-search-id]')[pageFrom]??more??results.querySelector('[data-v4-search-id]'))?.focus();
     }
   }catch{
     if(token!==searchToken||viewTicket!==null&&viewTicket!==uiTicket||!allowed())return;
     searchStatus.replaceChildren();dual(searchStatus,'span',['Suche vorübergehend nicht verfügbar.','搜索暂不可用。']);
     const retry=button(add(results,'li'),['Erneut suchen','重新搜索'],search);
     if(pageFrom!==null&&document.activeElement===document.body)retry.focus();
   }
 }
 const initiateSearch=()=>{
   if(!allowed())return;
   ++uiTicket;queryLimit=40;searchSelection=null;focusOrigin='search';void search();
 };
 let composing=false,ignoreComposedInput=null;
 form.addEventListener('submit',e=>{e.preventDefault();if(!composing)initiateSearch();});
 query.addEventListener('compositionstart',()=>{
   if(!fullPreview||!allowed())return;
   composing=true;ignoreComposedInput=null;++searchToken;++uiTicket;
   results.replaceChildren();searchStatus.replaceChildren();
 });
 query.addEventListener('input',e=>{
   if(e.isComposing||composing)return;
   if(ignoreComposedInput!==null){
     const same=query.value===ignoreComposedInput;ignoreComposedInput=null;
     if(same)return;
   }
   initiateSearch();
 });
 query.addEventListener('compositionend',()=>{
   if(fullPreview){composing=false;ignoreComposedInput=query.value;}
   initiateSearch();
 });
 const directory=$('verb-map-shortcuts'), verbRows=directory.querySelector('.verb-map-groups'), verbStatus=directory.querySelector('.verb-map-status');
 let verbsLoading=false,verbsReady=false;
 async function populateVerbDirectory(){
   if(!allowed()||!directory.open||verbsLoading||verbsReady)return;
   verbsLoading=true;verbRows.replaceChildren();verbStatus.replaceChildren();dual(verbStatus,'span',['Verben laden …','正在加载动词…']);
   try{
     if(!await requireData(true)||!allowed())return;
     const data=await loadVerbIndex();if(!allowed()||!directory.open)return;
     const groups=new Map(data.groups.map(g=>[g.id,{title:[g.de,g.zh],nodes:[]}]));
     groups.set('weitere',{title:['Weitere Verben','更多动词'],nodes:[]});
     for(const item of data.items){
       const n=item.kind==='verb'?index.get(item.id):null;
       if(permit(n))(groups.get(item.group)??groups.get('weitere')).nodes.push(n);
     }
     let total=0;
     for(const {title:copy,nodes} of groups.values()){
       if(!nodes.length)continue;total+=nodes.length;
       const d=add(add(verbRows,'li'),'details'), ul=add(d,'ul');
       const summary=dual(d,'summary',copy);d.prepend(summary);add(summary,'small',' '+nodes.length);
       for(const n of nodes){const li=add(ul,'li');button(li,title(n),()=>focusNode(n.id,{keyboard:true,reveal:true}),{'data-v4-directory-verb':n.id});makeLink(li,n,['Verb öffnen','打开动词']);}
     }
     verbsReady=true;verbStatus.replaceChildren();dual(verbStatus,'span',[total+' Verben im Lernnetz','网络中有 '+total+' 个动词']);
   }catch{
     if(allowed()){verbStatus.replaceChildren();dual(verbStatus,'span',['Verben konnten nicht geladen werden.','无法加载动词。']);button(add(verbRows,'li'),['Erneut laden','重新加载'],populateVerbDirectory);}
   }finally{verbsLoading=false;}
 }
 directory.addEventListener('toggle',()=>void populateVerbDirectory());
 const progress=createLearningProgress(),legacyNetwork=createNetwork();
 let adviceViewKey;
 const refreshAdvice=mountGuidance({network:legacyNetwork,add,bilingual:dual,progress,selected:()=>focusId,
   scopedHref,requiresProjection:requestedExpansion,projection:()=>index?.stepExpansionActive?index.projection('steps',opts):null,
   selectedTargets:()=>{
     if(!requestedExpansion||!index?.stepExpansionActive)return null;
     if(mode==='themes'){
       const members=projection?.pilotView?.group?.members??projection?.activeGroup?.members??
         projection?.packageView?.matchingIds??
         (projection?.packageOptions?.length?projection.packageOptions.flatMap(ctx=>[...ctx.matchingIds]):null);
       return themeRecommendationTargets(index,focusId,index.projection('steps',opts),{...opts,permit,edgeAllowed:displayed,memberIds:members});
     }
     if(!stepGroupKey)return null;
     const members=projection?.pilotView?.group?.members??stepGroups()?.byGroup.get(stepGroupKey)?.members??[];
     return [...new Set(members.map(id=>canonicalTaskId(viewNode(id)?.progressId??id)).filter(Boolean))];
   },
   onAdvice:fullPreview?(advice,snapshot)=>{
     recommendedTarget=canonicalTaskId(advice?.node.id);
     trackRecords=snapshot?.records??null;
     trackUnavailable=Boolean(snapshot?.warnings?.some(w=>['storage','damaged'].includes(w)));
     trackRecordTime=Date.now();trackTasks=new Map();trackSummaries=new Map();
     trackLegacySnapshot=trackRecords?progressSnapshotFromView(snapshot):null;
     paint();
   }:undefined,
   loadCourseRows:()=>allowed()?readJSON('inhalte/lernen/lernnetz-suche.json',{recover:false}).then(rows=>allowed()?rows.filter(permit):null).catch(()=>null):Promise.resolve(null)});
 function refreshAdviceForView(){
   const key=JSON.stringify([indexEpoch,mode,focusId,packageSubtopicId,packageThemeId,groupKey,stepGroupKey,pilotGroupKey]);
   if(adviceViewKey!==key){adviceViewKey=key;refreshAdvice();}
 }
 const courseCatalog=mountCourseCatalog({network:legacyNetwork,add,bilingual:dual});
 if(interaction.compare)$('alle-kursinhalte').addEventListener('keydown',e=>{
   if(!allowed()||e.key!=='Escape'||!relatedCatalogInvoker)return;
   e.preventDefault();$('alle-kursinhalte').open=false;
   const trigger=relatedCatalogInvoker.isConnected?relatedCatalogInvoker:detail.querySelector('[data-v2-open-catalog]');
   relatedCatalogInvoker=null;trigger?.focus();
 });
 document.querySelector('.explore-link')?.addEventListener('click',e=>{if(allowed()){$('explore-title').focus();}else e.preventDefault();});
 globalThis.addEventListener('storage',e=>{
   if(allowed()&&isLearningProgressKey(e.key)){progress.observeLegacyChange(e);refreshAdvice();refreshSelectedProgress();paint();}
 });
 const refreshGraphProgress=()=>{if(allowed()){refreshAdvice();refreshSelectedProgress();paint();}};
 globalThis.addEventListener('pageshow',refreshGraphProgress);
 globalThis.addEventListener('focus',refreshGraphProgress);
 function discardBlockedPanels(){
   if(allowed())return false;
   stopFocusMotion();cancelAnimationFrame(raf);raf=0;
   ++frameToken;++searchToken;++uiTicket;loadAbort.abort();activePointers.clear();gesture=null;stepField=null;
   delete graph.dataset.stepField;delete graph.dataset.stepFieldZoom;delete graph.dataset.stepFieldFamily;delete graph.dataset.stepFieldFamilyZoom;
   delete graph.dataset.stepTrackFocus;delete graph.dataset.stepExpansion;delete graph.dataset.stepExpansionRevision;delete graph.dataset.v4Scope;graph.removeAttribute('data-step-track-overview');
   partialStatus.hidden=true;partialStatus.replaceChildren();delete partialStatus.dataset.v4PartialReasons;delete partialStatus.dataset.fullMetadataUnavailable;
   if(trackControls)trackControls.hidden=true;
   delete graph.dataset.pilotBranch;delete graph.dataset.pilotGroup;delete graph.dataset.pilotPage;
   branchTools.hidden=true;trail.hidden=true;svg.replaceChildren();svgLayers=null;stepLegend.hidden=true;
   filterNote.hidden=true;pilotHint.hidden=true;familyOrientation.hidden=true;familyOrientation.replaceChildren();listCache.clear();currentList=null;
   quick.hidden=true;note.hidden=true;edgeNote.hidden=true;list.hidden=true;restoreNotice.hidden=true;directory.open=false;
   for(const panel of [trail,detail,quick,results,searchStatus,note,edgeNote,list,loadStatus,counts,status,
                        verbRows,verbStatus,group,picker,sequenceStatus,restoreNotice])panel.replaceChildren();
   refreshAdvice();
   return true;
 }
 const protect=e=>{if(discardBlockedPanels()){e.preventDefault();e.stopImmediatePropagation();}};
 const shell=graph.closest('[data-exam-content]');
 for(const event of ['click','auxclick','contextmenu','submit','keydown','toggle'])shell?.addEventListener(event,protect,true);
 watchExamState(discardBlockedPanels);

 document.fonts?.ready.then(()=>{
   textWidths.clear();if(!allowed()||!geometry||!camera)return;
   // Font metrics affect map geometry, not the selected learning context.
   // Keep the live relation disclosure, selection, and keyboard focus intact.
   const last=capture();geometry=null;update({previous:last,panels:!fullPreview});save();
 });
 if(interaction.compare){
   const syncFrame=()=>{if(allowed())measurePilotViewport();};
   window.visualViewport?.addEventListener('resize',syncFrame);
   window.addEventListener('resize',syncFrame);
   document.addEventListener('fullscreenchange',syncFrame);
   if(typeof ResizeObserver==='function'){
     const pilotFrameObserver=new ResizeObserver(syncFrame);
     for(const item of [toolbar,trail,familyOrientation,document.querySelector('[data-course-nav]')])if(item)pilotFrameObserver.observe(item);
   }
 }
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>{
   if(!allowed()||!camera||!geometry)return;
   const now=observedFrame();if(now.width===frame.width&&now.height===frame.height)return;
   stopFocusMotion();
   if(fullPreview){activePointers.clear();gesture=null;}
   // A responsive canvas resize is likewise not a new branch. In the full
   // map it must not replace the open native relation picker with a closed one.
   const last=capture();update({previous:last,panels:!fullPreview});save();
 }).observe(svg);
 const prior=saved[mode];
 const legacyFocus=Object.keys(saved).length===0
   ?readGraphContext(new Map(legacyNetwork.nodes.map(n=>[n.id,n])))?.selected:null;
 const wanted=prior?.frame?.focus??legacyFocus;
 const willRestore=Boolean(wanted&&wanted!=='a1-root');
 const initial=async()=>{
   const loaded=await withData(false,()=>{
     restore(willRestore?{list:prior?.list}:prior,{write:!willRestore,viewUI:!willRestore,returnFocus:returning,
       afterRestore:willRestore?null:finishInitialRestore});
     if(willRestore)void withData(true,()=>restore(prior??{focus:legacyFocus},{viewUI:true,returnFocus:returning,
       afterRestore:finishInitialRestore}),{groups:mode==='themes'&&isPackageId(wanted)}).then(ok=>{
         if(!ok)finishInitialRestore(false);
       });
   },{retry:initial});
   if(!loaded)finishInitialRestore(false);
 };
 await initial();
}
