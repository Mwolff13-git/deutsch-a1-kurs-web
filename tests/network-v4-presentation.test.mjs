import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {layoutGraph,stepOverviewColumns} from '../modules/study/network-v4-layout.js';
import {toScreen,fromScreen,focusCamera,zoomCamera,pinchCamera,panCamera} from '../modules/study/network-v4-camera.js';
import {stepOverviewLens,STEP_DEPTH_FADE,themeSpreadLens} from '../modules/study/network-v4-perspective.js';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {layoutV5Graph} from "../modules/study/network-v5-layout.js";
import {closeThemeOverview,previewSubtopicLabel,pinchFocusCandidate,packageInSubtopic,nextThemeLayer,nextStepLayer,completeBranchFit,initialNetworkFit,stepOverviewBands,showStepOverviewEdge,chooseAboveLabelBox,reserveThemeOverviewLabels,overlapArea,themeFocusCameraAt,THEME_LAYER_PINCH,completedPinchTarget,canAnimateThemeFocus,completedPinchBack,trackedBranchCameraAt,PINCH_BACK_FLOOR} from '../modules/study/network-v4-presentation.js';

const doc=name=>JSON.parse(fs.readFileSync(new URL('../inhalte/lernen/network-v4/'+name+'.json',import.meta.url)));
const overview=doc('overview'),catalog=doc('catalog'),relations=doc('relations');
const index=createV4Index({overview,catalog,relations});
const near={n:{id:'near'},x:50,y:50},far={n:{id:'far'},x:92,y:90};
test('ordinary pinch progressively labels clear in-frame points without changing semantic focus',()=>{
 for(const width of [320,390]){
  const box={width,height:380};
  assert.ok(previewSubtopicLabel(near,[near,far],box));
  assert.ok(!previewSubtopicLabel(near,[near,{...far,x:65,y:53}],box));
  assert.ok(!previewSubtopicLabel({...near,x:3},[far],box));
  assert.ok(!closeThemeOverview({mode:'themes',zoom:.26,fitScale:.2}));
  assert.ok(closeThemeOverview({mode:'themes',zoom:.28,fitScale:.2}));
 }
 assert.ok(!closeThemeOverview({mode:'steps',zoom:1,fitScale:.2}));
 for(const local of [false,true]){
  const ghost={mode:'themes',local,lookAhead:true,hit:'small',labelled:false,previewReady:false};
  assert.equal(pinchFocusCandidate({...ghost,ratio:1.75}),null);
  assert.equal(pinchFocusCandidate({...ghost,ratio:2.4}),'small');
  assert.equal(pinchFocusCandidate({...ghost,ratio:1.2,labelled:true,previewReady:true}),null);
  assert.equal(pinchFocusCandidate({...ghost,ratio:THEME_LAYER_PINCH,labelled:true,previewReady:true}),'small');
  assert.equal(pinchFocusCandidate({...ghost,ratio:4,hit:null}),null);
 }
});
test('themed package preview and original package are distinct and exact',()=>{
 const s='sub:person:personal-contact',p='package:set:module-kennenlernen';
 const v=packageInSubtopic(index,p,s);
 assert.deepEqual(v.all.map(n=>n.entryId).sort(),['kennenlernen-frame','kennenlernen-hear','kennenlernen-read','kennenlernen-word-1','kennenlernen-word-2','kennenlernen-word-3','kennenlernen-word-4','kennenlernen-write']);
 assert.deepEqual(v.matching.map(n=>n.entryId).sort(),['kennenlernen-hear','kennenlernen-read','kennenlernen-word-1','kennenlernen-word-4','kennenlernen-write']);
 assert.equal(packageInSubtopic(index,p,'sub:arbeit:jobs-workplaces'),null);
 assert.equal(packageInSubtopic(index,p,s,{edgeAllowed:()=>false}),null);
 const p2=index.projection('themes',{focusId:'t:person'});
 const l2=nextThemeLayer(index,2,'t:person',p2.nodes);
 assert.ok(l2.nodes.length>0&&l2.nodes.every(n=>n.kind==='package'));
 assert.ok(l2.edges.every(e=>e.kind==='v4-context-package'&&p2.nodes.some(n=>n.id===e.a)&&l2.nodes.some(n=>n.id===e.b)));
 assert.equal(new Set(l2.nodes.map(n=>n.id)).size,l2.nodes.length);
 assert.equal(l2.nodes.length,l2.total);
 const l3=nextThemeLayer(index,3,s,[index.get(s),index.get(p)]);
 assert.deepEqual(l3.nodes.map(n=>n.id).sort(),[...v.matchingIds].sort());
 assert.ok(l3.edges.every(e=>e.kind==='v4-containment'&&e.a===p));
 assert.equal(nextThemeLayer(index,3,s,[index.get(s),index.get(p)],{edgeAllowed:()=>false}).total,0);
});

