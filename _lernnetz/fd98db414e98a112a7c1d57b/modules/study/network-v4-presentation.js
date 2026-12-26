import {fitCamera,toScreen} from './network-v4-camera.js';

// Presentation-only state: a camera preview never changes a navigation level.
export const OVERVIEW_LABEL_SCALE=1.35;
export const DELIBERATE_GHOST_PINCH=2.35;
export const THEME_LAYER_PINCH=1.9;
export function initialNetworkFit(geometry,frame,{local=false,center=null,level=1}={}){
 const {bounds,primaryBounds}=geometry, padding=local?42:18;
 // Stage headings are inside their world bands; preserve room for all five
 // without letting the large generic map insets squash the rows again.
 const themedOverview=!local&&!geometry.bands;
 let full=fitCamera(bounds,frame,geometry.bands?14:padding);
 if(themedOverview||geometry.bands){
   const top=geometry.bands?24:44,bottom=geometry.bands?14:16;
   const inner={width:Math.max(1,frame.width-(geometry.bands?28:36)),height:Math.max(1,frame.height-top-bottom)};
   full=fitCamera(bounds,inner,0);
   full.y-=(top-bottom)/(2*full.z);
 }
 if(geometry.bands&&full.z<.286){
   const z=.286;
   return {...full,z,y:bounds.minY+(frame.height/2-24)/z};
 }
 if(!primaryBounds||!center)return full;
 const main=fitCamera(primaryBounds,frame,padding);
 // Fit around the selected centre, not the bounding box centre: asymmetric
 // branches otherwise spill outside even at their initial scale.
 const dx=Math.max(Math.abs(center.x-bounds.minX),Math.abs(bounds.maxX-center.x));
 const dy=Math.max(Math.abs(center.y-bounds.minY),Math.abs(bounds.maxY-center.y));
 const outline=fitCamera({minX:center.x-dx,maxX:center.x+dx,minY:center.y-dy,maxY:center.y+dy},frame,14);
 return {...main,z:Math.min(main.z,outline.z,full.z*(level===2?1.35:1.22))};
}
// Screen-space padding is independent of zoom. All markers fit around
// the selected node; the lens is exactly identity at this scale.
export function completeBranchFit(positions,center,frame){
 const {x,y}=[...positions.values()].reduce((extent,p)=>({
   x:Math.max(extent.x,Math.abs(p.x-center.x)),
   y:Math.max(extent.y,Math.abs(p.y-center.y)),
 }),{x:1,y:1});
 const horizontal=Math.max(1,frame.width/2-14),vertical=Math.max(1,frame.height/2-18);
 const z=Math.min(horizontal/x,vertical/y,8);
 return {x:center.x,y:center.y,z};
}
export function closeThemeOverview({mode,zoom,fitScale}){
 return mode==='themes'&&fitScale>0&&zoom/fitScale>=OVERVIEW_LABEL_SCALE;
}
export function stepOverviewBands(geometry,camera,frame,lens=null){
 return (geometry.bands??[]).flatMap(b=>{
   const pos=y=>toScreen({x:0,y},camera,frame).y;
   const start=pos(b.minY),end=pos(b.maxY),headerEnd=pos(b.headingEndY);
   if(end<=1||start>=frame.height-1)return [];
   const y=Math.max(1,start),bottom=Math.min(frame.height-1,end);
   const rect={x:5,y,w:Math.max(0,frame.width-10),h:Math.max(0,bottom-y)};
   // Omit a heading whose reserved strip is outside the screen or too short
   // (e.g. after zooming below fit); never paint over its nodes or neighbor.
   const headerY=start+3, headerH=14;
   // Decorative contours use just one third of the point perspective.
   // Their Y bounds and heading strip remain exactly the same.
   const worldAtY=py=>camera.y+(py-frame.height/2)/camera.z;
   const inset=py=>lens?(1-lens.scale(worldAtY(py),camera.z))*rect.w/6:0;
   const topInset=inset(rect.y),bottomInset=inset(rect.y+rect.h);
   const polygon=topInset||bottomInset?[
     [rect.x+topInset,rect.y],[rect.x+rect.w-topInset,rect.y],
     [rect.x+rect.w-bottomInset,rect.y+rect.h],[rect.x+bottomInset,rect.y+rect.h]
   ]:null;
   const headerX=Math.max(12,rect.x+inset(headerY)+7);
   const header=headerY>=1&&headerY+headerH<=Math.min(frame.height-1,headerEnd-1)?
     {x:headerX,y:headerY,w:Math.max(0,frame.width-12-headerX),h:headerH}:null;
   return [{stage:b.stage,rect,header,polygon}];
 });
}
export function showStepOverviewEdge(a,b,frame,{close=false,emphasize=false,sequence=false,cross=false}={}){
 if(!a||!b)return false;
 const inside=p=>p.x>=0&&p.y>=0&&p.x<=frame.width&&p.y<=frame.height;
 if(!inside(a)||!inside(b))return false;
 if(close||emphasize||cross)return true;
 // A few short sequence cues in the wide overview; dense relations and
 // cross-stage lines return automatically with zoom or local focus.
 return sequence&&a.n.stage===b.n.stage&&Math.abs(a.y-b.y)<=28&&Math.hypot(a.x-b.x,a.y-b.y)<=55;
}
export const overlapArea=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*
  Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
