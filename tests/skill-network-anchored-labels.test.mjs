import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {spreadAt,spreadPoint} from '../modules/study/skill-network-spread.js';
import {placeGraphLabels,mapDotRadius} from '../modules/study/skill-network-labels.js';
const graph=createNetwork();
const isStep=n=>!!n.position;
const viewAt=(width,view,source=graph.nodes,options={})=>{
 const k=spreadAt(view.z),scale=(width-26)/940*view.z;
 const labelScale=Math.max(1,Math.min(2.45,11/(12*scale)));
 const projected=source.map(n=>({...n,...spreadPoint(n,k)}));
 const labels=placeGraphLabels(projected,{picked:'a1-root',view:{...view,...spreadPoint(view,k)},labelScale,...options});
 return {projected,labels,labelScale,scale};
};
test('six hubs and bounded zoom, including the first step on both narrow layouts',()=>{
 for(const width of [360,390]){
   assert.equal(viewAt(width,{x:0,y:0,z:1}).labels.length,6);
   const first=viewAt(width,{x:0,y:0,z:1.28}).labels;
   assert.ok(first.some(l=>isStep(graph.nodes.find(n=>n.id===l.id))));
 }
});
test('the named dense pair stays bilingual and directly attached without leaders',()=>{
 const ids=['zug-gleiswechsel-beispiel','organisation-viertelstunde-lesen'];
 const [a,b]=ids.map(id=>graph.nodes.find(n=>n.id===id));
 const view={x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:2};
 for(const width of [360,390,1100]){
   const {projected,labels,labelScale:s,scale}=viewAt(width,view);
   const [pa,pb]=ids.map(id=>projected.find(n=>n.id===id));
   assert.ok(Math.hypot(pa.x-pb.x,pa.y-pb.y)*scale>145);
   for(const n of [pa,pb]){
     const l=labels.find(x=>x.id===n.id);
     assert.ok(l?.label[0]&&l?.label[1],width+' '+n.id);
     assert.ok(l.align==='start'||l.align==='end');
     assert.ok(Math.abs(Math.abs(l.x-n.x)-(mapDotRadius(n)+8*s))<.00001);
     assert.ok(Math.abs(l.y-n.y+3*s)<.00001);
     assert.equal(Object.hasOwn(l,'leader'),false);
   }
 }
});
test('wide measured labels defer the competing name instead of jumping away',()=>{
 const a={id:'a',x:0,y:0,position:1,group:'x',kind:'step',title:['Alpha','甲']},
       b={...a,id:'b',x:-53,title:['Beta','乙']};
 const narrow=viewAt(360,{x:0,y:0,z:1.5},[a,b],{picked:'a',measure:()=>14}).labels;
 const wide=viewAt(360,{x:0,y:0,z:1.5},[a,b],{picked:'a',measure:()=>150}).labels;
 assert.deepEqual(narrow.map(n=>n.id),['a','b']);assert.deepEqual(wide.map(n=>n.id),['a']);
 assert.equal(narrow[0].x,wide[0].x);
});
test('the right edge uses the opposite side directly adjacent to its dot',()=>{
 const n={id:'c',x:157,y:0,position:1,group:'x',kind:'step',title:['C','丙']};
 const out=placeGraphLabels([n],{picked:'c',view:{x:0,y:0,z:2.8},measure:()=>48});
 assert.equal(out[0]?.align,'end');
 assert.ok(Math.abs(n.x-out[0].x-(mapDotRadius(n)+8))<.001);
});

