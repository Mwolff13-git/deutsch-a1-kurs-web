// Only route IDs and graph coordinates are stored, never course content.
const limit=24;
const token=value=>typeof value==='string'&&value.length>0&&value.length<=200;
const coordinate=value=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<10000;
const ids=(values,allow=token,max=limit)=>Array.isArray(values)?values.filter(allow).slice(-max):[];
export function restoreCourseContext(raw,{isSkill,isEntry,allow}){
 const skill=id=>token(id)&&isSkill(id)&&allow(id);
 const entry=id=>token(id)&&isEntry(id)&&allow(id);
 const verb=id=>token(id)&&/^(?:verb|grammar):[\p{L}\p{N}][\p{L}\p{N}-]{0,63}$/u.test(id)&&allow(id);
 const identity=id=>token(id)&&allow(id);
 const pose=value=>{
   if(!coordinate(value?.dx)||!coordinate(value?.dy))return null;
   const anchor=value.rootAnchor;
   const rootAnchor=coordinate(anchor?.x)&&coordinate(anchor?.y)?{x:anchor.x,y:anchor.y}:null;
   return {dx:value.dx,dy:value.dy,rootAnchor};
 };
 const frame=value=>{
   if(!value||typeof value!=='object')return null;
   if((value.skillId&&!skill(value.skillId))||(value.entryId&&!entry(value.entryId))||(value.verbId&&!verb(value.verbId)))return null;
   if(!Array.isArray(value.ids)||value.ids.length>4||!value.ids.every(identity))return null;
   return {
     ids:value.ids.slice(),skillId:value.skillId??null,skillStack:ids(value.skillStack,skill),
     entryId:value.entryId??null,entryStack:ids(value.entryStack,entry),verbId:value.verbId??null,
     highlight:identity(value.highlight)?value.highlight:null,focus:identity(value.focus)?value.focus:null,
     pose:pose(value.pose)
   };
 };
 const current=frame(raw);
 if(!current)return null;
 return {...current,mode:raw.mode==='list'?'list':'map',
   reverseFrames:Array.isArray(raw.reverseFrames)?raw.reverseFrames.slice(-limit).map(frame).filter(Boolean):[]};
}
