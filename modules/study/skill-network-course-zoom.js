import {authoredRelated} from './skill-network-exact-focus.js?v=netz25';
import {focusedCrossLinks} from './skill-network-cross-links.js?v=netz25';
import {mountInMap} from './skill-network-course-detail-map.js?v=netz25';
import {readJSON} from './assets.js';
import {validateCatalogue,validateSet} from './model.js';
import {createCourseZoom,entriesInZoom,zoomPath} from './skill-network-course-zoom-model.js?v=netz19';
import {mountBranchEdges} from './skill-network-course-branch.js?v=netz20';
const key='a1-kurs-inhaltszoom-v1';
const level={
 root:['Bereiche','课程领域'],group:['Themenpakete','主题包'],bundle:['Sammlungen','主题集合'],
 alias:['Verknüpfte Sammlungen','关联主题集合'],collection:['Einträge oder Teilbereiche','条目或分组'],
 page:['Einzelne Karten und Übungen','单张学习卡与练习']
};
export function mountCourseZoom({network,host,graph,base,zoomReadout,skillName,bilingual,add,onExit}){
 const breadcrumbs=host.querySelector('.zoom-course-crumbs'), title=host.querySelector('h3');
 const notes=document.querySelector('#skill-related-notes');
 const canvas=host.querySelector('.zoom-course-canvas'), status=host.querySelector('.zoom-course-status');
 const toggle=document.querySelector('#zoom-courses'),crossButton=document.querySelector('#skill-related-toggle');
 const skills=new Map(network.nodes.filter(n=>n.position).map(n=>[n.id,n]));
 let skillId=null,skillStack=[],related=false;
 crossButton.addEventListener('click',()=>{related=!related;save();void draw();});
 let tree=null,loading=null,active=false,ids=[],serial=0,afterEntry=false,mode='map',highlight=null;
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
   toggle.textContent=list?'Zurück zum Netz · 返回学习网络':'Ast als Liste · 分支列表';
 }
 function switchView(group=null){
   if(!active){open(typeof group==='string'?group:null,null,{view:'list'});return;}
   mode=mode==='list'?'map':'list';showMode();save();void draw(mode==='list');
 }

 const save=()=>{
   try{sessionStorage.setItem(key,JSON.stringify({ids,afterEntry,mode,highlight,skillId,skillStack,related}));}catch{/* optional */}
 };
 const setStatus=(de='',zh='')=>{status.textContent=[de,zh].filter(Boolean).join(' · ');};
 function load(){
   if(tree)return Promise.resolve(tree);
   if(!loading)loading=readJSON('inhalte/lernen/katalog.json').then(validateCatalogue)
     .then(sets=>tree=createCourseZoom(sets,network)).finally(()=>{loading=null});
   return loading;
 }
 function loadSet(set){
   if(!pending.has(set.id)){
     const p=readJSON('inhalte/lernen/sets/'+set.file).then(data=>validateSet(data,set));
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
   ids=next;highlight=found;afterEntry=false;save();void draw(focus,anchor);
 }
 function addNode(parent,item,{select=null,role='child',index=0,parentId=''}={}){
   const action=add(parent,item.href?'a':'button',null,'zoom-branch-node zoom-branch-'+role);
   action.dataset.courseNode=item.id;
   if(item.relation)action.dataset.courseRelation='related';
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
   root.firstElementChild.setAttribute('aria-label',parent.title.join(' · ')+' · Eine Ebene zurück · 返回上一级');
   const list=add(surface,'ul',null,'zoom-branch-children');
   const points=items.map((child,index)=>addNode(add(list,'li'),child,{
     index,parentId:parent.id,select:()=>skillId?choose(child.id):pathTo([...pathIds,child.id])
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
 function retry(text,fn){
   setStatus(...text);
   button(status,['Erneut laden','重新加载'],fn);
 }
 function choose(id,anchor=null){
   if(!skillId){pathTo([...ids,id],{anchor});return;}
   if(!skills.has(id))return;
   skillStack.push(skillId);skillId=id;afterEntry=false;save();void draw(false,anchor);
 }
 function drawSkill(focus,anchor){
   const n=skills.get(skillId), neighbours=focusedCrossLinks(network,n.id,authoredRelated(network,n.id));
   const item={id:n.id,title:skillName(n)};
   const items=[{id:'open-'+n.id,title:['Übung öffnen','打开练习'],href:'./'+n.href},...(related?neighbours.map(p=>({
     id:p.id,title:skillName(p),relation:true,reason:p.reason
   })):[])];
   crossButton.hidden=!neighbours.length;
   crossButton.setAttribute('aria-pressed',String(related));
   crossButton.textContent=related?'Querverbindungen ausblenden · 隐藏关联':'Querverbindungen zeigen · 显示关联';
   const explained=related?neighbours.filter(p=>p.reason):[];
   notes.hidden=!explained.length;notes.replaceChildren();
   if(explained.length){
     bilingual(notes,'h3',['Wozu diese Querverbindungen?','为什么推荐这些关联练习？']);
     const list=add(notes,'ul');
     for(const p of explained){
       const li=add(list,'li');const name=skillName(p);
       bilingual(li,'strong',name);bilingual(li,'p',p.reason);
     }
   }
   title.textContent=item.title.join(' · ');
   zoomReadout.textContent='Lernschritt im Fokus · 学习步骤';
   setStatus('Lernschritt im Fokus','学习步骤');
   button(breadcrumbs,['Zum selben Knoten im Netz','在学习网络中查看此节点'],switchView);
   if(mode==='list')drawBranch([item],items);else inMap.show(item,items,{path:'skill:'+n.id,anchor,focus});
 }
 async function draw(focus=false,anchor=null){
   const version=++serial;
   stopEdges();canvas.replaceChildren();canvas.scrollTop=0;
   breadcrumbs.replaceChildren();title.textContent='Kursinhalte · 课程内容';
   setStatus('Inhalte laden …','正在加载内容…');
   if(focus&&mode==='list')title.focus({preventScroll:true});
   if(skillId){drawSkill(focus,anchor);return;}
   notes.hidden=true;notes.replaceChildren();
   crossButton.hidden=true;
   try{
     const root=await load();
     if(!active||version!==serial)return;
     const path=zoomPath(root,ids),item=path.at(-1);
     ids=path.slice(1).map(n=>n.id);
     const depth=path.length+2,stage=level[item.type];
     host.dataset.zoomLevel=String(depth);
     title.replaceChildren();
     title.append(document.createTextNode(item.title[0]+' · '));
     const zh=add(title,'span',item.title[1],'zh');zh.lang='zh-Hans';
     button(breadcrumbs,['Zum selben Knoten im Netz','在学习网络中查看此节点'],switchView);
     for(const [index,ancestor] of path.slice(0,-1).entries())button(breadcrumbs,index===0?['Bereiche','课程领域']:ancestor.title,()=>pathTo(ids.slice(0,index)));
     zoomReadout.textContent='Zoomstufe '+depth+' · '+stage[0]+' · '+stage[1];
     setStatus('Zoomstufe '+depth+' · '+stage[0],'缩放级别 '+depth+' · '+stage[1]);
     let items=item.children;
     if(item.range){
       const entries=await loadSet(item.set);
       if(!active||version!==serial)return;
       items=entriesInZoom(item,entries);
     }
     if(mode==='list')drawBranch(path,items);else inMap.show(item,items,{path:JSON.stringify(ids),anchor,highlight,focus});
     if(!items.length)setStatus('Keine Einträge in diesem Bereich.','此区域没有条目。');
   }catch{
     if(active&&version===serial&&mode==='map'){inMap.clear();zoomReadout.textContent='Inhalte konnten nicht geladen werden. + zum Neuladen. · 加载失败，按 + 重试。';}
     if(active&&version===serial&&mode==='list')retry(['Inhalte konnten nicht geladen werden.','无法加载内容。'],()=>draw(true));
   }
 }
 function open(group=null,restored=null,{focus=true,view='map',anchor=null,found=null}={}){
   if(active)return;
   active=true;ids=restored??(group?[group]:[]);afterEntry=false;
   mode=view;highlight=found;showMode();
   save();void draw(focus,anchor);
 }
 function openSkill(id,{anchor=null,view='map',stack=[],showRelated=false}={}){
   if(!skills.has(id)||active)return;
   active=true;ids=[];skillId=id;skillStack=stack.filter(x=>skills.has(x));related=showRelated;
   afterEntry=false;mode=view;highlight=null;showMode();save();void draw(false,anchor);
 }
 function close(){
   if(!active)return;
   active=false;serial++;stopEdges();showMode();notes.hidden=true;notes.replaceChildren();
   ids=[];highlight=null;skillId=null;skillStack=[];related=false;crossButton.hidden=true;afterEntry=false;save();onExit();toggle.focus({preventScroll:true});
 }
 function back(){if(skillId&&skillStack.length){skillId=skillStack.pop();save();void draw();}else if(ids.length)pathTo(ids.slice(0,-1));else close();}
 function zoomAt(point){
   // In an exact skill, only explicit activation may follow an optional relation.
   if(!active||skillId)return;
   if(mode==='map'){
     const points=[...graph.querySelectorAll('[data-map-course-child]')].filter(n=>n.dataset.mapCourseChild);
     if(!points.length){
       if(!graph.querySelector('[data-map-course-node]'))void draw();
       return;
     }
     const r=graph.getBoundingClientRect(), x=point?.x??r.left+r.width/2,y=point?.y??r.top+r.height/2;
     const focus=document.activeElement?.closest('[data-map-course-child]'), at=point&&document.elementFromPoint(x,y)?.closest('[data-map-course-child]');
     const dist=n=>{const p=n.querySelector('circle').getBoundingClientRect();return Math.hypot(x-p.left-p.width/2,y-p.top-p.height/2)};
     const next=(points.includes(at)?at:null)??(points.includes(focus)&&!point?focus:null)??points.sort((a,b)=>dist(a)-dist(b))[0];
     choose(next.dataset.mapCourseChild,inMap.anchorOf(next.dataset.mapCourseChild));return;
   }
   const tiles=[...canvas.querySelectorAll('[data-zoom-child]')];
   if(!tiles.length){if(canvas.querySelector('a'))setStatus('Tipp auf einen Punkt öffnet den Inhalt.','点击节点即可打开内容。');return;}
   const r=canvas.getBoundingClientRect(),x=point?.x??r.left+r.width/2,y=point?.y??r.top+r.height/2;
   const focused=document.activeElement?.closest('[data-zoom-child]');
   const at=point&&document.elementFromPoint(x,y)?.closest('[data-zoom-child]');
   const dist=b=>{const t=b.getBoundingClientRect();return Math.hypot(x-t.left-t.width/2,y-t.top-t.height/2);};
   const selected=at||(tiles.includes(focused)&&!point?focused:null)||tiles.sort((a,b)=>dist(a)-dist(b))[0];
   choose(selected.dataset.zoomChild);
 }
 host.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();back()}});
 canvas.addEventListener('wheel',e=>{
   if(!e.ctrlKey||!active||!e.deltaY)return;
   e.preventDefault();
   if(wheelFrame&&e.timeStamp-wheelFrame<360)return;
   wheelFrame=e.timeStamp; if(e.deltaY<0)zoomAt({x:e.clientX,y:e.clientY});else back();
 },{passive:false});
 let wheelFrame=0,touch=null,blockClickUntil=0;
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
   try{const saved=JSON.parse(sessionStorage.getItem(key)??'null');
     if(saved?.afterEntry&&Array.isArray(saved.ids)&&performance.getEntriesByType('navigation')[0]?.type==='back_forward'){
       const view=saved.mode==='list'?'list':'map';
       if(skills.has(saved.skillId))openSkill(saved.skillId,{view,stack:saved.skillStack??[],showRelated:Boolean(saved.related)});
       else open(null,saved.ids,{focus:false,view,found:saved.highlight??null});
     }
   }catch{/* optional */}
 };
 function reveal(path,id){
   if(!active){open(null,path,{found:id});return;}
   if(mode!=='map'){mode='map';showMode();}
   skillId=null;skillStack=[];related=false;pathTo(path,{found:id});
 }
 return {open,openSkill,close,back,zoomAt,restore,switchView,reveal,currentSkill:()=>skillId,currentGroup:()=>skills.get(skillId)?.group??ids[0]??null,center:()=>{if(mode==='map')inMap.center();else canvas.scrollTop=0;},isOpen:()=>active};
}
