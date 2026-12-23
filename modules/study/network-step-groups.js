import {stepGroupRegister} from './network-step-register.js';

export const STEP_LANES=Object.freeze([
 ['words','Wörter & Zahlen','词汇与数字'],
 ['grammar','Grammatik','语法'],
 ['listening','Hören','听力'],
 ['reading','Lesen','阅读'],
 ['response','Schreiben & Antworten','写作与应答']
].map(([id,de,zh],i)=>Object.freeze({id,number:i+1,title:Object.freeze([de,zh])})));
export const STEP_COMPETENCIES=Object.freeze([
 ['knowledge','Sprachwissen','语言知识'],
 ['comprehension','Sprachverständnis','语言理解'],
 ['application','Sprachanwendung','语言运用']
].map(([id,de,zh],i)=>Object.freeze({id,number:i+1,title:Object.freeze([de,zh])})));
const competenceByLane=new Map([['words',0],['grammar',0],['listening',1],['reading',1],['response',2]]
 .map(([lane,i])=>[lane,STEP_COMPETENCIES[i]]));
export const STEP_FIELD_EXPAND_MAX=5, STEP_FIELD_MAX=36;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const normalizeStepField=field=>Number.isInteger(field?.stage)&&field.stage>=1&&field.stage<=5&&
 Number.isFinite(field?.scale)&&field.scale>1?{stage:field.stage,scale:Math.min(STEP_FIELD_MAX,field.scale),
 ...(field.scale>STEP_FIELD_EXPAND_MAX?{panX:clamp(Number.isFinite(field.panX)?field.panX:0,-100000,100000),panY:clamp(Number.isFinite(field.panY)?field.panY:0,-100000,100000)}:{})}:null;
export function changeStepField(current,stage,factor){
 const prior=normalizeStepField(current);
 if(!Number.isInteger(stage)||stage<1||stage>5||!Number.isFinite(factor)||factor<=0)return prior;
 if(factor<1&&prior?.stage!==stage)return prior;
 const scale=(prior?.stage===stage?prior.scale:1)*factor;
 return normalizeStepField({...(prior?.stage===stage?prior:{}),stage,scale:scale<1.015?1:scale});
}
export const stepFieldAt=(geometry,point)=>geometry?.bands.find(b=>point&&point.y>=b.minY&&point.y<=b.maxY)?.stage??null;
const compare=(a,b)=>a<b?-1:a>b?1:0;
const ranked=n=>Number.isInteger(n.stage)&&n.stage>=1&&n.stage<=5&&
 (n.kind==='skill'||n.kind==='entry'&&n.stage===5);
export const stepGroupsKey=/^sgrp:[1-5]:(?:knowledge|comprehension|application|words|grammar|listening|reading|response)$/;
export const isStepGroup=n=>n?.kind==='step-group';

