import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {rememberSkillMapClick} from '../modules/study/skill-step-origin.js';
import {createSkillNavigation} from '../modules/study/course-study-origin.js';
import {pilotRoute} from '../modules/study/rail-pilot-data.js';

const base='https://test.example/course/', map=base+'faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b';
const markers='?netz-ursprung=all&netz-gruppen=v2-voll&netz-gesten=b';
const section='#lernweg/faehigkeiten/grundlagen', name=section+'/grundlagen-name';
const rail=pilotRoute('ziffern'),railOverview=pilotRoute(),railFinish=pilotRoute('abschluss');
function fixture(href,referrer,mapStorage=new Map(),type='navigate',state=null){
 const browser={
  document:{referrer},location:{href},history:{state,replaceState(record){this.state=record;},pushState(record,_title,url){this.state=record;browser.location.href=url;}},
  performance:{getEntriesByType:()=>[{type,name:href}]},
  sessionStorage:{getItem:key=>mapStorage.get(key),setItem:(key,value)=>mapStorage.set(key,value),removeItem:key=>mapStorage.delete(key)},
  HashChangeEvent:class {constructor(type,detail){Object.assign(this,detail,{type});}},
  dispatchEvent:event=>{browser.lastEvent=event;},
 };
 return browser;
}
const activate=(href,extra={})=>({button:0,target:{closest:()=>({href,target:'',hasAttribute:()=>false})},...extra});
function move(context,href,extra={}){
 let handler,prevented=false;
 context.carry({href,addEventListener:(_name,fn)=>{handler=fn;}});
 handler(activate(href,{preventDefault(){prevented=true;},...extra}));
 return prevented;
}

test('rail direct, copied markers and inappropriate course or route do not receive map context',()=>{
 for(const [hash,referrer] of [[rail,''],[rail, map.replace('/course/','/foreign/')],[rail,map.replace('test.example','other.example')],
   [pilotRoute('invalid'),map],[pilotRoute('ziffern')+'/foreign',map],[railOverview+'?wiederholen=1',map]]){
   const fixtureBrowser=fixture(base+markers+hash,referrer);
   assert.equal(createSkillNavigation(fixtureBrowser).returnHref(),null,hash+' '+referrer);
 }
});

test('rail can carry only local overview, next, finish and repeat; history returns keep their own context',()=>{
 const b=fixture(base+markers+rail,map),ctx=createSkillNavigation(b),stored=b.history.state;
 const returned=ctx.returnHref();
 assert.equal(new URL(returned).searchParams.get('netz-zurueck'),'1');
 assert.equal(move(ctx,base+markers+railOverview),true);
 assert.equal(ctx.returnHref(),returned);
 assert.equal(move(ctx,base+markers+rail+'?wiederholen=1',{shiftKey:true}),false);
 assert.equal(move(ctx,base+markers+rail+'?wiederholen=1'),true);
 assert.equal(ctx.returnHref(),returned);
 assert.equal(move(ctx,base+markers+railFinish),true);
 assert.equal(ctx.returnHref(),returned);
 assert.equal(move(ctx,base+markers+'#lernweg/faehigkeiten/unterwegs/unterwegs-zimmer'),false);
 assert.equal(move(ctx,base+markers+'#lernweg'),false);
 const completion=b.history.state;
 b.location.href=base+markers+rail;b.history.state=stored;
 assert.equal(ctx.returnHref(),returned);
 b.location.href=base+markers+railFinish;b.history.state=completion;
 assert.equal(ctx.returnHref(),returned);
 const reload=fixture(b.location.href,map,new Map(),'reload',completion);
 assert.equal(createSkillNavigation(reload).returnHref(),returned);
});

test('a real same-course map section entry can move within its own skill branch, not across branches or into rail',()=>{
 const detail='#faehigkeiten/sich-und-andere-vorstellen/folge',store=new Map();
 const proper=base+markers+section;
 rememberSkillMapClick(activate(proper),fixture(map+detail,'',store));
 const b=fixture(proper,map,store),ctx=createSkillNavigation(b);
 assert.equal(new URL(ctx.returnHref()).hash,detail);
 assert.equal(move(ctx,base+markers+name),true);
 assert.equal(new URL(ctx.returnHref()).hash,detail);
 assert.equal(move(ctx,base+markers+section+'/abschluss'),true);
 assert.equal(move(ctx,base+markers+section+'?wiederholen=1'),true);
 assert.equal(move(ctx,base+markers+railOverview),false);
 assert.equal(move(ctx,base+markers+'#lernweg/faehigkeiten/unterwegs'),false);
});

test('rail exact ability hash is delivered once; expired, mismatched and modifier handoffs fail closed',()=>{
 // This verified capability ID is loaded from the course's authored map.
 const validDetail='#faehigkeiten/sich-und-andere-vorstellen/folge';
 const target=base+markers+rail,storage=new Map(),source=fixture(map+validDetail,'',storage);
 rememberSkillMapClick(activate(target,{ctrlKey:true}),source);
 assert.equal(storage.size,0);
 rememberSkillMapClick(activate(target),source);
 const ctx=createSkillNavigation(fixture(target,'',storage));
 assert.equal(new URL(ctx.returnHref()).hash,validDetail);
 assert.equal(createSkillNavigation(fixture(target,'',storage)).returnHref(),null);
 rememberSkillMapClick(activate(target),source);
 for(const [key,value] of storage)storage.set(key,JSON.stringify({...JSON.parse(value),time:Date.now()-18000}));
 assert.equal(createSkillNavigation(fixture(target,'',storage)).returnHref(),null);
 const alien=fixture(map.replace('/course/','/foreign/')+validDetail,'',storage);
 rememberSkillMapClick(activate(target),alien);
 const unrelated=fixture(base+markers+'#ueben',map,storage);
 assert.equal(createSkillNavigation(unrelated).returnHref(),null);
 assert.equal(storage.size,0);
});

test('a tentative early anchor never proves an unpublished target or unknown ability',()=>{
 const store=new Map();
 const unknown=base+markers+pilotRoute('unpublished-step');
 const source=fixture(map+'#faehigkeiten/not-an-authored-ability/folge','',store);
 rememberSkillMapClick(activate(unknown),source);
 assert.equal(store.size,1,'syntactically safe local activation can be captured early');
 assert.equal(createSkillNavigation(fixture(unknown,map,store)).returnHref(),null);
 assert.equal(store.size,0);
 const target=base+markers+rail;
 rememberSkillMapClick(activate(target),source);
 const href=new URL(createSkillNavigation(fixture(target,map,store)).returnHref());
 assert.equal(href.hash,'','unknown capability hash is never returned');
 assert.equal(href.searchParams.get('netz-zurueck'),'1','genuine map without a known detail restores the graph');
});


test('map entry keeps an immediate observer without preloading course registries',async()=>{
 const observer=await readFile(new URL('../modules/study/skill-step-origin.js',import.meta.url),'utf8');
 const entry=await readFile(new URL('../modules/study/network-v4-entry.js',import.meta.url),'utf8');
 assert.deepEqual([...observer.matchAll(/^import .*? from ['"](.*?)['"];?$/gmu)].map(match=>match[1]),['./network-return-route.js']);
 assert.doesNotMatch(observer,/\bimport\(/u);
 assert.match(entry,/import \{rememberSkillMapClick\} from ['"]\.\/skill-step-origin\.js['"]/u);
});
