// A focus points to the authored step, not a text label or collection alias.
export function pickBaseZoomTarget(point,candidates,{direct=null,selected=null,radius=32}={}){
 if(direct&&candidates.some(n=>n.id===direct))return direct;
 if(point){
   const sorted=candidates.map(n=>({id:n.id,d:Math.hypot(n.x-point.x,n.y-point.y)})).filter(n=>n.d<=radius).sort((a,b)=>a.d-b.d);
   if(sorted.length&&(!sorted[1]||sorted[1].d-sorted[0].d>=5))return sorted[0].id;
   if(sorted.some(n=>n.id===selected))return selected;
   return null;
 }
 return selected&&candidates.some(n=>n.id===selected)?selected:null;
}
export function authoredRelated(network,id,max=3){
 const nodes=new Map(network.nodes.map(n=>[n.id,n])), result=[],seen=new Set();
 const edges=network.edges.filter(e=>e.kind==='relation'&&(e.a===id||e.b===id))
   .sort((a,b)=>Number(b.b===id)-Number(a.b===id));
 for(const e of edges){
   const other=e.a===id?e.b:e.a, n=nodes.get(other);
   if(!n?.position||seen.has(other))continue;
   seen.add(other);result.push(n);
   if(result.length===max)break;
 }
 return result;
}
export const focusNames={
 'unterwegs-transfer':['Transfer: Nachricht zu Zug und Hotel','综合运用：写火车和酒店消息'],
 'zug-gleiswechsel-hoeren':['Gleiswechsel hören','听懂站台变更']
};
