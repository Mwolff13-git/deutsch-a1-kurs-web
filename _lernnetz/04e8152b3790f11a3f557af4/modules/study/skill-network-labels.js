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
const sep=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const isStep=n=>n.kind==='step'||n.kind==='pilot';
function rank(n,picked,expanded){
 if(n.id===picked&&isStep(n))return 0;
 if(isStep(n))return expanded?1:4;
 return n.kind==='hub'?2:5;
}
export const mapDotRadius=n=>n.kind==='root'?19:n.kind==='hub'?13:n.kind==='pilot'?8:5.8;
const estimate=(label)=>Math.max(Array.from(label[0]).length*8.1,Array.from(label[1]??'').length*12.8);
export function focusLabelLines(label,max,measure){
 return label.flatMap((text,i)=>{
   const zh=i===1, width=t=>measure(zh?['',t]:[t,'']);
   if(!text)return [];
   if(width(text)<=max)return [{text,zh}];
   const chars=Array.from(text);
   let cut=chars.length;
   while(cut>0&&width(chars.slice(0,cut).join(''))>max)cut--;
   if(!cut)return [];
   const first=chars.slice(0,cut).join('').trimEnd();
   const space=first.lastIndexOf(' ');
   if(!zh&&space>cut*.55&&chars[cut]!==' '&&chars[cut-1]!==' ')cut=space;
   const head=chars.slice(0,cut).join('').trimEnd();
   const rest=chars.slice(cut).join('').trimStart();
   let tail=Array.from(rest);
   if(width(rest)>max){
     while(tail.length&&width(tail.join('')+'…')>max)tail.pop();
     tail.push('…');
   }
   return [{text:head,zh},{text:tail.join(''),zh}].filter(line=>line.text);
 });
}
export function placeGraphLabels(nodes,{picked,focused,view,labelScale=1,measure=estimate,radius=mapDotRadius}){
 const bounds={left:view.x-470/view.z,right:view.x+470/view.z,top:view.y-405/view.z,bottom:view.y+405/view.z};
 const expanded=focused||view.z>=zoomLabelThreshold;
 const visible=nodes.filter(n=>n.x>=bounds.left&&n.x<=bounds.right&&n.y>=bounds.top&&n.y<=bounds.bottom);
 const candidates=visible.filter(n=>n.kind==='hub'||expanded&&isStep(n))
   .sort((a,b)=>rank(a,picked,expanded)-rank(b,picked,expanded)||sep(a,view)-sep(b,view)||a.id.localeCompare(b.id));
 const obstacles=expanded?visible:visible.filter(n=>!isStep(n));
 const placed=[],results=[],s=labelScale;
 for(const n of candidates){
   const label=formatNode(n,focused);
   const gap=radius(n)+4*s;
   const selected=focused&&n.id===picked;
   const room=[bounds.right-n.x-gap,n.x-gap-bounds.left];
   // Reserve enough room next to the selected dot on a narrow screen:
   // split the title instead of dropping the label at the map edge.
   const choices=selected?(room[0]>=room[1]?[true,false]:[false,true])
     :(n.x+gap+(measure(label)+8)*s<=bounds.right?(focused?[true,false]:[true]):[false]);
   for(const right of choices){
     const maxWidth=room[right?0:1]/s-8;
     if(maxWidth<=0)continue;
     const lines=selected?focusLabelLines(label,maxWidth,measure):label.map((text,i)=>({text,zh:i===1})).filter(l=>l.text);
     const width=(Math.max(...lines.map(({text,zh})=>measure(zh?['',text]:[text,''])))+8)*s;
     if(!lines.length||!(width>0)||width>(maxWidth+8)*s)continue;
     const y=n.y+(6-(lines.length-1)*7.5)*s;
     const left=right?n.x+gap:n.x-gap-width;
     const rect={left,right:left+width,top:y-15*s,bottom:y+(15*(lines.length-1)+5)*s};
     if(rect.left<bounds.left||rect.right>bounds.right||rect.top<bounds.top||rect.bottom>bounds.bottom)continue;
     if(placed.some(p=>overlaps(rect,p)))continue;
     if(obstacles.some(other=>{
       if(other.id===n.id)return false;
       const r=radius(other)+3;
       return overlaps(rect,{left:other.x-r,right:other.x+r,top:other.y-r,bottom:other.y+r});
     }))continue;
     placed.push(rect);
     results.push({id:n.id,label,lines,x:right?rect.left+4*s:rect.right-4*s,y,align:right?'start':'end',width:width/s});
     break;
   }
 }
 return results;
}
