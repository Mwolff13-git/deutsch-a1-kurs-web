import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {trackTaskState,trackGroupSummary,trackEdgeState,trackRelationState,trackDirection,trackCaptionChoice} from '../modules/study/network-step-tracks.js';
import {stepCompletionRules} from '../modules/study/network-step-completion.js';
import {layoutStepGroups,STEP_LANES} from '../modules/study/network-step-groups.js';
import {BONN_ENTRY,BONN_STEP} from '../modules/study/network-v4-data.js';

test('completion expectations cover 108 canonical targets and match real exercise semantics',()=>{
 assert.equal(Object.keys(stepCompletionRules).length,108);
 assert.match(execFileSync(process.execPath,['tools/build-step-completion-rules.mjs','--check'],{encoding:'utf8'}),/108 completion rules/);
});

test('incorrect, mismatched completion evidence and due refresh stay yellow',()=>{
 const rules={card:'learned',objective:'correct',open:'reviewed'};
 const records=new Map([
   ['card',{result:'learned',dueAt:null}],['objective',{result:'reviewed',dueAt:null}],
   ['open',{result:'reviewed',dueAt:50}],['wrong',{result:'attempted',dueAt:500}]
 ]);
 const state=(id,now)=>trackTaskState(records,id,now,rules);
 assert.equal(state('missing',10),'fresh');assert.equal(state('card',10),'learned');
 assert.equal(state('objective',10),'active');assert.equal(state('open',49),'learned');
 assert.equal(state('open',50),'active');assert.equal(state('wrong',10),'active');
 records.set('open',{result:'correct',dueAt:50});assert.equal(state('open',49),'active');
 records.set('objective',{result:'correct',dueAt:50});assert.equal(state('objective',49),'learned');
});

test('Bonn aliases are counted once; an empty group is never learned',()=>{
 const records=new Map([[BONN_ENTRY,{result:'correct',dueAt:null}]]);
 assert.deepEqual(trackGroupSummary(records,[BONN_STEP,BONN_ENTRY],10),{learned:1,total:1,state:'learned'});
 assert.deepEqual(trackGroupSummary(records,[],10),{learned:0,total:0,state:'fresh'});
 assert.deepEqual(trackGroupSummary(records,[BONN_ENTRY,'grundlagen-wochentage'],10),{learned:1,total:2,state:'active'});
});

test('progress line colours come from the conservative two-endpoint truth table',()=>{
 const expected=[['fresh','fresh','fresh'],['fresh','active','fresh'],['fresh','learned','fresh'],
   ['active','active','active'],['active','learned','active'],['learned','learned','learned']];
 for(const [a,b,colour] of expected){
   assert.equal(trackEdgeState(a,b),colour);assert.equal(trackEdgeState(b,a),colour);
 }
});

test('one unfinished original can never produce a misleading green bundle',()=>{
 const edge={a:'A',b:'B',originals:[{a:'a',b:'b'},{a:'x',b:'y'}]};
 const states=new Map(['A','B','a','b','x','y'].map(k=>[k,'learned']));
 const state=id=>states.get(id);
 assert.equal(trackRelationState(edge,edge,state),'learned');
 states.set('x','active');assert.equal(trackRelationState(edge,edge,state),'active');
 states.set('y','fresh');assert.equal(trackRelationState(edge,edge,state),'fresh');
});

test('only an actual unbundled directed prerequisite/sequence may get an arrow',()=>{
 assert.equal(trackDirection({kind:'graph-sequence',direction:'as-recorded-not-inferred'}),'end');
 assert.equal(trackDirection({kind:'prerequisite',direction:'b-to-a'}),'start');
 assert.equal(trackDirection({kind:'graph-sequence',direction:'bidirectional'}),null);
 assert.equal(trackDirection({kind:'graph-sequence',direction:'forward',fullType:'optional'}),null);
 assert.equal(trackDirection({kind:'graph-relation',direction:'forward'}),null);
 assert.equal(trackDirection({kind:'graph-sequence',direction:'forward',originals:[{kind:'graph-sequence'}]}),null);
});

test('the five fixed lanes stay aligned; ordinary overview layout is unaffected',()=>{
 const grouped={groups:STEP_LANES.flatMap(lane=>[1,2,3,4,5].map(stage=>({id:lane.id+stage,stage,lane,rows:[]}))),interfaceNodes:[]};
 for(const width of [276,320,390,1280]){
   const frame={width,height:472},normal=layoutStepGroups(grouped,frame),tracks=layoutStepGroups(grouped,frame,{tracks:true});
   assert.equal(normal.bands[0].minY,66);assert.equal(tracks.bands[0].minY,33);
   assert.deepEqual(tracks.columns,normal.columns);
   for(const g of grouped.groups){
     const pos=tracks.positions.get(g.id),band=tracks.bands[g.stage-1];
     assert.equal(pos.x,tracks.columns[g.lane.number-1]);
     assert.ok(pos.y-15-22-4>=band.minY+17,'bilingual caption fits above its circle');
     assert.ok(pos.y+20<=band.maxY,'circle plus ring fits its own stage');
   }
 }
});

test('narrow lanes use meaningful bilingual abbreviations rather than overflow or smaller type',()=>{
 const width=44.5,measure=(word,zh)=>[...word].length*(zh?11:6.1);
 const [words,grammar,,,response]=STEP_LANES;
 assert.deepEqual(trackCaptionChoice(words,width,measure),['Wörter','词汇']);
 assert.deepEqual(trackCaptionChoice(grammar,width,measure),['Gramm.','语法']);
 assert.deepEqual(trackCaptionChoice(response,width,measure),['Text','写作']);
 assert.deepEqual(trackCaptionChoice(grammar,140,measure),grammar.title);
 for(const lane of STEP_LANES)assert.ok(trackCaptionChoice(lane,width,measure).every((word,i)=>measure(word,i===1)<=width-3));
});
