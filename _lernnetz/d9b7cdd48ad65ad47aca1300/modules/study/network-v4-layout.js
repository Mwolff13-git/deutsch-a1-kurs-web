// Network V4: presentation geometry only. No routes, progress, or topic inference here.
import {fitCamera} from './network-v4-camera.js';
import {completeBranchFit} from './network-v4-presentation.js';

export const NETWORK_LAYOUT = Object.freeze({
  reserve:90, anchorMinRadius:218, nodeGap:16, bandGap:26, rowGap:36, stageGap:42,
  restingLength:120, springPasses:10, bridgeRadialSlack:18
});
const TAU = Math.PI*2, TOP = -Math.PI/2, EPS = 1e-8;
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
const orderOf = n => Number.isFinite(n.order) ? n.order : Number.MAX_SAFE_INTEGER;
const cmp = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const order = (a,b) => orderOf(a)-orderOf(b) || cmp(a.id,b.id);
const normal = a => ((a % TAU)+TAU)%TAU;
const turn = (a,b) => normal(a-b+Math.PI)-Math.PI;
const xy = (r,a) => ({x:r*Math.cos(a),y:r*Math.sin(a)});
const positive = v => Number.isFinite(v) && v>0 ? v : 0;

function extent(n) {
  const minimum = n.preview ? 11 : n.kind==='root' ? 24 : n.kind==='theme' ? 38 : 20;
  const marker = Math.max(minimum,positive(n.radius));
  const halfW = Math.max(marker,positive(n.width)/2);
  const halfH = Math.max(marker,positive(n.height)/2);
  return {...n,halfW,halfH,disk:Math.max(marker,Math.hypot(halfW,halfH))};
}
function eligible(edge) {
  return edge.confirmed !== false && edge.verified !== false
    && !['candidate','unverified','inherit-review','pending','rejected'].includes(edge.reviewStatus)
    && !['candidate','unverified'].includes(edge.kind);
}
function input(nodes,edges) {
  const ordered = nodes.map(n=>{
    if (typeof n?.id!=='string' || !n.id) throw TypeError('Network node requires a stable id');
    return extent(n);
  }).sort(order);
  const byId = new Map(ordered.map(n=>[n.id,n]));
  if (byId.size!==ordered.length) throw TypeError('Duplicate network node id');
  const seen = new Set(), links = [];
  const neighbors = new Map(ordered.map(n=>[n.id,[]]));
  for (const e of edges.filter(e=>e && e.a!==e.b && byId.has(e.a) && byId.has(e.b) && eligible(e))
    .sort((a,b)=>cmp(a.a,b.a)||cmp(a.b,b.b)||cmp(a.kind??'',b.kind??'')
      ||positive(b.weight)-positive(a.weight)||positive(a.restLength)-positive(b.restLength))) {
    const key = JSON.stringify([e.a,e.b,e.kind??'']);
    if (seen.has(key)) continue;
    seen.add(key); links.push(e);
    neighbors.get(e.a).push(e.b); neighbors.get(e.b).push(e.a);
  }
  return {ordered,byId,links,neighbors};
}
function membership(n,anchorAngles) {
  return [...new Set(Array.isArray(n.themeIds)?n.themeIds:[])]
    .filter(id=>anchorAngles.has(id)).sort(cmp);
}
function weightedAnchor(weights,anchorAngles,fallback) {
  let x=0,y=0,sum=0;
  for(const [id,w] of weights){
    const a=anchorAngles.get(id);x+=w*Math.cos(a);y+=w*Math.sin(a);sum+=w;
  }
  if(!sum)return {angle:fallback,radius:0};
  return {angle:Math.hypot(x,y)<EPS?fallback:Math.atan2(y,x),radius:Math.hypot(x,y)/sum};
}
// A position preference is not an extra parent or a synthetic edge. A foreign
// anchor can influence a subtopic only while a real, reviewed peer is in scope.
function reviewedPeerThemes(graph,anchorAngles) {
  const peers=new Map();
  for(const e of graph.links){
    if(e.kind!=='v4-shared-context')continue;
    for(const [id,peerId] of [[e.a,e.b],[e.b,e.a]]){
      const n=graph.byId.get(id),peer=graph.byId.get(peerId);
      if(n.kind!=='subtopic'||peer.kind!=='subtopic')continue;
      const own=membership(n,anchorAngles),matched=peers.get(id)??new Set();
      for(const foreign of membership(peer,anchorAngles))if(!own.includes(foreign))matched.add(foreign);
      peers.set(id,matched);
    }
  }
  return peers;
}
function positionalWeights(n,own,peers){
  const weights=new Map(own.map(id=>[id,1]));
  const affinity=n.layoutAffinity;
  if(n.kind!=='subtopic'||!own.length||!affinity||!Array.isArray(n.layoutThemeIds))return weights;
  for(const id of [...new Set(n.layoutThemeIds)].sort(cmp)){
    if(!weights.has(id)&&peers?.has(id)&&positive(affinity[id]))weights.set(id,clamp(affinity[id],0.02,1));
  }
  return weights;
}

