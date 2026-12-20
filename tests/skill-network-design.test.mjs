import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateGraphContext,readGraphContext,writeGraphContext,isGraphTap} from '../modules/study/skill-network-context.js';
import {hubGraphTitle,placeGraphLabels,shortGraphText} from '../modules/study/skill-network-labels.js';
const root={id:'a1-root',kind:'root',x:0,y:0,title:['A1','入门']};
const hub={id:'grundlagen',group:'grundlagen',kind:'hub',x:0,y:-150,title:['Gemeinsamer Einstieg','共同基础']};
const step={id:'grundlagen-name',group:'grundlagen',kind:'step',x:0,y:-80,title:['Nenne deinen Namen auf Deutsch','用德语说出你的名字']};
const byId=new Map([root,hub,step].map(n=>[n.id,n]));
const intent={selected:step.id,group:step.group,cross:false,view:{x:0,y:-45,z:2.3}};
test('restores valid context from and writes only the graph state to tab storage',()=>{
 const map=new Map();
 const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 assert.equal(writeGraphContext({...intent,privateText:'not stored',view:{...intent.view,other:'omitted'}},byId,storage),true);
 assert.deepEqual(readGraphContext(byId,storage),intent);
});
test('bad storage, unknown ids, mismatched branches and unbounded view are rejected',()=>{
 assert.equal(readGraphContext(byId,{getItem(){throw Error()}}),null);
 assert.equal(readGraphContext(byId,{getItem:()=>'{no'}),null);
 assert.equal(validateGraphContext({...intent,selected:'removed'},byId),null);
 assert.equal(validateGraphContext({...intent,group:'zug'},byId),null);
 assert.equal(validateGraphContext({...intent,view:{x:700,y:0,z:9}},byId),null);
 assert.equal(validateGraphContext({...intent,cross:'true'},byId),null);
});
test('default gesture only explains the same edge within a 6 px tap tolerance',()=>{
 const start={x:0,y:0,moved:false};
 assert.equal(isGraphTap(start,{clientX:6,clientY:0},true),true);
 assert.equal(isGraphTap(start,{clientX:6.1,clientY:0},true),false);
 assert.equal(isGraphTap(start,{clientX:0,clientY:0},false),false);
 assert.equal(isGraphTap({...start,moved:true},{clientX:0,clientY:0},true),false);
});
test('model labels only hubs in overview and prioritizes selected in focus',()=>{
 const view={x:0,y:0,z:1};
 assert.deepEqual(hubGraphTitle(hub),['Grundlagen','共同基础']);
 assert.deepEqual(placeGraphLabels([root,hub,step],{focused:false,view}).map(x=>x.id),[hub.id]);
 const neighbor={...step,id:'neighbor',x:step.x+2};
 const focused=placeGraphLabels([neighbor,step],{picked:step.id,focused:true,view,labelScale:2});
 assert.equal(focused[0].id,step.id);
 assert.match(shortGraphText(step.title)[0],/…$/);
});

import {createNetwork} from '../modules/study/skill-network-model.js';
test('real overview keeps all six bilingual branch labels in a narrow view',()=>{
 const {nodes}=createNetwork();
 const placed=placeGraphLabels(nodes,{picked:'a1-root',focused:false,view:{x:0,y:0,z:1},labelScale:2.45});
 assert.equal(placed.length,6);
 assert.ok(placed.every(x=>x.label[0]&&x.label[1]));
});
