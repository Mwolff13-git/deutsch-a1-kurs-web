// V5 themed detail geometry. No graph mutation, routes or progress: each
// position belongs to an actual projected ID, including optional view groups.
import {layoutGraph} from './network-v4-layout.js';
import {fitCamera,toScreen} from './network-v4-camera.js';
import {initialNetworkFit} from './network-v4-presentation.js';
import {themeSpreadLens} from './network-v4-perspective.js';

const TAU=Math.PI*2, TOP=-Math.PI/2, EPS=1e-7;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const byOrder=(a,b)=>(a.order??Number.MAX_SAFE_INTEGER)-(b.order??Number.MAX_SAFE_INTEGER)||cmp(a.id,b.id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const point=(x=0,y=0)=>({x,y});
const add=(a,b)=>point(a.x+b.x,a.y+b.y);
const diff=(a,b)=>point(a.x-b.x,a.y-b.y);
const polar=(r,a)=>point(r*Math.cos(a),r*Math.sin(a));
const angle=p=>Math.atan2(p.y,p.x);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const width=b=>b.maxX-b.minX;
const height=b=>b.maxY-b.minY;
const overlap=(a,b)=>a.minX<b.maxX-EPS&&b.minX<a.maxX-EPS&&a.minY<b.maxY-EPS&&b.minY<a.maxY-EPS;
const shifted=(b,p)=>({minX:b.minX+p.x,minY:b.minY+p.y,maxX:b.maxX+p.x,maxY:b.maxY+p.y});
const union=bs=>bs.length?{
 minX:Math.min(...bs.map(b=>b.minX)),minY:Math.min(...bs.map(b=>b.minY)),
 maxX:Math.max(...bs.map(b=>b.maxX)),maxY:Math.max(...bs.map(b=>b.maxY)),
}:{minX:-1,minY:-1,maxX:1,maxY:1};
const centerOf=b=>point((b.minX+b.maxX)/2,(b.minY+b.maxY)/2);
const finitePositive=n=>Number.isFinite(n)&&n>0;
export const ADAPTIVE_READING_SCALE=.86;
export const ADAPTIVE_HIT_RADIUS=22;
const DENSE_SPACING=28, PAD=4;

function labelSize(n,frame,boxes,focusId) {
 const m=boxes?.get(n.id);
 if(finitePositive(m?.w)&&finitePositive(m?.h))return {w:clamp(m.w,4,180),h:clamp(m.h,12,60)};
 const titles=Array.isArray(n.title)?n.title.filter(Boolean):[n.id];
 const w=Math.min(Math.max(42,frame.width*(n.id===focusId ? .37 : .28)),144,
    Math.max(0,...titles.map((t,i)=>[...t].length*(i?11:7))))+4;
 return {w,h:Math.max(1,titles.length)*15};
}
// Deliberately reserve the fixed pixel title and a 44px hit square, not
// the circle alone. Fit and zoom can then change without moving a caption.
function footprint(n,frame,boxes,focusId,previewIds,scale=ADAPTIVE_READING_SCALE) {
 const {w,h}=labelSize(n,frame,boxes,focusId);
 const r=n.id===focusId?8:previewIds.has(n.id)?3.5:6;
 const half=Math.max(w/2,ADAPTIVE_HIT_RADIUS)+PAD;
 return {minX:-half/scale,maxX:half/scale,
  minY:-(Math.max(ADAPTIVE_HIT_RADIUS,r+4+h)+PAD)/scale,maxY:(ADAPTIVE_HIT_RADIUS+PAD)/scale};
}

const inside=(p,frame,inset=0)=>p.x>=inset&&p.x<=frame.width-inset&&p.y>=inset&&p.y<=frame.height-inset;
const median=values=>{
 if(!values.length)return Infinity;
 const a=[...values].sort((x,y)=>x-y), j=Math.floor(a.length/2);
 return a.length%2?a[j]:(a[j-1]+a[j])/2;
};

export function measureThemeDensity({nodes,positions,camera,frame,previewIds=new Set(),labelBoxes,focusId,lens=null,measureOnlyVisible=false}) {
 const all=nodes.flatMap(n=>{
  const p=positions.get(n.id);if(!p)return [];
  return [{n,...toScreen(lens?lens.forward(p,camera.z):p,camera,frame)}];
 });
 const rows=measureOnlyVisible?all.filter(p=>inside(p,frame)):all;
 const nearest=Array(rows.length).fill(Infinity);
 let hitOverlapPairs=0,markerPairsBelow25=0,primaryPairsBelow44=0,primaryLabelConflictPairs=0;
 let active=0,area=0;
 const radii=rows.map(({n})=>n.id===focusId?14:previewIds.has(n.id)?8:14);
 const boxes=rows.map(({n,x,y},i)=>{
  if(previewIds.has(n.id)) {area+=Math.PI*radii[i]**2;return null;}
  active++;
  const {w,h}=labelSize(n,frame,labelBoxes,focusId);
  const r=n.id===focusId?8:6;
  area+=w*h+Math.PI*ADAPTIVE_HIT_RADIUS**2;
  return {minX:x-w/2,maxX:x+w/2,minY:y-r-4-h,maxY:y-r-4};
 });
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const d=distance(rows[i],rows[j]);
  nearest[i]=Math.min(nearest[i],d);nearest[j]=Math.min(nearest[j],d);
  if(d+EPS<radii[i]+radii[j])hitOverlapPairs++;
  if(d+EPS<25)markerPairsBelow25++;
  if(boxes[i]&&boxes[j]){
   if(d+EPS<44)primaryPairsBelow44++;
   if(overlap(boxes[i],boxes[j]))primaryLabelConflictPairs++;
  }
 }
 return {nodes:rows.length,active,visible:all.filter(p=>inside(p,frame)).length,medianNearest:median(nearest),
  hitOverlapPairs,markerPairsBelow25,primaryPairsBelow44,primaryLabelConflictPairs,
  footprintRatio:area/(frame.width*frame.height)};
}

