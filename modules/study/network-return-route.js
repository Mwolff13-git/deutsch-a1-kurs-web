// Navigation markers contain only allowlisted view settings. Actual return
// context remains in this browser tab; no saved node or learner data in URLs.
const originParam='netz-ursprung', scopeParam='netz-v4', groupParam='netz-gruppen', gestureParam='netz-gesten', expansionParam='netz-schritte';
const searchParam='netz-suche';
const mapScopes=['all','pilot','legacy'], groups=['v2','v2-voll'], gestures=['a','b'];
const mapPath=url=>url.pathname.endsWith('/faehigkeiten-baum.html');
const read=(url,key,values)=>values.includes(url.searchParams.get(key))?url.searchParams.get(key):null;
const mapScope=url=>read(url,scopeParam,mapScopes);
const originScope=url=>read(url,originParam,['all','pilot']);
const groupMode=url=>read(url,groupParam,groups);
const expansionMode=url=>url.searchParams.getAll(expansionParam).length===1&&url.searchParams.get(expansionParam)==='v3'&&
 url.searchParams.getAll(groupParam).length===1&&groupMode(url)==='v2-voll'&&
 (mapPath(url)?url.searchParams.getAll(scopeParam).length===1&&mapScope(url)==='all':
   (!url.searchParams.has(scopeParam)||url.searchParams.getAll(scopeParam).length===1&&mapScope(url)==='all')&&
   (!url.searchParams.has(originParam)||url.searchParams.getAll(originParam).length===1&&originScope(url)==='all'));
const cleanExpansion=url=>{if(!expansionMode(url))url.searchParams.delete(expansionParam);};
function copyComparison(from,to,{group=true,expansion=true}={}){
 const mode=groupMode(from),gesture=read(from,gestureParam,gestures);
 if(group&&mode&&!groupMode(to))to.searchParams.set(groupParam,mode);
 if(gesture&&!read(to,gestureParam,gestures))to.searchParams.set(gestureParam,gesture);
 if(expansion&&expansionMode(from)&&!to.searchParams.has(expansionParam))to.searchParams.set(expansionParam,'v3');
 cleanExpansion(to);
}

// A bare map entry is now the full V2 course. An explicit all/pilot/legacy
// scope without a group remains the earlier comparison map. Canonicalize
// the default before loading the graph so its comparison links can remove
// the group while preserving the explicitly selected scope.
export function networkEntryHref(current=globalThis.location?.href){
 try {
   const url=new URL(current);
   if(!/^https?:$/.test(url.protocol)||!mapPath(url))return current;
   if(!mapScope(url)){
     url.searchParams.set(scopeParam,'all');
     if(!groupMode(url))url.searchParams.set(groupParam,'v2-voll');
   }
   cleanExpansion(url);return url.href;
 }catch{return current;}
}
export function markNetworkDeparture(target,current,scope){
 if(scope!=='all'&&scope!=='pilot')return target;
 try {
   const from=new URL(current),to=new URL(target,from);
   if(!/^https?:$/.test(from.protocol)||to.origin!==from.origin||to.pathname===from.pathname)return target;
   to.searchParams.set(originParam,scope);copyComparison(from,to);
   return to.href;
 }catch{return target;}
}
export function networkReturnHref(path='./faehigkeiten-baum.html',current=globalThis.location?.href,{restore=true}={}){
 try{
   const from=new URL(current),to=new URL(path,from);
   if(!/^https?:$/.test(from.protocol)||to.origin!==from.origin||!mapPath(to))return path;
   const self=from.pathname===to.pathname;
   const marked=originScope(from);
   if(from.searchParams.has(originParam)&&!marked&&!self&&!groupMode(from))return path;
   const selection=self?new URL(networkEntryHref(from.href)):from;
   const explicit=mapScope(to),explicitGroup=groupMode(to);
   // Explicit destinations win (including the old ungrouped comparison).
   // Otherwise prefer the actual departure marker, a markerless full sequence,
   // or the ordinary released full-map entry, in that order.
   if(!explicit){
     const scope=self?mapScope(selection):marked;
     to.searchParams.set(scopeParam,scope??'all');
     if(!explicitGroup){
       if(groupMode(selection))to.searchParams.set(groupParam,groupMode(selection));
       else if(!scope)to.searchParams.set(groupParam,'v2-voll');
     }
   }
   copyComparison(selection,to,{group:false,expansion:!explicit&&!explicitGroup});
   if((!self||groupMode(selection)!=='v2-voll')&&marked&&restore&&!to.hash&&!explicit&&!explicitGroup)to.searchParams.set('netz-zurueck','1');
   else to.searchParams.delete('netz-zurueck');
   // Explicit catalogue/ability links never restore a stale frame on arrival.
   // Keep the original marker on explicit links for earlier comparison maps,
   // so their separate Back action still restores the original pilot context.
   if(!restore&&marked&&groupMode(selection)!=='v2-voll')to.searchParams.set(originParam,marked);
   else to.searchParams.delete(originParam);
   return to.href;
 }catch{return path;}
}


