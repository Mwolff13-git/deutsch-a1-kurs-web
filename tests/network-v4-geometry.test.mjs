import assert from 'node:assert/strict';
import test from 'node:test';
import {NETWORK_LAYOUT,layoutGraph,stepPrerequisiteConflicts} from '../modules/study/network-v4-layout.js';
import {constrainCamera,fitCamera,focusCamera,fromScreen,panCamera,pinchCamera,toScreen,zoomCamera} from '../modules/study/network-v4-camera.js';

const root={id:'A1',kind:'root'}, theme=i=>({id:'t'+i,kind:'theme',order:i});
const skill=(id,stage,subrank=0)=>({id,kind:'skill',stage,subrank});
const radial=p=>Math.hypot(p.x,p.y);
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,`${a} is not within ${e} of ${b}`);
const same=(a,b)=>{near(a.x,b.x);near(a.y,b.y);};
const p=(model,id)=>model.positions.get(id);
const widths=[{width:320,height:650},{width:390,height:570},{width:1024,height:680}];
const theming=(nodes,edges=[],extra={})=>layoutGraph({mode:'themes',rootId:root.id,nodes,edges,...extra});
const staging=(nodes,edges=[],extra={})=>layoutGraph({mode:'steps',rootId:root.id,nodes,edges,...extra});

test('variable theme count and a single fixed A1 at origin',()=>{
  for(const n of [0,1,3,7,10,12]){
    const hubs=Array.from({length:n},(_,i)=>theme(i));
    const result=theming([root,...hubs]);
    assert.deepEqual(p(result,root.id),{x:0,y:0});
    assert.equal(result.positions.size,n+1);
    for(const h of hubs){
      near(radial(p(result,h.id)),radial(p(result,hubs[0].id)));
      assert.ok(radial(p(result,h.id))+1e-7>=NETWORK_LAYOUT.anchorMinRadius);
    }
    assert.equal(new Set(hubs.map(h=>JSON.stringify(p(result,h.id)))).size,n);
    assert.deepEqual(theming([root,...hubs.reverse()]),result);
  }
  assert.deepEqual(theming([]).bounds,{minX:-1,minY:-1,maxX:1,maxY:1});
});

test('k counts distinct eligible themes; radial bands, reserved A1 and fixed equal-radius anchors',()=>{
  const hubs=Array.from({length:10},(_,i)=>theme(i));
  const nodes=[root,...hubs,{id:'one',kind:'subtopic',themeIds:['t3','t3','not-here']},
    {id:'two',kind:'package',themeIds:['t1','t3']},
    {id:'three',kind:'entry',themeIds:['t1','t3','t5']},
    {id:'ten',kind:'tool',themeIds:hubs.map(h=>h.id)}];
  const edges=hubs.map(h=>({a:'one',b:h.id,kind:'candidate',confirmed:false}));
  const result=theming(nodes,edges);
  const r=id=>radial(p(result,id));
  assert.ok(r('one')>r('t3') && r('t3')>r('two') && r('two')>r('three') && r('three')>r('ten'));
  assert.ok(r('ten')>NETWORK_LAYOUT.reserve);
  for(const h of hubs) near(r(h.id),r('t3'));
  assert.deepEqual(theming(nodes,[]),result);
  assert.deepEqual(theming([...nodes].reverse(),[...edges].reverse()),result);
  const inner=Math.abs(Math.atan2(p(result,'one').y,p(result,'one').x)-
    Math.atan2(p(result,'t3').y,p(result,'t3').x));
  assert.ok(inner<Math.PI/10+1e-7);
});

