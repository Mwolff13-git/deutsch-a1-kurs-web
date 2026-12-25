// Navigation marker contains only the allowlisted map scope. The actual
// return context stays in this browser tab and is never included in a URL.
const originParam='netz-ursprung';
const groupParam='netz-gruppen',gestureParam='netz-gesten';
function copyComparison(from,to,scope){
 const group=from.searchParams.get(groupParam);
 if(['v2','v2-voll'].includes(group))to.searchParams.set(groupParam,group);
 const gesture=from.searchParams.get(gestureParam);
 if(['a','b'].includes(gesture))to.searchParams.set(gestureParam,gesture);
}
export function markNetworkDeparture(target,current,scope){
 if(scope!=='all'&&scope!=='pilot')return target;
 try {
   const from=new URL(current),to=new URL(target,from);
   if(!/^https?:$/.test(from.protocol)||to.origin!==from.origin||to.pathname===from.pathname)return target;
   to.searchParams.set(originParam,scope);copyComparison(from,to,scope);
   return to.href;
 }catch{return target;}
}
export function networkReturnHref(path='./faehigkeiten-baum.html',current=globalThis.location?.href,{restore=true}={}){
 try{
   const from=new URL(current),to=new URL(path,from);
   if(!/^https?:$/.test(from.protocol)||to.origin!==from.origin||!to.pathname.endsWith('/faehigkeiten-baum.html'))return path;
   // The already selected full-map tab must not silently return to the
   // older default map. Keep only validated comparison options, never private state.
   const self=from.pathname===to.pathname&&from.searchParams.get('netz-gruppen')==='v2-voll'&&from.searchParams.get('netz-v4')!=='legacy'&&from.searchParams.get('netz-v4')!=='pilot';
   if(self&&!to.hash){
     to.searchParams.set('netz-v4','all');copyComparison(from,to,'all');
     return to.href;
   }
   const scope=from.searchParams.get(originParam);
   if(scope!=='all'&&scope!=='pilot')return path;
   to.searchParams.set('netz-v4',scope);copyComparison(from,to,scope);
   if(restore)to.searchParams.set('netz-zurueck','1');
   else to.searchParams.set(originParam,scope);
   return to.href;
 }catch{return path;}
}

// In a sequence a fresh link can carry ?folge and would otherwise drop the
// return marker. Preserve only the fixed enum on a same-course task route.
export function carryNetworkOrigin(href,current=globalThis.location?.href){
 try{
   const from=new URL(current),scope=from.searchParams.get(originParam);
   if(scope!=='all'&&scope!=='pilot')return href;
   const to=new URL(href,from),base=new URL('./',from);
   if(!/^https?:$/.test(from.protocol)||to.origin!==base.origin||
      ![base.pathname,base.pathname+'index.html'].includes(to.pathname)||
      !/^#(?:lernweg|ueben)\//u.test(to.hash))return href;
   to.searchParams.set(originParam,scope);copyComparison(from,to,scope);
   return to.href;
 }catch{return href;}
}
