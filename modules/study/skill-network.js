import {verbAssignment,verbZoomStart,verbZoomMax,mountDirectVerbs} from './skill-network-direct-verbs.js?v=netz32';
import {directVerbAssignment} from './skill-network-direct-verb-data.js?v=netz31';
import {focusedCrossLinks} from './skill-network-cross-links.js?v=netz27';
import {pickBaseZoomTarget,focusNames,authoredRelated} from './skill-network-exact-focus.js?v=netz26';
import {sequenceFor,searchCourse,courseSearchPageSize} from './skill-network-workflow.js?v=netz23';
import {mountCourseZoom} from './skill-network-course-zoom.js?v=netz34';
import {findVerbEntries,loadVerbIndex,verbNodes,verbRecommendations} from './skill-network-verb-module.js?v=netz34';
import {zoomBranch,entryChineseTitle} from './skill-network-course-zoom-model.js?v=netz19';
import {mountCourseCatalog} from './skill-network-catalog.js?v=netz14';
import {mapGesture,nearbyMapNodes} from './skill-network-gestures.js?v=netz31';
import {spreadAt,spreadPoint,fitSpreadZoom} from './skill-network-spread.js?v=netz18-anchored1';
import {readGraphContext,writeGraphContext} from './skill-network-context.js?v=netz31';
import {placeGraphLabels,zoomLabelThreshold,mapDotRadius} from './skill-network-labels.js?v=netz18-anchored1';
import {explainEdge,guidanceTitle} from './skill-network-guidance.js?v=lernnetz-hilfe1';
import {mountGuidance} from './skill-network-guidance-ui.js?v=lernnetz-hilfe1';
import {createLearningProgress, isLearningProgressKey} from './learning-progress-v2.js';
import {searchSkills,indexSkills,resolveSearchSubmit} from './skill-network-search.js';
import {findCapabilities} from './skill-network-capabilities-ui.js?v=netz35';
import {capabilityBacklinks} from './learning-sequence-navigation.js';
import {findTopics,learningRelatedInto} from './learning-topic-navigation.js';
import {canOpenNetworkTarget} from './exam-network-policy.js?v=netz35';
import {statusLabel,progressSnapshot,progressState} from './skill-network-progress.js?v=netz35';
import {isCrossBranch} from './skill-network-filter.js';
import {createNetwork} from './skill-network-model.js?v=netz16-sectors1';
import {focusLinks,focusView,stepFocus,showFocusRelations,focusStatus} from './skill-network-focus.js';
import {readJSON} from './assets.js';
import {retryableRead} from './skill-network-load.js';
const network=createNetwork(),{nodes,edges,groups}=network, byId=new Map(nodes.map(n=>[n.id,n]));
const crossOnly=document.querySelector('#cross-only');
const routeToggle=document.querySelector('#sequence-toggle'),routeStatus=document.querySelector('#sequence-status');
const crossEdges=edges.filter(edge=>isCrossBranch(edge,byId));
const crossNodes=new Set(crossEdges.flatMap(e=>[e.a,e.b]));
const badges=new Map();
const loadSet=retryableRead(async id=>{
 const file=await readJSON('inhalte/lernen/sets/'+id+'.json',{recover:false});
 if(!Array.isArray(file?.entries))throw Error('Invalid course set');
 return file;
});
const box=document.querySelector('#graph'), svg=box.querySelector(':scope > svg'), detail=document.querySelector('#selection');
const zoomReadout=document.querySelector('#graph-zoom-level');
const quickStep=document.querySelector('#map-quick-step');
const choices=document.querySelector('#node-picker'), groupPick=document.querySelector('#group-picker');
const add=(parent,tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;parent.append(el);return el};
const addSvg=(parent,tag,attrs={})=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);parent.append(el);return el};
const layers=addSvg(svg,'g'), edgeLayer=addSvg(layers,'g',{class:'edge-layer'}), hitLayer=addSvg(layers,'g',{'aria-hidden':'true'}), nodeLayer=addSvg(layers,'g',{class:'node-layer'}), labelLayer=addSvg(layers,'g',{class:'map-labels','aria-hidden':'true'});
const lineRefs=[],edgeByHit=new Map(),nodeRefs=new Map(),idByNode=new Map();
const directVerbLayer=mountDirectVerbs(svg,layers);
let directVerbs=null,knownVerbIndex=null,verbFocus=null,highlightedVerb=null,notedSkill=null,directVerbError=false;
const refreshDirectVerbs=retryableRead(async ()=>{
 try{
   const index=await loadVerbIndex();
   knownVerbIndex=index;directVerbs=verbAssignment(index,directVerbAssignment);notedSkill=null;directVerbError=false;paint();
   return directVerbs;
 }catch(error){directVerbError=true;if(verbFocus)paint();throw error;}
});
const directRelated=document.querySelector('#direct-node-cross-links');
function paintDirectNotes(id){
 if(id===notedSkill)return;notedSkill=id;directRelated.hidden=true;directRelated.replaceChildren();
 if(!id)return;
 const peers=focusedCrossLinks(network,id,authoredRelated(network,id));
 const studyLinks=verbNodes(knownVerbIndex,id).filter(item=>item.priority);
 if(!peers.length&&!studyLinks.length)return;
 directRelated.hidden=false;renderBilingual(directRelated,'h3',['Querverbindungen','关联练习']);
 const ul=add(directRelated,'ul');
 for(const peer of peers){
   const li=add(ul,'li'),a=renderBilingual(li,'a',namedNode(peer));a.href='./'+peer.href;
   if(peer.reason)renderBilingual(li,'p',peer.reason);
 }
 for(const item of studyLinks){
   const li=add(ul,'li'),link=renderBilingual(li,'a',item.title);link.href=item.href;link.dataset.reviewedLink=item.id;
   if(item.reason)renderBilingual(li,'p',item.reason);
 }
}
const hasDirectVerbs=id=>Object.hasOwn(directVerbAssignment,id);
function keepVerbFocus(z,exact){
 if(z<verbZoomStart){verbFocus=null;highlightedVerb=null;}
 else if(!verbFocus&&hasDirectVerbs(exact))verbFocus=exact;
 return Boolean(verbFocus);
}
function paintDirectVerbs(){
 if(!verbFocus||view.z<verbZoomStart||!directVerbs){directVerbLayer.clear();return 0;}
 const parent=byId.get(verbFocus),cards=directVerbs.bySkill.get(verbFocus);
 if(!parent||!cards||!labelled.has(parent.id)||svg.classList.contains('course-map-active')){directVerbLayer.clear();return 0;}
 return directVerbLayer.show(parent.id,spreadPoint(parent,spreadAt(view.z)),cards,highlightedVerb);
}

