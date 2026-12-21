import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {courseRoute,courseModuleScope,courseEntryPosition,courseOverview,courseRepeatHref,courseFinishReady,resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
import {courseStartActions} from '../modules/study/course-dashboard.js';
const data=async path=>JSON.parse(await readFile(new URL('../inhalte/lernen/'+path,import.meta.url),'utf8'));
const catalogue=new Map((await data('katalog.json')).sets.map(x=>[x.id,x]));
const index=resolveCourseIndex(await data('kursmenue.json'),catalogue);
test('course module preserves exact entry and confines navigation to its matching type',async()=>{
  const set=catalogue.get('module-wege'),{entries}=await data('sets/'+set.file);
  const hash='#ueben/module-wege/wege-word-4?modul=wortschatz';
  assert.equal(courseRoute(hash).key,'wege-word-4');
  const scoped=courseModuleScope(hash,'ueben',set,entries);
  assert.equal(scoped.module,'wortschatz');
  assert.equal(scoped.entries[courseEntryPosition(scoped.hash,scoped.entries)].id,'wege-word-4');
  assert.ok(scoped.entries.every(e=>e.type==='card'));
  assert.equal(courseModuleScope(hash,'ueben',set,entries,{inSequence:true}).entries,entries);
  assert.equal(courseModuleScope(hash.replace('wortschatz','hoeren'),'ueben',set,entries).entries,entries);
});
test('a due correct record takes review priority without losing completion counts',()=>{
  const [a,b]=index.all;
  const records=new Map([[a.key,{result:'correct',at:100,dueAt:500}],[b.key,{result:'attempted',at:200}]]);
  assert.equal(courseOverview(index,{records},499).revisit.key,b.key);
  const view=courseOverview(index,{records},500);
  assert.equal(view.revisit.key,a.key);
  assert.equal(view.counts.get('kurs').done,1);
  assert.equal(view.counts.get('kurs').repeat,1);
  assert.equal(records.get(a.key).result,'correct');
});
test('already reviewed sequence can finish normally, not bypass explicit repetition',()=>{
  const href='#lernweg/faehigkeiten/grundlagen/grundlagen-volle-stunde';
  assert.equal(courseRepeatHref(href,false),href);
  assert.equal(courseRoute(courseRepeatHref(href,true)).repeating,true);
  assert.equal(courseFinishReady('reviewed'),true);
  assert.equal(courseFinishReady('reviewed',{repeating:true}),false);
  assert.equal(courseFinishReady('reviewed',{sequenceContext:true}),false);
});