// Stable collision reservation. Each slot is far enough from its neighbors by chord length;
// separate ring bands are far enough in radial distance to keep all bounding disks apart.
function seat(lane,nodes,aim,wedges) {
  const {radius,separation}=lane;
  const safeR=radius-(lane.slack??0);
  const count=Math.max(1,Math.floor(TAU/(2*Math.asin(Math.min(1,separation/(2*safeR))))));
  const slotStep=TAU/count, used=new Uint8Array(count), assigned=new Map(), pending=[];
  for (const n of nodes) {
    const a=aim.get(n.id), wedge=wedges.get(n.id);
    const start=Math.round(normal(a-TOP)/slotStep)%count;
    let best=null;
    for (let i=0;i<=Math.floor(count/2)&&best===null;i++) {
      const indexes=i===0?[start]:[(start+i)%count,(start+count-i)%count];
      indexes.sort((aIndex,bIndex)=>Math.abs(turn(TOP+aIndex*slotStep,a))-
        Math.abs(turn(TOP+bIndex*slotStep,a))||aIndex-bIndex);
      for (const index of indexes) {
        const angle=TOP+index*slotStep;
        if (used[index] || (wedge && Math.abs(turn(angle,wedge.angle))>wedge.width+EPS)) continue;
        best=index; break;
      }
    }
    if (best===null) pending.push(n);
    else {used[best]=1;assigned.set(n.id,TOP+best*slotStep);}
  }
  return {assigned,pending,slotStep};
}
function addBand(nodes,innerEdge,aim,wedges,rings,slack=0) {
  if (!nodes.length) return innerEdge;
  const disk=Math.max(...nodes.map(n=>n.disk));
  const separation=2*disk+NETWORK_LAYOUT.nodeGap;
  // A wedge must contain at least one slot even in a crowded branch.
  const minWedge=Math.min(Math.PI,...nodes.map(n=>wedges.get(n.id)?.width??Math.PI));
  const wedgeRadius=separation/(2*Math.sin(Math.min(Math.PI/2,minWedge)));
  let radius=slack+Math.max(innerEdge+disk+NETWORK_LAYOUT.bandGap,wedgeRadius+1);
  let left=nodes;
  while (left.length) {
    const lane={radius,separation,disk,nodes:left,slack};
    const {assigned,pending}=seat(lane,left,aim,wedges);
    if (assigned.size) {
      lane.nodes=left.filter(n=>assigned.has(n.id)); lane.angles=assigned; rings.push(lane);
    }
    left=pending;
    if (left.length) radius+=separation+2*slack;
  }
  return radius+disk+slack;
}
function ringsWithSprings(rings,fixed,aim,wedges,links,radialAim=new Map()) {
  const movable=new Map();
  for (const ring of rings) for (const n of ring.nodes) {
    movable.set(n.id,{r:ring.radius,a:ring.angles.get(n.id),ring});
  }
  for (let i=0;i<NETWORK_LAYOUT.springPasses;i++) {
    const f=new Map([...movable].map(([id])=>[id,{x:0,y:0,count:0}]));
    const points=new Map([...fixed,...[...movable].map(([id,p])=>[id,xy(p.r,p.a)])]);
    for (const e of links) {
      const a=points.get(e.a),b=points.get(e.b),af=f.get(e.a),bf=f.get(e.b);
      if (!a || !b || !(af||bf)) continue;
      const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
      if (d<EPS) continue;
      const rest=positive(e.restLength)||NETWORK_LAYOUT.restingLength;
      const weight=positive(e.weight)||(['membership','member'].includes(e.kind)?0.18:0.1);
      const pull=clamp((d-rest)*weight,-40,40)/d;
      if (af) {af.x+=dx*pull;af.y+=dy*pull;af.count++;}
      if (bf) {bf.x-=dx*pull;bf.y-=dy*pull;bf.count++;}
    }
    const target=new Map(), targetR=new Map();
    for (const [id,p] of movable) {
      const {x,y,count}=f.get(id),wedge=wedges.get(id);
      const angular=(-Math.sin(p.a)*x+Math.cos(p.a)*y)/(p.r*Math.sqrt(Math.max(count,1)));
      const a=aim.get(id);
      const angle=p.a+clamp(angular+turn(a,p.a)*0.08,-0.18,0.18);
      target.set(id,wedge ? wedge.angle+clamp(turn(angle,wedge.angle),-wedge.width,wedge.width) : angle);
      // Reserve this movement within the same collision-safe angular slots.
      // Lock all ordinary members and local-focus radii to their old bands.
      const {ring}=p;
      if(ring.slack&&radialAim.has(id)){
        const rPull=(Math.cos(p.a)*x+Math.sin(p.a)*y)/Math.sqrt(Math.max(count,1));
        const tether=0.28*(radialAim.get(id)-p.r);
        targetR.set(id,clamp(p.r+clamp(tether+rPull*.18,-4,4),ring.radius-ring.slack,ring.radius+ring.slack));
      }
    }
    // Project spring motion back to nonoverlapping slots in its own ring.
    // Use a continuous candidate angle within each reserved slot so small forces can act.
    for (const ring of rings) {
      const result=seat(ring,ring.nodes,target,wedges);
      if (result.pending.length) continue;
      const clear=2*ring.disk+NETWORK_LAYOUT.nodeGap/4;
      const clearanceAngle=2*Math.asin(Math.min(1,clear/(2*(ring.radius-ring.slack))));
      const margin=Math.max(0,(result.slotStep-clearanceAngle)/2)*0.98;
      for (const [id,a] of result.assigned) {
        const wedge=wedges.get(id);
        const candidate=a+clamp(turn(target.get(id),a),-margin,margin);
        const p=movable.get(id);
        p.a=wedge?wedge.angle+clamp(turn(candidate,wedge.angle),-wedge.width,wedge.width):candidate;
        p.r=targetR.get(id)??p.r;
      }
    }
  }
  return new Map([...fixed,...[...movable].map(([id,p])=>[id,xy(p.r,p.a)])]);
}
function themeLayout(graph,rootId,focusId,local) {
  const {ordered,byId,links,neighbors}=graph;
  const fixed=new Map(),aim=new Map(),wedges=new Map(),rings=[],radialAim=new Map();
  if (local) {
    fixed.set(focusId,{x:0,y:0});
    const depth=new Map([[focusId,0]]),queue=[focusId];
    for (let i=0;i<queue.length;i++) {
      const id=queue[i];
      for (const other of neighbors.get(id)) if (!depth.has(other)) {
        depth.set(other,depth.get(id)+1);queue.push(other);
      }
    }
    const beyond=1+Math.max(...depth.values());
    const rest=ordered.filter(n=>n.id!==focusId);
    rest.forEach((n,i)=>aim.set(n.id,TOP+TAU*i/Math.max(1,rest.length)));
    let outer=byId.get(focusId).disk;
    for (let d=1;d<=beyond;d++) {
      const band=rest.filter(n=>(depth.get(n.id)??beyond)===d);
      outer=addBand(band,outer,aim,wedges,rings);
    }
  } else {
    if (byId.has(rootId)) fixed.set(rootId,{x:0,y:0});
    const hubs=ordered.filter(n=>n.kind==='theme' && n.id!==rootId);
    const anchorAngles=new Map(hubs.map((n,i)=>[n.id,TOP+TAU*i/Math.max(1,hubs.length)]));
    const content=ordered.filter(n=>n.kind!=='theme' && n.id!==rootId);
    const groups=new Map(), bridgePreferences=new Map(), peerThemes=reviewedPeerThemes(graph,anchorAngles);
    content.forEach((n,i)=>{
      const own=membership(n,anchorAngles);
      const weights=positionalWeights(n,own,peerThemes.get(n.id));
      const fallback=anchorAngles.get(own[0])??TOP+TAU*i/Math.max(1,content.length);
      const preference=weightedAnchor(weights,anchorAngles,fallback);
      aim.set(n.id,preference.angle);
      if(weights.size>own.length)bridgePreferences.set(n.id,preference.radius);
      if(weights.size===1)wedges.set(n.id,{angle:fallback,width:Math.PI/Math.max(1,hubs.length)});
      const group=groups.get(weights.size)??[];
      group.push(n);groups.set(weights.size,group);
    });
    let inner=Math.max(NETWORK_LAYOUT.reserve,byId.get(rootId)?.disk??0);
    for (const k of [...groups.keys()].filter(k=>k>=2).sort((a,b)=>b-a)) {
      const group=groups.get(k);
      inner=addBand(group,inner,aim,wedges,rings,group.some(n=>bridgePreferences.has(n.id))?NETWORK_LAYOUT.bridgeRadialSlack:0);
    }
    const anchorDisk=Math.max(0,...hubs.map(n=>n.disk));
    const anchorRadius=Math.max(NETWORK_LAYOUT.anchorMinRadius,inner+anchorDisk+NETWORK_LAYOUT.bandGap,
      hubs.length>1?(2*anchorDisk+NETWORK_LAYOUT.nodeGap)/(2*Math.sin(Math.PI/hubs.length)):0);
    for (const n of hubs) fixed.set(n.id,xy(anchorRadius,anchorAngles.get(n.id)));
    for(const ring of rings)for(const n of ring.nodes)if(bridgePreferences.has(n.id)){
      radialAim.set(n.id,clamp(anchorRadius*bridgePreferences.get(n.id),ring.radius-ring.slack,ring.radius+ring.slack));
    }
    let outer=hubs.length?anchorRadius+anchorDisk:inner;
    outer=addBand(groups.get(1)??[],outer,aim,wedges,rings);
    addBand(groups.get(0)??[],outer,aim,wedges,rings);
  }
  return ringsWithSprings(rings,fixed,aim,wedges,links,radialAim);
}

