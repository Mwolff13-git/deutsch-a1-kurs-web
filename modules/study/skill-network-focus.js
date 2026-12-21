// A focus view shows only real, direct learning links. Membership is navigation,
// not a prerequisite; an incoming transfer is an opportunity to recall.
export function focusLinks(edges,id){
 const result={before:[],after:[],reuseBefore:[],reuseAfter:[]};
 for(const e of edges){
  if(e.a!==id&&e.b!==id)continue;
  const forward=e.a===id, other=forward?e.b:e.a;
  if(e.kind==='sequence')result[forward?'after':'before'].push(other);
  if(e.kind==='relation')result[forward?'reuseAfter':'reuseBefore'].push(other);
 }
 return result;
}
export function focusView(node,peers){
 let dx=0,dy=0;
 for(const n of peers){dx=Math.max(dx,Math.abs(n.x-node.x));dy=Math.max(dy,Math.abs(n.y-node.y));}
 return {x:node.x,y:node.y,z:Math.min(2.85,470/(dx+42),405/(dy+42))};
}
