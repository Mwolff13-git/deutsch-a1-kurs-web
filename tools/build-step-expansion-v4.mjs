#!/usr/bin/env node
// Append-only reviewed display inventory. Each source record and referenced
// audio must still match the independent reviewed A1 course evidence.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createExpansionPinVerifier,expansionPinsSha256} from './verify-step-expansion-pin.mjs';
import {isDeepStrictEqual as equal} from 'node:util';
import {createV4Index} from '../modules/study/network-v4-data.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {buildStepGroups} from '../modules/study/network-step-groups.js';
import {stepExpansionV3} from '../modules/study/network-step-expansion-data.js';
import {stepCompletionRules} from '../modules/study/network-step-completion.js';
import {sequenceResultRules} from '../modules/study/learning-sequence-result-rules.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
const hash=value=>createHash('sha256').update(value).digest('hex');
const docs=Object.fromEntries(['overview','catalog','relations'].map(n=>[n,read('../inhalte/lernen/network-v4/'+n+'.json')]));
const pinned='befd9d50be081a91b2b43ee5c22b3c61c6cabd9b';
const idx=createV4Index({...docs,context:{status:'none'},full:true,fullData:fullNetworkData,stepExpansion:true,stepExpansionRevision:3});
const original=idx.projection('steps'),groups=buildStepGroups(original),oldIds=new Set(original.nodes.map(n=>n.id)),oldTargets=new Set(groups.targets);
const rows=read('./inventories/step-expansion-v4-reviewed.json'),relations=read('./inventories/step-expansion-v4-relations-reviewed.json');
const pinsRaw=readFileSync(new URL('./inventories/step-expansion-v4-source-pins.json',import.meta.url));
if(hash(pinsRaw)!==expansionPinsSha256)throw Error('Original expansion source-pin artifact changed');
const pins=JSON.parse(pinsRaw);
const verifyEntryPin=createExpansionPinVerifier({site:fileURLToPath(new URL('../',import.meta.url))});
if(pins.sourceCommit!==pinned||Object.keys(pins.entries).length!==rows.length||groups.targets.length!==216)throw Error('Mismatched expansion source pin');
const catalogById=new Map(docs.catalog.nodes.map(n=>[n.id,n]));
const entries=[],rules={},titleMap={},familyScope=new Map(),stageSet=new Set(),seen=new Set(),audioPaths=new Set(),counts={};
let audioBytes=0,audioGoals=0;
const laneIds=new Set(['words','grammar','listening','reading','response']);
const titleOk=t=>Array.isArray(t)&&t.length===2&&t.every(p=>typeof p==='string'&&p.trim())&&t[1]!=='学习内容';
const resultRule=e=>e.type==='card'?'learned':['choice','listen','text','order','match'].includes(e.type)?'correct':['self','form'].includes(e.type)?e.fields?.length&&e.fields.every(f=>f.answers?.length)?'correct':'reviewed':null;
for(const r of stepExpansionV3.entries)familyScope.set(r.family,r.stage+':'+r.lane);
for(const [order,row] of rows.entries()){
 const {targetId:id,stage,lane,familyKey:family,href,resultRule:rule,exerciseType:type,title}=row;
 const n=idx.get(id),[set,entry]=id.split('/');
 if(!n||n.kind!=='entry'||n.setId!==set||n.entryId!==entry||n.progressId!==id||n.href!==href||oldIds.has(id)||oldTargets.has(id)||seen.has(id)||isExamSet(set)||
    row.sourceFile!=='inhalte/lernen/sets/'+set+'.json'||row.sourceEntryId!==entry||
    !Number.isInteger(stage)||stage<1||stage>4||!laneIds.has(lane)||!titleOk(title)||!titleOk([row.familyDe,row.familyZh])||
    Object.hasOwn(stepCompletionRules,id)||Object.hasOwn(stepExpansionV3.rules,id)||Object.hasOwn(sequenceResultRules,id))throw Error('Unverified expansion entry '+id);
 const doc=read('../'+row.sourceFile),e=doc.entries.find(e=>e.id===entry);
 if(doc.id!==set||!e||e.type!==type||resultRule(e)!==rule||e.prompt!==row.entryPromptDe||!verifyEntryPin({id,path:row.sourceFile,entry:e,expectedDigest:pins.entries[id]})||
    !equal(catalogById.get(id)?.themeIds??[],row.themeIds))throw Error('Source content changed; independent review required: '+id);
 const audio=row.audio??{};
 for(const key of ['normal','slow']){
   const a=audio[key],path=e.audio?.[key];
   if(path!==a?.path)throw Error('Audio binding changed '+id+' '+key);
   if(a){
     if(!/^medien\/lernen\/[a-f0-9]{64}\.wav$/.test(path)||audioPaths.has(path))throw Error('Invalid or duplicate audio '+path);
     const bytes=readFileSync(new URL('../'+path,import.meta.url));if(bytes.length!==a.bytes||hash(bytes)!==a.sha256)throw Error('Audio byte mismatch '+path);
     audioPaths.add(path);audioBytes+=bytes.length;
   }
 }
 if(Object.keys(audio).length){if(!audio.normal||!audio.slow)throw Error('Incomplete audio pair '+id);audioGoals++;}
 if(type==='listen'&&(!audio.normal||!audio.slow))throw Error('Missing listening audio '+id);
 const key=stage+':'+lane,oldFamily=stepExpansionV3.familyTitles[family];
 if(familyScope.has(family)&&familyScope.get(family)!==key)throw Error('Family scope collision '+family);
 familyScope.set(family,key);
 if(oldFamily){if(!equal(oldFamily,[row.familyDe,row.familyZh]))throw Error('Existing family relabel '+family);}
 else{
   if(!family.startsWith('xt-'+stage+'-'+lane+'-'))throw Error('Invalid new family key '+family);
   if(titleMap[family]&&!equal(titleMap[family],[row.familyDe,row.familyZh]))throw Error('Family title mismatch '+family);
   titleMap[family]=[row.familyDe,row.familyZh];
 }
 entries.push({id,href,stage,lane,family,order:108+order,rule,type,title});
 rules[id]=rule;seen.add(id);stageSet.add(stage);counts[rule]=(counts[rule]??0)+1;
}
const pair=(a,b)=>JSON.stringify([a,b].sort());
const endpoints=new Set([...oldIds,...seen]),pairs=new Set(original.edges.map(e=>pair(e.a,e.b))),edgeIds=new Set(original.edges.map(e=>e.id));
const evidence=relations.map(r=>{
 if(!/^step-expansion:v4-review:\d{2}$/.test(r.id)||edgeIds.has(r.id)||!endpoints.has(r.a)||!endpoints.has(r.b)||r.a===r.b||
    (!seen.has(r.a)&&!seen.has(r.b))||pairs.has(pair(r.a,r.b))||r.kind!=='graph-relation'||r.fullType!=='recommendation'||r.direction!=null||
    r.source!=='astra-curated-content-review:20261226'||r.evidenceType!=='same-concept-or-practice-context'||!titleOk(r.reason))throw Error('Unverified expansion relation '+r.id);
 edgeIds.add(r.id);pairs.add(pair(r.a,r.b));
 const {id,a,b,kind,fullType,reason,source}=r;return {id,a,b,kind,fullType,reason,source};
});
if(rows.length!==43||seen.size!==43||stageSet.size!==4||Object.keys(titleMap).length!==22||familyScope.size!==77||evidence.length!==24||
   counts.correct!==27||counts.learned!==10||counts.reviewed!==6||audioGoals!==17||audioPaths.size!==34||audioBytes!==9569408)throw Error('Expansion inventory counts changed');
const out='// Generated by tools/build-step-expansion-v4.mjs. No answers or exercise content.\nexport const stepExpansionV4=Object.freeze('+JSON.stringify({
 schema:'lernnetz-step-expansion/v4',sourceCommit:docs.overview.sourceCommit,reviewedSource:pinned,entries,familyTitles:titleMap,relations:evidence,rules
},null,1)+');\n';
const file=new URL('../modules/study/network-step-expansion-v4-data.js',import.meta.url);
if(process.argv.includes('--check')){if(readFileSync(file,'utf8')!==out)throw Error('Stale expansion V4 sidecar');}else writeFileSync(file,out);
console.log('43 verified entries, 22 new families, 24 recommendation edges, 34 exact existing audio files.');
