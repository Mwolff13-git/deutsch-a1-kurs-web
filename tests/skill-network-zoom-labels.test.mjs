import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {placeGraphLabels,zoomLabelThreshold} from '../modules/study/skill-network-labels.js';
const net=createNetwork();
const at=(width,view,focused=false,picked='a1-root')=>{
 const renderedWidth=width-26;
 const scale=Math.min(renderedWidth/940,width/810)*view.z;
 const labelScale=Math.max(1,Math.min(2.45,11/(12*scale)));
 return placeGraphLabels(net.nodes,{view,focused,picked,labelScale});
};
for(const width of [360,390]){
 test('at '+width+'px the first zoom step shows small names but the overview keeps six hubs',()=>{
   assert.equal(at(width,{x:0,y:0,z:1}).length,6);
   assert.ok(zoomLabelThreshold<=1.28&&zoomLabelThreshold>1);
   assert.ok(at(width,{x:0,y:0,z:1.28}).some(l=>net.nodes.find(n=>n.id===l.id).position));
 });
 test('at '+width+'px the two nearby learners are labelled in DE/ZH',()=>{
   const labels=at(width,{x:-209,y:-5,z:2});
   const wanted=['zug-gleiswechsel-beispiel','organisation-viertelstunde-lesen'];
   for(const id of wanted){
     const item=labels.find(l=>l.id===id);
     assert.ok(item,id+' missing');
     assert.ok(item.label[0]&&item.label[1]);
   }
   assert.ok(labels.find(l=>l.id===wanted[0]).x!==labels.find(l=>l.id===wanted[1]).x);
   assert.notEqual(labels.find(l=>l.id===wanted[0]).label[0],labels.find(l=>l.id===wanted[1]).label[0]);
 });
}
test('focused labels take precedence even where two nodes compete',()=>{
 const id='zug-gleiswechsel-beispiel',center=net.nodes.find(n=>n.id===id);
 assert.equal(at(360,{x:center.x,y:center.y,z:1},true,id)[0].id,id);
});