// Every individual V4 node title has one position: centered above its circle.
// Reject crowded or clipped captions instead of moving the text to another side.
export function chooseAboveLabelBox(point,w,h,frame,rects,dots,{radius=6,gap=4}={}){
 const {x,y}=point,box={x:x-w/2,y:y-radius-gap-h,w,h,side:'above',textX:x,textAnchor:'middle'};
 if(box.x<2||box.y<2||box.x+w>frame.width-2||box.y+h>frame.height-2)return null;
 if(rects.some(r=>overlapArea(box,r)>0))return null;
 if(dots.some(d=>d!==point&&(!point.n||d.n?.id!==point.n.id)&&dotOverlap(box,d)))return null;
 return box;
}
const dotOverlap=(box,d)=>{
 const pad=(d.r??5)+1;
 return overlapArea(box,{x:d.x-pad,y:d.y-pad,w:pad*2,h:pad*2})>0;
};
const turn=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

// Apply only once per overview frame size, on existing radial bands. Free
// primary heading pockets by reseating conflicting regular dots, not hiding
// them. The root and 10 fixed theme anchors never move; neither do edges or
// assignments. Panning/zooming thereafter use these same stable coordinates.
export function reserveThemeOverviewLabels(geometry,nodes,frame,boxesFor,pockets=null){
 const camera=initialNetworkFit(geometry,frame), root=geometry.positions.get('a1-root');
 if(!root)return geometry.positions;
 const points=nodes.flatMap(n=>{
   const world=geometry.positions.get(n.id);if(!world)return [];
   const main=n.kind==='root'||n.kind==='theme';
   return [{...toScreen(world,camera,frame),n,world,main,r:n.kind==='root'?8:main?6:3.5}];
 });
 const main=points.filter(p=>p.main).sort((a,b)=>Number(b.n.kind==='root')-Number(a.n.kind==='root'));
 const secondary=points.filter(p=>!p.main);
 const lanes=[],out=new Map(geometry.positions);
 const unproject=(x,y)=>({x:camera.x+(x-frame.width/2)/camera.z,y:camera.y+(y-frame.height/2)/camera.z});
 for(const p of main){
   const variants=boxesFor(p.n);
   const choose=q=>{
     for(const {w,h,lines} of variants){
       const box=chooseAboveLabelBox(q,w,h,frame,lanes,main.filter(other=>other!==p),{radius:p.r});
       if(box)return {...box,lines};
     }
     return null;
   };
   let box=choose(p);
   // Rare fallback metrics can use more space than the standard theme
   // anchor leaves. Move the point and its title together, once on layout,
   // to the closest safe seat; never move A1 and never relayout in pinch.
   if(!box&&p.n.kind==='theme'){
     let best=null;
     for(let dy=-32;dy<=32;dy+=4)for(let dx=-32;dx<=32;dx+=4){
       const d=Math.hypot(dx,dy);
       if(best&&d>=best.d)continue;
       const q={...p,x:p.x+dx,y:p.y+dy};
       if(q.x<10||q.x>frame.width-10||q.y<10||q.y>frame.height-10||
          main.some(o=>o!==p&&Math.hypot(q.x-o.x,q.y-o.y)<p.r+o.r+3)||
          lanes.some(l=>dotOverlap(l,q)))continue;
       const proposed=choose(q);if(proposed)best={q,box:proposed,d};
     }
     if(best){
       p.x=best.q.x;p.y=best.q.y;p.world=unproject(p.x,p.y);
       out.set(p.n.id,p.world);box=best.box;
     }
   }
   if(box){lanes.push(box);pockets?.set(p.n.id,box);}
 }
 const owners=new Map(main.filter(p=>p.n.kind==='theme').map(p=>[p.n.id,Math.atan2(p.world.y-root.y,p.world.x-root.x)]));
 const fixed=[...main,...secondary.filter(p=>!lanes.some(b=>dotOverlap(b,p)))];
 for(const p of secondary.filter(p=>lanes.some(b=>dotOverlap(b,p)))){
   const a=Math.atan2(p.world.y-root.y,p.world.x-root.x),r=Math.hypot(p.world.x-root.x,p.world.y-root.y);
   const radialStep=Math.max(.025,5/(r*camera.z));
   const owner=owners.get(p.n.themeIds?.[0]),withinOwner=Number.isFinite(owner)&&Math.abs(turn(a,owner))<=Math.PI/owners.size+.05;
   let seat=null;
   for(let i=1;i<=24&&!seat;i++)for(const direction of [-1,1]){
     const angle=a+i*radialStep*direction;
     if(Math.abs(turn(angle,a))>1.35)continue;
     if(withinOwner&&i<13&&Math.abs(turn(angle,owner))>Math.PI/owners.size+.10)continue;
     const world={x:root.x+r*Math.cos(angle),y:root.y+r*Math.sin(angle)},candidate={...toScreen(world,camera,frame),n:p.n,r:p.r,world};
     const {minX,minY,maxX,maxY}=geometry.bounds;
     if(world.x<minX+8||world.x>maxX-8||world.y<minY+8||world.y>maxY-8)continue;
     if(lanes.some(b=>dotOverlap(b,candidate))||
       fixed.some(other=>Math.hypot(candidate.x-other.x,candidate.y-other.y)<candidate.r+other.r+2))continue;
     seat=candidate;break;
   }
   // A fixed-radius sector may be full, especially with CJK fallback
   // metrics. Try the nearest clean in-frame grid seat before giving up.
   if(!seat){
     let nearest=Infinity;
     for(let y=12;y<frame.height-12;y+=5)for(let x=12;x<frame.width-12;x+=5){
       const d=Math.hypot(x-p.x,y-p.y);
       if(d>=nearest)continue;
       const candidate={x,y,r:p.r,n:p.n,world:unproject(x,y)};
       if(lanes.some(box=>dotOverlap(box,candidate))||
         fixed.some(other=>Math.hypot(x-other.x,y-other.y)<candidate.r+other.r+2))continue;
       nearest=d;seat=candidate;
     }
   }
   const placed=seat??p;fixed.push(placed);out.set(p.n.id,placed.world);
 }
 return out;
}
export function previewSubtopicLabel(point,points,{width,height},{step=false}={}){
 if(point.x<8||point.y<8||point.x>width-8||point.y>height-8)return false;
 const clearance=step?14:Math.max(25,Math.min(36,width*.085));
 return points.every(q=>q.n.id===point.n.id||Math.hypot(q.x-point.x,q.y-point.y)>=clearance);
}
export function pinchFocusCandidate({hit,mode,local,previewReady,labelled,lookAhead,ratio=1}){
 if(!hit)return null;
 // A preview target is captured exactly on pinch start, but its text
 // visibility must not lower or raise the threshold on the same node.
 if(mode==='themes'&&lookAhead)return ratio>=THEME_LAYER_PINCH?hit:null;
 return local&&!lookAhead||previewReady&&labelled||ratio>=DELIBERATE_GHOST_PINCH?hit:null;
}
export function completedPinchTarget(action){
 return action?.pinch&&!action.cancelled&&action.ratio>=1.18?
   pinchFocusCandidate({...action.target,ratio:action.ratio}):null;
}
// Compare to the level's fit, not to the size of a single gesture. Smaller
// contractions can accumulate. A genuine contraction at release excludes
// translation, pointing and the last few pixels of touch jitter.
export const PINCH_BACK_SCALE=.65;
export const PINCH_BACK_FLOOR=.60;
export function completedPinchBack(action,zoom){
 return Boolean(action?.pinch&&!action.cancelled&&action.ratio<=.98&&
   action.branchFit>0&&zoom<=action.branchFit*PINCH_BACK_SCALE);
}
export function canAnimateThemeFocus(handoff,frame,reducedMotion=false){
 const p=handoff?.point;
 return !reducedMotion&&Boolean(p&&p.x>=0&&p.y>=0&&p.x<=frame.width&&p.y<=frame.height);
}
export const focusHandoffProgress=t=>{
 const p=Math.max(0,Math.min(1,t));
 return p*p*(3-2*p);
};
// Hold the exact outgoing target pixel on the first frame, then ease to
// the destination fit. Use a constant ratio within the DESTINATION layout,
// not an absolute zoom copied from a differently populated source view.
export function themeFocusCameraAt({point,world,final,frame,progress}){
 if(progress>=1)return final;
 const p=focusHandoffProgress(progress),z=final.z*1.36**(1-p);
 const target={x:point.x+(frame.width/2-point.x)*p,y:point.y+(frame.height/2-point.y)*p};
 return {x:world.x-(target.x-frame.width/2)/z,y:world.y-(target.y-frame.height/2)/z,z};
}

