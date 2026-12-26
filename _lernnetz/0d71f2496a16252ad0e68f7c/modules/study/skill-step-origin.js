import {networkEntryHref} from './network-return-route.js';

// Map-start observer: keep this module independent of the course content
// and capability registries so the graph starts loading immediately.
const mapChoices={
 'netz-v4':['all','pilot','legacy'],'netz-gruppen':['v2','v2-voll'],
 'netz-gesten':['a','b'],'netz-schritte':['v3'],
};
const mapEntry='faehigkeiten-baum.html';
const pendingKey='a1-skill-network-origin:departure';
const maxHandoffAge=15000;
export const urlOf=(href,base)=>{try{return new URL(href,base);}catch{return null;}};
const http=url=>url&&/^https?:$/.test(url.protocol)&&!url.username&&!url.password;
export const plainActivation=event=>!event.defaultPrevented&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey;

export function courseStudyRoute(url) {
 if(!http(url))return null;
 const base=new URL('./',url);
 if(![base.pathname,base.pathname+'index.html'].includes(url.pathname))return null;
 const repeating=url.hash.endsWith('?wiederholen=1');
 const hash=repeating?url.hash.slice(0,-'?wiederholen=1'.length):url.hash;
 const rail=/^#lernweg\/pilot-zug(?:\/([a-z0-9-]{1,100}))?$/u.exec(hash);
 if(rail)return repeating&&!rail[1]?null:{type:'rail',path:null,step:rail[1]??null};
 const skill=/^#lernweg\/faehigkeiten(?:\/([a-z0-9-]{1,100})(?:\/([a-z0-9-]{1,100}))?)?$/u.exec(hash);
 if(!skill||repeating&&!skill[1])return null;
 return {type:'skills',path:skill[1]??null,step:skill[2]??null};
}

export function mapSource(source,target,allowAbility=()=>true) {
 const map=urlOf(source),base=new URL('./',target);
 if(!http(map)||map.origin!==base.origin||map.pathname!==base.pathname+mapEntry)return null;
 const clean=new URL(map.pathname,map.origin);
 for(const [name,choices] of Object.entries(mapChoices)){
   const values=map.searchParams.getAll(name);
   if(values.length>1||values.length===1&&!choices.includes(values[0]))return null;
   if(values.length)clean.searchParams.set(name,values[0]);
 }
 const anchor=/^#faehigkeiten\/([a-z0-9-]{1,100})(?:\/folge)?$/u.exec(map.hash);
 if(anchor&&allowAbility(anchor[1]))clean.hash=map.hash;
 return new URL(networkEntryHref(clean.href));
}

export function matchesMapOptions(target,map) {
 return Object.keys(mapChoices).concat('netz-ursprung').every(name=>{
   const values=target.searchParams.getAll(name);
   return !values.length||values.length===1&&values[0]===map.searchParams.get(name==='netz-ursprung'?'netz-v4':name);
 });
}

export function rememberSkillMapClick(event,browser=globalThis) {
 if(!plainActivation(event))return;
 const anchor=event.target?.closest?.('a[href]');
 if(!anchor||anchor.hasAttribute('download')||(anchor.target&&anchor.target!=='_self'))return;
 const target=urlOf(anchor.href);
 if(!courseStudyRoute(target))return;
 const source=mapSource(browser.location.href,target);
 if(!source||!matchesMapOptions(target,source))return;
 // Referrers do not contain fragments. Capture only an actual activation
 // with a matching destination. The course validates authored route and
 // ability membership before this tentative handoff can justify a return.
 try{browser.sessionStorage.setItem(pendingKey,JSON.stringify({target:target.href,source:source.href,time:Date.now()}));}catch{}
}

export function takeSkillMapClick(browser,initial) {
 let pending=null;
 try{
   const value=browser.sessionStorage.getItem(pendingKey);
   if(value){browser.sessionStorage.removeItem(pendingKey);pending=JSON.parse(value);}
 }catch{}
 return pending?.target===initial.href&&Date.now()-pending.time>=0&&Date.now()-pending.time<maxHandoffAge?pending.source:null;
}
