import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {buildStepGroups,layoutStepGroups,STEP_LANES,stepCountLabel} from '../modules/study/network-step-groups.js';
import {stepGroupRegister} from '../modules/study/network-step-register.js';
import {cleanNetworkFrame} from '../modules/study/network-v4-session.js';
import {stepOverviewBands} from '../modules/study/network-v4-presentation.js';
import {canonicalTaskId,createLearningProgress,learningResult} from '../modules/study/learning-progress-v2.js';

const read=name=>JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+name+'.json',import.meta.url)));
const overview=read('overview'),index=createV4Index({overview});
const raw=index.projection('steps'),g=buildStepGroups(raw);
test('audited step lanes cover precisely the 113 canonical ranked nodes, with no portal/exam member',()=>{
 execFileSync(process.execPath,['tools/build-network-step-register.mjs','--check']);
 const real=raw.nodes.filter(n=>n.kind==='skill'||n.kind==='entry'&&n.stage===5);
 const members=g.groups.flatMap(group=>group.members);
 assert.equal(members.length,113);
 assert.equal(new Set(members).size,113);
 assert.deepEqual([...members].sort(),real.map(n=>n.id).sort());
 assert.deepEqual([1,2,3,4,5].map(s=>g.groups.filter(gr=>gr.stage===s).reduce((n,gr)=>n+gr.members.length,0)),[10,30,42,28,3]);
 assert.deepEqual(g.interfaceNodes.map(n=>n.id).sort(),['a1-root','unterwegs-zugpilot']);
 assert.equal(g.unassigned.length,0);
 assert.ok(g.groups.every(group=>group.members.length&&group.title[0]&&group.title[1]&&!group.href&&!group.progressId&&!index.get(group.id)));
 assert.equal(stepGroupRegister['zug-gleiswechsel-lesen'][0],'reading');
 assert.equal(stepGroupRegister['zug-gleiswechsel-hoeren'][0],'listening');
 assert.equal(stepGroupRegister['zug-nachricht-schreiben'][4],'listening');
 assert.equal(stepGroupRegister['unterwegs-ab-und-bis'][0],'grammar');
});

test('all 164 exact permitted source relations reconciled once, preserving type, endpoint, direction and evidence',()=>{
 const reconciled=[...g.navigational,...g.groups.flatMap(group=>group.internal),...g.bundles.flatMap(b=>b.originals)];
 assert.deepEqual(reconciled.sort((a,b)=>a.id.localeCompare(b.id)),[...raw.edges].sort((a,b)=>a.id.localeCompare(b.id)));
 assert.equal(reconciled.length,164);
 assert.equal(g.navigational.length,2);
 assert.ok(g.bundles.every(b=>b.a!==b.b&&b.originals.length&&b.originals.every(e=>
   e.kind===b.kind&&e.direction===b.direction&&g.memberGroup.get(e.a)===b.a&&g.memberGroup.get(e.b)===b.b)));
 const permuted=buildStepGroups({...raw,nodes:[...raw.nodes].reverse(),edges:[...raw.edges].reverse()});
 assert.deepEqual(permuted.groups,g.groups);
 assert.deepEqual(permuted.bundles,g.bundles);
 const denied='grundlagen-name', blocked=raw.edges.find(e=>e.a!==denied&&e.b!==denied).id;
 const filtered=buildStepGroups(raw,{permit:n=>n.id!==denied,edgeAllowed:e=>e.id!==blocked});
 assert.ok(!filtered.memberGroup.has(denied));
 assert.deepEqual(filtered.exact.map(e=>e.id).sort(),raw.edges.filter(e=>![e.a,e.b].includes(denied)&&e.id!==blocked).map(e=>e.id).sort());
 const unknown=buildStepGroups(raw,{register:Object.fromEntries(Object.entries(stepGroupRegister).filter(([id])=>id!==denied))});
 assert.deepEqual(unknown.unassigned.map(n=>n.id),[denied]);
 const deep=createV4Index({overview,catalog:read('catalog'),relations:read('relations')}).projection('steps');
 assert.deepEqual(buildStepGroups(deep).groups.map(gr=>gr.members),g.groups.map(gr=>gr.members));
 assert.equal(raw.nodes.length,115);
});

