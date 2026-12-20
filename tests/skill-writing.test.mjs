import test from 'node:test';
import assert from 'node:assert/strict';
import {assessForm} from '../modules/study/model.js';
import {skillPaths,skillsRoute} from '../modules/study/skill-tree-data.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {focusLinks} from '../modules/study/skill-network-focus.js';
import {writingSteps} from '../modules/study/skill-writing.js';
test('four A1 writing scenarios each have three bilingual goals and an unscored sample',()=>{
 const {nodes,edges}=createNetwork();
 assert.equal(nodes.length,103);assert.equal(edges.length,216);
 for(const branch of skillPaths.slice(1)){
   const w=writingSteps[branch.id];
   assert.equal(w,branch.steps.at(-2));
   assert.equal(branch.steps.at(-1).entry.type,'self');
   assert.equal(branch.steps.filter(s=>s.transferTitle&&s.entry.type==='choice').length,2);
   const e=w.entry;
   assert.equal(e.type,'self');assert.equal(e.goals.length,3);assert.equal(e.criteria.length,3);
   assert.ok(e.goals.every(x=>x.de&&/\p{Script=Han}/u.test(x.zh)));
   assert.ok(e.criteria.every(x=>x.de&&/\p{Script=Han}/u.test(x.zh)));
   assert.ok(e.solution&&e.solutionZh&&e.passage&&e.passageZh);
   assert.equal(e.fields,undefined);
   assert.equal(assessForm([{label:'Text'}],['  ']).overall,'incomplete');
   assert.equal(assessForm([{label:'Text'}],[e.solution]).overall,'reviewed');
   assert.equal(nodes.find(n=>n.id===w.id).href,skillsRoute(branch.id,w.id));
   assert.ok(focusLinks(edges,w.id).reuseBefore.includes(w.from[0]));
 }
 assert.match(writingSteps.organisation.entry.solution,/Freitag um 10:45 Uhr/);
 assert.match(writingSteps.unterwegs.entry.solution,/17:20 Uhr am Ausgang Süd/);
});
