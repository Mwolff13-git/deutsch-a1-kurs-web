import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mergeFullReview} from './network-v4-full-review.mjs';
import {isExamCourseRoute,isExamSet} from '../modules/study/exam-network-policy.js';

const ROOT='a1-root', RETENTION='ret:v4-catalog';
const APPROVED=new Map([
 ['pilot:weather-excursion-package',{a:'package:set:a1-m08-l03',b:'package:set:a1-m11-l04',kind:'pilot-package-crosslink'}],
 ['pilot:timetable-abfahren',{a:'extra-m06-l03-train-timetable/extra-m06-l03-train-timetable-3',b:'verb:abfahren',kind:'pilot-entry-tool-crosslink'}],
]);
const text=(value,max=105)=>{
 const s=typeof value==='string'?value.normalize('NFC').replace(/\s+/gu,' ').trim():'';
 const points=Array.from(s);
 return points.length>max?points.slice(0,max-1).join('')+'…':s;
};
const title=(pair,fallback)=>[text(pair?.de??pair?.[0])||fallback,text(pair?.zh??pair?.[1])||'学习内容'];
const routeAllowed=value=>typeof value==='string'&&(/^#(?:lernweg|ueben)\/[\w.-]+(?:\/[\w.-]+)*$/u.test(value)||/^\.\/verben\/\?(?:verb|grammatik)=[\w%.-]+$/u.test(value))&&!isExamCourseRoute(value);
const blockedId=value=>typeof value==='string'&&value.split(/[/:#]/u).some(isExamSet);
const unique=items=>[...new Set(items)];
const read=file=>JSON.parse(readFileSync(file,'utf8'));
const tryResolve=(base,file)=>resolve(base,file);
const compare=(a,b)=>a<b?-1:a>b?1:0;
const byId=(a,b)=>compare(a.id,b.id);
const edge=(id,a,b,kind,fields={})=>({id,a,b,kind,direction:'forward',status:'v4-view-access-only',...fields});
const evidence=value=>{
 const one=record=>{
  if(!record||typeof record.path!=='string'||!record.path||blockedId(record.path))return null;
  const select=['path','symbol','entryId','existingEntryEdge','commit'];
  return Object.fromEntries(select.filter(k=>typeof record[k]==='string').map(k=>[k,text(record[k],250)]));
 };
 return Array.isArray(value)?value.map(one).filter(Boolean):one(value);
};

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const round2Digest='2d1fbfc60d5d45aa3e5e87ef50d013117545b129251a431c4916f2d7a6ebcba9';
function mergeCatalogReview(terra,baseBytes,reviewBytes,repo){
 assert.equal(sha256(reviewBytes),round2Digest,'Round2 review is not the approved snapshot');
 const review=JSON.parse(reviewBytes.toString('utf8'));
 assert.equal(review.schema,'a1-lernnetz-terra-catalog-round2/v1');
 assert.equal(review.production,false);
 assert.equal(review.sourceCommit,terra.sourceCommit);
 assert.equal(review.baseCatalogSha256,sha256(baseBytes),'Review base catalog mismatch');
 const themes=new Set(terra.themes.map(x=>x.id));
 const subtopics=new Map(terra.subtopics.map(x=>[x.id,x]));
 const packages=new Map(terra.packages.map(x=>[x.id,x]));
 const entries=new Map(terra.entries.map(x=>[x.id,x]));
 const usedThemes=new Set(),usedSubtopics=new Set(),usedEntries=new Set(),partialSubtopics=new Set(),sources=new Map();
 let labelsAwaitingTranslation=0;
 for(const row of review.records){
  const sub=subtopics.get(row.subtopicId), pkg=packages.get(row.packageId), entry=entries.get(row.canonicalEntryId);
  assert.ok(sub&&pkg&&entry&&!usedSubtopics.has(sub.id)&&!usedEntries.has(entry.id),'Round2 unknown or duplicate endpoint');
  assert.ok(themes.has(row.themeId)&&sub.themeIds.includes(row.themeId));
  assert.deepEqual(row.confirmedThemeIds,[row.themeId]);
  assert.ok(row.status==='single-entry-source-reviewed-not-whole-package'&&row.crosslinkConfirmed===false&&row.examGuard===false);
  assert.ok(!pkg.formalExam&&!entry.formalExam&&!isExamSet(row.setId)&&!blockedId(entry.id));
  assert.match(row.setId,/^[a-z0-9][a-z0-9._-]*$/u);
  assert.equal(pkg.id,'package:set:'+row.setId);assert.equal(pkg.setId,row.setId);
  assert.equal(entry.packageId,pkg.id);assert.equal(entry.setId,row.setId);assert.equal(entry.entryId,row.entryId);
  assert.equal(entry.id,row.setId+'/'+row.entryId);
  assert.equal(row.packageRoute,pkg.canonicalRoute);assert.equal(pkg.canonicalRoute,'#'+pkg.area+'/'+pkg.setId);
  assert.equal(row.entryRoute,entry.route);assert.equal(entry.route,pkg.canonicalRoute+'/'+row.entryId);
  assert.ok(routeAllowed(entry.route));
  const path='inhalte/lernen/sets/'+row.setId+'.json';
  assert.equal(row.source,path+'#/entries/'+row.entryId);assert.equal(row.source,entry.evidenceRef);
  if(!sources.has(path)){
   const bytes=readFileSync(resolve(repo,path));
   const source=JSON.parse(bytes.toString('utf8'));
   assert.equal(source.id,row.setId);assert.ok(!isExamSet(source));
   sources.set(path,{digest:sha256(bytes),ids:new Set(source.entries.map(x=>x.id))});
  }
  const actual=sources.get(path);
  assert.equal(actual.digest,row.sourceSetSha256,'Round2 source changed: '+path);
  assert.equal(actual.digest,pkg.sourceSha256);
  assert.ok(actual.ids.has(row.entryId),'Round2 entry missing from real set');
  const partial=String(row.coverage).startsWith('partial ');
  assert.ok(partial||row.coverage==='core');
  if(partial)partialSubtopics.add(sub.id);
  subtopics.set(sub.id,{...sub,renderForceEligible:true,status:partial?'source-reviewed-round2-partial-sample':'source-reviewed-round2-sample'});
  let label={de:text(row.entryLabels?.de),zh:text(row.entryLabels?.zh)};
  let status=entry.renderForceEligible?entry.status:(partial?'source-reviewed-round2-partial-sample':'source-reviewed-round2-sample');
  if(!label.zh){
   assert.equal(entry.id,'a1-m03-l02/m03-l02-read','Unreviewed missing translation');
   label={de:'Tagesplan lesen',zh:'阅读日程表'};
   status='source-reviewed-round2-label-translation-candidate';labelsAwaitingTranslation++;
  }
  assert.ok(label.de);
  entries.set(entry.id,{...entry,prompt:label,status,renderForceEligible:true,confirmedThemeIds:unique([...entry.confirmedThemeIds,row.themeId]),confirmedSubtopicIds:unique([...entry.confirmedSubtopicIds,sub.id])});
  usedThemes.add(row.themeId);usedSubtopics.add(sub.id);usedEntries.add(entry.id);
 }
 assert.equal(usedThemes.size,10);assert.equal(usedSubtopics.size,36);assert.equal(usedEntries.size,36);
 assert.equal(partialSubtopics.size,10);assert.equal(labelsAwaitingTranslation,1);
 const openSubtopics=[...subtopics.keys()].filter(id=>!usedSubtopics.has(id)).sort(compare);
 assert.deepEqual(openSubtopics,['sub:lernen:childcare']);
 assert.deepEqual(review.notDemonstrated.map(x=>x.subtopicId),openSubtopics);
 assert.ok(!subtopics.get(openSubtopics[0]).renderForceEligible);
 const confirmedEntries=[...entries.values()].filter(x=>x.renderForceEligible&&x.confirmedThemeIds.length).length;
 assert.equal(confirmedEntries,62);
 return {...terra,subtopics:[...subtopics.values()],entries:[...entries.values()],reviewCoverage:{sampledThemes:usedThemes.size,sampledSubtopics:usedSubtopics.size,sampleEntries:usedEntries.size,confirmedEntries,partialSubtopics:[...partialSubtopics].sort(compare),openSubtopics,labelsAwaitingTranslation}};
}
function loadApprovedRound2Relations(bytes,repo,commit){
 assert.equal(sha256(bytes),'10992822dfcb5febf63bbb8d3cfa34154b1d643738a1d0a0649a2747cbbe946c','Round2 relations review is not the approved snapshot');
 const review=JSON.parse(bytes.toString('utf8'));
 assert.equal(review.schema,'a1-lernnetz-crosslinks-candidate-round2/v1');
 assert.equal(review.production,false);assert.equal(review.sourceCommit,commit);
 const approved=['person-dienste-name','wohnen-reisen-ab','umwelt-freizeit-regen','reisen-lernen-wechsel','essen-einkauf-preis','arbeit-freizeit-zeiten','umwelt-einkauf-nummern'].map(id=>'candidate:r2-'+id);
 const byId=new Map(review.candidates.map(x=>[x.edgeId,x]));
 assert.equal(review.candidates.length,8);assert.equal(byId.size,8);
 assert.ok(byId.has('candidate:r2-dienste-lernen-mitbringen'));
 const rows=approved.map(id=>{
  const x=byId.get(id);
  assert.ok(x&&x.fromType==='entry'&&x.toType==='entry'&&x.notProduction===true);
  assert.equal(x.direction,'bidirectional-navigation-not-prerequisite');
  assert.equal(x.relationType,'transfer-practice-suggestion');
  assert.ok(x.examGuard.fromFormalExam===false&&x.examGuard.toFormalExam===false&&x.deduplication.exactPairAlreadyExists===false);
  return {id,a:x.fromId,b:x.toId,fromRoute:x.fromRoute,toRoute:x.toRoute,reason:[x.explanationDE,x.explanationZH],proof:x.evidenceRef};
 });
 const work=rows.find(x=>x.id==='candidate:r2-arbeit-freizeit-zeiten');
 work.reason=['Im Dienstplan erkennen, wer zu einer bestimmten Uhrzeit arbeitet. In der Ansage unterscheiden, wann sich die Gruppe trifft und wann der Kurs beginnt.','看排班表，找出某一时刻谁在上班；听通知，区分集合时间和开课时间。'];
 const replacement=['finder-07/a1-alltag-k02','module-dienste/dienste-write'];
 rows.push({id:'astra:r2-dienste-lernen-mitbringen-transfer',a:replacement[0],b:replacement[1],fromRoute:'#ueben/'+replacement[0],toRoute:'#ueben/'+replacement[1],
  reason:['Höre, was du zum Kurs mitbringen sollst. Frage anschließend beim Bürgerbüro schriftlich nach, was du mitbringen musst.','先听懂上课要带什么，再写信询问去市民服务中心要带什么。'],
  proof:replacement.map((id,i)=>{
   const [setId,entryId]=id.split('/');
   return {commit,path:'inhalte/lernen/sets/'+setId+'.json',entryId,sourceSha256:['19cd3059734e10e82741d5b9b4b7b093f9ac06c57e6e9b16b73d5b9c09de568f','931ae51653729c2e307b0a1b5e37e33ac4204a8f23b7f5abe1ad55976276382c'][i]};
  }),
 });
 const checkedSets=new Map();
 for(const row of rows){
  assert.ok(row.a!==row.b&&row.proof.length===2&&row.reason.every(x=>typeof x==='string'&&x.trim()));
  for(const [i,id] of [row.a,row.b].entries()){
   const route=i?row.toRoute:row.fromRoute, proof=row.proof[i];
   const [setId,entryId,...rest]=id.split('/');
   assert.ok(entryId&&!rest.length&&!blockedId(id)&&routeAllowed(route));
   assert.match(setId,/^[a-z0-9][a-z0-9._-]*$/u);
   const source='inhalte/lernen/sets/'+setId+'.json';
   assert.equal(proof.path,source);assert.equal(proof.entryId,entryId);assert.equal(proof.commit,commit);
   if(!checkedSets.has(setId)){
    const buf=readFileSync(resolve(repo,source)), set=JSON.parse(buf.toString('utf8'));
    assert.equal(set.id,setId);assert.ok(!isExamSet(set));
    checkedSets.set(setId,{digest:sha256(buf),entries:new Set(set.entries.map(x=>x.id))});
   }
   assert.equal(proof.sourceSha256,checkedSets.get(setId).digest,'Round2 relation source changed: '+source);
   assert.ok(checkedSets.get(setId).entries.has(entryId));
  }
 }
 return rows;
}
export function buildV4Data({terra,graph,skill,registry,verbIndex,reviewedRelations=[]}) {
 const commit=terra.sourceCommit;
 assert.match(commit??'',/^[a-f0-9]{40}$/u);
 assert.equal(registry.commit,commit);
 assert.ok(String(graph.source?.commit??graph.source).includes(commit));
 assert.ok(String(skill.source).includes(commit));
 assert.equal(terra.themes.length,10);assert.equal(terra.packages.length,237);assert.equal(terra.entries.length,1802);assert.equal(skill.skills.length,111);
 const themeIds=new Set(terra.themes.map(x=>x.id));
 assert.equal(themeIds.size,10);
 const knownThemes=values=>unique((values??[]).filter(id=>themeIds.has(id)));
 const approvedSubtopics=new Set(terra.subtopics.filter(x=>x.renderForceEligible===true).map(x=>x.id));
 const subtopics=new Map(terra.subtopics.map(x=>[x.id,x]));
 const pilotThemeIds=knownThemes(terra.pilot.themes);assert.ok(pilotThemeIds.length>=3);
 const expectedSkill=new Map(graph.nodes.filter(n=>n.kind==='step'||n.kind==='pilot').map(n=>[n.id,n]));
 assert.equal(expectedSkill.size,111);
 const isProtected=x=>x.formalExam||x.status==='guarded'||isExamSet(x.setId)||blockedId(x.id)||isExamCourseRoute(x.route??x.canonicalRoute);
 const protectedPackages=terra.packages.filter(isProtected),protectedEntries=terra.entries.filter(isProtected);
 assert.equal(protectedPackages.length,7);assert.equal(protectedEntries.length,93);
 const protectedSets=new Set(protectedPackages.map(x=>x.setId));
 assert.ok(protectedEntries.every(x=>protectedSets.has(x.setId)));
 const overviewNodes=[],catalogNodes=[],overviewEdges=[],relations=[],nodes=new Map(),edgeIds=new Set();
 function addNode(row,list){
  assert.ok(!nodes.has(row.id)&&!blockedId(row.id)&&!isExamSet(row.setId),'Unexpected V4 node '+row.id);
  assert.ok(row.href==null||routeAllowed(row.href),'Invalid original route '+row.id);
  nodes.set(row.id,row);list.push(row);return row;
 }
 function addEdge(row,list=relations){
  assert.ok(!edgeIds.has(row.id),'Duplicate edge '+row.id);
  assert.ok(nodes.has(row.a)&&nodes.has(row.b),'Missing original edge endpoint '+row.id+': '+row.a+' → '+row.b);
  edgeIds.add(row.id);list.push(row);
 }
 const base=(id,kind,title,href,themeIds=[],fields={})=>({id,kind,title,href:href??null,themeIds,...fields});
 const originalRoot=graph.nodes.find(n=>n.id===ROOT);
 assert.equal(originalRoot?.href,'#lernweg/faehigkeiten');
 addNode(base(ROOT,'root',['A1 Einstieg','A1 入门'],originalRoot.href),overviewNodes);
 addNode(base(RETENTION,'retention',['Weitere Kursinhalte','其他课程内容'],null),overviewNodes);
 for(const row of terra.themes){
  addNode(base(row.id,'theme',title(row.short??row.title,row.id),null,[row.id],{order:row.order}),overviewNodes);
  addEdge(edge('v4:theme:'+row.id,ROOT,row.id,'v4-theme'),overviewEdges);
 }
 for(const row of terra.subtopics){
  const themes=approvedSubtopics.has(row.id)?knownThemes(row.themeIds):[];
  const affinity=row.layoutThemeIds?{layoutThemeIds:row.layoutThemeIds,layoutAffinity:row.layoutAffinity}:{};
  addNode(base(row.id,'subtopic',title(row.labels,row.id),null,themes,{status:row.status,...affinity}),overviewNodes);
  for(const theme of themes)addEdge(edge('v4:subtopic:'+theme+':'+row.id,theme,row.id,'v4-membership',{status:'source-reviewed-membership'}),overviewEdges);
 }
 for(const row of terra.sharedContext??[]){
  const {id,a,b,supportCount,weight,reason,source}=row;
  addEdge(edge(id,a,b,'v4-shared-context',{direction:'bidirectional-navigation-not-prerequisite',status:'astra-shared-context-reviewed',layer:'cross-reference',supportCount,weight,reason,source:evidence(source)}),overviewEdges);
 }
 for(const row of graph.nodes.filter(n=>n.kind==='hub'))addNode(base(row.id,'legacy-hub',title(row.title,row.id),row.href,[],{order:row.order}),overviewNodes);
 for(const row of skill.skills){
  const old=expectedSkill.get(row.id);
  assert.ok(old,'Unknown skill '+row.id);
  assert.equal(row.legacyRoute,old.href,'Original skill route mismatch '+row.id);
  assert.ok(!isExamSet(row.source?.setId),'Formal course target in skill '+row.id);
  const scope=row.nodeKind==='pilot'?'navigation':'skill';
  const level=Number.isInteger(row.proposedStage)&&row.proposedStage>=1&&row.proposedStage<=4&&scope==='skill'?{stage:row.proposedStage,subrank:row.proposedSubrank??0}:{};
  addNode(base(row.id,scope,title(row.actualExerciseTitle??old.title,row.id),row.legacyRoute,[],{...level,order:row.legacyPosition,status:row.assignmentStatus,progressId:row.canonicalProgressTaskId,...(row.source?.setId?{setId:row.source.setId,entryId:row.source.entryId}:{})}),overviewNodes);
 }
 const stage5=new Map((skill.stage5ExistingNonFormalCandidates??[]).filter(x=>x.formalExam===false&&!isExamSet(x.setId)).map(x=>[x.setId+'/'+x.entryId,x]));
 const parents=[];
 for(const row of terra.packages){
  if(isProtected(row))continue;
  assert.equal(row.id,'package:set:'+row.setId);
  const themes=knownThemes(row.confirmedThemeIds);
  addNode(base(row.id,'package',title(row.labels,row.setId),row.canonicalRoute,themes,{status:row.status,setId:row.setId}),catalogNodes);
  parents.push(row);
 }
 for(const row of terra.entries){
  if(isProtected(row))continue;
  assert.equal(row.id,row.setId+'/'+row.entryId);
  assert.ok(nodes.has(row.packageId));
  const themes=row.renderForceEligible?knownThemes(row.confirmedThemeIds):[];
  const candidate=stage5.get(row.id);
  if(candidate)assert.equal(candidate.route,row.route);
  addNode(base(row.id,'entry',title(row.prompt,row.entryId),row.route,themes,{status:candidate?'reviewed-stage5-nonformal-reference':row.status,setId:row.setId,entryId:row.entryId,progressId:row.id,...(candidate?{stage:5,subrank:0}:{})}),candidate?overviewNodes:catalogNodes);
  parents.push(row);
  addEdge(edge('v4:contains:'+row.id,row.packageId,row.id,'v4-containment'));
 }
 for(const [kind,path,rows] of [['verb','verb',verbIndex.verbs],['grammar','grammatik',verbIndex.grammar]]){
  assert.equal(rows.length,kind==='verb'?152:12);
  for(const row of rows){
   addNode(base(kind+':'+row.id,'tool',title(row,row.id),'./verben/?'+path+'='+encodeURIComponent(row.id)),catalogNodes);
  }
 }
 const partialPackages=new Map();
 for(const row of parents){
  const node=nodes.get(row.id), potential=unique(row.confirmedSubtopicIds??[]);
  const local=potential.filter(id=>approvedSubtopics.has(id)&&subtopics.get(id)?.themeIds.some(t=>node.themeIds.includes(t)));
  for(const id of local.length?local:node.themeIds)addEdge(edge('v4:membership:'+id+':'+row.id,id,row.id,'v4-membership',{status:'source-reviewed-membership',...(themeIds.has(id)?{layer:'access'}:{})}));
  if(node.kind==='entry')for(const subId of local){
   const packageId=row.packageId;
   const id='v4:context-package:'+subId+':'+packageId;
   let partial=partialPackages.get(id);
   if(!partial)partialPackages.set(id,partial={a:subId,b:packageId,entries:new Map()});
   partial.entries.set(row.entryId,{path:row.evidenceRef.split('#',1)[0],entryId:row.entryId});
  }
  if(node.kind==='package'&&!node.themeIds.length)addEdge(edge('v4:retention:'+node.id,RETENTION,node.id,'v4-retention'));
 }
 for(const {a,b} of terra.oldThemeAccess??[]){
  const id='v4:membership:'+a+':'+b;
  if(!edgeIds.has(id))addEdge(edge(id,a,b,'v4-membership',{status:'source-reviewed-membership',layer:'access'}));
 }
 for(const [id,{a,b,entries}] of partialPackages){
  if(edgeIds.has('v4:membership:'+a+':'+b))continue;
  const count=entries.size;
  addEdge(edge(id,a,b,'v4-context-package',{
   status:'v4-context-access-verified-subset',
   reason:[count+' geprüfte Einträge in diesem Kontext; keine Freigabe des ganzen Pakets.', '仅确认此包中 '+count+' 项与当前主题相关，未核验整个主题包。'],
   source:evidence([...entries.values()].sort((x,y)=>compare(x.entryId,y.entryId))),
  }));
 }
 // Retain separate existing rows, even when runtime neighbors deduplicate target IDs.
 const overviewIds=new Set(overviewNodes.map(node=>node.id));
 let guardedEdgeCount=0;
 for(const rows of Object.values(registry.records))for(const row of rows){
  if(row.examProtected||row.reviewFlag||blockedId(row.fromId)||blockedId(row.toId)||isExamCourseRoute(row.fromRoute)||isExamCourseRoute(row.toRoute)){guardedEdgeCount++;continue;}
  assert.equal(nodes.get(row.fromId)?.href,row.fromRoute,'From route mismatch: '+row.edgeId);
  assert.equal(nodes.get(row.toId)?.href,row.toRoute,'To route mismatch: '+row.edgeId);
  addEdge(edge(row.edgeId,row.fromId,row.toId,row.relationType,{direction:row.direction,status:row.reviewStatus,reason:[text(row.explanationDE,200),text(row.explanationZH,200)],source:evidence(row.evidenceRef),primary:row.primaryOrSecondary}),overviewIds.has(row.fromId)&&overviewIds.has(row.toId)?overviewEdges:relations);
 }
 assert.equal(guardedEdgeCount,5);
 const pilotScenarioIds=[];
 for(const [id,approved] of APPROVED){
  const candidate=registry.pilotCandidates.find(row=>row.id===id);
  assert.ok(candidate,'Missing approved pilot evidence: '+id);
  const {a,b,kind}=approved;
  assert.equal(a.replace(/^package:set:/u,''),candidate.from);
  assert.equal(b.replace(/^package:set:/u,''),candidate.to);
  assert.equal(nodes.get(a)?.href,candidate.fromRoute);assert.equal(nodes.get(b)?.href,candidate.toRoute);
  addEdge(edge(id,a,b,kind,{direction:'bidirectional',status:'astra-approved-private-pilot',reason:[text(candidate.reasonDE,200),text(candidate.reasonZH,200)],source:evidence(candidate.evidence),pilotOnly:true}));
  pilotScenarioIds.push(a,b);
 }
 const pair=(a,b)=>JSON.stringify([a,b].sort(compare));
 const existingPairs=new Set([...overviewEdges,...relations].map(e=>pair(e.a,e.b)));
 for(const row of reviewedRelations){
  const {a,b,id}=row;
  assert.equal(nodes.get(a)?.kind,'entry');assert.equal(nodes.get(b)?.kind,'entry');
  assert.equal(nodes.get(a)?.href,row.fromRoute);assert.equal(nodes.get(b)?.href,row.toRoute);
  const key=pair(a,b);assert.ok(!existingPairs.has(key),'Duplicate round2 relation '+id);existingPairs.add(key);
  addEdge(edge(id,a,b,'reviewed-entry-crosslink',{direction:'bidirectional-navigation-not-prerequisite',status:'astra-approved-round2-optional',reason:row.reason.map(s=>text(s,200)),source:evidence(row.proof),primary:'optional-cross-reference'}),overviewIds.has(a)&&overviewIds.has(b)?overviewEdges:relations);
 }
 const files={
  overview:{schema:'lernnetz-v4-overview/v1',sourceCommit:commit,pilotThemeIds,pilotScenarioIds:unique(pilotScenarioIds),...(terra.reviewCoverage?{reviewCoverage:terra.reviewCoverage}:{}),nodes:overviewNodes.sort(byId),edges:overviewEdges.sort(byId)},
  catalog:{schema:'lernnetz-v4-catalog/v1',sourceCommit:commit,nodes:catalogNodes.sort(byId)},
  relations:{schema:'lernnetz-v4-relations/v1',sourceCommit:commit,edges:relations.sort(byId)},
 };
 assert.equal([...nodes.values()].filter(n=>n.kind==='package').length,230);
 assert.equal([...nodes.values()].filter(n=>n.kind==='entry').length,1709);
 assert.equal([...nodes.values()].filter(n=>n.kind==='entry'&&n.stage===5).length,stage5.size);
 for(const [name,doc] of Object.entries(files))assert.ok(!JSON.stringify(doc).includes('pruefungstraining'),'Formal data escaped into '+name);
 return files;
}

export function main(args=process.argv.slice(2)){
 const values={};let check=false;
 for(let i=0;i<args.length;i++){
  const key=args[i];
  if(key==='--check'){check=true;continue;}
  if(!['--terra','--inventory','--repo','--catalog-review','--relations-review','--full-review'].includes(key)||!args[i+1]||args[i+1].startsWith('--'))throw Error('Usage: node tools/build-network-v4-data.mjs --terra DIR --inventory DIR [--repo DIR] [--catalog-review PATH] [--relations-review PATH] [--full-review PATH] [--check]');
  values[key]=args[++i];
 }
 const {['--terra']:t,['--inventory']:inv,['--repo']:repo='.', ['--catalog-review']:reviewPath,['--relations-review']:relationsReviewPath,['--full-review']:fullReviewPath}=values;
 if(!t||!inv)throw Error('--terra and --inventory directories are required');
 const baseBytes=readFileSync(tryResolve(t,'catalog.json'));
 const base=JSON.parse(baseBytes.toString('utf8'));
 const sampled=reviewPath?mergeCatalogReview(base,baseBytes,readFileSync(resolve(reviewPath)),repo):base;
 const terra=fullReviewPath?mergeFullReview(sampled,readFileSync(resolve(fullReviewPath)),repo):sampled;
 const reviewedRelations=relationsReviewPath?loadApprovedRound2Relations(readFileSync(resolve(relationsReviewPath)),repo,terra.sourceCommit):[];
 const files=buildV4Data({terra,reviewedRelations,skill:read(tryResolve(t,'skills.json')),registry:read(tryResolve(t,'relations.json')),graph:read(tryResolve(inv,'lernnetz10-graph.json')),verbIndex:read(tryResolve(repo,'verben/catalog-index.json'))});
 const out=resolve(repo,'inhalte/lernen/network-v4');
 if(!check)mkdirSync(out,{recursive:true});
 for(const [name,doc] of Object.entries(files)){
  const file=resolve(out,name+'.json'),expected=JSON.stringify(doc)+'\n';
  if(check)assert.equal(readFileSync(file,'utf8'),expected,name+'.json differs from deterministic output');
  else writeFileSync(file,expected);
 }
 console.log((check?'Verified':'Built')+' '+Object.keys(files).length+' V4 data files');
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main();
