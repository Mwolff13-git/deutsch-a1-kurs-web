import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isExamCourseRoute,isExamSet} from '../modules/study/exam-network-policy.js';

const baseline='f6a65e74abbe0a5eefb4f75cf513d1040ccd2f42';
const digests={
 'full-review-a.json':'4944afa751c7abe4a89378e103325dc5867dba1007a896cb257fadaf20eed28b',
 'full-review-b.json':'5afb32a70ea5c71c10f8ea0fd22708bc43badf42e81bc6a03be24e9cc2255530',
 'full-review-a-astra.json':'59f0e1f19051c55d878f5152d882a83ce238a34f69b2c5fabb775ae0b294d184',
 'full-review-b-astra.json':'f8ecbac26b113b4ede80082c6f7963d0739f6731800132595b9c0079237fd394',
};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const sort=x=>[...new Set(x)].sort(cmp);
const protectedRow=x=>x.formalExam||x.status==='guarded'||isExamSet(x.setId)||isExamCourseRoute(x.route??x.canonicalRoute);
const oldReconsidered=[
 'finder-07/a1-alltag-k02','finder-10/a1-alltag-p04','finder-11/a1-alltag-s01','finder-13/a1-alltag-u02',
 'finder-18/a1-alltag-c02','finder-22/a1-alltag-j02','finder-35/a1-alltag-ai03','module-arbeit/arbeit-hear',
 'module-arbeit/arbeit-word-2','module-kennenlernen/kennenlernen-frame','module-kennenlernen/kennenlernen-word-2',
];
const idOf=r=>r.id??r.canonicalEntryId;
const split=id=>{
 const [setId,entryId,...rest]=id.split('/');
 assert.ok(setId&&entryId&&!rest.length&&/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(setId)&&!isExamSet(setId),id);
 return [setId,entryId];
};
const sourcePath=setId=>'inhalte/lernen/sets/'+setId+'.json';
const sourceRef=(setId,entryId)=>sourcePath(setId)+'#/entries/'+entryId;

