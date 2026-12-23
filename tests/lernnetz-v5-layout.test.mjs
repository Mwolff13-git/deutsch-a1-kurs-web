import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {layoutGraph} from '../modules/study/network-v4-layout.js';
import {layoutV5Graph,measureThemeDensity,ADAPTIVE_HIT_RADIUS,ADAPTIVE_READING_SCALE} from '../modules/study/network-v5-layout.js';
import {chooseAboveLabelBox,initialNetworkFit,nextThemeLayer,overlapArea} from '../modules/study/network-v4-presentation.js';
import {themeSpreadLens} from '../modules/study/network-v4-perspective.js';
import {focusCamera,fromScreen,pinchCamera,toScreen,zoomCamera} from '../modules/study/network-v4-camera.js';

const doc=name=>JSON.parse(fs.readFileSync(new URL('../inhalte/lernen/network-v4/'+name+'.json',import.meta.url)));
const overview=doc('overview'),catalog=doc('catalog'),relations=doc('relations');
const index=createV4Index({overview,catalog,relations});
const widths=[{width:286,height:384},{width:320,height:400},{width:390,height:406},{width:768,height:535},{width:1280,height:592}];
const contact='sub:person:personal-contact', directions='sub:reisen:directions-transport', thin='sub:arbeit:timeoff';
const near=(a,b,eps=1e-5)=>Math.hypot(a.x-b.x,a.y-b.y)<eps;
const inFrame=(p,f,inset=0)=>p.x>=inset&&p.x<=f.width-inset&&p.y>=inset&&p.y<=f.height-inset;
const sizeFor=(n,focusId,frame)=>({
 w:Math.ceil(Math.min(frame.width*(n.id===focusId ? .37 : .28),144,Math.max(...n.title.map((t,i)=>[...t].length*(i?10.5:7)))))+4,
 h:n.title.filter(Boolean).length*15||15
});
const measured=(scene,frame)=>new Map(scene.nodes.map(n=>[n.id,sizeFor(n,scene.focusId,frame)]));

function subtopicPages(){
 const pages=[];
 for(const focus of overview.nodes.filter(n=>n.kind==='subtopic')){
  const raw=index.projection('themes',{focusId:focus.id});
  const directCross=new Set(raw.edges.flatMap(e=>
    /crosslink|relation|reviewed-|original-entry-link|resource-recommendation|v4-shared-context/.test(e.kind)?
      e.a===focus.id?[e.b]:e.b===focus.id?[e.a]:[]:[]));
  const others=raw.nodes.filter(n=>n.id!==focus.id&&(n.kind!=='entry'||directCross.has(n.id)));
  for(let page=0;page<Math.ceil(others.length/31);page++){
   const primary=[focus,...others.slice(31*page,31*(page+1))];
   const primaryIds=new Set(primary.map(n=>n.id)),next=nextThemeLayer(index,3,focus.id,primary);
   const nextEdgeIds=new Set(next.edges.map(e=>e.id));
   const edges=[...raw.edges.filter(e=>primaryIds.has(e.a)&&primaryIds.has(e.b)),...next.edges]
    .map(e=>({...e,kind:e.kind.replace(/^graph-/,''),confirmed:nextEdgeIds.has(e.id)||!/^v4-(view-access-only|context-access-verified-subset)$/.test(e.status??'')}));
   pages.push({page,nodes:[...primary,...next.nodes],edges,mode:'themes',local:true,rootId:raw.rootId,
    focusId:focus.id,level:3,previewIds:new Set(next.nodes.map(n=>n.id)),nextEdgeIds});
  }
 }
 return pages;
}
const pages=subtopicPages();
const sceneOf=(focusId,page=0)=>pages.find(p=>p.focusId===focusId&&p.page===page);
const construct=(scene,frame)=>layoutV5Graph({...scene,frame,labelBoxes:measured(scene,frame)});

function lensFor(g,scene,frame) {
 const center=g.positions.get(scene.focusId);
 const extent=[...g.positions.values()].reduce((o,p)=>({x:Math.max(o.x,Math.abs(p.x-center.x)),y:Math.max(o.y,Math.abs(p.y-center.y))}),{x:0,y:0});
 return themeSpreadLens({mode:scene.mode,local:scene.local,level:scene.level,center,fitScale:g.homeCamera.z,frame,extent,adaptive:true});
}

// Count strict interior crossings only; shared endpoints neither clutter nor
// inflate the comparison. Both measurements see every identical input edge.
function crossings(edges,positions) {
 const area=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 let count=0;
 for(const [i,e] of edges.entries())for(const other of edges.slice(i+1)){
  const ids=[e.a,e.b,other.a,other.b];
  if(new Set(ids).size<4)continue;
  const [a,b,c,d]=ids.map(id=>positions.get(id));
  if([a,b,c,d].some(p=>!p))continue;
  if(area(a,b,c)*area(a,b,d)<-1e-8&&area(c,d,a)*area(c,d,b)<-1e-8)count++;
 }
 return count;
}

