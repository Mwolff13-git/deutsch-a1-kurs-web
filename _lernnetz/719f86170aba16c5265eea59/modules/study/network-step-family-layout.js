import {trackDirection} from './network-step-tracks.js';

// Collapse strongly connected components and rank only confirmed, explicitly
// directed sequence arcs. Other links do not constrain a learning position.
export function sequenceLayers(nodes,edges){
 const ids=nodes.map(n=>n.id), known=new Set(ids), outgoing=new Map(ids.map(id=>[id,new Set()]));
 for(const e of edges??[]){
   const d=trackDirection(e);
   if(d&&known.has(e.a)&&known.has(e.b))outgoing.get(d==='end'?e.a:e.b).add(d==='end'?e.b:e.a);
 }
 const reach=new Map(ids.map(id=>{
   const seen=new Set([id]),pending=[id];
   while(pending.length)for(const next of outgoing.get(pending.pop()))if(!seen.has(next)){seen.add(next);pending.push(next);}
   return [id,seen];
 }));
 const owner=new Map(),parts=[];
 for(const id of ids){
   if(owner.has(id))continue;
   const members=ids.filter(v=>reach.get(id).has(v)&&reach.get(v).has(id));
   const i=parts.length;parts.push(members);members.forEach(v=>owner.set(v,i));
 }
 const arcs=parts.map(()=>new Set()),indegree=parts.map(()=>0),rank=parts.map(()=>0);
 for(const [a,targets] of outgoing)for(const b of targets){
   const x=owner.get(a),y=owner.get(b);
   if(x!==y&&!arcs[x].has(y)){arcs[x].add(y);indegree[y]++;}
 }
 const ready=indegree.flatMap((n,i)=>n===0?[i]:[]);
 while(ready.length){
   const x=ready.shift();
   for(const y of arcs[x]){
     rank[y]=Math.max(rank[y],rank[x]+1);
     if(--indegree[y]===0)ready.push(y);
   }
 }
 const bands=[];
 for(const n of nodes){const r=rank[owner.get(n.id)];(bands[r]??=[]).push(n);}
 return bands;
}

// Measured, stable row spacing and vertical ranks. Keep all nodes in a
// panned map at extremely short viewports; do not scale down bilingual text.
export function familyTargetGrid(rows,anchor,frame,measure,edges,{hit=22}={}){
 if(!rows?.length||!anchor?.id||frame.width<110||frame.height<100)return null;
 const {width,height}=frame, margin=8,gap=8,head=30;
 const layers=sequenceLayers(rows,edges);
 for(let cols=Math.min(rows.length,width>=485?3:2);cols>=1;cols--){
   const cellW=(width-2*margin-(cols-1)*gap)/cols;
   if(cellW<2*hit+gap)continue;
   const metrics=new Map(rows.map(n=>[n.id,measure(n,cellW-gap)]));
   if([...metrics.values()].some(m=>!m||!Number.isFinite(m.w)||m.w>cellW-gap||m.h<=0))continue;
   const positions=new Map([[anchor.id,{x:width/2,y:14}]]),labels=new Map();
   let y=head;
   for(const layer of layers)for(let i=0;i<layer.length;i+=cols){
     const slice=layer.slice(i,i+cols);
     const h=Math.max(2*hit,Math.max(...slice.map(n=>metrics.get(n.id).h))+12+hit)+gap;
     const offset=(width-slice.length*cellW-(slice.length-1)*gap)/2;
     slice.forEach((n,i)=>{
       positions.set(n.id,{x:offset+i*(cellW+gap)+cellW/2,y:y+h-gap-hit});
       labels.set(n.id,metrics.get(n.id));
     });
     y+=h;
   }
   // The existing accessible section list is the fallback for very short
   // scenes; graph positions are still directionally truthful and pannable.
   const contentH=Math.max(height,y+margin);
   if(contentH>height&&cols>1)continue;
   return {positions,labels,columns:cols,scrollable:contentH>height,camera:{x:width/2,y:height/2,z:1},
     bounds:{minX:0,minY:0,maxX:width,maxY:contentH}};
 }
 return null;
}