const defs=addSvg(svg,'defs');
const marker=addSvg(defs,'marker',{id:'sequence-arrow',viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:9,markerHeight:9,markerUnits:'userSpaceOnUse',orient:'auto'});
addSvg(marker,'path',{d:'M 1 1 L 9 5 L 1 9 Z',fill:'#a7dbff'});
const drawText=(parent,text,attrs)=>{const n=addSvg(parent,'text',attrs);n.textContent=text;return n};
function option(parent,value,label){const o=add(parent,'option',label);o.value=value;return o}
let picked='a1-root',view={x:0,y:0,z:1},canSaveContext=false;
let labelled=new Set(),focusedLabels=false,localFocus=null;
const visibleOnBase=n=>labelled.has(n.id)&&(!box.classList.contains('focus-core')||!localFocus?.context.has(n.id));
const displayTitles=new Map(), titleRequests=new Set(), failedTitles=new Set();
function retryGraphTitles(){
 for(const id of [...failedTitles])if(labelled.has(id)){failedTitles.delete(id);void fillGraphTitle(byId.get(id));}
}
function namedNode(node){
 const [de,zh]=focusNames[node.id]??displayTitles.get(node.id)??guidanceTitle(node);
 const titleZH=node.position?('第 '+node.position+' 步 · '+(byId.get(node.group)?.title?.[1]??'')):'';
 return [de,zh||titleZH];
}
function saveContext(){
 if(canSaveContext)writeGraphContext({selected:picked,group:byId.get(picked)?.group??'',cross:crossOnly.checked,view,verbFocus},byId);
}
const measureContext=document.createElement('canvas').getContext('2d');
const labelWidths=new Map();
function measureLabel(label){
 const [de,zh='']=label;
 const key=JSON.stringify([de,zh]);
 if(labelWidths.has(key))return labelWidths.get(key);
 if(!measureContext)return Math.max(Array.from(de).length*8.1,Array.from(zh).length*12.8);
 measureContext.font='700 14px system-ui';
 const first=measureContext.measureText(de).width;
 measureContext.font='600 12px system-ui';
 const width=Math.ceil(Math.max(first,measureContext.measureText(zh).width));
 labelWidths.set(key,width);
 return width;
}
function paintLabels(){
 const k=spreadAt(view.z);
 const visible=nodes.filter(visibleOnBase).map(n=>({...n,...spreadPoint(n,k),displayTitle:namedNode(n)}));
 labelLayer.replaceChildren();
 const scale=Math.min(svg.clientWidth/940,svg.clientHeight/810)*view.z;
 const labelScale=Math.max(1,Math.min(focusedLabels?3.25:2.45,scale>0?(focusedLabels?13:11)/(12*scale):1));
 const labels=placeGraphLabels(visible,{picked,focused:focusedLabels,view:{...view,...spreadPoint(view,k)},labelScale,measure:measureLabel,radius:n=>viewDotRadius(n,scale)});
 for(const {id,lines,x,y,align,width} of labels){
   if(focusedLabels||view.z>=zoomLabelThreshold)void fillGraphTitle(byId.get(id));
   const positioned=addSvg(labelLayer,'g',{'data-label-node':id,transform:'translate('+x+' '+y+') scale('+labelScale+')'});
   addSvg(positioned,'rect',{x:align==='start'?-4:4-width,y:-15,width,height:20+15*(lines.length-1),class:'map-label-hit'});
   for(const [index,line] of lines.entries())drawText(positioned,line.text,{y:15*index,'text-anchor':align,...(line.zh?{lang:'zh-Hans',class:'map-label map-label-zh'}:{class:'map-label'})});
 }
}
let badgesSnapshot;
let refreshAdvice=()=>{};
const graphProgress=()=>badgesSnapshot??=progressSnapshot();
async function fillGraphTitle(n){
 if(!n?.step?.source||displayTitles.has(n.id)||titleRequests.has(n.id)||failedTitles.has(n.id))return;
 titleRequests.add(n.id);
 try{
   const [set,id]=n.step.source, entry=(await loadSet(set)).entries.find(e=>e.id===id);
   if(!entry?.prompt)throw Error('Missing learning step title');
   const chinese=entryChineseTitle(entry);
   displayTitles.set(n.id,[entry.prompt,chinese]);
   const [,de,zh]=statusLabel[progressState(graphProgress(),n.id)];
   nodeRefs.get(n.id)?.setAttribute('aria-label',[entry.prompt,chinese,de,zh].filter(Boolean).join(' · '));
   if(labelled.has(n.id))paintLabels();
 }catch{failedTitles.add(n.id);/* Retain fallback and wait for a learner action, not another paint. */}
 finally{titleRequests.delete(n.id);}
}

