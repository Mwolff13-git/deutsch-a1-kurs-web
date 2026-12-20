import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {placeGraphLabels} from '../modules/study/skill-network-labels.js';

const graph=createNetwork();
const root={x:0,y:0,z:1};
test('the real overview spreads all learning nodes with no starting clipping',()=>{
 assert.equal(graph.nodes.length,1+graph.groups.length+graph.groups.reduce((sum,group)=>sum+group.steps.length,0));
 let min=Infinity;
 for(const [i,a] of graph.nodes.entries()){
   assert.ok(Math.abs(a.x)<455&&Math.abs(a.y)<390,a.id);
   for(const b of graph.nodes.slice(i+1))min=Math.min(min,Math.hypot(a.x-b.x,a.y-b.y));
 }
 assert.ok(min>=51.9,'min clearance '+min);
});
test('overview keeps six hub labels and zoom reveals small learning labels without focus',()=>{
 const overview=placeGraphLabels(graph.nodes,{focused:false,picked:'a1-root',view:root});
 assert.equal(overview.length,6);
 const target=graph.nodes.find(n=>n.id==='zug-halb');
 const view={x:target.x,y:target.y,z:2.3};
 const zoomed=placeGraphLabels(graph.nodes,{focused:false,picked:'a1-root',view});
 assert.ok(zoomed.some(n=>graph.nodes.find(a=>a.id===n.id).kind==='step'));
 assert.deepEqual(zoomed,placeGraphLabels(graph.nodes,{focused:false,picked:'a1-root',view}));
 const bilingual=placeGraphLabels(graph.nodes.map(n=>({...n,displayTitle:[n.title[0],n.title[1]||'学习步骤']})),{focused:false,picked:'a1-root',view});
 assert.ok(bilingual.some(n=>graph.nodes.find(a=>a.id===n.id).kind==='step'&&n.label[1]));
});
test('the crowded test pair has more than 40px separation at 2x on a 360px screen',()=>{
 const a=graph.nodes.find(n=>n.id==='zug-gleiswechsel-beispiel');
 const b=graph.nodes.find(n=>n.id==='organisation-viertelstunde-lesen');
 assert.ok(Math.hypot(a.x-b.x,a.y-b.y)*(334/940)*2>40);
 assert.deepEqual([graph.nodes.length,graph.edges.length],[118,271]);
});
