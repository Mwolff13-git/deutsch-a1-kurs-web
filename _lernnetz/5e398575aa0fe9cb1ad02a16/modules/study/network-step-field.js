// The field lens is visual only. It derives a screen layout from the existing
// groups; it never filters the underlying group list or changes knowledge IDs.
const EXPAND=1.72, MAX=3.6, MIN=1.025;
const BAND_TOP=34, MIN_STRIP=18, FULL_STRIP=27, FIELD_GAP=5, BOTTOM=6;
// Enough for the bilingual title, full group marker and its first preview row.
const MIN_ACTIVE=130, GROUP_Y=66;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const between=(a,b,t)=>a+(b-a)*t;
const validStage=n=>Number.isInteger(n)&&n>=1&&n<=5;
export function cleanStepField(value){
 if(!validStage(value?.stage)||!Number.isFinite(value.z)||value.z<MIN||value.z>MAX||
    ![value.panX,value.panY].every(p=>Number.isFinite(p)&&p>=0&&p<=1))return null;
 const family=typeof value.familyId==='string'&&/^pilot-group:(?:lesen|steps:sgrp:[1-5]:(?:words|grammar|listening|reading|response)):(?:[a-z0-9:-]{1,60})$/.test(value.familyId)&&
   Number.isFinite(value.familyZ)&&value.familyZ>1&&value.familyZ<=MAX;
 return {stage:value.stage,z:value.z,panX:value.panX,panY:value.panY,...(family?{familyId:value.familyId,familyZ:value.familyZ}:{})};
}
export function stepFieldAvailable(frame){
 // A very short canvas (orientation, keyboard, embedded window) should
 // keep the original overview/list rather than paint unusable micro-strips.
 return frame?.width>=210&&frame.height>=BAND_TOP+BOTTOM+4*(FIELD_GAP+FULL_STRIP)+MIN_ACTIVE;
}
export function hitStepBand(point,bands){
 return bands?.find(({rect})=>point.x>=rect.x&&point.x<=rect.x+rect.w&&
   point.y>=rect.y&&point.y<=rect.y+rect.h)?.stage??null;
}
export const canGrowStepField=state=>!state||state.z<MAX-1e-6;
export const inStepClip=(p,clip,pad=0)=>p.x-pad>=clip.x&&p.x+pad<=clip.x+clip.w&&
 p.y-pad>=clip.y&&p.y+pad<=clip.y+clip.h;
export const stepBoxInClip=(box,clip)=>inStepClip(box,clip)&&inStepClip({x:box.x+box.w,y:box.y+box.h},clip);

// A wider, panned field can put a visible group close to a clipping edge.
// Fill available space symmetrically first; preserve useful text width by
// nudging only the caption when an edge leaves too little. The dot itself
// doesn't move and stays directly under the readable span.
export function stepGroupCaptionDock(p,clip,cellWidth){
 const safe=2*Math.min(p.x-clip.x,clip.x+clip.w-p.x)-4;
 const width=Math.min(cellWidth-10,192,clip.w-4,Math.max(92,safe));
 return {width,x:clamp(p.x,clip.x+width/2+2,clip.x+clip.w-width/2-2)};
}