test('reviewed context bridges are attracted inside while ownership and unreviewed preferences stay outside',()=>{
  const hubs=Array.from({length:10},(_,i)=>theme(i));
  const part=(id,owner,peer,weight=1)=>({id,kind:'subtopic',themeIds:[owner],
    layoutThemeIds:[owner,peer],layoutAffinity:{[peer]:weight}});
  const a=part('a','t0','t2'),b=part('b','t2','t0'),outside=part('outside','t0','t4');
  const set=[root,...hubs,a,b,outside];
  const shared={id:'real',a:a.id,b:b.id,kind:'v4-shared-context',weight:.7,supportCount:2};
  const fake={id:'draft',a:outside.id,b:b.id,kind:'v4-shared-context',confirmed:false};
  const layout=theming(set,[shared,fake]), noEvidence=theming(set,[fake]);
  const r=(g,id)=>radial(p(g,id));
  const angle=(g,id)=>Math.atan2(p(g,id).y,p(g,id).x);
  assert.ok(r(layout,'a')<r(layout,'t0') && r(layout,'b')<r(layout,'t2'));
  assert.ok(r(layout,'a')>NETWORK_LAYOUT.reserve && r(layout,'outside')>r(layout,'t0'));
  assert.ok(angle(layout,'a')>angle(layout,'t0')&&angle(layout,'a')<angle(layout,'t2'));
  assert.ok(angle(layout,'b')>angle(layout,'t0')&&angle(layout,'b')<angle(layout,'t2'));
  assert.ok(r(noEvidence,'a')>r(noEvidence,'t0')&&r(noEvidence,'b')>r(noEvidence,'t2'));
  assert.deepEqual(a.themeIds,['t0']);
  assert.deepEqual(layout,theming([...set].reverse(),[fake,shared]));
  for(const h of hubs)near(r(layout,h.id),r(layout,'t0'));
  assert.deepEqual(p(layout,root.id),{x:0,y:0});
  for(const frame of widths){
    const cam=fitCamera(layout.bounds,frame);
    for(const n of set){
      const screen=toScreen(p(layout,n.id),cam,frame);
      assert.ok(screen.x>=0&&screen.x<=frame.width&&screen.y>=0&&screen.y<=frame.height);
    }
  }
});
test('bridge springs can move radii inside their reserved collision band',()=>{
  const hubs=Array.from({length:10},(_,i)=>theme(i));
  const shared=(weight,restLength)=>({a:'a',b:'b',kind:'v4-shared-context',weight,restLength});
  const nodes=[root,...hubs,
    {id:'a',kind:'subtopic',themeIds:['t0'],layoutThemeIds:['t0','t4'],layoutAffinity:{t4:0.55}},
    {id:'b',kind:'subtopic',themeIds:['t4'],layoutThemeIds:['t4','t0'],layoutAffinity:{t0:0.42}}];
  const pulled=theming(nodes,[shared(1,10)]),pushed=theming(nodes,[shared(1,500)]);
  assert.notEqual(radial(p(pulled,'a')),radial(p(pushed,'a')));
  for(const model of [pulled,pushed]){
    const a=p(model,'a'),b=p(model,'b');
    assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>2*Math.hypot(20,20));
    assert.ok(radial(a)<radial(p(model,'t0'))&&radial(b)<radial(p(model,'t4')));
  }
});

test('large imbalanced theme branch stays in its sector with nonoverlapping geometry',()=>{
  const hubs=Array.from({length:10},(_,i)=>theme(i));
  const nodes=[root,...hubs,...Array.from({length:128},(_,i)=>({
    id:'s'+i,kind:'subtopic',themeIds:['t0'],width:100,height:40
  }))];
  const result=theming(nodes);
  const placed=nodes.slice(11).map(n=>p(result,n.id));
  assert.ok(placed.some(q=>Math.abs(q.y)>570));
  for(const q of placed){
    assert.ok(Math.abs(Math.atan2(q.y,q.x)+Math.PI/2)<=Math.PI/10+1e-7);
    assert.ok(radial(q)>radial(p(result,'t0')));
    assert.ok(q.x-50>=result.bounds.minX-1e-7 && q.y-20>=result.bounds.minY-1e-7);
  }
  for(let i=0;i<placed.length;i++)for(let j=i+1;j<placed.length;j++){
    assert.ok(Math.hypot(placed[i].x-placed[j].x,placed[i].y-placed[j].y)>2*Math.hypot(50,20));
  }
});

test('confirmed relationships affect angles without breaking radius; local focus explicit',()=>{
  const hubs=Array.from({length:3},(_,i)=>theme(i));
  const nodes=[root,...hubs,{id:'a',kind:'subtopic',themeIds:['t0','t1']},
    {id:'b',kind:'subtopic',themeIds:['t1','t2']},{id:'c',kind:'skill',themeIds:['t2']}];
  const edges=[{a:'a',b:'b',kind:'related',restLength:20,weight:0.7}];
  const global=theming(nodes,edges), noSpring=theming(nodes,[]);
  near(radial(p(global,'a')),radial(p(noSpring,'a')));
  assert.notDeepEqual(p(global,'a'),p(noSpring,'a'));
  const local=theming(nodes,edges,{local:true,focusId:'a'});
  assert.deepEqual(p(local,'a'),{x:0,y:0});
  assert.ok(radial(p(local,'b'))<radial(p(local,'c')));
  assert.deepEqual(theming(nodes,edges),global);
  assert.throws(()=>theming(nodes,edges,{local:true,focusId:'not-a-real-node'}),/exact focus/);
});