function isDense(m) {
 // Pixel pressure, not a hard node-count gate. A compact thin branch or
 // spacious desktop stays in the familiar V4 scene.
 return m.hitOverlapPairs>0||m.medianNearest<DENSE_SPACING||
  m.primaryPairsBelow44>1||m.primaryLabelConflictPairs>1||
  (m.footprintRatio>.50&&m.markerPairsBelow25>0);
}

const edgeKind=e=>(e.kind??'').replace(/^graph-/,'');
const relationKinds=new Set(['v4-context-package','v4-membership','v4-containment','v4-theme',
 'v5-view-navigation']);
function eligible(e) {
 return e&&e.a!==e.b&&e.confirmed!==false&&e.verified!==false&&!['candidate','unverified'].includes(e.kind)&&
  !['candidate','unverified','inherit-review','pending','rejected'].includes(e.reviewStatus);
}
function parentsFor(nodes,edges,previewIds,explicit,nextEdgeIds) {
 const byId=new Map(nodes.map(n=>[n.id,n])), out=new Map();
 for(const e of edges){
  if(!byId.has(e?.a)||!byId.has(e?.b)||!relationKinds.has(edgeKind(e)))continue;
  const kind=edgeKind(e), contextual=kind==='v4-context-package'&&e.status==='v4-context-access-verified-subset';
  if(!eligible(contextual?{...e,confirmed:true}:e))continue;
  if(explicit?!explicit.get(e.b)?.has(e.a):previewIds.has(e.b)&&nextEdgeIds&&!nextEdgeIds.has(e.id))continue;
  const ids=out.get(e.b)??new Set();ids.add(e.a);out.set(e.b,ids);
 }
 return out;
}

const groupParents=(n,parents,byId)=>n.kind==='entry'?[...(parents.get(n.id)??[])].filter(id=>byId.get(id)?.kind==='group'):[];
// Search a finite deterministic lattice, seeded by actual graph direction.
// The final outside-box seat is guaranteed safe even in an extreme envelope.
function seat(shape,origin,aim,boxes,step=16,startRadius=0) {
 const clear=p=>{const r=shifted(shape,p);return !boxes.some(b=>overlap(r,b));};
 if(!startRadius&&clear(origin))return origin;
 const first=Math.max(step,startRadius), shells=36;
 for(let k=0;k<shells;k++){
  const r=first+k*step, count=Math.max(8,Math.ceil(TAU*r/step));
  for(let i=0;i<count;i++){
   const turn=i===0?0:(i%2?1:-1)*Math.ceil(i/2);
   const p=add(origin,polar(r,aim+TAU*turn/count));
   if(clear(p))return p;
  }
 }
 const east=Math.max(origin.x,...boxes.map(b=>b.maxX))-shape.minX+step;
 return {x:east,y:origin.y};
}

