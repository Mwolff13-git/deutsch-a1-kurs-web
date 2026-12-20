import {explainEdge,guidanceTitle} from './skill-network-guidance.js?v=lernnetz-hilfe1';
import {mountGuidance} from './skill-network-guidance-ui.js?v=lernnetz-hilfe1';
import {searchSkills,indexSkills} from './skill-network-search.js';
import {statusLabel,progressSnapshot,progressState} from './skill-network-progress.js';
import {isCrossBranch} from './skill-network-filter.js';
import {createNetwork} from './skill-network-model.js?v=schreiben1';
import {focusLinks,focusView} from './skill-network-focus.js';
import {readJSON} from './assets.js';
const network=createNetwork(),{nodes,edges,groups}=network, byId=new Map(nodes.map(n=>[n.id,n]));
const crossOnly=document.querySelector('#cross-only');
const crossEdges=edges.filter(edge=>isCrossBranch(edge,byId));
const crossNodes=new Set(crossEdges.flatMap(e=>[e.a,e.b]));
const badges=new Map();
const setCache=new Map();
function loadSet(id){
 if(!setCache.has(id))setCache.set(id,readJSON('inhalte/lernen/sets/'+id+'.json'));
 return setCache.get(id);
}
const box=document.querySelector('#graph'), svg=box.querySelector('svg'), detail=document.querySelector('#selection');
const choices=document.querySelector('#node-picker'), groupPick=document.querySelector('#group-picker');
const add=(parent,tag,text,cls)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;parent.append(el);return el};
const addSvg=(parent,tag,attrs={})=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);parent.append(el);return el};
const layers=addSvg(svg,'g'), edgeLayer=addSvg(layers,'g',{class:'edge-layer'}), hitLayer=addSvg(layers,'g',{'aria-hidden':'true'}), nodeLayer=addSvg(layers,'g',{class:'node-layer'});
const lineRefs=[],edgeByHit=new Map(),nodeRefs=new Map();
const defs=addSvg(svg,'defs');
const marker=addSvg(defs,'marker',{id:'sequence-arrow',viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:9,markerHeight:9,markerUnits:'userSpaceOnUse',orient:'auto'});
addSvg(marker,'path',{d:'M 1 1 L 9 5 L 1 9 Z',fill:'#a7dbff'});
const drawText=(parent,text,attrs)=>{const n=addSvg(parent,'text',attrs);n.textContent=text;return n};
function option(parent,value,label){const o=add(parent,'option',label);o.value=value;return o}
let picked='a1-root',view={x:0,y:0,z:1};
for(const g of groups)option(groupPick,g.id,g.title.join(' · '));
function repopulate(group) {
 choices.replaceChildren();
 if(!group){option(choices,'a1-root','A1 · Übersicht / 总览');for(const g of groups) option(choices,g.id,g.title.join(' · '))}
 else for(const n of nodes.filter(n=>n.group===group))option(choices,n.id,(n.position?n.position+'. ':'')+n.title.filter(Boolean).join(' · '));
}
function paint(){
 const w=940/view.z,h=810/view.z;
 svg.setAttribute('viewBox',[view.x-w/2,view.y-h/2,w,h].join(' '));
}
function zoom(factor){view.z=Math.max(.75,Math.min(4,view.z*factor));paint()}
function focusGroup(id){
 const n=byId.get(id);
 view=n?.kind==='hub'?{x:n.x,y:n.y,z:2.38}:{x:0,y:0,z:1};paint();
 repopulate(id);select(id||'a1-root');
}
function openHub(n){groupPick.value=n.group??'';focusGroup(groupPick.value)}
for(const [i,e] of edges.entries()){
 const a=byId.get(e.a),b=byId.get(e.b);
 const span=Math.hypot(b.x-a.x,b.y-a.y), pad=e.kind==='sequence'?9:0;
 const endX=b.x-(b.x-a.x)*pad/span,endY=b.y-(b.y-a.y)*pad/span;
 const lineAttrs=e.kind==='sequence'?{'marker-end':'url(#sequence-arrow)'}:{};
 const el=addSvg(edgeLayer,'line',{x1:a.x,y1:a.y,x2:endX,y2:endY,...lineAttrs,class:'edge edge-'+e.kind,style:'--delay:'+((i%18)*28)+'ms'});
 const hit=addSvg(hitLayer,'line',{x1:a.x,y1:a.y,x2:endX,y2:endY,class:'edge-hit'});
 edgeByHit.set(hit,e);
 // Draw learning-link hit areas above membership when lines cross.
 if(e.kind==='member'||e.kind==='group')hitLayer.prepend(hit);
 lineRefs.push([e,el,hit]);
}
const ordered=[...nodes.filter(n=>n.kind==='step'||n.kind==='pilot'),...nodes.filter(n=>n.kind==='hub'||n.kind==='root')];
for(const n of ordered){
 const g=addSvg(nodeLayer,'g',{class:'graph-node '+n.kind,transform:'translate('+n.x+' '+n.y+')',role:'button',tabindex:n.kind==='root'||n.kind==='hub'?'0':'-1','aria-label':n.title.filter(Boolean).join(' · '),style:'--node:'+n.color});
 addSvg(g,'circle',{r:n.kind==='root'?27:n.kind==='hub'?20:13,class:'node-hit'});
 addSvg(g,'circle',{r:n.kind==='root'?19:n.kind==='hub'?13:n.kind==='pilot'?8:5.8,class:'node-dot'});
 const title=addSvg(g,'title');title.textContent=n.title.filter(Boolean).join(' · ');
 if(!n.position)drawText(g,n.kind==='root'?'A1':n.id==='zug'?'Zugpilot':n.title[0],{y:n.kind==='root'?5:-23,'text-anchor':'middle',class:'node-caption'});
 else {
   drawText(g,String(n.position),{y:3.4,'text-anchor':'middle',class:'node-number'});
   badges.set(n.id,drawText(g,'',{x:10,y:-8,class:'node-progress','aria-hidden':'true'}));
 }
 g.addEventListener('click',()=>n.position?select(n.id):openHub(n));
 g.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();if(n.position)select(n.id);else openHub(n)}});
 nodeRefs.set(n.id,g);
}
function renderBilingual(parent,tag,title){
 const item=add(parent,tag,title[0]);
 if(title[1]){const zh=add(item,'span',title[1],'zh');zh.lang='zh-Hans'}return item;
}
async function lookup(n,h){
 if(!n.step?.source)return;
 try {
   const [setId,entryId]=n.step.source;
   const file=await loadSet(setId);
   const e=file.entries.find(e=>e.id===entryId);
   if(e&&picked===n.id&&h.isConnected){
      h.textContent=e.prompt;if(e.zh){const z=add(h,'span',e.zh,'zh');z.lang='zh-Hans'}
   }
 }catch{/* the route and label stay usable */}
}
function showEdge(edge){
 const label=explainEdge(edge);
 for(const [e,line] of lineRefs)line.classList.toggle('edge-active',e===edge);
 let summary=detail.querySelector('.edge-summary');
 if(!summary){summary=add(detail,'section',null,'edge-summary');summary.tabIndex=-1;}
 summary.replaceChildren();
 renderBilingual(summary,'h3',label.label);
 renderBilingual(summary,'p',label.reason);
 for(const id of [edge.a,edge.b]){
   const n=byId.get(id);
   const endpoint=renderBilingual(summary,'a',guidanceTitle(n));
   endpoint.href='./'+n.href;endpoint.className='open-step';
   lookupEdgeTitle(n,endpoint);
 }
 summary.focus();
}
async function lookupEdgeTitle(n,anchor){
 if(!n.step?.source||n.title[1])return;
 try{
   const [setId,entryId]=n.step.source, file=await loadSet(setId), entry=file.entries.find(e=>e.id===entryId);
   if(entry&&anchor.isConnected){
      anchor.textContent=entry.prompt;
      if(entry.zh){const z=add(anchor,'span',entry.zh,'zh');z.lang='zh-Hans'}
   }
 }catch{/* fallback still links to the step */}
}
function select(id){
 const n=byId.get(id); if(!n)return;picked=id;
 if([...choices.options].some(o=>o.value===id))choices.value=id;
 const cross=crossOnly.checked;
 const visibleEdges=cross?crossEdges:edges;
 const focused=Boolean(n.position), links=focusLinks(visibleEdges,id);
 const peers=[...new Set(Object.values(links).flat())];
 const direct=new Set([id,...peers]);
 box.classList.toggle('is-focused',focused);
 if(focused){
   groupPick.value=n.group;
   if(![...choices.options].some(o=>o.value===id))repopulate(n.group);
   choices.value=id;
   view=focusView(n,peers.map(other=>byId.get(other)));paint();
 }
 for(const [e,el,hit] of lineRefs){
   const linked=e.a===id||e.b===id;
   el.classList.toggle('lit',linked);el.classList.toggle('faded',id!=='a1-root'&&!linked);
   const hidden=(cross&&!isCrossBranch(e,byId))||(focused&&(!linked||!['sequence','relation'].includes(e.kind)));
   el.classList.toggle('is-hidden',hidden);
   el.classList.remove('edge-active');
   hit.classList.toggle('is-hidden',hidden);
   if(linked&&!focused)direct.add(e.a===id?e.b:e.a);
 }
 for(const [other,g] of nodeRefs){
   const hidden=focused?!direct.has(other):cross&&!crossNodes.has(other)&&other!==id;
   g.classList.toggle('is-hidden',hidden);
   g.classList.toggle('selected',other===id);
   g.classList.toggle('faded',!focused&&id!=='a1-root'&&!direct.has(other)&&byId.get(other).group!==n.group);
   g.setAttribute('aria-pressed',String(other===id));
   g.setAttribute('tabindex',!hidden&&(focused||cross||['root','hub'].includes(byId.get(other).kind))?'0':'-1');
 }
 detail.replaceChildren();
 const heading=renderBilingual(detail,'h2',n.title);lookup(n,heading);
 if(n.group&&n.position)renderBilingual(detail,'p',[byId.get(n.group).title[0]+' · Schritt '+n.position,byId.get(n.group).title[1]+' · 第 '+n.position+' 步']);
 if(n.position){
   const [,de,zh]=statusLabel[progressState(progressSnapshot(),n.id)];
   renderBilingual(detail,'p',[de,zh]).id='selected-progress';
 }
 if(n.description)renderBilingual(detail,'p',n.description);
 if(n.kind==='root')renderBilingual(detail,'p',['Wähle einen Knoten, um Ziel und Querverbindungen zu sehen.','选择一个节点，查看学习目标和相关练习。']);
 if(n.kind!=='root'){
   const anchor=renderBilingual(detail,'a',n.kind==='hub'?['Lernzweig öffnen','打开学习分支']:['Lernschritt öffnen','打开学习步骤']);
   anchor.href='./'+n.href;anchor.className='open-step';
 }
 const sections=[
   ['before',['Empfohlen davor','建议先学']],
   ['after',['Empfohlen danach','建议接着学']],
   ['reuseBefore',['Darauf baut dieser Schritt auf','这一步所用到的内容']],
   ['reuseAfter',['Hier wendest du es wieder an','在这里再次运用']]
 ];
 for(const [key,label] of sections){
   if(!links[key].length)continue;
   renderBilingual(detail,'h3',label);
   for(const other of links[key]){
     const target=byId.get(other),row=add(detail,'div',null,'edge-actions'),btn=renderBilingual(row,'button',target.title);
     const kind=key.startsWith('reuse')?'relation':'sequence';
     const towards=key==='after'||key==='reuseAfter';
     const edge=visibleEdges.find(e=>e.kind===kind&&e.a===(towards?id:other)&&e.b===(towards?other:id));
     if(edge){const note=renderBilingual(row,'button',['Verbindung erklären','查看连线说明']);note.type='button';note.className='edge-explain';note.addEventListener('click',()=>showEdge(edge));}
     btn.type='button';
     btn.addEventListener('click',()=>{select(other);detail.querySelector('h2').focus()});
   }
 }
 if(focused&&!peers.length)renderBilingual(detail,'p',['Für diesen Schritt ist noch keine direkte Lernverbindung hinterlegt.','此步骤暂未标注直接关联。']);
 if(!focused&&!cross){
   const members=visibleEdges.filter(e=>(e.kind==='group'||e.kind==='member')&&(e.a===id||e.b===id));
   if(members.length){
     const disclosure=add(detail,'details');
     renderBilingual(disclosure,'summary',['Zugehörige Verbindungen','所属关系']);
     for(const edge of members){
       const target=byId.get(edge.a===id?edge.b:edge.a);
       const button=renderBilingual(disclosure,'button',guidanceTitle(target));
       button.type='button';button.addEventListener('click',()=>showEdge(edge));
     }
   }
 }
 heading.tabIndex=-1;
}
groupPick.addEventListener('change',()=>focusGroup(groupPick.value));
choices.addEventListener('change',()=>{const n=byId.get(choices.value);if(n?.position)select(n.id);else if(n)openHub(n)});
document.querySelector('#zoom-in').addEventListener('click',()=>zoom(1.28));
document.querySelector('#zoom-out').addEventListener('click',()=>zoom(1/1.28));
crossOnly.addEventListener('change',()=>{groupPick.value='';focusGroup('')});
document.querySelector('#zoom-reset').addEventListener('click',()=>{crossOnly.checked=false;groupPick.value='';focusGroup('')});
let drag=null;
svg.addEventListener('pointerdown',e=>{
 if(e.target.closest('.graph-node')||e.button!==0||drag)return;
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,edge:edgeByHit.get(e.target),moved:false};
 svg.setPointerCapture(e.pointerId);
});
svg.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.moved&&Math.hypot(dx,dy)<6)return;
 drag.moved=true;
 const r=svg.getBoundingClientRect(), scale=Math.min(r.width/940,r.height/810)*view.z;
 if(!scale)return;
 const bound=(v)=>Math.max(-570,Math.min(570,v));
 view.x=bound(view.x-dx/scale);view.y=bound(view.y-dy/scale);
 drag.x=e.clientX;drag.y=e.clientY;paint();
});
svg.addEventListener('pointerup',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 const {edge,moved,x,y}=drag;drag=null;
 if(edge&&!moved&&Math.hypot(e.clientX-x,e.clientY-y)<6)showEdge(edge);
});
for(const type of ['pointercancel','lostpointercapture'])svg.addEventListener(type,e=>{if(drag?.id===e.pointerId)drag=null});
focusGroup('');
const refreshAdvice=mountGuidance({network,add,bilingual:renderBilingual,snapshot:progressSnapshot});