test('both source-reviewed original memberships preview only independently verified entries',()=>{
 const fixtures=[
  ['t:dienste','sub:dienste:postal-telecom','finder-10',['p01','p02','p03','p05','p06']],
  ['t:reisen','sub:reisen:train-timetable','finder-24',['o01','o02','o03','o04','o05','o06']]
 ];
 for(const [themeId,subtopic,set,shortEntries] of fixtures){
   const pid='package:set:'+set,ids=shortEntries.map(id=>set+'/a1-alltag-'+id);
   const ctx=packageInSubtopic(index,pid,subtopic);
   assert.equal(ctx.all.length,6);
   assert.deepEqual([...ctx.matchingIds].sort(),ids);
   assert.deepEqual(ctx.links.map(e=>[e.kind,e.status]),[['v4-membership','source-reviewed-membership']]);
   assert.ok(nextThemeLayer(index,2,themeId,index.ownedSubtopics(themeId)).nodes.some(n=>n.id===pid));
   assert.deepEqual(nextThemeLayer(index,3,subtopic,[index.get(pid)]).nodes.map(n=>n.id).sort(),ids);
   assert.equal(packageInSubtopic(index,pid,subtopic,{edgeAllowed:e=>e.b===pid||e.kind==='v4-containment'}),null);
   assert.equal(packageInSubtopic(index,pid,subtopic,{permit:n=>n.kind!=='entry'}),null);
 }
});
test('all ten themes preview exact package IDs and keep primary coordinates separate',()=>{
 const desired={'t:person':40,'t:wohnen':37,'t:umwelt':18,'t:reisen':45,'t:essen':26,
  't:einkauf':34,'t:dienste':44,'t:lernen':30,'t:arbeit':14,'t:freizeit':58};
 const by=new Map(catalog.nodes.map(n=>[n.id,n]));
 for(const [id,num] of Object.entries(desired)){
   const p=index.projection('themes',{focusId:id});
   const childIds=new Set(index.ownedSubtopics(id).map(n=>n.id));
   const evidence=relations.edges.filter(e=>childIds.has(e.a)&&by.get(e.b)?.kind==='package'&&
     ['v4-context-access-verified-subset','source-reviewed-membership'].includes(e.status));
   const expected=[...new Set(evidence.map(e=>e.b))].sort();
   const seen=nextThemeLayer(index,2,id,p.nodes);
   assert.equal(seen.total,num,id);
   assert.deepEqual(seen.nodes.map(n=>n.id).sort(),expected,id);
   assert.deepEqual(seen.edges.map(e=>e.id).sort(),evidence.map(e=>e.id).sort(),id);
   const params={mode:'themes',local:true,rootId:'a1-root',focusId:id};
   const base=layoutGraph({...params,nodes:p.nodes,edges:p.edges});
   const expanded=layoutGraph({...params,nodes:[...p.nodes,...seen.nodes],edges:[...p.edges,...seen.edges],previewIds:new Set(expected)});
   assert.equal(expanded.positions.size,p.nodes.length+num,id);
   assert.deepEqual(expanded.primaryBounds,base.bounds,id);
   for(const [id,p] of base.positions)assert.deepEqual(expanded.positions.get(id),p);
   for(const width of [286,320,358,390]){
     const frame={width,height:400},center=expanded.positions.get(id);
     const camera=focusCamera(center,initialNetworkFit(expanded,frame,{local:true,center,level:2}),frame,expanded.bounds);
     const points=seen.nodes.map(n=>({...toScreen(expanded.positions.get(n.id),camera,frame),n}));
     assert.ok(points.every(p=>p.x>=3&&p.x<=width-3&&p.y>=3&&p.y<=397),'preview point clipped on initial fit '+id+' @ '+width);
     for(const n of seen.nodes){
       const target=expanded.positions.get(n.id);
       assert.deepEqual(toScreen(target,focusCamera(target,camera,frame,expanded.bounds),frame),{x:width/2,y:200});
     }
   }
 }
});
test('level three previews proven entries only from its supplied packages',()=>{
 const sub='sub:person:personal-contact';
 const packages=index.projection('themes',{focusId:sub}).nodes.filter(n=>n.kind==='package');
 const all=new Set();
 for(let i=0;i<packages.length;i+=30){
   const page=packages.slice(i,i+30);
   const seen=nextThemeLayer(index,3,sub,page);
   const exact=new Set(page.flatMap(pkg=>[...packageInSubtopic(index,pkg.id,sub).matchingIds]));
   assert.deepEqual(seen.nodes.map(n=>n.id).sort(),[...exact].sort());
   assert.ok(seen.edges.every(e=>page.some(p=>p.id===e.a)&&exact.has(e.b)));
   for(const id of exact){assert.ok(!all.has(id));all.add(id);}
 }
 assert.ok(all.size>100);
});

