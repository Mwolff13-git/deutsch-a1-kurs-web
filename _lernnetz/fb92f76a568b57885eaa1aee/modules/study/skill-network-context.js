const key='a1-kurs-lernnetz-ansicht-v1';
const finite=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
export const isView=v=>v&&finite(v.x,-570,570)&&finite(v.y,-570,570)&&finite(v.z,.75,7);
export function validateGraphContext(value,byId){
 if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.selected!=='string'
    ||typeof value.group!=='string'||typeof value.cross!=='boolean'||!isView(value.view))return null;
 const node=byId.get(value.selected);
 if(!node||value.group!==(node.group??''))return null;
 const verbFocus=typeof value.verbFocus==='string'&&byId.get(value.verbFocus)?.position?value.verbFocus:null;
 return {selected:node.id,group:value.group,cross:value.cross,view:{x:value.view.x,y:value.view.y,z:value.view.z},...(verbFocus?{verbFocus}:{})};
}
function session(){try{return globalThis.sessionStorage;}catch{return undefined;}}
export function readGraphContext(byId,storage=session()){
 try{return validateGraphContext(JSON.parse(storage?.getItem(key)??'null'),byId);}catch{return null;}
}
export function writeGraphContext(value,byId,storage=session()){
 const clean=validateGraphContext(value,byId);
 try{if(!clean||!storage)return false;storage.setItem(key,JSON.stringify(clean));return true;}catch{return false;}
}
export function isGraphTap(start,end,sameTarget){
 return sameTarget&&!start.moved&&Math.hypot(end.clientX-start.x,end.clientY-start.y)<=6;
}
