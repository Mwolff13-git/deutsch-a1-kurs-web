import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root=await fs.access(new URL('../dist/inhalte/lernen/',import.meta.url)).then(()=>new URL('../dist/',import.meta.url),()=>new URL('../',import.meta.url));
const {createNetwork}=await import(new URL('modules/study/skill-network-model.js',root));
const {focusedCrossLinks,crossLinks}=await import(new URL('modules/study/skill-network-cross-links.js',root));
const {authoredRelated}=await import(new URL('modules/study/skill-network-exact-focus.js',root));
const n=createNetwork(), related=id=>focusedCrossLinks(n,id,authoredRelated(n,id));
test('each optional route exists, has both explanations and is unique',()=>{
 const seen=new Set();
 for(const [a,b,de,zh] of crossLinks){
   assert.notEqual(a,b);
   assert.equal(seen.has([a,b].sort().join(':')),false);
   seen.add([a,b].sort().join(':'));
   for(const id of [a,b]) assert.match(n.nodes.find(x=>x.id===id&&x.position)?.href??'',/^#lernweg\//);
   assert.ok(de.length>14);
   assert.match(zh,/\p{Script=Han}/u);
 }
});
test('Travel has three distinct ordered practice links; targeted connections work both ways',()=>{
 assert.deepEqual(related('unterwegs-transfer').map(x=>x.id),['zug-gleiswechsel-hoeren','zug-abfahrt-lesen','unterwegs-ab-und-bis']);
 assert.ok(related('zug-abfahrt-lesen').some(x=>x.id==='grundlagen-zeit-lesen'));
 assert.ok(related('organisation-geaenderten-termin-lesen').some(x=>x.id==='grundlagen-wochentage'));
 assert.ok(related('grundlagen-wochentage').some(x=>x.id==='organisation-geaenderten-termin-lesen'));
 assert.ok(related('einkaufen-transfer-marktbestellung').some(x=>x.id==='einkaufen-stueck-und-gewicht'));
 for(const x of n.nodes)assert.ok(related(x.id).length<=3);
 assert.equal(n.edges.length,271);
});