for(const g of groups)option(groupPick,g.id,g.title.join(' · '));
function repopulate(group) {
 choices.replaceChildren();
 if(!group){option(choices,'a1-root','A1 · Übersicht / 总览');for(const g of groups) option(choices,g.id,g.title.join(' · '))}
 else for(const n of nodes.filter(n=>n.group===group))option(choices,n.id,(n.position?n.position+'. ':'')+n.title.filter(Boolean).join(' · '));
}
let emphasizedGroup = null;
function emphasizeMapLinks(){
 const overview=picked==='a1-root'&&!crossOnly.checked;
 const zoomed=overview&&view.z>=zoomLabelThreshold;
 box.classList.toggle('map-overview',overview&&!zoomed);
 box.classList.toggle('map-zoomed',zoomed);
 let active=null;
 if(zoomed){
   let best=Infinity;
   for(const n of nodes){
     if(!n.position||!labelled.has(n.id))continue;
     const distance=(view.x-n.x)**2+(view.y-n.y)**2;
     if(distance<best){best=distance;active=n.group;}
   }
 }
 if(active===emphasizedGroup)return;
 emphasizedGroup=active;
 for(const [edge,line] of lineRefs){
   const a=byId.get(edge.a),b=byId.get(edge.b);
   line.classList.toggle('edge-in-view',Boolean(active&&a.group===active&&b.group===active));
 }
}
let currentSpread=1;
function paintGeometry(k){
 if(k===currentSpread)return;
 currentSpread=k;
 for(const [id,g] of nodeRefs){
   const n=spreadPoint(byId.get(id),k);
   g.setAttribute('transform','translate('+n.x+' '+n.y+')');
 }
 edgeLayer.setAttribute('transform','scale('+k+')');
 hitLayer.setAttribute('transform','scale('+k+')');
 marker.setAttribute('markerWidth',9/k);
 marker.setAttribute('markerHeight',9/k);
 // Keep the arrows at the dot boundary while their layer grows.
 for(const [e,line,hit] of lineRefs){
   if(e.kind!=='sequence')continue;
   const a=byId.get(e.a),b=byId.get(e.b),dx=b.x-a.x,dy=b.y-a.y;
   const pad=9/(k*(Math.hypot(dx,dy)||1));
   for(const el of [line,hit]){
     el.setAttribute('x2',b.x-pad*dx);el.setAttribute('y2',b.y-pad*dy);
   }
 }
}
function viewDotRadius(n,scale){
 const base=mapDotRadius(n);
 return focusedLabels&&n.position&&scale>0?Math.max(base,(n.id===picked?8:5.5)/scale):base;
}
function paintFocusDots(){
 const scale=Math.min(svg.clientWidth/940,svg.clientHeight/810)*view.z;
 for(const id of labelled){
   const n=byId.get(id), g=nodeRefs.get(id);
   if(!n?.position||!g)continue;
   const r=viewDotRadius(n,scale);
   g.querySelector('.node-dot').setAttribute('r',r);
   g.querySelector('.node-hit').setAttribute('r',focusedLabels&&scale>0?Math.max(13,16/scale):13);
   const badge=badges.get(id);
   if(badge){badge.setAttribute('x',r+4);badge.setAttribute('y',-r-2);}
 }
}
function paint(){
 box.classList.toggle('focus-core',Boolean(localFocus&&!showFocusRelations(localFocus,view.z)));
 const k=spreadAt(view.z),center=spreadPoint(view,k),w=940/view.z,h=810/view.z;

 paintGeometry(k);
 svg.setAttribute('viewBox',[center.x-w/2,center.y-h/2,w,h].join(' '));
 emphasizeMapLinks();
 paintFocusDots();
 paintLabels();
 const shown=paintDirectVerbs();
 paintDirectNotes(shown?verbFocus:null);
 const n=byId.get(picked);
 const stage=verbFocus&&directVerbError?'Verben konnten nicht geladen werden. + zum Neuladen. · 动词加载失败，按 + 重试。':
   focusStatus(n,byId.get(n?.group),{shown,expanded:view.z>=zoomLabelThreshold});
 if(!zoomReadout.classList.contains('zoom-course-active')&&zoomReadout.textContent!==stage)zoomReadout.textContent=stage;
}
function zoomCandidates(atView=view){
 const matrix=layers.getScreenCTM();if(!matrix)return [];
 const k=spreadAt(atView.z);
 return nodes.filter(n=>visibleOnBase(n)&&(n.position||n.kind==='hub')).map(n=>{
   const p=spreadPoint(n,k);
   return {id:n.id,x:matrix.a*p.x+matrix.c*p.y+matrix.e,y:matrix.b*p.x+matrix.d*p.y+matrix.f};
 });
}
function zoomTarget(point=null){
 const candidates=zoomCandidates(),el=point&&document.elementFromPoint(point.x,point.y);
 const direct=el&&(labelAt(el)??idByNode.get(el.closest('.graph-node')));
 return pickBaseZoomTarget(point,candidates,{direct,selected:picked});
}
let transitionView=null,pinchTarget=null;
function enterCourseZoom(group=null,clientAnchor=null,exact=null,prior=view){
 paintDirectNotes(null);closeNearby();transitionView={...prior};
 zoomReadout.classList.add('zoom-course-active');
 for(const id of pointers){gesture.end(id,{x:0,y:0},{cancel:true});starts.delete(id)}
 pointers.clear();livePoints.clear();
 const r=svg.getBoundingClientRect();
 const n=byId.get(exact),anchor=clientAnchor?{x:clientAnchor.x-r.left,y:clientAnchor.y-r.top}:null;
 if(n?.position){courseZoom.openSkill(n.id,{anchor});return;}
 courseZoom.open(n?.kind==='hub'?n.id:group,null,{anchor});
}
function zoom(factor){
 if(factor>1&&!courseZoom.isOpen()){retryGraphTitles();if(!directVerbs)void refreshDirectVerbs().catch(()=>{});}
 if(courseZoom.isOpen()){if(factor>1)courseZoom.zoomAt();else courseZoom.back();return;}
 const target=view.z*factor,exact=factor>1?zoomTarget():null;
 const direct=keepVerbFocus(target,exact);
 if(!direct&&factor>1&&target>=4){
   const dot=zoomCandidates().find(n=>n.id===exact),r=svg.getBoundingClientRect();
   const anchor=dot&&dot.x>=r.left&&dot.x<=r.right&&dot.y>=r.top&&dot.y<=r.bottom?dot:null;
   enterCourseZoom(zoomBranch(network,picked,view),anchor,exact);return;
 }
 view.z=Math.max(.75,Math.min(direct?verbZoomMax:4,target));paint();saveContext();
}
function focusGroup(id){
 const n=byId.get(id);
 groupPick.value=id;
 repopulate(id);select(n?.id??'a1-root');
}
function openHub(n){groupPick.value=n.group??'';focusGroup(groupPick.value)}
for(const [i,e] of edges.entries()){
 const a=byId.get(e.a),b=byId.get(e.b);
 const span=Math.hypot(b.x-a.x,b.y-a.y), pad=e.kind==='sequence'?9:0;
 const endX=b.x-(b.x-a.x)*pad/span,endY=b.y-(b.y-a.y)*pad/span;
 const lineAttrs=e.kind==='sequence'?{'marker-end':'url(#sequence-arrow)'}:{};
 const el=addSvg(edgeLayer,'line',{x1:a.x,y1:a.y,x2:endX,y2:endY,...lineAttrs,class:'edge edge-'+e.kind,style:'--delay:'+((i%18)*28)+'ms'});
 const hit=addSvg(hitLayer,'line',{x1:a.x,y1:a.y,x2:endX,y2:endY,class:'edge-hit','data-edge-kind':e.kind});
 edgeByHit.set(hit,e);
 // Draw learning-link hit areas above membership when lines cross.
 if(e.kind==='member'||e.kind==='group')hitLayer.prepend(hit);
 lineRefs.push([e,el,hit]);
}
const ordered=[...nodes.filter(n=>n.kind==='step'||n.kind==='pilot'),...nodes.filter(n=>n.kind==='hub'||n.kind==='root')];
for(const n of ordered){
 const g=addSvg(nodeLayer,'g',{class:'graph-node '+n.kind,transform:'translate('+n.x+' '+n.y+')',role:'button',tabindex:n.kind==='root'||n.kind==='hub'?'0':'-1','aria-label':n.title.filter(Boolean).join(' · '),style:'--node:'+n.color});
 addSvg(g,'circle',{r:n.kind==='root'?27:n.kind==='hub'?20:13,class:'node-hit'});
 addSvg(g,'circle',{r:mapDotRadius(n),class:'node-dot'});
 const title=addSvg(g,'title');title.textContent=n.title.filter(Boolean).join(' · ');
 if(n.kind==='root')drawText(g,'A1',{y:5,'text-anchor':'middle',class:'node-caption'});
 if(n.position){
   drawText(g,String(n.position),{y:3.4,'text-anchor':'middle',class:'node-number'});
   badges.set(n.id,drawText(g,'',{x:10,y:-8,class:'node-progress','aria-hidden':'true'}));
 }
 g.addEventListener('click',()=>n.position?select(n.id):openHub(n));
 g.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();if(n.position)select(n.id);else openHub(n)}});
 nodeRefs.set(n.id,g);idByNode.set(g,n.id);
}
function renderBilingual(parent,tag,title){
 const item=add(parent,tag,title[0]);
 if(title[1]){const zh=add(item,'span',title[1],'zh');zh.lang='zh-Hans'}return item;
}
async function lookup(n,h){
 if(!n.step?.source)return;
 try {
   const [setId,entryId]=n.step.source;
   const file=await loadSet(setId);
   const e=file.entries.find(e=>e.id===entryId);
   if(e&&picked===n.id&&h.isConnected){
      h.textContent=e.prompt;const chinese=entryChineseTitle(e);if(chinese){const z=add(h,'span',chinese,'zh');z.lang='zh-Hans'}
   }
 }catch{/* the route and label stay usable */}
}
function showEdge(edge){
 const label=explainEdge(edge);
 for(const [e,line,hit] of lineRefs)for(const target of [line,hit])target.classList.toggle('edge-active',e===edge);
 let summary=detail.querySelector('.edge-summary');
 const disclosure=detail.querySelector('.focus-disclosure');
 if(disclosure)disclosure.open=true;
 if(!summary){summary=add(disclosure??detail,'section',null,'edge-summary');summary.tabIndex=-1;}
 detail.querySelector('.selection-links')?.setAttribute('open','');
 summary.replaceChildren();
 renderBilingual(summary,'h3',label.label);
 renderBilingual(summary,'p',label.reason);
 for(const id of [edge.a,edge.b]){
   const n=byId.get(id);
   const endpoint=renderBilingual(summary,'a',guidanceTitle(n));
   endpoint.href='./'+n.href;endpoint.className='open-step';
   lookupEdgeTitle(n,endpoint);
 }
 summary.focus();
}
async function lookupEdgeTitle(n,anchor,alwaysBilingual=false){
 if(!n.step?.source||n.title[1])return;
 try{
   const [setId,entryId]=n.step.source, file=await loadSet(setId), entry=file.entries.find(e=>e.id===entryId);
   if(entry&&anchor.isConnected){
      anchor.textContent=entry.prompt;
      const headingZh=entryChineseTitle(entry,alwaysBilingual?namedNode(n)[1]:'');
      if(headingZh){const z=add(anchor,'span',headingZh,'zh');z.lang='zh-Hans'}
   }
 }catch{/* fallback still links to the step */}
}
async function showVerbLinks(panel,id){
 if(!Object.hasOwn(verbRecommendations,id))return;
 try{
   const links=verbNodes(await loadVerbIndex(),id);
   if(!panel.isConnected||!links.length)return;
   panel.hidden=false;
   renderBilingual(panel,'h3',['Passende Verben und Grammatik','相关动词与语法']);
   const list=add(panel,'ul');
   for(const link of links)renderBilingual(add(list,'li'),'a',link.title).href=link.href;
 }catch{/* the course remains usable if the optional catalogue cannot load */}
}
function focusSelection(options){
 (detail.querySelector('.focus-disclosure > summary')??detail.querySelector('h2'))?.focus(options);
}
function select(id, savedView = null){
 closeNearby();
 const n=byId.get(id); if(!n)return;if(courseZoom.isOpen())courseZoom.close();picked=id;verbFocus=null;highlightedVerb=null;
 if([...choices.options].some(o=>o.value===id))choices.value=id;
 const cross=crossOnly.checked;
 const visibleEdges=cross?crossEdges:edges;
 const focused=Boolean(n.position), links=focusLinks(visibleEdges,id);
 const peers=[...new Set(Object.values(links).flat())];
 const route=routeToggle.checked&&!cross?sequenceFor(network,id):{nodes:[],edges:new Set()};
 const hasRoute=route.edges.size>0,routeIds=new Set(route.nodes.map(n=>n.id));
 const direct=new Set([id,...peers,...routeIds]);
 localFocus=focused&&!hasRoute&&!cross?stepFocus(n,links,byId):null;
 box.classList.toggle('route-mode',hasRoute);
 routeStatus.textContent=!routeToggle.checked?'':hasRoute?
   'Empfohlene Reihenfolge: '+route.nodes.length+' Schritte · 建议顺序：'+route.nodes.length+' 步':
   'Wähle einen Lernzweig oder einen Lernschritt. · 请选择学习分支或学习步骤。';
 box.classList.toggle('is-focused',focused);
 if(focused){
   groupPick.value=n.group;
   if(![...choices.options].some(o=>o.value===id))repopulate(n.group);
   choices.value=id;
 }
 const framing=hasRoute?focusView({x:route.nodes.reduce((v,p)=>v+p.x,0)/route.nodes.length,y:route.nodes.reduce((v,p)=>v+p.y,0)/route.nodes.length},route.nodes):focused?focusView(n,peers.map(other=>byId.get(other))):
   n.kind==='hub'?{x:n.x,y:n.y,z:2.38}:{x:0,y:0,z:1};
 const home=localFocus?.view??{...framing,z:framing.z<=1?framing.z:fitSpreadZoom(framing.z)};
 const staleOverview=localFocus&&savedView?.z<zoomLabelThreshold&&savedView.x===n.x&&savedView.y===n.y;
 view=savedView&&!staleOverview?savedView:home;
 failedTitles.delete(id);
 if(n.position)keepVerbFocus(view.z,n.id);
 labelled=new Set();focusedLabels=focused;
 for(const [e,el,hit] of lineRefs){
   const linked=e.a===id||e.b===id;
   el.classList.toggle('lit',linked);el.classList.toggle('faded',id!=='a1-root'&&!linked);
   el.classList.toggle('route-selected',route.edges.has(e));
   const hidden=!route.edges.has(e)&&((cross&&!isCrossBranch(e,byId))||(focused&&(!linked||!['sequence','relation'].includes(e.kind))));
   el.classList.toggle('is-hidden',hidden);
   el.classList.remove('edge-active');hit.classList.remove('edge-active');
   hit.classList.toggle('is-hidden',hidden);
   for(const element of [el,hit])element.classList.toggle('focus-reuse-edge',e.kind==='relation');
   if(linked&&!focused)direct.add(e.a===id?e.b:e.a);
 }
 for(const [other,g] of nodeRefs){
   g.classList.toggle('route-selected',routeIds.has(other));
   const hidden=focused?!direct.has(other):cross&&!crossNodes.has(other)&&other!==id;
   g.classList.toggle('is-hidden',hidden);
   if(!hidden){labelled.add(other);if(focused)void fillGraphTitle(byId.get(other));}
   g.classList.toggle('focus-context-node',Boolean(localFocus?.context.has(other)));
   g.classList.toggle('selected',other===id);
   g.classList.toggle('faded',!focused&&id!=='a1-root'&&!direct.has(other)&&byId.get(other).group!==n.group);
   g.setAttribute('aria-pressed',String(other===id));
   g.setAttribute('tabindex',!hidden&&(focused||cross||['root','hub'].includes(byId.get(other).kind))?'0':'-1');
 }
 paint();saveContext();
 detail.replaceChildren();quickStep.replaceChildren();
 quickStep.hidden=!(n.position&&canOpenNetworkTarget(n));
 const body=n.position?add(detail,'details',null,'focus-disclosure'):detail;
 if(n.position)renderBilingual(body,'summary',['Details und Lernverbindungen','详情与学习关联']);
 const heading=renderBilingual(body,'h2',displayTitles.get(n.id)??guidanceTitle(n));lookup(n,heading);
 if(!quickStep.hidden){
   const action=renderBilingual(quickStep,'a',['Übung öffnen','打开练习']);
   action.href='./'+n.href;action.className='focus-open-step';
   const [,de,zh]=statusLabel[progressState(graphProgress(),n.id)];
   renderBilingual(quickStep,'span',[de,zh]).id='quick-step-progress';
 }
 if(n.group&&n.position)renderBilingual(body,'p',[byId.get(n.group).title[0]+' · Schritt '+n.position,byId.get(n.group).title[1]+' · 第 '+n.position+' 步']);
 if(n.position){
   const [,de,zh]=statusLabel[progressState(graphProgress(),n.id)];
   renderBilingual(body,'p',[de,zh]).id='selected-progress';
 }
 if(n.description)renderBilingual(body,'p',n.description);
 if(hasRoute){
   const block=add(body,'details',null,'route-steps');block.open=true;
   renderBilingual(block,'summary',['Empfohlene Reihenfolge · '+route.nodes.length+' Schritte','建议学习顺序 · '+route.nodes.length+' 步']);
   const list=add(block,'ol');
   for(const step of route.nodes){
     const a=renderBilingual(add(list,'li'),'a',namedNode(step));a.href='./'+step.href;void lookupEdgeTitle(step,a,true);
   }
 }
 if(n.kind==='root')renderBilingual(body,'p',['Wähle einen Knoten, um Ziel und Querverbindungen zu sehen.','选择一个节点，查看学习目标和相关练习。']);
 if(n.kind!=='root'){
   const anchor=renderBilingual(body,'a',n.kind==='hub'?['Lernzweig öffnen','打开学习分支']:['Übung öffnen','打开练习']);
   anchor.href='./'+n.href;anchor.className='open-step';
 }
 if(n.position&&hasDirectVerbs(n.id)){
   const related=renderBilingual(body,'button',['Querverbindungen ansehen','查看关联练习']);
   related.type='button';related.addEventListener('click',()=>enterCourseZoom(n.group,null,n.id));
 }
 if(n.kind==='root'||n.kind==='hub'){
   const catalogueLink=renderBilingual(body,'button',n.group?['Kursinhalte dieses Lernzweigs','此分支的课程内容']:['Alle Kursinhalte','全部课程内容']);
   catalogueLink.type='button';catalogueLink.className='catalog-node-link';
   catalogueLink.addEventListener('click',()=>void courseCatalog.open(n.group));
 }
 if(n.position&&canOpenNetworkTarget(n))learningRelatedInto(body,capabilityBacklinks(n.id),add,renderBilingual);
 const verbPanel=add(body,'section',null,'selection-verb-links');verbPanel.hidden=true;void showVerbLinks(verbPanel,n.id);
 const sections=[
   ['before',['Empfohlen davor','建议先学']],
   ['after',['Empfohlen danach','建议接着学']],
   ['reuseBefore',['Darauf baut dieser Schritt auf','这一步所用到的内容']],
   ['reuseAfter',['Hier wendest du es wieder an','在这里再次运用']]
 ];
 const disclosure=add(body,'details',null,'selection-links');
 renderBilingual(disclosure,'summary',['Verbindungen anzeigen','查看连线']);
 if(!Object.values(links).some(items=>items.length))disclosure.remove();
 for(const [key,label] of sections){
   if(!links[key].length)continue;
   renderBilingual(disclosure,'h3',label);
   for(const other of links[key]){
     const target=byId.get(other),row=add(disclosure,'div',null,'edge-actions'),btn=renderBilingual(row,'button',displayTitles.get(other)??guidanceTitle(target));
     const kind=key.startsWith('reuse')?'relation':'sequence';
     const towards=key==='after'||key==='reuseAfter';
     const edge=visibleEdges.find(e=>e.kind===kind&&e.a===(towards?id:other)&&e.b===(towards?other:id));
     if(edge){const note=renderBilingual(row,'button',['Verbindung erklären','查看连线说明']);note.type='button';note.className='edge-explain';note.addEventListener('click',()=>showEdge(edge));}
     btn.type='button';
     btn.addEventListener('click',()=>{select(other);focusSelection()});
   }
 }
 if(focused&&!peers.length)renderBilingual(body,'p',['Für diesen Schritt ist noch keine direkte Lernverbindung hinterlegt.','此步骤暂未标注直接关联。']);
 if(!focused&&!cross){
   const members=visibleEdges.filter(e=>(e.kind==='group'||e.kind==='member')&&(e.a===id||e.b===id));
   if(members.length){
     const disclosure=add(body,'details');
     renderBilingual(disclosure,'summary',['Zugehörige Verbindungen','所属关系']);
     for(const edge of members){
       const target=byId.get(edge.a===id?edge.b:edge.a);
       const button=renderBilingual(disclosure,'button',guidanceTitle(target));
       button.type='button';button.addEventListener('click',()=>showEdge(edge));
     }
   }
 }
 heading.tabIndex=-1;
 refreshAdvice();
}
groupPick.addEventListener('change',()=>focusGroup(groupPick.value));
choices.addEventListener('change',()=>{const n=byId.get(choices.value);if(n?.position)select(n.id);else if(n)openHub(n)});
document.querySelector('#zoom-in').addEventListener('click',()=>zoom(1.28));
document.querySelector('#zoom-out').addEventListener('click',()=>zoom(1/1.28));
routeToggle.addEventListener('change',()=>{
 const skill=courseZoom.currentSkill();
 if(skill&&routeToggle.checked){crossOnly.checked=false;select(skill);return;}
 const scope=courseZoom.currentGroup();
 if(routeToggle.checked&&crossOnly.checked)crossOnly.checked=false;
 if(scope&&byId.has(scope)){focusGroup(scope);return;}
 select(picked);
});
crossOnly.addEventListener('change',()=>{groupPick.value='';focusGroup('')});
document.querySelector('#zoom-center').addEventListener('click',()=>courseZoom.isOpen()?courseZoom.center():select(picked));
document.querySelector('#zoom-reset').addEventListener('click',()=>{crossOnly.checked=false;routeToggle.checked=false;groupPick.value='';repopulate('');select('a1-root',{x:0,y:0,z:1})});
const chooser=document.querySelector('#nearby-choices');
const gesture=mapGesture(spreadAt,verbZoomMax), starts=new Map();
const pointers=new Set(), livePoints=new Map();
function closeNearby(focusBack=false){
 if(!chooser||chooser.hidden)return;
 chooser.hidden=true;
 chooser.replaceChildren();
 if(focusBack)document.querySelector('#zoom-center').focus();
}
function pickFromMap(id){
 const node=byId.get(id);
 if(node?.position)select(id);else if(node)openHub(node);
 focusSelection({preventScroll:true});
}
function offerNearby(matches){
 closeNearby();
 chooser.hidden=false;
 const title=renderBilingual(chooser,'h3',['Welchen Lernschritt meinst du?','你想选择哪个学习步骤？']);
 title.id='nearby-choices-title';title.tabIndex=-1;
 const list=add(chooser,'ul');
 for(const {id} of matches){
   const node=byId.get(id),item=add(list,'li');
   const button=renderBilingual(item,'button',namedNode(node));
   button.type='button';
   button.addEventListener('click',()=>pickFromMap(id));
   if(node.step?.source)void lookupEdgeTitle(node,button,true);
 }
 const cancel=renderBilingual(chooser,'button',['Abbrechen','取消']);
 cancel.type='button';cancel.addEventListener('click',()=>closeNearby(true));
 title.focus();
}
const labelAt=el=>el?.closest('[data-label-node]')?.getAttribute('data-label-node');
function finishTap(e,start){
 const hit=document.elementFromPoint(e.clientX,e.clientY);
 if(!hit||!svg.contains(hit))return;
 const verb=hit.closest('[data-direct-verb]');
 if(start.verb||verb){
   if(start.verb&&verb===start.verb)location.assign(verb.getAttribute('href'));
   return;
 }
 const label=labelAt(hit);
 if(label){
   if(label===start.label)pickFromMap(label);
   return;
 }
 if(start.label)return;
 const point={x:e.clientX,y:e.clientY}, matrix=layers.getScreenCTM();
 if(!matrix)return;
 const k=spreadAt(view.z);
 const visible=nodes.filter(visibleOnBase).map(n=>{
   const p=spreadPoint(n,k);
   return {id:n.id,x:matrix.a*p.x+matrix.c*p.y+matrix.e,y:matrix.b*p.x+matrix.d*p.y+matrix.f};
 });
 const touch=e.pointerType==='touch'||e.pointerType==='pen';
 const matches=nearbyMapNodes(point,visible,{radius:touch?21:12,gap:touch?8:6});
 const actual=idByNode.get(hit.closest('.graph-node'));
 if(matches.length>1){offerNearby(matches);return;}
 if(actual&&actual===start.node){pickFromMap(actual);return;}
 const edge=edgeByHit.get(hit);
 if(edge&&edge===start.edge){showEdge(edge);return;}
 if(!edge&&matches.length===1){
   const n=matches[0], within=nearbyMapNodes(start.point,[n],{radius:touch?21:12});
   if(within.length)pickFromMap(n.id);
 }
}
chooser.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeNearby(true)}});
const point=e=>({x:e.clientX,y:e.clientY});
// The map handles physical pointer clicks itself. Keyboard/assistive clicks
// carry zero detail and remain free to reach the node's own click handler.
svg.addEventListener('click',e=>{if(e.detail!==0&&!e.target.closest('[data-map-course-node]')){e.preventDefault();e.stopPropagation();}},true);
svg.addEventListener('pointerdown',e=>{
 if(courseZoom.isOpen()||e.button!==0)return;
 const p=point(e), node=idByNode.get(e.target.closest('.graph-node'));
 starts.set(e.pointerId,{point:p,node,label:labelAt(e.target),edge:edgeByHit.get(e.target),verb:e.target.closest('[data-direct-verb]')});
 pointers.add(e.pointerId);livePoints.set(e.pointerId,p);
 if(pointers.size===1)pinchTarget=null;
 if(pointers.size===2){retryGraphTitles();if(!directVerbs)void refreshDirectVerbs().catch(()=>{});const [a,b]=livePoints.values();pinchTarget=zoomTarget({x:(a.x+b.x)/2,y:(a.y+b.y)/2});}
 gesture.begin(e.pointerId,p);
 try{svg.setPointerCapture(e.pointerId);}catch{/* still handles events over the map */}
});
svg.addEventListener('pointermove',e=>{
 if(!gesture.has(e.pointerId))return;
 livePoints.set(e.pointerId,point(e));
 const next=gesture.move(e.pointerId,point(e),view,svg.getBoundingClientRect());
 if(next!==view){
   const deeper=pointers.size===2&&next.z>view.z&&next.z>=verbZoomStart;
   const previous=view;
   let pivot=null,exact=null;
   if(deeper){const [a,b]=livePoints.values();pivot={x:(a.x+b.x)/2,y:(a.y+b.y)/2};exact=pinchTarget??zoomTarget(pivot);}
   const direct=keepVerbFocus(next.z,exact);
   const deepen=deeper&&!direct&&view.z<4&&next.z>=4;
   closeNearby();view=next;paint();
   if(deepen){
     const dot=zoomCandidates().find(n=>n.id===exact),r=svg.getBoundingClientRect();
     const anchor=dot&&dot.x>=r.left&&dot.x<=r.right&&dot.y>=r.top&&dot.y<=r.bottom?dot:pivot;
     enterCourseZoom(zoomBranch(network,picked,view),anchor,exact,previous);
   }
 }
});
function finishPointer(e,cancel=false){
 pointers.delete(e.pointerId);livePoints.delete(e.pointerId);
 const result=gesture.end(e.pointerId,point(e),{cancel});
 if(!result)return;
 const start=starts.get(e.pointerId);starts.delete(e.pointerId);
 if(result.tap&&start&&!courseZoom.isOpen())finishTap(e,start);
 else if(!result.remaining)saveContext();
}
svg.addEventListener('pointerup',e=>finishPointer(e));
for(const type of ['pointercancel','lostpointercapture'])svg.addEventListener(type,e=>finishPointer(e,true));
const courseZoom=mountCourseZoom({network,host:document.querySelector('#zoom-course'),graph:svg,base:layers,zoomReadout:zoomReadout,skillName:namedNode,bilingual:renderBilingual,add,onExit:()=>{zoomReadout.classList.remove('zoom-course-active');if(transitionView){view=transitionView;transitionView=null;}else if(view.z>=4)view.z=3.65;paint();saveContext()}});
document.querySelector('#zoom-courses').addEventListener('click',()=>{
 paintDirectNotes(null);closeNearby();zoomReadout.classList.add('zoom-course-active');courseZoom.switchView(zoomBranch(network,picked,view));
});
const courseCatalog=mountCourseCatalog({network,add,bilingual:renderBilingual});
const restored=readGraphContext(byId);
if(restored){crossOnly.checked=restored.cross;groupPick.value=restored.group;repopulate(restored.group);select(restored.selected,restored.view);if(restored.verbFocus)keepVerbFocus(view.z,restored.verbFocus);}
else focusGroup('');
canSaveContext=true;
saveContext();
courseZoom.restore();
if(courseZoom.isOpen())zoomReadout.classList.add('zoom-course-active');
if(typeof ResizeObserver==='function')new ResizeObserver(()=>{paintFocusDots();paintLabels();paintDirectVerbs();}).observe(svg);
void refreshDirectVerbs().catch(()=>{});
async function showVerbAtLearningStep(id){
 const parentId=(directVerbs??await refreshDirectVerbs()).byVerb.get(id);
 const parent=byId.get(parentId);
 if(!parent)return false;
 crossOnly.checked=false;routeToggle.checked=false;
 select(parent.id,{x:parent.x,y:parent.y,z:verbZoomStart+.24});
 highlightedVerb=id;paint();saveContext();
 directVerbLayer.focus(id);return true;
}
document.querySelector('.explore-link').addEventListener('click',event=>{
 event.preventDefault();document.querySelector('#explore-title').focus();
});
const guidanceProgress=createLearningProgress();
let courseIndex=null;
refreshAdvice=mountGuidance({network,add,bilingual:renderBilingual,progress:guidanceProgress,
 selected:()=>picked,loadCourseRows:courseRows});

