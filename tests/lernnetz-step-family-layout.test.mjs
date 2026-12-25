import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {buildStepGroups,layoutStepGroups} from '../modules/study/network-step-groups.js';
import {createSemanticPilot,expandSemanticBranches} from '../modules/study/network-v2-pilot.js';
import {readingPilot,readGroups} from '../modules/study/network-v2-pilot-keys.js';
import {layoutStepField,evolveStepFamily,cleanStepField} from '../modules/study/network-step-field.js';
import {sequenceLayers,familyTargetGrid} from '../modules/study/network-step-family-layout.js';
import {trackDirection} from '../modules/study/network-step-tracks.js';

const docs=Object.fromEntries(['overview','catalog','relations'].map(key=>[key,JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+key+'.json',import.meta.url),'utf8'))]));
const index=createV4Index({...docs,context:{status:'none'},full:true,fullData:fullNetworkData});
const groups=buildStepGroups(index.projection('steps'));
const original=createSemanticPilot({index,readingGroup:groups.byGroup.get(readingPilot),allowAdditions:true});
const catalog=expandSemanticBranches(original,{index,stepGroups:groups});
const families=new Map([...catalog.branches.values()].filter(b=>b.parent.kind==='step-group'&&b.groups.length).map(b=>[b.parent.id,b]));
const readBranch=families.get(readingPilot);
const state=(stage,z=3.6)=>({stage,z,panX:.5,panY:0});
const frame={width:320,height:472};

test('existing semantic branches exclusively partition every grouped competency, including six real reading families',()=>{
 assert.deepEqual(readBranch.groups.map(g=>g.key),readGroups);
 assert.equal(readBranch.groups.reduce((n,g)=>n+g.members.length,0),23);
 assert.equal(groups.memberGroup.size,113);
 assert.equal(groups.targets.length,108);
 assert.equal(groups.exact.length,158);
 for(const [id,b] of families){
   const members=b.groups.flatMap(g=>g.members);
   assert.equal(new Set(members).size,members.length);
   assert.deepEqual([...members].sort(),[...groups.byGroup.get(id).members].sort());
 }
 const soup=readBranch.byKey.get('einkauf-essen').rows.find(n=>n.id==='einkaufen-speisekarte');
 assert.equal(soup.href,index.get(soup.id).href);
 assert.equal(soup.progressId,index.get(soup.id).progressId);
});

test('all five focused band layouts maintain one unique position per real node, with family pockets for real children only',()=>{
 for(const width of [286,320,390,1280])for(let stage=1;stage<=5;stage++){
   const f={width,height:472},base=layoutStepGroups(groups,f),layout=layoutStepField(base,groups,state(stage),f,families);
   const members=groups.groups.filter(g=>g.stage===stage);
   const ids=members.flatMap(g=>[g.id,...g.members,...(families.get(g.id)?.groups??[]).map(p=>p.id)]);
   assert.equal(layout.positions.size,ids.length);
   assert.deepEqual([...layout.positions.keys()].sort(),ids.sort());
   for(const id of layout.familyIds){
     const box=layout.boxes.get(id),mark=layout.positions.get(id);
     const b=families.get(box.parentId),p=b.groups.find(g=>g.id===id);
     assert.ok(p&&mark.x>=box.x&&mark.x<=box.x+box.w&&mark.y>=box.y&&mark.y<=box.y+box.h);
     for(const child of p.members){
       const dot=layout.positions.get(child);
       assert.ok(dot.x>box.x&&dot.x<box.x+box.w&&dot.y>mark.y&&dot.y<box.y+box.h,child);
     }
   }
   // Active pocket frames never overlap inside a competence or with another.
   const boxes=[...layout.boxes.values()];
   for(const [i,a] of boxes.entries())for(const b of boxes.slice(i+1))assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y);
 }
});

test('optical B zoom enlarges only the targeted family, keeps sibling sizes and canonical state, contracts separately',()=>{
 const base=layoutStepGroups(groups,frame),before=state(3,2),id=readBranch.groups[0].id;
 const layout=layoutStepField(base,groups,before,frame,families),p=layout.positions.get(id);
 const after=evolveStepFamily(base,groups,before,id,2,p,p,frame,families);
 assert.equal(after.stage,3);assert.equal(after.z,before.z);assert.equal(after.familyId,id);assert.equal(after.familyZ,2);
 assert.deepEqual(cleanStepField(after),after);
 const enlarged=layoutStepField(base,groups,after,frame,families);
 assert.ok(enlarged.boxes.get(id).h>layout.boxes.get(id).h);
 for(const [sibling,box] of layout.boxes)if(sibling!==id)assert.equal(enlarged.boxes.get(sibling).h,box.h);
 assert.deepEqual([...enlarged.positions.keys()],[...layout.positions.keys()]);
 const collapsed=evolveStepFamily(base,groups,after,id,.4,p,p,frame,families);
 assert.equal(collapsed.familyId,undefined);assert.equal(collapsed.z,before.z);
 assert.equal(cleanStepField({...after,familyId:'forged-route'}).familyId,undefined);
});

test('only explicit sequence arcs affect rank, cycles and unrelated steps get no invented sequence',()=>{
 const nodes=['a','b','c','d','e','f','g'].map(id=>({id}));
 const edges=[
  {kind:'sequence',direction:'forward',a:'a',b:'b'},
  {kind:'prerequisite',direction:'b-to-a',a:'c',b:'b'},
  {kind:'sequence',direction:'forward',a:'d',b:'e'},
  {kind:'sequence',direction:'forward',a:'e',b:'d'},
  {kind:'sequence',direction:'forward',a:'e',b:'c'},
  {kind:'sequence',direction:'forward',a:'f',b:'g',fullType:'optional'},
  {kind:'graph-sequence',a:'g',b:'f'}
 ];
 assert.deepEqual(sequenceLayers(nodes,edges).map(layer=>layer.map(n=>n.id)),[['a','d','e','f','g'],['b'],['c']]);
 const grid=familyTargetGrid(nodes,{id:'root'},{width:320,height:472},()=>({w:80,h:30}),edges);
 assert.ok(grid);
 assert.ok(grid.positions.get('a').y<grid.positions.get('b').y&&grid.positions.get('b').y<grid.positions.get('c').y);
});

test('all real acyclic family sequence endpoints on each displayed page follow the directed top-down order',()=>{
 const measure=()=>({w:70,h:36});
 for(const b of families.values())for(const {group,rows} of b.byKey.values()){
   const edges=groups.exact.filter(e=>group.members.includes(e.a)&&group.members.includes(e.b));
   const ranks=new Map(sequenceLayers(rows,edges).flatMap((band,i)=>band.map(n=>[n.id,i])));
   const grid=familyTargetGrid(rows,group,frame,measure,edges);
   assert.ok(grid,group.id);
   for(const e of edges){
     const direction=trackDirection(e);if(!direction)continue;
     const from=direction==='end'?e.a:e.b,to=direction==='end'?e.b:e.a;
     if(ranks.get(from)===ranks.get(to))continue;
     assert.ok(grid.positions.get(from).y<grid.positions.get(to).y,e.id);
   }
 }
});
