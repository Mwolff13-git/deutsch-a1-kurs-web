import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const root=await fs.access(new URL('../dist/',import.meta.url)).then(()=>new URL('../dist/',import.meta.url),()=>new URL('../',import.meta.url));
const load=p=>import(new URL('modules/study/'+p+'.js',root));
const {verbBacklinks,referenceAt}=await load('skill-network-reference-zoom');
const {createNetwork}=await load('skill-network-model');
const {directVerbAssignment}=await load('skill-network-direct-verb-data');
const {verbRecommendations}=await load('skill-network-verb-module');
const skills=new Map(createNetwork().nodes.filter(x=>x.position).map(x=>[x.id,x]));
test('the verb being practiced can become the center with original and additional learning links',()=>{
 const links=verbBacklinks('verb:bestellen',skills,directVerbAssignment,verbRecommendations,'einkaufen-transfer-marktbestellung');
 assert.deepEqual(links.slice(0,2),[{id:'einkaufen-obst-bestellen',kind:'fixed'},{id:'einkaufen-transfer-marktbestellung',kind:'reference'}]);
 assert.equal(new Set(links.map(x=>x.id)).size,links.length);
 assert.ok(verbBacklinks('grammar:ort-zeit',skills,directVerbAssignment,verbRecommendations).every(x=>x.kind==='reference'));
});
test('only a targeted cross reference triggers zoom, not background or outside UI',()=>{
 const n={dataset:{referenceZoom:'verb:bestellen'}},scope={contains:x=>x===n};
 const hit={closest:s=>s==='[data-reference-zoom]'?n:null};
 assert.equal(referenceAt(hit,scope),'verb:bestellen');
 assert.equal(referenceAt({closest:()=>null},scope),null);
 assert.equal(referenceAt(hit,{contains:()=>false}),null);
 assert.equal(referenceAt(null,scope),null);
});
