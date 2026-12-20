import {validateCatalogue,validateSet,canon} from './model.js';
import {readJSON} from './assets.js';
import {catalogGroups,collectCourseGroups,entryKey,directEntryHref} from './skill-network-catalog-model.js?v=netz14';
const groupsStateKey='a1-kurs-lernnetz-katalog-v1';
const getState=()=>{
 try{return JSON.parse(sessionStorage.getItem(groupsStateKey)??'{}')??{};}catch{return {};}
};
const putState=value=>{
 try{sessionStorage.setItem(groupsStateKey,JSON.stringify(value));}catch{/* browsing remains available */}
};
export function mountCourseCatalog({network,add,bilingual}){
 const shell=document.querySelector('#alle-kursinhalte'), root=shell.querySelector('.course-catalog-body');
 const catalogueStatus=shell.querySelector('.course-catalog-status');
 const detailByGroup=new Map(), branchBodies=new Map(), fetched=new Map();
 let loading=null, expanded=false;
 const sectionState=getState();
 const shortLabel=(title,zh,fallback)=>[title,zh||fallback];
 const deCount=(count,noun)=>count+' '+noun;
 function status(parent,de,zh){
   const p=bilingual(parent,'p',[de,zh]);p.setAttribute('role','status');return p;
 }
 function fetchSet(set){
   if(!fetched.has(set.id)){
     const result=readJSON('inhalte/lernen/sets/'+set.file).then(data=>validateSet(data,set));
     fetched.set(set.id,result);
     result.catch(()=>{if(fetched.get(set.id)===result)fetched.delete(set.id);});
   }
   return fetched.get(set.id);
 }
 function renderCollection(list,set,group){
   const li=add(list,'li'), disclosure=add(li,'details');
   disclosure.dataset.courseSet=set.id;
   const heading=bilingual(disclosure,'summary',shortLabel(set.title,set.zh,'课程主题'));
   add(heading,'small',deCount(set.count,'Einträge')+' · '+set.count+' 项');
   const body=add(disclosure,'div');
   let ready=false,pending=false;
   const complete=async()=>{
     if(ready||pending)return;
     pending=true;body.replaceChildren();status(body,'Einträge laden …','正在加载条目…');
     try{
       const items=await fetchSet(set);body.replaceChildren();
       const entries=add(body,'ol',null,'course-entry-list');
       for(const [index,entry] of items.entries()){
         const row=add(entries,'li');
         const item=bilingual(row,'a',shortLabel(entry.prompt,entry.zh,'第 '+(index+1)+' 项'));
         item.href=directEntryHref(set,entry);item.dataset.courseEntry=entryKey(set.id,entry.id);
       }
       ready=true;
     }catch{
       body.replaceChildren();
       status(body,'Diese Einträge konnten nicht geladen werden.','无法加载此主题的条目。');
       const retry=bilingual(body,'button',['Erneut laden','重新加载']);retry.type='button';retry.addEventListener('click',complete);
     }finally{pending=false;}
   };
   disclosure.addEventListener('toggle',()=>{
     if(!disclosure.open)return;
     putState({group,set:set.id});void complete();
   });
   if(sectionState.group===group&&sectionState.set===set.id){disclosure.open=true;void complete();}
 }
 function renderGroup(group,details,body,sets,aliases){
   const search=bilingual(body,'label',['In diesem Bereich Themen suchen','在此领域搜索主题']);
   const input=add(search,'input');input.type='search';
   const result=status(body,'','');
   const listed=add(body,'ul',null,'course-collection-list');
   function draw(){
     const terms=canon(input.value).split(' ').filter(Boolean);
     const matches=s=>terms.every(term=>canon([s.title,s.zh,s.id].join(' ')).includes(term));
     listed.replaceChildren();
     let shown=0;
     for(const set of sets)if(matches(set)){renderCollection(listed,set,group);shown++;}
     if(aliases.length){
       const alias=aliases.filter(matches);
       if(alias.length){
         const row=add(listed,'li');
         bilingual(row,'p',['Auch von diesem Zweig genutzt','本分支还使用以下主题']);
         const other=add(row,'ul',null,'course-collection-list');
         for(const set of alias){renderCollection(other,set,group);shown++;}
       }
     }
     result.textContent=shown?shown+' Themen · '+shown+' 个主题':'Keine Themen gefunden. · 未找到主题。';
   }
   input.addEventListener('input',draw);draw();
 }
 function build(sets){
   expanded=true;
   const {buckets,references}=collectCourseGroups(sets,network);
   root.replaceChildren();
   const total=sets.reduce((sum,set)=>sum+set.count,0);
   catalogueStatus.textContent=sets.length+' Themen · '+total+' Einträge · '+sets.length+' 个主题 · '+total+' 项';
   for(const [group,label] of Object.entries(catalogGroups)){
     const own=buckets.get(group);
     const assigned=new Set(own.map(s=>s.id));
     const aliases=sets.filter(s=>!assigned.has(s.id)&&references.get(s.id)?.has(group));
     if(!own.length&&!aliases.length)continue;
     const details=add(root,'details',null,'course-catalog-group');
     details.dataset.courseGroup=group;
     const summary=bilingual(details,'summary',label);
     add(summary,'small',own.length+' Themen · '+own.length+' 个主题');
     const body=add(details,'div',null,'course-group-body');
     detailByGroup.set(group,details);
     const initialize=()=>{
       if(branchBodies.has(group))return;
       branchBodies.set(group,body);renderGroup(group,details,body,own,aliases);
     };
     details.addEventListener('toggle',()=>{
       if(!details.open)return;
       const saved=getState();if(saved.group!==group)putState({group});
       initialize();
     });
     if(sectionState.group===group){details.open=true;initialize();}
   }
 }
 function load(){
   if(expanded)return Promise.resolve();
   if(loading)return loading;
   catalogueStatus.textContent='Kursinhalte laden … · 正在加载课程内容…';
   loading=readJSON('inhalte/lernen/katalog.json').then(validateCatalogue).then(build).catch(()=>{
     catalogueStatus.textContent='Kursinhalte konnten nicht geladen werden. · 无法加载课程内容。';
     root.replaceChildren();
     const retry=bilingual(root,'button',['Erneut laden','重新加载']);retry.type='button';retry.addEventListener('click',load);
   }).finally(()=>{loading=null;});
   return loading;
 }
 async function open(group){
   shell.open=true;
   await load();
   const target=detailByGroup.get(group);
   if(target){target.open=true;target.querySelector('summary').focus();}
   else shell.querySelector('summary').focus();
 }
 shell.addEventListener('toggle',()=>{if(shell.open)void load();});
 function restoreFromHash(){
   if(location.hash==='#alle-kursinhalte'){shell.open=true;void load();}
 }
 window.addEventListener('hashchange',restoreFromHash);
 if(location.hash==='#alle-kursinhalte'||sectionState.group){shell.open=true;void load();}
 return {open};
}