test('actual Lernschritte overview fits five ordered color bands with reserved headings and all real IDs',()=>{
 const p=index.projection('steps');
 const cases=[[286,384],[320,400],[358,405],[390,400],[1280,592]];
 for(const [width,height] of cases){
   const frame={width,height},columns=stepOverviewColumns(width);
   const g=layoutGraph({...p,stepColumns:columns});
   const camera=initialNetworkFit(g,frame), bands=stepOverviewBands(g,camera,frame);
   assert.equal(g.positions.size,p.nodes.length);
   assert.deepEqual([...g.positions.keys()].sort(),p.nodes.map(n=>n.id).sort());
   assert.deepEqual(bands.map(d=>d.stage),[1,2,3,4,5]);
   assert.ok(bands.every(b=>b.header),'five complete bilingual heading spaces at '+width);
   for(let i=1;i<bands.length;i++)assert.ok(bands[i].rect.y-(bands[i-1].rect.y+bands[i-1].rect.h)>=6);
   const dots=p.nodes.map(n=>({...toScreen(g.positions.get(n.id),camera,frame),n}));
   const where=new Map(dots.map(d=>[d.n.id,d]));
   for(const [i,d] of dots.entries()){
     assert.ok(d.x>=4&&d.x<=width-4&&d.y>=4&&d.y<=height-4);
     for(const other of dots.slice(i+1))assert.ok(Math.hypot(d.x-other.x,d.y-other.y)>=12,'overlapping projected dots at '+width);
     const box={x:d.x-4,y:d.y-4,w:8,h:8};
     for(const {header} of bands)assert.equal(overlapArea(box,header),0);
     if(d.n.stage){
       const {rect}=bands[d.n.stage-1];
       assert.ok(d.y>=rect.y&&d.y<=rect.y+rect.h);
     }
   }
   for(const b of g.bands){
     const rows=Map.groupBy(p.nodes.filter(n=>n.stage===b.stage),n=>g.positions.get(n.id).y);
     assert.ok([...rows.values()].every(row=>row.length<=columns));
   }
   const sequence=p.edges.filter(e=>e.kind==='graph-sequence'&&showStepOverviewEdge(where.get(e.a),where.get(e.b),frame,{sequence:true}));
   assert.ok(sequence.length>0,'not even one short sequence cue at '+width);
   const relation=p.edges.find(e=>e.kind==='graph-relation');
   const a=where.get(relation.a),b=where.get(relation.b);
   assert.equal(showStepOverviewEdge(a,b,frame),false);
   assert.equal(showStepOverviewEdge(a,b,frame,{close:true}),true);
   // Simulate a camera-only pinch around an actual stage and verify any
   // progressively admitted node labels avoid every projected title and peer.
   const pivot=dots.find(d=>d.n.id==='grundlagen-name');
   const closer=zoomCamera(camera,1.8,pivot,frame,g.bounds);
   const h=stepOverviewBands(g,closer,frame).flatMap(b=>b.header?[{...b.header,w:Math.min(b.header.w,150)}]:[]);
   const z=p.nodes.map(n=>({...toScreen(g.positions.get(n.id),closer,frame),n})).filter(d=>d.x>=0&&d.y>=0&&d.x<=width&&d.y<=height);
   const rects=[...h];
   for(const d of z){
     if(!previewSubtopicLabel(d,z,frame,{step:true}))continue;
     const box=[.27,.196].map(cap=>chooseAboveLabelBox(d,Math.min(width*cap,d.n.title[0].length*6+7),30,frame,rects,z,{radius:3.5})).find(Boolean);
     if(!box)continue;
     assert.ok(rects.every(r=>overlapArea(r,box)===0));
     rects.push(box);
   }
   assert.ok(rects.length>h.length,'no legible point labels after zoom at '+width);
 }
});
test('steps and themes reject a blank or weak unnamed pinch; a strong exact ghost can focus directly',()=>{
 for(const mode of ['themes','steps']){
   const context={mode,local:false,lookAhead:true,hit:'skill',labelled:false,previewReady:false};
   assert.equal(pinchFocusCandidate({...context,ratio:1.7}),null);
   assert.equal(pinchFocusCandidate({...context,ratio:3,hit:null}),null);
   assert.equal(pinchFocusCandidate({...context,ratio:2.7}),'skill');
 }
});

