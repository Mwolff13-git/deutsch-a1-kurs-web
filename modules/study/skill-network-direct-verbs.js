export const verbZoomStart=3.35;
export const verbZoomMax=7;

export function verbAssignment(index,assignments){
 const bySkill=new Map(),byVerb=new Map();
 for(const [skill,ids] of Object.entries(assignments)){
   const cards=ids.map(id=>index.byId.get('verb:'+id));
   if(!cards.length||cards.length>6||cards.some(x=>!x))throw Error('Invalid direct verb assignment');
   for(const card of cards){
     if(byVerb.has(card.id))throw Error('Duplicate direct verb assignment');
     byVerb.set(card.id,skill);
   }
   bySkill.set(skill,cards);
 }
 if(byVerb.size!==index.items.filter(x=>x.kind==='verb').length)throw Error('Incomplete direct verb assignment');
 return {bySkill,byVerb};
}

export function verbFan(anchor,width,height,count){
 if(!count||width<100||height<100||anchor.x<0||anchor.x>width||anchor.y<0||anchor.y>height)return [];
 const rows=Math.ceil(count/2),direction=height-anchor.y>=anchor.y?1:-1;
 const candidates=[54,106,158,-54,-106,-158].map(y=>Math.round(anchor.y+y*direction)).filter(y=>y>=20&&y+31<=height);
 const heights=candidates.length>=rows?candidates:[28,80,132].map(y=>Math.min(height-26,y));
 const center=Math.max(width*.32,Math.min(width*.68,anchor.x));
 const separation=Math.max(86,Math.min(166,width*.4));
 return Array.from({length:count},(_,i)=>{
   const x=Math.round(center+(i%2?1:-1)*separation/2-18);
   return {x,y:heights[Math.floor(i/2)],labelWidth:Math.max(52,Math.min(separation-30,width-x-20))};
 });
}

const NS='http://www.w3.org/2000/svg';
export function mountDirectVerbs(svg,base){
 function append(parent,tag,attrs={},text){
   const el=document.createElementNS(NS,tag);
   for(const [key,val] of Object.entries(attrs))el.setAttribute(key,val);
   if(text)el.textContent=text;parent.append(el);return el;
 }
 const layer=append(base,'g',{class:'direct-verb-layer'});
 const measurer=document.createElement('canvas').getContext('2d');
 function fit(text,width,font){
   if(measurer)measurer.font=font;
   const measure=s=>measurer?.measureText(s).width??Array.from(s).length*7;
   if(measure(text)<=width)return text;
   const chars=Array.from(text);
   while(chars.length>1&&measure(chars.join('')+'…')>width)chars.pop();
   return chars.join('')+'…';
 }
 let current=null,items=[];
 function clear(){if(current){layer.replaceChildren();layer.removeAttribute('data-verb-parent');current=null;items=[];}}
 function show(id,point,cards,highlight){
   const matrix=base.getScreenCTM(),box=svg.getBoundingClientRect();
   if(!matrix||!matrix.a||!matrix.d){clear();return 0;}
   const parent={x:matrix.a*point.x+matrix.e-box.left,y:matrix.d*point.y+matrix.f-box.top};
   const layout=verbFan(parent,box.width,box.height,cards.length);
   if(!layout.length){clear();return 0;}
   if(current!==id){
     layer.replaceChildren();layer.dataset.verbParent=id;current=id;
     const lines=append(layer,'g',{'aria-hidden':true});
     const nodes=append(layer,'g');
     items=cards.map(card=>{
       const a=append(nodes,'a',{href:card.href,tabindex:0,'data-direct-verb':card.id,'data-verb-kind':'fixed','aria-label':[...card.title,'Fest zugeordnet','固定关联'].join(' · '),class:'direct-verb-node graph-verb'});
       append(a,'title',{},card.title.join(' · '));
       const line=append(lines,'line',{class:'direct-verb-link graph-verb-edge','data-verb-edge':'fixed'});
       const group=append(a,'g');
       const hit=append(group,'rect',{x:-13,y:-13,height:44,rx:5,class:'direct-verb-hit graph-verb-hit'});
       append(group,'circle',{r:6,class:'direct-verb-dot graph-verb-dot'});
       const de=append(group,'text',{x:12,y:4,lang:'de',class:'direct-verb-de graph-verb-label'});
       const zh=append(group,'text',{x:12,y:20,lang:'zh-Hans',class:'direct-verb-zh graph-verb-label graph-verb-zh'});
       return {a,line,group,hit,de,zh,card};
     });
   }
   items.forEach(({a,line,group,hit,de,zh,card},i)=>{
     const p=layout[i], x=(p.x+box.left-matrix.e)/matrix.a,y=(p.y+box.top-matrix.f)/matrix.d;
     for(const [key,val] of Object.entries({x1:point.x,y1:point.y,x2:x,y2:y}))line.setAttribute(key,val);
     group.setAttribute('transform',`translate(${x} ${y}) scale(${1/matrix.a} ${1/matrix.d})`);
     hit.setAttribute('width',p.labelWidth+27);
     de.textContent=fit(card.title[0],p.labelWidth,'700 14px system-ui');
     zh.textContent=fit(card.title[1],p.labelWidth,'550 12px system-ui');
     a.classList.toggle('direct-verb-found',card.id===highlight);
   });
   return items.length;
 }
 return {show,clear,focus:id=>items.find(x=>x.card.id===id)?.a.focus({preventScroll:true})};
}