// A chain uses only recorded sequence edges inside the same stage and
// competency. Its connected component is independent from the other paths;
// crosslinks deliberately never determine the layout. SCCs preserve cycles
// honestly at the same layer if source data ever stops being simple paths.
const recordedSequence=e=>e.kind==='graph-sequence'&&e.direction==='as-recorded-not-inferred';
export function buildStepChains(group){
 const rank=new Map(group.rows.map(({node},i)=>[node.id,i]));
 const cmp=(a,b)=>rank.get(a)-rank.get(b)||compare(a,b);
 const edges=group.internal.filter(recordedSequence);
 const adjacent=new Map(group.rows.map(({node})=>[node.id,new Set()]));
 const out=new Map(group.rows.map(({node})=>[node.id,new Set()]));
 for(const e of edges){adjacent.get(e.a).add(e.b);adjacent.get(e.b).add(e.a);out.get(e.a).add(e.b);}
 const visited=new Set(),chains=[];
 for(const {node} of group.rows){
   if(visited.has(node.id))continue;
   const component=[],queue=[node.id];visited.add(node.id);
   for(let i=0;i<queue.length;i++){
     const id=queue[i];component.push(id);
     for(const next of [...adjacent.get(id)].sort(cmp))if(!visited.has(next)){visited.add(next);queue.push(next);}
   }
   component.sort(cmp);
   // The condensation graph is a DAG, including when a component has cycles.
   let nextIndex=0;const stack=[],onStack=new Set(),index=new Map(),low=new Map(),scc=[];
   function walk(id){
     index.set(id,nextIndex);low.set(id,nextIndex++);stack.push(id);onStack.add(id);
     for(const target of [...out.get(id)].sort(cmp)){
       if(!index.has(target)){walk(target);low.set(id,Math.min(low.get(id),low.get(target)));}
       else if(onStack.has(target))low.set(id,Math.min(low.get(id),index.get(target)));
     }
     if(low.get(id)===index.get(id)){
       const part=[];let member;
       do{member=stack.pop();onStack.delete(member);part.push(member);}while(member!==id);
       scc.push(part.sort(cmp));
     }
   }
   for(const id of component)if(!index.has(id))walk(id);
   scc.sort((a,b)=>cmp(a[0],b[0]));
   const owner=new Map(scc.flatMap((ids,i)=>ids.map(id=>[id,i])));
   const dag=scc.map(()=>new Set()),degree=scc.map(()=>0),level=scc.map(()=>0);
   const chainEdges=edges.filter(e=>owner.has(e.a)&&owner.has(e.b));
   for(const e of chainEdges){const from=owner.get(e.a),to=owner.get(e.b);
     if(from!==to&&!dag[from].has(to)){dag[from].add(to);degree[to]++;}}
   const ready=degree.flatMap((n,i)=>n===0?[i]:[]);
   while(ready.length){
     ready.sort((a,b)=>a-b);const i=ready.shift();
     for(const j of [...dag[i]].sort((a,b)=>a-b)){level[j]=Math.max(level[j],level[i]+1);if(--degree[j]===0)ready.push(j);}
   }
   const layers=[];
   scc.forEach((ids,i)=>{(layers[level[i]]??=[]).push(...ids);});
   layers.forEach(ids=>ids.sort(cmp));
   const families=[...new Set(component.map(id=>group.rows[rank.get(id)].family))].sort(compare);
   chains.push({id:'chain:'+group.id+':'+component[0],families,layers,members:layers.flat(),edgeIds:chainEdges.map(e=>e.id),
     cyclic:scc.some(ids=>ids.length>1)||chainEdges.some(e=>e.a===e.b)});
 }
 return chains;
}