test('overview-only depth is invertible and preserves exact IDs, row spacing and heading bounds',()=>{
 const steps=index.projection('steps'), themes=index.projection('themes');
 const flatThemes=layoutGraph(themes);
 assert.equal(stepOverviewLens(flatThemes,1),null);
 const local=layoutGraph({...index.projection('steps',{focusId:'grundlagen-name'}),focusId:'grundlagen-name',local:true});
 assert.equal(stepOverviewLens(local,1),null);
 for(const [width,height] of [[286,384],[320,400],[390,400],[1280,592]]){
   const frame={width,height},grid=layoutGraph({...steps,stepColumns:stepOverviewColumns(width)});
   const fit=initialNetworkFit(grid,frame),lens=stepOverviewLens(grid,fit.z);
   assert.equal(grid.positions.size,115);
   assert.ok(lens.scale(grid.bands.at(-1).maxY,fit.z)<lens.scale(grid.bands[0].minY,fit.z));
   assert.ok(lens.marker(grid.bands[0].minY,fit.z)>lens.marker(grid.bands.at(-1).maxY,fit.z));
   assert.ok(lens.marker(grid.bands.at(-1).maxY,fit.z)>=1);
   const flatBands=stepOverviewBands(grid,fit,frame), depthBands=stepOverviewBands(grid,fit,frame,lens);
   assert.deepEqual(depthBands.map(x=>x.rect),flatBands.map(x=>x.rect));
   assert.deepEqual(depthBands.map(x=>[x.header.y,x.header.h]),flatBands.map(x=>[x.header.y,x.header.h]));
   assert.ok(depthBands.slice(1).every(x=>x.polygon&&x.polygon[0][1]===x.rect.y));
   for(const r of [.75,1,1.32,1.65,2.4]){
     const z=fit.z*r;
     for(const [id,point] of grid.positions){
       const forward=lens.forward(point,z),back=lens.inverse(forward,z);
       assert.ok(Math.hypot(back.x-point.x,back.y-point.y)<1e-6,id);
       assert.equal(forward.y,point.y);
       if(r>=STEP_DEPTH_FADE){
         assert.deepEqual(forward,point);
         assert.equal(lens.marker(point.y,z),1);
       }
     }
   }
   const points=[...grid.positions].map(([id,point])=>({id,...toScreen(lens.forward(point,fit.z),fit,frame)}));
   for(const [i,d] of points.entries()){
     assert.ok(d.x>=4&&d.x<=width-4&&d.y>=4&&d.y<=height-4);
     for(const b of depthBands)assert.equal(overlapArea({x:d.x-4,y:d.y-4,w:8,h:8},b.header),0);
     for(const other of points.slice(i+1))assert.ok(Math.hypot(d.x-other.x,d.y-other.y)>=12-1e-6);
   }
 }
});
test('perspective pinch, wheel and one-finger pan hold the actual world anchor in both directions',()=>{
 const p=index.projection('steps');
 const near=(actual,expected)=>assert.ok(Math.hypot(actual.x-expected.x,actual.y-expected.y)<1e-6,JSON.stringify({actual,expected}));
 for(const [width,height] of [[286,384],[320,400],[390,400],[1280,592]]){
   const frame={width,height},grid=layoutGraph({...p,stepColumns:stepOverviewColumns(width)}),fit=initialNetworkFit(grid,frame);
   const lens=stepOverviewLens(grid,fit.z),point={x:width*.64,y:height*.76};
   const world=lens.inverse(fromScreen(point,fit,frame),fit.z);
   const at=cam=>toScreen(lens.forward(world,cam.z),cam,frame);
   // Wheel crosses the fade boundary; the next wheel reverses exactly.
   const zoomed=zoomCamera(fit,2,point,frame,grid.bounds,lens);
   near(at(zoomed),point);
   const wheelBack=zoomCamera(zoomed,.5,point,frame,grid.bounds,lens);
   near(at(wheelBack),point);near(wheelBack,fit);assert.equal(wheelBack.z,fit.z);
   // A two-finger midpoint moves diagonally while the distance changes.
   const end={x:point.x-19,y:point.y+11};
   const touches=(p,r)=>[{x:p.x-r,y:p.y},{x:p.x+r,y:p.y}];
   const before=touches(point,20), after=touches(end,36);
   const pinched=pinchCamera(fit,before,after,frame,grid.bounds,lens);
   near(at(pinched),end);
   const reverse=pinchCamera(pinched,after,before,frame,grid.bounds,lens);
   near(at(reverse),point);near(reverse,fit);
   const shifted=panCamera(fit,{x:17,y:-21},frame,grid.bounds);
   near(at(shifted),{x:point.x+17,y:point.y-21});
 }
});

