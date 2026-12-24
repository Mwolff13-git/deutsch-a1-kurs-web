import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createV4Index,BONN_STEP,BONN_ENTRY} from '../modules/study/network-v4-data.js';
import {buildStepGroups} from '../modules/study/network-step-groups.js';
import {meetingPilot,readingPilot} from '../modules/study/network-v2-pilot-keys.js';
import {createSemanticPilot,semanticPilotPage,pilotPageSize} from '../modules/study/network-v2-pilot.js';
import {pilotDisplayMetadata} from '../modules/study/network-v2-pilot-metadata.js';
import {canonicalTaskId} from '../modules/study/learning-progress-v2.js';
import {cleanNetworkFrame,networkStateKey} from '../modules/study/network-v4-session.js';
import {markNetworkDeparture,networkReturnHref,carryNetworkOrigin} from '../modules/study/network-return-route.js';

const load=name=>JSON.parse(fs.readFileSync(new URL('../inhalte/lernen/network-v4/'+name+'.json',import.meta.url),'utf8'));
const docs=Object.fromEntries(['overview','catalog','relations'].map(key=>[key,load(key)]));
const scope=options=>{
 const index=createV4Index({...docs,...options});
 const readingGroup=buildStepGroups(index.projection('steps')).byGroup.get(readingPilot);
 return {index,readingGroup};
};
const rows=branch=>[...branch.byKey.values()].flatMap(g=>g.rows);

test('A09/A10 preserve exact real targets and one canonical goal across the former duplicate',()=>{
 const {index,readingGroup}=scope(),{branches,labels}=createSemanticPilot({index,readingGroup});
 const lesen=branches.get('lesen'),treffen=branches.get('treffen');
 assert.deepEqual([...branches.keys()],['lesen','treffen']);
 assert.equal(labels.size,132);
 assert.deepEqual([...lesen.byKey.get('zugfahrt').rows].map(n=>n.pilotId),['L16','L18','L19','L20']);
 assert.deepEqual(lesen.byKey.get('zahlen-uhrzeit').rows.map(n=>n.pilotId),['L04','L14','L15','L17']);
 assert.deepEqual([...new Set(rows(lesen).filter(n=>canonicalTaskId(n.id)===n.id).map(n=>n.pilotId))],['L16','L21']);
 assert.deepEqual([...treffen.byKey].map(([k,v])=>[k,v.rows.length]),[['Z',37],['O',16],['F',14],['A',11],['S',22],['W',9]]);
 const all=[...rows(lesen),...rows(treffen)];
 assert.equal(new Set(all.map(n=>n.id)).size,132);
 assert.equal(new Set(all.map(n=>canonicalTaskId(n.id))).size,131);
 for(const n of all){
   const original=index.get(n.id);
   assert.equal(n.href,original.href);assert.equal(n.progressId,original.progressId);
   assert.equal(n.kind,original.kind);
 }
 for(const b of [lesen,treffen])for(const g of b.groups){
   assert.equal(index.get(g.id),null);assert.equal(g.href,null);assert.equal(g.progressId,undefined);
 }
 const l08=all.find(n=>n.pilotId==='L08'),m061=all.find(n=>n.pilotId==='M061');
 assert.notEqual(l08.href,m061.href);
 assert.equal(canonicalTaskId(l08.id),canonicalTaskId(m061.id));
 for(const [id,count,total] of [['P04',11,26],['P29',1,6],['P36',2,22],['P37',5,19]]){
   const pkg=pilotDisplayMetadata.treffen.pakete[id],found=rows(treffen).filter(n=>n.pilotSource.id===pkg.knoten);
   assert.equal(found.length,count);assert.ok(found.every(n=>n.pilotSource.total===total));
   assert.ok(index.get(pkg.knoten).href);
 }
 assert.deepEqual(rows(treffen).filter(n=>n.pilotId==='M090').map(n=>[n.pilotGroupKey,n.title[0]]),[['Z','Vorgeschlagene Treffzeit hören']]);
});

