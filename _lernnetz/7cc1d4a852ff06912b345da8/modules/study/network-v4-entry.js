import {canUseNetwork} from './exam-network-policy.js';
const allowed=()=>canUseNetwork()&&!document.body.hasAttribute('data-exam-blocked');
export const startup=(async()=>{
 if(!allowed())return;
 const preview=new URL(location.href).searchParams.get('netz-v4');
 if(preview!=='legacy'){
   const {mountNetworkV4}=await import('./network-v4-view.js');
   if(allowed())await mountNetworkV4(preview==='pilot'?'pilot':'all');
 }else{
   await import('./skill-network.js');
 }
 if(allowed())await import('./skill-network-capabilities-ui.js');
})();