test('A1 and all ten theme titles fit immediately above their exact node while retaining all smaller dots',()=>{
 const p=index.projection('themes'),layout=layoutGraph(p);
 const primary=p.nodes.filter(x=>x.kind==='theme'||x.kind==='root');
 for(const width of [286,320,390,1280]){
   const frame={width,height:width>400?592:400},fit=initialNetworkFit(layout,frame);
   const variants=n=>[.28,.196].map(cap=>({
     w:Math.min(width*cap,n.kind==='root'?12:Math.max(n.title[0].length*6.7,n.title[1].length*10.3))+4,h:n.kind==='root'?15:30,
   }));
   const spaced=reserveThemeOverviewLabels(layout,p.nodes,frame,variants);
   assert.deepEqual([...spaced.keys()].sort(),p.nodes.map(n=>n.id).sort());
   for(const n of primary)assert.deepEqual(spaced.get(n.id),layout.positions.get(n.id),'primary anchor unexpectedly moved');
   for(const [id,point] of spaced){
     const old=layout.positions.get(id);
     assert.ok(Math.abs(Math.hypot(point.x,point.y)-Math.hypot(old.x,old.y))<1e-6,'inner/outer band changed');
   }
   const dots=p.nodes.map(n=>({...toScreen(spaced.get(n.id),fit,frame),n,r:n.kind==='root'?8:n.kind==='theme'?6:3.5}));
   const reserved=[];
   for(const d of dots.filter(x=>x.n.kind==='theme'||x.n.kind==='root')){
     const box=variants(d.n).map(v=>chooseAboveLabelBox(d,v.w,v.h,frame,reserved,dots,{radius:d.r})).find(Boolean);
     assert.ok(box,d.n.id+' title missing @ '+width);
     assert.ok(reserved.every(r=>overlapArea(r,box)===0));
     for(const other of dots.filter(q=>q!==d)){
       const padding=other.r+1;
       assert.equal(overlapArea(box,{x:other.x-padding,y:other.y-padding,w:2*padding,h:2*padding}),0);
     }
     assert.equal(box.side,'above');
     assert.equal(box.textAnchor,'middle');
     assert.equal(box.textX,d.x);
     assert.ok(Math.abs(d.y-box.y-box.h-d.r-4)<1e-9);
     reserved.push(box);
   }
   assert.equal(reserved.length,11);
   assert.ok(dots.every(p=>p.x>=2&&p.x<=width-2&&p.y>=2&&p.y<=frame.height-2));
   const nearEdge={x:3,y:200,r:6};
   assert.equal(chooseAboveLabelBox(nearEdge,70,30,frame,[],[nearEdge],{radius:6}),null,'a clipped label must not move to the side');
   assert.equal(chooseAboveLabelBox(dots[0],70,30,frame,[{x:0,y:0,w:width,h:frame.height}],dots),null);
 }
});
test('Freizeit and Einkauf gain extra space initially and 55% more spread at 2×, without clipping panning, moving focus or creating ghost IDs',()=>{
 const near=(a,b)=>assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-6,JSON.stringify({a,b}));
 assert.equal(themeSpreadLens({mode:'themes',local:false,level:1,center:{x:0,y:0},fitScale:1}),null);
 assert.equal(themeSpreadLens({mode:'steps',local:true,level:3,center:{x:0,y:0},fitScale:1}),null);
 for(const [focusId,count] of [['t:freizeit',58],['t:einkauf',34]]){
   const current=index.projection('themes',{focusId}), next=nextThemeLayer(index,2,focusId,current.nodes);
   assert.equal(next.total,count);
   const previewIds=new Set(next.nodes.map(n=>n.id));
   const layout=layoutGraph({...current,mode:'themes',local:true,focusId,previewIds,nodes:[...current.nodes,...next.nodes],
     edges:[...current.edges,...next.edges]});
   const center=layout.positions.get(focusId);
   for(const width of [286,320,390,1280]){
     const frame={width,height:400},fit=initialNetworkFit(layout,frame,{local:true,center,level:2});
     const initial=focusCamera(center,fit,frame,layout.bounds);
     const extent=[...layout.positions.values()].reduce((v,p)=>({
       x:Math.max(v.x,Math.abs(p.x-center.x)),y:Math.max(v.y,Math.abs(p.y-center.y))
     }),{x:0,y:0});
     const l=themeSpreadLens({mode:'themes',local:true,level:2,center,fitScale:fit.z,frame,extent});
     const [a,b]=[...previewIds].map(id=>layout.positions.get(id)),base=l.scale(fit.z);
     assert.ok(base>=1.08&&base<=1.18,'insufficient safe extra spread at fit '+focusId+' @ '+width+' = '+base);
     assert.ok(l.scale(fit.z*1.3)>base&&l.scale(fit.z*1.8)>l.scale(fit.z*1.3));
     assert.equal(l.scale(fit.z*2),1.55);
     for(const world of layout.positions.values()){
       const p=toScreen(l.forward(world,fit.z),initial,frame);
       assert.ok(p.x>=5&&p.y>=5&&p.x<=width-5&&p.y<=395,'dot clipped at initial spread');
     }
     assert.deepEqual(l.forward(center,fit.z*2),center);
     const point={x:width/2,y:200},zoomed=zoomCamera(initial,2,point,frame,layout.bounds,l);
     const pa=toScreen(l.forward(a,zoomed.z),zoomed,frame),pb=toScreen(l.forward(b,zoomed.z),zoomed,frame);
     const distance=Math.hypot(a.x-b.x,a.y-b.y);
     assert.ok(Math.abs(Math.hypot(pa.x-pb.x,pa.y-pb.y)/distance/fit.z-3.1)<1e-9);
     for(const id of previewIds){
       const world=layout.positions.get(id), projected=l.forward(world,zoomed.z);
       near(l.inverse(projected,zoomed.z),world);
       const bounds=l.boundsAtScale(layout.bounds,zoomed.z),off=toScreen(projected,zoomed,frame);
       const centered=panCamera(zoomed,{x:width/2-off.x,y:200-off.y},frame,bounds);
       near(toScreen(projected,centered,frame),{x:width/2,y:200});
     }
     // A blank off-centre pinch is pure camera movement and anchors the same
     // world point even while the spread changes, on both gesture directions.
     const start={x:width*.55,y:180},end={x:start.x+12,y:start.y-14};
     const world=l.inverse(fromScreen(start,initial,frame),initial.z);
     const touch=(p,r)=>[{x:p.x-r,y:p.y},{x:p.x+r,y:p.y}];
     const aTouch=touch(start,20),bTouch=touch(end,36);
     const forward=pinchCamera(initial,aTouch,bTouch,frame,layout.bounds,l);
     near(toScreen(l.forward(world,forward.z),forward,frame),end);
     const back=pinchCamera(forward,bTouch,aTouch,frame,layout.bounds,l);
     near(back,initial);near(toScreen(l.forward(world,back.z),back,frame),start);
   }
 }
});

