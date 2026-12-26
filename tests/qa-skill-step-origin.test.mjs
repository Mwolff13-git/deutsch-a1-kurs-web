import test from 'node:test';
import assert from 'node:assert/strict';
import {rememberSkillMapClick} from '../modules/study/skill-step-origin.js';
import {createSkillNavigation} from '../modules/study/course-study-origin.js';

const base='https://example.test/course/',map=base+'faehigkeiten-baum.html';
const branch='#lernweg/faehigkeiten/grundlagen',first=branch+'/grundlagen-name',next=branch+'/grundlagen-herkunft';
const options='?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b',origin=map+options;
const marked='?netz-ursprung=all&netz-gruppen=v2-voll&netz-gesten=b';
const detail='#faehigkeiten/sich-und-andere-vorstellen/folge';
function browser(href,referrer='',type='navigate',storage=new Map(),state={existing:true}){
 const b={
  location:{href},history:{state,replaceState(value){this.state=value;},pushState(value,_title,url){this.state=value;b.location.href=url;}},
  document:{referrer},performance:{getEntriesByType:()=>[{type,name:href}]},
  sessionStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)},
  HashChangeEvent:class {constructor(type,detail){Object.assign(this,detail,{type});}},
  dispatchEvent:event=>{b.lastEvent=event;},
 };
 return b;
}
const tap=(href,modifiers={})=>({button:0,target:{closest:()=>({href,target:'',hasAttribute:()=>false})},...modifiers});
test('clean source allows return; markers and spurious referrers do not',()=>{
 const b=browser(base+marked+first,origin);
 const href=new URL(createSkillNavigation(b).returnHref());
 assert.equal(href.searchParams.get('netz-gesten'),'b');assert.equal(href.searchParams.get('netz-zurueck'),'1');
 assert.equal(href.pathname,'/course/faehigkeiten-baum.html');assert.equal(b.history.state.existing,true);
 for(const [target,ref] of [
   [marked+first,''],[marked+first,map.replace('/course/','/other/')+options],
   [marked+first,origin.replace('example.test','another.test')],
   [marked+first,origin+'&netz-gruppen=v2-voll'],
   [marked.replace('gesten=b','gesten=a')+first,origin],
   [marked+'&netz-ursprung=pilot'+first,origin],
   [marked+first+'/other',origin],
 ]){
   assert.equal(createSkillNavigation(browser(base+target,ref)).returnHref(),null,target+' / '+ref);
 }
});
test('only matching navigation entry comes from the map, not initial hash drift, reload or SPA entry',()=>{
 const drift=browser(base+'#start',origin);
 drift.location.href=base+first;
 assert.equal(createSkillNavigation(drift).returnHref(),null);
 const b=browser(base+first,origin);
 const context=createSkillNavigation(b);
 assert.ok(context.returnHref());
 const saved=b.history.state;
 b.location.href=base+next;b.history.state=null;
 assert.equal(context.returnHref(),null);
 b.location.href=base+first;b.history.state=saved;
 assert.ok(context.returnHref());
 assert.ok(createSkillNavigation(browser(base+first,origin,'reload',new Map(),saved)).returnHref());
 assert.equal(createSkillNavigation(browser(base+first,origin,'reload')).returnHref(),null);
});
test('explicit same-branch controls carry only their own navigation entry',()=>{
 const b=browser(base+first,origin),context=createSkillNavigation(b);
 let handler,prevented=false;
 context.carry({href:base+next,addEventListener:(_name,listener)=>{handler=listener;}});
 handler(tap(base+next,{ctrlKey:true,preventDefault(){prevented=true;}}));
 assert.equal(prevented,false);
 handler(tap(base+next,{preventDefault(){prevented=true;}}));
 assert.equal(prevented,true);assert.ok(context.returnHref());
 assert.equal(b.lastEvent.type,'hashchange');
 assert.equal(b.lastEvent.newURL,base+next);
 assert.equal(b.lastEvent.oldURL,base+first);
 const stale=b.history.state;b.location.href=base+first;
 assert.equal(context.returnHref(),null);
 b.location.href=base+next;b.history.state=stale;
 assert.ok(context.returnHref());
});
test('genuine ability anchor handoff is exact, one-shot and independent of learner storage',()=>{
 const storage=new Map(),mapTab=browser(origin+detail,'','navigate',storage);
 const target=base+marked+first;
 rememberSkillMapClick(tap(target,{shiftKey:true}),mapTab);
 assert.equal(storage.size,0);
 rememberSkillMapClick(tap(target),mapTab);
 assert.equal(storage.size,1);
 const ctx=createSkillNavigation(browser(target,origin,'navigate',storage));
 assert.equal(new URL(ctx.returnHref()).hash,detail);
 assert.equal(storage.size,0);
 assert.equal(createSkillNavigation(browser(target,'','navigate',storage)).returnHref(),null);
 const disabled=browser(target,origin);
 Object.defineProperty(disabled,'sessionStorage',{get(){throw Error('unavailable');}});
 assert.ok(createSkillNavigation(disabled).returnHref());
 const wrong=browser(base+marked+next,'','navigate',storage);
 rememberSkillMapClick(tap(target),mapTab);
 assert.equal(createSkillNavigation(wrong).returnHref(),null);
 assert.equal(storage.size,0);
});

test('course may drop an inactive folge on the same history entry without losing the exact ability return',()=>{
 const storage=new Map(),mapTab=browser(origin+detail,'','navigate',storage);
 const target=base+marked+'&folge=sich-und-andere-vorstellen'+first;
 rememberSkillMapClick(tap(target),mapTab);
 const b=browser(target,origin,'navigate',storage),context=createSkillNavigation(b);
 b.location.href=base+marked+first;
 assert.equal(new URL(context.returnHref()).hash,detail);
 b.location.href=base+marked+next;
 assert.equal(context.returnHref(),null);
});