// Anchor the outgoing node at its old pixel, then let it travel to its
// actual (possibly off-centre) seat in the restored scene and camera.
export function trackedBranchCameraAt({point,world,final,frame,progress,lens}){
 if(progress>=1)return final;
 const p=focusHandoffProgress(progress),z=final.z*1.16**(1-p);
 const position=scale=>lens?lens.forward(world,scale):world;
 const destination=toScreen(position(final.z),final,frame),pivot=position(z);
 const target={x:point.x+(destination.x-point.x)*p,y:point.y+(destination.y-point.y)*p};
 return {x:pivot.x-(target.x-frame.width/2)/z,y:pivot.y-(target.y-frame.height/2)/z,z};
}

// A package connection never authorizes an unrelated entry. For the original
// reviewed membership edges, the evidence is the intersection of individually
// reviewed subtopic members and the package's actual containment.
const approvedMembership=e=>e.kind==='v4-membership'&&e.status==='source-reviewed-membership';
export function packageInSubtopic(index,packageId,subtopicId,{pilot=false,permit=()=>true,edgeAllowed=()=>true}={}){
 if(!subtopicId)return null;
 const pkg=index.get(packageId),from=index.get(subtopicId);
 if(pkg?.kind!=='package'||!pkg.setId||from?.kind!=='subtopic'||!permit(pkg)||!permit(from))return null;
 const adjacent=index.neighbors(from.id,{pilot});
 const links=adjacent.find(r=>r.node.id===pkg.id)?.edges.filter(
   e=>e.a===from.id&&e.b===pkg.id&&(e.kind==='v4-context-package'||approvedMembership(e))&&edgeAllowed(e,from,pkg))??[];
 if(!links.length)return null;
 const members=new Set(adjacent.filter(({node,edges})=>node.kind==='entry'&&node.setId===pkg.setId&&
   edges.some(e=>approvedMembership(e)&&e.a===from.id&&e.b===node.id&&edgeAllowed(e,from,node))).map(r=>r.node.id));
 const contained=index.neighbors(pkg.id,{pilot}).flatMap(({node,edges})=>{
   const edge=edges.find(e=>e.kind==='v4-containment'&&e.a===pkg.id&&e.b===node.id&&edgeAllowed(e,pkg,node));
   return edge&&node.kind==='entry'&&node.setId===pkg.setId&&permit(node)?[{node,edge}]:[];
 });
 const all=contained.map(e=>e.node), matchingIds=new Set(), verifiedLinks=[];
 for(const link of links){
   const ids=new Set((Array.isArray(link.source)?link.source:[]).filter(r=>r.path==='inhalte/lernen/sets/'+pkg.setId+'.json').map(r=>r.entryId));
   const matches=all.filter(n=>members.has(n.id)&&(approvedMembership(link)||ids.has(n.entryId)));
   if(!matches.length)continue;
   verifiedLinks.push(link);
   for(const n of matches)matchingIds.add(n.id);
 }
 if(!matchingIds.size)return null;
 return {from,all,matching:all.filter(n=>matchingIds.has(n.id)),matchingIds,links:verifiedLinks,
   entryEdges:contained.filter(({node})=>matchingIds.has(node.id)).map(({edge})=>edge)};
}