test('direct thematic 1→3, 2→4 and 3→entry pinches use the same ratio regardless of label timing',()=>{
 for(const [local,id] of [[false,'sub:person:personal-contact'],[true,'package:set:module-kennenlernen'],
   [true,'module-kennenlernen/kennenlernen-word-1']]){
   for(const [labelled,previewReady] of [[false,false],[true,true],[false,true]]){
     const c={hit:id,mode:'themes',local,labelled,previewReady,lookAhead:true};
     assert.equal(pinchFocusCandidate({...c,ratio:THEME_LAYER_PINCH-.01}),null);
     assert.equal(pinchFocusCandidate({...c,ratio:THEME_LAYER_PINCH}),id);
     assert.equal(pinchFocusCandidate({...c,ratio:4,hit:null}),null);
     assert.equal(completedPinchTarget({target:c,pinch:true,cancelled:true,ratio:3}),null);
     assert.equal(completedPinchTarget({target:c,pinch:true,cancelled:false,ratio:3}),id);
   }
 }
});
test('theme view handoff starts on the outgoing pixel, then centers at a common relative fit',()=>{
 for(const frame of [{width:286,height:384},{width:320,height:400},{width:390,height:448}]){
   const point={x:frame.width*.72,y:frame.height*.63}, world={x:0,y:0};
   assert.equal(canAnimateThemeFocus({point},frame),true);
   assert.equal(canAnimateThemeFocus({point},frame,true),false);
   assert.equal(canAnimateThemeFocus({point:{x:-1,y:point.y}},frame),false);
   let screenTrace;
   for(const z of [.23,.57,1.08]){
     const final={x:world.x,y:world.y,z}, template={point,world,final,frame};
     const zero=themeFocusCameraAt({...template,progress:0});
     assert.ok(Math.hypot(toScreen(world,zero,frame).x-point.x,toScreen(world,zero,frame).y-point.y)<1e-10);
     assert.ok(Math.abs(zero.z/final.z-1.36)<1e-12);
     assert.deepEqual(themeFocusCameraAt({...template,progress:1}),final);
     const trace=[0,.25,.5,.75,1].map(progress=>toScreen(world,themeFocusCameraAt({...template,progress}),frame));
     assert.ok(trace.every((p,i)=>!i||p.x<trace[i-1].x&&p.y<trace[i-1].y));
     if(screenTrace)for(const [i,p] of trace.entries())assert.ok(Math.hypot(p.x-screenTrace[i].x,p.y-screenTrace[i].y)<1e-9);
     screenTrace=trace;
   }
 }
});

