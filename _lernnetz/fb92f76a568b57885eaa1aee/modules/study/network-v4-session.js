import {cleanStepField} from './network-step-field.js';
import {stepGroupsKey} from './network-step-groups.js';
import {isPilotGroupKey,isFullBranchGroupKey,readingPilot,meetingPilot} from './network-v2-pilot-keys.js';
const maxFrames=24, modes=['themes','steps'];
export const networkStateKey=scope=>'a1-kurs-lernnetz-v4:'+(['all','pilot','all-v2','pilot-v2','all-v2-full','all-v2-full-v3','pilot-v2-full'].includes(scope)?scope:'pilot');
const number=Number.isFinite;
const groupToken=(f)=>f.mode==='themes'&&f.level===4&&/^package:set:[A-Za-z0-9][A-Za-z0-9._-]{0,149}$/.test(f.focus)&&
 typeof f.groupKey==='string'&&/^(?:sub:[a-z0-9:-]{1,150}|slice:[a-z0-9-]{1,70})$/.test(f.groupKey);
export function cleanNetworkFrame(f){
 if(!f||!modes.includes(f.mode)||typeof f.focus!=='string'||!f.focus||f.focus.length>320||!Number.isInteger(f.level)||f.level<1||f.level>4)return null;
 const pilotAnchor=f.mode==='themes'&&f.focus===meetingPilot||f.mode==='steps'&&f.focus==='a1-root'&&f.stepGroupKey===readingPilot;
 const fullAnchor=f.mode==='themes'&&f.level===3&&/^sub:[a-z0-9:-]{1,150}$/u.test(f.focus)||
   f.mode==='steps'&&f.focus==='a1-root'&&f.level===2&&typeof f.stepGroupKey==='string'&&stepGroupsKey.test(f.stepGroupKey);
 const validPilotKey=(pilotAnchor&&isPilotGroupKey(f.pilotGroupKey))||(fullAnchor&&isFullBranchGroupKey(f.pilotGroupKey));
 const validPilotPage=(pilotAnchor||fullAnchor)&&(!f.pilotGroupKey||validPilotKey)&&Number.isInteger(f.pilotPage)&&f.pilotPage>=0&&f.pilotPage<=(isPilotGroupKey(f.pilotGroupKey)?20:400);
 const stepField=f.mode==='steps'&&f.focus==='a1-root'&&f.level===1?cleanStepField(f.stepField):null;
 const {camera:c,viewport:v}=f;
 if(!c||![c.x,c.y,c.z].every(number)||c.z<=0||!v||![v.width,v.height].every(n=>number(n)&&n>0))return null;
 return {mode:f.mode,focus:f.focus,level:f.level,camera:{x:c.x,y:c.y,z:c.z},viewport:{width:v.width,height:v.height},...(Number.isInteger(f.nodesPage)&&f.nodesPage>=0&&f.nodesPage<=1000?{nodesPage:f.nodesPage}:{}),...(typeof f.layoutVersion==='string'&&/^[a-z0-9-]{1,48}$/.test(f.layoutVersion)?{layoutVersion:f.layoutVersion}:{}),...(f.mode==='themes'&&f.level===4&&typeof f.packageSubtopicId==='string'&&/^sub:[a-z0-9:-]{1,150}$/.test(f.packageSubtopicId)?{packageSubtopicId:f.packageSubtopicId}:{}),...(f.mode==='themes'&&f.level===4&&typeof f.packageThemeId==='string'&&/^t:[a-z0-9-]{1,100}$/.test(f.packageThemeId)?{packageThemeId:f.packageThemeId}:{}),...(groupToken(f)?{groupKey:f.groupKey}:{}),
  ...(f.mode==='steps'&&f.focus==='a1-root'&&f.level===2&&typeof f.stepGroupKey==='string'&&stepGroupsKey.test(f.stepGroupKey)?{stepGroupKey:f.stepGroupKey}:{}),
  ...(f.mode==='steps'&&f.focus==='a1-root'&&f.level===1&&typeof f.stepPreview==='string'&&stepGroupsKey.test(f.stepPreview)?{stepPreview:f.stepPreview}:{}),
  ...(stepField?{stepField}:{}),
  ...(validPilotKey?{pilotGroupKey:f.pilotGroupKey}:{}),...(validPilotPage?{pilotPage:f.pilotPage}:{}),
  ...(f.level>1&&f.wholeBranch===true?{wholeBranch:true}:{})};
}
// A map session stores navigation only. Never persist exercise answers,
// arbitrary objects, URLs, or other state copied from an exercise.
const viewId=value=>typeof value==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9:._/-]{0,319}$/.test(value)?value:null;
const scroll=value=>number(value)&&value>=0&&value<=200000?value:null;
export function cleanNetworkViewUI(raw){
 if(!raw||typeof raw!=='object')return null;
 const query=typeof raw.query==='string'?raw.query.replace(/[\u0000-\u001f\u007f]/gu,' ').slice(0,160):'';
 const group=viewId(raw.group),searchId=query.trim()?viewId(raw.searchId):null;
 const listId=viewId(raw.listId),mapId=viewId(raw.mapId),focus=['search','list','map'].includes(raw.focus)?raw.focus:null;
 const queryLimit=Number.isInteger(raw.queryLimit)&&raw.queryLimit>=40&&raw.queryLimit<=4000&&raw.queryLimit%40===0?raw.queryLimit:40;
 const documentScroll=scroll(raw.documentScroll),listScroll=scroll(raw.listScroll),resultScroll=scroll(raw.resultScroll);
 const track=['words','grammar','listening','reading','response'].includes(raw.selectedTrack)?raw.selectedTrack:null;
 const flags={...(track?{selectedTrack:track}:{}),...(raw.cross===true?{cross:true}:{}),...(raw.sequence===true?{sequence:true}:{})};
 const state={...(query?{query,queryLimit}:{}),...(group?{group}:{}),...(searchId?{searchId}:{}),...(listId?{listId}:{}),...(mapId?{mapId}:{}),
  ...(focus?{focus}:{}),...(documentScroll!==null?{documentScroll}:{}),...(listScroll!==null?{listScroll}:{}),...(resultScroll!==null?{resultScroll}:{}),...flags};
 return Object.keys(state).length?state:null;
}
export function cleanNetworkState(raw){
 const entries=Object.fromEntries(modes.flatMap(mode=>{
   const state=raw?.views?.[mode],frame=cleanNetworkFrame(state?.frame);
   if(frame?.mode!==mode)return [];
   const history=(Array.isArray(state.history)?state.history:[]).slice(-maxFrames).map(cleanNetworkFrame).filter(f=>f?.mode===mode);
   const ui=cleanNetworkViewUI(state.ui);
   return [[mode,{frame,history,list:state.list===true,...(ui?{ui}:{})}]];
 }));
 return {mode:modes.includes(raw?.mode)?raw.mode:'themes',views:entries};
}
// Fallback is scoped to this document, not shared with a different storage
// object, and intentionally disappears on reload when browser storage is blocked.
const standalone=new Map(), volatileByStorage=new WeakMap();
function defaultStorage(){try{return sessionStorage;}catch{return null;}}
function volatile(storage){
 if(!storage||typeof storage!=='object')return standalone;
 let data=volatileByStorage.get(storage);if(!data)volatileByStorage.set(storage,data=new Map());
 return data;
}
export function readNetworkState(scope,storage=defaultStorage()){
 const key=networkStateKey(scope),fallback=volatile(storage).get(key);
 try{
   if(typeof storage?.getItem!=='function'||fallback)return cleanNetworkState(fallback);
   return cleanNetworkState(JSON.parse(storage.getItem(key)??'null'));
 }catch{return cleanNetworkState(fallback);}
}
export function writeNetworkState(scope,state,storage=defaultStorage()){
 const key=networkStateKey(scope),data=volatile(storage),clean=cleanNetworkState(state);
 try{
   if(typeof storage?.setItem!=='function')throw Error('Session storage unavailable');
   storage.setItem(key,JSON.stringify(clean));data.delete(key);return true;
 }catch{data.set(key,clean);return false;}
}
// Keep the selected canonical object across projections without carrying over
// a mismatched camera, graph page, or the other mode's history. Explicit view
// switching can prioritize the previous frame of that view instead.
export function resolveNetworkSwitch(currentId,target,available,rootId,{preferPrevious=false}={}){
 const previous=target?.frame;
 if(preferPrevious&&previous&&!available(previous.focus)){
   const nearest=resolveNetworkRestore(target,available,rootId);
   return {...nearest,list:target.list===true,...(target.ui?{ui:target.ui}:{})};
 }
 const focus=preferPrevious&&available(previous?.focus)?previous.focus:
   available(currentId)?currentId:available(previous?.focus)?previous.focus:rootId;
 return {focus,frame:previous?.focus===focus?previous:null,history:target?.history??[],list:target?.list===true,
  ...(target?.ui?{ui:target.ui}:{})};
}

// Removed targets are never opened through stale session data. Pick the
// closest permitted ancestor already visited in this same view.
export function resolveNetworkRestore(state,available,rootId){
 const wanted=state?.focus??state?.frame?.focus;
 const history=(state?.history??[]).filter(f=>f?.focus&&available(f.focus)).slice(-maxFrames);
 if(!wanted)return {focus:rootId,frame:null,history,missing:false};
 if(available(wanted))return {focus:wanted,frame:state?.frame?.focus===wanted?state.frame:null,history,missing:false};
 const previous=history.pop()??null;
 return {focus:previous?.focus??rootId,frame:previous,history,missing:true};
}