// The optional next level cannot move the current layer. Place previews
// outward toward their exact displayed parents, with stable reserved slots.
function appendLocalPreview(graph,primary,positions,previewIds) {
  const preview=graph.ordered.filter(n=>previewIds.has(n.id));
  const rings=[], aim=new Map(), wedges=new Map();
  const edge=Math.max(0,...primary.ordered.map(n=>{
    const p=positions.get(n.id);
    return Math.hypot(p.x,p.y)+n.disk;
  }));
  preview.forEach((n,i)=>{
    const parents=[...new Set(graph.neighbors.get(n.id))].flatMap(id=>positions.has(id)?[positions.get(id)]:[]);
    const sum=parents.reduce((v,p)=>({x:v.x+p.x,y:v.y+p.y}),{x:0,y:0});
    aim.set(n.id,Math.hypot(sum.x,sum.y)>EPS?Math.atan2(sum.y,sum.x):TOP+TAU*i/preview.length);
  });
  addBand(preview,edge,aim,wedges,rings);
  // No force iterations are needed for these small, secondary points.
  const out=new Map(positions);
  for(const ring of rings)for(const n of ring.nodes)out.set(n.id,xy(ring.radius,ring.angles.get(n.id)));
  return out;
}

function rank(n,rootId) {
  if (n.id===rootId) return [0,0];
  if (!Number.isInteger(n.stage)||n.stage<1||n.stage>5) return null;
  return [n.stage,Number.isFinite(n.subrank)?n.subrank:0];
}
const rankCmp = (a,b) => a[0]-b[0]||a[1]-b[1];
function rankRows(nodes,getRank) {
  const rows=new Map();
  for (const n of nodes) {
    const pair=getRank(n),key=JSON.stringify(pair);
    const row=rows.get(key)??{pair,nodes:[]};
    row.nodes.push(n);rows.set(key,row);
  }
  return [...rows.values()].sort((a,b)=>rankCmp(a.pair,b.pair));
}
function rowHeight(nodes) { return Math.max(0,...nodes.map(n=>n.halfH)); }
function placeRow(nodes,y,positions,neighbors) {
  const desire=new Map(nodes.map(n=>{
    const from=[...new Set(neighbors.get(n.id))].map(id=>positions.get(id)?.x).filter(Number.isFinite);
    return [n.id,from.length ? from.reduce((a,b)=>a+b,0)/from.length : 0];
  }));
  const sorted=[...nodes].sort((a,b)=>desire.get(a.id)-desire.get(b.id)||order(a,b));
  let lastEdge=-Infinity;
  const slots=sorted.map(n=>{
    const x=Math.max(desire.get(n.id),lastEdge+n.halfW+NETWORK_LAYOUT.nodeGap);
    lastEdge=x+n.halfW;
    return x;
  });
  const correction=slots.reduce((sum,x,i)=>sum+x-desire.get(sorted[i].id),0)/Math.max(1,slots.length);
  sorted.forEach((n,i)=>positions.set(n.id,{x:slots[i]-correction,y}));
}
// Bounded rows for the low-zoom map. Local predecessor/successor geometry
// stays separate. Tie wrapping is deterministic and never combines ranks.
export const stepOverviewColumns=width=>width<335?8:width<620?10:14;
const stageGrid=Object.freeze({header:66,stageGap:22,columnGap:12,rowGap:2,padding:3});
function stepOverview(graph,rootId,columns) {
  const {ordered,byId}=graph,positions=new Map(),bands=[];
  const root=byId.get(rootId), unranked=[], ranked=[];
  if(root)positions.set(rootId,{x:0,y:0});
  for(const n of ordered)if(n.id!==rootId)(rank(n,rootId)?ranked:unranked).push(n);
  // Navigation-only nodes sit with the root, not in an invented learning stage.
  const offsets=[root?.halfW??0,root?.halfW??0];
  unranked.forEach((n,i)=>{
    const side=i%2, distance=offsets[side]+stageGrid.columnGap+n.halfW;
    positions.set(n.id,{x:(side?1:-1)*distance,y:0});
    offsets[side]=distance+n.halfW;
  });
  let edge=Math.max(root?.halfH??0,rowHeight(unranked));
  const rows=rankRows(ranked,n=>rank(n,rootId));
  for(let stage=1;stage<=5;stage++){
    const group=rows.filter(r=>r.pair[0]===stage);
    if(!group.length)continue;
    const top=edge+stageGrid.stageGap;
    let bottom=top+stageGrid.header;
    for(const {nodes} of group)for(let i=0;i<nodes.length;i+=columns){
      const row=nodes.slice(i,i+columns),h=rowHeight(row),y=bottom+h;
      const width=row.reduce((sum,n)=>sum+n.halfW*2,0)+stageGrid.columnGap*(row.length-1);
      let x=-width/2;
      for(const n of row){
        positions.set(n.id,{x:x+n.halfW,y});
        x+=n.halfW*2+stageGrid.columnGap;
      }
      bottom=y+h+stageGrid.rowGap;
    }
    edge=bottom+stageGrid.padding;
    bands.push({stage,minY:top,maxY:edge,headingEndY:top+stageGrid.header});
  }
  return {positions,bands};
}
function stepLayout(graph,rootId,focusId) {
  const {ordered,byId,neighbors}=graph, positions=new Map();
  const focus=byId.get(focusId), focusRank=rank(focus,rootId);
  positions.set(focusId,{x:0,y:0});
  const above=[],below=[],peers=[];
  for (const n of ordered) if (n.id!==focusId) {
    const pair=rank(n,rootId);
    const relation=pair && focusRank ? rankCmp(pair,focusRank) : 0;
    (relation<0?above:relation>0?below:peers).push(n);
  }
  const offsets=[focus.halfW,focus.halfW];
  peers.forEach((n,i)=>{
    const side=i%2, distance=offsets[side]+NETWORK_LAYOUT.nodeGap+n.halfW;
    positions.set(n.id,{x:(side?1:-1)*distance,y:0});
    offsets[side]=distance+n.halfW;
  });
  for (const [set,direction] of [[above,-1],[below,1]]) {
    const rows=rankRows(set,n=>rank(n,rootId));
    let edge=Math.max(focus.halfH,rowHeight(peers));
    for (const row of direction<0?rows.reverse():rows) {
      const h=rowHeight(row.nodes),distance=edge+NETWORK_LAYOUT.rowGap+h;
      placeRow(row.nodes,direction*distance,positions,neighbors); edge=distance+h;
    }
  }
  return positions;
}