test('A09/A10 visible ordered pages are identical model slots for map and list, all reachable',()=>{
 const pilot=createSemanticPilot(scope());
 for(const branch of pilot.branches.values()){
   const root=semanticPilotPage(branch,null);
   assert.equal(root.rows.length,6);assert.equal(root.pages,1);
   for(const {group,rows:all} of branch.byKey.values()){
      const pages=semanticPilotPage(branch,group.key).pages, seen=[];
      for(let page=0;page<pages;page++){
         const v=semanticPilotPage(branch,group.key,page);
         assert.ok(v.rows.length>0&&v.rows.length<=pilotPageSize);
         assert.equal(v.page,page);assert.equal(v.group,group);
         seen.push(...v.rows);
      }
      assert.deepEqual(seen,all);
      assert.equal(semanticPilotPage(branch,group.key,Infinity).page,0);
      assert.equal(semanticPilotPage(branch,group.key,100).page,pages-1);
   }
 }
});

test('T12a each page has unambiguous German and Chinese labels without replacing source identity',()=>{
 const {index,readingGroup}=scope(),pilot=createSemanticPilot({index,readingGroup});
 const shorter=['M001','M002','M015','M017','M037','M062','M066','M073'];
 const found=[];
 for(const branch of pilot.branches.values()){
   for(const {group,rows:all} of branch.byKey.values()){
     for(let start=0;start<all.length;start+=pilotPageSize){
       const page=all.slice(start,start+pilotPageSize);
       for(const lang of [0,1])assert.equal(new Set(page.map(n=>(n.pilotMapTitle??n.title)[lang])).size,page.length,
         branch.key+'/'+group.key+'/'+start+'/'+lang);
       for(const n of page.filter(n=>n.pilotMapTitle)){
         found.push(n.pilotId);
         assert.equal(n.href,index.get(n.id).href);
         assert.ok(n.pilotTitleDetails?.every(Boolean));
         assert.ok(n.pilotMapTitle.every((s,i)=>s!==n.title[i]));
       }
     }
   }
 }
 assert.deepEqual(found.sort(),shorter);
 const wrong=structuredClone(pilotDisplayMetadata);
 wrong.treffen.gruppen[0].eintraege[0].kartentitel.zh='<img>';
 assert.deepEqual([...createSemanticPilot({index,readingGroup,data:wrong}).branches.keys()],['lesen']);
});

test('Optional labels feed existing bilingual search, Bonn/verb identities unchanged',()=>{
 const input=scope(),{index}=input,{labels}=createSemanticPilot(input);
 for(const [query,id] of [['Ankunft finden','zug-ankunft-lesen'],['找出到达时间','zug-ankunft-lesen'],['Telefonnummer finden','zug-telefonnummer'],['辨认电话号码','zug-telefonnummer'],['找出诊所的关门时间','grundlagen-zeit-lesen'],['Vorgeschlagene Treffzeit hören','finder-29/a1-alltag-ac04']]){
   const exact=labels.get(id)??[...labels.values()].find(n=>n.title.includes(query));
   assert.ok(exact,query);
   assert.ok(index.search(query,{pilotLabels:labels,mode:'steps'}).some(n=>n.id===exact.id),query);
 }
 for(const mode of ['themes','steps'])for(const q of ['abfahren','出发','Abfahrt finden','找出发车时间']){
   const results=index.search(q,{mode,pilotLabels:labels});
   assert.equal(results.filter(n=>[BONN_STEP,BONN_ENTRY].includes(n.id)).length,1);
   if(q==='abfahren'||q==='出发')assert.ok(results.some(n=>n.id==='verb:abfahren'));
 }
});

