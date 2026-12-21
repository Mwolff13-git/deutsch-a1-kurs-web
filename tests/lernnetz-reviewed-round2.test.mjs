import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const root=await fs.access(new URL('../dist/',import.meta.url)).then(()=>new URL('../dist/',import.meta.url),()=>new URL('../',import.meta.url));
const mod=p=>import(new URL('modules/study/'+p+'.js',root));
const {reviewedSkills,reviewedEntries}=await mod('skill-network-reviewed-round2');
const {originalVerbRecommendations,parseVerbIndex,verbNodes,verbRecommendations}=await mod('skill-network-verb-module');
const {entryKey}=await mod('skill-network-catalog-model');
const {entryCrossLinks,originalEntryLinks}=await mod('skill-network-entry-links');
const {verbBacklinks}=await mod('skill-network-reference-zoom');
const {directVerbAssignment}=await mod('skill-network-direct-verb-data');
const {createNetwork}=await mod('skill-network-model');
const index=parseVerbIndex(JSON.parse(await fs.readFile(new URL('verben/catalog-index.json',root),'utf8')));
const skills=new Map(createNetwork().nodes.filter(x=>x.position).map(x=>[x.id,x]));
const rows=[...reviewedSkills,...reviewedEntries];
test('rollout A contains just the approved 10 priority links',()=>{
 assert.deepEqual(rows.filter(x=>x[1]==='A').map(x=>x[0]).sort(),['V1','V3','V4','V5','G1','G5','G8','G11','T5','T8'].sort());
});
test('complete rollout contains 31 distinct approved links and excludes both rejected proposals',()=>{
 assert.equal(rows.length,31);assert.equal(new Set(rows.map(x=>x[0])).size,31);
 assert.deepEqual(rows.filter(x=>x[1]==='Reserve').map(x=>x[0]).sort(),['V12','G3','G6','T4','T7'].sort());
 assert.equal(rows.filter(x=>x[1]==='B').length,16);
 assert.equal(reviewedSkills.filter(x=>x[3]==='verb').length,11);
 assert.equal(reviewedSkills.filter(x=>x[3]==='grammar').length,12);
 assert.equal(reviewedEntries.length,8);
 assert.ok(!rows.some(x=>['V9','T9'].includes(x[0])));
});
test('optional verb and grammar links resolve to exact bilingual content, distinct from fixed routes',()=>{
 for(const [id,priority,source,kind,slug,de,zh] of reviewedSkills){
   const key=kind+':'+slug;
   assert.ok(skills.has(source),source);
   assert.ok(index.byId.has(key),key);
   assert.ok(!originalVerbRecommendations[source]?.some(pair=>pair[0]===kind&&pair[1]===slug),id);
   assert.ok(kind!=='verb'||!directVerbAssignment[source]?.includes(slug),id);
   const actual=verbNodes(index,source).find(x=>x.id===key);
   assert.equal(actual.priority,priority);assert.deepEqual(actual.reason,[de,zh]);assert.match(zh,/\p{Script=Han}/u);
 }
 const h=verbBacklinks('grammar:artikel',skills,directVerbAssignment,verbRecommendations,'einkaufen-transfer-preis');
 assert.deepEqual(h[0],{id:'einkaufen-transfer-preis',kind:'reference'});
});
test('eight exact exercise pairs are optional, new, and reachable in both directions',()=>{
 for(const [id,priority,start,end,de,zh] of reviewedEntries){
   const a=entryKey(...start.split('/')),b=entryKey(...end.split('/'));
   assert.ok(!originalEntryLinks.some(([l,r])=>[entryKey(...l),entryKey(...r)].sort().join() === [a,b].sort().join()),id);
   for(const [source,target] of [[a,b],[b,a]]){
     const link=entryCrossLinks(source).find(x=>x.id===target);
     assert.equal(link?.priority,priority,id);assert.equal(link?.review,false);assert.deepEqual(link.title,[de,zh]);
   }
 }
});