/** Pure display derivation of permitted canonical nodes and relations. */
export function buildStepGroups(raw,{permit=()=>true,edgeAllowed=()=>true,register=stepGroupRegister}={}){
 if(!raw)return null;
 const nodes=raw.nodes.filter(permit), byId=new Map(nodes.map(n=>[n.id,n]));
 const grouped=new Map(),memberGroup=new Map(),interfaceNodes=[],unassigned=[];
 for(const n of nodes){
   if(!ranked(n)){interfaceNodes.push(n);continue;}
   const [laneId,family]=register[n.id]??[],lane=competenceByLane.get(laneId);
   // Missing classification stays individually reachable, never silently
   // classified or included in a misleading group count.
   if(!lane||!family){unassigned.push(n);continue;}
   const key='sgrp:'+n.stage+':'+lane.id;
   const group=grouped.get(key)??{id:key,key,kind:'step-group',stage:n.stage,lane,parentId:raw.rootId,title:lane.title,rows:[],internal:[]};
   group.rows.push({node:n,family,laneId});grouped.set(key,group);memberGroup.set(n.id,key);
 }
 const groups=[...grouped.values()].sort((a,b)=>a.stage-b.stage||a.lane.number-b.lane.number);
 for(const g of groups){
   g.rows.sort((a,b)=>compare(a.family,b.family)||(a.node.subrank??0)-(b.node.subrank??0)||
     (a.node.order??0)-(b.node.order??0)||compare(a.node.id,b.node.id));
   g.members=g.rows.map(r=>r.node.id);
 }
 const byGroup=new Map(groups.map(g=>[g.id,g])), bundles=new Map(), navigational=[], exact=[], seen=new Set();
 for(const e of [...raw.edges].sort((a,b)=>compare(a.id,b.id))){
   const a=byId.get(e.a),b=byId.get(e.b);
   if(!a||!b||seen.has(e.id)||!edgeAllowed(e,a,b))continue;
   seen.add(e.id);exact.push(e);
   const from=memberGroup.get(e.a),to=memberGroup.get(e.b);
   if(!from||!to){navigational.push(e);continue;}
   if(from===to){byGroup.get(from).internal.push(e);continue;}
   const id='step-bundle:'+JSON.stringify([from,to,e.kind,e.direction??'']);
   const bucket=bundles.get(id)??{id,a:from,b:to,kind:e.kind,direction:e.direction,originals:[]};
   bucket.originals.push(e);bundles.set(id,bucket);
 }
 // Stage-wide paths also keep the recorded progression between different
 // competencies pointing downwards. Each path keeps one slot in every
 // competency it visits; its canonical nodes stay in their own groups.
 const stageChains=Array.from({length:5},(_,i)=>{
   const stage=i+1,rows=groups.filter(g=>g.stage===stage).flatMap(g=>g.rows);
   rows.sort((a,b)=>compare(a.family,b.family)||(a.node.subrank??0)-(b.node.subrank??0)||
     (a.node.order??0)-(b.node.order??0)||compare(a.node.id,b.node.id));
   const ids=new Set(rows.map(r=>r.node.id));
   return buildStepChains({id:'stage:'+stage,rows,internal:exact.filter(e=>ids.has(e.a)&&ids.has(e.b))});
 });
 const chainByMember=new Map(stageChains.flatMap(chains=>chains.flatMap(chain=>chain.members.map(id=>[id,chain.id]))));
 const localChainEdges=exact.filter(e=>recordedSequence(e)&&memberGroup.has(e.a)&&memberGroup.has(e.b)&&chainByMember.get(e.a)===chainByMember.get(e.b));
 return {groups,byGroup,memberGroup,interfaceNodes,unassigned,exact,navigational,bundles:[...bundles.values()],stageChains,chainByMember,localChainEdges};
}

/** Field-local overview. All canonical points are seated in deterministic
 * cells, and the five bands retain their order at every zoom. Expanding one
 * band redistributes available space, not the global graph camera. */