test('Contact and Wege pilot reduce crossings with precisely the same full edge/node set; thin control stays unchanged',()=>{
 const frame=widths[1], first=sceneOf(contact), second=sceneOf(contact,1);
 assert.equal(first.nodes.length,160);assert.equal(first.edges.length,159);assert.equal(first.previewIds.size,128);
 const direct=[first,second].flatMap(p=>p.nodes.filter(n=>n.id!==contact&&!p.previewIds.has(n.id)));
 assert.equal(new Set(direct.map(n=>n.id)).size,37);
 assert.equal(direct.filter(n=>n.kind==='package').length,32);
 for(const p of [first,sceneOf(directions)]){
  const prior=layoutGraph(p),g=construct(p,frame),baseline=crossings(p.edges,prior.positions),changed=crossings(p.edges,g.positions);
  assert.ok(g.density?.adaptive,p.focusId);assert.deepEqual([...g.positions.keys()].sort(),[...prior.positions.keys()].sort());
  if(p.focusId===contact)assert.equal(baseline,1332);
  assert.ok(changed*2<baseline,p.focusId+': '+baseline+'→'+changed);
  assert.ok(g.density.current.medianNearest>=44);
  assert.ok(g.homeCamera.z>g.wholeCamera.z*1.5);
  const seen=p.nodes.filter(n=>inFrame(toScreen(g.positions.get(n.id),g.homeCamera,frame),frame,24));
  assert.ok(seen.some(n=>n.id===p.focusId));assert.ok(seen.some(n=>n.kind==='package'));
  const seenIds=new Set(seen.map(n=>n.id));
  assert.ok([...g.previewParents].some(([child,parents])=>seenIds.has(child)&&parents.some(id=>seenIds.has(id))));
 }
 const p=sceneOf(thin),g=construct(p,frame),base=layoutGraph(p);
 assert.equal(g.density.adaptive,false);assert.deepEqual(g.positions,base.positions);assert.deepEqual(g.bounds,base.bounds);
});

test('validate all 38 actual subtopic pages at five viewports: exact IDs, reachable children, home/whole cameras, hit and above-label clearance',()=>{
 assert.equal(pages.length,38);
 assert.equal(new Set(pages.map(p=>p.focusId)).size,36);
 const modes=new Set();
 for(const frame of widths)for(const p of pages){
  const tag=p.focusId+'/'+p.page+' @ '+frame.width,g=construct(p,frame), ids=new Set(p.nodes.map(n=>n.id));
  assert.equal(g.positions.size,ids.size,tag);assert.ok([...g.positions.keys()].every(id=>ids.has(id)),tag);
  modes.add(Boolean(g.density?.adaptive));
  if(!g.density?.adaptive)continue;
  assert.ok(g.homeCamera.z>=ADAPTIVE_READING_SCALE,tag);
  assert.ok(g.wholeCamera.z>0,tag);
  const lens=lensFor(g,p,frame),home=g.homeCamera;
  const all=p.nodes.map(n=>{
   const world=g.positions.get(n.id);
   const radius=n.id===p.focusId?8:p.previewIds.has(n.id)?3.5:6;
   return {...toScreen(lens.forward(world,home.z),home,frame),n,r:radius};
  });
  const visible=all.filter(d=>inFrame(d,frame,24)), idsVisible=new Set(visible.map(d=>d.n.id));
  assert.ok(idsVisible.has(p.focusId),tag);
  if([...g.previewParents.values()].some(ps=>ps.length))assert.ok(
   [...g.previewParents].some(([child,ps])=>idsVisible.has(child)&&ps.some(id=>idsVisible.has(id))),
   tag+' no actual child and parent at home');
  const m=measureThemeDensity({nodes:p.nodes,positions:g.positions,camera:home,frame,previewIds:p.previewIds,focusId:p.focusId,lens});
  assert.equal(m.hitOverlapPairs,0,tag);
  assert.equal(m.primaryPairsBelow44,0,tag);
  const rendered=[];
  for(const d of all.filter(q=>inFrame(q,frame,48))){
   const {w,h}=sizeFor(d.n,p.focusId,frame);
   if(d.x-w/2<2||d.x+w/2>frame.width-2)continue;
   const label=chooseAboveLabelBox(d,w,h,frame,rendered,all,{radius:d.r});
   assert.ok(label,tag+' '+d.n.id);
   assert.equal(label.textX,d.x);assert.equal(label.textAnchor,'middle');
   assert.equal(label.y+label.h,d.y-d.r-4);
   assert.ok(rendered.every(b=>overlapArea(label,b)===0));
   rendered.push(label);
  }
  const atReading={...home,z:home.z*1.4},panBounds=lens.boundsAtScale(g.bounds,atReading.z);
  for(const [id,world] of g.positions){
   assert.ok([world.x,world.y].every(Number.isFinite),tag+' '+id);
   assert.ok(inFrame(toScreen(world,g.wholeCamera,frame),frame,10),tag+' whole '+id);
   const pos=lens.forward(world,atReading.z), centered=focusCamera(pos,atReading,frame,panBounds);
   assert.ok(near(toScreen(pos,centered,frame),{x:frame.width/2,y:frame.height/2}),tag+' pan '+id);
  }
 }
 assert.deepEqual([...modes].sort(),[false,true]);
});

