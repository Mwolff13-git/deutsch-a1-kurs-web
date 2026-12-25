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
 return {stage:value.stage,z:value.z,panX:value.panX,panY:value.panY};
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


export function layoutStepField(base,grouped,state,frame){
 if(!state||!stepFieldAvailable(frame)||base?.bands?.length!==5)return null;
 const t=clamp(Math.log(state.z)/Math.log(EXPAND),0,1),{width,height}=frame;
 const gap=between(7,FIELD_GAP,t);
 const top=Math.min(between(base.bands[0].minY,BAND_TOP,t),height-BOTTOM-4*(gap+MIN_STRIP)-MIN_ACTIVE);
 const h0=base.bands[0].maxY-base.bands[0].minY;
 const available=height-top-BOTTOM-4*gap;
 // Weak spreading must not replace the overview with a blank field. Make
 // the initial reading layout viable before further optical interpolation.
 const h=Math.min(between(h0,Math.min(FULL_STRIP,h0),t),(available-MIN_ACTIVE)/4);
 const activeH=available-4*h;
 const bands=[]; let y=top;
 for(let stage=1;stage<=5;stage++){
   const rect={x:5,y,w:width-10,h:stage===state.stage?activeH:h};
   const header=rect.h>=18?{x:12,y:y+3,w:width-24,h:14}:null;
   bands.push({stage,rect,header,polygon:null});
   y+=rect.h+gap;
 }
 const active=bands[state.stage-1].rect;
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
 const content=new Map();
 let contentHeight=0;
 for(let i=0;i<groups.length;i+=columns){
   const row=groups.slice(i,i+columns);
   const maxRows=Math.max(1,...row.map(g=>Math.ceil(g.rows.length/memberCols)));
   for(const [column,g] of row.entries()){
     const x=cellWidth*(column+.5)+(columns-row.length)*cellWidth/2;
     const y=contentHeight+GROUP_Y;
     content.set(g.id,{x,y});
     g.rows.forEach(({node},j)=>{
       const rowIndex=Math.floor(j/memberCols),len=Math.min(memberCols,g.rows.length-rowIndex*memberCols);
       content.set(node.id,{x:x+((j%memberCols)-(len-1)/2)*pitch,y:y+27+rowIndex*pitch});
     });
   }
   contentHeight+=GROUP_Y+36+(maxRows-1)*pitch;
 }
 const overflowX=Math.max(0,contentWidth-clip.w),overflowY=Math.max(0,contentHeight-clip.h);
 const positions=new Map([...content].map(([id,p])=>[id,{
   x:clip.x+p.x-state.panX*overflowX,
   y:clip.y+p.y-state.panY*overflowY,
 }]));
 return {bands,clip,positions,overflowX,overflowY,contentWidth,contentHeight,cellWidth,groupIds:groups.map(g=>g.id)};
}

// Use the gesture's original scale, not a chain of clamped in/out events.
// A two-finger translation therefore cannot leave a trace of incidental
// expansion from the individual pointermove events.
export function evolveStepField(base,grouped,stage,start,ratio,before,after,frame){
 if(!validStage(stage)||!stepFieldAvailable(frame)||!Number.isFinite(ratio)||ratio<=0)return null;
 const prior=start?.stage===stage?start:null;
 const z=clamp((prior?.z??1)*ratio,1,MAX);
 if(z<MIN)return null;
 const next={stage,z,panX:prior?.panX??.5,panY:prior?.panY??0};
 const to=layoutStepField(base,grouped,next,frame);
 if(!prior||!to)return next;
 const from=layoutStepField(base,grouped,prior,frame);
 if(!from)return next;
 // Keep the same local content location under the midpoint when possible.
 // Pan is normalized so a viewport resize can safely reflow these bounds.
 for(const [k,length,overflow,pan] of [['x','contentWidth','overflowX','panX'],['y','contentHeight','overflowY','panY']]){
   if(!to[overflow]||!from[length])continue;
   const sample=clamp((before[k]-from.clip[k]+prior[pan]*from[overflow])/from[length],0,1);
   next[pan]=clamp((sample*to[length]+to.clip[k]-after[k])/to[overflow],0,1);
 }
 return next;
}

export function panStepField(state,layout,dx,dy){
 if(!state||!layout)return state;
 return {...state,
   panX:layout.overflowX?clamp(state.panX-dx/layout.overflowX,0,1):state.panX,
   panY:layout.overflowY?clamp(state.panY-dy/layout.overflowY,0,1):state.panY};
}
