import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {buildStepGroups,layoutStepGroups} from '../modules/study/network-step-groups.js';
import {stepOverviewBands,completedPinchBack,PINCH_BACK_FLOOR} from '../modules/study/network-v4-presentation.js';
import {cleanStepField,stepFieldAvailable,hitStepBand,layoutStepField,evolveStepField,panStepField,inStepClip,canGrowStepField,stepGroupCaptionDock,stepBoxInClip} from '../modules/study/network-step-field.js';
import {cleanNetworkFrame} from '../modules/study/network-v4-session.js';

const overview=JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/overview.json',import.meta.url)));
const groups=buildStepGroups(createV4Index({overview,context:{status:'none'}}).projection('steps'));
const lens=(stage,z,panX=.5,panY=0)=>({stage,z,panX,panY});

test('a boxed-in pinch can target empty space across all five bands',()=>{
 for(const width of [286,320,390,1024]){
   const frame={width,height:width<=390?350:560},base=layoutStepGroups(groups,frame);
   const bands=stepOverviewBands(base,base.completeCamera,frame);
   for(const {stage,rect} of bands){
     const p={x:rect.x+rect.w*.88,y:rect.y+rect.h*.4};
     assert.equal(hitStepBand(p,bands),stage);
     assert.equal(hitStepBand({x:p.x,y:rect.y-2},bands),null);
   }
   assert.equal(hitStepBand({x:0,y:bands[1].rect.y+4},bands),null);
 }
});

test('only the focused stage grows progressively; other stages become ordered header strips',()=>{
 for(const width of [286,320,390,1024]){
   const frame={width,height:width<=390?350:560},base=layoutStepGroups(groups,frame);
   const original=stepOverviewBands(base,base.completeCamera,frame);
   const saved=groups.groups.map(g=>[g.id,[...g.targets],[...g.members]]);
   for(const stage of [1,2,3,4,5]){
     const [small,large,max]=[1.09,1.72,3.6].map(z=>layoutStepField(base,groups,lens(stage,z),frame));
     assert.ok(small.bands[stage-1].rect.h>original[stage-1].rect.h);
     assert.ok(large.bands[stage-1].rect.h>small.bands[stage-1].rect.h);
     assert.equal(large.bands[stage-1].rect.h,max.bands[stage-1].rect.h);
     for(const [i,band] of large.bands.entries()){
       assert.ok(band.header&&band.rect.h>0&&band.rect.y>=0&&band.rect.y+band.rect.h<frame.height);
       if(i)assert.ok(band.rect.y>=large.bands[i-1].rect.y+large.bands[i-1].rect.h);
       if(i+1!==stage){
         assert.ok(band.rect.h<=27&&band.rect.h<=original[i].rect.h);
       }
     }
     const members=groups.groups.filter(g=>g.stage===stage);
     assert.deepEqual(large.groupIds,members.map(g=>g.id));
     assert.deepEqual([...large.positions.keys()],members.flatMap(g=>[g.id,...g.members]));
     assert.ok(members.some(g=>inStepClip(large.positions.get(g.id),large.clip,16)));
     assert.ok(members.some(g=>g.members.some(id=>inStepClip(large.positions.get(id),large.clip,9))));
   }
   assert.deepEqual(groups.groups.map(g=>[g.id,g.targets,g.members]),saved,'visual lens must not alter memberships/progress');
 }
});

test('initial field never hides every group or preview on a usable canvas',()=>{
 const min=1.025;
 for(const [width,height] of [[210,298],[286,320],[320,350],[390,440]]){
   const frame={width,height},base=layoutStepGroups(groups,frame);
   for(const stage of [1,2,3,4,5]){
     const from={x:width/2,y:height/2};
     const state=evolveStepField(base,groups,stage,null,min,from,from,frame);
     const field=layoutStepField(base,groups,state,frame);
     assert.ok(field,`no field at ${width}x${height}, stage ${stage}`);
     const first=groups.byGroup.get(field.groupIds[0]),p=field.positions.get(first.id);
     assert.ok(inStepClip(p,field.clip,16),'full group hit area must fit initially');
     assert.ok(p.y-19-45>=field.clip.y,'space for up to three above-dot title lines');
     assert.ok(inStepClip(field.positions.get(first.members[0]),field.clip,9),'a real preview dot must fit initially');
     assert.ok(field.bands.every(b=>b.rect.h>=18-1e-8),'all orientation headers must fit');
   }
 }
 for(const height of [207,230,250,297]){
   const frame={width:320,height};
   assert.equal(stepFieldAvailable(frame),false);
   assert.equal(layoutStepField(layoutStepGroups(groups,frame),groups,lens(3,1.72),frame),null);
 }
});