test('touch Back grants a scale-relative optical buffer across successive small contractions',()=>{
 const fit=.8, action={pinch:true,branchFit:fit,ratio:.85};
 assert.equal(completedPinchBack(action,fit*.85),false);
 assert.equal(completedPinchBack(action,fit*.85**2),false);
 assert.equal(completedPinchBack(action,fit*.85**3),true);
 assert.equal(completedPinchBack({...action,ratio:.55},fit*PINCH_BACK_FLOOR),true);
 assert.equal(completedPinchBack({...action,ratio:.991},fit*PINCH_BACK_FLOOR),false);
 assert.equal(completedPinchBack({...action,cancelled:true},fit*PINCH_BACK_FLOOR),false);
 assert.equal(completedPinchBack({...action,branchFit:null},fit*PINCH_BACK_FLOOR),false);
 assert.equal(completedPinchBack({...action,ratio:1.2},fit*PINCH_BACK_FLOOR),false);
});

test('pinch Back keeps the former node at its exact pixel, then moves it to its restored off-centre seat',()=>{
 for(const width of [320,390]){
  const frame={width,height:420},world={x:67,y:32},point={x:92,y:135},final={x:2,y:1,z:.8};
  const lens=themeSpreadLens({mode:'themes',local:true,level:2,center:{x:0,y:0},fitScale:.7,frame,complete:true});
  const template={point,world,final,frame,lens};
  const trace=[0,.25,.5,.75,1].map(progress=>{
   const cam=trackedBranchCameraAt({...template,progress});
   return toScreen(lens.forward(world,cam.z),cam,frame);
  });
  assert.ok(Math.hypot(trace[0].x-point.x,trace[0].y-point.y)<1e-8);
  assert.deepEqual(trackedBranchCameraAt({...template,progress:1}),final);
  assert.deepEqual(trace.at(-1),toScreen(lens.forward(world,final.z),final,frame));
  assert.ok(trace[0].x<trace[1].x&&trace[1].x<trace[2].x&&trace[2].x<trace[3].x&&trace[3].x<trace[4].x);
 }
});