test('the six observed narrow thematic scenes retain their selected bilingual caption in the initial reading camera',()=>{
 for(const frame of widths)for(const id of [
  'sub:arbeit:schedule-break','sub:einkauf:shops-goods','sub:lernen:language-course',
  'sub:person:family','sub:person:origin-appearance','sub:wohnen:household'
 ]){
  const scene=sceneOf(id),g=construct(scene,frame),center=g.positions.get(id);
  const camera=g.homeCamera??{...initialNetworkFit(g,frame,{local:true,center,level:3}),...center};
  const lens=g.homeCamera?lensFor(g,scene,frame):themeSpreadLens({
   mode:scene.mode,local:true,level:3,center,fitScale:camera.z,frame,
   extent:[...g.positions.values()].reduce((out,p)=>({
    x:Math.max(out.x,Math.abs(p.x-center.x)),y:Math.max(out.y,Math.abs(p.y-center.y))
   }),{x:0,y:0})
  });
  const dots=scene.nodes.map(n=>{
   const world=g.positions.get(n.id);
   return {...toScreen(lens.forward(world,camera.z),camera,frame),n,r:n.id===id?8:scene.previewIds.has(n.id)?3.5:6};
  });
  const selected=dots.find(p=>p.n.id===id),{w,h}=sizeFor(selected.n,id,frame);
  const caption=chooseAboveLabelBox(selected,w,h,frame,[],dots,{radius:selected.r});
  assert.ok(caption,id+' @ '+frame.width+'px');
  assert.equal(caption.textX,selected.x);
  assert.equal(caption.y+caption.h,selected.y-selected.r-4);
 }
});

test('the Rückruf step reserves the selected caption over its number prerequisite without changing rank or node IDs',()=>{
 const id='menschen-transfer-rueckruf',prior='grundlagen-ziffern';
 const scene={...index.projection('steps',{focusId:id}),rootId:'a1-root',local:true,focusId:id,level:2};
 const original=layoutGraph(scene);
 assert.ok(original.positions.get(prior).y<0);
 for(const frame of widths){
  const labelBoxes=measured(scene,frame),g=layoutV5Graph({...scene,frame,labelBoxes});
  const center=g.positions.get(id),fit=initialNetworkFit(g,frame,{local:true,center,level:2});
  const camera=focusCamera(center,fit,frame,g.bounds);
  assert.deepEqual([...g.positions.keys()],[...original.positions.keys()]);
  for(const [key,pos] of g.positions){
   const before=original.positions.get(key);
   assert.equal(pos.x,before.x,key);
   assert.equal(Math.sign(pos.y),Math.sign(before.y),key);
   if(before.y>=0)assert.equal(pos.y,before.y,key);
  }
  const dots=scene.nodes.map(n=>({...toScreen(g.positions.get(n.id),camera,frame),n,r:n.id===id?8:6}));
  const selected=dots.find(p=>p.n.id===id),above=dots.find(p=>p.n.id===prior),{w,h}=labelBoxes.get(id);
  const caption=chooseAboveLabelBox(selected,w,h,frame,[],dots,{radius:8});
  assert.ok(caption,id+' @ '+frame.width+'px');
  assert.equal(caption.textX,selected.x);
  assert.equal(caption.y+caption.h,selected.y-12);
  assert.ok(above.y+above.r<caption.y);
 }
});

