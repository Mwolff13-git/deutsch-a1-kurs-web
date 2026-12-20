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
export const zoomLabelThreshold=1.27; // Shows names after pressing "+" once from 1×.
const localNames={
 'organisation-transfer-arztzeit':['Uhrzeit beim Arzt','看医生的时间'],
 'menschen-transfer-geburtstag':['Zum Geburtstag','参加生日聚会'],
 'einkaufen-transfer-abholen':['Bestellung abholen','领取订单'],
 'zug-gleiswechsel-beispiel':['Gleiswechsel','站台变更'],
 'organisation-viertelstunde-lesen':['Viertelstunde lesen','读懂一刻钟']
};
const formatNode=(n,focused)=>{
 if(n.kind==='hub')return hubGraphTitle(n);
 if(localNames[n.id])return localNames[n.id];
 const source=n.displayTitle??n.title;
 // The curriculum ID is a short, topic-specific label when a full prompt
 // starts with the same instruction as several other nearby prompts.
 const topic=n.position?n.id.replace(new RegExp('^'+n.group+'-'),'').replace(/^[a-z]+-transfer-/,'').replace(/-/g,' '):'';
 const de=source[0]?.length>23&&topic?topic:source[0];
 const title=shortGraphText([de,source[1]],focused?21:20,focused?11:10);
 return title;
};
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const sep=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function leader(n,rect){
 const endX=clamp(n.x,rect.left+3,rect.right-3),endY=clamp(n.y,rect.top+3,rect.bottom-3);
 const d=Math.hypot(endX-n.x,endY-n.y);
 if(d<34)return null;
 return {x1:n.x+(endX-n.x)*10/d,y1:n.y+(endY-n.y)*10/d,x2:endX,y2:endY};
}
const isStep=n=>n.kind==='step'||n.kind==='pilot';
function rank(n,picked,expanded){
 if(n.id===picked&&isStep(n))return 0;
 if(isStep(n))return expanded?1:4;
 return n.kind==='hub'?2:5;
}
function placement(n,width,s,bounds){
 const candidates=[];
 for(const [ox,oy] of [[0,-30],[0,34],[1,0],[-1,0],[1,-30],[-1,-30],[1,34],[-1,34],[0,-55],[0,59],
    [1,-57],[-1,-57],[1,60],[-1,60],[0,-85],[0,90],[2,-30],[-2,-30],[2,34],[-2,34]]){
   let x=n.x+ox*(width/2+16*s),y=n.y+oy*s;
   x=clamp(x,bounds.left+width/2+3,bounds.right-width/2-3);
   y=clamp(y,bounds.top+15*s+3,bounds.bottom-21*s-3);
   candidates.push({x,y});
 }
 return candidates;
}
export function placeGraphLabels(nodes,{picked,focused,view,labelScale=1}){
 const bounds={left:view.x-470/view.z,right:view.x+470/view.z,top:view.y-405/view.z,bottom:view.y+405/view.z};
 const expanded=focused||view.z>=zoomLabelThreshold;
 const visible=nodes.filter(n=>n.x>=bounds.left&&n.x<=bounds.right&&n.y>=bounds.top&&n.y<=bounds.bottom);
 const candidates=visible.filter(n=>n.kind==='hub'||expanded&&isStep(n))
   .sort((a,b)=>rank(a,picked,expanded)-rank(b,picked,expanded)||sep(a,view)-sep(b,view)||a.id.localeCompare(b.id));
 const obstacles=expanded?visible:candidates;
 const placed=[], results=[];
 const s=labelScale;
 for(const [index,n] of candidates.entries()){
   const label=formatNode(n,focused);
   const width=(Math.max(Array.from(label[0]).length*7.7,Array.from(label[1]).length*12.3)+8)*s;
   if(width+8>bounds.right-bounds.left)continue;
   const spots=placement(n,width,s,bounds);
   // For the three most relevant small nodes, use additional view-relative
   // alternatives. Nearby context is more valuable than fitting every name.
   const priority=expanded&&n.position&&(n.id===picked||index<3);
   if(priority){
     for(let iy=1;iy<=5;iy++)for(let ix=1;ix<=3;ix++){
       spots.push({x: bounds.left+width/2+3+(bounds.right-bounds.left-width-6)*ix/4,
         y: bounds.top+18*s+(bounds.bottom-bounds.top-40*s)*iy/6});
     }
   }
   const measured=[];
   for(const spot of spots){
     const {x,y}=spot;
     const rect={left:x-width/2-2,right:x+width/2+2,top:y-15*s,bottom:y+(label[1]?20:5)*s};
     if(rect.left<bounds.left||rect.right>bounds.right||rect.top<bounds.top||rect.bottom>bounds.bottom)continue;
     if(placed.some(p=>overlaps(rect,p)))continue;
     const hits=obstacles.reduce((count,other)=>count+(overlaps(rect,{left:other.x-11,right:other.x+11,top:other.y-11,bottom:other.y+11})?1:0),0);
     if(hits&&!priority)continue;
     measured.push({spot,rect,hits});
   }
   const selected=measured.sort((a,b)=>a.hits-b.hits||sep(a.spot,n)-sep(b.spot,n))[0];
   if(selected){placed.push(selected.rect);results.push({id:n.id,label,...selected.spot,leader:expanded?leader(n,selected.rect):null});}
 }
 return results;
}