function makeCohort(id,children,shape,primarySeedAngle) {
 const local=new Map([[id,point()]]), occupied=[shape.get(id)];
 children.forEach((n,i)=>{
  const p=seat(shape.get(n.id),point(),primarySeedAngle+i*2.399963229728653,occupied,12,44);
  local.set(n.id,p);occupied.push(shifted(shape.get(n.id),p));
 });
 return {id,local,box:union(occupied),seedAngle:primarySeedAngle,offset:point()};
}

function settleCohorts(cohorts,validatedLinks,ownerOf,root,bridges=[]) {
 // Cold layout only. Real, validated edges apply a small bounded spring,
 // then motion is admitted only when the existing rectangular collision
 // reservation is maintained. No physics or geometry changes during pinch.
 const byId=new Map(cohorts.map(c=>[c.id,c]));
 for(let pass=0;pass<5;pass++){
  for(const c of cohorts){
   if(c.id===root)continue;
   let vx=0,vy=0,total=0;
   for(const e of validatedLinks){
    const a=ownerOf.get(e.a),b=ownerOf.get(e.b);
    if(a===b||a!==c.id&&b!==c.id)continue;
    const other=byId.get(a===c.id?b:a);
    if(!other)continue;
    const aPos=add(c.offset,c.local.get(a===c.id?e.a:e.b)??point());
    const bPos=add(other.offset,other.local.get(a===c.id?e.b:e.a)??point());
    const v=diff(bPos,aPos),d=Math.hypot(v.x,v.y);
    if(d<1)continue;
    const relatedToRoot=other.id===root;
    const w=relationKinds.has(edgeKind(e))?.16:.075;
    const pull=clamp((d-(relatedToRoot?86:120))*w,0,8)/d;
    vx+=v.x*pull;vy+=v.y*pull;total++;
   }
   if(!total)continue;
   const step=point(clamp(vx/Math.sqrt(total),-7,7),clamp(vy/Math.sqrt(total),-7,7));
   for(const f of [1,.6,.3]){
    const p=add(c.offset,point(step.x*f,step.y*f)), next=shifted(c.box,p);
    if(!bridges.some(b=>overlap(next,b))&&cohorts.every(o=>o===c||!overlap(next,shifted(o.box,o.offset)))){c.offset=p;break;}
   }
  }
 }
}