/** Keep source-review prose, original lesson fields, and protected content out of this decision manifest. */
export function prepareFullReview(directory){
 const docs=Object.fromEntries(Object.entries(digests).map(([name,sha])=>{
  const bytes=readFileSync(resolve(directory,name));assert.equal(digest(bytes),sha,'Unapproved full-review snapshot '+name);
  const doc=JSON.parse(bytes);assert.equal(doc.sourceCommit,baseline);
  return [name,doc];
 }));
 const sets=new Map(),records=[];
 for(const lane of ['a','b']){
  const name='full-review-'+lane+'.json', raw=docs[name],review=docs['full-review-'+lane+'-astra.json'];
  const expected=lane==='a'?1040:653, byId=new Map(raw.records.map(r=>[idOf(r),r]));
  assert.equal(raw.records.length,expected);assert.equal(byId.size,expected);assert.equal(review.records.length,expected);
  assert.equal(review.inputSha256,digests[name]);
  for(const row of review.records){
   const id=idOf(row),original=byId.get(id);assert.ok(original,'Missing or repeated review ID '+id);byId.delete(id);
   const [setId,entryId]=split(id), sha=original.sourceSha256??original.sourceSetSha256;
   assert.match(sha,/^[a-f0-9]{64}$/u);
   const source=sourceRef(setId,entryId);
   assert.equal(original.source.replace(/^lernnetz10-plan\/source\//u,''),source);
   if(lane==='b'){assert.equal(row.source,source);assert.equal(row.sourceSetSha256,sha);assert.equal(row.formalExam,false);}
   if(sets.has(setId))assert.equal(sets.get(setId),sha);else sets.set(setId,sha);
   assert.ok(Array.isArray(row.subtopicIds)&&new Set(row.subtopicIds).size===row.subtopicIds.length,id);
   records.push({id,lane,subtopicIds:sort(row.subtopicIds)});
  }
  assert.equal(byId.size,0);
 }
 assert.equal(new Set(records.map(r=>r.id)).size,1693);assert.equal(sets.size,229);
 return {schema:'lernnetz-v4-full-review/v1',sourceCommit:baseline,reviews:digests,
  setDigests:Object.fromEntries([...sets.entries()].sort(([a],[b])=>cmp(a,b))),records:records.sort((a,b)=>cmp(a.id,b.id))};
}

const manifestDigest='2b686530ed179896fa258ffcd4c81326d329a549e13fea88bf6255d3a6bf4068';
export function mergeFullReview(terra,bytes,repo){
 assert.equal(digest(bytes),manifestDigest,'Unexpected sanitized full-review manifest');
 const review=JSON.parse(bytes);assert.equal(review.schema,'lernnetz-v4-full-review/v1');
 assert.equal(review.sourceCommit,terra.sourceCommit);assert.equal(review.sourceCommit,baseline);assert.deepEqual(review.reviews,digests);
 assert.ok(terra.reviewCoverage,'The approved round2 review must be loaded before the full review');
 const packages=new Map(terra.packages.map(p=>[p.setId,p]));
 const decisions=new Map(), subtopics=new Map(terra.subtopics.map(s=>[s.id,s]));
 const entries=new Map(terra.entries.map(e=>[e.id,e])), verifiedSets=new Map();
 const support=new Map(), conflicts=[], oldThemeAccess=[];
 let mapped=0,neutral=0,shared=0,oldChecked=0;
 for(const row of review.records){
  const id=row.id,[setId,entryId]=split(id), entry=entries.get(id),pkg=packages.get(setId);
  assert.ok(!decisions.has(id)&&entry&&pkg&&!protectedRow(entry)&&!protectedRow(pkg),id);
  assert.equal(entry.id,setId+'/'+entryId);assert.equal(entry.evidenceRef,sourceRef(setId,entryId));
  assert.equal(entry.route,pkg.canonicalRoute+'/'+entryId);assert.equal(entry.packageId,pkg.id);
  assert.equal(entry.entryId,entryId);assert.equal(entry.setId,setId);
  const sha=review.setDigests[setId];assert.match(sha,/^[a-f0-9]{64}$/u);assert.equal(sha,pkg.sourceSha256);
  if(!verifiedSets.has(setId)){
   const raw=readFileSync(resolve(repo,sourcePath(setId))),set=JSON.parse(raw);
   assert.equal(digest(raw),sha,'Changed full-review source: '+setId);
   assert.equal(set.id,setId);assert.ok(!isExamSet(set));
   const ids=new Set(set.entries.map(e=>e.id));assert.equal(ids.size,set.entries.length,setId);
   verifiedSets.set(setId,ids);
  }
  assert.ok(verifiedSets.get(setId).has(entryId),id);
  const sids=row.subtopicIds;assert.deepEqual(sids,sort(sids));
  assert.ok(sids.every(s=>subtopics.has(s)&&subtopics.get(s).renderForceEligible&&subtopics.get(s).themeIds.length===1),id);
  const themes=sort(sids.flatMap(s=>subtopics.get(s).themeIds));
  if(entry.renderForceEligible&&entry.confirmedThemeIds?.length){
   oldChecked++;
   const before=sort(entry.confirmedSubtopicIds?.length?entry.confirmedSubtopicIds:entry.confirmedThemeIds),after=sort([...sids,...themes]);
   if(before.some(x=>!after.includes(x)))conflicts.push({id,previous:before,reviewed:sids});
   if(!entry.confirmedSubtopicIds?.length)for(const theme of entry.confirmedThemeIds)
    if(themes.includes(theme))oldThemeAccess.push({a:theme,b:id});
  }
  decisions.set(id,{...entry,confirmedThemeIds:themes,confirmedSubtopicIds:sids,
   renderForceEligible:sids.length>0,status:sids.length?'astra-full-entry-reviewed':'astra-full-entry-neutral'});
  if(!sids.length){neutral++;continue;}
  mapped++;
  if(themes.length>1)shared++;
  for(let i=0;i<sids.length;i++)for(let j=i+1;j<sids.length;j++){
   const a=sids[i],b=sids[j],ta=subtopics.get(a).themeIds[0],tb=subtopics.get(b).themeIds[0];
   if(ta===tb)continue;
   const key=a+'|'+b;
   if(!support.has(key))support.set(key,{a,b,ta,tb,source:[]});
   support.get(key).source.push({path:sourcePath(setId),entryId,commit:baseline});
  }
 }
 assert.deepEqual([decisions.size,verifiedSets.size,mapped,neutral,shared,support.size,oldChecked],[1693,229,1274,419,71,25,62]);
 assert.deepEqual(sort(conflicts.map(x=>x.id)),oldReconsidered);
 const outside=terra.entries.filter(e=>!protectedRow(e)&&!decisions.has(e.id));
 assert.equal(outside.length,16);assert.ok(outside.every(e=>e.setId==='finder-41'&&!e.renderForceEligible));
 const affinity=new Map(),sharedContext=[];
 const addAffinity=(id,theme,n)=>{
  if(!affinity.has(id))affinity.set(id,new Map());
  const map=affinity.get(id);map.set(theme,(map.get(theme)??0)+n);
 };
 for(const row of support.values()){
  const {a,b,ta,tb,source}=row,count=source.length;
  addAffinity(a,tb,count);addAffinity(b,ta,count);
  sharedContext.push({id:'v4:shared-context:'+a+'|'+b,a,b,supportCount:count,weight:Math.min(0.36,0.08+0.04*count),
   source,reason:[count+' geprüfte Kursinhalte verbinden diese Unterthemen.','有 '+count+' 项已核验的课程内容连接这两个子主题。']});
 }
 const decorated=terra.subtopics.map(s=>{
  const foreign=affinity.get(s.id);if(!foreign)return s;
  return {...s,layoutThemeIds:sort([...s.themeIds,...foreign.keys()]),layoutAffinity:Object.fromEntries([...foreign].sort(([a],[b])=>cmp(a,b)).map(([id,n])=>[id,Math.min(1,n/5)]))};
 });
 return {...terra,subtopics:decorated,entries:terra.entries.map(e=>decisions.get(e.id)??e),oldThemeAccess,sharedContext,
  reviewCoverage:{...terra.reviewCoverage,fullReview:{reviewedEntries:decisions.size,mappedEntries:mapped,neutralEntries:neutral,
    nonFormalNotReviewed:outside.length,protectedEntries:terra.entries.filter(protectedRow).length,
    crossThemeEntries:shared,sharedContextPairs:support.size,reconsidered:conflicts.sort((a,b)=>cmp(a.id,b.id))}}};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [directory,output]=process.argv.slice(2);
 if(!directory||!output)throw Error('Usage: node tools/network-v4-full-review.mjs TERRA_DIR SANITIZED_OUTPUT.json');
 const serialized=JSON.stringify(prepareFullReview(directory))+'\n';
 assert.equal(digest(serialized),manifestDigest,'Sanitized full-review manifest digest changed');
 writeFileSync(output,serialized);
 console.log('Prepared 1693 decisions; SHA-256 '+manifestDigest);
}
