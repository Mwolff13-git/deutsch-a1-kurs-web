import {readJSON} from './assets.js';
import {validateCatalogue,validateSet} from './model.js';
import {createCourseZoom,entriesInZoom,zoomPath} from './skill-network-course-zoom-model.js?v=netz19';
const key='a1-kurs-inhaltszoom-v1';
const level={
 root:['Bereiche','课程领域'],group:['Themenpakete','主题包'],bundle:['Sammlungen','主题集合'],
 alias:['Verknüpfte Sammlungen','关联主题集合'],collection:['Einträge oder Teilbereiche','条目或分组'],
 page:['Einzelne Karten und Übungen','单张学习卡与练习']
};
export function mountCourseZoom({network,host,graph,bilingual,add,onExit}){
 const breadcrumbs=host.querySelector('.zoom-course-crumbs'), title=host.querySelector('h3');
 const canvas=host.querySelector('.zoom-course-canvas'), status=host.querySelector('.zoom-course-status');
 const toggle=document.querySelector('#zoom-courses');
 let tree=null,loading=null,active=false,ids=[],serial=0,afterEntry=false;
 const pending=new Map();
 const save=()=>{
   try{sessionStorage.setItem(key,JSON.stringify({ids,afterEntry}));}catch{/* optional */}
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
 function pathTo(next,{focus=true}={}){
   ids=next;afterEntry=false;save();void draw(focus);
 }
 function addTile(item,idx,path){
   const cell=add(canvas,'li');
   const action=bilingual(cell,item.href?'a':'button',item.title);
   action.classList.add('zoom-course-tile');
   if(item.href){
     action.href=item.href;action.dataset.zoomEntry=item.id;
     action.addEventListener('click',()=>{afterEntry=true;save()});
   }else{
     action.type='button';action.dataset.zoomChild=item.id;
     action.addEventListener('click',()=>pathTo([...path,item.id]));
   }
   const dot=add(action,'span',null,'zoom-course-dot');dot.setAttribute('aria-hidden','true');action.prepend(dot);
   const brief=item.href?['Nr. '+item.index,'第 '+item.index+' 项']:[item.count+' Einträge',item.count+' 项'];
   const note=bilingual(action,'small',brief);note.setAttribute('aria-hidden','true');
   action.style.setProperty('--tile-color',['#86efd3','#8cbdff','#ffc179','#c6abff'][idx%4]);
 }
 function retry(text,fn){
   setStatus(...text);
   button(status,['Erneut laden','重新加载'],fn);
 }
 async function draw(focus=false){
   const version=++serial;
   canvas.replaceChildren();canvas.scrollTop=0;
   breadcrumbs.replaceChildren();title.textContent='Kursinhalte · 课程内容';
   setStatus('Inhalte laden …','正在加载内容…');
   if(focus)title.focus({preventScroll:true});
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
     button(breadcrumbs,['Karte','地图'],close);
     for(const [index,ancestor] of path.slice(0,-1).entries())button(breadcrumbs,index===0?['Bereiche','课程领域']:ancestor.title,()=>pathTo(ids.slice(0,index)));
     setStatus('Zoomstufe '+depth+' · '+stage[0],'缩放级别 '+depth+' · '+stage[1]);
     let items=item.children;
     if(item.range){
       const entries=await loadSet(item.set);
       if(!active||version!==serial)return;
       items=entriesInZoom(item,entries);
     }
     for(const [i,child] of items.entries())addTile(child,i,ids);
     if(!items.length)setStatus('Keine Einträge in diesem Bereich.','此区域没有条目。');
   }catch{
     if(active&&version===serial)retry(['Inhalte konnten nicht geladen werden.','无法加载内容。'],()=>draw(true));
   }
 }
 function open(group=null,restored=null,{focus=true}={}){
   if(active)return;
   active=true;ids=restored??(group?[group]:[]);afterEntry=false;
   host.hidden=false;graph.toggleAttribute('hidden',true);toggle.setAttribute('aria-expanded','true');
   save();void draw(focus);
 }
 function close(){
   if(!active)return;
   active=false;serial++;host.hidden=true;graph.toggleAttribute('hidden',false);toggle.setAttribute('aria-expanded','false');
   ids=[];afterEntry=false;save();onExit();toggle.focus({preventScroll:true});
 }
 function back(){if(ids.length)pathTo(ids.slice(0,-1));else close();}
 function zoomAt(point){
   if(!active)return;
   const tiles=[...canvas.querySelectorAll('[data-zoom-child]')];
   if(!tiles.length){if(canvas.querySelector('a'))setStatus('Tipp auf einen Punkt öffnet den Inhalt.','点击节点即可打开内容。');return;}
   const r=canvas.getBoundingClientRect(),x=point?.x??r.left+r.width/2,y=point?.y??r.top+r.height/2;
   const focused=document.activeElement?.closest('[data-zoom-child]');
   const at=point&&document.elementFromPoint(x,y)?.closest('[data-zoom-child]');
   const dist=b=>{const t=b.getBoundingClientRect();return Math.hypot(x-t.left-t.width/2,y-t.top-t.height/2);};
   const selected=at||(tiles.includes(focused)&&!point?focused:null)||tiles.sort((a,b)=>dist(a)-dist(b))[0];
   pathTo([...ids,selected.dataset.zoomChild]);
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
     if(saved?.afterEntry&&Array.isArray(saved.ids)&&performance.getEntriesByType('navigation')[0]?.type==='back_forward')open(null,saved.ids,{focus:false});
   }catch{/* optional */}
 };
 return {open,close,back,zoomAt,restore,isOpen:()=>active};
}

