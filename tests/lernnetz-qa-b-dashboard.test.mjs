import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {courseEntryIndex,courseObjectiveKeys,courseModuleEntryHref,courseModuleScope,courseOverview,courseRoute,numberModuleScope,resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
import {resolveNumberGroups,numberIds} from '../modules/study/course-number-groups.js';
import {readPerformance} from '../modules/study/progress.js';
import {courseStartActions} from '../modules/study/course-dashboard.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
const read=async name=>JSON.parse(await readFile(new URL('../inhalte/lernen/'+name,import.meta.url)));
const sets=(await read('katalog.json')).sets,catalogue=new Map(sets.map(s=>[s.id,s]));
const entries=new Map(await Promise.all(sets.filter(s=>!isExamSet(s)).map(async s=>[s.id,(await read('sets/'+s.file)).entries])));
const keys=courseObjectiveKeys(sets,entries),payload={version:1,sets:courseEntryIndex(sets,entries),objectiveKeys:keys};
const index=resolveCourseIndex(payload,catalogue);
test('65 number records, unique bilingual labels within each curated group, safe scoped routing across sets',()=>{
 const groups=resolveNumberGroups(index);assert.equal(numberIds.size,65);
 for(const g of groups){
  assert.equal(new Set(g.rows.map(r=>r.numberLabel.join('/'))).size,g.rows.length);
  for(const row of g.rows){
   const hash=courseModuleEntryHref(row.href,'zahlen');
   assert.equal(courseRoute(hash).key,row.key.split('/')[1]);
   const scoped=numberModuleScope(hash,index);
   assert.equal(scoped.rows[scoped.index].key,row.key);
   assert.equal(scoped.group.id,g.id);
   const original=entries.get(row.set.id);
   assert.equal(courseModuleScope(hash,row.set.area,row.set,original).hash,row.href);
  }
 }
 const ordinary=index.all.find(r=>!numberIds.has(r.key));
 assert.equal(numberModuleScope(courseModuleEntryHref(ordinary.href,'zahlen'),index),null);
 assert.equal(numberModuleScope('#ueben/pruefungstraining-modell-a/secret?modul=zahlen',index),null);
 const row=groups[0].rows[0],snapshot={records:new Map([[row.key,{result:'learned',at:100}],['unknown/fake',{result:'correct',at:200}]])};
 const overview=courseOverview(index,snapshot);
 assert.deepEqual(overview.counts.get('zahlen'),{done:1,total:65,repeat:0});
 assert.equal(overview.counts.get('kurs').done,1);
 assert.equal(overview.counts.get('kurs').total,index.all.length);
});
test('objective membership excludes unknown imported scores/cards/exams, preserves validated histories',()=>{
 const known=index.all.find(r=>r.set.area==='lernweg'&&index.objectiveKeys.has(r.key));
 const card=index.all.find(r=>r.set.area==='lernweg'&&!index.objectiveKeys.has(r.key));
 const data=new Map([[known.key,{result:'attempted'}],[known.set.id+'/unbekannt',{result:'correct'}],[card.key,{result:'correct'}],['pruefungstraining-modell-a/secret',{result:'correct'}]]);
 assert.deepEqual(readPerformance(null,data,index.objectiveKeys).get(known.set.id),{correct:0,checked:1});
 assert.equal(data.size,4);
 assert.throws(()=>resolveCourseIndex({...payload,objectiveKeys:[known.key,known.key]},catalogue),/Invalid objective/);
 assert.throws(()=>resolveCourseIndex({...payload,objectiveKeys:['unknown/item']},catalogue),/Invalid objective/);
});
test('explicit preferred learning skill is honored on empty start, without inventing history',()=>{
 const blank={records:new Map(),sequences:[]};
 assert.equal(courseStartActions({snapshot:blank,catalogue}).href,'#lernweg');
 for(const preferredSkill of ['namen-und-nummern','sich-und-andere-vorstellen']){
  const action=courseStartActions({snapshot:{...blank,preferredSkill},catalogue});
  assert.equal(action.resume.kind,'skill');assert.match(action.href,/^#(?:ueben|lernweg)\//);
 }
 assert.equal(courseStartActions({snapshot:{...blank,preferredSkill:'missing-skill'},catalogue}).href,'#lernweg');
});