function clusterLayout(nodes,edges,baseline,focusId,frame,previewIds,labelBoxes,parents,grouped,compactPreviews=false) {
 const sorted=[...nodes].sort(byOrder), links=edges.filter(eligible).sort((a,b)=>cmp(a.a,b.a)||cmp(a.b,b.b)||cmp(a.kind??'',b.kind??''));
 const shapes=new Map(sorted.map(n=>[n.id,compactPreviews&&previewIds.has(n.id)
   ? {minX:-10,maxX:10,minY:-10,maxY:10}
   : footprint(n,frame,labelBoxes,focusId,previewIds)]));
 const byId=new Map(sorted.map(n=>[n.id,n]));
 const primary=sorted.filter(n=>!previewIds.has(n.id)&&!grouped.has(n.id));
 const primaryIds=new Set(primary.map(n=>n.id));
 const leaves=new Map(primary.map(n=>[n.id,[]]));
 const shared=[], childParents=new Map();
 for(const n of sorted.filter(n=>previewIds.has(n.id)||grouped.has(n.id))){
  // In grouped package views the verified navigation subgroup determines
  // proximity. Canonical containment and all other links still render.
  const group=groupParents(n,parents,byId);
  const ids=(group.length?group:[...(parents.get(n.id)??[])]).filter(id=>primaryIds.has(id)).sort(cmp);
  childParents.set(n.id,ids);
  if(ids.length===1)leaves.get(ids[0]).push(n);
  else shared.push(n); // A genuine multi-parent retains all its parent IDs.
 }
 const head=baseline.positions.get(focusId)??point(), cohorts=primary.map((n,i)=>{
  const p=diff(baseline.positions.get(n.id)??point(),head);
  const a=Math.hypot(p.x,p.y)>EPS?angle(p):TOP+TAU*i/Math.max(1,primary.length);
  return makeCohort(n.id,leaves.get(n.id),shapes,a);
 });
 const focus=cohorts.find(c=>c.id===focusId);
 if(!focus)throw TypeError('Adaptive scene requires its exact focus');
 const near=[...cohorts].filter(c=>c!==focus&&c.local.size>1)
  .sort((a,b)=>Math.max(width(a.box),height(a.box))-Math.max(width(b.box),height(b.box))||cmp(a.id,b.id))[0];
 const bridgeParentIds=new Set(shared.flatMap(n=>childParents.get(n.id)));
 const bridgeParents=cohorts.filter(c=>c!==focus&&c!==near&&bridgeParentIds.has(c.id));
 const rest=cohorts.filter(c=>c!==focus&&c!==near&&!bridgeParentIds.has(c.id));
 const front=[focus,...(near?[near]:[]),...bridgeParents], work=[...front,...rest];
 const occ=[focus.box], ownerOf=new Map();
 for(const [id] of focus.local)ownerOf.set(id,focus.id);
 const place=c=>{
  c.offset=seat(c.box,point(),c.seedAngle,occ,20,52);
  occ.push(shifted(c.box,c.offset));
  for(const [id] of c.local)ownerOf.set(id,c.id);
 };
 for(const c of front.slice(1))place(c);
 // Protect bridge positions before unrelated neighbouring cohorts fill up
 // the centre. Both/each of the genuine parents are already seated.
 const anchorById=new Map(front.map(c=>[c.id,c.offset])),bridges=new Map(),bridgeBoxes=[];
 for(const n of shared.filter(n=>childParents.get(n.id).length)){
  const seeds=childParents.get(n.id).map(id=>anchorById.get(id));
  const aim=point(seeds.reduce((s,p)=>s+p.x,0)/seeds.length,seeds.reduce((s,p)=>s+p.y,0)/seeds.length);
  const p=seat(shapes.get(n.id),aim,distance(aim,point())>EPS?angle(aim):TOP,occ,14);
  const box=shifted(shapes.get(n.id),p);
  bridges.set(n.id,p);bridgeBoxes.push(box);occ.push(box);
 }
 for(const c of rest)place(c);
 settleCohorts(work,links,ownerOf,focusId,bridgeBoxes);
 const positions=new Map([...work.flatMap(c=>[...c.local].map(([id,p])=>[id,add(c.offset,p)])),...bridges]);
 const reserved=[...positions].map(([id,p])=>shifted(shapes.get(id),p));
 shared.filter(n=>!bridges.has(n.id)).forEach((n,i)=>{
  // Verified-unattached previews stay reachable without inventing a parent.
  const a=TOP+i*2.399963229728653;
  const p=seat(shapes.get(n.id),polar(70,a),a,reserved,14);
  positions.set(n.id,p);reserved.push(shifted(shapes.get(n.id),p));
 });
 return {positions,shapes,parents:childParents,bounds:union(reserved),primaryBounds:union(primary.map(n=>shifted(shapes.get(n.id),positions.get(n.id))))};
}

