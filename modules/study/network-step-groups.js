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
 return {groups,byGroup,memberGroup,interfaceNodes,unassigned,exact,navigational,bundles:[...bundles.values()]};
}

/** Field-local overview. All canonical points are seated in deterministic
 * cells, and the five bands retain their order at every zoom. Expanding one
 * band redistributes available space, not the global graph camera. */
function layoutCompactStepGroups(grouped,frame,field=null){
 const {width,height}=frame,positions=new Map(),bands=[],groupCells=new Map(),dotRadii=new Map();
 const active=normalizeStepField(field),strength=active?(1-1/active.scale)/(1-1/STEP_FIELD_EXPAND_MAX):0;
 const top=36,margin=6,gap=7,side=9,usable=Math.max(1,width-side*2);
 const rowsByStage=Array.from({length:5},(_,i)=>grouped.groups.filter(g=>g.stage===i+1));
 // In the compact view grid cells retain a reserved bilingual caption, a
 // large group point, and one or more rows of canonical dots below it.
 const records=rowsByStage.map(groups=>groups.map((g,i)=>{
   const cellWidth=usable/Math.max(1,groups.length),x=side+cellWidth*(i+.5);
   const cols=Math.max(1,Math.min(g.rows.length,Math.ceil(Math.sqrt(g.rows.length*1.65)),
     Math.max(1,Math.floor((cellWidth-12)/16))));
   return {g,x,cellWidth,cols,rows:Math.ceil(g.rows.length/cols)};
 }));
 const minima=records.map(rows=>Math.max(88,...rows.map(r=>88+Math.max(0,r.rows-1)*10)));
 const extent=Math.max(1,height-top-margin-gap*4),totalMin=minima.reduce((a,b)=>a+b,0);
 const spare=Math.max(0,extent-totalMin),compress=Math.min(1,extent/totalMin);
 let y=top;
 for(let i=0;i<5;i++){
   const selected=active?.stage===i+1;
   const extra=spare*((1-strength)/5+(selected?strength:0));
   const h=minima[i]*compress+extra;
   const band={stage:i+1,minY:y,maxY:y+h,headingEndY:y+19*compress};
   bands.push(band);
   for(const {g,x,cellWidth,cols,rows} of records[i]){
     const a=selected?strength:0;
     const p={x,y:y+66*compress};
     positions.set(g.id,p);dotRadii.set(g.id,10.5*compress);
     groupCells.set(g.id,{x:x-cellWidth/2,w:cellWidth,y:band.minY,h});
     const memberTop=y+84*compress+Math.min(48,Math.max(0,h-minima[i]*compress))*a;
     const maxX=cols>1?Math.max(0,(cellWidth-18)/(cols-1)):0;
     const compactX=Math.min(maxX,10),dx=compactX+(maxX-compactX)*a;
     const compactY=10*compress,availableY=Math.max(0,band.maxY-6*compress-memberTop);
     const maxY=rows>1?availableY/(rows-1):0,dy=rows>1?Math.min(compactY,maxY)+(maxY-Math.min(compactY,maxY))*a:0;
     g.rows.forEach(({node},j)=>{
       const row=Math.floor(j/cols),col=j%cols,count=Math.min(cols,g.rows.length-row*cols);
       positions.set(node.id,{x:x+(col-(count-1)/2)*dx,y:memberTop+row*dy});
       dotRadii.set(node.id,(2.7+1.5*a)*compress);
     });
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
