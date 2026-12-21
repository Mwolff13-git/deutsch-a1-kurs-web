import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fanPositions,visibleOffset} from '../modules/study/skill-network-course-detail-map.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {indexSkills,searchSkills,resolveSearchSubmit} from '../modules/study/skill-network-search.js';
import {searchCourse} from '../modules/study/skill-network-workflow.js';
const get=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const json=async path=>JSON.parse(await get(path));
test('keyboard focus reveals the 11th child by panning the map, not the page',()=>{
 const last=fanPositions(295,336,11).children.at(-1);
 assert.equal(last.y,392);
 const viewport={left:0,top:0,width:295,height:336},hit={left:last.x-13,top:last.y-18,width:last.w+25,height:44};
 const delta=visibleOffset(viewport,hit);
 assert.equal(hit.top+hit.height+delta.y,328);
 assert.deepEqual(visibleOffset(viewport,{left:20,top:40,width:100,height:44}),{x:0,y:0});
});
test('German spelling aliases find the same course and skill IDs',async()=>{
 const records=await indexSkills(createNetwork().nodes,id=>json('inhalte/lernen/sets/'+id+'.json'));
 const ids=q=>searchSkills(q,records).map(hit=>hit.node.id).sort();
 const rows=await json('inhalte/lernen/lernnetz-suche.json');
 for(const [a,b] of [['hören','hoeren'],['spät','spaet']]){
   assert.ok(ids(a).length>0);assert.deepEqual(ids(a),ids(b));
   assert.equal(searchCourse(rows,a).count,searchCourse(rows,b).count);
 }
});
test('broad Enter does not open arbitrary tasks; exact title still resolves',async()=>{
 const rows=await json('inhalte/lernen/lernnetz-suche.json');
 for(const query of ['Termin','Bahnhof']){
   const result=searchCourse(rows,query,8);
   assert.ok(result.count>8);assert.equal(resolveSearchSubmit(query,[{kind:'course',...result}]),null);
 }
 const target=rows.find(r=>r.id===JSON.stringify(['finder-24','a1-alltag-o02'])),q=target.title[0];
 assert.equal(resolveSearchSubmit(q,[{kind:'course',...searchCourse(rows,q,8)}]).row.id,target.id);
});
test('overview-hidden learning edges cannot intercept point gestures',async()=>{
 const css=await get('faehigkeiten-baum.css'),script=await get('modules/study/skill-network.js');
 assert.ok(css.includes('.map-overview .edge-hit:is([data-edge-kind="member"],[data-edge-kind="sequence"],[data-edge-kind="relation"]):not(.edge-active){pointer-events:none}'));
 assert.ok(script.includes("class:'edge-hit','data-edge-kind':e.kind"));
 assert.ok(script.includes("for(const target of [line,hit])target.classList.toggle('edge-active',e===edge)"));
});
