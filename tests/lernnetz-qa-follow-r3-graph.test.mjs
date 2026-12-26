import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const site=fileURLToPath(new URL('../',import.meta.url));
const src=fs.readFileSync(path.join(site,'modules/study/network-v4-view.js'),'utf8');
const imp=p=>import(pathToFileURL(path.join(site,'modules/study/'+p+'.js')));
const {createV4Index}=await imp('network-v4-data');
const {fullNetworkData}=await imp('network-v2-full-data');
const {buildStepGroups}=await imp('network-step-groups');
const {createSemanticPilot,expandSemanticBranches,semanticPilotPage}=await imp('network-v2-pilot');
const {readingPilot}=await imp('network-v2-pilot-keys');
const {pinchFocusCandidate}=await imp('network-v4-presentation');
const {canonicalTaskId}=await imp('learning-progress-v2');
const {guidanceCandidates}=await imp('skill-network-guidance');
const {createNetwork}=await imp('skill-network-model');
const {readPilotInteraction}=await imp('network-v2-interaction');
const {networkScopeLimitations}=await imp('network-v4-view');
const {correctedCourseTitle}=await imp('network-v4-course-corrections');
const json=n=>JSON.parse(fs.readFileSync(path.join(site,'inhalte/lernen/network-v4/'+n+'.json'),'utf8'));
const index=createV4Index({overview:json('overview'),catalog:json('catalog'),relations:json('relations'),full:true,fullData:fullNetworkData,stepExpansion:true,stepExpansionRevision:4,context:{status:'none'}});
const steps=index.projection('steps'),themes=index.projection('themes'),groups=buildStepGroups(steps);
const g=groups.byGroup.get(readingPilot);const old=g.rows.filter(r=>!r.node.stepExpansion);
const p=createSemanticPilot({index,readingGroup:{...g,rows:old,members:old.map(r=>r.node.id)},allowAdditions:true});
const s=expandSemanticBranches(p,{index,stepGroups:groups,stepFamilyTitles:index.stepFamilyTitles});
const code=(start,end)=>{const a=src.indexOf(start),b=src.indexOf(end,a+start.length);assert.ok(a>=0&&b>a);return src.slice(a,b);};
test('current V4 all stage/group/semantic page rosters preserve every actual member exactly once',()=>{
  const scoped=guidanceCandidates(createNetwork(),undefined,[],steps);
  assert.equal(scoped.projected.size,259);
  assert.equal(groups.groups.length,22);
  assert.equal(s.branches.size,58);
  assert.equal(themes.nodes.filter(n=>n.kind==='subtopic').length,36);
  let placements=0, pages=0;
  for(const n of themes.nodes.filter(n=>n.kind==='subtopic')){
    const b=[...s.branches.values()].find(x=>x.parent.id===n.id);
    assert.ok(b,n.id);
    const member=index.children(n.id).filter(x=>x.kind==='entry'||x.kind==='skill').map(n=>n.id);
    const displayed=(b.direct??[...b.byKey.values()].flatMap(x=>x.rows)).map(n=>n.id);
    assert.equal(displayed.length,new Set(displayed).size,n.id);
    assert.deepEqual(new Set(displayed),new Set(member),n.id);
    placements+=displayed.length;
  }
  for(const g of groups.groups){
    const b=[...s.branches.values()].find(x=>x.parent.id===g.id);
    assert.ok(b,g.id);
    const displayed=(b.direct??[...b.byKey.values()].flatMap(x=>x.rows)).map(n=>n.id);
    assert.equal(displayed.length,new Set(displayed).size,g.id);
    assert.deepEqual(new Set(displayed),new Set(g.members),g.id);
    placements+=displayed.length;
  }
  for(const b of s.branches.values()){
    for(const key of [null,...b.byKey.keys()]){
      const first=semanticPilotPage(b,key);
      const rows=Array.from({length:first.pages},(_,i)=>semanticPilotPage(b,key,i).rows).flat();
      assert.deepEqual(rows,first.allRows);
      pages+=first.pages;
    }
  }
  console.log('verified placements across semantic branches:',placements,'semantic pages:',pages);
});
test('R3 G01 exact Ctrl+wheel handler distinguishes optical B from semantic A; +/- and B field family remain optical',()=>{
  const id='t:person';
  assert.ok(themes.nodes.some(n=>n.id===id&&n.kind==='theme'));
  const zoomSource=code(' function zoom(factor,',' const hitAt=');
  const pinchSource=code(' function pinchHit(point){',' function pt(e){');
  const wheelSource=code(" svg.addEventListener('wheel',"," zoomInButton.addEventListener('click'");
  const frame={width:390,height:510},point={x:130,y:170};
  const run=Function('allowed','camera','geometry','stopFocusMotion','stepFieldScene','stepFieldHit','stepsOverview','visualFocus','focusNode','pinchContext','pinchFocusCandidate','zoomCamera','paint','save','activeGraphLens','frame','svg','pt','interaction','stepField','stepFamily','sceneNode','hitAt','evolveStepFamily','evolveStepField','projection','stepFamilies', `let wholeBranch=false; ${pinchSource}
${zoomSource}
${wheelSource}
return zoom;`);
  function exercise(variant,{field=false,allowHit=true,deltaY=-100}={}){
    const interaction=readPilotInteraction(new URLSearchParams('netz-gruppen=v2-voll&netz-gesten='+variant),'all');
    const focus=[],optical=[],families=[],fields=[],handlers={};
    let painted=0,saved=0,prevented=false;
    const initial={z:1.4},geometry={bounds:{}},stepField={stage:3};
    const zoom=run(()=>true,initial,geometry,()=>{},()=>field?{}:null,()=>null,()=>false,()=> 'a1-root',(...args)=>focus.push(args),
      ()=>({hit:id,mode:'themes',local:false,previewReady:true,labelled:true,lookAhead:false}),pinchFocusCandidate,
      (...args)=>{optical.push(args);return {z:initial.z*args[1]};},()=>painted++,()=>saved++,()=>null,frame,{addEventListener:(name,fn)=>handlers[name]=fn},()=>point,interaction,
      stepField,()=>({node:{id:'family'}}),()=>({}),()=>id,(...args)=>{families.push(args);return stepField;},(...args)=>{fields.push(args);return stepField;},{stepGroups:{}},()=>null);
    if(allowHit)handlers.wheel({ctrlKey:true,deltaY,preventDefault:()=>prevented=true});
    else zoom(1.28,point,false);
    return {focus,optical,families,fields,painted,saved,prevented};
  }
  const b=exercise('b');
  assert.equal(b.prevented,true);assert.equal(b.focus.length,0);assert.equal(b.optical.length,1);
  assert.equal(b.optical[0][1],1.18);assert.equal(b.painted,1);assert.equal(b.saved,1);
  const out=exercise('b',{deltaY:100});
  assert.equal(out.focus.length,0);assert.equal(out.optical[0][1],1/1.18);
  const a=exercise('a');
  assert.equal(a.focus.length,1);assert.equal(a.focus[0][0],id);assert.equal(a.optical.length,0);
  for(const variant of ['a','b']){
    const plus=exercise(variant,{allowHit:false});assert.equal(plus.focus.length,0);assert.equal(plus.optical[0][1],1.28);
  }
  const family=exercise('b',{field:true});
  assert.equal(family.families.length,1);assert.equal(family.families[0][3],'family');assert.equal(family.focus.length,0);assert.equal(family.optical.length,0);
  const fieldA=exercise('a',{field:true});assert.equal(fieldA.fields.length,1);assert.equal(fieldA.focus.length,0);
});
test('R3 G02 report actual optional-layer scope; semantic module failure is separate from healthy V4 continuation',()=>{
  const request={semanticPreview:true,semanticAvailable:true,fullPreview:true,fullAvailable:true,requestedExpansion:true,deepVerified:true,stepExpansionRevision:index.stepExpansionRevision};
  assert.equal(s.branches.size,58);
  assert.equal(index.stepExpansionRevision,4);
  assert.deepEqual(networkScopeLimitations(request),[]);
  assert.deepEqual(networkScopeLimitations({...request,semanticAvailable:false}),['semantic']);
  assert.deepEqual(networkScopeLimitations({...request,semanticAvailable:false,deepVerified:false,stepExpansionRevision:null}),['semantic']);
  assert.deepEqual(networkScopeLimitations({...request,fullAvailable:false,stepExpansionRevision:null}),['metadata','expansion']);
  assert.deepEqual(networkScopeLimitations({semanticPreview:true,semanticAvailable:false}),['semantic']);
  assert.deepEqual(networkScopeLimitations({}),[]);
  // Native fault test additionally exercises the persistent rendered notice,
  // document reload retry, actual reduced branch, and recovered real branch.
  assert.match(src,/updatePreviewScope\(next,Boolean\(c&&r\)\)/);
  assert.match(src,/button\(partialStatus,.*?location.reload\(\),/);
  assert.match(src,/if\(!partialReasons.length&&\(!requestedExpansion\|\|index\?\.stepExpansionRevision===4\)\)writeNetworkState/);
});
test('R3 G02 actual whole V3 fallback is reported reduced, not mistaken for healthy V4 or deliberate legacy scope',()=>{
 const fallback=createV4Index({overview:json('overview'),catalog:json('catalog'),relations:json('relations'),full:true,fullData:fullNetworkData,stepExpansion:true,stepExpansionRevision:4,stepExpansionV4Data:null,context:{status:'none'}});
 assert.equal(fallback.stepExpansionActive,true);assert.equal(fallback.stepExpansionRevision,3);
 const count=projection=>new Set(projection.nodes.filter(n=>['entry','skill'].includes(n.kind)&&n.stage).map(n=>canonicalTaskId(n.progressId??n.id))).size;
 assert.equal(count(fallback.projection('steps')),216);assert.equal(count(steps),259);
 const options={semanticPreview:true,semanticAvailable:true,fullPreview:true,fullAvailable:true,deepVerified:true,stepExpansionRevision:fallback.stepExpansionRevision};
 assert.deepEqual(networkScopeLimitations({...options,requestedExpansion:true}),['expansion']);
 assert.deepEqual(networkScopeLimitations({...options,requestedExpansion:false}),[]);
 assert.deepEqual(networkScopeLimitations({...options,requestedExpansion:true,deepVerified:false}),[]);
 assert.deepEqual(networkScopeLimitations({...options,requestedExpansion:true,semanticAvailable:false}),['semantic','expansion']);
});
test('R1-G01 residual: exact V7 Chinese source translations replace three historical labels without false search aliases',()=>{
 const set='special-m03-l02-word-order-illustration';
 const current=JSON.parse(fs.readFileSync(path.join(site,'inhalte/lernen/sets/'+set+'.json'),'utf8'));
 const expected=['我七点起床。','我八点开始。','我们七点半吃早餐。'];
 assert.equal(current.entries.length,3);
 for(const [i,e] of current.entries.entries()){
  const id=set+'/'+e.id,node=index.get(id);
  assert.equal(e.zh,expected[i]);
  assert.deepEqual(node.title,[e.prompt,e.zh]);
  assert.equal(node.href,'#ueben/'+id);assert.equal(node.progressId,id);
  assert.ok(!index.search('时间置于句首',{limit:10000}).some(n=>n.id===id));
  assert.ok(index.search(e.zh,{limit:10000}).some(n=>n.id===id));
  const historical=json('catalog').nodes.find(n=>n.id===id);assert.deepEqual(correctedCourseTitle(historical),[e.prompt,e.zh]);
  for(const patch of [{id:id+'-other'},{progressId:'other'},{href:'#ueben/other'},{kind:'skill'},{title:[e.prompt,'other']}])assert.equal(correctedCourseTitle({...historical,...patch}),null);
 }
 console.log('3/3 V7 source title translations shown; exact old catalogue pins and routes unchanged');
});
test('all ordinary exact existing catalogue IDs remain discoverable via graph search; approved alias rows share exact entrance',()=>{
 const raw=[...json('overview').nodes,...json('catalog').nodes];
 let found=0;const unavailable=[];
 for(const rawNode of raw){
  const n=index.get(rawNode.id);
  if(!n||n.kind==='retention'||n.id==='pilot-zug-navigation')continue;
  const rows=index.search(n.id,{limit:80});
  if(rows.some(r=>r.id===n.id||r.searchEntrances?.some(e=>e.node.id===n.id)))found++;
  else unavailable.push([n.id,n.kind]);
 }
 console.log('exact catalogue IDs found',found,'unavailable:',unavailable);
 // The older separate railway portal is intentionally hidden/rebound in full
 // mode; no ordinary canonical exercise is excluded by that presentation.
 assert.ok(!unavailable.some(([id,kind])=>['entry','skill'].includes(kind)),JSON.stringify(unavailable));
});
