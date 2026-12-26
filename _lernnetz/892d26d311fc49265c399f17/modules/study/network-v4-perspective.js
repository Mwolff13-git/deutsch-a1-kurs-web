// A view-only, invertible X transform. World ranks and fit bounds do not
// depend on the camera, and Y is deliberately never foreshortened.
export const STEP_DEPTH_FADE=1.65;
const compact=0.12, foreground=0.15;
const clamp01=v=>Math.max(0,Math.min(1,v));
export function stepOverviewLens(geometry,fitScale){
 const first=geometry.bands?.[0],last=geometry.bands?.at(-1);
 if(!first||first===last||!Number.isFinite(fitScale)||fitScale<=0)return null;
 const near=(first.minY+first.maxY)/2,far=(last.minY+last.maxY)/2;
 if(far<=near)return null;
 const depth=y=>clamp01((y-near)/(far-near));
 const strength=z=>{
   const t=clamp01((z/fitScale-1)/(STEP_DEPTH_FADE-1));
   return 1-t*t*(3-2*t);
 };
 // All learning grids are centered on the fixed x=0 world midline.
 const scale=(y,z)=>1-compact*depth(y)*strength(z);
 const map=(point,z,inverse)=>{
   const s=scale(point.y,z);
   return s===1?point:{x:inverse?point.x/s:point.x*s,y:point.y};
 };
 return {
   forward:(point,z)=>map(point,z,false),
   inverse:(point,z)=>map(point,z,true),
   scale,
   marker:(y,z)=>1+foreground*(1-depth(y))*strength(z),
 };
}

// Local detail spreads points out around the same focus as the camera
// zooms. A complete fit starts at identity to preserve all visible markers.
export function themeSpreadLens({mode,local,level,center,fitScale,frame,extent,adaptive=false,complete=false}){
 if((!complete&&mode!=='themes')||!local||level<2||!center||!Number.isFinite(fitScale)||fitScale<=0)return null;
 const edgeRoom=frame&&extent?Math.min(
   (frame.width/2-6)/Math.max(1,fitScale*extent.x),(frame.height/2-6)/Math.max(1,fitScale*extent.y)):1.18;
 const base=adaptive||complete?1:Math.max(1,Math.min(1.18,edgeRoom));
 const scale=z=>{
   const r=clamp01(z/fitScale-1);
   return base+((adaptive?1.25:1.55)-base)*r*r*(3-2*r);
 };
 const map=(point,z,inverse)=>{
   const k=scale(z);
   if(k===1)return point;
   const factor=inverse?1/k:k;
   return {x:center.x+(point.x-center.x)*factor,y:center.y+(point.y-center.y)*factor};
 };
 return {
   scale,
   forward:(point,z)=>map(point,z,false),
   inverse:(point,z)=>map(point,z,true),
   boundsAtScale:(bounds,z)=>{
     const min=map({x:bounds.minX,y:bounds.minY},z,false),max=map({x:bounds.maxX,y:bounds.maxY},z,false);
     return {minX:min.x,minY:min.y,maxX:max.x,maxY:max.y};
   }
 };
}
