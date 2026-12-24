// Compile only reviewed, safe display metadata from a private handoff folder.
// Usage: node tools/build-network-v2-full-data.mjs <plan dir> <review dir>
// Review/source contexts (potential answers) are NEVER copied into the app.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {reviewedV4EntryTitle} from '../modules/study/network-v4-reviewed-titles.js';
const [planDir,reviewDir]=process.argv.slice(2);
assert.ok(planDir&&reviewDir,'Plan and private review directory required');
const json=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const plan=json(path.join(planDir,'02_Arbeitsliste.json')).eintraege,register=new Map(plan.map(r=>[r.id,r]));
const E={...json(path.join(reviewDir,'FULL-E-REVIEW-12.json')),...json(path.join(reviewDir,'FULL-E-REVIEW-3.json'))};
const QBR=json(path.join(reviewDir,'FULL-QBR-REVIEW.json'));
const VGW=json(path.join(reviewDir,'FULL-VGW-REVIEW.json'));
const stage5=json(path.join(reviewDir,'FULL-STAGE5-REVIEW.json')).rows;
assert.equal(Object.keys(E).length,862);assert.equal(Object.keys(QBR).length,170);assert.equal(Object.keys(VGW).length,199);
const overview=json('inhalte/lernen/network-v4/overview.json');
const catalog=json('inhalte/lernen/network-v4/catalog.json'),relations=json('inhalte/lernen/network-v4/relations.json');
const nodes=new Map([...overview.nodes,...catalog.nodes].map(n=>[n.id,n]));
const edges=new Map([...overview.edges,...relations.edges].map(e=>[e.id,e]));
const membership=new Set([...edges.values()].filter(e=>e.kind==='v4-membership'&&e.status==='source-reviewed-membership').map(e=>e.a+'\0'+e.b));
const rawMembership=(a,b)=>membership.has(a+'\0'+b);
const text=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=260&&!/[<>\p{Cc}]/u.test(v);
const validPair=v=>Array.isArray(v)&&v.length===2&&v.every(text);
const data={schema:'lernnetz-v2-full/v1',sourceCommit:overview.sourceCommit,titleByAccess:{},themeByAccess:{},titleByTool:{},aliasByNode:{},grammarNodes:[],secondary:[],edgeUpdates:[],edgeExclusions:[],newEdges:[],optionalReturns:[]};
const getEntry=id=>{
 const n=nodes.get(id);assert.equal(n?.kind,'entry',id);assert.equal(n.id,n.setId+'/'+n.entryId);
 const file='inhalte/lernen/sets/'+n.setId+'.json',bytes=fs.readFileSync(file);
 const row=JSON.parse(bytes.toString()).entries.find(e=>e.id===n.entryId);assert.ok(row,id);
 return {n,row,file,sha:createHash('sha256').update(bytes).digest('hex')};
};
const assign=(id,theme)=>{
 assert.equal(nodes.get(theme)?.kind,'subtopic',theme);getEntry(id);
 if(!rawMembership(theme,id))membership.add(theme+'\0'+id);
 const ary=data.themeByAccess[id]??[];
 if(!ary.includes(theme))data.themeByAccess[id]=[...ary,theme];
};
let excludedE=0,neutralE=0;
for(const [id,v] of Object.entries(E)){
 const r=register.get(id);assert.equal(r?.bereich,'Redaktion');assert.equal(r.kurs_id,v.kurs_id);
 const {n,file,sha}=getEntry(v.kurs_id);
 assert.ok(v.beleg.includes(file)&&v.beleg.includes(n.entryId),id+' evidence path/key');
 if(v.sha256)assert.equal(v.sha256,sha,id+' source hash');
 if(v.beleg.includes('sha256='))assert.ok(v.beleg.includes(sha),id+' embedded hash');
 if(v.status==='ausgeklammert'){excludedE++;continue;}
 assert.ok(['angenommen','allgemein'].includes(v.status),id);
 if(v.status==='allgemein')neutralE++;
 if(v.titel_zh!=null){
   assert.ok(r.titel_offen,id+' closed title');
   const original=reviewedV4EntryTitle(n),t=[v.titel_de??original[0],v.titel_zh];
   assert.ok(validPair(t),id+' display title '+JSON.stringify(t));
   data.titleByAccess[n.id]=t;
 }
 if(v.themen?.length){assert.ok(r.thema_offen,id+' closed topic');for(const sub of v.themen)assign(n.id,sub);}
}
const exactEdge=(row)=>{
 const e=edges.get(row.sourceEdge);
 assert.ok(e,row.id+' original edge');
 assert.equal(e.kind,row.sourceKind,row.id+' source kind');
 assert.equal(e.direction,row.sourceDirection,row.id+' source direction');
 assert.ok(e.a===row.von&&e.b===row.nach||row.id.startsWith('Q')&&e.a===row.nach&&e.b===row.von,row.id+' edge endpoints');
 return e;
};
const edgeUpdate=new Map(),edgeExclude=new Map(),newPairs=new Set();
const update=(e,reason,fullType,evidenceIds,targetId)=>{
 assert.ok(validPair(reason),e.id+' reason');
 const row={id:e.id,a:e.a,b:e.b,kind:e.kind,reason,fullType,...(fullType==='optional'&&e.kind==='graph-sequence'?{displayDirection:'forward'}:{}),evidenceIds:[...new Set(evidenceIds.filter(id=>nodes.has(id)))],...(targetId&&nodes.has(targetId)?{targetId}:{})};
 if(edgeUpdate.has(e.id)){assert.deepEqual(edgeUpdate.get(e.id).reason,row.reason,e.id+' conflicting review');return;}
 edgeUpdate.set(e.id,row);
};
const newEdge=(id,a,b,fullType,reason,evidenceIds,targetId,direction='forward')=>{
 assert.ok(nodes.has(a)&&nodes.has(b)&&a!==b,id+' endpoints');
 assert.ok(validPair(reason),id+' reason');assert.ok(evidenceIds.length&&evidenceIds.every(k=>nodes.has(k)),id+' evidence');
 assert.ok(!targetId||nodes.has(targetId),id+' target');
 const key=[a,b,fullType].join('\0');if(newPairs.has(key))return;newPairs.add(key);
 data.newEdges.push({id:'v2full:'+id,a,b,kind:fullType==='transfer'||fullType==='optional'?'v4-full-transfer-crosslink':'v4-full-crosslink',direction,reason,fullType,evidenceIds:[...new Set(evidenceIds)],...(targetId?{targetId}:{})});
};
let rejectedQBR=0;
for(const [id,v] of Object.entries(QBR)){
 const r=register.get(id);assert.ok(r&&['Q','B','R'].includes(id[0]));assert.equal(r.von,v.von,id);assert.equal(r.nach,v.nach,id);
 if(v.status==='ausgeklammert'){
   rejectedQBR++;if(v.sourceEdge){const e=exactEdge(v);edgeExclude.set(e.id,{id:e.id,a:e.a,b:e.b,kind:e.kind});}continue;
 }
 assert.equal(v.status,'angenommen',id);assert.ok(validPair(v.reason),id);
 if(id[0]==='Q'){
   assert.equal(nodes.get(v.von)?.kind,'subtopic');assert.equal(nodes.get(v.nach)?.kind,'subtopic');
   if(v.beziehungsart==='secondary-assignment'){
     assert.ok(rawMembership(v.von,v.targetId),id+' first context');
     assign(v.targetId,v.nach);data.secondary.push({sub:v.nach,access:v.targetId,reason:v.reason});
   }else if(v.beziehungsart==='two-task-transfer'){
     assert.ok(rawMembership(v.von,v.sourceTaskId)&&rawMembership(v.nach,v.targetId),id+' two exact contexts');
     newEdge(id,v.von,v.nach,'transfer',v.reason,[v.sourceTaskId,v.targetId],v.targetId);
   }else if(v.beziehungsart==='shared-context'){
     assert.ok(rawMembership(v.von,v.targetId)&&rawMembership(v.nach,v.targetId),id+' exact intersection');
     if(v.sourceEdge)update(exactEdge(v),v.reason,'shared',[v.targetId],v.targetId);
     else newEdge(id,v.von,v.nach,'shared',v.reason,[v.targetId],v.targetId,'bidirectional-navigation-not-prerequisite');
   }else throw Error(id+' unknown Q type');
 }else{
   const e=exactEdge(v),t=v.show_type==='also-at'?'also-at':id[0]==='R'?'optional':v.show_type==='optional'?'recommendation':'transfer';
   update(e,v.reason,t,[v.targetId],v.targetId);
   if(id[0]==='R')data.optionalReturns.push({id,from:v.von,to:v.nach,reason:v.reason,type:id==='R11'?'help':'optional',category:r.gruppe});
 }
}
for(const [id,v] of Object.entries(stage5)){
 assert.equal(v.status,'angenommen');assert.ok(validPair(v.reason),id);assert.ok(nodes.get(v.nach)?.stage===5,id+' nonformal stage5');
 getEntry(v.nach);assert.equal(nodes.get(v.nach).status,'reviewed-stage5-nonformal-reference',id+' free reference');
 newEdge('stage5-'+id,v.von,v.nach,'optional',v.reason,[v.nach],v.nach);
 data.optionalReturns.push({id,from:v.von,to:v.nach,reason:v.reason,type:'stage5',category:'Freiwillige Übung'});
}
for(const [id,v] of Object.entries(VGW)){
 assert.ok(register.has(id),id);
 if(v.safe_node){
   const n=v.safe_node;
   assert.ok(validPair(n.title)&&n.kind==='tool',id);
   if(v.add_to_graph){
     assert.ok(['G13','G14','G15'].includes(id)&&!nodes.has(n.id)&&n.href==='./verben/?grammatik='+n.id.slice(8),id);
     data.grammarNodes.push({id:n.id,title:n.title});nodes.set(n.id,n);
   }else{assert.equal(nodes.get(n.id)?.href,n.href,id+' original route');}
   if(v.retitle)data.titleByTool[n.id]=n.title;
   const aliases=(v.aliases??[]).filter(text);if(aliases.length)data.aliasByNode[n.id]=[...new Set(aliases)];
 }
}
for(const [id,v] of Object.entries(VGW))for(const [i,x] of (v.edges??[]).entries()){
 assert.ok(nodes.has(x.from)&&nodes.has(x.to),id);assert.ok(validPair([x.reason_de,x.reason_zh]),id);
 // Reuse exact authored relationship if one already exists and is not
 // independently excluded. Otherwise add one verified local cross-reference.
 const old=[...edges.values()].find(e=>e.a===x.from&&e.b===x.to||e.a===x.to&&e.b===x.from);
 if(old&&!edgeExclude.has(old.id)&&['fixed-direct-verb','original-skill-resource-recommendation','reviewed-skill-resource','graph-relation','original-entry-link','reviewed-entry-crosslink','reviewed-entry-link'].includes(old.kind)){
   if(!edgeUpdate.has(old.id))update(old,[x.reason_de,x.reason_zh],'recommendation',[x.to],x.to);
 }else newEdge(id+'-'+i,x.from,x.to,'recommendation',[x.reason_de,x.reason_zh],[x.to],x.to,'bidirectional-navigation-not-prerequisite');
}
data.edgeUpdates=[...edgeUpdate.values()];data.edgeExclusions=[...edgeExclude.values()];
for(const [id,a] of Object.entries(data.aliasByNode)){assert.ok(nodes.has(id)&&a.every(text),id);}
const dest='modules/study/network-v2-full-data.js';
fs.writeFileSync(dest,'// Generated from independently reviewed display decisions. No raw prompts, answers or transcripts.\nexport const fullNetworkData=Object.freeze('+JSON.stringify(data,null,0)+');\n');
console.log(JSON.stringify({reviewedE:Object.keys(E).length,excludedE,neutralE,titles:Object.keys(data.titleByAccess).length,themeAccesses:Object.keys(data.themeByAccess).length,secondary:data.secondary.length,reviewedQBR:Object.keys(QBR).length,rejectedQBR,edgeUpdates:data.edgeUpdates.length,excludedExisting:data.edgeExclusions.length,newEdges:data.newEdges.length,grammarNodes:data.grammarNodes.length,optionalReturns:data.optionalReturns.length,aliases:Object.keys(data.aliasByNode).length,bytes:fs.statSync(dest).size}));