test('five complete positively separated bands and stable columns fit small viewports',()=>{
 for(const width of [286,320,390,1280]){
   const frame={width,height:width<=390?384:592};
   const geo=layoutStepGroups(g,frame);
   const bands=stepOverviewBands(geo,geo.completeCamera,frame);
   assert.equal(bands.length,5);
   assert.ok(bands.every((b,i)=>b.header&&b.rect.y>=0&&b.rect.y+b.rect.h<=frame.height&&
      (!i||b.rect.y-bands[i-1].rect.y-bands[i-1].rect.h>=6)));
   const x=STEP_LANES.map((l,i)=>geo.columns[i]);
   assert.ok(x.every((p,i)=>i===0||p-x[i-1]>=44));
   for(const gr of g.groups){
     const p=geo.positions.get(gr.id);
     assert.equal(p.x,x[gr.lane.number-1]);
     assert.ok(p.x>=22&&p.x<=width-22&&p.y>=22&&p.y<=frame.height-22);
   }
 }
});

test('virtual groups are isolated to the steps root and overview preview is distinct from selection',()=>{
 const frame={mode:'steps',focus:'a1-root',level:2,camera:{x:0,y:0,z:1},viewport:{width:320,height:380}};
 assert.equal(cleanNetworkFrame({...frame,stepGroupKey:'sgrp:3:reading'}).stepGroupKey,'sgrp:3:reading');
 for(const patch of [{mode:'themes'},{focus:'grundlagen-name'},{level:1},{stepGroupKey:'sgrp:6:reading'},{stepGroupKey:'sgrp:3:unknown'}]){
   assert.equal(cleanNetworkFrame({...frame,stepGroupKey:'sgrp:3:reading',...patch}).stepGroupKey,undefined);
 }
 assert.equal(cleanNetworkFrame({...frame,stepPreview:'sgrp:3:reading'}).stepPreview,undefined);
 assert.equal(cleanNetworkFrame({...frame,level:1,stepPreview:'sgrp:3:reading'}).stepPreview,'sgrp:3:reading');
});


test('A02 keeps five double accesses while counting and backing up each learning goal once',()=>{
 assert.equal(g.targets.length,108);
 assert.equal(g.groups.reduce((n,group)=>n+group.targets.length,0),109,'one pair is shared across stages');
 for(const [id,accesses,targets] of [['sgrp:1:words',10,8],['sgrp:2:words',21,19]]){
   const group=g.byGroup.get(id);assert.equal(group.members.length,accesses);assert.equal(group.targets.length,targets);
 }
 assert.deepEqual(stepCountLabel(1),['1 Lernschritt','1 个学习步骤']);
 assert.deepEqual(stepCountLabel(10,8),['10 Zugänge · 8 Lernziele','10 个入口 · 8 个学习目标']);
 const memberships=new Map();
 const members=g.groups.flatMap(group=>group.members);
 for(const id of members){const key=canonicalTaskId(id);memberships.set(key,[...(memberships.get(key)??[]),id]);}
 const pairs=[...memberships.values()].filter(ids=>ids.length>1);
 assert.deepEqual(pairs.map(pair=>pair.sort().join('/')).sort(),[
   'grundlagen-nachmittags/zug-nachmittags','grundlagen-volle-stunde/zug-volle-stunde','grundlagen-ziffern/zug-ziffern',
   'organisation-viertelstunde-vor/zug-viertel-vor','organisation-viertelstunde/zug-viertel-nach',
 ].sort());
 const memory=()=>{const data=new Map();return {
   get length(){return data.size;}, key:index=>[...data.keys()][index]??null,
   getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)
 };};
 const now=()=>Date.UTC(2026,11,24), store=createLearningProgress({storage:memory(),now});
 assert.equal(store.snapshot().records.size,0);
 for(const [i,[first,second]] of pairs.entries()){
   assert.equal(learningResult(store.snapshot(),second),'neu');
   assert.ok(store.record(first,'correct').ok);
   assert.equal(learningResult(store.snapshot(),second),'correct');
   assert.equal(store.snapshot().records.size,i+1);
 }
 const unrelated=members.find(id=>!pairs.flat().includes(id));
 assert.equal(learningResult(store.snapshot(),unrelated),'neu');
 const other=createLearningProgress({storage:memory(),now}),backup=store.exportBackup();
 assert.ok(backup.ok);assert.ok(other.importBackup(backup.json).ok);assert.ok(other.importBackup(backup.json).ok);
 assert.deepEqual(other.snapshot().records,store.snapshot().records);
 assert.equal(learningResult(other.snapshot(),unrelated),'neu');
});
