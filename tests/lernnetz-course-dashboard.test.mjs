import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {courseEntryIndex,courseNavPosition,courseOverview,courseRevisitTarget,courseRoute,moduleDefinitions,resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
import {navDestinations} from '../modules/study/course-navigation.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
import {resolveCourseEntry} from '../verben/modules/course-entry.js';

const root=new URL('../',import.meta.url);
const raw=async path=>readFile(new URL(path,root),'utf8');
const data=async path=>JSON.parse(await raw(path));
const sets=(await data('inhalte/lernen/katalog.json')).sets;
const catalogue=new Map(sets.map(set=>[set.id,set]));
const payload=await data('inhalte/lernen/kursmenue.json');
const index=resolveCourseIndex(payload,catalogue);

test('four shared bilingual nav destinations, virtual pages separate from existing detail and exam routes',()=>{
  assert.deepEqual(navDestinations.map(x=>x[0]),['start','lernweg','lernnetz','fortschritt']);
  assert.equal(navDestinations.every(([id,de,zh])=>id&&de&&zh),true);
  assert.deepEqual(courseRoute(''),courseRoute('#start'));
  assert.deepEqual(courseNavPosition(courseRoute('')),['start',true]);
  assert.deepEqual(courseNavPosition(courseRoute('#fortschritt')),['fortschritt',true]);
  assert.deepEqual(courseNavPosition(courseRoute('#lernweg')),['lernweg',true]);
  assert.deepEqual(courseRoute('#lernweg/faehigkeiten/grundlagen/name'),{
    page:'directory',area:'lernweg',review:false,id:'faehigkeiten',key:'grundlagen',stepId:'name',
  });
  assert.equal(courseRoute('#ueben/module-wege/wege-hear').key,'wege-hear');
  assert.equal(courseRoute('#nachbereitung/pruefungstraining-modell-a/a1-exam-a-lesen').review,true);
  assert.equal(courseRoute('#ueben/pruefungstraining-modell-a').id,'pruefungstraining-modell-a');
  assert.equal(courseRoute('#pruefungen').id,undefined);
  assert.equal(courseRoute('#modul/hoeren').moduleId,'hoeren');
  assert.equal(courseRoute('#modul/hoeren/pruefungstraining-modell-a').id,undefined);
  assert.deepEqual(moduleDefinitions.map(x=>x.id),['wortschatz','verben','grammatik','uhrzeit','zahlen','hoeren','satzbau']);
  assert.deepEqual(resolveCourseEntry('?ansicht=grammatik',new Map(),new Map()),{type:'basics'});
  assert.deepEqual(resolveCourseEntry('?ansicht=grammatik&verb=fahren',new Map([['fahren',true]]),new Map()),{type:'verb',id:'fahren'});
  assert.equal(resolveCourseEntry('?ansicht=grammatik&ansicht=grammatik',new Map(),new Map()),null);
});

test('the free-practice destination is exact and belongs to Start, not the exercise directory',()=>{
  const route=courseRoute('#start/freies-ueben');
  assert.deepEqual(route,{page:'start',area:'lernweg',practice:true});
  assert.deepEqual(courseNavPosition(route),['start',true]);
  for(const hash of ['#start','#ueben','#modul/wortschatz','#start/freies-ueben/','#start/freies-ueben/x',
    '#start/Freies-Ueben','#start/freies-ueben?x=1','#start/freies%2Dueben','start/freies-ueben']){
    assert.notEqual(courseRoute(hash).practice,true,hash);
  }
  assert.equal(courseRoute('#ueben').page,'directory');
  assert.equal(courseRoute('#modul/wortschatz').moduleId,'wortschatz');
});

test('the derived menu covers every non-exam entry exactly once; module routes only use the right content type',async()=>{
  const ordinary=sets.filter(set=>!isExamSet(set));
  const entrySets=new Map(await Promise.all(ordinary.map(async set=>[set.id,(await data('inhalte/lernen/sets/'+set.file)).entries])));
  assert.deepEqual(payload.sets,courseEntryIndex(sets,entrySets));
  assert.equal(index.all.length,ordinary.reduce((n,set)=>n+set.count,0));
  assert.equal(new Set(index.all.map(x=>x.key)).size,index.all.length);
  for(const row of index.all){
    const entry=entrySets.get(row.set.id).find(x=>x.id===row.key.split('/')[1]);
    assert.ok(entry);
    assert.equal(row.href,'#'+row.set.area+'/'+row.set.id+'/'+entry.id);
    assert.equal(isExamSet(row.set),false);
    if(row.module==='wortschatz')assert.equal(entry.type,'card');
    if(row.module==='hoeren')assert.ok(entry.audio.normal&&(entry.type==='listen'||entry.listeningSelfCheck));
    if(row.module==='satzbau')assert.equal(entry.type,'order');
  }
  assert.ok([...index.byModule.values()].every(rows=>rows.length>20));
  assert.throws(()=>resolveCourseIndex({...payload,sets:payload.sets.slice(1)},catalogue),/Incomplete/);
  const exam=sets.find(isExamSet);
  assert.throws(()=>resolveCourseIndex({...payload,sets:[[exam.id,[]],...payload.sets]},catalogue),/Invalid/);
});

test('progress and resume reflect stored ordinary records only; no sample data and no fabricated exam status',()=>{
  const vocab=index.byModule.get('wortschatz')[0], listen=index.byModule.get('hoeren')[0];
  const initial=courseOverview(index,{records:new Map()});
  assert.equal(initial.latest,null);assert.equal(initial.revisit,null);
  assert.equal(initial.counts.get('kurs').done,0);
  const state={records:new Map([
    [vocab.key,{result:'learned',at:30}],
    [listen.key,{result:'attempted',at:40}],
    ['pruefungstraining-modell-a/secret',{result:'correct',at:50}],
    ['missing/item',{result:'reviewed',at:70}],
  ])};
  const progress=courseOverview(index,state);
  assert.equal(progress.latest.href,listen.href);
  assert.equal(progress.revisit.href,listen.href);
  assert.equal(progress.counts.get('wortschatz').done,1);
  assert.equal(progress.counts.get('hoeren').repeat,1);
  assert.equal(progress.counts.get('hoeren').done,0);
  assert.equal(progress.counts.get('kurs').done,1);
  assert.equal(state.records.size,4);
});

test('graph and embedded verb navigation both belong to the exam shielded content',async()=>{
  for(const path of ['faehigkeiten-baum.html','verben/index.html']){
    const html=await raw(path);
    assert.match(html,/<main data-exam-content>[\s\S]*<nav data-course-nav[^>]*>[\s\S]*?<\/nav>[\s\S]*?<\/main>/);
    const scripts=[...html.matchAll(/data-release-script="([^"]+)"/g)].map(([,file])=>file);
    assert.equal(scripts[0],'modules/study/exam-page-shield.js');
    assert.ok(scripts.includes('modules/study/course-navigation.js'));
  }
});

test('homepage reading and writing are existing ordinary sets with shared entry identities',()=>{
  for(const [id,count] of [['goethe-a1-lesen-alltag',8],['goethe-a1-schreiben-alltag',4]]){
    const set=catalogue.get(id), rows=index.all.filter(row=>row.set.id===id);
    assert.equal(isExamSet(set),false);
    assert.equal(courseRoute('#ueben/'+id).id,id);
    assert.equal(rows.length,count);
    assert.ok(rows.every(row=>row.href==='#ueben/'+row.key));
  }
});

test('homepage and progress share an eligible concrete repeat target without fallback',()=>{
  const read=index.all.find(row=>row.set.id==='goethe-a1-lesen-alltag');
  const write=index.all.find(row=>row.set.id==='goethe-a1-schreiben-alltag');
  const records=new Map([[read.key,{result:'correct',at:10,dueAt:100}]]);
  assert.equal(courseRevisitTarget(courseOverview(index,{records},99)),null);
  assert.equal(courseRevisitTarget(courseOverview(index,{records},100)).href,read.href);
  records.set(write.key,{result:'attempted',at:30,dueAt:120});
  assert.equal(courseRevisitTarget(courseOverview(index,{records},99)).href,write.href);
  assert.equal(courseRevisitTarget(courseOverview(index,{records},100)).href,read.href);
  assert.equal(courseRevisitTarget(courseOverview(index,{records,warnings:['storage']},100)),null);
  assert.equal(courseRevisitTarget(courseOverview(index,{records,warnings:['damaged']},100)),null);
  assert.equal(courseRevisitTarget({revisit:{...read,href:'https://example.test/'+read.href}}),null);
  assert.equal(courseRevisitTarget({revisit:{...read,href:'#ueben/'+read.set.id}}),null);
  const exam=sets.find(isExamSet), key=exam.id+'/item';
  assert.equal(courseRevisitTarget({revisit:{set:exam,key,href:'#'+exam.area+'/'+key}}),null);
});
