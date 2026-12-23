import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {buildStepChains,buildStepGroups,layoutStepGroups,STEP_COMPETENCIES,stepFieldAt,changeStepField,panStepReading,zoomStepReading,inStepReading,STEP_FIELD_MAX} from '../modules/study/network-step-groups.js';
import {stepGroupRegister} from '../modules/study/network-step-register.js';
import {cleanNetworkFrame} from '../modules/study/network-v4-session.js';
import {stepOverviewBands,chooseAboveLabelBox} from '../modules/study/network-v4-presentation.js';

const read=name=>JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+name+'.json',import.meta.url)));
const overview=read('overview'),index=createV4Index({overview});
const raw=index.projection('steps'),g=buildStepGroups(raw);
test('audited step lanes cover precisely the 113 canonical ranked nodes, with no portal/exam member',()=>{
 execFileSync(process.execPath,['tools/build-network-step-register.mjs','--check']);
 const real=raw.nodes.filter(n=>n.kind==='skill'||n.kind==='entry'&&n.stage===5);
 const members=g.groups.flatMap(group=>group.members);
 assert.equal(members.length,113);
 assert.equal(new Set(members).size,113);
 assert.deepEqual([...members].sort(),real.map(n=>n.id).sort());
 assert.deepEqual([1,2,3,4,5].map(s=>g.groups.filter(gr=>gr.stage===s).reduce((n,gr)=>n+gr.members.length,0)),[10,30,42,28,3]);
 assert.deepEqual(g.interfaceNodes.map(n=>n.id).sort(),['a1-root','unterwegs-zugpilot']);
 assert.equal(g.unassigned.length,0);
 assert.deepEqual(g.groups.map(gr=>[gr.id,gr.members.length]),[['sgrp:1:knowledge',10],['sgrp:2:knowledge',27],['sgrp:2:comprehension',3],['sgrp:3:knowledge',2],['sgrp:3:comprehension',29],['sgrp:3:application',11],['sgrp:4:comprehension',19],['sgrp:4:application',9],['sgrp:5:comprehension',2],['sgrp:5:application',1]]);
 assert.equal(STEP_COMPETENCIES.length,3);
 assert.ok(g.groups.every(group=>group.members.length&&group.title[0]&&group.title[1]&&!group.href&&!group.progressId&&!index.get(group.id)));
 assert.equal(stepGroupRegister['zug-gleiswechsel-lesen'][0],'reading');
 assert.equal(stepGroupRegister['zug-gleiswechsel-hoeren'][0],'listening');
 assert.equal(stepGroupRegister['zug-nachricht-schreiben'][4],'listening');
 assert.equal(stepGroupRegister['unterwegs-ab-und-bis'][0],'grammar');
});

test('all 164 exact permitted source relations reconciled once, preserving type, endpoint, direction and evidence',()=>{
 const reconciled=[...g.navigational,...g.groups.flatMap(group=>group.internal),...g.bundles.flatMap(b=>b.originals)];
 assert.deepEqual(reconciled.sort((a,b)=>a.id.localeCompare(b.id)),[...raw.edges].sort((a,b)=>a.id.localeCompare(b.id)));
 assert.equal(reconciled.length,164);
 assert.equal(g.navigational.length,2);
 assert.ok(g.bundles.every(b=>b.a!==b.b&&b.originals.length&&b.originals.every(e=>
   e.kind===b.kind&&e.direction===b.direction&&g.memberGroup.get(e.a)===b.a&&g.memberGroup.get(e.b)===b.b)));
 const permuted=buildStepGroups({...raw,nodes:[...raw.nodes].reverse(),edges:[...raw.edges].reverse()});
 assert.deepEqual(permuted.groups,g.groups);
 assert.deepEqual(permuted.bundles,g.bundles);
 const denied='grundlagen-name', blocked=raw.edges.find(e=>e.a!==denied&&e.b!==denied).id;
 const filtered=buildStepGroups(raw,{permit:n=>n.id!==denied,edgeAllowed:e=>e.id!==blocked});
 assert.ok(!filtered.memberGroup.has(denied));
 assert.deepEqual(filtered.exact.map(e=>e.id).sort(),raw.edges.filter(e=>![e.a,e.b].includes(denied)&&e.id!==blocked).map(e=>e.id).sort());
 const unknown=buildStepGroups(raw,{register:Object.fromEntries(Object.entries(stepGroupRegister).filter(([id])=>id!==denied))});
 assert.deepEqual(unknown.unassigned.map(n=>n.id),[denied]);
 const deep=createV4Index({overview,catalog:read('catalog'),relations:read('relations')}).projection('steps');
 assert.deepEqual(buildStepGroups(deep).groups.map(gr=>gr.members),g.groups.map(gr=>gr.members));
 assert.equal(raw.nodes.length,115);
});

