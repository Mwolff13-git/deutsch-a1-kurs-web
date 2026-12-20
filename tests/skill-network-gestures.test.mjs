import {test} from 'node:test';
import assert from 'node:assert/strict';
import {panMap,pinchMap,mapGesture,nearbyMapNodes} from '../modules/study/skill-network-gestures.js';

const frame={left:10,top:20,width:470,height:810};
const initial={x:0,y:0,z:1};
const p=(x,y=425)=>({x,y});
const mapX=(px,view)=>view.x+(px-(frame.left+frame.width/2))/(.5*view.z);
test('drag crosses a cumulative six pixel threshold and suppresses a tap',()=>{
 const g=mapGesture();g.begin(1,p(100));
 assert.equal(g.move(1,p(106),initial,frame),initial);
 const next=g.move(1,p(111),initial,frame);
 assert.deepEqual(next,{x:-22,y:0,z:1});
 assert.deepEqual(g.end(1,p(111)),{tap:false,remaining:0});
});
test('off-center pinch keeps same world anchor, including translating midpoint',()=>{
 const next=pinchMap(initial,frame,[p(100),p(140)],[p(80),p(160)]);
 assert.equal(next.z,2);
 assert.equal(mapX(120,next),mapX(120,initial));
 const translated=pinchMap(initial,frame,[p(100),p(140)],[p(100),p(180)]);
 assert.equal(mapX(140,translated),mapX(120,initial));
});
test('pinch transitioning from two to one finger has no jump or accidental tap',()=>{
 const g=mapGesture();g.begin(1,p(100));g.begin(2,p(140));
 const next=g.move(2,p(180),initial,frame);
 assert.deepEqual(g.end(1,p(100)),{tap:false,remaining:1});
 assert.equal(g.move(2,p(180),next,frame),next);
 assert.deepEqual(g.move(2,p(185),next,frame),panMap(next,frame,p(180),p(185)));
 assert.deepEqual(g.end(2,p(185)),{tap:false,remaining:0});
});
test('cancellation never opens and a fresh gesture can tap',()=>{
 const g=mapGesture();g.begin(1,p(100));g.begin(2,p(140));
 assert.deepEqual(g.end(1,p(100),{cancel:true}),{tap:false,remaining:1});
 assert.deepEqual(g.end(2,p(140)),{tap:false,remaining:0});
 assert.equal(g.end(2,p(140)),null);
 g.begin(3,p(120));
 assert.equal(g.end(3,p(123)).tap,true);
});
test('true nearby ties have stable choices; a clear center hit and distant node do not',()=>{
 const candidates=[{id:'b',...p(110)},{id:'a',...p(100)},{id:'far',...p(154)}];
 assert.deepEqual(nearbyMapNodes(p(105),candidates).map(n=>n.id),['a','b']);
 assert.deepEqual(nearbyMapNodes(p(100),candidates).map(n=>n.id),['a']);
 assert.deepEqual(nearbyMapNodes(p(200),candidates),[]);
});
test('view stays bounded at minimum/maximum zoom and pan limits',()=>{
 assert.equal(pinchMap(initial,frame,[p(100),p(102)],[p(50),p(400)]).z,4);
 assert.equal(pinchMap(initial,frame,[p(50),p(400)],[p(100),p(102)]).z,.75);
 assert.equal(panMap(initial,frame,p(900),p(0)).x,570);
});
