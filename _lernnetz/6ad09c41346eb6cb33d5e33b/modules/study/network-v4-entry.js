import {canDisplayNetwork as allowed} from './exam-network-policy.js';
import {networkEntryHref} from './network-return-route.js';
export const startup=(async()=>{
 if(!allowed())return;
 const canonical=networkEntryHref(location.href);
 if(canonical!==location.href){
   try{history.replaceState(history.state,'',canonical);}
   catch{location.replace(canonical);return;}
 }
 const preview=new URL(location.href).searchParams.get('netz-v4');
 if(preview!=='legacy'){
   const {mountNetworkV4}=await import('./network-v4-view.js');
   if(allowed())await mountNetworkV4(preview==='pilot'?'pilot':'all');
 }else{
   await import('./skill-network.js');
 }
 if(allowed())await import('./skill-network-capabilities-ui.js');
})();
