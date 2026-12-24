import assert from 'node:assert/strict';
import test from 'node:test';
import {opticalZoomState,orderedBranchRows,orderNetworkMarks,pilotCanvasHeight,pilotTargetGrid,readPilotInteraction,readZoomGesturePreference,writeZoomGesturePreference,squaredPilotHit} from '../modules/study/network-v2-interaction.js';
const query=s=>new URLSearchParams(s);
const root={id:'existing:section',kind:'subtopic'};
const rows=Array.from({length:6},(_,i)=>({
 id:'existing:'+i,href:'/lernen?nr='+i,progressId:'progress:'+i,
 title:i%2?['Die richtige Abfahrt finden','查找正确的发车时间']:['Im Büro einen Termin vereinbaren','在办公室预约时间']
}));
const labels=(row,width)=>({w:Math.min(width,Math.max(row.title[0].length*7,row.title[1].length*13)),
 h:Math.ceil(row.title[0].length*7/width)*18+Math.ceil(row.title[1].length*13/width)*16});
test('A08 permanent gesture selector does not expand the semantic pilot and defaults to A',()=>{
 assert.deepEqual(readPilotInteraction(query(''),'all'),{compare:false,variant:'a',panThreshold:5});
 assert.deepEqual(readPilotInteraction(query('netz-gesten=b'),'all'),{compare:false,variant:'b',panThreshold:5});
 assert.deepEqual(readPilotInteraction(query('netz-gesten=a'),'pilot'),{compare:true,variant:'a',panThreshold:8});
 assert.deepEqual(readPilotInteraction(query('netz-gesten=b'),'pilot'),{compare:true,variant:'b',panThreshold:8});
 assert.deepEqual(readPilotInteraction(query('netz-gruppen=v2'),'all'),{compare:true,variant:'a',panThreshold:8});
 assert.deepEqual(readPilotInteraction(query('netz-gruppen=v2&netz-gesten=b'),'all'),{compare:true,variant:'b',panThreshold:8});
});
test('A07 last gesture selection is stored independently of learning progress and explicit links override it',()=>{
 const values=new Map();const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 assert.equal(readZoomGesturePreference(storage),null);
 assert.equal(writeZoomGesturePreference('b',storage),true);
 assert.equal(readZoomGesturePreference(storage),'b');
 assert.equal(readPilotInteraction(query(''),'all',readZoomGesturePreference(storage)).variant,'b');
 assert.equal(readPilotInteraction(query('netz-gesten=a'),'all',readZoomGesturePreference(storage)).variant,'a');
 assert.equal(readPilotInteraction(query('netz-gesten=invalid'),'all',readZoomGesturePreference(storage)).variant,'b');
 assert.equal(writeZoomGesturePreference('not-a-mode',storage),false);
 assert.equal(values.size,1);assert.equal([...values.values()][0],'b');
 const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
 assert.equal(readZoomGesturePreference(blocked),null);assert.equal(writeZoomGesturePreference('a',blocked),false);
});
test('A06 ordered list preserves canonical identity and route, deduplicates without reviving inaccessible rows',()=>{
 const rejected={...rows[0],hidden:true};
 const permitted=orderedBranchRows([null,rejected,rows[2],rows[0],rows[2],{},rows[1]],n=>!n.hidden);
 assert.deepEqual(permitted,[rows[2],rows[0],rows[1]]);
 assert.equal(permitted[0],rows[2]);
 assert.equal(permitted[1].progressId,rows[0].progressId);
});
test('T08 regular 14 step groups keep the canonical DOM order through each active-node repaint',()=>{
 const groups=['sgrp:1:words','sgrp:2:words','sgrp:2:grammar','sgrp:2:reading','sgrp:3:grammar',
   'sgrp:3:listening','sgrp:3:reading','sgrp:3:response','sgrp:4:listening','sgrp:4:reading','sgrp:4:response',
   'sgrp:5:listening','sgrp:5:reading','sgrp:5:response'];
 const source=['a1-root','unterwegs-zugpilot',...groups,'preview:old','preview:new'].map(id=>({id}));
 const marks=source.map(n=>({id:n.id,p:{x:10,y:20},hit:22,attrs:{tabindex:n.id.startsWith('preview:')?'-1':'0'}}));
 const expected=marks.map(m=>m.id);
 for(const active of marks){
   // Model the prior visual priority order. Every focused mark may move
   // immediately behind the root, even though its geometry is unchanged.
   const painted=[active,...marks.filter(m=>m!==active).reverse()];
   const sorted=orderNetworkMarks(painted,source);
   assert.deepEqual(sorted.map(m=>m.id),expected);
   assert.deepEqual(sorted.filter(m=>m.attrs.tabindex==='0').slice(2).map(m=>m.id),groups);
   for(const [i,mark] of sorted.entries())assert.equal(mark,marks[i]);
 }
 const subset=[marks[14],marks[0],marks[6]];
 assert.deepEqual(orderNetworkMarks(subset,source),[marks[0],marks[6],marks[14]],'hidden marks cannot reappear');
});
test('A07 measured bilingual targets reserve disjoint 44px zones in a bounded pilot page',()=>{
 for(const [width,height,count] of [[280,445,6],[320,540,6],[390,590,6],[844,213,6],[320,252,4]]){
   const planned=pilotTargetGrid(rows.slice(0,count),root,{width,height},labels);
   assert.ok(planned,width+'×'+height);
   assert.deepEqual([...planned.positions.keys()],[root.id,...rows.slice(0,count).map(row=>row.id)]);
   const targets=rows.slice(0,count).map(row=>planned.positions.get(row.id));
   for(const [i,p] of targets.entries()){
     assert.ok(p.x>=22&&p.x<=width-22&&p.y>=22&&p.y<=height-22);
     assert.ok(planned.labels.get(rows[i].id).h>=34);
     for(const q of targets.slice(i+1))assert.ok(Math.abs(p.x-q.x)>44||Math.abs(p.y-q.y)>44);
   }
 }
});
test('A07 small viewport, overlong or missing measurement stays reachable via non-grid fallback',()=>{
 assert.equal(pilotTargetGrid(rows,root,{width:280,height:144},labels),null);
 assert.equal(pilotTargetGrid(rows,root,{width:390,height:600},()=>null),null);
 assert.equal(pilotTargetGrid([...rows,rows[0]],root,{width:390,height:600},labels),null);
 assert.equal(pilotTargetGrid([{...rows[0],id:root.id}],root,{width:390,height:600},labels),null);
 assert.equal(orderedBranchRows(rows).length,6);
 assert.equal(pilotCanvasHeight(844,205,80),535);
 assert.equal(pilotCanvasHeight(390,130,70),166);
 assert.equal(pilotCanvasHeight(390,300,70),144);
 assert.equal(pilotCanvasHeight(844,NaN,80),null);
});
test('A07 hit checks square corners and rejects both neighbouring and non-square points',()=>{
 const target={x:100,y:120,square:true,hit:22};
 assert.equal(squaredPilotHit({x:78,y:98},target),true);
 assert.equal(squaredPilotHit({x:122,y:142},target),true);
 assert.equal(squaredPilotHit({x:123,y:142},target),false);
 assert.equal(squaredPilotHit({x:78,y:97},target),false);
 assert.equal(squaredPilotHit({x:100,y:120},{...target,square:false}),false);
});
test('A08 optical min/max never doubles as previous-view navigation',()=>{
 assert.deepEqual(opticalZoomState({z:.7},{z:.7}),{canIn:true,canOut:false});
 assert.deepEqual(opticalZoomState({z:.8},{z:.7}),{canIn:true,canOut:true});
 assert.deepEqual(opticalZoomState({z:8},{z:.7}),{canIn:false,canOut:true});
 assert.deepEqual(opticalZoomState({z:1},null),{canIn:false,canOut:false});
});