export function layoutStepField(base,grouped,state,frame,families=null){
 if(!state||!stepFieldAvailable(frame)||base?.bands?.length!==5)return null;
 const hasFamilies=grouped.groups.some(g=>g.stage===state.stage&&families?.get(g.id)?.groups?.length);
 const minActive=hasFamilies?176:MIN_ACTIVE;
 const t=clamp(Math.log(state.z)/Math.log(EXPAND),0,1),{width,height}=frame;
 const gap=between(7,FIELD_GAP,t);
 const top=Math.min(between(base.bands[0].minY,BAND_TOP,t),height-BOTTOM-4*(gap+MIN_STRIP)-minActive);
 const h0=base.bands[0].maxY-base.bands[0].minY;
 const available=height-top-BOTTOM-4*gap;
 // Weak spreading must not replace the overview with a blank field. Make
 // the initial reading layout viable before further optical interpolation.
 const h=Math.min(between(h0,Math.min(FULL_STRIP,h0),t),(available-minActive)/4);
 const activeH=available-4*h;
 const bands=[]; let y=top;
 for(let stage=1;stage<=5;stage++){
   const rect={x:5,y,w:width-10,h:stage===state.stage?activeH:h};
   const header=rect.h>=18?{x:12,y:y+3,w:width-24,h:14}:null;
   bands.push({stage,rect,header,polygon:null});
   y+=rect.h+gap;
 }
 const active=bands[state.stage-1].rect;
 // Preserve visual breathing room whenever possible. On compact weak zoom,
 // keep the first actual family preview available instead of clipping all.
 const compactFamilyGap=active.h<195;
 const clip={x:active.x+5,y:active.y+21,w:active.w-10,h:Math.max(1,active.h-26)};
 const groups=grouped.groups.filter(g=>g.stage===state.stage);
 const columns=Math.max(1,Math.min(groups.length,width>=620?4:2));
 // Box expansion stops once the other four stages are header-only.
 // Additional spreading gives the active points more room inside that box.
 const spread=clamp(state.z/EXPAND,1,MAX/EXPAND);
 const widthScale=between(1,1.48,(spread-1)/(MAX/EXPAND-1));
 const contentWidth=clip.w*widthScale,cellWidth=contentWidth/columns;
 const pitch=between(12,26,(spread-1)/(MAX/EXPAND-1));
 const memberCols=Math.max(1,Math.floor((cellWidth-22)/pitch));
 const content=new Map(), familyBoxes=new Map(), familyIds=[];
 let contentHeight=0;
 for(let i=0;i<groups.length;i+=columns){
   const row=groups.slice(i,i+columns);
   let rowHeight=0;
   for(const [column,g] of row.entries()){
     const x=cellWidth*(column+.5)+(columns-row.length)*cellWidth/2;
     const y=contentHeight+GROUP_Y;
     content.set(g.id,{x,y});
     const branch=families?.get(g.id);
     const parts=branch?.groups??[];
     const placeMembers=(members,start,pad=0,dotPitch=pitch)=>{
       const count=Math.max(1,Math.floor((cellWidth-22-pad)/dotPitch));
       members.forEach((id,j)=>{
         const rowIndex=Math.floor(j/count),len=Math.min(count,members.length-rowIndex*count);
         content.set(id,{x:x+((j%count)-(len-1)/2)*dotPitch,y:start+rowIndex*dotPitch});
       });
       return Math.max(1,Math.ceil(members.length/count))*dotPitch;
     };
     if(parts.length){
       // The competency stays fixed above independently labelled family
       // pockets. The underlying canonical preview nodes occur exactly once.
       let next=y+(compactFamilyGap?18:25);
       for(const part of parts){
         const zoom=state.familyId===part.id?state.familyZ??1:1;
         const markerOffset=compactFamilyGap?36:47;
         const extra=(zoom-1)*12, markerY=next+markerOffset;
         const localPitch=pitch*zoom;
         content.set(part.id,{x,y:markerY});
         familyIds.push(part.id);
         const h=placeMembers(part.members,markerY+21+extra,12,localPitch);
         const rectHeight=markerOffset+21+extra+h+8;
         familyBoxes.set(part.id,{x:x-cellWidth/2+5,y:next,w:cellWidth-10,h:rectHeight,parentId:g.id});
         next+=rectHeight+7;
       }
       rowHeight=Math.max(rowHeight,next-contentHeight);
     }else{
       const h=placeMembers(g.members,y+27);
       rowHeight=Math.max(rowHeight,GROUP_Y+36+h-pitch);
     }
   }
   contentHeight+=rowHeight;
 }
 const overflowX=Math.max(0,contentWidth-clip.w),overflowY=Math.max(0,contentHeight-clip.h);
 const positions=new Map([...content].map(([id,p])=>[id,{
   x:clip.x+p.x-state.panX*overflowX,
   y:clip.y+p.y-state.panY*overflowY,
 }]));
 const boxes=new Map([...familyBoxes].map(([id,r])=>[id,{...r,x:clip.x+r.x-state.panX*overflowX,y:clip.y+r.y-state.panY*overflowY}]));
 return {bands,clip,positions,overflowX,overflowY,contentWidth,contentHeight,cellWidth,groupIds:groups.map(g=>g.id),familyIds,boxes};
}

// The overview is laid out in lanes, but opening a field reflows those
// lanes into rows and adds family pockets. A fractional content coordinate
// alone cannot survive that change. Align the real touched node instead.
function alignStepField(next,layout,id,desired){
 const current=layout?.positions.get(id);
 if(!current||!desired)return next;
 const marker=layout.groupIds.includes(id)||layout.familyIds.includes(id);
 const pad=marker?22:9,topPad=marker?64:9;
 const {clip}=layout;
 const goals={x:clamp(desired.x,clip.x+pad,clip.x+clip.w-pad),
   y:clamp(desired.y,clip.y+topPad,clip.y+clip.h-pad)};
 for(const [axis,pan,overflow] of [['x','panX','overflowX'],['y','panY','overflowY']]){
   if(layout[overflow])next[pan]=clamp(next[pan]+(current[axis]-goals[axis])/layout[overflow],0,1);
 }
 return next;
}
const markerPadding=(layout,id)=>layout.groupIds.includes(id)?16:12;
function closestStepMarker(layout,point){
 const ids=[...layout.groupIds,...layout.familyIds];
 const visible=ids.filter(id=>inStepClip(layout.positions.get(id),layout.clip,markerPadding(layout,id)));
 const candidates=visible.length?visible:ids;
 return candidates.map(id=>({id,p:layout.positions.get(id)}))
   .sort((a,b)=>Math.hypot(a.p.x-point.x,a.p.y-point.y)-Math.hypot(b.p.x-point.x,b.p.y-point.y))[0]?.id;
}
export function stepFieldPanDirections(state,layout){
 return {left:Boolean(layout?.overflowX>0&&state.panX>1e-6),
   right:Boolean(layout?.overflowX>0&&state.panX<1-1e-6),
   up:Boolean(layout?.overflowY>0&&state.panY>1e-6),
   down:Boolean(layout?.overflowY>0&&state.panY<1-1e-6)};
}