test('all five bands and all 113 individual canonical dots fit, local field spreads monotonically',()=>{
 for(const width of [286,320,390,768,1280]){
   const frame={width,height:width<=390?800:864};
   const base=layoutStepGroups(g,frame);
   const len=(geo,stage)=>geo.bands[stage-1].maxY-geo.bands[stage-1].minY;
   for(const stage of [1,2,3,4,5]){
     let prior=base;
     for(const scale of [1,1.6,2.4,3.5,5]){
       const geo=layoutStepGroups(g,frame,{stage,scale}),bands=stepOverviewBands(geo,geo.completeCamera,frame);
       assert.equal(bands.length,5);
       assert.ok(bands.every((b,i)=>b.header&&b.rect.y>=0&&b.rect.y+b.rect.h<=frame.height&&
          (!i||b.rect.y-bands[i-1].rect.y-bands[i-1].rect.h>=6)));
       assert.equal(geo.positions.size,125);
       for(const gr of g.groups){
         const p=geo.positions.get(gr.id),band=geo.bands[gr.stage-1],r=geo.dotRadii.get(gr.id);
         assert.ok(p.x-r>=0&&p.x+r<=width&&p.y-r>=band.minY&&p.y+r<=band.maxY);
         for(const id of gr.members){
           const d=geo.positions.get(id),mark=geo.dotRadii.get(id);
           assert.ok(d.x-mark>=0&&d.x+mark<=width&&d.y-mark>band.minY&&d.y+mark<band.maxY, id);
         }
       }
       const points=[...geo.dotRadii].map(([id,r])=>({id,r,...geo.positions.get(id)}));
       for(let i=0;i<points.length;i++)for(let j=0;j<i;j++){
         const a=points[i],b=points[j];
         assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=a.r+b.r, a.id+' / '+b.id+' '+width+' '+stage+' '+scale);
       }
       assert.ok(len(geo,stage)>=len(prior,stage)-1e-6);
       assert.ok(geo.bands.every((b,i)=>b.stage===stage||len(geo,b.stage)<=len(base,b.stage)+1e-6));
       assert.equal(stepFieldAt(geo,{x:width/2,y:(geo.bands[stage-1].minY+geo.bands[stage-1].maxY)/2}),stage);
       prior=geo;
     }
     const start=changeStepField(null,stage,2),finish=changeStepField(start,stage,.5);
     assert.deepEqual(layoutStepGroups(g,frame,finish),base);
   }
 }
});

test('step field is persistent only on the steps root, and legacy group views migrate without another level',()=>{
 const frame={mode:'steps',focus:'a1-root',level:1,camera:{x:0,y:0,z:1},viewport:{width:320,height:704}};
 assert.deepEqual(cleanNetworkFrame({...frame,stepField:{stage:2,scale:3}}).stepField,{stage:2,scale:3});
 assert.deepEqual(cleanNetworkFrame({...frame,stepField:{stage:2,scale:99}}).stepField,{stage:2,scale:STEP_FIELD_MAX,panX:0,panY:0});
 const legacy=cleanNetworkFrame({...frame,level:2,stepGroupKey:'sgrp:3:reading'});
 assert.equal(legacy.level,1);
 assert.deepEqual(legacy.stepField,{stage:3,scale:2.5});
 for(const patch of [{mode:'themes'},{focus:'grundlagen-name'},{level:2},{stepField:{stage:6,scale:2}},{stepField:{stage:2,scale:NaN}},{stepField:{stage:2,scale:1}}]){
   assert.equal(cleanNetworkFrame({...frame,stepField:{stage:3,scale:2},...patch}).stepField,undefined);
 }
 assert.equal(changeStepField({stage:2,scale:2},2,.5),null);
 assert.deepEqual(changeStepField({stage:2,scale:2},3,.5),{stage:2,scale:2});
 assert.deepEqual(changeStepField({stage:2,scale:2},3,2),{stage:3,scale:2});
});

