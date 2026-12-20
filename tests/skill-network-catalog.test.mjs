import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateCatalogue,validateSet} from '../modules/study/model.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {catalogGroups,collectCourseGroups,directEntryHref,entryKey} from '../modules/study/skill-network-catalog-model.js';

const read=path=>JSON.parse(readFileSync(new URL('../inhalte/lernen/'+path,import.meta.url),'utf8'));
const sets=validateCatalogue(read('katalog.json')),network=createNetwork();

test('all published sets and activities are assigned once, without adding graph nodes',()=>{
 const {buckets,references,directSets,nonDirectAuthored,nonDirectGeneral}=collectCourseGroups(sets,network);
 const grouped=[...buckets.values()].flat();
 assert.equal(network.nodes.length,118);
 assert.equal(sets.length,235);
 assert.equal(grouped.length,235);
 assert.equal(new Set(grouped.map(s=>s.id)).size,235);
 assert.equal(grouped.reduce((sum,s)=>sum+s.count,0),1785);
 assert.equal(directSets+nonDirectAuthored+nonDirectGeneral,sets.length);
 for(const group of Object.keys(catalogGroups))assert.ok(buckets.get(group).length,group);
 assert.ok(references.get('extra-m06-l03-train-timetable').has('zug'));
 assert.ok(buckets.get('allgemein').some(s=>s.id==='pruefungstraining-modell-b'));
});
test('all 1785 links address exactly one real card or exercise; set/entry pair prevents collisions',()=>{
 const seenKeys=new Set(),seenRoutes=new Set(),identifiers=new Set();
 for(const set of sets){
   const entries=validateSet(read('sets/'+set.file),set);
   for(const entry of entries){
     const key=entryKey(set.id,entry.id), href=directEntryHref(set,entry);
     const resolved=new URL(href,'https://example.test/project/faehigkeiten-baum.html');
     const [area,setId,entryId]=resolved.hash.slice(1).split('/');
     assert.equal(resolved.pathname,'/project/');
     assert.equal(area,set.area);
     assert.equal(setId,set.id);
     assert.equal(entries.find(e=>e.id===entryId),entry);
     assert.ok(!seenKeys.has(key)&&!seenRoutes.has(href),href);
     seenKeys.add(key);seenRoutes.add(href);identifiers.add(entry.id);
   }
 }
 assert.equal(seenKeys.size,1785);
 assert.equal(seenRoutes.size,1785);
 assert.equal(identifiers.size,seenRoutes.size);
});
test('synthetic duplicate identifiers do not share an href or lookup key',()=>{
 const entry={id:'same-id'},a={area:'lernweg',id:'topic-a'},b={area:'ueben',id:'topic-b'};
 assert.notEqual(directEntryHref(a,entry),directEntryHref(b,entry));
 assert.notEqual(entryKey(a.id,entry.id),entryKey(b.id,entry.id));
 assert.throws(()=>directEntryHref(a,{id:'bad/entry'}));
});
