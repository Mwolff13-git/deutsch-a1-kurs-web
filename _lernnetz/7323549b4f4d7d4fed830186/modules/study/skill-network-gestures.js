const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const midpoint=([a,b])=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const samePoint=(a,b)=>a.x===b.x&&a.y===b.y;
const bounded=(x,y,z)=>({x:clamp(x,-570,570),y:clamp(y,-570,570),z});
const noSpread=()=>1;
const scaleFor=(frame,z,spread)=>Math.min(frame.width/940,frame.height/810)*z*spread(z);
export function panMap(view,frame,from,to,spread=noSpread){
 const scale=scaleFor(frame,view.z,spread);
 return scale>0?bounded(view.x-(to.x-from.x)/scale,view.y-(to.y-from.y)/scale,view.z):view;
}
export function pinchMap(view,frame,before,after,spread=noSpread,maxZoom=4){
 const scale=scaleFor(frame,view.z,spread), d=distance(...before), next=distance(...after);
 if(scale<=0||d<1||next<1)return view;
 const z=clamp(view.z*next/d,.75,maxZoom), nextScale=scaleFor(frame,z,spread);
 const a=midpoint(before),b=midpoint(after),cx=frame.left+frame.width/2,cy=frame.top+frame.height/2;
 return bounded(view.x+(a.x-cx)/scale-(b.x-cx)/nextScale,view.y+(a.y-cy)/scale-(b.y-cy)/nextScale,z);
}
export function mapGesture(spread=noSpread,maxZoom=4){
 const points=new Map();
 let used=false,start=null;
 const firstTwo=()=>[...points.values()].slice(0,2);
 return {
   begin(id,point){
     if(points.has(id))return;
     if(!points.size){used=false;start={id,point};}
     points.set(id,point);
     if(points.size>1)used=true;
   },
   move(id,point,view,frame){
     const old=points.get(id);
     if(!old||samePoint(old,point))return view;
     if(!used&&distance(point,start.point)<=6)return view;
     const before=firstTwo();
     points.set(id,point);used=true;
     return points.size>1?pinchMap(view,frame,before,firstTwo(),spread,maxZoom):panMap(view,frame,old,point,spread);
   },
   end(id,point,{cancel=false}={}){
     if(!points.has(id))return null;
     const tap=!cancel&&!used&&start.id===id&&distance(point,start.point)<=6;
     used=used||cancel||!tap;
     points.delete(id);
     return {tap,remaining:points.size};
   },
   has:id=>points.has(id)
 };
}
export function nearbyMapNodes(point,candidates,{radius=21,gap=8}={}){
 const sorted=candidates.map(n=>({...n,distance:distance(point,n)}))
   .filter(n=>n.distance<=radius).sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
 if(sorted.length<2)return sorted;
 return sorted.filter(n=>n.distance<=sorted[0].distance+gap);
}