test('expanded field reserves readable space above the first row and singleton',()=>{
 for (const width of [286,320,390,768,1280]) {
  const frame={width,height:width<=390?800:864};
  for (const stage of [1,2,3,4,5]) {
   const geo=layoutStepGroups(g,frame,{stage,scale:5});
   const dots=[...geo.dotRadii].map(([id,r])=>({id,r,...geo.positions.get(id)}));
   for(const gr of g.groups.filter(gr=>gr.stage===stage)){
    const p=geo.positions.get(gr.id),r=geo.dotRadii.get(gr.id);
    assert.ok(gr.members.every(id=>geo.positions.get(id).y-p.y>=r+24+4+geo.dotRadii.get(id)));
    if(gr.members.length===1){
     const node=dots.find(d=>d.id===gr.members[0]);
     const box=chooseAboveLabelBox(node,42,24,frame,[],dots,{radius:node.r});
     assert.ok(box&&box.y>=geo.bands[stage-1].headingEndY,'singleton label '+width);
    }
   }
  }
 }
});

test('reading zoom enlarges only one field, all true nodes can be panned into view and return',()=>{
 for(const width of [286,320,390,768,1280])for(let stage=1;stage<=5;stage++){
   const frame={width,height:800};
   const base=layoutStepGroups(g,frame,{stage,scale:5});
   for(const scale of [5.001,6,7,12,24,36]){
     const geo=layoutStepGroups(g,frame,{stage,scale}),clip=geo.reading.clip;
     assert.equal(geo.bands.length,5);assert.ok(geo.bands.every((b,i)=>!i||b.minY>geo.bands[i-1].maxY));
     assert.equal(geo.reading.activeIds.size,g.groups.filter(x=>x.stage===stage).reduce((n,x)=>n+x.members.length+1,0));
     assert.ok(geo.bands.every(b=>b.stage===stage||b.maxY-b.minY>=33));
     const center={x:clip.x+clip.w/2,y:clip.y+clip.h/2};
     for(const id of geo.reading.activeIds){
       const p=geo.positions.get(id);
       if(scale===5.001)assert.ok(Math.hypot(p.x-base.positions.get(id).x,p.y-base.positions.get(id).y)<2);
       const shifted=panStepReading(g,frame,geo.field,{x:center.x-p.x,y:center.y-p.y});
       const moved=layoutStepGroups(g,frame,shifted);
       assert.ok(inStepReading(moved.reading,moved.positions.get(id),4),id);
     }
   }
   const reduced=changeStepField({stage,scale:36,panX:900,panY:-900},stage,5/36);
   assert.deepEqual(reduced,{stage,scale:5});
   assert.deepEqual(layoutStepGroups(g,frame,reduced),base);
   const first=g.groups.find(gr=>gr.stage===stage).members[0],origin=base.positions.get(first);
   const expanded=zoomStepReading(g,frame,{stage,scale:5},stage,5,first,origin);
   assert.ok(expanded.scale>5&&Number.isFinite(expanded.panX)&&Number.isFinite(expanded.panY));
 }
});
test('reading pan is persisted only in the strong step-root zoom, finite and bounded',()=>{
 const frame={mode:'steps',focus:'a1-root',level:1,camera:{x:0,y:0,z:1},viewport:{width:320,height:800}};
 assert.deepEqual(cleanNetworkFrame({...frame,stepField:{stage:2,scale:15,panX:100,panY:-200}}).stepField,{stage:2,scale:15,panX:100,panY:-200});
 assert.deepEqual(cleanNetworkFrame({...frame,stepField:{stage:2,scale:5,panX:100}}).stepField,{stage:2,scale:5});
});


