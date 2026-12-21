import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {courseEntryIndex,courseModuleVariants,resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
import {courseModuleTitle} from '../modules/study/course-module-titles.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
const base=new URL('../inhalte/lernen/',import.meta.url);
const read=async file=>JSON.parse(await readFile(new URL(file,base),'utf8'));

test('every module directory entry has paired titles without replacing editorial originals',async()=>{
  const sets=(await read('katalog.json')).sets;
  const index=resolveCourseIndex(await read('kursmenue.json'),new Map(sets.map(set=>[set.id,set])));
  const entries=new Map(await Promise.all(sets.filter(s=>!isExamSet(s)).map(async s=>[s.id,new Map((await read('sets/'+s.file)).entries.map(e=>[e.id,e]))])));
  assert.deepEqual([...index.byModule.values()].map(rows=>rows.length),[146,250,36]);
  for(const row of [...index.byModule.values()].flat()){
    const entry=entries.get(row.set.id).get(row.key.split('/')[1]);
    assert.ok(row.title&&row.titleZh);
    assert.match(row.titleZh,/\p{Script=Han}/u);
    if(entry.title)assert.equal(row.title,entry.title);
    if(entry.titleZh)assert.equal(row.titleZh,entry.titleZh);
    assert.doesNotMatch(row.title,/^(?:Hörverstehen|Wortschatz|Satzbau)\s+\d+$/);
  }
  const row=index.byModule.get('hoeren').find(r=>r.key==='a1-m02-l02/m02-l02-listen');
  assert.equal(row.title,'Eine Anfangszeit heraushören');
  assert.equal(row.href,'#ueben/a1-m02-l02/m02-l02-listen');
});

test('fallback does not copy prompt, options, answer or audio transcript',()=>{
  const set={id:'future',area:'ueben'};
  const item={id:'new-hear',type:'listen',audio:{normal:'clip.wav'},prompt:'SENTINEL question',transcript:'SENTINEL clip',solution:'SENTINEL answer',options:[{text:'SENTINEL option'}]};
  const rows=courseEntryIndex([set],new Map([[set.id,[item]]]));
  assert.doesNotMatch(JSON.stringify(rows),/SENTINEL/);
  assert.deepEqual(rows[0][1][0].slice(2,4),courseModuleTitle('hoeren','future','new-hear'));
  assert.equal(courseModuleTitle('hoeren','a1-m01-l01','m01-l01-listen')[0],'Einen Treffpunkt heraushören');
  assert.notEqual(courseModuleTitle('hoeren','future','m01-l01-listen')[0],'Einen Treffpunkt heraushören');
});

test('title variants are limited to duplicate labels in the same topic',()=>{
  const row=(key,set,title,titleZh)=>({key,set:{id:set},title,titleZh});
  const numbers=courseModuleVariants([row('a','topic','Hören','听力'),row('b','other','Hören','听力'),
    row('c','topic','Hören','听力'),row('d','topic','Hören','听懂')]);
  assert.deepEqual([...numbers],[['a',1],['c',2]]);
});
