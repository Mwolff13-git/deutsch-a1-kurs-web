// Course details are a layer in the original SVG, not a replacement view.
const NS='http://www.w3.org/2000/svg';
const colours=['#86efd3','#8cbdff','#ffc179','#c6abff'];
function svg(parent,tag,attrs={},text){
 const el=document.createElementNS(NS,tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
 if(text!=null)el.textContent=text;
 parent.append(el);return el;
}
export function fanPositions(width,height,count){
 const inset=Math.min(35,width*.085), column=Math.floor((width-2*inset)/2);
 return {root:{x:Math.round(width*.24),y:29,w:Math.max(1,width*.74-12)},children:Array.from({length:count},(_,i)=>({
   x:inset+(i%2)*column+(i%4<2?0:7),y:82+Math.floor(i/2)*Math.max(62,Math.round(height*.18))+(i%2)*6,w:column-18
 }))};
}
export function anchoredRoot(root,anchor,width){
 if(!anchor)return root;
 const right=width-anchor.x-32,left=anchor.x-28;
 const labelLeft=right<Math.min(160,width*.45)&&left>right;
 return {x:anchor.x,y:anchor.y,w:Math.max(32,labelLeft?left:right),labelLeft};
}
export function centerOffset(viewport,dot) {
 return {
   x:viewport.left+viewport.width/2-(dot.left+dot.width/2),
   y:viewport.top+viewport.height/2-(dot.top+dot.height/2)
 };
}
export function visibleOffset(view,node,pad=8){
 const axis=(start,extent,from,length)=>{
   const lo=start+pad,hi=start+extent-pad;
   if(length>hi-lo)return (lo+hi)/2-(from+length/2);
   return from<lo?lo-from:from+length>hi?hi-from-length:0;
 };
 return {x:axis(view.left,view.width,node.left,node.width),y:axis(view.top,view.height,node.top,node.height)};
}
export function canTap(pointer,priorTravel){
 return pointer&&!priorTravel&&Math.hypot(pointer.x-pointer.originX,pointer.y-pointer.originY)<7;
}
export function mountInMap(graph,base,{choose,back,openEntry,zoomAt}){
 const camera=svg(graph,'g',{class:'course-map-camera'}), layer=svg(camera,'g',{class:'course-map-layer'});
 const hints=svg(camera,'text',{class:'course-map-hint',x:18,y:32});
 const pointers=new Map(), priorTabs=new Map(), infos=new Map();
 let namePanel=null,nameTrigger=null,nameId=null;
 function closeName(restore=false){
   const trigger=nameTrigger;
   trigger?.setAttribute('aria-expanded','false');
   trigger?.removeAttribute('aria-controls');
   namePanel?.remove();namePanel=null;nameTrigger=null;nameId=null;
   if(restore&&trigger?.isConnected)trigger.focus({preventScroll:true});
 }
 function positionName(){
   if(!namePanel||!nameTrigger)return;
   const parent=graph.parentElement, outer=parent.getBoundingClientRect(), map=graph.getBoundingClientRect(), mark=nameTrigger.getBoundingClientRect();
   const gap=8,width=Math.max(1,Math.min(328,map.width-2*gap));
   namePanel.style.width=width+'px';
   namePanel.style.maxHeight=Math.max(1,map.height-2*gap)+'px';
   const height=namePanel.offsetHeight,x=mark.left+mark.width/2;
   const left=Math.max(map.left+gap,Math.min(x-width/2,map.right-width-gap));
   const bottom=mark.bottom+gap, above=mark.top-gap-height;
   const top=Math.max(map.top+gap,Math.min(bottom+height<=map.bottom-gap?bottom:above,map.bottom-height-gap));
   namePanel.style.left=left-outer.left-parent.clientLeft+'px';
   namePanel.style.top=top-outer.top-parent.clientTop+'px';
 }
 function openName(id,{focus=true}={}){
   const info=infos.get(id);
   if(!active||!info)return;
   if(id===nameId){closeName(true);return;}
   closeName();
   nameId=id;nameTrigger=info.trigger;
   nameTrigger.setAttribute('aria-expanded','true');
   nameTrigger.setAttribute('aria-controls','course-map-full-name');
   namePanel=document.createElement('div');
   namePanel.id='course-map-full-name';namePanel.className='course-map-name-panel';
   namePanel.setAttribute('role','group');namePanel.setAttribute('aria-labelledby','course-map-full-name-text');
   const title=document.createElement('p');title.id='course-map-full-name-text';
   for(const [lang,copy] of [['de',info.title[0]],['zh-Hans',info.title[1]]]){
     if(!copy)continue;
     const text=document.createElement('span');text.lang=lang;text.textContent=copy;title.append(text);
   }
   const close=document.createElement('button');close.type='button';close.textContent='Schließen · ';
   const zh=document.createElement('span');zh.lang='zh-Hans';zh.textContent='关闭';close.append(zh);
   close.addEventListener('click',()=>closeName(true));
   namePanel.addEventListener('keydown',e=>{
     if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeName(true);}
   });
   namePanel.append(title,close);graph.parentElement.append(namePanel);positionName();
   if(focus)close.focus({preventScroll:true});
 }

 let item,children=[],active=false,dx=0,dy=0,distance=0,pinchOrigin=null,skip=false,block=0,rootAnchor=null,marked=null,currentPath='';
 const poses=new Map();
 const ctx=document.createElement('canvas').getContext('2d');
 function wrap(text,width,lang){
   let formatted=[],line='';
   if(ctx)ctx.font=lang==='de'?'650 14px system-ui':'500 13px system-ui';
   const isZh=lang==='zh-Hans';
   const units=isZh?Array.from(text):text.split(/\s+/),join=isZh?'':' ';
   const max=Math.max(32,width);
   const size=s=>ctx?.measureText(s).width??Array.from(s).length*8;
   for(const token of units){
     if(line&&size(line+join+token)>max){formatted.push(line);line='';}
     line+=(line?join:'')+token;
   }
   if(line)formatted.push(line);
   let clipped=formatted.length>2;
   if(clipped)formatted=[formatted[0],formatted[1]+'…'];
   const lines=formatted.map(s=>{
     if(size(s)<=max+2)return s;
     clipped=true;
     const chars=Array.from(s.replace(/…$/u,''));
     while(chars.length>1&&size(chars.join('')+'…')>max+2)chars.pop();
     return chars.join('')+'…';
   });
   return {lines,clipped};
 }
 function node(data,p,index,hub=false){
   const tag=data.href?'a':'g';
   const g=svg(layer,tag,{tabindex:0,role:data.href?'link':'button','data-map-course-node':data.id,'aria-label':[...data.title,...(data.reason??[])].join(' · ')+(hub&&!data.href?' · Zurück · 返回':''),transform:`translate(${p.x} ${p.y})`});
   if(data.relation)g.dataset.courseRelation='related';
   if(!hub&&(data.relation||data.verbRelation)&&(!data.href||['verb','grammar'].includes(data.kind)))g.dataset.referenceZoom=data.id;
   const verb=data.kind==='verb'||data.type==='verb';
   if(verb){g.classList.add('graph-verb');g.dataset.verbKind=data.relation?'reference':'fixed';}
   if(data.type==='entry')g.dataset.catalogueLeaf='';
   if(data.id===marked)g.classList.add('course-map-found');
   if(data.href)g.setAttribute('href',data.href);else g.dataset.mapCourseChild=hub?'':data.id;
   let de=wrap(data.title[0],p.w,'de'),chinese=wrap(data.title[1]??'',p.w,'zh-Hans');
   const hasMore=de.clipped||chinese.clipped, width=hasMore?Math.max(32,p.w-56):p.w;
   if(hasMore){de=wrap(data.title[0],width,'de');chinese=wrap(data.title[1]??'',width,'zh-Hans');}
   const lines=de.lines,zh=chinese.lines, height=Math.max(44,22+16*(lines.length+zh.length-1));
   const label={x:p.labelLeft?-13:13,...(p.labelLeft?{'text-anchor':'end'}:{})};
   // The title action has its own hit area outside the primary node/label.
   const sign=p.labelLeft?-1:1;
   const boundary=width+13;
   svg(g,'rect',{x:p.labelLeft?-boundary:-13,y:-18,width:boundary+13,height,rx:5,class:'course-map-hit'+(verb?' graph-verb-hit':'')});
   svg(g,'circle',{r:hub?9:6,fill:hub?'#a7dbff':colours[index%4],class:'course-map-dot'+(verb?' graph-verb-dot':'')});
   lines.forEach((l,i)=>svg(g,'text',{...label,y:4+i*16,class:'course-map-label'+(verb?' graph-verb-label':''),lang:'de'},l));
   zh.forEach((l,i)=>svg(g,'text',{...label,y:4+(lines.length+i)*16,class:'course-map-label course-map-zh'+(verb?' graph-verb-label graph-verb-zh':''),lang:'zh-Hans'},l));
   const act=e=>{if(e.detail&&Date.now()<block){e.preventDefault();return}
     if(data.href)openEntry();else if(hub)back();else choose(data.id);};
   g.addEventListener('focus',()=>bringIntoView(g));
   g.addEventListener('click',act);
   g.addEventListener('keydown',e=>{
     if(e.key!==' '&&e.key!=='Enter')return;
     if(data.href&&e.key==='Enter'){openEntry();return;}
     e.preventDefault();act(e);
     if(data.href)location.href=data.href;
   });
   if(hasMore){
     const more=svg(layer,'g',{tabindex:0,role:'button','data-map-name-trigger':data.id,
       'aria-label':`Vollständiger Titel: ${data.title[0]} · 完整标题：${data.title[1]??''}`,
       'aria-expanded':'false',transform:`translate(${p.x+sign*(boundary+22)} ${p.y+2})`});
     svg(more,'rect',{x:-22,y:-22,width:44,height:44,rx:6,class:'course-map-name-hit'});
     svg(more,'circle',{r:9,class:'course-map-name-dot','aria-hidden':'true'});
     svg(more,'text',{x:0,y:3,'text-anchor':'middle',class:'course-map-name-icon','aria-hidden':'true'},'…');
     infos.set(data.id,{trigger:more,title:data.title});
     const show=e=>{e.preventDefault();e.stopPropagation();openName(data.id);};
     more.addEventListener('click',show);
     more.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&!e.repeat)show(e);});
     more.addEventListener('focus',()=>bringIntoView(more));
   }
 }
 function bringIntoView(target){
   if(!active||!target.matches(':focus-visible'))return;
   const {x,y}=visibleOffset(graph.getBoundingClientRect(),target.querySelector('rect').getBoundingClientRect());
   if(x||y){dx+=x;dy+=y;remember();cameraGeometry();}
 }
 function cameraGeometry(){
   if(!active)return;
   const m=graph.getScreenCTM(),r=graph.getBoundingClientRect();
   if(!m||!m.a||!m.d)return;
   camera.setAttribute('transform',`translate(${(r.left-m.e)/m.a} ${(r.top-m.f)/m.d}) scale(${1/m.a} ${1/m.d})`);
   layer.setAttribute('transform',`translate(${dx} ${dy})`);
   positionName();
 }
 function paint({preserveFocus=false}={}){
   if(!active||!item)return;
   const focus=preserveFocus&&layer.contains(document.activeElement)
     ?document.activeElement.closest('[data-map-course-node]')?.dataset.mapCourseNode:null;
   const focusTitle=preserveFocus&&document.activeElement?.getAttribute('data-map-name-trigger');
   const panelId=preserveFocus?nameId:null, panelFocused=preserveFocus&&namePanel?.contains(document.activeElement);
   cameraGeometry();
   const r=graph.getBoundingClientRect();
   if(!r.width||!r.height)return;
   const {root:normal,children:positions}=fanPositions(r.width,r.height,children.length);
   const centered=item.type==='verb-focus'||item.centered;
   const root=centered?{x:Math.round(r.width*.45),y:Math.round(r.height*.41),w:Math.round(r.width*.49)}:anchoredRoot(normal,rootAnchor,r.width);
   if(centered)for(const [i,p] of positions.entries())p.y=Math.round(r.height*([.13,.65,.81,.27][Math.floor(i/2)]??.81))+(i%2)*5;
   // Preserve an exact zoom pivot; nudge only the children that would cover it.
   if(!centered&&rootAnchor){
     const width=Math.min(root.w,180)+12;
     const left=root.x-(root.labelLeft?width:12),right=root.x+(root.labelLeft?12:width);
     for(const p of positions)if(Math.abs(p.y-root.y)<62&&p.x<right&&p.x+p.w>left)
       p.y+=root.y-p.y+72;
   }
   // Keep staggered children distinct when the anchored hub overlaps several rows.
   for(const [i,p] of positions.entries())for(const q of positions.slice(0,i))
     if(Math.abs(p.x-q.x)<60&&Math.abs(p.y-q.y)<57)p.y=q.y+62;
   closeName();infos.clear();layer.replaceChildren();hints.textContent='';
   for(const [i,p] of positions.entries()){
     const d=(p.y<root.y?-1:1)*Math.max(16,Math.abs(p.y-root.y)*.57);
     const verb=children[i].kind==='verb'||children[i].type==='verb';
     const linkKind=children[i].verbRelation??(verb?(children[i].relation?'reference':'fixed'):null);
     const verbEdge=linkKind?{'data-verb-edge':linkKind}:{};
     svg(layer,'path',{...verbEdge,class:'course-map-edge'+(children[i].relation?' course-map-related':'')+(linkKind?' graph-verb-edge':''),d:`M ${root.x} ${root.y} C ${root.x} ${root.y+d}, ${p.x} ${p.y-d}, ${p.x} ${p.y}`,'aria-hidden':'true'});
   }
   node(item,root,0,true);
   children.forEach((child,i)=>node(child,positions[i],i));
   if(focus)focusNode(focus);
   if(panelId&&infos.has(panelId))openName(panelId,{focus:panelFocused});
   else if(panelFocused&&panelId)focusNode(panelId);
   if(focusTitle){const trigger=infos.get(focusTitle)?.trigger;if(trigger)trigger.focus({preventScroll:true});else focusNode(focusTitle);}
 }
 const ro=typeof ResizeObserver==='function'?new ResizeObserver(()=>paint({preserveFocus:true})):null;
 ro?.observe(graph);
 function activeState(value){
   active=value;graph.classList.toggle('course-map-active',active);
   base.classList.toggle('course-map-muted',active);
   base.setAttribute('aria-hidden',active?'true':'false');
   if(active)for(const el of base.querySelectorAll('[tabindex],a[href]'))if(!priorTabs.has(el)){
     priorTabs.set(el,el.getAttribute('tabindex'));el.setAttribute('tabindex','-1');
   }
   if(!active){
     for(const [el,tab] of priorTabs){
       if(tab===null)el.removeAttribute('tabindex');else el.setAttribute('tabindex',tab);
     }
     priorTabs.clear();
   }
   if(!active){closeName();infos.clear();layer.replaceChildren();hints.textContent='';pointers.clear();distance=0;pinchOrigin=null;}
 }
 function centerFound(id,{center=false,focus=true}={}){
   const target=[...layer.querySelectorAll('[data-map-course-node]')].find(n=>n.dataset.mapCourseNode===id);
   if(!target)return false;
   const r=graph.getBoundingClientRect(),b=target.querySelector('circle').getBoundingClientRect();
   if(center){
     const delta=centerOffset(r,b);dx+=delta.x;dy+=delta.y;
   }else if(b.y<r.y+34||b.y>r.bottom-58){
     dy+=centerOffset(r,b).y;
   }
   remember();cameraGeometry();
   if(focus)target.focus({preventScroll:true});
   return true;
 }
 function remember(){
   if(currentPath){poses.set(currentPath,{dx,dy,rootAnchor});if(poses.size>80)poses.delete(poses.keys().next().value)}
 }
 const snapshot=()=>({dx,dy,rootAnchor});
 function show(next,items,{path,anchor,highlight,focus,pose}={}){
   const preserveFocus=path===currentPath&&!anchor&&!pose&&!focus;
   if(path!==currentPath||anchor||pose){
     remember();currentPath=path;
     const old=pose??poses.get(path);
     rootAnchor=anchor??old?.rootAnchor??null;
     dx=anchor?0:old?.dx??0;dy=anchor?0:old?.dy??0;
   }
   item=next;children=items;marked=highlight;paint({preserveFocus});
   if(focus&&marked)centerFound(marked);
 }
 function anchorOf(id){
   const target=[...layer.querySelectorAll('[data-map-course-node]')].find(n=>n.dataset.mapCourseNode===id);
   const dot=target?.querySelector('circle');if(!dot)return null;
   const r=graph.getBoundingClientRect(),b=dot.getBoundingClientRect();
   const x=b.left+b.width/2-r.left,y=b.top+b.height/2-r.top;
   return x>=0&&x<=r.width&&y>=0&&y<=r.height?{x,y}:null;
 }
 const point=e=>({x:e.clientX,y:e.clientY});
 function gap(){const [a,b]=pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0}
 graph.addEventListener('pointerdown',e=>{
   if(!active||e.button!==0)return;
   const p=point(e);
   if(!pointers.size)skip=false;
   pointers.set(e.pointerId,{...p,originX:p.x,originY:p.y});
   if(pointers.size===2){
     const [a,b]=pointers.values(),x=(a.x+b.x)/2,y=(a.y+b.y)/2;
     pinchOrigin={x,y,hit:document.elementFromPoint(x,y)};
     distance=gap();skip=true;for(const id of pointers.keys())try{graph.setPointerCapture(id)}catch{}
   }
 });
 graph.addEventListener('pointermove',e=>{
   const last=pointers.get(e.pointerId);
   if(!active||!last)return;
   const p=point(e);pointers.set(e.pointerId,{...last,...p});
   if(pointers.size===2){
     const [a,b]=pointers.values(), ratio=distance>0?gap()/distance:1;
     if(ratio>1.22||ratio<.82){distance=0;block=Date.now()+420;
       if(ratio>1)zoomAt(pinchOrigin??{x:(a.x+b.x)/2,y:(a.y+b.y)/2});else back();}
     return;
   }
   if(distance||pointers.size!==1)return;
   const now=pointers.get(e.pointerId);
   if(canTap(now,skip))return;
   if(!skip){skip=true;try{graph.setPointerCapture(e.pointerId)}catch{}}
   const bounds=graph.getBoundingClientRect();
   dx=Math.max(-bounds.width*.85,Math.min(bounds.width*.85,dx+p.x-last.x));
   dy=Math.max(-Math.max(bounds.height,550),Math.min(bounds.height*.6,dy+p.y-last.y));
   cameraGeometry();
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])graph.addEventListener(type,e=>{
   if(!pointers.delete(e.pointerId))return;
   if(skip)block=Date.now()+420;
   if(!pointers.size){distance=0;pinchOrigin=null;}
 });
 let lastWheel=0;
 graph.addEventListener('wheel',e=>{
   if(!active||!e.ctrlKey||!e.deltaY)return;
   e.preventDefault();e.stopImmediatePropagation();
   if(e.timeStamp-lastWheel<300)return;
   lastWheel=e.timeStamp;
   if(e.deltaY<0)zoomAt(point(e));else back();
 },{capture:true,passive:false});
 graph.addEventListener('click',e=>{
   if(active&&e.detail&&Date.now()<block){e.preventDefault();e.stopImmediatePropagation()}
   else if(active&&namePanel&&!e.target.closest('[data-map-name-trigger]'))closeName();
 },true);
 graph.addEventListener('keydown',e=>{
   if(!active||e.key!=='Escape'||!layer.contains(e.target))return;
   e.preventDefault();e.stopPropagation();
   if(e.repeat)return;
   if(namePanel)closeName(true);else back({keyboard:true});
 });
 function focusNode(id,{fallback=false}={}){
   const nodes=[...layer.querySelectorAll('[data-map-course-node]')];
   const target=nodes.find(n=>n.dataset.mapCourseNode===id)??(fallback?nodes[0]:null);
   target?.focus({preventScroll:true});
   return Boolean(target);
 }
 return {activeState,show,anchorOf,focusNode,snapshot,clear:(message='')=>{closeName();infos.clear();layer.replaceChildren();hints.textContent=message;cameraGeometry()},center:()=>{if(marked&&centerFound(marked,{center:true,focus:false}))return;centerFound(item?.id,{center:true,focus:false});}};
}
