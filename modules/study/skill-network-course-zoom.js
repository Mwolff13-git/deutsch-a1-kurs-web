import {bilingualGraphText} from './skill-network-language.js';
import {loadVerbIndex,verbNodes,verbRecommendations} from './skill-network-verb-module.js?v=netz34';
import {verbBacklinks,referenceAt} from './skill-network-reference-zoom.js?v=netz34';
import {directVerbAssignment} from './skill-network-direct-verb-data.js?v=netz31';
import {attachVerbBranches,verbBranches} from './skill-network-verb-tree.js?v=netz30';
import {authoredRelated} from './skill-network-exact-focus.js?v=netz26';
import {focusedCrossLinks} from './skill-network-cross-links.js?v=netz27';
import {entryBranch,hasAvailableEntryLinks} from './skill-network-entry-links.js?v=lernnetz-ausbau1';
import {canOpenNetworkTarget,canUseNetwork} from './exam-network-policy.js';
import {directEntryHref} from './skill-network-catalog-model.js?v=netz14';
import {mountInMap} from './skill-network-course-detail-map.js?v=netz34';
import {readJSON} from './assets.js';
import {validateCatalogue,validateSet} from './model.js';
import {createCourseZoom,entriesInZoom,entryChineseTitle,zoomPath} from './skill-network-course-zoom-model.js?v=netz19';
import {mountBranchEdges} from './skill-network-course-branch.js?v=netz20';
import {capabilityBacklinks} from './learning-sequence-navigation.js';
import {learningRelatedInto,topicHref,topicNavigation} from './learning-topic-navigation.js';
import {restoreCourseContext} from './skill-network-course-context.js';
const key='a1-kurs-inhaltszoom-v1';
const level={
 root:['Bereiche','课程领域'],group:['Themenpakete','主题包'],bundle:['Sammlungen','主题集合'],
 alias:['Verknüpfte Sammlungen','关联主题集合'],collection:['Einträge oder Teilbereiche','条目或分组'],
 page:['Einzelne Karten und Übungen','单张学习卡与练习'], verbRoot:['Verbthemen','动词主题'],
 verbTopic:['Verben des Themas','主题动词'],verbPage:['Einzelne Verben','单个动词']
};
// A geometric zoom should not pick a distant or offscreen child just because
// it is the nearest. Explicit controls can still use the nearest visible dot.
export function nearestVisibleChild(children,point,viewport,{radius=Infinity}={}){
 let selected=null,best=radius;
 for(const {child,x,y} of children){
   if(x<viewport.left||x>viewport.right||y<viewport.top||y>viewport.bottom)continue;
   const distance=Math.hypot(x-point.x,y-point.y);
   if(distance<=best&&(!selected||distance<best)){selected=child;best=distance;}
 }
 return selected;
}
export function mountCourseZoom({network,host,graph,base,zoomReadout,skillName,bilingual,add,onExit}){
 const breadcrumbs=host.querySelector('.zoom-course-crumbs'), title=host.querySelector('h3');
 const notes=document.querySelector('#skill-related-notes');
 const canvas=host.querySelector('.zoom-course-canvas'), status=host.querySelector('.zoom-course-status');
 const toggle=document.querySelector('#zoom-courses');
 const retryArea=add(zoomReadout.parentElement,'div',null,'course-data-retry');
 retryArea.hidden=true;
 const skills=new Map(network.nodes.filter(n=>n.position).map(n=>[n.id,n]));
 let skillId=null,skillStack=[],entryId=null,entryStack=[],setsById=new Map();
 let verbId=null,reverseFrames=[],returnFocus=null,savedPose=null,retryInMap=false,verbCatalogue=null,verbUnavailable=false;
 let tree=null,loading=null,verbPaths=null,active=false,ids=[],serial=0,afterEntry=false,mode='map',highlight=null;
 let stopEdges=()=>{};
 const pending=new Map();
 const inMap=mountInMap(graph,base,{
   choose:id=>choose(id,inMap.anchorOf(id)),back,openEntry:()=>{afterEntry=true;save()},zoomAt
 });
 function showMode(){
   const list=active&&mode==='list';
   host.hidden=!list;graph.toggleAttribute('hidden',list);
   inMap.activeState(active&&!list);
   toggle.setAttribute('aria-expanded',String(list));
   bilingualGraphText(toggle,...(list?['Zurück zum Netz','返回学习网络']:['Ast als Liste','分支列表']),{separator:' '});
 }
 function switchView(group=null){
   if(!active){open(typeof group==='string'?group:null,null,{view:'list'});return;}
   mode=mode==='list'?'map':'list';showMode();save();void draw(mode==='list');
 }

 const save=()=>{
   try{sessionStorage.setItem(key,JSON.stringify({ids,afterEntry,mode,highlight,skillId,skillStack,entryId,entryStack,verbId,reverseFrames,pose:afterEntry&&mode==='map'?inMap.snapshot():null}));}catch{/* optional */}
 };
 const setStatus=(de='',zh='')=>bilingualGraphText(status,de,zh);
 const setZoom=(de='',zh='')=>bilingualGraphText(zoomReadout,de,zh);
 function load(){
   if(tree)return Promise.resolve(tree);
   if(!loading)loading=readJSON('inhalte/lernen/katalog.json',{recover:false}).then(validateCatalogue)
     .then(sets=>{
       sets=sets.filter(set=>canOpenNetworkTarget(set));
       setsById=new Map(sets.map(set=>[set.id,set]));
       return tree=createCourseZoom(sets,network);
     }).finally(()=>{loading=null});
   return loading;
 }
 function loadSet(set){
   if(!pending.has(set.id)){
     const p=readJSON('inhalte/lernen/sets/'+set.file,{recover:false}).then(data=>validateSet(data,set));
     pending.set(set.id,p);
     p.catch(()=>{if(pending.get(set.id)===p)pending.delete(set.id)});
   }
   return pending.get(set.id);
 }
 function button(parent,text,handler,cls){
   const b=bilingual(parent,'button',text);b.type='button';if(cls)b.classList.add(cls);
   b.addEventListener('click',handler);return b;
 }
 function pathTo(next,{focus=true,anchor=null,found=null}={}){
   savedPose=null;ids=next;entryId=null;entryStack=[];verbId=null;reverseFrames=[];highlight=found;afterEntry=false;save();void draw(focus,anchor);
 }
 function addNode(parent,item,{select=null,role='child',index=0,parentId=''}={}){
   const action=add(parent,item.href?'a':'button',null,'zoom-branch-node zoom-branch-'+role);
   action.dataset.courseNode=item.id;
   if(item.relation)action.dataset.courseRelation='related';
   if(role!=='hub'&&(item.relation||item.verbRelation)&&(!item.href||['verb','grammar'].includes(item.kind)))action.dataset.referenceZoom=item.id;
   if(item.type==='entry')action.dataset.catalogueLeaf='';
   if(item.reason)action.setAttribute('aria-label',[...item.title,...item.reason].join(' · '));
   if(parentId)action.dataset.parentNode=parentId;
   if(item.href){
     action.href=item.href;action.dataset.zoomEntry=item.id;
     action.addEventListener('click',()=>{afterEntry=true;save()});
   }else{
     action.type='button';action.addEventListener('click',select);
     if(role==='child')action.dataset.zoomChild=item.id;
   }
   const dot=add(action,'span',null,'zoom-branch-dot');dot.setAttribute('aria-hidden','true');
   const label=add(action,'span',null,'zoom-branch-label');
   const de=add(label,'span',item.title[0],'zoom-branch-de');de.lang='de';
   if(item.title[1]){const zh=add(label,'span',item.title[1],'zoom-branch-zh');zh.lang='zh-Hans';}
   action.style.setProperty('--node-color',role==='hub'?'#a7dbff':['#86efd3','#8cbdff','#ffc179','#c6abff'][index%4]);
   return dot;
 }
 function drawBranch(path,items){
   const parent=path.at(-1), pathIds=path.slice(1).map(n=>n.id);
   const surface=add(canvas,'div',null,'zoom-branch-surface');
   surface.dataset.activeBranch=parent.id;
   const root=add(surface,'div',null,'zoom-branch-anchor');
   const hub=addNode(root,parent,{role:'hub',select:back,parentId:path.at(-2)?.id});
   if(!parent.href)root.firstElementChild.setAttribute('aria-label',parent.title.join(' · ')+' · Eine Ebene zurück · 返回上一级');
   const list=add(surface,'ul',null,'zoom-branch-children');
   const points=items.map((child,index)=>addNode(add(list,'li'),child,{
     index,parentId:parent.id,select:()=>choose(child.id)
   }));
   stopEdges=mountBranchEdges(surface,hub,points);
   const siblings=path.at(-2)?.children.filter(n=>n.id!==parent.id);
   if(siblings?.length){
     const other=add(canvas,'div',null,'zoom-branch-siblings');
     bilingual(other,'p',['Weitere Äste auf dieser Ebene','同一级的其他分支']);
     const row=add(other,'div',null,'zoom-branch-sibling-row');
     for(const sibling of siblings)addNode(row,sibling,{role:'sibling',select:()=>pathTo([...pathIds.slice(0,-1),sibling.id])});
   }
 }
 function showVerbRetry({blocking=false}={}){
   retryInMap=blocking;
   retryArea.replaceChildren();retryArea.hidden=false;
   if(mode==='map')bilingualGraphText(zoomReadout,'Verben konnten nicht geladen werden.','动词加载失败。',{append:true});
   else setStatus('Verben konnten nicht geladen werden.','动词加载失败。');
   button(retryArea,['Verben erneut laden','重新加载动词'],()=>{
     verbUnavailable=false;void draw(true);
   });
   if(blocking)offerPageReload();
 }
 function offerPageReload(){
   button(retryArea,['Seite neu laden','重新加载页面'],()=>{
     // Fetch a new HTML entry point if this pinned release no longer has the asset.
     const url=new URL(location.href);
     url.searchParams.set('lernnetz-neu',String(Date.now()));
     location.replace(url.href);
   });
 }
 function showCourseRetry(){
   retryInMap=mode==='map';
   const copy=['Inhalte konnten nicht geladen werden.','无法加载内容。'];
   if(retryInMap){inMap.clear();setZoom(...copy);}
   else setStatus(...copy);
   retryArea.hidden=false;
   button(retryArea,['Inhalte erneut laden','重新加载内容'],()=>void draw(true));
   offerPageReload();
 }
 function optionalVerbs(version,read,refresh){
   if(verbUnavailable){showVerbRetry();return;}
   // Draw course nodes first. A missing or slow optional index never owns '+'.
   void read().then(()=>{
     if(active&&version===serial)refresh();
   },()=>{
     if(active&&version===serial)showVerbRetry();
   });
 }
 function refreshBranch(render){
   const list=mode==='list',scope=list?canvas:graph;
   const key=list?'courseNode':'mapCourseNode';
   const selector=list?'[data-course-node]':'[data-map-course-node]';
   const scroll=list?canvas.scrollTop:0;
   const focused=[...scope.querySelectorAll(selector)].find(n=>n===document.activeElement)?.dataset[key];
   if(list){stopEdges();canvas.replaceChildren();}
   render();
   if(list)canvas.scrollTop=scroll;
   if(focused)[...scope.querySelectorAll(selector)].find(n=>n.dataset[key]===focused)?.focus({preventScroll:true});
 }
 function showInMap(item,items,options){
   inMap.show(item,items,{...options,pose:savedPose});savedPose=null;
 }
 function finishFocus(){
   if(!returnFocus)return;
   const id=returnFocus;returnFocus=null;
   if(mode==='map')inMap.focusNode(id,{fallback:true});
   else {
     const nodes=[...canvas.querySelectorAll('[data-course-node]')];
     (nodes.find(n=>n.dataset.courseNode===id)??nodes[0]??title).focus({preventScroll:true});
   }
 }
 function showLearningLinks(rows){
   if(!rows.length)return;
   learningRelatedInto(notes,rows,add,bilingual);
   notes.hidden=false;
 }
 function focusReference(id){
   if(!active||!canOpenNetworkTarget(id)||id===skillId||id===entryId||id===verbId)return false;
   const isVerb=/^(?:verb|grammar):/u.test(id),isSkill=skills.has(id),isEntry=hasAvailableEntryLinks(id);
   if(!isVerb&&!isSkill&&!isEntry)return false;
   reverseFrames.push({ids:[...ids],skillId,skillStack:[...skillStack],entryId,entryStack:[...entryStack],verbId,highlight,focus:id,pose:mode==='map'?inMap.snapshot():null});
   if(reverseFrames.length>24)reverseFrames.shift();
   verbId=isVerb?id:null;skillId=isSkill?id:null;entryId=isEntry?id:null;
   highlight=null;returnFocus=null;afterEntry=false;save();void draw(false);return true;
 }
 function choose(id,anchor=null){
   if(!canOpenNetworkTarget(id))return;
   if((verbId||reverseFrames.length)&&focusReference(id))return;
   if(!skillId&&hasAvailableEntryLinks(id)){
     if(entryId&&entryId!==id)entryStack.push(entryId);
     entryId=id;afterEntry=false;save();void draw(true,anchor);return;
   }
   if(!skillId){pathTo([...ids,id],{anchor});return;}
   if(!skills.has(id))return;
   skillStack.push(skillId);skillId=id;afterEntry=false;save();void draw(false,anchor);
 }
 function drawSkill(focus,anchor,version){
   const n=skills.get(skillId);
   if(!canOpenNetworkTarget(n))return;
   const neighbours=focusedCrossLinks(network,n.id,authoredRelated(network,n.id)).filter(target=>canOpenNetworkTarget(target));
   const item={id:n.id,title:skillName(n),centered:reverseFrames.length>0};
   const items=[{id:'open-'+n.id,title:['Übung öffnen','打开练习'],href:'./'+n.href},...neighbours.map(p=>({
     id:p.id,title:skillName(p),relation:true,reason:p.reason
   }))];
   const needsVerbs=Object.hasOwn(verbRecommendations,n.id);
   const appendVerbs=()=>items.push(...verbNodes(verbCatalogue,n.id).map(item=>({...item,relation:true,reason:item.reason??[item.kind==='verb'?'Verbkarte öffnen':'Grammatikübung öffnen',item.kind==='verb'?'打开动词卡':'打开语法练习']})));
   if(needsVerbs&&verbCatalogue)appendVerbs();
   const explained=neighbours.filter(p=>p.reason);
   notes.hidden=!explained.length;notes.replaceChildren();
   if(explained.length){
     bilingual(notes,'h3',['Wozu diese Querverbindungen?','为什么推荐这些关联练习？']);
     const list=add(notes,'ul');
     for(const p of explained){
       const li=add(list,'li');const name=skillName(p);
       bilingual(li,'strong',name);bilingual(li,'p',p.reason);
     }
   }
   showLearningLinks(capabilityBacklinks(n.id));
   bilingualGraphText(title,...item.title);
   setZoom('Lernschritt im Fokus','学习步骤');
   setStatus('Lernschritt im Fokus','学习步骤');
   button(breadcrumbs,['Zum selben Knoten im Netz','在学习网络中查看此节点'],switchView);
   if(mode==='list')drawBranch([item],items);else showInMap(item,items,{path:'skill:'+n.id,anchor,focus});
   if(needsVerbs&&!verbCatalogue)optionalVerbs(version,readVerbCatalogue,()=>{
     appendVerbs();
     refreshBranch(()=>{if(mode==='list')drawBranch([item],items);else showInMap(item,items,{path:'skill:'+n.id});});
   });
   finishFocus();
 }
 async function drawEntry(id,version,focus,anchor){
   if(!canOpenNetworkTarget(id))return;
   await load();
   const [setId,taskId]=JSON.parse(id),set=setsById.get(setId);
   if(!set)throw Error('Missing linked collection');
   const entries=await loadSet(set),entry=entries.find(e=>e.id===taskId);
   if(!active||version!==serial)return;
   if(!entry)throw Error('Missing linked exercise');
   const {item,items}=entryBranch({id,title:[entry.prompt,entryChineseTitle(entry,set.zh||'课程练习')],href:directEntryHref(set,entry)});
   if(!item)return;
   showLearningLinks(capabilityBacklinks(id));
   item.centered=reverseFrames.length>0;
   bilingualGraphText(title,...item.title);
   setZoom('Aufgabe im Fokus','练习详情');
   setStatus('Aufgabe im Fokus','练习详情');
   button(breadcrumbs,['Eine Ebene zurück','返回上一级'],back);
   if(mode==='list'){
     drawBranch([item],items);
     if(focus)canvas.querySelector('a')?.focus({preventScroll:true});
   }else showInMap(item,items,{path:'entry:'+id,anchor,highlight:items[0].id,focus});
   finishFocus();
 }
 async function drawVerb(id,version){
   const index=await readVerbCatalogue();
   if(!active||version!==serial)return;
   const card=index.byId.get(id);
   if(!card)throw Error('Unknown verb');
   const origin=reverseFrames.at(-1)?.skillId;
   const items=verbBacklinks(id,skills,directVerbAssignment,verbRecommendations,origin).map(link=>({
     id:link.id,title:skillName(skills.get(link.id)),
     verbRelation:link.kind,relation:link.kind==='reference',
     reason:link.kind==='fixed'?['Fest zugeordnet','固定关联']:['Querverweis','补充关联']
   }));
   const center={...card,id:'center-'+card.id,type:'verb-focus'};
   bilingualGraphText(title,...center.title);
   const label=card.kind==='grammar'?['Grammatik im Mittelpunkt','语法在中心']:['Verb im Mittelpunkt','动词在中心'];
   setZoom(...label);setStatus(...label);
   button(breadcrumbs,['Eine Ebene zurück','返回上一级'],back);
   if(mode==='list')drawBranch([center],items);
   else showInMap(center,items,{path:'reverse:'+id});
   finishFocus();
 }
 async function draw(focus=false,anchor=null){
   if(!canUseNetwork())return;
   const version=++serial;retryInMap=false;retryArea.hidden=true;retryArea.replaceChildren();
   stopEdges();canvas.replaceChildren();canvas.scrollTop=0;
   breadcrumbs.replaceChildren();bilingualGraphText(title,'Kursinhalte','课程内容');
   setStatus('Inhalte laden …','正在加载内容…');
   if(focus&&mode==='list')title.focus({preventScroll:true});
   if(skillId){drawSkill(focus,anchor,version);return;}
   notes.hidden=true;notes.replaceChildren();
   try{
     if(verbId){await drawVerb(verbId,version);return;}
     if(entryId){if(mode==='map')inMap.clear('Aufgabe lädt … · 正在加载练习…');await drawEntry(entryId,version,focus,anchor);return;}
     const root=await load();
     // A verb catalogue path itself requires the index; leave the exact route
     // intact on failure. An ordinary course path never waits for it.
     if(ids.includes('verbs')&&!verbPaths){
       try{await ensureVerbPaths();}catch{
         if(!active||version!==serial)return;
         if(mode==='map')inMap.clear();
         setZoom('Verben','动词');showVerbRetry({blocking:true});return;
       }
     }
     if(!active||version!==serial)return;
     const path=zoomPath(root,ids),item=path.at(-1);
     ids=path.slice(1).map(n=>n.id);
     const depth=path.length+2,stage=level[item.type];
     host.dataset.zoomLevel=String(depth);
     bilingualGraphText(title,...item.title);
     button(breadcrumbs,['Zum selben Knoten im Netz','在学习网络中查看此节点'],switchView);
     for(const [index,ancestor] of path.slice(0,-1).entries())button(breadcrumbs,index===0?['Bereiche','课程领域']:ancestor.title,()=>pathTo(ids.slice(0,index)));
     setZoom('Zoomstufe '+depth+' · '+stage[0],stage[1]);
     setStatus('Zoomstufe '+depth+' · '+stage[0],'缩放级别 '+depth+' · '+stage[1]);
     const topic=topicNavigation(item.set?.id);
     if(topic){
       showLearningLinks(topic.capabilities);
       const link=bilingual(notes,'a',['Themenmodul im Kurskatalog','课程目录中的主题模块']);
       link.href=topicHref(item.set.id);link.className='learning-related-link';
     }
     let items=item.children;
     if(item.range){
       const entries=await loadSet(item.set);
       if(!active||version!==serial)return;
       items=entriesInZoom(item,entries).map(entry=>hasAvailableEntryLinks(entry.id)?{...entry,href:null}:entry);
     }
     if(mode==='list')drawBranch(path,items);else showInMap(item,items,{path:JSON.stringify(ids),anchor,highlight,focus});
     finishFocus();
     if(!items.length)setStatus('Keine Einträge in diesem Bereich.','此区域没有条目。');
     if(!verbPaths)optionalVerbs(version,ensureVerbPaths,()=>{
       if(item.range||items===item.children)return;
       refreshBranch(()=>{if(mode==='list')drawBranch(path,item.children);else showInMap(item,item.children,{path:JSON.stringify(ids),highlight});});
     });
   }catch{
     if(active&&version===serial)showCourseRetry();
   }
 }
 function open(group=null,restored=null,{focus=true,view='map',anchor=null,found=null,entry=null,history=[]}={}){
   if(active||!canUseNetwork())return;
   active=true;ids=restored??(group?[group]:[]);afterEntry=false;
   mode=view;highlight=canOpenNetworkTarget(found)?found:null;entryId=hasAvailableEntryLinks(entry)?entry:null;
   entryStack=history.filter(id=>hasAvailableEntryLinks(id)).slice(-24);showMode();
   save();void draw(focus,anchor);
 }
 function openSkill(id,{anchor=null,view='map',stack=[]}={}){
   if(active||!canOpenNetworkTarget(skills.get(id)))return;
   active=true;ids=[];skillId=id;skillStack=stack.filter(x=>skills.has(x));
   afterEntry=false;mode=view;highlight=null;showMode();save();void draw(false,anchor);
 }
 function close(){
   if(!active)return;
   active=false;serial++;stopEdges();showMode();notes.hidden=true;notes.replaceChildren();retryArea.hidden=true;retryArea.replaceChildren();
   ids=[];highlight=null;entryId=null;entryStack=[];skillId=null;skillStack=[];verbId=null;reverseFrames=[];returnFocus=null;savedPose=null;afterEntry=false;save();onExit();toggle.focus({preventScroll:true});
 }
 function back({keyboard=false}={}){
   const previous=reverseFrames.pop();
   if(previous){
     ({ids,skillId,skillStack,entryId,entryStack,verbId,highlight}=previous);
     returnFocus=previous.focus;savedPose=previous.pose;afterEntry=false;save();void draw(false);return;
   }
   if(entryId){
     const previous=entryId;
     entryId=entryStack.pop()??null;highlight=entryId?null:previous;
     if(keyboard)returnFocus=previous;
     afterEntry=false;save();void draw(true);return;
   }
   if(skillId&&skillStack.length){
     if(keyboard)returnFocus=skillId;
     skillId=skillStack.pop();save();void draw();
   }else if(ids.length){
     if(keyboard)returnFocus=ids.at(-1);
     pathTo(ids.slice(0,-1));
   }else close();
 }
 function zoomAt(point){
   if(!active)return;
   if(retryInMap){void draw();return;}
   if(skillId||entryId||verbId){
     const scope=mode==='map'?graph:canvas;
     const hit=point?(point.hit??document.elementFromPoint(point.x,point.y)):document.activeElement;
     focusReference(referenceAt(hit,scope));return;
   }
   if(mode==='map'){
     const points=[...graph.querySelectorAll('[data-map-course-child]')].filter(n=>n.dataset.mapCourseChild);
     if(!points.length){
       if(!graph.querySelector('[data-map-course-node]'))void draw();
       return;
     }
     const r=graph.getBoundingClientRect(), x=point?.x??r.left+r.width/2,y=point?.y??r.top+r.height/2;
     const target=point?.hit??document.elementFromPoint(x,y);
     const focus=document.activeElement?.closest('[data-map-course-child]'), at=target?.closest('[data-map-course-child]');
     if(graph.querySelector('[data-catalogue-leaf]')){
       const leaf=point?at:(points.includes(focus)?focus:at);
       if(points.includes(leaf))choose(leaf.dataset.mapCourseChild,inMap.anchorOf(leaf.dataset.mapCourseChild));
       return;
     }
     const candidates=points.map(child=>{
       const {left,top,width,height}=child.querySelector('circle').getBoundingClientRect();
       return {child,x:left+width/2,y:top+height/2};
     });
     const next=(points.includes(at)?at:null)??(points.includes(focus)&&!point?focus:null)??
       nearestVisibleChild(candidates,{x,y},r,{radius:point?24:Infinity});
     if(next)choose(next.dataset.mapCourseChild,inMap.anchorOf(next.dataset.mapCourseChild));
     return;
   }
   const tiles=[...canvas.querySelectorAll('[data-zoom-child]')];
   if(!tiles.length){if(canvas.querySelector('a'))setStatus('Tipp auf einen Punkt öffnet den Inhalt.','点击节点即可打开内容。');return;}
   const r=canvas.getBoundingClientRect(),x=point?.x??r.left+r.width/2,y=point?.y??r.top+r.height/2;
   const focused=document.activeElement?.closest('[data-zoom-child]');
   const at=document.elementFromPoint(x,y)?.closest('[data-zoom-child]');
   if(canvas.querySelector('[data-catalogue-leaf]')){
     const leaf=point?at:(tiles.includes(focused)?focused:at);
     if(tiles.includes(leaf))choose(leaf.dataset.zoomChild);
     return;
   }
   const candidates=tiles.map(child=>{
     const {left,top,width,height}=child.getBoundingClientRect();
     return {child,x:left+width/2,y:top+height/2};
   });
   const selected=(tiles.includes(at)?at:null)??(tiles.includes(focused)&&!point?focused:null)??
     nearestVisibleChild(candidates,{x,y},r,{radius:point?24:Infinity});
   if(selected)choose(selected.dataset.zoomChild);
 }
 host.addEventListener('keydown',e=>{if(active&&mode==='list'&&e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!e.repeat)back({keyboard:true});}});
 canvas.addEventListener('wheel',e=>{
   if(!e.ctrlKey||!active||!e.deltaY)return;
   e.preventDefault();
   if(wheelFrame&&e.timeStamp-wheelFrame<360)return;
   wheelFrame=e.timeStamp; if(e.deltaY<0)zoomAt({x:e.clientX,y:e.clientY});else back();
 },{passive:false});
 let wheelFrame=0,touch=null,blockClickUntil=0;
 function zoomReferenceKey(e,scope){
   if(e.key!=='+'&&e.key!=='Add')return;
   const id=referenceAt(e.target,scope);
   if(id&&focusReference(id)){e.preventDefault();e.stopPropagation();}
 }
 graph.addEventListener('keydown',e=>zoomReferenceKey(e,graph));
 canvas.addEventListener('keydown',e=>zoomReferenceKey(e,canvas));
 const pair=e=>[...e.touches].slice(0,2);
 const span=([a,b])=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
 canvas.addEventListener('touchstart',e=>{if(e.touches.length===2){
   const [a,b]=pair(e);touch={initial:span([a,b]),used:false,x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2};e.preventDefault();
 }},{passive:false});
 canvas.addEventListener('touchmove',e=>{
   if(!touch||e.touches.length!==2)return;
   e.preventDefault();if(touch.used||touch.initial<5)return;
   const ratio=span(pair(e))/touch.initial;
   if(ratio>1.21||ratio<.83){
     touch.used=true;blockClickUntil=Date.now()+360;
     if(ratio>1)zoomAt(touch);else back();
   }
 },{passive:false});
 for(const event of ['touchend','touchcancel'])canvas.addEventListener(event,e=>{if(e.touches.length<2)touch=null});
 canvas.addEventListener('click',e=>{if(e.detail&&Date.now()<blockClickUntil){e.preventDefault();e.stopPropagation()}},true);
 const restore=()=>{
   try{
     const raw=JSON.parse(sessionStorage.getItem(key)??'null');
     if(!raw?.afterEntry||active||!canUseNetwork()||performance.getEntriesByType('navigation')[0]?.type!=='back_forward')return;
     const saved=restoreCourseContext(raw,{
       isSkill:id=>skills.has(id)&&canOpenNetworkTarget(skills.get(id)),
       isEntry:hasAvailableEntryLinks,allow:canOpenNetworkTarget
     });
     if(!saved)return;
     ({ids,mode,highlight,skillId,skillStack,entryId,entryStack,verbId,reverseFrames,pose:savedPose}=saved);
     active=true;afterEntry=false;showMode();save();void draw();
   }catch{/* optional */}
 };
 async function readVerbCatalogue(){
   if(verbCatalogue)return verbCatalogue;
   try{
     verbCatalogue=await loadVerbIndex();verbUnavailable=false;
     return verbCatalogue;
   }catch(error){verbUnavailable=true;throw error;}
 }
 let verbLoading=null;
 async function ensureVerbPaths(){
   const root=await load();
   if(!verbPaths){
     verbLoading??=readVerbCatalogue().then(index=>{verbPaths=attachVerbBranches(root,index);})
       .catch(error=>{verbUnavailable=true;throw error;})
       .finally(()=>{verbLoading=null;});
     await verbLoading;
   }
   return root;
 }
 async function revealVerb(id){
   await ensureVerbPaths();
   const path=verbPaths.get(id);
   if(!path)return false;
   reveal(path,id);
   return true;
 }
 function reveal(path,id){
   if(!canOpenNetworkTarget({id,path}))return;
   if(!active){open(null,path,{found:id});return;}
   if(mode!=='map'){mode='map';showMode();}
   skillId=null;skillStack=[];verbId=null;reverseFrames=[];pathTo(path,{found:id});
 }
 return {open,openSkill,close,back,zoomAt,restore,switchView,reveal,revealVerb,listVerbBranches:async()=>verbBranches(await ensureVerbPaths()),currentSkill:()=>skillId,currentGroup:()=>skills.get(skillId)?.group??ids[0]??null,center:()=>{if(mode==='map')inMap.center();else canvas.scrollTop=0;},isOpen:()=>active};
}
