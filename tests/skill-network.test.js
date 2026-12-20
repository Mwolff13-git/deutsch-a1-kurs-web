import test from 'node:test';
import assert from 'node:assert/strict';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {skillPaths} from '../modules/study/skill-tree-data.js';
import {pilotSteps} from '../modules/study/rail-pilot-data.js';
test('skill network includes every original step once and connects all nodes', ()=>{
 const {nodes,edges,groups}=createNetwork();
 const ids=new Set(nodes.map(n=>n.id));
 assert.equal(groups.length,6);
 assert.equal(ids.size,nodes.length);
 assert.equal(nodes.filter(n=>n.position).length,skillPaths.reduce((sum,g)=>sum+g.steps.length,0)+pilotSteps.length);
 for(const {a,b} of edges){assert.ok(ids.has(a));assert.ok(ids.has(b));assert.notEqual(a,b)}
 const known=new Set(['a1-root']);while(true){const size=known.size;for(const {a,b} of edges){if(known.has(a))known.add(b);if(known.has(b))known.add(a)}if(known.size===size)break}
 assert.equal(known.size,nodes.length);
 assert.ok(edges.some(e=>e.kind==='relation'&&e.a.startsWith('grundlagen')&&e.b.startsWith('zug-')));
 for(const n of nodes)assert.match(n.href,/^#lernweg\//);
});