test('coordinates deterministic for an identical page and measured browser envelopes; explicit canonical multi-parent associations stay single',()=>{
 const frame=widths[1],p=sceneOf(contact),g=construct(p,frame);
 const reversed={...p,nodes:[...p.nodes].reverse(),edges:[...p.edges].reverse()};
 assert.deepEqual(construct(reversed,frame).positions,g.positions);
 assert.deepEqual(construct(p,frame).homeCamera,g.homeCamera);
 const nodes=[
  {id:'focus',title:['Kontakt','联系'],kind:'subtopic',order:0},
  {id:'left',title:['Linkes Themenpaket','左侧主题包'],kind:'package',order:1},
  {id:'right',title:['Rechtes Themenpaket','右侧主题包'],kind:'package',order:2},
  {id:'shared',title:['Echter gemeinsamer Eintrag','实际共有内容'],kind:'entry',order:3},
  ...Array.from({length:18},(_,i)=>({id:'entry:'+i,title:['Gemeinsame Vokabeln '+i,'有关词汇'],kind:'entry',order:4+i}))
 ];
 const edges=[{a:'focus',b:'left',kind:'v4-context-package'},{a:'focus',b:'right',kind:'v4-context-package'},
  {a:'left',b:'shared',kind:'v4-containment'},{a:'right',b:'shared',kind:'v4-containment'},
  ...nodes.slice(4).map(n=>({a:'left',b:n.id,kind:'v4-containment'}))];
 const previewIds=new Set(nodes.slice(3).map(n=>n.id));
 const explicit=new Map(nodes.slice(3).map(n=>[n.id,new Set(n.id==='shared'?['left','right','focus']:['left'])]));
 for(let i=0;i<16;i++){
  nodes.push({id:'pkg:'+i,title:['Weiteres Themenpaket '+i,'更多主题包'],kind:'package',order:40+i});
  edges.push({a:'focus',b:'pkg:'+i,kind:'v4-context-package'});
 }
 const g2=layoutV5Graph({nodes,edges,previewIds,frame,parentIdsByChild:explicit,focusId:'focus',rootId:'root',mode:'themes',local:true,level:3});
 assert.equal(g2.density.adaptive,true);
 assert.deepEqual(g2.previewParents.get('shared'),['left','right']);
 assert.equal(g2.positions.size,nodes.length);
 const a=g2.positions.get('left'),b=g2.positions.get('right'),c=g2.positions.get('shared');
 const centre={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 assert.ok(near(c,centre,180),'shared entry remains near its actual parents');
});

test('optional groups form real local navigation pockets without duplicating the canonical entries, even if otherwise thin',()=>{
 const frame=widths[1];
 const nodes=[{id:'parent',kind:'package',title:['Kurs','课程']},{id:'view-group:parent:listening',kind:'group',title:['Hören','听力']},
  {id:'one',kind:'entry',title:['Erster Inhalt','一']},{id:'two',kind:'entry',title:['Zweiter Inhalt','二']}];
 const group=nodes[1].id,edges=[
  {a:'parent',b:'one',kind:'v4-containment'},{a:'parent',b:'two',kind:'v4-containment'},
  {a:'parent',b:group,kind:'v5-view-navigation'},
  {a:group,b:'one',kind:'v5-view-navigation'},{a:group,b:'two',kind:'v5-view-navigation'}];
 const p={nodes,edges,mode:'themes',local:true,focusId:'parent',rootId:'root',frame,level:4};
 const g=layoutV5Graph(p);
 assert.ok(g.density.adaptive);assert.deepEqual(g.previewParents.get('one'),[group]);assert.deepEqual(g.previewParents.get('two'),[group]);
 assert.equal(g.positions.size,4);assert.equal(edges.filter(e=>e.kind==='v4-containment').length,2);
 assert.ok(near(g.positions.get('one'),g.positions.get(group),180));
});

test('new adaptive lens keeps pinch/wheel anchor and inverse across zoom while preserving overview and Lernschritte geometry',()=>{
 const frame=widths[1];
 for(const mode of ['themes','steps']){
  const p=index.projection(mode),base=layoutGraph(p),g=layoutV5Graph({...p,frame});
  assert.deepEqual(g,base);
 }
 const p=sceneOf(contact),g=construct(p,frame),lens=lensFor(g,p,frame),start=g.homeCamera;
 assert.ok(lens.scale(start.z*2)<=1.25+1e-8);
 const anchor={x:frame.width*.37,y:frame.height*.54},world=lens.inverse(fromScreen(anchor,start,frame),start.z);
 for(const factor of [.8,1,1.35,2,3]){
  const after=zoomCamera(start,factor,anchor,frame,g.bounds,lens);
  assert.ok(near(toScreen(lens.forward(world,after.z),after,frame),anchor));
  for(const location of g.positions.values())assert.ok(near(lens.inverse(lens.forward(location,after.z),after.z),location));
 }
 const before=[{x:anchor.x-36,y:anchor.y},{x:anchor.x+36,y:anchor.y}],afterPoints=[{x:anchor.x-58,y:anchor.y+7},{x:anchor.x+88,y:anchor.y+7}];
 const end=pinchCamera(start,before,afterPoints,frame,g.bounds,lens);
 assert.ok(near(toScreen(lens.forward(world,end.z),end,frame),{x:anchor.x+15,y:anchor.y+7}));
});
