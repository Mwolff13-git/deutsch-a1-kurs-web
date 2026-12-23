import {stepGroupsKey} from './network-step-groups.js';
import {SEMANTIC_STEP_KEY} from './network-step-hierarchy.js';
const maxFrames=24, modes=['themes','steps'];
export const networkStateKey=scope=>'a1-kurs-lernnetz-v4:'+(scope==='all'?'all':'pilot');
const number=Number.isFinite;
const groupToken=(f)=>f.mode==='themes'&&f.level===4&&/^package:set:[A-Za-z0-9][A-Za-z0-9._-]{0,149}$/.test(f.focus)&&
 typeof f.groupKey==='string'&&/^(?:sub:[a-z0-9:-]{1,150}|slice:[a-z0-9-]{1,70})$/.test(f.groupKey);
export function cleanNetworkFrame(f){
 if(!f||!modes.includes(f.mode)||typeof f.focus!=='string'||!f.focus||f.focus.length>320||!Number.isInteger(f.level)||f.level<1||f.level>(f.mode==='steps'?5:4))return null;
 const {camera:c,viewport:v}=f;
 if(!c||![c.x,c.y,c.z].every(number)||c.z<=0||!v||![v.width,v.height].every(n=>number(n)&&n>0))return null;
 return {mode:f.mode,focus:f.focus,level:f.level,camera:{x:c.x,y:c.y,z:c.z},viewport:{width:v.width,height:v.height},...(Number.isInteger(f.nodesPage)&&f.nodesPage>=0&&f.nodesPage<=1000?{nodesPage:f.nodesPage}:{}),...(typeof f.layoutVersion==='string'&&/^[a-z0-9-]{1,48}$/.test(f.layoutVersion)?{layoutVersion:f.layoutVersion}:{}),...(f.mode==='themes'&&f.level===4&&typeof f.packageSubtopicId==='string'&&/^sub:[a-z0-9:-]{1,150}$/.test(f.packageSubtopicId)?{packageSubtopicId:f.packageSubtopicId}:{}),...(f.mode==='themes'&&f.level===4&&typeof f.packageThemeId==='string'&&/^t:[a-z0-9-]{1,100}$/.test(f.packageThemeId)?{packageThemeId:f.packageThemeId}:{}),...(groupToken(f)?{groupKey:f.groupKey}:{}),
  ...(f.mode==='steps'&&f.focus==='a1-root'&&f.level>=2&&f.level<=4&&typeof f.stepGroupKey==='string'&&SEMANTIC_STEP_KEY.test(f.stepGroupKey)&&
    (f.stepGroupKey.startsWith('sstage:')&&f.level===2||f.stepGroupKey.startsWith('sgrp:')&&(f.level===2||f.level===3)||f.stepGroupKey.startsWith('sfam:')&&f.level===4)?{stepGroupKey:f.stepGroupKey}:{}),
  ...(f.mode==='steps'&&f.focus==='a1-root'&&f.level===1&&typeof f.stepPreview==='string'&&stepGroupsKey.test(f.stepPreview)?{stepPreview:f.stepPreview}:{}),
  ...(f.level>1&&f.wholeBranch===true?{wholeBranch:true}:{})};
}
export function cleanNetworkState(raw){
 const entries=Object.fromEntries(modes.flatMap(mode=>{
   const state=raw?.views?.[mode],frame=cleanNetworkFrame(state?.frame);
   if(frame?.mode!==mode)return [];
   const history=(Array.isArray(state.history)?state.history:[]).slice(-maxFrames).map(cleanNetworkFrame).filter(f=>f?.mode===mode);
   return [[mode,{frame,history,list:state.list===true}]];
 }));
 return {mode:modes.includes(raw?.mode)?raw.mode:'themes',views:entries};
}
function defaultStorage(){try{return sessionStorage;}catch{return null;}}
export function readNetworkState(scope,storage=defaultStorage()){
 try{return cleanNetworkState(JSON.parse(storage?.getItem(networkStateKey(scope))??'null'));}
 catch{return cleanNetworkState(null);}
}
export function writeNetworkState(scope,state,storage=defaultStorage()){
 try{if(!storage)return false;storage.setItem(networkStateKey(scope),JSON.stringify(cleanNetworkState(state)));return true;}
 catch{return false;}
}
// Keep the selected canonical object across projections without carrying over
// a mismatched camera, graph page, or the other mode's history.
export function resolveNetworkSwitch(currentId,target,available,rootId){
 const previous=target?.frame;
 const focus=available(currentId)?currentId:available(previous?.focus)?previous.focus:rootId;
 return {focus,frame:previous?.focus===focus?previous:null,history:target?.history??[],list:target?.list===true};
}
