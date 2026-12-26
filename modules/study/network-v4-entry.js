import {canDisplayNetwork as allowed} from './exam-network-policy.js';
import {focusNetworkSearch,networkEntryHref,networkWithoutSearchHref,requestsNetworkSearch} from './network-return-route.js';
import {rememberSkillMapClick} from './skill-step-origin.js';
export const startup=(async()=>{
 const clearSearchEntry=()=>{
   const clean=networkWithoutSearchHref(location.href);
   if(clean!==location.href){
     try{history.replaceState(history.state,'',clean);}catch{/* no forced reload */}
   }
 };
 const nav=performance.getEntriesByType('navigation')[0]?.type??
   (performance.navigation?.type===0?'navigate':null);
 let pending=allowed()&&requestsNetworkSearch(location.href,nav);
 const cancel=()=>completeSearchEntry(false);
 const interruptEvents=['pointerdown','keydown','wheel','popstate','pagehide'];
 function completeSearchEntry(ready){
   const shouldFocus=pending&&ready&&allowed()&&requestsNetworkSearch(location.href,nav);
   pending=false;
   for(const event of interruptEvents)window.removeEventListener(event,cancel,true);
   try{
     if(shouldFocus)focusNetworkSearch(document.querySelector('#graph-search #search-input'));
   }finally{clearSearchEntry();}
 }
 if(pending)for(const event of interruptEvents)window.addEventListener(event,cancel,{capture:true,once:true});
 else clearSearchEntry();
 if(!allowed())return;
 const canonical=networkEntryHref(location.href);
 if(canonical!==location.href){
   try{history.replaceState(history.state,'',canonical);}
   catch{location.replace(canonical);return;}
 }
 document.addEventListener('click',event=>{if(allowed())rememberSkillMapClick(event);});
 const preview=new URL(location.href).searchParams.get('netz-v4');
 if(preview!=='legacy'){
   const {mountNetworkV4}=await import('./network-v4-view.js');
   if(allowed())await mountNetworkV4(preview==='pilot'?'pilot':'all',{afterInitialRestore:pending?completeSearchEntry:null});
   else cancel();
 }else{
   await import('./skill-network.js');
 }
 if(allowed())await import('./skill-network-capabilities-ui.js');
 if(preview==='legacy'&&pending)requestAnimationFrame(()=>completeSearchEntry(true));
})();