// A local step is fitted in world units, but its title and neighboring
// markers stay the same size in CSS pixels. An otherwise valid preceding row
// can therefore obscure the selected bilingual title on a narrow screen.
// Move all preceding ranks equally, only as far as needed at the final fit.
function reserveStepFocusLabel(positions,byId,focusId,frame,labelBoxes,completeFit) {
  const label=labelBoxes?.get(focusId);
  if(!(positive(label?.h)&&positive(frame?.width)&&positive(frame?.height)))return;
  const above=[...positions].filter(([,p])=>p.y<0);
  if(!above.length)return;
  const separation=Math.min(...above.map(([,p])=>-p.y));
  if(completeFit){
    const center=positions.get(focusId),fit=completeBranchFit(positions,center,frame);
    const minimum=label.h+20,room=frame.height/2-18;
    if(separation*fit.z>=minimum||room<=minimum)return;
    const upper=Math.max(...above.map(([,p])=>-p.y));
    const delta=Math.max(0,minimum/fit.z-separation,(minimum*upper-room*separation)/(room-minimum));
    for(const [id,p] of above)positions.set(id,{x:p.x,y:p.y-delta});
    return;
  }
  const bounds=boundsOf(positions,byId),padding=42;
  // Focus circle (8), title gap (4), preceding marker (6), and 2px clearance.
  const minimum=label.h+20;
  const fit=fitCamera(bounds,frame,padding);
  if(separation*fit.z>=minimum)return;
  const inset=Math.min(padding,Math.min(frame.width,frame.height)/4);
  const usableW=frame.width-2*inset,usableH=frame.height-2*inset;
  if(usableH<=minimum)return;
  // Account for the slightly smaller fit when the upper bounds grow.
  // Width- and height-limited fits must both keep the title legible.
  const widthScale=Math.min(8,usableW/Math.max(1,bounds.maxX-bounds.minX));
  const delta=Math.max(0,minimum/widthScale-separation,
    (minimum*(bounds.maxY-bounds.minY)-usableH*separation)/(usableH-minimum));
  for(const [id,p] of above)positions.set(id,{x:p.x,y:p.y-delta});
}

