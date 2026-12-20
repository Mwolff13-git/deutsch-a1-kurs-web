// Accessible HTML nodes with SVG edges measured against their actual dots.
// Wrapped German/Chinese labels never drive the endpoint of a connection.
export function branchSegments(origin, points) {
 const columns=new Map();
 for(const point of points){
   const rail=point.x-13, key=Math.round(rail);
   if(!columns.has(key))columns.set(key, {rail,points:[]});
   columns.get(key).points.push(point);
 }
 const junction=Math.max(origin.y+14,origin.bottom??0)+4, segments=[];
 if(points.length)segments.push([origin.x,origin.y,origin.x,junction]);
 for(const {rail,points} of columns.values()){
   segments.push([origin.x,junction,rail,junction]);
   segments.push([rail,junction,rail,Math.max(...points.map(p=>p.y))]);
   for(const {x,y} of points)segments.push([rail,y,x,y]);
 }
 return segments;
}
const ns='http://www.w3.org/2000/svg';
export function mountBranchEdges(surface, hub, points) {
 const svg=document.createElementNS(ns,'svg');
 svg.classList.add('zoom-branch-edges');
 svg.setAttribute('aria-hidden','true');
 svg.setAttribute('focusable','false');
 surface.prepend(svg);
 const paint=()=>{
   const box=surface.getBoundingClientRect();
   if(!box.width||!box.height)return;
   svg.setAttribute('viewBox',`0 0 ${box.width} ${box.height}`);
   const pos=dot=>{const r=dot.getBoundingClientRect();return {x:r.left+r.width/2-box.left,y:r.top+r.height/2-box.top};};
   const path=document.createElementNS(ns,'path');
   path.setAttribute('d',branchSegments({...pos(hub),bottom:hub.parentElement.getBoundingClientRect().bottom-box.top},points.map(pos)).map(([a,b,c,d])=>`M${a} ${b}L${c} ${d}`).join(' '));
   svg.replaceChildren(path);
 };
 const observer=typeof ResizeObserver==='function'?new ResizeObserver(paint):null;
 observer?.observe(surface);
 paint();
 return ()=>observer?.disconnect();
}
