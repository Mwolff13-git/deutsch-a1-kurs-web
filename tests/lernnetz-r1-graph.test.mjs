import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {retryableRead} from '../modules/study/skill-network-load.js';
import {entryChineseTitle,entriesInZoom,createCourseZoom,zoomPath} from '../modules/study/skill-network-course-zoom-model.js';
import {centerOffset} from '../modules/study/skill-network-course-detail-map.js';
import {restoreCourseContext} from '../modules/study/skill-network-course-context.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {indexSkills,searchSkills} from '../modules/study/skill-network-search.js';
import {searchCourse,courseSearchPageSize} from '../modules/study/skill-network-workflow.js';
import {canOpenNetworkTarget} from '../modules/study/exam-network-policy.js';
import {loadVerbIndex} from '../modules/study/skill-network-verb-module.js';
import {attachVerbBranches,verbBranches} from '../modules/study/skill-network-verb-tree.js';
import {readReleaseFile} from '../modules/study/release-files.js';

const json=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url),'utf8'));
const network=createNetwork();

test('R1 #12: offline set requests coalesce, and a deliberate search rebuild restores missing skill titles',async()=>{
 let calls=0,online=false;
 const load=retryableRead(async id=>{
   calls++;
   assert.equal(id,'ordinary');
   if(!online)throw Error('offline');
   return {entries:[{id:'one',prompt:'Ein wiedergefundener Auftrag',titleZh:'恢复后的练习'}]};
 });
 const nodes=[{id:'x',position:1,title:['Erster Schritt','第一步'],step:{source:['ordinary','one']}},{id:'y',position:2,title:['Zweiter Schritt','第二步'],step:{source:['ordinary','one']}}];
 assert.strictEqual(load('ordinary'),load('ordinary'));
 const partial=await indexSkills(nodes,load);
 assert.ok(partial.every(row=>row.unavailable));
 assert.equal(calls,1);
 assert.equal(searchSkills('恢复后',partial).length,0);
 online=true;
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,1,'network restoration does not trigger background retries');
 const recovered=await indexSkills(nodes,load);
 assert.deepEqual(searchSkills('恢复后',recovered).map(hit=>hit.node.id),['x','y']);
 await indexSkills(nodes,load);
 assert.equal(calls,2,'successful sets remain cached');
});

test('R1 #12 / former #17: recovering a verb index can enrich a previously available course tree',async(t)=>{
 const raw=await json('verben/catalog-index.json'),{sets}=await json('inhalte/lernen/katalog.json');
 const tree=createCourseZoom(sets.filter(canOpenNetworkTarget),network);
 const originalFetch=globalThis.fetch, originalDispatch=globalThis.dispatchEvent;
 let online=false,calls=0,notices=0;
 t.after(()=>{globalThis.fetch=originalFetch;globalThis.dispatchEvent=originalDispatch;});
 globalThis.fetch=async ()=>{calls++;if(!online)throw Error('offline');return new Response(JSON.stringify(raw),{headers:{'Content-Type':'application/json'}});};
 globalThis.dispatchEvent=event=>{if(event.type==='lernnetz-release-unavailable')notices++;return true;};
 const first=loadVerbIndex();
 assert.strictEqual(first,loadVerbIndex());
 await assert.rejects(first,/offline/);
 assert.equal(notices,0,'optional graph failures must not reload the pinned page');
 assert.deepEqual(verbBranches(tree),[]);
 await assert.rejects(readReleaseFile(new URL('https://example.invalid/course.json')), /offline/);
 assert.equal(notices,1,'default recovery for mandatory release content stays unchanged');
 online=true;
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,2);
 const verbIndex=await loadVerbIndex();
 const paths=attachVerbBranches(tree,verbIndex);
 const path=paths.get('verb:bestellen');
 assert.ok(path);
 assert.ok(zoomPath(tree,path).at(-1).children.some(item=>item.id==='verb:bestellen'));
 assert.equal(paths.size,152);
 assert.strictEqual(await loadVerbIndex(),verbIndex);
 assert.equal(calls,3,'one deliberate retry, then a successful cache hit');
});

