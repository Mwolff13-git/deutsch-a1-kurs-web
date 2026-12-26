import {capabilityById} from './learning-capabilities-v1.js';
import {markNetworkDeparture,networkReturnHref} from './network-return-route.js';
import {skillPaths} from './skill-tree-data.js?v=netz11';
import {pilotSteps} from './rail-pilot-data.js?v=skills-site3';
import {courseStudyRoute,mapSource,matchesMapOptions,plainActivation,takeSkillMapClick,urlOf} from './skill-step-origin.js';

const stateKey='a1-skill-network-origin';
const mapEntry='faehigkeiten-baum.html';

// This is deliberately course-side. The lightweight observer's potential
// target needs an actual authored route before the course accepts it.
function studyRoute(url) {
 const route=courseStudyRoute(url);
 if(!route)return null;
 const {type,path,step}=route;
 if(type==='rail')return !step||step==='abschluss'||pilotSteps.some(item=>item.id===step)?route:null;
 if(!path)return route;
 const branch=skillPaths.find(item=>item.id===path);
 return branch&&(!step||step==='abschluss'||branch.steps.some(item=>item.id===step))?route:null;
}
const actualMapSource=(source,target)=>mapSource(source,target,id=>capabilityById.has(id));

function sameHistoryEntry(target,here) {
 if(target===here.href)return true;
 // The course router drops an inactive sequence parameter in place, keeping
 // the existing history state. This doesn't change the requested exercise.
 if(here.searchParams.has('folge'))return false;
 const original=urlOf(target);
 if(!original?.searchParams.has('folge'))return false;
 original.searchParams.delete('folge');
 return original.href===here.href;
}

function returnFrom(source,here) {
 const scope=source.searchParams.get('netz-v4');
 const selection=scope==='legacy'?source.href:markNetworkDeparture(here.href,source.href,scope);
 // An exact ability/sequence hash takes precedence over a graph frame.
 return networkReturnHref('./'+mapEntry+source.hash,selection,{restore:!source.hash});
}

export function createSkillNavigation(browser=globalThis) {
 const {document,location,history,performance}=browser;
 const current=()=>urlOf(location?.href);
 function readContext(here) {
   if(!studyRoute(here))return null;
   const record=history?.state?.[stateKey];
   if(!sameHistoryEntry(record?.target,here))return null;
   const map=actualMapSource(record.source,here);
   return map&&matchesMapOptions(here,map)?map:null;
 }
 const initial=current();
 // NavigationTiming retains the original document URL across SPA hashes.
 // Reload and history traversal rely on the original entry's scoped state.
 const nav=performance?.getEntriesByType?.('navigation')?.[0];
 if(initial&&nav?.type==='navigate'&&nav.name===initial.href){
   const pending=takeSkillMapClick(browser,initial);
   if(!readContext(initial)&&studyRoute(initial)){
     const referrer=document?.referrer;
     const ref=referrer&&actualMapSource(referrer,initial);
     const handoff=actualMapSource(pending,initial);
     const map=handoff&&(!referrer||ref&&ref.href===handoff.href.split('#')[0])?handoff:ref;
     if(map&&matchesMapOptions(initial,map)){
       const record={target:initial.href,source:map.href};
       try{history.replaceState({...history.state,[stateKey]:record},'',initial.href);}
       catch{}
     }
   }
 }
 return {
   returnHref(){
     const here=current(),map=readContext(here);
     return map?returnFrom(map,here):null;
   },
   carry(anchor){
     anchor.addEventListener('click',event=>{
       if(!plainActivation(event))return;
       const here=current(),next=urlOf(anchor.href);
       const map=readContext(here),from=studyRoute(here),to=studyRoute(next);
       if(!map||!from||!to||from.type!==to.type||from.path!==to.path||next.origin!==here.origin||next.pathname!==here.pathname||next.search!==here.search||next.hash===here.hash)return;
       // Only explicitly connected local branch controls opt in. A separate
       // visit to the same hash never copies this historical entry's state.
       try{history.pushState({[stateKey]:{target:next.href,source:map.href}},'',next.href);}
       catch{return;}
       event.preventDefault();
       browser.dispatchEvent(new browser.HashChangeEvent('hashchange',{oldURL:here.href,newURL:next.href}));
     });
     return anchor;
   },
 };
}

// Called only by the course renderers, not by the map startup module. Both
// renderers share the same initial-document capture and scoped history entry.
let courseNavigation;
export function courseStudyNavigation(){return courseNavigation??=createSkillNavigation();}