test('stage-wide independent chains retain exact recorded progression and no invented connections',()=>{
 const paths=g.stageChains.flat();
 assert.deepEqual(g.stageChains.map(chains=>chains.length),[5,16,23,7,3]);
 assert.equal(paths.length,54);
 assert.equal(paths.flatMap(p=>p.members).length,113);
 assert.equal(new Set(paths.flatMap(p=>p.members)).size,113);
 assert.equal(g.localChainEdges.length,59);
 assert.equal(g.localChainEdges.filter(e=>g.memberGroup.get(e.a)===g.memberGroup.get(e.b)).length,45);
 assert.deepEqual(paths.flatMap(p=>p.edgeIds).sort(),g.localChainEdges.map(e=>e.id).sort());
 assert.ok(paths.every(p=>!p.cyclic&&p.layers.every(l=>l.length===1)));
 assert.deepEqual(buildStepGroups({...raw,nodes:[...raw.nodes].reverse(),edges:[...raw.edges].reverse()}).stageChains,g.stageChains);
 assert.deepEqual(buildStepGroups({...raw,edges:raw.edges.filter(e=>e.kind==='graph-sequence')}).stageChains,g.stageChains);
 const part=id=>paths.find(c=>c.members.includes(id));
 for(const e of g.localChainEdges){
  assert.equal(e.kind,'graph-sequence');assert.equal(e.direction,'as-recorded-not-inferred');
  assert.equal(part(e.a),part(e.b));
  assert.ok(part(e.a).members.indexOf(e.a)<part(e.a).members.indexOf(e.b));
 }
});

test('future branching and cyclic source sequences remain honest, deterministic and unique',()=>{
 const rows=['a','b','c','d','e','f'].map(id=>({node:{id},family:'test'}));
 const edge=(a,b,id,kind='graph-sequence')=>({a,b,id,kind,direction:'as-recorded-not-inferred'});
 const internal=[edge('a','b','1'),edge('b','a','2'),edge('b','c','3'),edge('b','d','4'),edge('c','e','5'),edge('e','f','6','graph-cross')];
 const chains=buildStepChains({id:'test',rows,internal});
 assert.deepEqual(chains.map(x=>x.layers),[[['a','b'],['c','d'],['e']],[['f']]]);
 assert.equal(chains[0].cyclic,true);
 assert.deepEqual(chains.flatMap(c=>c.edgeIds).sort(),['1','2','3','4','5']);
 assert.equal(new Set(chains.flatMap(c=>c.members)).size,6);
});

test('all 59 recorded same-stage arrows descend; 45 same-competency arrows stay vertical at every scale',()=>{
 for(const width of [286,320,390,768,1280])for(const height of [800,896,928]){
  const frame={width,height};
  for(let stage=1;stage<=5;stage++)for(const scale of [1,1.6,2.4,3.5,5,5.001,6,7,12,24,36]){
   const geo=layoutStepGroups(g,frame,{stage,scale});
   for(const e of g.localChainEdges){
    const a=geo.positions.get(e.a),b=geo.positions.get(e.b);
    if(!a||!b)continue;
    assert.ok(b.y>a.y,e.id+' '+width+' '+stage+' '+scale);
    if(g.memberGroup.get(e.a)===g.memberGroup.get(e.b))assert.ok(Math.abs(a.x-b.x)<1e-6,e.id);
   }
  }
 }
});

test('at maximal reading zoom every canonical and competency dot has a readable caption pocket after pan',()=>{
 for(const width of [286,320,390,768,1280])for(let stage=1;stage<=5;stage++){
  const frame={width,height:896},geo=layoutStepGroups(g,frame,{stage,scale:36});
  const center={x:geo.reading.clip.x+geo.reading.clip.w/2,y:geo.reading.clip.y+geo.reading.clip.h/2};
  for(const id of geo.reading.activeIds){
   const p=geo.positions.get(id),field=panStepReading(g,frame,geo.field,{x:center.x-p.x,y:center.y-p.y}),m=layoutStepGroups(g,frame,field);
   const dots=[...m.dotRadii].map(([id,r])=>({id,r,...m.positions.get(id)})).filter(d=>inStepReading(m.reading,d,d.r+2));
   const point=dots.find(d=>d.id===id);
   assert.ok(point,id);
   const box=[130,86,42].map(w=>chooseAboveLabelBox(point,w,32,frame,[],dots,{radius:point.r})).find(b=>b&&inStepReading(m.reading,{x:b.x,y:b.y})&&inStepReading(m.reading,{x:b.x+b.w,y:b.y+b.h}));
   assert.ok(box,id+' '+width);
  }
 }
});