// Use the gesture's original scale, not a chain of clamped in/out events.
// A two-finger translation therefore cannot leave a trace of incidental
// expansion from the individual pointermove events.
export function evolveStepField(base,grouped,stage,start,ratio,before,after,frame,families=null,anchorId=null){
 if(!validStage(stage)||!stepFieldAvailable(frame)||!Number.isFinite(ratio)||ratio<=0)return null;
 const prior=start?.stage===stage?start:null;
 const z=clamp((prior?.z??1)*ratio,1,MAX);
 if(z<MIN)return null;
 const next={stage,z,panX:prior?.panX??.5,panY:prior?.panY??0,...(prior?.familyId?{familyId:prior.familyId,familyZ:prior.familyZ}:{})};
 const to=layoutStepField(base,grouped,next,frame,families);
 if(!to)return next;
 if(!prior)return alignStepField(next,to,anchorId,after);
 const from=layoutStepField(base,grouped,prior,frame,families);
 if(!from)return next;
 // Keep the same local content location under the midpoint when possible.
 // Pan is normalized so a viewport resize can safely reflow these bounds.
 for(const [k,length,overflow,pan] of [['x','contentWidth','overflowX','panX'],['y','contentHeight','overflowY','panY']]){
   if(!to[overflow]||!from[length])continue;
   const sample=clamp((before[k]-from.clip[k]+prior[pan]*from[overflow])/from[length],0,1);
   next[pan]=clamp((sample*to[length]+to.clip[k]-after[k])/to[overflow],0,1);
 }
 // A plus-button or a pinch between nodes can reflow tall pockets again.
 // Keep a useful nearby marker in view when increasing optical scale;
 // never snap a pure translation or change the contraction buffer.
 if(z>prior.z+1e-8){
   const id=from.positions.has(anchorId)?anchorId:closestStepMarker(from,before);
   const anchor=from.positions.get(id),reflow=layoutStepField(base,grouped,next,frame,families);
   const newPoint=reflow?.positions.get(id);
   if(anchor&&newPoint){
     const pad=from.groupIds.includes(id)||from.familyIds.includes(id)?markerPadding(from,id):9;
     // Respect a directly touched node whenever reflow would lose it.
     // For blank pinch/plus retain the normal map translation as long
     // as the chosen marker is still completely usable in the field.
     if(anchorId===id||!inStepClip(newPoint,reflow.clip,pad)){
       const desired=inStepClip(anchor,from.clip,pad)?
         {x:anchor.x+after.x-before.x,y:anchor.y+after.y-before.y}:after;
       alignStepField(next,reflow,id,desired);
     }
   }
 }
 return next;
}

export function panStepField(state,layout,dx,dy){
 if(!state||!layout)return state;
 return {...state,
   panX:layout.overflowX?clamp(state.panX-dx/layout.overflowX,0,1):state.panX,
   panY:layout.overflowY?clamp(state.panY-dy/layout.overflowY,0,1):state.panY};
}

// B remains optical: it changes only spacing of the selected pocket, never
// the semantic branch, route, stage, or the other families' own sizes.
export function evolveStepFamily(base,grouped,start,id,ratio,before,after,frame,families){
 if(!start||!id||!Number.isFinite(ratio)||ratio<=0)return start;
 const family=[...families?.values()??[]].find(b=>b.parent.stage===start.stage&&b.groups.some(g=>g.id===id));
 if(!family)return start;
 const scale=clamp((start.familyId===id?start.familyZ:1)*ratio,1,MAX);
 const {familyId,familyZ,...prior}=start;
 const next={...prior,...(scale>1.025?{familyId:id,familyZ:scale}:{})};
 const from=layoutStepField(base,grouped,start,frame,families),to=layoutStepField(base,grouped,next,frame,families);
 const a=from?.positions.get(id),b=to?.positions.get(id);
 if(a&&b){
   // Retain the selected dot under the hand's midpoint while expanding
   // its own pocket; siblings keep their size and remain reachable.
   if(to.overflowX)next.panX=clamp(start.panX+(b.x-a.x+before.x-after.x)/to.overflowX,0,1);
   if(to.overflowY)next.panY=clamp(start.panY+(b.y-a.y+before.y-after.y)/to.overflowY,0,1);
 }
 return next;
}
