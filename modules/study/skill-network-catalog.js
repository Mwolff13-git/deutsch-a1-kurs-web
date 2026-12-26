import {markNetworkDeparture} from './network-return-route.js';
import {idOK,validateCatalogue,validateSet} from './model.js';
import {readJSON} from './assets.js';
import {catalogGroups,collectCourseGroups,entryKey,directEntryHref} from './skill-network-catalog-model.js?v=netz14';
import {entryChineseTitle} from './skill-network-course-zoom-model.js';
import {searchLiteral,searchForms,searchFormsMatch} from './skill-network-search.js';
import {canDisplayNetwork,canDisplayNetworkTarget} from './exam-network-policy.js';
import {watchExamState} from './exam-attempts.js';
import {buildTopicFilter,topicsHash,topicForHash,topicNavigation,topicLinksInto} from './learning-topic-navigation.js';
const groupsStateKey='a1-kurs-lernnetz-katalog-v1';
const filtersAllowed=new Set(['all','read','listen','choice','order','match','write','words']);
const groupKnown=id=>typeof id==='string'&&Object.hasOwn(catalogGroups,id);
const setKnown=id=>typeof id==='string'&&idOK.test(id);
export const catalogFilterKey=(group,set)=>group+'|'+set;
export function catalogViewState(raw){
 const group=groupKnown(raw?.group)?raw.group:null;
 const set=group&&setKnown(raw?.set)?raw.set:null;
 const queries=Object.fromEntries(Object.entries(raw?.queries??{}).filter(([key,val])=>groupKnown(key)&&typeof val==='string').map(([key,val])=>[key,val.slice(0,80)]));
 const filters=Object.fromEntries(Object.entries(raw?.filters??{}).filter(([key,val])=>{
   const [group,set,extra]=key.split('|');
   return extra===undefined&&groupKnown(group)&&setKnown(set)&&filtersAllowed.has(val);
 }).slice(-24));
 return {group,set,queries,filters};
}
const getState=()=>{
 try{return catalogViewState(JSON.parse(sessionStorage.getItem(groupsStateKey)??'{}'));}
 catch{return catalogViewState(null);}
};
export function courseCatalogMatch(set,query){
 const terms=searchLiteral(query).split(' ').filter(Boolean).map(searchForms);
 const title=searchForms(searchLiteral([set.title,set.zh,set.id].join(' ')));
 return canDisplayNetworkTarget(set)&&terms.every(term=>searchFormsMatch(title,term,(text,word)=>text.includes(word)));
}
export function mountCourseCatalog({network,add,bilingual}){
 const shell=document.querySelector('#alle-kursinhalte'), root=shell.querySelector('.course-catalog-body');
 const catalogueStatus=shell.querySelector('.course-catalog-status');
 const detailByGroup=new Map(), branchBodies=new Map(), fetched=new Map(), initializeGroup=new Map();
 let loading=null, expanded=false;
 let sectionState=getState();
 function updateState(patch){
   sectionState=catalogViewState({...sectionState,...patch});
   try{sessionStorage.setItem(groupsStateKey,JSON.stringify(sectionState));}catch{/* browsing remains available */}
 }
 const shortLabel=(title,zh,fallback)=>[title,zh||fallback];
 const deCount=(count,noun)=>count+' '+noun;
 function status(parent,de,zh){
   const p=bilingual(parent,'p',[de,zh]);p.setAttribute('role','status');return p;
 }
 function fetchSet(set){
   if(!fetched.has(set.id)){
     const result=readJSON('inhalte/lernen/sets/'+set.file,{recover:false}).then(data=>validateSet(data,set));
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
   const topic=topicNavigation(set.id);
   if(topic){
     const related=add(disclosure,'div',null,'learning-related');
     bilingual(related,'p',['Passende Fähigkeiten','相关学习技能']);
     topicLinksInto(related,topic.capabilities,bilingual);
   }
   const body=add(disclosure,'div');
   let ready=false,pending=false;
   const complete=async()=>{
     if(ready||pending||!disclosure.isConnected||!canDisplayNetworkTarget(set))return;
     pending=true;body.replaceChildren();status(body,'Einträge laden …','正在加载条目…');
     try{
       const items=await fetchSet(set);
       if(!disclosure.isConnected||!canDisplayNetworkTarget(set))return;
       body.replaceChildren();
       const entries=document.createElement('ol');entries.className='course-entry-list';
       const render=visible=>{
         if(!canDisplayNetworkTarget(set))return;
         entries.replaceChildren();
         for(const {entry,index} of visible){
           const row=add(entries,'li');row.value=index+1;
           const item=bilingual(row,'a',[entry.prompt,entryChineseTitle(entry,'第 '+(index+1)+' 项')]);
           const source=directEntryHref(set,entry);
           const scoped=()=>markNetworkDeparture(source,location.href,new URL(location.href).searchParams.get('netz-v4'));
           item.href=scoped();item.dataset.courseEntry=entryKey(set.id,entry.id);
           // The shared A/B switch may update history without recreating the catalog.
           for(const event of ['click','auxclick','contextmenu'])item.addEventListener(event,()=>{item.href=scoped();});
         }
       };
       if(topic){
         const filterKey=catalogFilterKey(group,set.id);
         buildTopicFilter(body,items,render,add,bilingual,{selected:sectionState.filters[filterKey],onChange:value=>{
           const filters={...sectionState.filters};delete filters[filterKey];filters[filterKey]=value;
           updateState({filters});
         }});
       }else render(items.map((entry,index)=>({entry,index})));
       body.append(entries);
       ready=true;
     }catch{
       if(!disclosure.isConnected||!canDisplayNetworkTarget(set))return;
       body.replaceChildren();
       status(body,'Diese Einträge konnten nicht geladen werden.','无法加载此主题的条目。');
       const retry=bilingual(body,'button',['Erneut laden','重新加载']);retry.type='button';retry.addEventListener('click',complete);
     }finally{pending=false;}
   };
   disclosure.addEventListener('toggle',()=>{
     if(!disclosure.open||!canDisplayNetworkTarget(set))return;
     updateState({group,set:set.id});void complete();
   });
   if(sectionState.group===group&&sectionState.set===set.id){disclosure.open=true;void complete();}
 }
 function renderGroup(group,details,body,sets,aliases){
   const search=bilingual(body,'label',['In diesem Bereich Themen suchen','在此领域搜索主题']);
   const input=add(search,'input');input.type='search';input.maxLength=80;input.value=sectionState.queries[group]??'';
   const result=status(body,'','');
   const listed=add(body,'ul',null,'course-collection-list');
   function draw(){
     if(!canDisplayNetwork())return;
     const matches=set=>courseCatalogMatch(set,input.value);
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
   const filter=()=>{updateState({queries:{...sectionState.queries,[group]:input.value}});draw();};
   input.addEventListener('input',filter);draw();
   return setId=>{
     const find=()=>[...listed.querySelectorAll('[data-course-set]')].find(detail=>detail.dataset.courseSet===setId);
     const target=find();
     if(target||!input.value)return target;
     input.value='';filter();return find();
   };
 }
 function build(catalogue){
   if(!canDisplayNetwork())return;
   const sets=catalogue.filter(set=>canDisplayNetworkTarget(set));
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
       if(!branchBodies.has(group))branchBodies.set(group,renderGroup(group,details,body,own,aliases));
       return branchBodies.get(group);
     };
     initializeGroup.set(group,initialize);
     details.addEventListener('toggle',()=>{
       if(!details.open||!canDisplayNetwork())return;
       if(sectionState.group!==group)updateState({group,set:null});
       initialize();
     });
     if(sectionState.group===group){details.open=true;initialize();}
   }
 }
 function load(){
   if(expanded||!canDisplayNetwork())return Promise.resolve();
   if(loading)return loading;
   catalogueStatus.textContent='Kursinhalte laden … · 正在加载课程内容…';
   loading=readJSON('inhalte/lernen/katalog.json',{recover:false}).then(validateCatalogue).then(build).catch(()=>{
     if(!canDisplayNetwork())return;
     catalogueStatus.textContent='Kursinhalte konnten nicht geladen werden. · 无法加载课程内容。';
     root.replaceChildren();
     const retry=bilingual(root,'button',['Erneut laden','重新加载']);retry.type='button';
     retry.addEventListener('click',()=>topicForHash(location.hash)?restoreFromHash():load());
   }).finally(()=>{loading=null;});
   return loading;
 }
 async function open(group){
   if(!canDisplayNetwork())return;
   shell.open=true;
   await load();
   if(!canDisplayNetwork())return;
   const target=detailByGroup.get(group);
   if(target){target.open=true;target.querySelector('summary').focus();}
   else shell.querySelector('summary').focus();
 }
 shell.addEventListener('toggle',()=>{if(shell.open)void load();});
 async function restoreFromHash(){
   const route=location.hash, id=topicForHash(route);
   if(!canDisplayNetwork()||(route!==topicsHash&&!id))return;
   shell.open=true;
   await load();
   if(!id||location.hash!==route||!canDisplayNetworkTarget(id))return;
   const [group]=topicNavigation(id).groups, details=detailByGroup.get(group);
   const target=initializeGroup.get(group)?.()(id);
   if(!target)return;
   details.open=true;target.open=true;
   target.querySelector('summary').focus({preventScroll:true});
   target.scrollIntoView({block:'nearest'});
 }
 window.addEventListener('hashchange',restoreFromHash);
 const guard=event=>{
   const link=event.target.closest('a');
   if(link&&!canDisplayNetworkTarget(link.href))event.preventDefault();
 };
 for(const event of ['click','auxclick','contextmenu'])shell.addEventListener(event,guard,true);
 watchExamState(()=>{
   if(canDisplayNetwork())return;
   shell.open=false;expanded=false;
   root.replaceChildren();catalogueStatus.replaceChildren();
   detailByGroup.clear();branchBodies.clear();initializeGroup.clear();fetched.clear();
 });
 if(sectionState.group){shell.open=true;void load();}
 void restoreFromHash();
 return {open};
}