function refreshBadges(){
 const snapshot=badgesSnapshot=progressSnapshot();
 refreshAdvice();
 for(const [id,badge] of badges){
   const state=progressState(snapshot,id), [icon,de,zh]=statusLabel[state];
   badge.textContent=icon;
   badge.setAttribute('data-state',state);
   const name=(displayTitles.get(id)??byId.get(id).title).filter(Boolean).join(' · ');
   nodeRefs.get(id).setAttribute('aria-label',name+' · '+de+' · '+zh);
 }
 for(const current of document.querySelectorAll('#selected-progress,#quick-step-progress')){const [,de,zh]=statusLabel[progressState(snapshot,picked)];current.textContent=de;const c=add(current,'span',zh,'zh');c.lang='zh-Hans';}
}
refreshBadges();
window.addEventListener('pageshow',refreshBadges);
window.addEventListener('hashchange',()=>setTimeout(refreshAdvice,0));
window.addEventListener('storage',event=>{
 if(!isLearningProgressKey(event.key))return;
 guidanceProgress.observeLegacyChange(event);
 refreshBadges();
});

const searchForm=document.querySelector('#graph-search'), field=document.querySelector('#search-input'),
 searchStatus=document.querySelector('#search-status'), results=document.querySelector('#search-results');
let searchVersion=0;
function skillRows(){
 // Reuse successful sets through loadSet, but never freeze an incomplete index.
 return indexSkills(nodes,loadSet);
}
function courseRows(){
 if(!courseIndex)courseIndex=readJSON('inhalte/lernen/lernnetz-suche.json',{recover:false}).then(rows=>{
   const words=list=>Array.isArray(list)&&list.every(text=>typeof text==='string');
   if(!Array.isArray(rows)||rows.some(row=>typeof row?.id!=='string'||!words(row.path)||!words(row.context)||
     !words(row.title)||!row.title[0]))throw Error('Invalid catalogue search index');
   return rows;
 }).catch(()=>{courseIndex=null;return null});
 return courseIndex;
}
function openCourseResult(row){
 closeNearby();zoomReadout.classList.add('zoom-course-active');
 courseZoom.reveal(row.path,row.id);
 svg.scrollIntoView({behavior:'auto',block:'nearest'});
}

