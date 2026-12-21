import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root=await fs.access(new URL('../inhalte/lernen/',import.meta.url)).then(()=>new URL('../',import.meta.url),()=>new URL('../',import.meta.url));
const {createNetwork}=await import(new URL('modules/study/skill-network-model.js',root));
const {anchoredRoot,fanPositions}=await import(new URL('modules/study/skill-network-course-detail-map.js',root));
const {searchCourse,sequenceFor}=await import(new URL('modules/study/skill-network-workflow.js',root));
const {isExamSet}=await import(new URL('modules/study/exam-network-policy.js',root));
const network=createNetwork();
const rows=JSON.parse(await fs.readFile(new URL('inhalte/lernen/lernnetz-suche.json',root),'utf8'));
const {sets}=JSON.parse(await fs.readFile(new URL('inhalte/lernen/katalog.json',root),'utf8'));
test('curated route excludes hierarchy and reuse edges',()=>{
 const route=sequenceFor(network,'organisation');
 assert.ok(route.nodes.length>2);
 assert.equal(route.edges.size,route.nodes.length-1);
 assert.ok([...route.edges].every((e,i)=>e.kind==='sequence'&&e.a===route.nodes[i].id&&e.b===route.nodes[i+1].id));
 const target=route.nodes.at(-2).id;
 assert.equal(sequenceFor(network,target).nodes.at(-1).id,target);
});
test('German and Chinese synonyms include the same exact exercise node',()=>{
 const id=JSON.stringify(['finder-24','a1-alltag-o02']);
 for(const q of ['Gleiswechsel','换站台']){
   const hit=searchCourse(rows,q,100).items.find(r=>r.id===id);assert.ok(hit,q);
   assert.deepEqual(hit.path,['zug','notices-1','finder-24']);
 }
 assert.equal(new Set(rows.map(row=>row.id)).size,sets.filter(set=>!isExamSet(set)).reduce((sum,set)=>sum+set.count,0));
 assert.ok(rows.every(r=>r.path.length>=3&&r.path.length<=4&&!('correct' in r)));
});
test('anchor uses original position on all expected viewport widths',()=>{
 for(const w of [320,375,850]){
   const root=fanPositions(w,336,8).root;
   const anchor={x:w*.67,y:233};
   const point=anchoredRoot(root,anchor,w);
   assert.deepEqual([point.x,point.y],[anchor.x,anchor.y]);
   assert.equal(anchoredRoot(root,null,w),root);
 }
});