// Include all verified next-layer nodes from the complete contextual branch.
export function nextThemeLayer(index,level,focusId,current,{pilot=false,permit=()=>true,edgeAllowed=()=>true}={}){
 const opts={pilot,permit,edgeAllowed}, byId=new Map(), existing=new Set(current.map(n=>n.id));
 const include=(node,edges)=>{
   if(existing.has(node.id))return;
   const item=byId.get(node.id)??{node,edges:new Map()};
   for(const edge of edges)item.edges.set(edge.id,edge);
   byId.set(node.id,item);
 };
 if(level===2)for(const parent of current.filter(n=>n.kind==='subtopic')){
   for(const {node} of index.neighbors(parent.id,{pilot})){
     if(node.kind!=='package')continue;
     const ctx=packageInSubtopic(index,node.id,parent.id,opts);
     if(ctx)include(node,ctx.links);
   }
 }
 if(level===3)for(const parent of current.filter(n=>n.kind==='package')){
   const ctx=packageInSubtopic(index,parent.id,focusId,opts);
   if(!ctx)continue;
   const edges=new Map(ctx.entryEdges.map(e=>[e.b,e]));
   for(const node of ctx.matching)include(node,[edges.get(node.id)]);
 }
 const rows=[...byId.values()];
 return {total:rows.length,nodes:rows.map(x=>x.node),edges:rows.flatMap(x=>[...x.edges.values()])};
}

// Local step previews follow recorded successors or containment edges.
// Do not infer a connection between unrelated nodes sharing a stage.
export function nextStepLayer(index,level,focusId,current,{pilot=false,permit=()=>true,edgeAllowed=()=>true}={}){
 const existing=new Set(current.map(n=>n.id)),nodes=new Map(),edges=new Map();
 const allowedKinds=new Set(['sequence','graph-sequence','prerequisite','v4-containment']);
 for(const parent of current){
   if(parent.id===focusId||parent.kind==='root'||!permit(parent))continue;
   for(const {node,edges:relations} of index.neighbors(parent.id,{pilot,mode:'steps'})){
     if(existing.has(node.id)||!permit(node))continue;
     for(const edge of relations){
       if(edge.a!==parent.id||edge.b!==node.id||!allowedKinds.has(edge.kind)||!edgeAllowed(edge,parent,node))continue;
       nodes.set(node.id,node);edges.set(edge.id,edge);
     }
   }
 }
 return {total:nodes.size,nodes:[...nodes.values()],edges:[...edges.values()]};
}
