import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spreadAt,spreadPoint,fitSpreadZoom} from '../modules/study/skill-network-spread.js';
import {pinchMap,panMap,nearbyMapNodes} from '../modules/study/skill-network-gestures.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {placeGraphLabels} from '../modules/study/skill-network-labels.js';
const frame={left:8,top:22,width:334,height:420};
const scale=v=>Math.min(frame.width/940,frame.height/810)*v.z;
const world=(v,p)=>({x:v.x+(p.x-frame.left-frame.width/2)/(scale(v)*spreadAt(v.z)),
                     y:v.y+(p.y-frame.top-frame.height/2)/(scale(v)*spreadAt(v.z))});
const close=(a,b)=>assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.001);
const {nodes,edges}=createNetwork();
test('overview unchanged and detail spreads all positions without enlarging dot radii',()=>{
 assert.equal(spreadAt(.75),1);assert.equal(spreadAt(1),1);
 assert.ok(spreadAt(1.28)>1.5&&spreadAt(2)>2.15&&spreadAt(4)<2.5);
 assert.deepEqual(spreadPoint({x:19,y:-2},spreadAt(1)),{x:19,y:-2});
 assert.deepEqual([nodes.length,edges.length],[118,271]);
});
test('pinch under an off-center moving finger midpoint stays anchored in both directions',()=>{
 const before=[{x:30,y:40},{x:130,y:100}], after=[{x:21,y:28},{x:189,y:130}];
 const mid=([a,b])=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
 const initial={x:31,y:-52,z:1.12}, next=pinchMap(initial,frame,before,after,spreadAt);
 close(world(initial,mid(before)),world(next,mid(after)));
 const back=pinchMap(next,frame,after,before,spreadAt);
 close(initial,back);assert.ok(Math.abs(initial.z-back.z)<.001);
 const drag=panMap(next,frame,before[0],after[0],spreadAt);
 close(world(next,before[0]),world(drag,after[0]));
});
test('opening a specific step keeps the existing neighbors in frame via inverse scale',()=>{
 for(const wanted of [1,1.28,1.9,2.38,2.85]){
   const z=fitSpreadZoom(wanted);
   assert.ok(Math.abs(z*spreadAt(z)-wanted)<.00001);
 }
});
test('the crowded pair is separated by over 90px at 2x, with two bilingual labels and two exact hits',()=>{
 const ids=['zug-gleiswechsel-beispiel','organisation-viertelstunde-lesen'];
 const center=ids.map(id=>nodes.find(n=>n.id===id));
 const k=spreadAt(2), original={x:(center[0].x+center[1].x)/2,y:(center[0].y+center[1].y)/2,z:2};
 const view={...original,...spreadPoint(original,k)}, projected=nodes.map(n=>({...n,...spreadPoint(n,k)}));
 for(const width of [360,390]){
   const px=(width-26)/940*view.z;
   const labels=placeGraphLabels(projected,{view,picked:'a1-root',labelScale:Math.max(1,Math.min(2.45,11/(12*px)))});
   for(const id of ids)assert.equal(labels.find(l=>l.id===id)?.label.filter(Boolean).length,2,id);
   const positions=projected.map(n=>({...n,x:(n.x-view.x)*px,y:(n.y-view.y)*px}));
   const pair=ids.map(id=>positions.find(n=>n.id===id));
   assert.ok(Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y)>90);
   for(const target of pair)assert.deepEqual(nearbyMapNodes(target,positions).map(n=>n.id),[target.id]);
 }
});

