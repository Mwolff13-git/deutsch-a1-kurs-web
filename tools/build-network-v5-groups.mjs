import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {verifyCourseQaOverlay} from './check-course-qa-overlay.mjs';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {packageInSubtopic} from '../modules/study/network-v4-presentation.js';
import {createV5GroupIndex,V5_GROUP_SCHEMA,V5_LARGE_PACKAGE} from '../modules/study/network-v5-groups.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';

const root=new URL('../',import.meta.url);
const parse=path=>JSON.parse(readFileSync(new URL(path,root),'utf8'));
const compare=(a,b)=>a<b?-1:a>b?1:0;
const ids=rows=>rows.map(row=>row.id).sort(compare);
const ordered=values=>[...values].sort(compare);
const reviewedFile='tools/inventories/network-v5-context-group-review-v1.json';
const target='inhalte/lernen/network-v4/groups.json';
const openSet=(setId,digest,reviewedOverlay)=>{
 assert.match(setId,/^[a-z0-9][a-z0-9._-]{0,149}$/u);
 assert.match(digest,/^[a-f0-9]{64}$/u);
 assert.ok(!isExamSet(setId));
 const path='inhalte/lernen/sets/'+setId+'.json';
 const buf=readFileSync(new URL(path,root));
 const current=createHash('sha256').update(buf).digest('hex');
 // Historical reviewed digest remains the source pin. Only a separately
 // reviewed, independently hash-pinned ordinary QA overlay can bridge the
 // exact old and current bytes of this particular set.
 if(current!==digest)assert.ok(reviewedOverlay?.allowsPinnedSet(path,digest,current),'Source review stale: '+setId);
 const doc=JSON.parse(buf.toString('utf8'));
 assert.equal(doc.id,setId);
 assert.ok(!isExamSet(doc));
 return doc;
};

