import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BONN_ENTRY,BONN_STEP,bonnContextLabel,createV4Index} from '../modules/study/network-v4-data.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {buildStepGroups} from '../modules/study/network-step-groups.js';
import {markNetworkDeparture,networkReturnHref} from '../modules/study/network-return-route.js';
import {canonicalTaskId} from '../modules/study/learning-progress-v2.js';
import {pilotRoute,pilotSections,pilotSteps} from '../modules/study/rail-pilot-data.js';
import {renderPilot} from '../modules/study/rail-pilot.js';
import {RAIL_PORTAL,RAIL_THEME,railThemeTitle,railSeriesTitle,railSeriesLinkTitle,railFamilyTitles} from '../modules/study/rail-series-labels.js';

const documents=Object.fromEntries(['overview','catalog','relations'].map(name=>[name,JSON.parse(readFileSync(
 new URL('../inhalte/lernen/network-v4/'+name+'.json',import.meta.url),'utf8'))]));
const index=(full,options={})=>createV4Index({...documents,full,fullData:fullNetworkData,...options});
const ids=rows=>rows.map(n=>n.id);
const memberIds=g=>g.groups.flatMap(x=>x.members);

test('full Steps overview loses only the historic portal; 19 rail accesses and all canonical records survive',()=>{
 const before=index(false),after=index(true);
 const initial=createV4Index({overview:documents.overview,full:true,fullData:fullNetworkData});
 for(const map of [initial,after]){
   const projection=map.projection('steps');
   assert.ok(!ids(projection.nodes).includes(RAIL_PORTAL));
   assert.ok(!projection.edges.some(e=>[e.a,e.b].includes(RAIL_PORTAL)));
   assert.deepEqual(ids(buildStepGroups(projection).interfaceNodes),['a1-root']);
 }
 assert.ok(ids(before.projection('steps').nodes).includes(RAIL_PORTAL));
 assert.ok(ids(after.projection('steps',{focusId:RAIL_PORTAL}).nodes).includes(RAIL_PORTAL));
 assert.equal(after.get(RAIL_PORTAL).href,pilotRoute());
 assert.deepEqual(after.get(RAIL_PORTAL).title,railSeriesTitle);
 const grouped=buildStepGroups(after.projection('steps')),original=buildStepGroups(before.projection('steps'));
 assert.equal(grouped.groups.length,14);
 assert.equal(memberIds(grouped).length,113);
 assert.equal(grouped.targets.length,108);
 assert.deepEqual(memberIds(grouped),memberIds(original));
 assert.deepEqual(grouped.targets,original.targets);
 assert.equal(pilotSteps.length,19);
 const stage=[0,0,0,0];
 for(const step of pilotSteps){
   const id='zug-'+step.id,n=after.get(id);
   assert.deepEqual(n,before.get(id));
   assert.ok(grouped.memberGroup.has(id),id);
   assert.equal(n.href,pilotRoute(step.id));
   assert.equal(canonicalTaskId(n.progressId),canonicalTaskId(step.source?.join('/')??id));
   stage[n.stage-1]++;
 }
 assert.deepEqual(stage,[3,7,8,1]);
});

test('normal travel theme opens the historic 19-step route with exact comparison and return scope',()=>{
 const before=index(false),after=index(true);
 assert.ok(ids(after.ownedSubtopics('t:reisen')).includes(RAIL_THEME));
 assert.deepEqual(after.get(RAIL_THEME).title,railThemeTitle);
 assert.equal(before.trainSeriesEntrance(RAIL_THEME),null);
 assert.equal(after.trainSeriesEntrance('t:reisen'),null);
 assert.equal(after.trainSeriesEntrance(RAIL_PORTAL),null);
 for(const status of ['active','paused'])assert.equal(index(true,{context:{status}}).trainSeriesEntrance(RAIL_THEME),null);
 const entrance=after.trainSeriesEntrance(RAIL_THEME);
 assert.deepEqual(entrance,{id:RAIL_THEME,kind:'navigation',title:railSeriesLinkTitle,href:pilotRoute()});
 const target=new URL(markNetworkDeparture('./'+entrance.href,
   'https://example.test/course/faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b','all'));
 assert.equal(target.pathname,'/course/');
 assert.equal(target.hash,pilotRoute());
 assert.deepEqual(Object.fromEntries(target.searchParams),{'netz-ursprung':'all','netz-gruppen':'v2-voll','netz-gesten':'b'});
 const back=new URL(networkReturnHref('./faehigkeiten-baum.html',target.href));
 assert.equal(back.pathname,'/course/faehigkeiten-baum.html');
 assert.deepEqual(Object.fromEntries(back.searchParams),{'netz-v4':'all','netz-gruppen':'v2-voll','netz-gesten':'b','netz-zurueck':'1'});
});

