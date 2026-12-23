import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cleanNetworkState,cleanNetworkFrame,readNetworkState,writeNetworkState,resolveNetworkSwitch} from '../modules/study/network-v4-session.js';
const frame={mode:'themes',focus:'t:reisen',level:3,camera:{x:1600,y:-2200,z:.22},viewport:{width:320,height:400}};
test('V4 stores adaptive geometry exactly without old fixed bounds',()=>{
 const data=new Map(),s={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)};
 assert.equal(writeNetworkState('pilot',{mode:'themes',views:{themes:{frame,history:[frame],list:true}}},s),true);
 assert.deepEqual(readNetworkState('pilot',s).views.themes,{frame,history:[frame],list:true});
 assert.deepEqual(readNetworkState('all',s).views,{});
});
test('malformed or cross-mode histories fail safely and are bounded',()=>{
 assert.equal(cleanNetworkFrame({...frame,camera:{x:0,y:0,z:Infinity}}),null);
 const raw={views:{themes:{frame,history:[...Array(35).fill(frame),{...frame,mode:'steps'},null]}}};
 assert.equal(cleanNetworkState(raw).views.themes.history.length,22);
 assert.equal(readNetworkState('pilot',{getItem:()=>'{'}).mode,'themes');
});
test('switching keeps the shared canonical ID, not an unrelated target camera',()=>{
 const root='a1-root',focus='verb:abfahren',available=id=>[root,focus,'t:reisen'].includes(id);
 const historical={...frame,mode:'steps'},target={frame:historical,history:[historical],list:true};
 assert.deepEqual(resolveNetworkSwitch(focus,target,available,root),{focus,frame:null,history:[historical],list:true});
 assert.equal(resolveNetworkSwitch('t:reisen',target,available,root).frame,historical);
 assert.equal(resolveNetworkSwitch('missing',target,available,root).focus,'t:reisen');
 assert.equal(resolveNetworkSwitch('missing',null,available,root).focus,root);
});

 test('thematic package history keeps only validated V4 context token shapes',()=>{
  const frame={mode:'themes',focus:'package:set:abc',level:4,camera:{x:0,y:0,z:1},viewport:{width:390,height:480}};
  assert.equal(cleanNetworkFrame({...frame,packageSubtopicId:'sub:person:personal-contact'}).packageSubtopicId,'sub:person:personal-contact');
  assert.equal(cleanNetworkFrame({...frame,packageThemeId:'t:person'}).packageThemeId,'t:person');
  assert.equal(cleanNetworkFrame({...frame,level:3,packageSubtopicId:'sub:person:personal-contact'}).packageSubtopicId,undefined);
  assert.equal(cleanNetworkFrame({...frame,packageThemeId:'../../arbitrary'}).packageThemeId,undefined);
 });

test('V5 optional semantic context persists canonical package, exact camera, page and Back',()=>{
 const pkg={...frame,level:4,focus:'package:set:lernweg-tag-01',packageSubtopicId:'sub:person:personal-contact',
   nodesPage:1,wholeBranch:true},group={...pkg,groupKey:'slice:personal-contact-names',nodesPage:0,wholeBranch:false};
 const data=new Map(),storage={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)};
 assert.equal(writeNetworkState('pilot',{mode:'themes',views:{themes:{frame:group,history:[pkg],list:false}}},storage),true);
 assert.deepEqual(readNetworkState('pilot',storage).views.themes,{
   frame:cleanNetworkFrame(group),history:[pkg],list:false});
 assert.equal(cleanNetworkFrame(group).groupKey,group.groupKey);
 assert.equal(cleanNetworkFrame({...pkg,groupKey:'sub:person:personal-contact'}).groupKey,'sub:person:personal-contact');
 assert.equal(cleanNetworkFrame({...group,focus:'view-group:package:set:lernweg-tag-01:slice:personal-contact-names'}).groupKey,undefined);
 assert.equal(cleanNetworkFrame({...group,groupKey:'slice:../../arbitrary'}).groupKey,undefined);
 assert.equal(cleanNetworkFrame({...group,mode:'steps'}).groupKey,undefined);
 assert.equal(cleanNetworkFrame({...group,level:5}),null);
});
