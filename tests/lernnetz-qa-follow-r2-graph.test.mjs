import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createV4Index,BONN_ENTRY,BONN_STEP} from '../modules/study/network-v4-data.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {guidanceCandidates,recommendNext} from '../modules/study/skill-network-guidance.js';
import {themeRecommendationTargets} from '../modules/study/network-v4-view.js';
import {packageInSubtopic} from '../modules/study/network-v4-presentation.js';
import {expandedStepCompletionRules} from '../modules/study/network-step-expansion.js';
import {createLearningProgress,canonicalTaskId} from '../modules/study/learning-progress-v2.js';
import {learningCapabilities} from '../modules/study/learning-capabilities-v1.js';
import {capabilityProgressLabels} from '../modules/study/skill-network-capabilities-ui.js';

const json=n=>JSON.parse(readFileSync(new URL('../inhalte/lernen/network-v4/'+n+'.json',import.meta.url)));
const graph=createV4Index({overview:json('overview'),catalog:json('catalog'),relations:json('relations'),
  full:true,fullData:fullNetworkData,stepExpansion:true,stepExpansionRevision:4,context:{status:'none'}});
const projected=graph.projection('steps'),network=createNetwork(),index=guidanceCandidates(network,undefined,[],projected);
const fresh=()=>({records:new Map(),warnings:[],sequences:[]});
const recommendation=(selected,selectedTargets,progress=fresh())=>recommendNext(network,progress,{selected,selectedTargets,index,now:2});
const globalLabel=advice=>/gesamten Lernnetz/.test(advice.reason[0])&&/整个学习网络/.test(advice.reason[1]);

test('all ten focused themes recommend real canonical goals from reviewed subtopic members, not broad package access or crosslinks',()=>{
  assert.equal(index.projected.size,259);
  const expected={'t:person':42,'t:wohnen':16,'t:umwelt':11,'t:reisen':29,'t:essen':10,'t:einkauf':14,'t:dienste':21,'t:lernen':14,'t:arbeit':8,'t:freizeit':24};
  const broad={'t:person':76,'t:wohnen':29,'t:umwelt':38,'t:reisen':70,'t:essen':53,'t:einkauf':51,'t:dienste':52,'t:lernen':39,'t:arbeit':26,'t:freizeit':68};
  for(const [id,count] of Object.entries(expected)){
    // Independent roster: direct reviewed subtopic descendants.
    const children=graph.ownedSubtopics(id).flatMap(sub=>graph.children(sub.id).filter(n=>['entry','skill'].includes(n.kind)));
    const actual=new Set(children.map(n=>canonicalTaskId(n.progressId??n.id)).filter(k=>index.canonical.has(k)));
    assert.equal(actual.size,count,id);
    const scoped=themeRecommendationTargets(graph,id,projected);
    assert.deepEqual(new Set(scoped),actual,id);
    assert.equal(scoped.length,count,id);
    // Raw containment includes related packages with other contexts; it is
    // a real navigable broader set, but not a semantic membership warrant.
    const seen=new Set();
    const visit=node=>{if(seen.has(node))return;seen.add(node);graph.children(node).forEach(child=>visit(child.id));};
    visit(id);
    assert.equal(new Set([...seen].map(k=>canonicalTaskId(graph.get(k).progressId??k)).filter(k=>index.canonical.has(k))).size,broad[id]);
    const next=recommendation(id,scoped);
    assert.equal(next.kind,'branch');
    assert.ok(actual.has(canonicalTaskId(next.node.id)),id);
    assert.equal(globalLabel(next),false);
  }
  assert.equal(themeRecommendationTargets(graph,'a1-root',projected),null);
});

test('the rail subtopic respects exact Bonn alias and package contextual subset',()=>{
 const id='sub:reisen:train-timetable',scoped=themeRecommendationTargets(graph,id,projected);
 assert.equal(canonicalTaskId(BONN_STEP),BONN_ENTRY);
 assert.equal(scoped.filter(x=>x===BONN_ENTRY).length,1);
 assert.equal(scoped.length,6);
 const pkg='package:set:module-verkehr',context=packageInSubtopic(graph,pkg,id);
 const all=themeRecommendationTargets(graph,pkg,projected);
 const local=themeRecommendationTargets(graph,pkg,projected,{memberIds:context.matchingIds});
 assert.ok(all.includes('module-verkehr/verkehr-frame'));
 assert.ok(!local.includes('module-verkehr/verkehr-frame'));
 assert.equal(local.length,2);
 assert.ok(local.every(x=>scoped.includes(x)));
 assert.ok(local.includes(canonicalTaskId(recommendation(pkg,local).node.id)));
 const blocked=themeRecommendationTargets(graph,id,projected,{permit:n=>n.id!==BONN_ENTRY});
 assert.ok(!blocked.includes(BONN_ENTRY));
});