// The teaching register decides prerequisites. Report rank conflicts instead of
// reordering or suppressing an edge or treating transfer/sequence as mandatory.
export function stepPrerequisiteConflicts({rootId,nodes,edges}) {
  const {byId}=input(nodes,[]);
  return edges.filter(e=>e?.kind==='prerequisite' && eligible(e))
    .sort((a,b)=>cmp(a.a,b.a)||cmp(a.b,b.b)).flatMap(e=>{
    if (!byId.has(e.a)||!byId.has(e.b)) return [{a:e.a,b:e.b,reason:'missing-endpoint'}];
    const a=rank(byId.get(e.a),rootId),b=rank(byId.get(e.b),rootId);
    const reason=!a||!b?'unranked-endpoint':rankCmp(a,b)>=0?'non-increasing-rank':null;
    return reason ? [{a:e.a,b:e.b,reason}] : [];
  });
}
function boundsOf(positions,byId) {
  if (!positions.size) return {minX:-1,minY:-1,maxX:1,maxY:1};
  const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
  for (const [id,{x,y}] of positions) {
    const {halfW,halfH}=byId.get(id);
    bounds.minX=Math.min(bounds.minX,x-halfW);bounds.maxX=Math.max(bounds.maxX,x+halfW);
    bounds.minY=Math.min(bounds.minY,y-halfH);bounds.maxY=Math.max(bounds.maxY,y+halfH);
  }
  return bounds;
}