test('complete branch fits every real dense theme node and keeps radial direction under pinch',()=>{
 for(const focusId of ['sub:person:personal-contact','sub:reisen:directions-transport']){
  const scene=index.projection('themes',{focusId});
  const next=nextThemeLayer(index,3,focusId,scene.nodes);
  const nodes=[...scene.nodes,...next.nodes],edges=[...scene.edges,...next.edges];
  for(const width of [286,320,390,768,1280]){
   const frame={width,height:400};
   const layout=layoutV5Graph({mode:'themes',local:true,level:3,completeFit:true,focusId,rootId:scene.rootId,nodes,edges,frame,previewIds:new Set(next.nodes.map(n=>n.id)),nextEdgeIds:new Set(next.edges.map(e=>e.id))});
   const center=layout.positions.get(focusId),camera=completeBranchFit(layout.positions,center,frame);
   assert.equal(layout.positions.size,nodes.length);
   assert.deepEqual(toScreen(center,camera,frame),{x:width/2,y:200});
   for(const p of layout.positions.values()){
    const {x,y}=toScreen(p,camera,frame);
    assert.ok(x>=14-1e-6&&y>=18-1e-6&&x<=width-14+1e-6&&y<=382+1e-6);
   }
   const lens=themeSpreadLens({mode:'themes',local:true,level:3,center,fitScale:camera.z,complete:true});
   const p=[...layout.positions.values()].find(q=>q.x!==center.x&&q.y!==center.y);
   const far=lens.forward(p,2*camera.z);
   const gap=(q)=>Math.hypot(q.x-center.x,q.y-center.y);
   assert.equal(lens.scale(camera.z),1);assert.ok(gap(far)>1.5*gap(p));
   assert.ok(Math.abs((far.x-center.x)*(p.y-center.y)-(far.y-center.y)*(p.x-center.x))<1e-6);
  }
 }
});

test('local step preview contains only genuine outgoing progression or containment edges',()=>{
 const ids=overview.nodes.filter(n=>n.kind==='skill').map(n=>n.id);
 let proven=0;
 for(const focusId of ids){
  const scene=index.projection('steps',{focusId});
  const next=nextStepLayer(index,2,focusId,scene.nodes);
  const current=new Set(scene.nodes.map(n=>n.id)),visible=new Set(next.nodes.map(n=>n.id));
  assert.equal(visible.size,next.nodes.length);
  assert.ok(next.nodes.every(n=>!current.has(n.id)));
  assert.ok(next.edges.every(e=>e.a!==focusId&&current.has(e.a)&&visible.has(e.b)&&['sequence','graph-sequence','prerequisite','v4-containment'].includes(e.kind)));
  if(next.nodes.length)proven++;
 }
 assert.ok(proven>0);
});

test('compact bilingual title pockets survive wider fallback glyphs without hiding graph IDs',()=>{
 const scene=index.projection('themes'),layout=layoutGraph(scene),frame={width:286,height:400};
 const pockets=new Map(),boxes=n=>n.kind==='root'?[{w:22,h:15}]:[{w:114,h:30},{w:84,h:30},{w:40,h:30}];
 const positions=reserveThemeOverviewLabels(layout,scene.nodes,frame,boxes,pockets);
 const cam=initialNetworkFit(layout,frame);
 assert.equal(positions.size,scene.nodes.length);
 assert.equal(pockets.size,11);
 assert.deepEqual(positions.get('a1-root'),layout.positions.get('a1-root'));
 for(const [id,box] of pockets){
  const center=toScreen(positions.get(id),cam,frame);
  assert.equal(box.textX,center.x);
  assert.equal(box.side,'above');
  assert.ok(box.x>=2&&box.y>=2&&box.x+box.w<=frame.width-2&&box.y+box.h<=frame.height-2);
  for(const [peer,p] of positions){
   if(peer===id)continue;
   const q=toScreen(p,cam,frame),r=peer==='a1-root'?9:peer.startsWith('t:')?7:4.5;
   assert.equal(overlapArea(box,{x:q.x-r,y:q.y-r,w:r*2,h:r*2}),0);
  }
  assert.ok([...pockets].every(([peer,other])=>peer===id||overlapArea(box,other)===0));
 }
});