test('a visible group caption still fits horizontally at high scale and local pan',()=>{
 for(const width of [210,320,390,1024]){
   const frame={width,height:350},base=layoutStepGroups(groups,frame);
   for(const z of [1.1,2,2.5,3.6])for(const panX of [0,.25,.5,.75,1]){
     const field=layoutStepField(base,groups,lens(3,z,panX),frame);
     for(const id of field.groupIds){
       const p=field.positions.get(id);
       if(!inStepClip(p,field.clip,16)||p.y-64<field.clip.y)continue;
       const dock=stepGroupCaptionDock(p,field.clip,field.cellWidth);
       assert.ok(dock.width>=74,'caption too narrow to carry bilingual words');
       assert.ok(Math.abs(dock.x-p.x)<=32&&Math.abs(dock.x-p.x)<dock.width/2,'caption detached from dot');
       assert.ok(stepBoxInClip({x:dock.x-dock.width/2,y:p.y-64,w:dock.width,h:45},field.clip));
     }
   }
 }
});

test('local spread/pan remains bounded, directional and reversible, unlike camera navigation',()=>{
 const frame={width:320,height:350},base=layoutStepGroups(groups,frame),p={x:160,y:176};
 const start=evolveStepField(base,groups,3,null,1.73,p,p,frame);
 assert.equal(start.stage,3);
 assert.equal(evolveStepField(base,groups,3,null,1,p,{x:180,y:177},frame),null);
 const grown=evolveStepField(base,groups,3,start,20,p,p,frame);
 assert.equal(canGrowStepField(grown),false);
 const layout=layoutStepField(base,groups,grown,frame);
 const right=panStepField(grown,layout,-99999,-99999);
 const left=panStepField(right,layout,99999,99999);
 assert.equal(right.panX,1);assert.equal(right.panY,1);
 assert.equal(left.panX,0);assert.equal(left.panY,0);
 assert.equal(evolveStepField(base,groups,3,grown,.1,p,p,frame),null);
 assert.equal(stepFieldAvailable({width:320,height:144}),false);
 assert.equal(layoutStepField(base,groups,grown,{width:320,height:144}),null);
});

test('session keeps only valid bounded field data on the steps overview',()=>{
 const source={mode:'steps',focus:'a1-root',level:1,camera:{x:0,y:0,z:1},viewport:{width:320,height:342},stepField:lens(4,1.7)};
 assert.deepEqual(cleanNetworkFrame(source).stepField,source.stepField);
 for(const patch of [{mode:'themes'},{level:2},{focus:'step:somewhere'},
   {stepField:lens(0,1.7)},{stepField:lens(4,1)},{stepField:lens(4,8)},{stepField:lens(4,1.7,10)},
   {stepField:lens(4,1.7,NaN)}]){
   assert.equal(cleanNetworkFrame({...source,...patch}).stepField,undefined);
 }
 assert.deepEqual(cleanStepField({...source.stepField,answer:'discard me'}),source.stepField);
});

test('deeper pinch buffer waits for cumulative contraction beyond fit, not a pan or cancellation',()=>{
 const branchFit=1.25,action={pinch:true,branchFit,ratio:.85};
 assert.equal(completedPinchBack(action,branchFit*.85),false);
 assert.equal(completedPinchBack(action,branchFit*.85**2),false);
 assert.equal(completedPinchBack(action,branchFit*.85**3),true);
 assert.equal(completedPinchBack({...action,cancelled:true},branchFit*PINCH_BACK_FLOOR),false);
 assert.equal(completedPinchBack({...action,ratio:1},branchFit*PINCH_BACK_FLOOR),false);
});