const verbDirectory=document.querySelector('#verb-map-shortcuts');
function enterVerbMap(path,id=null){
 paintDirectNotes(null);closeNearby();zoomReadout.classList.add('zoom-course-active');
 courseZoom.reveal(path,id);
 svg.scrollIntoView({behavior:'auto',block:'nearest'});
}
let directoryLoading=false;
verbDirectory.addEventListener('toggle',async()=>{
 const list=verbDirectory.querySelector('.verb-map-groups'),status=verbDirectory.querySelector('.verb-map-status');
 if(!verbDirectory.open||directoryLoading||list.children.length)return;
 directoryLoading=true;status.textContent='Verben werden geladen … · 正在加载动词…';
 try{
   const branches=await courseZoom.listVerbBranches();
   status.textContent=branches.reduce((n,b)=>n+b.count,0)+' Verben in der Netzansicht · 网络图中的动词';
   for(const row of branches){
     const button=renderBilingual(add(list,'li'),'button',row.title);
     button.type='button';add(button,'small',row.count+' Verben · '+row.count+' 个动词');
     button.addEventListener('click',()=>enterVerbMap(row.path));
   }
 }catch{status.textContent='Nicht verfügbar. Schließe die Liste und öffne sie erneut. · 暂不可用，请关闭后重新打开。';}
 finally{directoryLoading=false;}
});
function titleFor(result){
 return result.node.title[1]?result.node.title:[result.entry?.prompt??result.node.title[0],result.entry?entryChineseTitle(result.entry,namedNode(result.node)[1]):namedNode(result.node)[1]];
}
function openResult(id){
 crossOnly.checked=false;
 select(id);
 focusSelection();
}
// Capabilities reuse the same graph focus and the existing catalog resolver.
document.addEventListener('lernnetz:focus-target',async event=>{
 const target=event.detail;
 if(typeof target!=='string'||!canOpenNetworkTarget(target))return;
 if(byId.has(target)){if(!canOpenNetworkTarget(byId.get(target)))return;openResult(target);svg.scrollIntoView({block:'nearest'});return;}
 const parts=target.split('/');
 if(parts.length!==2||parts.some(part=>!/^[-a-z0-9]+$/.test(part)))return;
 const rows=await courseRows();
 const row=rows?.find(item=>item.id===JSON.stringify(parts));
 if(row&&canOpenNetworkTarget(row))openCourseResult(row);
});
// Latest request wins when the learner types while content is loading.
async function find({enter=false,coursePage=0,focusPage=false}={}){
 const token=++searchVersion, q=field.value.trim();
 results.replaceChildren();searchStatus.textContent='';
 if(!q)return;
 searchStatus.textContent='Suche läuft … · 正在搜索…';
 const [rows,verbIndex,skillIndex]=await Promise.all([courseRows(),loadVerbIndex().catch(()=>null),skillRows()]);
 if(token!==searchVersion)return;
 const offset=coursePage*courseSearchPageSize;
 const matches=rows?searchCourse(rows,q,courseSearchPageSize,offset):{count:0,items:[]};
 const direct=matches.items;
 const verbHits=findVerbEntries(verbIndex,q);
 const capabilityHits=findCapabilities(q);
 const topicHits=findTopics(rows,q);
 const skillMatches=searchSkills(q,skillIndex),fromSkills=skillMatches.slice(0,6);
 const total=matches.count+skillMatches.length+verbHits.count+capabilityHits.count+topicHits.count;
 const displayed=direct.length+fromSkills.length+verbHits.items.length+capabilityHits.items.length+topicHits.items.length;
 const unavailable=(!rows||!verbIndex||skillIndex.some(row=>row.unavailable));
 searchStatus.textContent=(total?total+' Treffer · '+total+' 项结果'+(total>displayed?' · '+displayed+' angezeigt · 显示 '+displayed+' 项':''):
   unavailable?'Keine Treffer in den geladenen Inhalten · 已加载的内容没有结果':'Keine Treffer · 未找到结果')+
   (unavailable?' · Einige Inhalte konnten nicht geladen werden. · 部分内容加载失败。':'');
 if(unavailable){
   const retry=renderBilingual(add(results,'li'),'button',['Erneut suchen','重新搜索']);
   retry.type='button';retry.addEventListener('click',()=>void find());
 }
 for(const row of capabilityHits.items){
   const li=add(results,'li');
   const link=renderBilingual(li,'a',row.title);link.href=row.href;link.className='capability-search-result';
   add(link,'small','Fähigkeit · 能力');
 }
 for(const row of topicHits.items){
   const link=renderBilingual(add(results,'li'),'a',row.title);
   link.href=row.href;link.className='capability-search-result';
   add(link,'small','Themenmodul · 主题模块');
 }
 for(const row of verbHits.items){
   const li=add(results,'li',null,row.kind==='verb'?'verb-search-row verb-search-map':'verb-search-row');
   const link=renderBilingual(li,'a',row.title);
   link.href=row.href;link.className='verb-search-result';link.dataset.verbSearchId=row.id;
   add(link,'small',row.kind==='verb'?'Verbkarte · 动词卡':'Grammatikübung · 语法练习');
   if(row.kind==='verb'){
     const show=renderBilingual(li,'button',['Im Netz zeigen','在网络图中显示']);
     show.type='button';show.dataset.showVerbInMap=row.id;
     show.setAttribute('aria-label',row.title[0]+' im Netz zeigen · 在网络图中显示 '+row.title[1]);
     show.addEventListener('click',async()=>{
       try{
         if(await showVerbAtLearningStep(row.id)){
           closeNearby();
           svg.scrollIntoView({behavior:'auto',block:'nearest'});
         }
         else searchStatus.textContent='Kein Lernknoten verknüpft. · 尚未关联学习节点。';
       }catch{searchStatus.textContent='Netzansicht gerade nicht verfügbar. Tippe erneut zum Laden. · 网络图暂不可用，请再次点击重试。';}
     });
   }
 }
 if(matches.count){
   const heading=renderBilingual(add(results,'li'),'h3',['Kursaufgaben','课程练习']);
   heading.tabIndex=-1;
   for(const row of direct){
     const button=renderBilingual(add(results,'li'),'button',row.title);
     button.type='button';button.dataset.courseSearchId=row.id;
     add(button,'small',row.context.slice(0,2).filter(Boolean).join(' · '));
     button.addEventListener('click',()=>openCourseResult(row));
   }
   if(matches.count>courseSearchPageSize){
     const actions=add(results,'li',null,'search-page-actions');
     const range=(offset+1)+'–'+Math.min(offset+courseSearchPageSize,matches.count);
     renderBilingual(actions,'p',[range+' von '+matches.count,range+' / '+matches.count+' 项']);
     for(const [page,title] of [[coursePage-1,['Zurück','上一页']],[coursePage+1,['Weitere Treffer','更多结果']]]){
       if(page<0||page*courseSearchPageSize>=matches.count)continue;
       const button=renderBilingual(actions,'button',title);button.type='button';
       button.addEventListener('click',()=>void find({coursePage:page,focusPage:true}));
     }
   }
   if(focusPage)heading.focus();
 }
 if(fromSkills.length)renderBilingual(add(results,'li'),'h3',['Lernschritte im Netz','网络中的学习步骤']);
 for(const hit of fromSkills){
   const button=renderBilingual(add(results,'li'),'button',titleFor(hit));
   button.type='button';button.dataset.skillSearchId=hit.node.id;
   const group=byId.get(hit.node.group);if(group)add(button,'small',group.title.join(' · '));
   button.addEventListener('click',()=>openResult(hit.node.id));
 }
 if(enter){
   const target=resolveSearchSubmit(q,[
     {kind:'cap',...capabilityHits},{kind:'topic',...topicHits},{kind:'verb',...verbHits},{kind:'course',...matches},
     {kind:'skill',count:skillMatches.length,items:fromSkills.map(hit=>({id:hit.node.id,title:titleFor(hit)}))}
   ],unavailable);
   if(target?.kind==='cap'||target?.kind==='topic')location.hash=target.row.href;
   else if(target?.kind==='verb')location.assign(target.row.href);
   else if(target?.kind==='course')openCourseResult(target.row);
   else if(target?.kind==='skill')openResult(target.row.id);
   else{searchStatus.tabIndex=-1;searchStatus.focus();}
 }

}
searchForm.addEventListener('submit',event=>{event.preventDefault();void find({enter:true});});
field.addEventListener('input',event=>{if(!event.isComposing)void find();});
field.addEventListener('compositionend',()=>void find());
