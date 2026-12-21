import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const root=await fs.access(new URL('../dist/inhalte/lernen/',import.meta.url)).then(()=>new URL('../dist/',import.meta.url),()=>new URL('../',import.meta.url));
const {entryLinks,hasEntryLinks,entryCrossLinks,entryBranch}=await import(new URL('modules/study/skill-network-entry-links.js',root));
const {createNetwork}=await import(new URL('modules/study/skill-network-model.js',root));
const {createCourseZoom,entriesInZoom}=await import(new URL('modules/study/skill-network-course-zoom-model.js',root));
const {entryKey}=await import(new URL('modules/study/skill-network-catalog-model.js',root));
const load=async path=>JSON.parse(await fs.readFile(new URL('inhalte/lernen/'+path,root),'utf8'));
const {sets}=await load('katalog.json');
const pathTree=createCourseZoom(sets,createNetwork());
const nodes=new Map();
function visit(node){
 if(node.range){const rows=nodes.get(node.set.id)??[];rows.push(node);nodes.set(node.set.id,rows);}
 node.children.forEach(visit);
}
visit(pathTree);
const entriesBySet=new Map(await Promise.all([...new Set(entryLinks.flatMap(([a,b])=>[a[0],b[0]]))].map(async name=>{
 const set=sets.find(s=>s.id===name);
 assert.ok(set,name);
 const {entries}=await load('sets/'+set.file);
 return [name,nodes.get(name).flatMap(node=>entriesInZoom(node,entries))];
})));
test('all 19 reviewed pairs are unique and each endpoint is an exact reachable course leaf',()=>{
 assert.equal(entryLinks.length,19);
 const seen=new Set();
 for(const [a,b,de,zh] of entryLinks){
   const k=[a.join('/'),b.join('/')].sort().join('→');
   assert.ok(!seen.has(k));seen.add(k);
   assert.notDeepEqual(a,b);assert.ok(de.length>5);assert.match(zh,/\p{Script=Han}/u);
   for(const target of [a,b]){
     const id=entryKey(...target),entry=entriesBySet.get(target[0]).find(row=>row.id===id);
     assert.ok(hasEntryLinks(id));assert.ok(entry,target.join('/'));
     const set=sets.find(s=>s.id===target[0]);
     assert.equal(entry.href,'./#'+set.area+'/'+target.join('/'));
     const {item,items}=entryBranch(entry);
     assert.equal(item.href,null);assert.equal(items[0].href,entry.href);
     assert.ok(items.length>1&&items.length<=4);
     assert.ok(items.slice(1).every(x=>x.relation&&!x.href));
   }
 }
});
test('cross-links are bidirectional; exam-related suggestions are opt-in for the standalone network',()=>{
 for(const [a,b,,,review] of entryLinks){
   for(const [src,dst] of [[a,b],[b,a]]){
     const source=entryKey(...src),target=entryKey(...dst);
     const graph=entryCrossLinks(source,{allowReview:true});
     assert.ok(graph.some(x=>x.id===target));
     assert.equal(entryCrossLinks(source).some(x=>x.id===target),!review);
     assert.equal(graph.find(x=>x.id===target).review,review);
   }
 }
 assert.equal(hasEntryLinks(entryKey('module-not-present','unlinked')),false);
});