test('active sequence and due/retry outrank selected theme; global fallback is explicitly identified',()=>{
 const theme='t:arbeit',scoped=themeRecommendationTargets(graph,theme,projected);
 const elsewhere=canonicalTaskId('grundlagen-name');
 assert.ok(!scoped.includes(elsewhere));
 const snapshot=fresh();snapshot.records.set(elsewhere,{taskId:elsewhere,result:expandedStepCompletionRules[elsewhere],at:1,dueAt:2});
 let next=recommendation(theme,scoped,snapshot);
 assert.equal(next.kind,'due');assert.equal(canonicalTaskId(next.node.id),elsewhere);assert.ok(globalLabel(next));
 snapshot.records.set(elsewhere,{taskId:elsewhere,result:'attempted',at:1,dueAt:100});
 next=recommendation(theme,scoped,snapshot);assert.equal(next.kind,'unsure');assert.ok(globalLabel(next));
 const ability=learningCapabilities.find(a=>a.steps.some(s=>canonicalTaskId(s.targetId)===elsewhere));
 const seq={...fresh(),sequences:[{skillId:ability.id,taskIds:ability.steps.map(s=>s.targetId),startedAt:1}]};
 next=recommendation(theme,scoped,seq);assert.equal(next.kind,'sequence');assert.ok(globalLabel(next));assert.match(next.node.href,/folge=/);
 const otherPreference={...fresh(),entrySuggestion:elsewhere};
 next=recommendation(theme,scoped,otherPreference);assert.ok(scoped.includes(canonicalTaskId(next.node.id)));assert.ok(!globalLabel(next));
 const complete=fresh();
 for(const id of scoped)complete.records.set(id,{taskId:id,result:expandedStepCompletionRules[id],at:1,dueAt:null});
 next=recommendation(theme,scoped,complete);assert.ok(next);assert.ok(!scoped.includes(canonicalTaskId(next.node.id)));assert.ok(globalLabel(next));
 next=recommendation(theme,[]);assert.ok(globalLabel(next));assert.ok(!globalLabel(recommendation('a1-root',null)));
});

const memory=()=>{const map=new Map();let denied=false;
 return {map,deny:on=>denied=on, get length(){if(denied)throw Error('denied');return map.size;},
  key:i=>[...map.keys()][i]??null,getItem:k=>{if(denied)throw Error('denied');return map.get(k)??null;},
  setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};};

test('all 48 ability labels are unknown for denied or damaged snapshots, never marked current, and recover with no write',()=>{
 const storage=memory(),store=createLearningProgress({storage,now:()=>10000});
 const first=learningCapabilities[0],target=first.steps[0].targetId;
 assert.ok(store.startSequence(first.id,first.steps.map(s=>s.targetId)).ok);
 assert.ok(store.record(target,'learned').ok);
 const healthy=store.snapshot(),sequence=healthy.sequences[0],baseline=[...storage.map];
 let n=0;
 for(const ability of learningCapabilities){
   const targets=ability.steps.map(s=>s.targetId);
   storage.map.set('a1-kurs-lernnetz-status-v1','{');
   const partial=store.snapshot();
   assert.ok(partial.warnings.includes('damaged'));
   assert.ok(partial.records.has(canonicalTaskId(target)));
   const damaged=capabilityProgressLabels(partial,targets,{sequence,full:true});
   storage.map.delete('a1-kurs-lernnetz-status-v1');
   assert.deepEqual(damaged,targets.map(()=>({result:'unknown',current:false})),ability.id);
   storage.deny(true);
   const unread=store.snapshot(); assert.ok(unread.warnings.includes('storage'));
   assert.deepEqual(capabilityProgressLabels(unread,targets,{sequence,full:true}),damaged,ability.id);
   storage.deny(false);
   const recovered=capabilityProgressLabels(store.snapshot(),targets);
   for(let i=0;i<targets.length;i++){
     assert.equal(recovered[i].result,healthy.records.get(canonicalTaskId(targets[i]))?.result??'neu');
     assert.equal(recovered[i].current,false);n++;
   }
 }
 assert.equal(n,48);assert.deepEqual([...storage.map],baseline);
});