// The Start shortcut opens the same map as regular navigation, without
// requesting a return to the previously activated control. Its only new
// parameter is an intent to focus search, never the search text itself.
export function networkSearchHref(current=globalThis.location?.href){
 const path='./faehigkeiten-baum.html';
 try {
   const from=new URL(current);
   if(!/^https?:$/.test(from.protocol))return path;
   const explicit=!mapPath(from)&&!originScope(from)?mapScope(from):null;
   const destination=explicit?path+'?'+scopeParam+'='+explicit+(groupMode(from)?'&'+groupParam+'='+groupMode(from):''):path;
   const to=new URL(networkReturnHref(destination,from.href,{restore:false}),from);
   // No stale return or departure marker belongs on an ordinary entrance.
   to.searchParams.delete(originParam);
   if(explicit&&expansionMode(from))to.searchParams.set(expansionParam,'v3');
   cleanExpansion(to);
   to.searchParams.set(searchParam,'1');
   return to.href;
 }catch{return path;}
}

export function networkWithoutSearchHref(current){
 try{
   const url=new URL(current);
   if(!mapPath(url)||!url.searchParams.has(searchParam))return current;
   url.searchParams.delete(searchParam);
   return url.href;
 }catch{return current;}
}

export function requestsNetworkSearch(current,navigationType){
 try{
   const url=new URL(current), markers=url.searchParams.getAll(searchParam);
   // A capability anchor and a verified return keep their own navigation.
   return navigationType==='navigate'&&mapPath(url)&&!url.hash&&url.searchParams.get('netz-zurueck')!=='1'&&
     markers.length===1&&markers[0]==='1';
 }catch{return false;}
}

export function focusNetworkSearch(input){
 if(!input||input.disabled||!input.getClientRects().length)return false;
 input.focus({preventScroll:true});
 input.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'});
 return input.ownerDocument.activeElement===input;
}

// In a sequence a fresh link can carry ?folge and otherwise drop a return
// marker or the markerless full-sequence settings. Only same-course task
// routes are eligible; external, exam, and other paths are handled separately.
export function carryNetworkOrigin(href,current=globalThis.location?.href){
 try{
   const from=new URL(current),scope=originScope(from);
   if(!scope&&!groupMode(from))return href;
   const to=new URL(href,from),base=new URL('./',from);
   if(!/^https?:$/.test(from.protocol)||to.origin!==base.origin||
      ![base.pathname,base.pathname+'index.html'].includes(to.pathname)||
      !/^#(?:lernweg|ueben)\//u.test(to.hash))return href;
   if(scope)to.searchParams.set(originParam,scope);
   copyComparison(from,to);
   return to.href;
 }catch{return href;}
}

// Preserve selected comparison only across same-course global navigation.
// A tab's current map choice travels with the explicit route; no persisted
// learner data, unrelated query parameters or arbitrary URL is carried over.
export function carryCourseNavigation(href,current=globalThis.location?.href){
 try{
   const from=new URL(current),to=new URL(href,from);
   if(!/^https?:$/.test(from.protocol)||from.origin!==to.origin||!/^#(?:start|lernweg|fortschritt)$/.test(to.hash))return href;
   const scope=mapPath(from)?mapScope(from):originScope(from);
   if(scope==='all'||scope==='pilot')to.searchParams.set(originParam,scope);
   copyComparison(from,to);
   return to.href;
 }catch{return href;}
}

// Dashboard links into the two same-course submodules retain the current
// map origin/options, without copying unrelated parameters or cross-site URLs.
export function carryCourseModule(href,current=globalThis.location?.href){
 try{
   const from=new URL(current),to=new URL(href,from),base=new URL('./',from);
   if(!/^https?:$/.test(from.protocol)||to.origin!==base.origin||
      !['verben/','verben/index.html','uhr/','uhr/index.html'].some(path=>new URL(path,base).pathname===to.pathname))return href;
   const scope=mapPath(from)?mapScope(from):originScope(from);
   if(scope==='all'||scope==='pilot')to.searchParams.set(originParam,scope);
   copyComparison(from,to);return to.href;
 }catch{return href;}
}