function layoutCompactStepGroups(grouped,frame,field=null){
 const {width,height}=frame,positions=new Map(),bands=[],groupCells=new Map(),dotRadii=new Map();
 const active=normalizeStepField(field),strength=active?(1-1/active.scale)/(1-1/STEP_FIELD_EXPAND_MAX):0;
 const top=36,margin=6,gap=7,side=9,usable=Math.max(1,width-side*2);
 const rowsByStage=Array.from({length:5},(_,i)=>grouped.groups.filter(g=>g.stage===i+1));
 // Pack whole independent stage-wide paths in adjacent columns. A path
 // reserves a slot in each competency it visits. In narrow fields wrap the
 // entire path, never a middle segment. Each path shares one vertical layer
 // across competencies, so even a diagonal source arrow descends.
 const shelfGap=1.65;
 const records=rowsByStage.map((groups,i)=>{
   const cellWidth=usable/Math.max(1,groups.length),cells=new Map(groups.map((g,j)=>[g.id,{g,x:side+cellWidth*(j+.5),cellWidth}]));
   const chains=grouped.stageChains[i].map(chain=>{
     const needs=new Map();
     for(const layer of chain.layers){
       const count=new Map();for(const id of layer){const key=grouped.memberGroup.get(id);count.set(key,(count.get(key)??0)+1);}
       for(const [key,n] of count)needs.set(key,Math.max(needs.get(key)??0,n));
     }
     return {chain,needs};
   });
   const capacity=new Map(groups.map(g=>[g.id,Math.max(1,Math.floor((cellWidth-16)/12)+1,...chains.map(c=>c.needs.get(g.id)??0))]));
   const shelves=[];
   for(const {chain,needs} of chains){
     let shelf=shelves.find(s=>[...needs].every(([key,n])=>(s.used.get(key)??0)+n<=capacity.get(key)));
     if(!shelf){shelf={used:new Map(),depth:1,chains:[]};shelves.push(shelf);}
     const slots=new Map();
     for(const [key,n] of needs){const start=shelf.used.get(key)??0;slots.set(key,{start,n});shelf.used.set(key,start+n);}
     shelf.chains.push({chain,slots});shelf.depth=Math.max(shelf.depth,chain.layers.length);
   }
   const units=shelves.reduce((sum,shelf,j)=>sum+shelf.depth-1+(j?shelfGap:0),0);
   return {cells,shelves,units};
 });
 const minima=records.map(row=>88+row.units*9);
 const extent=Math.max(1,height-top-margin-gap*4),totalMin=minima.reduce((a,b)=>a+b,0);
 const spare=Math.max(0,extent-totalMin),compress=Math.min(1,extent/totalMin);
 let y=top;
 for(let i=0;i<5;i++){
   const selected=active?.stage===i+1;
   const extra=spare*((1-strength)/5+(selected?strength:0));
   const h=minima[i]*compress+extra;
   const band={stage:i+1,minY:y,maxY:y+h,headingEndY:y+19*compress};
   bands.push(band);
   const {cells,shelves,units}=records[i],a=selected?strength:0;
   for(const {g,x,cellWidth} of cells.values()){
     positions.set(g.id,{x,y:y+66*compress});dotRadii.set(g.id,10.5*compress);
     groupCells.set(g.id,{x:x-cellWidth/2,w:cellWidth,y:band.minY,h});
   }
   const memberTop=y+84*compress+Math.min(48,Math.max(0,h-minima[i]*compress-2))*a;
   const compactY=9*compress,availableY=Math.max(0,band.maxY-6*compress-memberTop);
   const maxY=units>0?availableY/units:0,dy=units>0?Math.min(compactY,maxY)+(maxY-Math.min(compactY,maxY))*a:0;
   let offset=0;
   for(const shelf of shelves){
     for(const {chain,slots} of shelf.chains){
       chain.layers.forEach((ids,depth)=>{
         const byCompetence=new Map();
         for(const id of ids){const key=grouped.memberGroup.get(id);if(!byCompetence.has(key))byCompetence.set(key,[]);byCompetence.get(key).push(id);}
         for(const [key,members] of byCompetence){
           const {x,cellWidth}=cells.get(key),{start,n}=slots.get(key),used=shelf.used.get(key);
           const maxX=used>1?Math.max(0,(cellWidth-18)/(used-1)):0;
           const compactX=Math.min(maxX,12),dx=compactX+(maxX-compactX)*a;
           const cx=x+(start+(n-1)/2-(used-1)/2)*dx;
           members.forEach((id,j)=>{
             positions.set(id,{x:cx+(j-(members.length-1)/2)*dx,y:memberTop+(offset+depth)*dy});
             dotRadii.set(id,(2.7+1.5*a)*compress);
           });
         }
       });
     }
     offset+=shelf.depth-1+shelfGap;
   }
   y+=h+gap;
 }
 const portal=grouped.interfaceNodes.find(n=>n.kind==='navigation');
 const root=grouped.interfaceNodes.find(n=>n.kind==='root');
 if(root)positions.set(root.id,{x:width*.25,y:16});
 if(portal)positions.set(portal.id,{x:width*.61,y:16});
 const bounds={minX:0,minY:0,maxX:width,maxY:height};
 return {positions,bands,bounds,groupCells,dotRadii,field:active,completeCamera:{x:width/2,y:height/2,z:1}};
}

/** Reading zoom remains an optical transform within the same field. Other
 * fields keep their ordered strip headers and remain selectable. The active
 * coordinate plane is intentionally larger than its viewport. */