test('five steps order lexicographically, tied nodes have distinct parallel positions',()=>{
  const nodes=[root,skill('A',1,100),skill('B',2,0),skill('C',2,0),
    skill('D',2,1),skill('E',3),skill('F',4),skill('G',5)];
  const edges=[{a:'A',b:'B',kind:'prerequisite'},{a:'B',b:'D',kind:'prerequisite'},
    {a:'C',b:'E',kind:'sequence'},{a:'G',b:'A',kind:'transfer'}];
  const result=staging(nodes,edges);
  const chain=[root.id,'A','B','D','E','F','G'].map(id=>p(result,id).y);
  for(let i=1;i<chain.length;i++)assert.ok(chain[i]>chain[i-1]);
  near(p(result,'B').y,p(result,'C').y);
  assert.notEqual(p(result,'B').x,p(result,'C').x);
  assert.deepEqual(staging([...nodes].reverse(),[...edges].reverse()),result);
  assert.deepEqual(stepPrerequisiteConflicts({rootId:root.id,nodes,edges}),[]);
  assert.deepEqual(stepPrerequisiteConflicts({rootId:root.id,nodes,edges:[
    ...edges,{a:'F',b:'B',kind:'prerequisite'}]}),[{a:'F',b:'B',reason:'non-increasing-rank'}]);
});

test('step detail centers the exact step, preceding ranks above and following below',()=>{
  const nodes=[root,skill('before',2,2),skill('focus',3,0),skill('same',3,0),
    skill('next',3,1),skill('later',4,0),{id:'context',kind:'entry'}];
  const edges=[{a:'before',b:'focus',kind:'prerequisite'},{a:'focus',b:'next',kind:'prerequisite'}];
  const result=staging(nodes,edges,{local:true,focusId:'focus'});
  assert.deepEqual(p(result,'focus'), {x:0,y:0});
  assert.ok(p(result,'before').y<0 && p(result,'next').y>0);
  assert.ok(p(result,'later').y>p(result,'next').y);
  assert.equal(p(result,'same').y,0);
  assert.equal(p(result,'context').y,0);
  assert.ok(p(result,'same').x*p(result,'context').x<0);
});

const bounds={minX:-1550,minY:-1080,maxX:2150,maxY:1990};
test('overview camera fits true bounds and projections round-trip at desktop and 320/390px',()=>{
  for(const frame of widths){
    const camera=fitCamera(bounds,frame);
    for(const q of [{x:bounds.minX,y:bounds.minY},{x:bounds.maxX,y:bounds.maxY},{x:27,y:1960}]){
      const screen=toScreen(q,camera,frame);
      same(fromScreen(screen,camera,frame),q);
      assert.ok(screen.x>=0 && screen.x<=frame.width && screen.y>=0 && screen.y<=frame.height);
    }
  }
});

test('edge focus stays centered across resize and cannot hit old fixed +/-570 bounds',()=>{
  const point={x:2150,y:1990},initial=fitCamera(bounds,widths[2]);
  const focused=focusCamera(point,initial,widths[2],bounds);
  assert.deepEqual({x:focused.x,y:focused.y},point);
  for(const frame of widths){
    const current=constrainCamera(focused,frame,bounds);
    same(toScreen(point,current,frame),{x:frame.width/2,y:frame.height/2});
  }
  const oversized=panCamera(focused,{x:-1e8,y:-1e8},widths[2],bounds);
  near(oversized.x,bounds.maxX+widths[2].width/(2*focused.z));
  near(oversized.y,bounds.maxY+widths[2].height/(2*focused.z));
});

test('pan, single-anchor zoom and moving two-finger pinch preserve intended pivot',()=>{
  const f=widths[0],cam=fitCamera(bounds,f),point={x:45,y:86};
  const zoom=zoomCamera(cam,1.8,point,f,bounds);
  same(fromScreen(point,zoom,f),fromScreen(point,cam,f));
  const delta={x:18,y:-29};
  const moved=panCamera(cam,delta,f,bounds);
  same(toScreen(fromScreen(point,cam,f),moved,f),{x:point.x+delta.x,y:point.y+delta.y});
  const before=[{x:60,y:130},{x:140,y:130}],after=[{x:74,y:155},{x:214,y:155}];
  const result=pinchCamera(cam,before,after,f,bounds);
  same(fromScreen({x:144,y:155},result,f),fromScreen({x:100,y:130},cam,f));
  near(result.z,cam.z*1.75);
});