// Optional node width/height/radius are world-unit envelopes incl. measured labels.
// Call with the stable full overview scope once; visibility changes don't run layout.
// For a local layout pass an explicitly selected subset and exact focus id.
export function layoutGraph({mode,rootId,nodes,edges,focusId=null,local=false,previewIds=new Set(),stepColumns=8,frame,labelBoxes,completeFit=false}) {
  if (mode!=='themes' && mode!=='steps') throw TypeError('Invalid network layout mode');
  if(mode==='themes'&&local&&previewIds.size){
    const primary=input(nodes.filter(n=>!previewIds.has(n.id)),edges);
    if(!primary.byId.has(focusId))throw TypeError('Preview cannot contain the focus');
    const base=themeLayout(primary,rootId,focusId,true);
    const graph=input(nodes.map(n=>previewIds.has(n.id)?{...n,preview:true}:n),edges);
    const positions=appendLocalPreview(graph,primary,base,previewIds);
    return {positions,bounds:boundsOf(positions,graph.byId),primaryBounds:boundsOf(base,primary.byId)};
  }
  const graph=input(nodes,edges);
  if (local && !graph.byId.has(focusId)) throw TypeError('Local layout requires an exact focus in its scope');
  if(mode==='steps'&&!local){
    const columns=Number.isInteger(stepColumns)?clamp(stepColumns,1,14):8;
    const {positions,bands}=stepOverview(graph,rootId,columns);
    const bounds=boundsOf(positions,graph.byId);
    for(const b of bands){bounds.minY=Math.min(bounds.minY,b.minY);bounds.maxY=Math.max(bounds.maxY,b.maxY);}
    return {positions,bounds,bands};
  }
  const positions=mode==='themes' ? themeLayout(graph,rootId,focusId,local) : stepLayout(graph,rootId,focusId);
  if(mode==='steps'&&local)reserveStepFocusLabel(positions,graph.byId,focusId,frame,labelBoxes,completeFit);
  return {positions,bounds:boundsOf(positions,graph.byId)};
}