test('legacy bilingual search aliases reach the regular theme without leaking pilot labels or changing Bonn routes',()=>{
 const before=index(false),after=index(true);
 const hidden=/Zugpilot|火车试学/u;
 for(const query of ['Zugpilot','火车试学',RAIL_PORTAL,...railThemeTitle]){
   const result=after.search(query);
   assert.ok(ids(result).includes(RAIL_THEME),query);
   assert.ok(!ids(result).includes(RAIL_PORTAL),query);
   for(const n of result)assert.doesNotMatch(n.title.join(' · '),hidden);
 }
 assert.ok(ids(before.search('Zugpilot')).includes(RAIL_PORTAL));
 assert.match(before.get(RAIL_THEME).title[0],hidden);
 for(const map of [before,after]){
   const result=map.search(BONN_ENTRY)[0];
   assert.equal(result.id,BONN_ENTRY);
   assert.deepEqual(result.searchEntrances.map(e=>e.node.id),[BONN_ENTRY,BONN_STEP]);
   assert.deepEqual(result.searchEntrances.map(e=>e.node.href),['#ueben/'+BONN_ENTRY,pilotRoute('abfahrt-lesen')]);
   assert.deepEqual(result.searchEntrances[0].label,map===after?railThemeTitle:bonnContextLabel.themes);
 }
 assert.deepEqual(Object.values(railFamilyTitles),pilotSections.map(s=>s.title));
 const time=after.search('lernweg-tag-09/d09-redaktion-02-a')[0];
 const entrance=time.searchEntrances.find(e=>e.node.id==='zug-viertel-nach');
 assert.match(entrance.label[0],/Uhrzeiten/u);
 assert.doesNotMatch(entrance.label.join(' · '),hidden);
});

class Element extends EventTarget {
 constructor(tag){super();this.tag=tag;this.children=[];this.dataset={};this.attributes={};this.textContent='';}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(key,value){this.attributes[key]=value;}
 *all(tag){if(this.tag===tag)yield this;for(const child of this.children)if(child instanceof Element)yield*child.all(tag);}
 text(){return this.textContent+this.children.map(child=>child instanceof Element?child.text():child).join('');}
}

test('real rail rendering uses neutral learning-series copy only in full, with unchanged step and action IDs',()=>{
 const prior=globalThis.document;
 globalThis.document={createElement:tag=>new Element(tag)};
 try{
   const page=new Element('main'),step=pilotSteps.find(item=>item.id==='zahlwort');
   const progress=[];
   let permitted=true;
   const options={renderEntry(){},trackEntry(id){
     progress.push(id);return {allowed:()=>permitted,sequence:{watchSequenceContext(fn){fn(false,true);},watchFields(){},before:new Element('p'),after:new Element('p')}};
   }};
   for(const fullRailSeries of [false,true]){
     const render=(args={})=>renderPilot(page,{...options,fullRailSeries,...args});
     render();
     assert.ok([...page.all('a')].some(a=>a.href===pilotRoute(pilotSteps[0].id)));
     render({key:step.id,step,sequenceContext:true});
     assert.match(page.text(),fullRailSeries?/Lernschritt 3 von 19/u:/Zugpilot · 3 von 19/u);
     assert.match([...page.all('nav')][0].attributes['aria-label'],fullRailSeries?/Lernreihe/u:/Pilot/u);
     assert.ok([...page.all('a')].some(a=>a.href===pilotRoute('zahlrollen')));
     if(fullRailSeries)assert.doesNotMatch(page.text(),/Pilot|试学/u);
     const panel=[...page.all('article')][0];
     for(const type of ['click','keydown']){
       permitted=true;
       let count=0;const downstream=()=>count++;
       panel.addEventListener(type,downstream);
       assert.equal(panel.dispatchEvent(new Event(type,{cancelable:true})),true);
       assert.equal(count,1);
       permitted=false;
       assert.equal(panel.dispatchEvent(new Event(type,{cancelable:true})),false,'fresh peer guard cancels stale action');
       assert.equal(count,1,'guard suppresses downstream listeners');
       panel.removeEventListener(type,downstream);
     }
     permitted=true;
     render({key:'abschluss'});
     assert.match(page.text(),fullRailSeries?/Abschluss der Lernreihe/u:/Abschluss des Piloten/u);
   }
   assert.deepEqual(progress,['zug-zahlwort','zug-zahlwort']);
 }finally{globalThis.document=prior;}
});
