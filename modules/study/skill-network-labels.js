const shortHubs={
 grundlagen:['Grundlagen','共同基础'],menschen:['Alltag','日常生活'],einkaufen:['Einkaufen','购物饮食'],
 unterwegs:['Unterwegs','出行旅行'],organisation:['Termine','事务与预约'],zug:['Zugpilot','火车试学']
};
const truncate=(s,max)=>{
 const letters=Array.from(s);
 return letters.length>max?letters.slice(0,max-1).join('').trimEnd()+'…':s;
};
export const shortGraphText=(title,de=19,zh=10)=>[truncate(title[0]??'',de),truncate(title[1]??'',zh)];
export const hubGraphTitle=n=>shortHubs[n.id]??shortGraphText(n.title);
const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
// Place the selected label first. When no padding-safe spot exists, the SVG dot
// and full accessible label remain available, as does the separate detail card.
export function placeGraphLabels(nodes,{picked,focused,view,labelScale=1}){
 const bounds={left:view.x-470/view.z,right:view.x+470/view.z,top:view.y-405/view.z,bottom:view.y+405/view.z};
 const candidates=focused?[...nodes].sort((a,b)=>Number(b.id===picked)-Number(a.id===picked)):nodes.filter(n=>n.kind==='hub');
 const placed=[], results=[];
 const obstacles=focused?nodes:candidates;
 for(const n of candidates){
   const label=focused?shortGraphText(n.displayTitle??n.title):hubGraphTitle(n);
   const width=(Math.max(Array.from(label[0]).length*8,Array.from(label[1]).length*13)+8)*labelScale;
   for(const [dy,dx] of [[-29,0],[31,0],[-29,22],[31,-22],[-48,0],[51,0],[-57,31],[60,-31],[-65,-40],[70,40]]){
     const x=n.x+dx*labelScale,y=n.y+dy*labelScale;
     const rect={left:x-width/2,right:x+width/2,top:y-13*labelScale,bottom:y+(label[1]?17:3)*labelScale};
     if(rect.left<bounds.left||rect.right>bounds.right||rect.top<bounds.top||rect.bottom>bounds.bottom)continue;
     if(placed.some(p=>overlaps(rect,p))||obstacles.some(other=>other.id!==n.id&&overlaps(rect,{left:other.x-13,right:other.x+13,top:other.y-13,bottom:other.y+13})))continue;
     placed.push(rect);results.push({id:n.id,label,x,y});break;
   }
 }
 return results;
}
