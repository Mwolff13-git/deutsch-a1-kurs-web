import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root=await fs.access(new URL('../dist/inhalte/lernen/',import.meta.url)).then(()=>new URL('../dist/',import.meta.url),()=>new URL('../',import.meta.url));
const {createNetwork}=await import(new URL('modules/study/skill-network-model.js',root));
const {pickBaseZoomTarget,authoredRelated}=await import(new URL('modules/study/skill-network-exact-focus.js',root));
test('point/label identity takes precedence over a selected sibling and remote background does not pick a step',()=>{
 const items=[{id:'unterwegs-transfer',x:87,y:92},{id:'einkaufen-transfer-marktbestellung',x:150,y:150},{id:'unterwegs',x:145,y:55}];
 assert.equal(pickBaseZoomTarget({x:89,y:93},items,{selected:'unterwegs'}),'unterwegs-transfer');
 assert.equal(pickBaseZoomTarget({x:99,y:80},items,{direct:'einkaufen-transfer-marktbestellung'}),'einkaufen-transfer-marktbestellung');
 assert.equal(pickBaseZoomTarget({x:20,y:16},items,{selected:'unterwegs'}),null);
 assert.equal(pickBaseZoomTarget(null,items,{selected:'einkaufen-transfer-marktbestellung'}),'einkaufen-transfer-marktbestellung');
});
test('cross-links are existing relation edges, no sequence or membership edges',()=>{
 const n=createNetwork();
 assert.deepEqual(authoredRelated(n,'unterwegs-transfer').map(s=>s.id),['zug-gleiswechsel-hoeren']);
 assert.deepEqual(authoredRelated(n,'einkaufen-transfer-marktbestellung').map(s=>s.id),['einkaufen-stueck-und-gewicht']);
 const needle=n.nodes.find(x=>x.id==='unterwegs-transfer');
 assert.equal(needle.href,'#lernweg/faehigkeiten/unterwegs/unterwegs-transfer');
});