function refreshBadges(){
 const snapshot=progressSnapshot();
 refreshAdvice();
 for(const [id,badge] of badges){
   const state=progressState(snapshot,id), [icon,de,zh]=statusLabel[state];
   badge.textContent=icon;
   badge.setAttribute('data-state',state);
   const name=byId.get(id).title.filter(Boolean).join(' · ');
   nodeRefs.get(id).setAttribute('aria-label',name+' · '+de+' · '+zh);
 }
 const current=document.querySelector('#selected-progress');
 if(current){const [,de,zh]=statusLabel[progressState(snapshot,picked)];current.textContent=de;const c=add(current,'span',zh,'zh');c.lang='zh-Hans';}
}
refreshBadges();
window.addEventListener('pageshow',refreshBadges);
window.addEventListener('storage',refreshBadges);

const searchForm=document.querySelector('#graph-search'), field=document.querySelector('#search-input'),
 searchStatus=document.querySelector('#search-status'), results=document.querySelector('#search-results');
let searchIndex=null, searchVersion=0;
function titleFor(result){
 return result.node.title[1]?result.node.title:[result.entry?.prompt??result.node.title[0],result.entry?.zh??''];
}
function openResult(id){
 crossOnly.checked=false;
 select(id);
 detail.querySelector('h2').focus();
}
// Latest request wins when the learner types while content is loading.
async function find({enter=false}={}){
 const token=++searchVersion, q=field.value.trim();
 results.replaceChildren();searchStatus.textContent='';
 if(!q)return;
 searchStatus.textContent='Suche läuft … · 正在搜索…';
 const list=await (searchIndex??=indexSkills(nodes,loadSet));
 if(token!==searchVersion)return;
 const matching=searchSkills(q,list);
 if(!matching.length){searchStatus.textContent='Keine Treffer · 未找到结果';return;}
 const shown=matching.slice(0,8);
 searchStatus.textContent=matching.length>shown.length
   ? shown.length+' von '+matching.length+' Treffern · 显示 '+matching.length+' 项中的 '+shown.length+' 项'
   : matching.length+' Treffer · '+matching.length+' 项结果';
 for(const hit of shown){
   const item=add(results,'li');
   const button=renderBilingual(item,'button',titleFor(hit));
   button.type='button';
   const group=byId.get(hit.node.group);
   add(button,'small',group.title.join(' · '));
   button.addEventListener('click',()=>openResult(hit.node.id));
 }
 if(enter)openResult(shown[0].node.id);
}
searchForm.addEventListener('submit',event=>{event.preventDefault();void find({enter:true});});
field.addEventListener('input',event=>{if(!event.isComposing)void find();});
field.addEventListener('compositionend',()=>void find());