test('All 16 disambiguated labels and their prior titles find the exact original target',()=>{
 const input=scope(),{index}=input,{labels}=createSemanticPilot(input);
 const renamed=[...labels.values()].filter(n=>n.pilotMapTitle);
 assert.equal(renamed.length,8);
 for(const n of renamed)for(const [i,q] of n.pilotMapTitle.entries()){
   const search=query=>index.search(query,{pilotLabels:labels,mode:'themes'});
   assert.equal(search(q)[0]?.id,n.id,q);
   assert.ok(search(n.title[i]).some(result=>result.id===n.id),'Prior label lost: '+n.title[i]);
 }
});

test('Incomplete/malformed data, wrong original source, current exam or a denied edge cannot yield pilot rows',()=>{
 const input=scope();
 const partial=structuredClone(pilotDisplayMetadata);partial.lesen.gruppen[0].eintraege.pop();
 assert.deepEqual([...createSemanticPilot({...input,data:partial}).branches.keys()],['treffen']);
 const wrong=structuredClone(pilotDisplayMetadata);wrong.treffen.gruppen[0].eintraege[0].paket_id='P04';
 assert.deepEqual([...createSemanticPilot({...input,data:wrong}).branches.keys()],['lesen']);
 const denial=createSemanticPilot({...input,edgeAllowed:()=>false});
 assert.deepEqual([...denial.branches.keys()],['lesen']);
 const exam=createSemanticPilot(scope({context:{status:'active'}}));
 assert.equal(exam.labels.size,0);
 const raw=JSON.stringify(pilotDisplayMetadata);
 assert.doesNotMatch(raw,/"(?:answers?|loesung|prompt|stimulus|wright|href)"\s*:/iu);
});

test('Navigation persists a validated pilot page, not progress or exercise state',()=>{
 const base={mode:'themes',focus:meetingPilot,level:3,camera:{x:0,y:0,z:1},viewport:{width:390,height:480}};
 assert.equal(cleanNetworkFrame({...base,pilotGroupKey:'Z',pilotPage:4}).pilotPage,4);
 assert.equal(cleanNetworkFrame({...base,focus:'t:freizeit',pilotGroupKey:'Z',pilotPage:4}).pilotPage,undefined);
 assert.equal(cleanNetworkFrame({...base,pilotGroupKey:'<unknown',pilotPage:4}).pilotPage,undefined);
 assert.notEqual(networkStateKey('all-v2'),networkStateKey('all'));
 const map='https://example.test/kurs/faehigkeiten-baum.html?netz-gruppen=v2&netz-gesten=b';
 const target=markNetworkDeparture('./?folge=verkehrshinweise-weitergeben#lernweg/pilot-zug/abfahrt-lesen',map,'all');
 const next=carryNetworkOrigin('./?folge=verkehrshinweise-weitergeben#lernweg/pilot-zug/gleiswechsel-hoeren',target);
 for(const href of [target,next,networkReturnHref('./faehigkeiten-baum.html',next)]){
   const u=new URL(href);
   assert.equal(u.searchParams.get('netz-gruppen'),'v2');assert.equal(u.searchParams.get('netz-gesten'),'b');
 }
 assert.equal(new URL(networkReturnHref('./faehigkeiten-baum.html',next)).searchParams.get('netz-zurueck'),'1');
});

test('Permanent A/B variant is preserved on regular all-network return routes without activating pilot groups',()=>{
 const map='https://example.test/kurs/faehigkeiten-baum.html?netz-v4=all&netz-gesten=b';
 const task=markNetworkDeparture('./#ueben/a/b',map,'all');
 const back=networkReturnHref('./faehigkeiten-baum.html',task);
 for(const href of [task,back]){const u=new URL(href);assert.equal(u.searchParams.get('netz-gesten'),'b');assert.equal(u.searchParams.has('netz-gruppen'),false);}
 const invalid=markNetworkDeparture('./#ueben/a/b',map.replace('=b','=invalid'),'all');
 assert.equal(new URL(invalid).searchParams.has('netz-gesten'),false);
});