test('R1 #13–14: course pagination remains bounded and the same query also returns independent skills',async()=>{
 const rows=await json('inhalte/lernen/lernnetz-suche.json');
 const first=searchCourse(rows,'Termin',courseSearchPageSize);
 const next=searchCourse(rows,'Termin',courseSearchPageSize,courseSearchPageSize);
 assert.ok(first.count>8);
 assert.equal(first.count,next.count);
 assert.equal(first.items.length,8);
 assert.ok(next.items.length>0&&next.items.length<=8);
 assert.ok(next.items.every(item=>!first.items.some(other=>other.id===item.id)));
 const records=await indexSkills(network.nodes,retryableRead(id=>json('inhalte/lernen/sets/'+id+'.json')));
 const direct=searchCourse(rows,'换站台');
 const skills=searchSkills('换站台',records);
 assert.ok(direct.items.some(item=>item.id===JSON.stringify(['finder-24','a1-alltag-o02'])));
 assert.ok(skills.some(item=>item.node.id==='zug-gleiswechsel-hoeren'));
});

test('R1 #15: browser-return payload restores the centered verb, then its exact previous position',()=>{
 const source='einkaufen-transfer-marktbestellung';
 const before={ids:[],skillId:source,skillStack:['einkaufen-obst-bestellen'],entryId:null,entryStack:[],
   verbId:null,highlight:null,focus:'verb:bestellen',pose:{dx:21,dy:-35,rootAnchor:{x:129,y:251}}};
 const centered={ids:[],skillId:null,entryId:null,verbId:'verb:bestellen',mode:'map',afterEntry:true,
   pose:{dx:42,dy:-7,rootAnchor:null},reverseFrames:[before]};
 const isSkill=id=>network.nodes.some(n=>n.id===id&&n.position);
 const restore=raw=>restoreCourseContext(raw,{isSkill,isEntry:()=>false,allow:canOpenNetworkTarget});
 const restored=restore(JSON.parse(JSON.stringify(centered)));
 assert.equal(restored.verbId,'verb:bestellen');
 assert.deepEqual(restored.pose,centered.pose);
 assert.deepEqual(restored.reverseFrames.pop(),before);
 assert.equal(restore({...centered,ids:['pruefungstraining-gesamt']}),null);
 assert.equal(restore({...centered,pose:{dx:Infinity,dy:0}}).pose,null);
});

test('R1 #16: a real deep-map leaf falls back to its authored Chinese title, never the generic item label',async()=>{
 const {sets}=await json('inhalte/lernen/katalog.json');
 const {entries}=await json('inhalte/lernen/sets/finder-24.json');
 const set=sets.find(n=>n.id==='finder-24'),entry=entries.find(e=>e.id==='a1-alltag-o02');
 assert.equal(entry.zh,undefined);
 assert.equal(entryChineseTitle(entry,'课程练习'),'站台变更广播');
 assert.equal(entryChineseTitle({zh:'句子',titleZh:'标题'}),'句子');
 const leaf=entriesInZoom({set,range:[0,set.count]},entries).find(item=>item.id===JSON.stringify(['finder-24','a1-alltag-o02']));
 assert.equal(leaf.title[1],'站台变更广播');
 assert.match(leaf.href,/#ueben\/finder-24\/a1-alltag-o02$/);
});

test('R1 #18: center by both axes at 320 and 390, including an offscreen search result',()=>{
 for(const width of [320,390]){
   const viewport={left:8,top:180,width,height:340};
   for(const [left,top] of [[width*.24+2,210],[width+60,590],[-59,100]]){
     const dot={left,top,width:14,height:14},delta=centerOffset(viewport,dot);
     assert.equal(dot.left+dot.width/2+delta.x,viewport.left+width/2);
     assert.equal(dot.top+dot.height/2+delta.y,viewport.top+viewport.height/2);
   }
 }
});