function readingCamera(g,frame,focusId,focusLabel) {
 const anchor=g.positions.get(focusId);
 const basic={...anchor,z:1};
 const pairVisible=(child,id,cam)=>[child,id].every(n=>inside(toScreen(g.positions.get(n),cam,frame),frame,26));
 if([...g.parents].some(([child,ids])=>ids.some(id=>pairVisible(child,id,basic))))return basic;
 // Keep the measured selected title above its circle, not just the circle
 // itself. Shift toward a real preview pair only within the intersection of
 // its sightlines and the selected title's on-screen envelope.
 const reserveX=Math.max(24,focusLabel.w/2+3),reserveTop=Math.max(24,8+4+focusLabel.h+3);
 const focusBounds={left:reserveX,right:frame.width-reserveX,top:reserveTop,bottom:frame.height-24};
 const previewBounds={left:26,right:frame.width-26,top:26,bottom:frame.height-26};
 const fitTriplet=(child,id,z,preferred)=>{
  let left=-Infinity,right=Infinity,top=-Infinity,bottom=Infinity;
  for(const [world,screen] of [[anchor,focusBounds],[g.positions.get(id),previewBounds],[g.positions.get(child),previewBounds]]){
   left=Math.max(left,world.x+(frame.width/2-screen.right)/z);
   right=Math.min(right,world.x+(frame.width/2-screen.left)/z);
   top=Math.max(top,world.y+(frame.height/2-screen.bottom)/z);
   bottom=Math.min(bottom,world.y+(frame.height/2-screen.top)/z);
  }
  return left<=right&&top<=bottom?{x:clamp(preferred.x,left,right),y:clamp(preferred.y,top,bottom),z}:null;
 };
 const pairs=[...g.parents].flatMap(([id,ids])=>ids.map(parent=>[id,parent]))
  .sort((a,b)=>distance(g.positions.get(a[0]),anchor)-distance(g.positions.get(b[0]),anchor)||
   cmp(a[0],b[0])||cmp(a[1],b[1]));
 for(const [child,id] of pairs){
  const dotBounds=union([...new Set([focusId,id,child])].map(id=>{
   const {x,y}=g.positions.get(id);return {minX:x-25,minY:y-30,maxX:x+25,maxY:y+25};
  }));
  const fit=fitCamera(dotBounds,frame,6);
  if(fit.z<ADAPTIVE_READING_SCALE)continue;
  const preferred=centerOf(dotBounds);
  const cam=fitTriplet(child,id,Math.min(1,fit.z),preferred)??fitTriplet(child,id,ADAPTIVE_READING_SCALE,preferred);
  if(cam)return cam;
 }
 // If the viewport cannot hold the three points at a useful reading
 // scale, preserve the focus and leave the other nodes reachable by pan.
 return basic;
}

/**
 * Use the existing projection as input; never add/remove graph IDs or edges.
 * Geometry is computed once per focus/page/viewport geometry key by the view.
 * Exact measured title boxes are optional for deterministic non-DOM tests.
 */
export function layoutV5Graph(args) {
 const {mode,local,nodes,edges,focusId,frame,level=3,labelBoxes,previewIds=new Set(),parentIdsByChild,nextEdgeIds,completeFit=false}=args;
 const base=layoutGraph(args);
 if(mode!=='themes'||!local||!frame||!finitePositive(frame.width)||!finitePositive(frame.height)||!base.positions.has(focusId))return base;
 const center=base.positions.get(focusId);
 const legacyCamera={...initialNetworkFit(base,frame,{local,center,level}),...center};
 const extent=[...base.positions.values()].reduce((out,p)=>({x:Math.max(out.x,Math.abs(p.x-center.x)),y:Math.max(out.y,Math.abs(p.y-center.y))}),{x:0,y:0});
 const legacyLens=themeSpreadLens({mode,local,level,center,fitScale:legacyCamera.z,frame,extent});
 const baseline=measureThemeDensity({nodes,positions:base.positions,camera:legacyCamera,frame,previewIds,labelBoxes,focusId,lens:legacyLens});
 const parents=parentsFor(nodes,edges,previewIds,parentIdsByChild,nextEdgeIds);
 const byId=new Map(nodes.map(n=>[n.id,n]));
 const grouped=new Set(nodes.filter(n=>n.id!==focusId&&groupParents(n,parents,byId).some(id=>id!==focusId)).map(n=>n.id));
 if(!grouped.size&&!isDense(baseline))return {...base,density:{adaptive:false,baseline}};
 const dense=clusterLayout(nodes,edges,base,focusId,frame,previewIds,labelBoxes,parents,grouped,completeFit);
 const measuredFocus=labelBoxes?.get(focusId);
 const focusLabel=finitePositive(measuredFocus?.w)&&finitePositive(measuredFocus?.h)?
  measuredFocus:labelSize(byId.get(focusId),frame,labelBoxes,focusId);
 const wholeCamera=fitCamera(dense.bounds,frame,22),homeCamera=completeFit?wholeCamera:readingCamera(dense,frame,focusId,focusLabel);
 const current=measureThemeDensity({nodes,positions:dense.positions,camera:homeCamera,frame,previewIds,labelBoxes,focusId});
 return {positions:dense.positions,bounds:dense.bounds,primaryBounds:dense.primaryBounds,homeCamera,wholeCamera,
  density:{adaptive:true,baseline,current},previewParents:dense.parents};
}