/** Build only references to canonical IDs and verified semantics, never prompt/answer data. */
export function buildNetworkV5Groups(options={}){
 const manifestPath=options.strictHistorical===true?undefined:options.reviewedOverlay??process.env.COURSE_QA_REVIEWED_OVERLAY;
 const manifestSha256=options.strictHistorical===true?undefined:options.reviewedOverlaySha256??process.env.COURSE_QA_REVIEWED_OVERLAY_SHA256;
 if(options.strictHistorical===true)assert.ok(!options.reviewedOverlay&&!options.reviewedOverlaySha256,'Historical-only check cannot use an overlay');
 const reviewedOverlay=manifestPath!==undefined||manifestSha256!==undefined
   ?verifyCourseQaOverlay({site:fileURLToPath(root),source:options.historicalSource??process.env.COURSE_QA_HISTORICAL_SOURCE,manifestPath,manifestSha256})
   :null;
 const docs=Object.fromEntries(['overview','catalog','relations'].map(name=>[name,parse('inhalte/lernen/network-v4/'+name+'.json')]));
 const sourceCommit=docs.overview.sourceCommit;
 const context={href:''};
 const index=createV4Index({...docs,context});
 const review=parse(reviewedFile);
 assert.equal(review.schema,'lernnetz-v5-context-group-review/v1');
 assert.equal(review.sourceCommit,sourceCommit,'Review does not match V4 catalogue pin');
 const allPackages=docs.catalog.nodes.filter(n=>n.kind==='package').sort((a,b)=>compare(a.id,b.id));
 const subtopics=ordered(new Set(docs.overview.nodes.filter(n=>n.kind==='theme').flatMap(n=>ids(index.ownedSubtopics(n.id)))));
 const prepared=new Map(), candidates=[];
 for(const pkg of allPackages){
   const total=index.children(pkg.id).filter(n=>n.kind==='entry').length;
   if(total<V5_LARGE_PACKAGE)continue;
   // Eligibility is measured by size, but membership comes exclusively from
   // the exact reviewed package/subtopic/entry relationships in V4.
   const matches=subtopics.flatMap(subtopicId=>{
     const scoped=packageInSubtopic(index,pkg.id,subtopicId);
     return scoped?[{subtopicId,matchingIds:scoped.matchingIds}]:[];
   });
   const frequency=new Map();
   for(const {matchingIds} of matches)for(const id of matchingIds)frequency.set(id,(frequency.get(id)??0)+1);
   const groups=matches.flatMap(({subtopicId,matchingIds})=>{
     const members=ordered([...matchingIds].filter(id=>frequency.get(id)===1));
     return members.length>=2?[{key:subtopicId,subtopicId,scope:null,title:null,members}]:[];
   });
   if(groups.length>=2)prepared.set(pkg.id,[...groups]);
   candidates.push({packageId:pkg.id,total,verifiedContexts:matches.length,broadGroups:groups.length>=2?groups.length:0});
 }
 const reviewedContexts=new Set();
 for(const row of review.contexts){
   const set=openSet(row.setId,row.setSha256,reviewedOverlay),packageId='package:set:'+set.id;
   const assessment=candidates.find(candidate=>candidate.packageId===packageId);
   assert.ok(assessment,'Context review attached to non-large or protected package');
   const reviewKey=packageId+'|'+row.subtopicId;
   assert.ok(!reviewedContexts.has(reviewKey),'Duplicate context review');
   reviewedContexts.add(reviewKey);
   assert.ok(subtopics.includes(row.subtopicId)&&Array.isArray(row.groups)&&row.groups.length>=2&&
     Array.isArray(row.direct)&&row.review);
   const scoped=packageInSubtopic(index,packageId,row.subtopicId);
   assert.ok(scoped,'Missing reviewed context: '+row.subtopicId);
   const sameSetIds=new Set(set.entries.map(entry=>entry.id));
   const scopes=new Set();
   const direct=row.direct.map(id=>{
     assert.ok(sameSetIds.has(id)&&!scopes.has(id),'Unverified or duplicate direct entry');
     scopes.add(id);
     return set.id+'/'+id;
   });
   const scopedRows=row.groups.map(group=>{
     assert.match(group.key,/^slice:[a-z0-9-]{1,70}$/u);
     assert.ok(group.review&&group.entryIds.length>=2);
     if(group.sourceLesson){
       const original=openSet(group.sourceLesson,group.sourceLessonSha256,reviewedOverlay);
       assert.deepEqual(group.title,[original.title,original.zh],'Source lesson name diverges');
     }
     const members=group.entryIds.map(id=>{
       assert.ok(sameSetIds.has(id)&&!scopes.has(id),'Invalid or duplicated reviewed member');
       scopes.add(id);
       return set.id+'/'+id;
     }).sort(compare);
     return {key:group.key,subtopicId:row.subtopicId,scope:row.subtopicId,title:group.title,members};
   });
   assert.deepEqual(ordered([...direct,...scopedRows.flatMap(r=>r.members)]),ordered(scoped.matchingIds),
     'Reviewed partition gained or lost a context entry');
   prepared.set(packageId,[...(prepared.get(packageId)??[]),...scopedRows]);
   assessment.curatedContext=row.subtopicId;
 }
 const data={schema:V5_GROUP_SCHEMA,sourceCommit,packages:[...prepared].map(([packageId,groups])=>({
   packageId,groups:[...groups].sort((a,b)=>compare(a.key,b.key)),
 })).sort((a,b)=>compare(a.packageId,b.packageId))};

 const view=createV5GroupIndex({data,sourceCommit,index,context});
 assert.ok(view.valid,'Generated groups violate the runtime shape');
 let broad=0,scoped=0,broadGroupedEntries=0,scopedGroupedEntries=0,broadDirectEntries=0,scopedDirectEntries=0;
 for(const row of candidates){
   const all=view.forPackage(row.packageId);
   assert.ok(all,'Ordinary package must stay available');
   assert.equal(all.entryIds.length,row.total);
   if(all.groups.length){
     broad++;broadGroupedEntries+=all.groups.flatMap(group=>group.members).length;broadDirectEntries+=all.ungrouped.length;
   }
   if(row.curatedContext){
     const detailed=view.forPackage(row.packageId,{subtopicId:row.curatedContext});
     assert.ok(detailed.groups.length>=2,'Hand reviewed subgroup not available through the real topic route');
     scoped++;scopedGroupedEntries+=detailed.groups.flatMap(group=>group.members).length;
     scopedDirectEntries+=detailed.ungrouped.length;
   }
 }
 const audit={
   totalPackages:allPackages.length,eligible:candidates.length,broad,scoped,
   broadGroupedEntries,broadDirectEntries,scopedGroupedEntries,scopedDirectEntries,
   groupedPackages:data.packages.length,flatLargePackages:candidates.filter(c=>!c.broadGroups&&!c.curatedContext)
     .map(c=>({packageId:c.packageId,total:c.total,reason:'no-two-distinct-reviewed-semantic-groups'})),
 };
 return {data,audit,candidates};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const value=flag=>{const i=process.argv.indexOf(flag);if(i<0)return undefined;assert.ok(process.argv[i+1]&&!process.argv[i+1].startsWith('--'),flag+' requires value');return process.argv[i+1];};
 const {data,audit}=buildNetworkV5Groups({reviewedOverlay:value('--reviewed-overlay'),reviewedOverlaySha256:value('--overlay-sha256'),historicalSource:value('--historical-source')});
 const bytes=JSON.stringify(data,null,2)+'\n', output=fileURLToPath(new URL(target,root));
 if(process.argv.includes('--check'))assert.equal(readFileSync(output,'utf8'),bytes,'Regenerate V5 group sidecar');
 else writeFileSync(output,bytes);
 console.log(JSON.stringify(audit,null,2));
}
