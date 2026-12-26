#!/usr/bin/env node
// Verify exact, independently reviewed ordinary-content repairs without changing
// the historical V4/V5 source pins. A draft is deliberately not an approval.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,writeFileSync,lstatSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {isExamSet} from '../modules/study/exam-network-policy.js';

export const HISTORICAL_SOURCE='f6a65e74abbe0a5eefb4f75cf513d1040ccd2f42';
export const INTEGRATED_BASE='382aed67a33c3ebc46cb582754670cc60e8db6aa';
export const PUBLIC_BASE='596bc96f4b058257f6472770ca1be81ba6ff3838';
export const OVERLAY_SCHEMA='course-qa-reviewed-overlay/v1';
export const EDITORIAL_SCHEMA='course-qa-reviewed-overlay/v2';
export const EDITORIAL_BASE='4221fee9754cd1fc9f1adc4f0867c22a5cf7f970';
export const PRIOR_OVERLAY_SHA256='0de35c223df2d858b35d6ef7307d83779e0cdc2d9c3ec57700f1a55a7c6b9def';
export const EDITORIAL_REST_SCHEMA='course-qa-reviewed-overlay/v3';
export const EDITORIAL_REST_BASE='6804e2a6a30269c7b501427fda21d37be6d3c6fc';
export const PRIOR_EDITORIAL_SHA256='79a91867c454df915401fa41316f229ba8886e766fdf4fe190df1642ed245942';
export const REPAIR_SCHEMA='course-qa-reviewed-overlay/v4';
export const REPAIR_BASE='0e22010deac850369183fb2f5913849a68aa5d6c';
export const QA5_SCHEMA='course-qa-reviewed-overlay/v5';
export const QA5_BASE='befd9d50be081a91b2b43ee5c22b3c61c6cabd9b';
export const PRIOR_REPAIR_SHA256='ff61ed8b6aad8853396daa29513e6c80bd7b912409819ad07fa3829aa1563a0e';
const priorRepairPath='tools/inventories/course-qa-overlay-v4.json';
export const QA5_APPROVAL_SHA256='4a81611a35e3a5527e11e5e8ed5aefa1eec547aedcce1e622085a4c65ea7246f';
export const QA6_BASE='2a1217e8dd8526399ad3cab857adba39853f8091';
const chainVersion=s=>{const m=/^course-qa-reviewed-overlay\/v([6-9]|[1-9][0-9])$/.exec(s??'');return m?Number(m[1]):null;};
const overlayPath=n=>'tools/inventories/course-qa-overlay-v'+n+'.json';
export const PRIOR_REST_SHA256='3d07535704dc68cf20d3c2a2e2b4e013a38aaa5cd40c4ee5d2cb681a01228c8e';
const priorRestPath='tools/inventories/course-qa-overlay-v3.json';
const priorOverlayPath='tools/inventories/course-qa-overlay-v1.json';
const priorEditorialPath='tools/inventories/course-qa-overlay-v2.json';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const cataloguePath='inhalte/lernen/katalog.json';
const setDir='inhalte/lernen/sets';
const historicalCatalogueSha='f3dc848558273d3f449d0b19b72a766bd3eece0a75b5f2b84c5e642500cf63c8';
const graphPins=Object.freeze({
 'catalog.json':'1e2945803410bdbdd3d9a4292ccccea4bd2abc0555b4a812c0b89220e4f27176',
 'groups.json':'d3c6a100cd0b96b1052c3f083048e5c575147a22718b7147c951d26061df1c7c',
 'overview.json':'7d13a7439043640dff321283d91336fb1f6d7eb3a614fb1ecf29f251add8db23',
 'relations.json':'9b188ca384f6baef0dbb1167a02dd35a321e9ca367bcf1d1e6af3b24e21d4e63',
});
const sha=value=>createHash('sha256').update(value).digest('hex');
const valueHash=value=>value===undefined?null:sha(JSON.stringify(value));
const sorted=xs=>[...xs].sort();
const same=isDeepStrictEqual;
const isObject=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const exactKeys=(value,keys)=>isObject(value)&&same(sorted(Object.keys(value)),sorted(keys));
const str=x=>typeof x==='string'&&x.trim().length>0;
const escapePointer=x=>String(x).replace(/~/g,'~0').replace(/\//g,'~1');
const unescapePointer=x=>x.replace(/~1/g,'/').replace(/~0/g,'~');
const formalSet=isExamSet;
const get=(entry,path)=>path.reduce((v,k)=>v?.[k],entry);
const prefix=(old,next)=>Array.isArray(old)&&Array.isArray(next)&&next.length>=old.length&&old.every((v,i)=>same(v,next[i]));
const recallIds=new Set([
 'orig-76efbfe418ce09496398-abruf','orig-5a9da191db07ef4a7e5f-abruf','orig-39997b9cd40a3d22e674-abruf',
]);
const mixedIds=new Set(['m10-l01','m05-l02','m10-l02','m08-l02','m11-l03','m09-l04','m06-l04','m08-l01','m07-l01','m12-l03','m07-l04'].map(id=>'a1-'+id+'/'+id+'-write'));
const stimuliIds=new Set(['a1-m12-l01/m12-l01-write','a1-m04-l03/m04-l03-write']);
const telIds=new Set(['a1-m07-l01/m07-l01-review-write-1','a1-m07-l01/m07-l01-review-write-2']);
const timeIds=new Set(['a1-m05-l02/m05-l02-review-write-1','a1-m05-l02/m05-l02-review-write-2','a1-m02-l04/m02-l04-review-write-2','a1-m11-l03/m11-l03-review-write-2']);
const F18='finder-18/a1-alltag-c01';

function pointerDiff(before,after,path=[],out=[]){
 if(same(before,after))return out;
 if(before!==undefined&&after!==undefined&&((Array.isArray(before)&&Array.isArray(after))||(isObject(before)&&isObject(after)))){
  for(const key of sorted(new Set([...Object.keys(before),...Object.keys(after)])))pointerDiff(before[key],after[key],[...path,key],out);
 }else{
  out.push({pointer:'/'+path.map(escapePointer).join('/'),change:before===undefined?'add':after===undefined?'remove':'replace',
   oldValueSha256:valueHash(before),newValueSha256:valueHash(after)});
 }
 return out;
}

// Strict, round-specific allowlist. QA approval must also match every actual
// pointer/hash. Changes to IDs, media paths, option keys/text, exam data,
// relationship fields, and existing accepted answers are never allowed.
function eligibleIssues(id,before,after,change){
 const p=change.pointer.slice(1).split('/').map(unescapePointer);
 const [k,i,field,j]=p;const add=change.change==='add',v=get(after,p);
 if(k==='fields'&&p.length===2&&add&&mixedIds.has(id)&&Array.isArray(before.fields)&&Number(i)===before.fields.length&&after.fields.length===before.fields.length+1
  &&exactKeys(v,['label','zh','multiline'])&&str(v.label)&&str(v.zh)&&v.multiline===true)return ['C01'];
 if(p.length===1&&['passage','passageZh'].includes(k)&&stimuliIds.has(id)&&str(v))return ['C02'];
 if(k==='fields'&&p.length===4&&field==='answers'&&add&&str(v)&&prefix(get(before,p.slice(0,3)),get(after,p.slice(0,3)))){
  if(telIds.has(id))return ['C03'];if(timeIds.has(id))return ['C04'];
 }
 if(k==='answers'&&p.length===2&&add&&str(v)&&recallIds.has(before.id)&&prefix(before.answers,after.answers))return ['C05'];
 if(k==='options'&&field==='feedback'&&p.length===3&&add&&Array.isArray(before.correct)&&!before.correct.includes(Number(i))&&['choice','listen'].includes(before.type)&&exactKeys(v,['de','zh'])&&str(v.de)&&str(v.zh))return ['C06'];
 if(k==='criteriaZh'&&p.length===1&&add&&Array.isArray(v)&&v.every(str)&&v.length===before.criteria?.length)return ['C07'];
 if(k==='options'&&field==='zh'&&p.length===3&&add&&str(v)&&(before.type==='choice'&&before.skill==='read'||before.type==='listen'&&before.skill==='hear'))return ['C08'];
 if(p.length===1&&['title','titleZh'].includes(k)&&id===F18&&str(v))return ['Finder18'];
 return [];
}

// The v1 policy remains exactly as reviewed. V2 permits only additive
// editorial fields; no existing v1 value can be changed or removed.
function editorialEligibleIssues(id,before,after,change){
 if(change.change!=='add')return [];
 const legacy=eligibleIssues(id,before,after,change);
 if(legacy.includes('C06'))return ['C06'];
 if(legacy.includes('C08'))return ['C08'];
 const setId=id.split('/')[0];
 if(change.pointer==='/zh'&&/^a1-m01-l0[1-4]$/.test(setId)&&str(before.prompt)&&str(after.zh))return ['E01'];
 return [];
}
// V3 is another independent additive pass, not an expanded V2 allowlist.
// In particular E01 (even on formerly eligible beginner sets) is excluded.
function editorialRestEligibleIssues(id,before,after,change){
 if(change.change!=='add')return [];
 const legacy=eligibleIssues(id,before,after,change);
 if(legacy.includes('C06'))return ['C06'];
 if(legacy.includes('C08'))return ['C08'];
 return [];
}

// V4 is a separate exact content repair gate. Only these authored ordinary
// field variants and two exact active-recall corrections are eligible.
// No scoring normalizer, formal exam bytes or earlier approval is changed.
const repairForms=Object.freeze({
 "a1-m01-l03/m01-l03-review-write-2/2": {
  "label": "Straße und Hausnummer",
  "old": [
   "Parkstraße 8"
  ],
  "add": [
   "Parkstr. 8",
   "Parkstrasse 8"
  ],
  "qa": "P2-03-ADDRESS"
 },
 "a1-m02-l04/m02-l04-review-write-1/1": {
  "label": "Datum (TT.MM.)",
  "old": [
   "03.07.",
   "3. Juli"
  ],
  "add": [
   "03.07",
   "03.7.",
   "03.7",
   "3.07.",
   "3.07",
   "3.7.",
   "3.7",
   "03. Juli"
  ],
  "qa": "P2-03"
 },
 "a1-m02-l04/m02-l04-review-write-1/2": {
  "label": "Uhrzeit (24 Stunden)",
  "old": [
   "15:00",
   "15 Uhr"
  ],
  "add": [
   "15:00 Uhr",
   "15.00",
   "15.00 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m02-l04/m02-l04-review-write-2/1": {
  "label": "Datum (TT.MM.)",
  "old": [
   "21.05."
  ],
  "add": [
   "21.05",
   "21.5.",
   "21.5",
   "21. Mai"
  ],
  "qa": "P2-03"
 },
 "a1-m02-l04/m02-l04-review-write-2/2": {
  "label": "Uhrzeit (24 Stunden)",
  "old": [
   "09:30",
   "9:30",
   "09:30 Uhr",
   "9:30 Uhr"
  ],
  "add": [
   "09.30",
   "09.30 Uhr",
   "9.30",
   "9.30 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m02-l04/m02-l04-write/1": {
  "label": "Datum (TT.MM.)",
  "old": [
   "14.06.",
   "14.06",
   "14. Juni"
  ],
  "add": [
   "14.6.",
   "14.6"
  ],
  "qa": "P2-03"
 },
 "a1-m02-l04/m02-l04-write/2": {
  "label": "Uhrzeit (24 Stunden)",
  "old": [
   "18:30",
   "18.30",
   "18:30 Uhr"
  ],
  "add": [
   "18.30 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m05-l02/m05-l02-review-write-1/2": {
  "label": "Uhrzeit",
  "old": [
   "09:00 Uhr",
   "9 Uhr",
   "09:00",
   "9:00",
   "9:00 Uhr"
  ],
  "add": [
   "09.00",
   "09.00 Uhr",
   "09 Uhr",
   "9.00",
   "9.00 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m05-l02/m05-l02-review-write-2/2": {
  "label": "Uhrzeit",
  "old": [
   "08:00",
   "8 Uhr",
   "08:00 Uhr",
   "8:00",
   "8:00 Uhr"
  ],
  "add": [
   "08.00",
   "08.00 Uhr",
   "08 Uhr",
   "8.00",
   "8.00 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m05-l02/m05-l02-write/2": {
  "label": "Uhrzeit",
  "old": [
   "10 Uhr",
   "10:00",
   "10",
   "zehn Uhr"
  ],
  "add": [
   "10:00 Uhr",
   "10.00",
   "10.00 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m06-l04/m06-l04-review-write-1/3": {
  "label": "Uhrzeit",
  "old": [
   "15:00"
  ],
  "add": [
   "15:00 Uhr",
   "15.00",
   "15.00 Uhr",
   "15 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m06-l04/m06-l04-review-write-2/3": {
  "label": "Uhrzeit",
  "old": [
   "10:30"
  ],
  "add": [
   "10:30 Uhr",
   "10.30",
   "10.30 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m06-l04/m06-l04-write/3": {
  "label": "Uhrzeit",
  "old": [
   "16 Uhr",
   "16:00",
   "16"
  ],
  "add": [
   "16:00 Uhr",
   "16.00",
   "16.00 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m07-l01/m07-l01-review-write-1/1": {
  "label": "Straße und Hausnummer",
  "old": [
   "Marktstraße 6"
  ],
  "add": [
   "Marktstr. 6",
   "Marktstrasse 6"
  ],
  "qa": "P2-03-ADDRESS"
 },
 "a1-m10-l01/m10-l01-review-write-2/1": {
  "label": "Straße und Hausnummer",
  "old": [
   "Ringstraße 8"
  ],
  "add": [
   "Ringstr. 8",
   "Ringstrasse 8"
  ],
  "qa": "P2-03-ADDRESS"
 },
 "a1-m11-l03/m11-l03-review-write-1/3": {
  "label": "Uhrzeit",
  "old": [
   "18:30"
  ],
  "add": [
   "18:30 Uhr",
   "18.30",
   "18.30 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m11-l03/m11-l03-review-write-2/3": {
  "label": "Uhrzeit",
  "old": [
   "20:00",
   "20 Uhr",
   "20:00 Uhr"
  ],
  "add": [
   "20.00",
   "20.00 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m11-l03/m11-l03-write/3": {
  "label": "Uhrzeit",
  "old": [
   "17 Uhr",
   "17:00",
   "17.00",
   "17"
  ],
  "add": [
   "17:00 Uhr",
   "17.00 Uhr"
  ],
  "qa": "P2-03"
 },
 "a1-m12-l03/m12-l03-review-write-1/2": {
  "label": "Geburtsdatum",
  "old": [
   "12.05.2001",
   "12. Mai 2001"
  ],
  "add": [
   "12.5.2001"
  ],
  "qa": "P2-03"
 },
 "a1-m12-l03/m12-l03-review-write-2/2": {
  "label": "Geburtsdatum",
  "old": [
   "18.01.1998",
   "18. Januar 1998"
  ],
  "add": [
   "18.1.1998"
  ],
  "qa": "P2-03"
 },
 "a1-m12-l03/m12-l03-write/2": {
  "label": "Geburtsdatum",
  "old": [
   "07.04.1999",
   "7.4.1999",
   "7. April 1999",
   "07. April 1999"
  ],
  "add": [
   "07.4.1999",
   "7.04.1999"
  ],
  "qa": "P2-03"
 }
});
const repairRecall=Object.freeze({
 'themenwortschatz-abruf/orig-9c6aa9a233f93a4736a0-abruf':{
  qa:'P1-RECALL-OPEN',old:['öffnen','oeffnen'],add:['aufmachen'],
  context:{prompt:'Schreibe das deutsche Verb für die Handlung an einer Tür oder einem Fenster. · 打开（门或窗）',zh:'请写出表示打开门或窗的德语动词。',passageZh:'打开（门或窗）'}
 },
 'themenwortschatz-abruf/orig-5a9da191db07ef4a7e5f-abruf':{
  qa:'P1-RECALL-JOB',old:['der Job','die Arbeit'],add:['die Stelle','die Arbeitsstelle'],context:{}
 }
});
function repairEligibleIssues(id,before,after,change){
 const p=change.pointer.slice(1).split('/').map(unescapePointer);
 const [k,i,field,j]=p;
 if(before.type==='self'&&k==='fields'&&p.length===4&&field==='answers'&&change.change==='add'){
  const row=repairForms[id+'/'+i],old=before.fields?.[Number(i)],next=after.fields?.[Number(i)];
  if(row&&old?.label===row.label&&same(old.answers,row.old)&&same(next?.answers,[...row.old,...row.add])&&Number(j)>=row.old.length&&Number(j)<row.old.length+row.add.length)return [row.qa];
 }
 const row=repairRecall[id];
 if(!row||before.type!=='text'||!same(before.answers,row.old)||!same(after.answers,[...row.old,...row.add]))return [];
 if(!Object.entries(row.context).every(([key,value])=>after[key]===value))return [];
 if(k==='answers'&&p.length===2&&change.change==='add'&&Number(i)>=row.old.length&&Number(i)<row.old.length+row.add.length)return [row.qa];
 if(p.length===1&&change.change==='replace'&&Object.hasOwn(row.context,k)&&after[k]===row.context[k])return [row.qa];
 return [];
}
export function describeRepairDelta(path,oldBytes,newBytes){
 return describeDeltaWithEligibility(path,oldBytes,newBytes,repairEligibleIssues);
}
export function describeSetDelta(path,oldBytes,newBytes){
 return describeDeltaWithEligibility(path,oldBytes,newBytes,eligibleIssues);
}
export function describeEditorialDelta(path,oldBytes,newBytes){
 return describeDeltaWithEligibility(path,oldBytes,newBytes,editorialEligibleIssues);
}
export function describeEditorialRestDelta(path,oldBytes,newBytes){
 return describeDeltaWithEligibility(path,oldBytes,newBytes,editorialRestEligibleIssues);
}
function describeDeltaWithEligibility(path,oldBytes,newBytes,eligibility){
 const old=JSON.parse(oldBytes),now=JSON.parse(newBytes);
 assert.equal(path,setDir+'/'+old.id+'.json','noncanonical source path');
 assert.deepEqual({...now,entries:null},{...old,entries:null},'set identity/title/metadata changed: '+path);
 assert.ok(Array.isArray(old.entries)&&Array.isArray(now.entries),'missing entries: '+path);
 assert.deepEqual(now.entries.map(e=>e.id),old.entries.map(e=>e.id),'canonical entry roster/order changed: '+path);
 assert.equal(new Set(old.entries.map(e=>e.id)).size,old.entries.length,'duplicate original entry: '+path);
 if(sha(oldBytes)===sha(newBytes))return null;
 assert.ok(!formalSet(old)&&!formalSet(now),'protected exam bytes changed: '+path);
 const entries=[];
 for(const [i,before]of old.entries.entries()){
  const after=now.entries[i],id=old.id+'/'+before.id;
  const changes=pointerDiff(before,after);
  if(!changes.length)continue;
  for(const change of changes){
   const eligible=eligibility(id,before,after,change);
   assert.ok(eligible.length,'unapproved class of content change: '+id+change.pointer);
   change.eligibleQaIssueIds=eligible;
   change.qaIssueIds=[]; // reviewer must approve, even for a known issue
  }
  entries.push({entryId:id,changes});
 }
 assert.ok(entries.length,'raw bytes changed without a reviewed entry change: '+path);
 return {path,oldSha256:sha(oldBytes),newSha256:sha(newBytes),entries};
}

function git(source,args,options={}){
 return execFileSync('git',['-C',source,...args],{maxBuffer:64*1024*1024,...options});
}
function corpusAtCommit(source,commit){
 assert.equal(git(source,['rev-parse',commit],{encoding:'utf8'}).trim(),commit,
  'exact pinned source required (use --source to name its Git checkout)');
 const catalogue=git(source,['show',commit+':'+cataloguePath]);
 assert.equal(sha(catalogue),historicalCatalogueSha,'historical catalogue pin changed');
 const paths=JSON.parse(catalogue).sets.map(row=>setDir+'/'+row.file);
 const tree=git(source,['ls-tree','-r','--name-only',commit,'--',setDir],{encoding:'utf8'}).trim().split('\n');
 assert.deepEqual(sorted(tree),sorted(paths),'pinned set roster differs from catalogue');
 const bytes=git(source,['cat-file','--batch'],{input:paths.map(path=>commit+':'+path).join('\n')+'\n'});
 let off=0;const sets=new Map();
 for(const path of paths){
  const end=bytes.indexOf(10,off);assert.ok(end>=off,'truncated pinned batch');
  const header=bytes.subarray(off,end).toString('ascii').match(/^[a-f0-9]{40} blob (\d+)$/);
  assert.ok(header,'missing pinned blob: '+path);
  const len=Number(header[1]);const from=end+1;off=from+len+1;
  assert.equal(bytes[off-1],10,'truncated pinned blob: '+path);
  sets.set(path,bytes.subarray(from,off-1));
 }
 assert.equal(off,bytes.length,'unexpected pinned batch bytes');
 return {catalogue,sets};
}
export function historicalCorpus(source){return corpusAtCommit(source,HISTORICAL_SOURCE);}
export function editorialBaseCorpus(source){return corpusAtCommit(source,EDITORIAL_BASE);}
export function editorialRestBaseCorpus(source){return corpusAtCommit(source,EDITORIAL_REST_BASE);}
export function repairBaseCorpus(source){return corpusAtCommit(source,REPAIR_BASE);}

function assertCandidatePins(site,paths){
 assert.equal(sha(readFileSync(join(site,cataloguePath))),historicalCatalogueSha,'canonical catalogue changed');
 assert.deepEqual(sorted(readdirSync(join(site,setDir)).map(f=>setDir+'/'+f)),paths,'unknown, missing or duplicate set path');
 const graphFiles=sorted(readdirSync(join(site,'inhalte/lernen/network-v4')));
 assert.deepEqual(graphFiles,sorted(Object.keys(graphPins)),'graph source roster changed');
 for(const [file,digest] of Object.entries(graphPins)){
  assert.equal(sha(readFileSync(join(site,'inhalte/lernen/network-v4',file))),digest,'historical graph/topology/group proof changed: '+file);
 }
}
function deltasFromCorpus(original,readNext,describe){
 const totals={sets:0,entries:0,formalSets:0,formalEntries:0},sets=[];
 for(const path of sorted(original.sets.keys())){
  const before=original.sets.get(path),doc=JSON.parse(before);
  totals.sets++;totals.entries+=doc.entries.length;
  if(formalSet(doc)){totals.formalSets++;totals.formalEntries+=doc.entries.length;}
  const delta=describe(path,before,readNext(path));
  if(delta)sets.push(delta);
 }
 assert.deepEqual(totals,{sets:237,entries:1802,formalSets:7,formalEntries:93});
 return {totals,sets};
}
function legacyDraft(original,readNext){
 const {totals,sets}=deltasFromCorpus(original,readNext,describeSetDelta);
 return {schema:OVERLAY_SCHEMA,status:'draft',historicalSource:HISTORICAL_SOURCE,integratedBase:INTEGRATED_BASE,
  publicBase:PUBLIC_BASE,totals,review:null,sets};
}
export function proposeCourseQaOverlay({site=root,source=process.env.COURSE_QA_HISTORICAL_SOURCE||root}={}){
 site=resolve(site);source=resolve(source);
 const original=historicalCorpus(source);
 assertCandidatePins(site,sorted(original.sets.keys()));
 return legacyDraft(original,path=>readFileSync(join(site,path)));
}
function checkedEditorialCandidate({site=root,source=process.env.COURSE_QA_HISTORICAL_SOURCE||root}={}){
 site=resolve(site);source=resolve(source);
 const original=historicalCorpus(source),base=editorialBaseCorpus(source);
 assertCandidatePins(site,sorted(original.sets.keys()));
 assert.deepEqual(sorted(base.sets.keys()),sorted(original.sets.keys()),'prior corpus roster changed');
 // Both the committed and retained v1 approvals must exactly match the
 // original digest. Prove the exact v1 base against the *original* policy
 // before considering any new v2 fields, not against a cumulative allowlist.
 const retainedPrior=readFileSync(join(site,priorOverlayPath));
 for(const raw of [git(source,['show',EDITORIAL_BASE+':'+priorOverlayPath]),retainedPrior])
  assert.equal(sha(raw),PRIOR_OVERLAY_SHA256,'prior v1 approval hash mismatch');
 for(const [file,digest] of Object.entries(graphPins))
  assert.equal(sha(git(source,['show',EDITORIAL_BASE+':inhalte/lernen/network-v4/'+file])),digest,'prior graph pin changed');
 const prior=JSON.parse(retainedPrior);
 verifyApprovedManifest(prior,legacyDraft(original,path=>base.sets.get(path)));
 const {totals,sets}=deltasFromCorpus(base,path=>readFileSync(join(site,path)),describeEditorialDelta);
 const draft={schema:EDITORIAL_SCHEMA,status:'draft',historicalSource:HISTORICAL_SOURCE,baseSource:EDITORIAL_BASE,
  priorOverlaySha256:PRIOR_OVERLAY_SHA256,totals,review:null,sets};
 return {draft,original,base};
}
export function proposeEditorialOverlay(options){return checkedEditorialCandidate(options).draft;}

function checkedEditorialRestCandidate({site=root,source=process.env.COURSE_QA_HISTORICAL_SOURCE||root}={},pinnedCandidate=null){
 site=resolve(site);source=resolve(source);
 const original=historicalCorpus(source),v1Base=editorialBaseCorpus(source),base=editorialRestBaseCorpus(source);
 const paths=sorted(original.sets.keys());
 assertCandidatePins(site,paths);
 assert.deepEqual(sorted(v1Base.sets.keys()),paths,'v1 corpus roster changed');
 assert.deepEqual(sorted(base.sets.keys()),paths,'v2 corpus roster changed');
 // Independently verify both earlier approvals against their exact committed
 // corpora and original policies. Check the historical artifacts at every
 // applicable prior commit and the candidate: no retrospective reapproval.
 const retainedV1=readFileSync(join(site,priorOverlayPath));
 for(const raw of [git(source,['show',EDITORIAL_BASE+':'+priorOverlayPath]),git(source,['show',EDITORIAL_REST_BASE+':'+priorOverlayPath]),retainedV1])
  assert.equal(sha(raw),PRIOR_OVERLAY_SHA256,'prior v1 approval hash mismatch');
 const retainedV2=readFileSync(join(site,priorEditorialPath));
 for(const raw of [git(source,['show',EDITORIAL_REST_BASE+':'+priorEditorialPath]),retainedV2])
  assert.equal(sha(raw),PRIOR_EDITORIAL_SHA256,'prior v2 approval hash mismatch');
 for(const commit of [EDITORIAL_BASE,EDITORIAL_REST_BASE])for(const [file,digest] of Object.entries(graphPins))
  assert.equal(sha(git(source,['show',commit+':inhalte/lernen/network-v4/'+file])),digest,'prior graph pin changed');
 verifyApprovedManifest(JSON.parse(retainedV1),legacyDraft(original,path=>v1Base.sets.get(path)));
 const earlier=deltasFromCorpus(v1Base,path=>base.sets.get(path),describeEditorialDelta);
 verifyApprovedManifest(JSON.parse(retainedV2),{schema:EDITORIAL_SCHEMA,status:'draft',historicalSource:HISTORICAL_SOURCE,
  baseSource:EDITORIAL_BASE,priorOverlaySha256:PRIOR_OVERLAY_SHA256,totals:earlier.totals,review:null,sets:earlier.sets});
 const {totals,sets}=deltasFromCorpus(base,pinnedCandidate?path=>pinnedCandidate.sets.get(path):path=>readFileSync(join(site,path)),describeEditorialRestDelta);
 const draft={schema:EDITORIAL_REST_SCHEMA,status:'draft',historicalSource:HISTORICAL_SOURCE,baseSource:EDITORIAL_REST_BASE,
  priorOverlaySha256:PRIOR_EDITORIAL_SHA256,priorV1OverlaySha256:PRIOR_OVERLAY_SHA256,totals,review:null,sets};
 return {draft,original,base};
}
export function proposeEditorialRestOverlay(options){return checkedEditorialRestCandidate(options).draft;}

function checkedRepairCandidate({site=root,source=process.env.COURSE_QA_HISTORICAL_SOURCE||root}={},pinnedCandidate=null){
 site=resolve(site);source=resolve(source);
 const base=repairBaseCorpus(source);
 const {draft:priorDraft,original}=checkedEditorialRestCandidate({site,source},base);
 assert.deepEqual(sorted(base.sets.keys()),sorted(original.sets.keys()),'V4 base corpus roster changed');
 const retainedV3=readFileSync(join(site,priorRestPath));
 for(const [file,pin]of [[priorOverlayPath,PRIOR_OVERLAY_SHA256],[priorEditorialPath,PRIOR_EDITORIAL_SHA256],[priorRestPath,PRIOR_REST_SHA256]])
  for(const raw of [git(source,['show',REPAIR_BASE+':'+file]),readFileSync(join(site,file))])
   assert.equal(sha(raw),pin,'V4 base prior approval hash mismatch: '+file);
 for(const [file,digest]of Object.entries(graphPins))
  assert.equal(sha(git(source,['show',REPAIR_BASE+':inhalte/lernen/network-v4/'+file])),digest,'V4 base graph pin changed');
 verifyApprovedManifest(JSON.parse(retainedV3),priorDraft);
 const {totals,sets}=deltasFromCorpus(base,path=>pinnedCandidate?pinnedCandidate.sets.get(path):readFileSync(join(site,path)),describeRepairDelta);
 // A release proposal is complete, not an arbitrary subset of this round.
 const seen=new Set(sets.flatMap(set=>set.entries.flatMap(entry=>entry.changes.map(change=>entry.entryId+change.pointer))));
 const expected=new Set();
 for(const [id,row] of Object.entries(repairForms)){
  const split=id.lastIndexOf('/'),canonical=id.slice(0,split),field=id.slice(split+1);
  row.add.forEach((_,i)=>expected.add(canonical+'/fields/'+field+'/answers/'+(row.old.length+i)));
 }
 for(const [id,row] of Object.entries(repairRecall)){
  row.add.forEach((_,i)=>expected.add(id+'/answers/'+(row.old.length+i)));
  Object.keys(row.context).forEach(key=>expected.add(id+'/'+key));
 }
 assert.deepEqual(sorted(seen),sorted(expected),'incomplete or extra V4 repair pointers');
 const draft={schema:REPAIR_SCHEMA,status:'draft',historicalSource:HISTORICAL_SOURCE,baseSource:REPAIR_BASE,
  priorRestOverlaySha256:PRIOR_REST_SHA256,priorV2OverlaySha256:PRIOR_EDITORIAL_SHA256,priorV1OverlaySha256:PRIOR_OVERLAY_SHA256,totals,review:null,sets};
 return {draft,original,base};
}
export function proposeRepairOverlay(options){return checkedRepairCandidate(options).draft;}


// Fill only the draft's issue labels from the lane's exact evidence map.
// This verifies mapping integrity, not linguistic correctness or approval.
export function mapDraftQaIssues(draft,mapping,site=root){
 assert.equal(draft.status,'draft','cannot remap an approved manifest');
 assert.ok(Array.isArray(mapping)&&mapping.length===draft.sets.length,'lane map set count differs');
 const rows=new Map(mapping.map(row=>[row.path,row]));assert.equal(rows.size,mapping.length,'duplicate lane map path');
 for(const set of draft.sets){
  const row=rows.get(set.path);
  assert.ok(exactKeys(row,['path','before','after','changes'])&&row.before===set.oldSha256&&row.after===set.newSha256,'lane map digest mismatch: '+set.path);
  const doc=JSON.parse(readFileSync(join(site,set.path),'utf8'));const byPointer=new Map();
  assert.ok(Array.isArray(row.changes),'missing lane changes');
  for(const r of row.changes){
   assert.ok(exactKeys(r,['id','pointer','qa'])&&typeof r.pointer==='string','invalid lane map row');
   const m=r.pointer.match(/^\/entries\/(0|[1-9]\d*)(\/.+)$/);assert.ok(m,'noncanonical lane pointer');
   assert.equal(doc.entries[Number(m[1])]?.id,r.id,'lane pointer does not reference its declared entry');
   const key=r.id+m[2];assert.ok(!byPointer.has(key),'duplicate lane map pointer');byPointer.set(key,r.qa);
  }
  for(const entry of set.entries)for(const change of entry.changes){
   const key=entry.entryId.slice(entry.entryId.indexOf('/')+1)+change.pointer;
   assert.ok(change.eligibleQaIssueIds.includes(byPointer.get(key)),'wrong or missing lane QA label: '+entry.entryId+change.pointer);
   change.qaIssueIds=[byPointer.get(key)];byPointer.delete(key);
  }
  assert.equal(byPointer.size,0,'extra field in lane map: '+set.path);rows.delete(set.path);
 }
 assert.equal(rows.size,0,'extra set in lane map');
 return draft;
}

// Separate verification of the approved candidate from proposal generation.
// The caller must pin the approval artifact's raw bytes independently.
export function verifyCourseQaOverlay({site=root,source=process.env.COURSE_QA_HISTORICAL_SOURCE||root,manifestPath,manifestSha256}={}){
 assert.ok(typeof manifestPath==='string'&&manifestPath.length,'explicit reviewed overlay manifest required');
 assert.match(manifestSha256??'',/^[0-9a-f]{64}$/,'independent exact manifest SHA256 pin required');
 const raw=readFileSync(resolve(manifestPath));assert.equal(sha(raw),manifestSha256,'reviewed manifest hash mismatch');
 const approved=JSON.parse(raw);
 if(chainVersion(approved.schema))assert.ok(lstatSync(resolve(manifestPath)).isFile(),'reviewed manifest is not a regular file');
 return verifyOverlayAt({approved,site,source});
}
function verifyOverlayAt({approved,site,source,pinnedCandidate=null}){
 const version=chainVersion(approved.schema);
 if(version)return verifyChainedOverlay({approved,site,source,pinnedCandidate,version});
 if(approved.schema===QA5_SCHEMA){
  const base=corpusAtCommit(source,QA5_BASE);
  const {draft:priorDraft,original}=checkedRepairCandidate({site,source},base);
  const paths=sorted(original.sets.keys());
  assert.deepEqual(sorted(base.sets.keys()),paths,'v5 base roster changed');
  assertCandidatePins(site,paths);
  const priorRaw=readFileSync(join(site,priorRepairPath));
  for(const data of [priorRaw,git(source,['show',QA5_BASE+':'+priorRepairPath])])
   assert.equal(sha(data),PRIOR_REPAIR_SHA256,'prior v4 approval hash mismatch');
  for(const [file,digest]of Object.entries(graphPins))
   assert.equal(sha(git(source,['show',QA5_BASE+':inhalte/lernen/network-v4/'+file])),digest,'v5 base graph pin changed');
  verifyApprovedManifest(JSON.parse(priorRaw),priorDraft);
  assert.ok(exactKeys(approved,['schema','status','base','priorRepairSha256','review','files']),'invalid V5 manifest schema');
  assert.equal(approved.status,'approved','draft cannot authorize changes');
  assert.equal(approved.base,QA5_BASE);assert.equal(approved.priorRepairSha256,PRIOR_REPAIR_SHA256);
  assert.ok(exactKeys(approved.review,['reviewer','scope'])&&str(approved.review.reviewer)&&str(approved.review.scope),'independent review record required');
  assert.ok(Array.isArray(approved.files)&&approved.files.length===12,'reviewed V5 file inventory mismatch');
  const rows=new Map(approved.files.map(row=>[row.path,row]));
  assert.equal(rows.size,12,'duplicate approved V5 path');
  const changed=new Map(),totals={sets:0,entries:0,formalSets:0,formalEntries:0};let entryCount=0,pointerCount=0;
  for(const path of paths){
   const before=base.sets.get(path),after=pinnedCandidate?pinnedCandidate.sets.get(path):readFileSync(join(site,path)),old=JSON.parse(before),now=JSON.parse(after),row=rows.get(path);
   totals.sets++;totals.entries+=old.entries.length;
   if(formalSet(old)){totals.formalSets++;totals.formalEntries+=old.entries.length;assert.ok(before.equals(after),'protected exam bytes changed: '+path);}
   assert.deepEqual({...now,entries:null},{...old,entries:null},'set metadata changed: '+path);
   assert.deepEqual(now.entries.map(e=>e.id),old.entries.map(e=>e.id),'canonical entry roster/order changed: '+path);
   if(before.equals(after)){assert.ok(!row,'approved row did not change: '+path);}
   else{
    assert.ok(row&&exactKeys(row,['path','beforeSha256','afterSha256','entries']),'unreviewed V5 changed path: '+path);
    assert.equal(row.beforeSha256,sha(before),'V5 base digest mismatch: '+path);assert.equal(row.afterSha256,sha(after),'V5 result digest mismatch: '+path);
    assert.ok(Array.isArray(row.entries));const entries=new Map(row.entries.map(e=>[e.id,e]));
    assert.equal(entries.size,row.entries.length,'duplicate V5 entry');
    for(const [index,oldEntry]of old.entries.entries()){
     const next=now.entries[index],review=entries.get(oldEntry.id),diff=pointerDiff(oldEntry,next);
     for(const k of ['id','type','sourceId','skill','themeIds','relatedIds','prerequisites'])assert.deepEqual(next[k],oldEntry[k],'entry identity/relationship changed: '+path+'/'+oldEntry.id+'/'+k);
     if(!diff.length){assert.ok(!review,'unchanged approved entry');continue;}
     assert.ok(review&&exactKeys(review,['id','pointers'])&&Array.isArray(review.pointers),'unreviewed entry: '+path+'/'+oldEntry.id);
     const byPointer=new Map(review.pointers.map(p=>[p.pointer,p]));assert.equal(byPointer.size,review.pointers.length,'duplicate V5 pointer');
     assert.equal(diff.length,byPointer.size,'V5 pointer count mismatch');
     for(const d of diff){
      const v=byPointer.get(d.pointer);assert.ok(v,'unreviewed pointer: '+path+'/'+oldEntry.id+d.pointer);
      const {oldValue,newValue,...record}=v;assert.deepEqual(record,d,'V5 pointer proof mismatch');
      if(Object.hasOwn(v,'oldValue'))assert.equal(valueHash(oldValue),d.oldValueSha256,'old reviewed value hash mismatch');
      if(Object.hasOwn(v,'newValue'))assert.equal(valueHash(newValue),d.newValueSha256,'new reviewed value hash mismatch');
      byPointer.delete(d.pointer);pointerCount++;
     }
     entries.delete(oldEntry.id);entryCount++;
    }
    assert.equal(entries.size,0,'extra V5 approved entry');rows.delete(path);
   }
   const oldSha256=sha(original.sets.get(path)),newSha256=sha(after);
   if(oldSha256!==newSha256)changed.set(path,{oldSha256,newSha256});
  }
  assert.equal(rows.size,0,'extra V5 approved path');assert.equal(entryCount,20);assert.equal(pointerCount,149);
  assert.deepEqual(totals,{sets:237,entries:1802,formalSets:7,formalEntries:93});
  return makeGate(totals,changed);
 }
 if(approved.schema===REPAIR_SCHEMA){
  const {draft,original,base}=checkedRepairCandidate({site,source});
  const repairs=verifyApprovedManifest(approved,draft);
  const changed=new Map();
  for(const [path,before]of original.sets){
   const oldSha256=sha(before),newSha256=repairs.get(path)?.newSha256??sha(base.sets.get(path));
   if(oldSha256!==newSha256)changed.set(path,{oldSha256,newSha256});
  }
  return makeGate(draft.totals,changed);
 }
 if(approved.schema===EDITORIAL_REST_SCHEMA){
  const {draft,original,base}=checkedEditorialRestCandidate({site,source});
  const restDigests=verifyApprovedManifest(approved,draft);
  // Compose only independently verified exact base paths and raw digests.
  // V5 continues to consume the immutable historical→current proof.
  const changed=new Map();
  for(const [path,before] of original.sets){
   const oldSha256=sha(before),newSha256=restDigests.get(path)?.newSha256??sha(base.sets.get(path));
   if(oldSha256!==newSha256)changed.set(path,{oldSha256,newSha256});
  }
  return makeGate(draft.totals,changed);
 }
 if(approved.schema===EDITORIAL_SCHEMA){
  const {draft,original,base}=checkedEditorialCandidate({site,source});
  const editorialDigests=verifyApprovedManifest(approved,draft);
  // Bridge historical to present bytes for V5. This is a composition of
  // independently verified v1 and v2, not a weakened historical proof.
  const changed=new Map();
  for(const [path,before] of original.sets){
   const oldSha256=sha(before),newSha256=editorialDigests.get(path)?.newSha256??sha(base.sets.get(path));
   if(oldSha256!==newSha256)changed.set(path,{oldSha256,newSha256});
  }
  return makeGate(draft.totals,changed);
 }
 return makeGate(approved.totals,verifyApprovedManifest(approved,proposeCourseQaOverlay({site,source})));
}
// Chain rounds reuse the original V1–V5 policies on pinned Git corpora,
// not a flattened allowlist or a reconstruction from current learner data.
// Only independently reviewed exact leaf changes can advance the chain.
const protectedEntryKeys=['id','type','sourceId','sourceType','skill','themeIds','relatedIds','prerequisites',
 'progressId','route','href','nodeId','parentId','edges','relations','relationshipIds','targetId'];
const shaPin=/^[a-f0-9]{64}$/;
const gitPin=/^[a-f0-9]{40}$/;
function safeRead(site,path){
 assert.ok(!path.startsWith('/')&&path.split('/').every(p=>p&&p!=='.'&&p!=='..'),'noncanonical proof path');
 let p=resolve(site);
 for(const [index,part] of path.split('/').entries()){
  p=join(p,part);const st=lstatSync(p);
  assert.ok(index===path.split('/').length-1?st.isFile():st.isDirectory(),'non-regular proof path: '+path);
 }
 return readFileSync(p);
}
function pinnedFile(source,commit,path){
 const row=git(source,['ls-tree',commit,'--',path],{encoding:'utf8'}).trim();
 assert.match(row,/^100644 blob [a-f0-9]{40}\t[^\n]+$/,'non-regular pinned proof path: '+path);
 assert.equal(row.split('\t')[1],path,'unexpected pinned proof path');
 return git(source,['show',commit+':'+path]);
}
function safeSitePins(site,paths){
 // Refuse symlink or non-file data even if it points to matching bytes.
 safeRead(site,cataloguePath);
 for(const path of paths)safeRead(site,path);
 for(const name of Object.keys(graphPins))safeRead(site,'inhalte/lernen/network-v4/'+name);
 assertCandidatePins(site,paths);
}
function proveChainBase({site,source,version,base,baseTree,priorOverlaySha256}){
 assert.match(base??'',gitPin,'exact full base commit required');assert.match(baseTree??'',gitPin,'exact full base tree required');
 assert.match(priorOverlaySha256??'',shaPin,'independent previous approval SHA256 pin required');
 if(version===6){assert.equal(base,QA6_BASE,'V6 base must be exact approved V5 expansion revision');assert.equal(priorOverlaySha256,QA5_APPROVAL_SHA256,'previous V5 approval pin mismatch');}
 assert.equal(git(source,['rev-parse',base+'^{commit}'],{encoding:'utf8'}).trim(),base,'base is not an exact commit');
 assert.equal(git(source,['rev-parse',base+'^{tree}'],{encoding:'utf8'}).trim(),baseTree,'base tree pin mismatch');
 const corpus=corpusAtCommit(source,base),paths=sorted(corpus.sets.keys());
 safeSitePins(site,paths);
 // Independently verify each retained approval against the bytes in the
 // new base commit, not just the immediate predecessor artifact.
 for(let n=1;n<version;n++){
  const path=overlayPath(n),retained=safeRead(site,path),original=pinnedFile(source,base,path);
  assert.ok(retained.equals(original),'retained prior approval bytes changed: '+path);
  if(n===version-1)assert.equal(sha(original),priorOverlaySha256,'previous approval digest mismatch');
 }
 const pinnedRows=git(source,['ls-tree','-r',base,'--',setDir],{encoding:'utf8'}).trim().split('\n');
 assert.equal(pinnedRows.length,paths.length,'base roster mode inventory mismatch');
 for(const row of pinnedRows)assert.match(row,/^100644 blob [a-f0-9]{40}\t[^\n]+$/,'non-regular base corpus path');
 for(const [name,digest]of Object.entries(graphPins))assert.equal(sha(pinnedFile(source,base,'inhalte/lernen/network-v4/'+name)),digest,'pinned graph proof changed: '+name);
 const previous=JSON.parse(safeRead(site,overlayPath(version-1)));
 assert.equal(previous.schema,'course-qa-reviewed-overlay/v'+(version-1),'skipped or invalid predecessor round');
 // Strict decrement terminates at the immutable V5 policy. Current site
 // paths are checked above, but the previous result is proven against its
 // exact committed corpus. This also catches any reapproved corruption.
 verifyOverlayAt({approved:previous,site,source,pinnedCandidate:corpus});
 return corpus;
}
function exactChainDelta({base,readNext}){
 const totals={sets:0,entries:0,formalSets:0,formalEntries:0},files=[];
 let entryCount=0,pointerCount=0;
 for(const path of sorted(base.sets.keys())){
  const before=base.sets.get(path),after=readNext(path),old=JSON.parse(before),now=JSON.parse(after);
  totals.sets++;totals.entries+=old.entries.length;
  if(formalSet(old)){totals.formalSets++;totals.formalEntries+=old.entries.length;assert.ok(before.equals(after),'protected exam bytes changed: '+path);}
  assert.deepEqual({...now,entries:null},{...old,entries:null},'set metadata changed: '+path);
  assert.deepEqual(now.entries.map(e=>e.id),old.entries.map(e=>e.id),'canonical entry roster/order changed: '+path);
  if(before.equals(after))continue;
  const entries=[];
  for(const [index,oldEntry]of old.entries.entries()){
   const next=now.entries[index];
   for(const k of protectedEntryKeys)assert.deepEqual(next[k],oldEntry[k],'entry identity/relationship changed: '+path+'/'+oldEntry.id+'/'+k);
   const pointers=pointerDiff(oldEntry,next);
   if(!pointers.length)continue;
   entries.push({id:oldEntry.id,pointers});entryCount++;pointerCount+=pointers.length;
  }
  assert.ok(entries.length,'raw bytes changed without reviewed leaf changes: '+path);
  files.push({path,beforeSha256:sha(before),afterSha256:sha(after),entries});
 }
 assert.deepEqual(totals,{sets:237,entries:1802,formalSets:7,formalEntries:93});
 return {files,counts:{files:files.length,entries:entryCount,pointers:pointerCount},totals};
}
function verifyChainedOverlay({approved,site,source,pinnedCandidate,version}){
 assert.ok(exactKeys(approved,['schema','status','base','baseTree','priorOverlaySha256','review','counts','files']),'invalid chained approval schema');
 assert.equal(approved.status,'approved','draft cannot authorize changes');
 assert.ok(exactKeys(approved.review,['reviewer','scope'])&&str(approved.review.reviewer)&&str(approved.review.scope),'independent review record required');
 const base=proveChainBase({site,source,version,base:approved.base,baseTree:approved.baseTree,priorOverlaySha256:approved.priorOverlaySha256});
 const readNext=pinnedCandidate?path=>pinnedCandidate.sets.get(path):path=>safeRead(site,path);
 const delta=exactChainDelta({base,readNext});
 assert.deepEqual(approved.counts,delta.counts,'reviewed chain file/entry/pointer counts differ');
 // Normalize only the optional explicit reviewed old/new values: their
 // digests must still match. Everything else is exact ordered bijection.
 assert.ok(Array.isArray(approved.files),'missing approved chain inventory');
 const files=approved.files.map(row=>{
  assert.ok(exactKeys(row,['path','beforeSha256','afterSha256','entries'])&&Array.isArray(row.entries),'invalid reviewed chain file row');
  return {...row,entries:row.entries.map(entry=>{
   assert.ok(exactKeys(entry,['id','pointers'])&&Array.isArray(entry.pointers),'invalid reviewed chain entry row');
   return {...entry,pointers:entry.pointers.map(v=>{
    const {oldValue,newValue,...record}=v;
    if(Object.hasOwn(v,'oldValue'))assert.equal(valueHash(oldValue),record.oldValueSha256,'old reviewed value hash mismatch');
    if(Object.hasOwn(v,'newValue'))assert.equal(valueHash(newValue),record.newValueSha256,'new reviewed value hash mismatch');
    return record;
   })};
  })};
 });
 assert.deepEqual(files,delta.files,'reviewed chain raw digest/pointer proof mismatch');
 const original=historicalCorpus(source),changed=new Map();
 for(const [path,before]of original.sets){const oldSha256=sha(before),newSha256=sha(readNext(path));if(oldSha256!==newSha256)changed.set(path,{oldSha256,newSha256});}
 return makeGate(delta.totals,changed);
}
export function proposeChainedOverlay({site=root,source=process.env.COURSE_QA_HISTORICAL_SOURCE||root,version,base,priorOverlaySha256}={}){
 assert.ok(chainVersion('course-qa-reviewed-overlay/v'+version)===version,'valid chain version 6–99 required');
 assert.match(base??'',gitPin,'exact full base commit required');
 const baseTree=git(source,['rev-parse',base+'^{tree}'],{encoding:'utf8'}).trim();
 const corpus=proveChainBase({site,source,version,base,baseTree,priorOverlaySha256});
 const delta=exactChainDelta({base:corpus,readNext:path=>safeRead(site,path)});
 return {schema:'course-qa-reviewed-overlay/v'+version,status:'draft',base,baseTree,priorOverlaySha256,review:null,counts:delta.counts,files:delta.files};
}

function verifyApprovedManifest(approved,actual){
 assert.ok(exactKeys(approved,Object.keys(actual)),'invalid approved overlay schema');
 for(const key of Object.keys(actual).filter(k=>!['status','review','sets'].includes(k)))assert.deepEqual(approved[key],actual[key],'review header changed: '+key);
 assert.equal(approved.status,'approved','draft cannot authorize changes');
 assert.ok(exactKeys(approved.review,['reviewer','scope'])&&str(approved.review.reviewer)&&str(approved.review.scope),'independent review record required');
 assert.ok(Array.isArray(approved.sets)&&approved.sets.length===actual.sets.length,'extra/missing approved set');
 const digests=new Map();
 for(const [si,want] of actual.sets.entries()){
  const got=approved.sets[si];assert.ok(exactKeys(got,Object.keys(want)),'invalid approved set record');
  for(const key of ['path','oldSha256','newSha256'])assert.equal(got[key],want[key],'set path/digest mismatch: '+want.path);
  assert.ok(Array.isArray(got.entries)&&got.entries.length===want.entries.length,'extra/missing approved entry: '+want.path);
  for(const [ei,row] of want.entries.entries()){
   const g=got.entries[ei];assert.ok(exactKeys(g,Object.keys(row)),'invalid approved entry record');
   assert.equal(g.entryId,row.entryId,'approved canonical ID mismatch');
   assert.ok(Array.isArray(g.changes)&&g.changes.length===row.changes.length,'extra/missing approved pointer: '+row.entryId);
   for(const [ci,c] of row.changes.entries()){
    const v=g.changes[ci];assert.ok(exactKeys(v,Object.keys(c)),'invalid approved pointer');
    for(const key of Object.keys(c).filter(k=>k!=='qaIssueIds'))assert.deepEqual(v[key],c[key],'approved field mismatch: '+row.entryId+c.pointer);
    assert.ok(Array.isArray(v.qaIssueIds)&&v.qaIssueIds.length>0&&new Set(v.qaIssueIds).size===v.qaIssueIds.length&&v.qaIssueIds.every(q=>c.eligibleQaIssueIds.includes(q)),'missing/wrong QA approval ID: '+row.entryId+c.pointer);
   }
  }
  digests.set(want.path,{oldSha256:want.oldSha256,newSha256:want.newSha256});
 }
 return digests;
}
function makeGate(totals,digests){
 return Object.freeze({totals:Object.freeze({...totals}),changedSets:digests.size,
  allowsPinnedSet(path,oldSha256,newSha256){const item=digests.get(path);return !!item&&item.oldSha256===oldSha256&&item.newSha256===newSha256;}});
}
function cli(args){
 const value=(key)=>{const i=args.indexOf(key);if(i<0)return undefined;assert.ok(args[i+1]&&!args[i+1].startsWith('--'),key+' requires value');return args[i+1];};
 const site=value('--site')??root,source=value('--source')??process.env.COURSE_QA_HISTORICAL_SOURCE??root;
 assert.notEqual(args.includes('--propose'),args.includes('--verify'),'choose --propose or --verify');
 if(args.includes('--propose')){
  const out=value('--output');assert.ok(out,'--propose requires --output');
  assert.ok(['--editorial','--editorial-rest','--repair','--chain'].filter(flag=>args.includes(flag)).length<=1,'choose one editorial round');
  const draft=args.includes('--chain')?proposeChainedOverlay({site,source,version:Number(value('--chain')),base:value('--base'),priorOverlaySha256:value('--prior-sha256')}):args.includes('--repair')?proposeRepairOverlay({site,source}):args.includes('--editorial-rest')?proposeEditorialRestOverlay({site,source}):args.includes('--editorial')?proposeEditorialOverlay({site,source}):proposeCourseQaOverlay({site,source});
  const map=value('--map');if(map){assert.ok(!args.includes('--chain'),'chain approval requires independent exact review, not a lane map');mapDraftQaIssues(draft,JSON.parse(readFileSync(resolve(map),'utf8')),site);}
  writeFileSync(resolve(out),JSON.stringify(draft,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:'draft; review still required',sets:draft.sets?.length??draft.files.length,output:out}));
 }else{
  const result=verifyCourseQaOverlay({site,source,manifestPath:value('--verify'),manifestSha256:value('--manifest-sha256')});
  console.log(JSON.stringify({status:'reviewed exact overlay verified',totals:result.totals,changedSets:result.changedSets}));
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)cli(process.argv.slice(2));