export function layoutStepGroups(grouped,frame,field=null){
 const active=normalizeStepField(field);
 if(!active||active.scale<=STEP_FIELD_EXPAND_MAX)return layoutCompactStepGroups(grouped,frame,active);
 const base=layoutCompactStepGroups(grouped,frame,{stage:active.stage,scale:STEP_FIELD_EXPAND_MAX});
 const growth=clamp((active.scale-STEP_FIELD_EXPAND_MAX)/2,0,1);
 const band=base.bands[active.stage-1], gap=7;
 const heights=base.bands.map(b=>b.stage===active.stage?0:(b.maxY-b.minY)*(1-growth)+34*growth);
 heights[active.stage-1]=base.bands.at(-1).maxY-base.bands[0].minY-gap*4-heights.reduce((a,b)=>a+b,0);
 let y=base.bands[0].minY;
 const bands=base.bands.map((b,i)=>{
   const h=heights[i],out={stage:b.stage,minY:y,maxY:y+h,headingEndY:y+19};y+=h+gap;return out;
 });
 const readingBand=bands[active.stage-1], clip={x:5,y:readingBand.headingEndY+2,w:frame.width-10,h:Math.max(1,readingBand.maxY-readingBand.headingEndY-6)};
 const center={x:clip.x+clip.w/2,y:clip.y+clip.h/2}, origin={x:frame.width/2,y:(band.headingEndY+band.maxY)/2};
 const magnification=active.scale/STEP_FIELD_EXPAND_MAX;
 const activeGroups=grouped.groups.filter(g=>g.stage===active.stage);
 const activeIds=new Set(activeGroups.flatMap(g=>[g.id,...g.members]));
 const positions=new Map(),dotRadii=new Map(),groupCells=new Map();
 const unmoved=new Map([...activeIds].map(id=>{
   const p=base.positions.get(id);
   return [id,{x:center.x+(p.x-origin.x)*magnification,y:center.y+(p.y-origin.y)*magnification}];
 }));
 const axis=(key,start,extent,requested)=>{
   const values=[...unmoved.values()].map(p=>p[key]);
   if(!values.length)return 0;
   const pad=Math.min(130,extent*.42)*growth;
   const lo=Math.min(...values)-pad,hi=Math.max(...values)+80*growth;
   return hi-lo<=extent?clamp(requested,start-lo,start+extent-hi):clamp(requested,start+extent-hi,start-lo);
 };
 const panX=axis('x',clip.x,clip.w,active.panX),panY=axis('y',clip.y,clip.h,active.panY);
 for(const [id,p] of unmoved){positions.set(id,{x:p.x+panX,y:p.y+panY});
   dotRadii.set(id,Math.min(grouped.byGroup.has(id)?15:9,(base.dotRadii.get(id)??5)*Math.sqrt(magnification)));}
 for(const g of activeGroups){
   const c=base.groupCells.get(g.id);
   groupCells.set(g.id,{x:center.x+(c.x-origin.x)*magnification+panX,w:c.w*magnification,y:clip.y,h:clip.h});
 }
 for(const n of grouped.interfaceNodes){const p=base.positions.get(n.id);if(p)positions.set(n.id,p);}
 return {...base,positions,bands,groupCells,dotRadii,field:{...active,panX,panY},reading:{clip,activeIds,unmoved,panX,panY,magnification}};
}
export const inStepReading=(reading,p,pad=0)=>!!reading&&!!p&&p.x>=reading.clip.x+pad&&p.x<=reading.clip.x+reading.clip.w-pad&&p.y>=reading.clip.y+pad&&p.y<=reading.clip.y+reading.clip.h-pad;
export function panStepReading(grouped,frame,field,delta){
 const geometry=layoutStepGroups(grouped,frame,field);
 if(!geometry.reading)return geometry.field;
 const next={...geometry.field,panX:geometry.reading.panX+(delta.x??0),panY:geometry.reading.panY+(delta.y??0)};
 return layoutStepGroups(grouped,frame,next).field;
}
export function zoomStepReading(grouped,frame,initial,stage,factor,anchorId=null,target=null){
 const next=changeStepField(initial,stage,factor);
 if(!next||next.scale<=STEP_FIELD_EXPAND_MAX||!anchorId||!target)return next;
 const scene=layoutStepGroups(grouped,frame,next),point=scene.positions.get(anchorId);
 if(!scene.reading||!point||!scene.reading.activeIds.has(anchorId))return scene.field;
 return panStepReading(grouped,frame,scene.field,{x:target.x-point.x,y:target.y-point.y});
}
