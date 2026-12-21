import test from 'node:test';
import assert from 'node:assert/strict';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {focusLinks,focusView,stepFocus,showFocusRelations,focusStatus} from '../modules/study/skill-network-focus.js';
import {fitSpreadZoom} from '../modules/study/skill-network-spread.js';

const g=createNetwork(), byId=new Map(g.nodes.map(n=>[n.id,n]));
test('Hana: distant transfers do not shrink the initial focus around the learning sequence',()=>{
 const node=byId.get('grundlagen-wohnort'),links=focusLinks(g.edges,node.id),focus=stepFocus(node,links,byId);
 const before=fitSpreadZoom(focusView(node,Object.values(links).flat().map(id=>byId.get(id))).z);
 assert.ok(focus.view.z>before*1.3);
 assert.equal(focus.view.x,node.x);
 assert.equal(focus.view.y,node.y);
 assert.equal(showFocusRelations(focus,focus.view.z),false);
 assert.equal(showFocusRelations(focus,focus.view.z*1.28),true);
 assert.ok(focus.context.has('menschen-wohnort'));
 assert.match(focusStatus(node,byId.get(node.group)),/Schritt 3.*第 3 步/);
});
test('every individual learning step has finite framing and its own bilingual context',()=>{
 const steps=g.nodes.filter(n=>n.position);
 assert.ok(steps.length>=100);
 for(const n of steps){
  const links=focusLinks(g.edges,n.id), focus=stepFocus(n,links,byId);
  assert.ok(focus.view.z>=.75&&focus.view.z<4,n.id);
  assert.equal(focus.view.x,n.x);assert.equal(focus.view.y,n.y);
  for(const id of [...links.before,...links.after])assert.ok(!focus.context.has(id));
  assert.match(focusStatus(n,byId.get(n.group)),new RegExp('Schritt '+n.position+' · '));
 }
});
test('steps with only transfer links do not become isolated',()=>{
 const n=byId.get('grundlagen-wohnort'),focus=stepFocus(n,{before:[],after:[],reuseBefore:[],reuseAfter:['menschen-wohnort']},byId);
 assert.equal(showFocusRelations(focus,focus.view.z),true);
});

test('a narrow selected label wraps next to the dot instead of disappearing', async ()=>{
 const {focusLabelLines,placeGraphLabels}=await import('../modules/study/skill-network-labels.js');
 const measure=label=>Math.max(label[0].length*8,label[1].length*12);
 const label=['Wo wohnt Hana jetzt?','Hana 现在住在哪里？'];
 assert.deepEqual(focusLabelLines(label,116,measure).filter(l=>!l.zh).map(l=>l.text),['Wo wohnt Hana','jetzt?']);
 const [placed]=placeGraphLabels([{id:'grundlagen-wohnort',group:'grundlagen',position:3,kind:'step',x:0,y:0,title:label}],{
  picked:'grundlagen-wohnort',focused:true,view:{x:0,y:0,z:1.6},labelScale:2.9,measure,radius:()=>20
 });
 assert.equal(placed.id,'grundlagen-wohnort');
 assert.ok(placed.lines.some(l=>l.zh));
});
