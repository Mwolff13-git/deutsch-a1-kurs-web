import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {describeEditorialRestDelta,editorialRestBaseCorpus,historicalCorpus,mapDraftQaIssues,proposeEditorialRestOverlay,verifyCourseQaOverlay,EDITORIAL_REST_SCHEMA,EDITORIAL_REST_BASE,PRIOR_OVERLAY_SHA256,PRIOR_EDITORIAL_SHA256} from '../tools/check-course-qa-overlay.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const source=process.env.COURSE_QA_HISTORICAL_SOURCE??root;
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const pathOf=id=>'inhalte/lernen/sets/'+id+'.json';
const v1Path='tools/inventories/course-qa-overlay-v1.json';
const v2Path='tools/inventories/course-qa-overlay-v2.json';
const mutate=(obj,fn)=>{const next=structuredClone(obj);fn(next);return next;};
const oldSet=(id,entry)=>({id,title:'Test',zh:'测试',area:'ueben',track:'kurs',entries:[entry]});
const delta=(x,fn)=>describeEditorialRestDelta(pathOf(x.id),bytes(x),bytes(mutate(x,fn)));

test('v3 allows only newly added wrong-option bilingual feedback and read/listen option zh, never E01 or prior fields',()=>{
 const base=oldSet('a1-m01-l01',{id:'q',type:'choice',skill:'read',prompt:'Wo?',options:[{text:'Bahnhof'},{text:'Bäckerei'}],correct:[0]});
 const patch=x=>{x.entries[0].options[1].zh='面包店';x.entries[0].options[1].feedback={de:'Nicht hier',zh:'不在这里'};};
 assert.deepEqual(delta(base,patch).entries[0].changes.map(x=>[x.pointer,x.eligibleQaIssueIds]),[
  ['/options/1/feedback',['C06']],['/options/1/zh',['C08']],
 ]);
 const listen=mutate(base,x=>{x.entries[0].type='listen';x.entries[0].skill='hear';});
 assert.equal(delta(listen,patch).entries[0].changes.length,2);
 for(const fn of [
  x=>{x.entries[0].zh='哪里？';},
  x=>{x.entries[0].prompt='Wann?';},
  x=>{x.entries[0].correct=[1];},
  x=>{x.entries[0].answers=['Bahnhof'];},
  x=>{x.entries[0].options[0].feedback={de:'Richtig',zh:'对'};},
  x=>{x.entries[0].options[1].feedback={de:'Nicht hier'};},
  x=>{x.entries[0].options[1].feedback={de:'',zh:'不在这里'};},
  x=>{x.entries[0].options[1].feedback={de:'Nicht hier',zh:'不在这里',other:'unsupported'};},
  x=>{x.entries[0].options[0].text='Bremen';},
  x=>{x.entries[0].options.push({text:'neu',zh:'新'});},
  x=>{x.entries[0].audio={normal:'path.mp3'};},
  x=>{x.entries[0].id='new';},
 ])assert.throws(()=>delta(base,fn));
 assert.throws(()=>delta(mutate(base,x=>{x.entries[0].skill='write';}),x=>{x.entries[0].options[0].zh='车站';}),/unapproved class/);
 assert.throws(()=>delta({...base,id:'pruefungstraining-test'},patch),/protected exam bytes/);
 const prior=mutate(base,patch);
 assert.throws(()=>delta(prior,x=>{x.entries[0].options[1].zh='商店';}),/unapproved class/);
 assert.throws(()=>delta(prior,x=>{delete x.entries[0].options[1].feedback;}),/unapproved class/);
 assert.throws(()=>delta(prior,x=>{x.entries[0].options[1].feedback.zh='新解释';}),/unapproved class/);
});

test('v3 proves both immutable prior exact corpora and composes historical-to-current digests; tampering fails',t=>{
 const dir=mkdtempSync(join(tmpdir(),'course-editorial-rest-overlay-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const base=editorialRestBaseCorpus(source),original=historicalCorpus(source);
 const write=(p,b)=>{const f=join(dir,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,b);};
 write('inhalte/lernen/katalog.json',base.catalogue);
 for(const [p,b]of base.sets)write(p,b);
 cpSync(join(root,'inhalte/lernen/network-v4'),join(dir,'inhalte/lernen/network-v4'),{recursive:true});
 const rawV1=readFileSync(join(root,v1Path)),rawV2=readFileSync(join(root,v2Path));
 assert.equal(hash(rawV1),PRIOR_OVERLAY_SHA256);assert.equal(hash(rawV2),PRIOR_EDITORIAL_SHA256);
 write(v1Path,rawV1);write(v2Path,rawV2);
 const prior=JSON.parse(rawV2);
 const changedPath=pathOf('a1-m02-l01'),doc=JSON.parse(base.sets.get(changedPath));
 const index=doc.entries.findIndex(x=>x.id==='m02-l01-read');
 assert.ok(index>=0&&prior.sets.some(r=>r.path===changedPath));
 assert.equal(doc.entries[index].options[0].feedback,undefined);
 assert.ok(!doc.entries[index].correct.includes(0));
 doc.entries[index].options[0].feedback={de:'Nur Testfixture',zh:'仅测试'};
 write(changedPath,bytes(doc));
 const draft=proposeEditorialRestOverlay({source,site:dir});
 assert.equal(draft.schema,EDITORIAL_REST_SCHEMA);
 assert.equal(draft.baseSource,EDITORIAL_REST_BASE);
 assert.equal(draft.priorOverlaySha256,PRIOR_EDITORIAL_SHA256);
 assert.equal(draft.priorV1OverlaySha256,PRIOR_OVERLAY_SHA256);
 assert.equal(draft.status,'draft');assert.equal(draft.sets.length,1);
 const change=draft.sets[0];assert.equal(change.oldSha256,hash(base.sets.get(changedPath)));
 mapDraftQaIssues(draft,[{path:changedPath,before:change.oldSha256,after:change.newSha256,changes:[
  {id:'m02-l01-read',pointer:'/entries/'+index+'/options/0/feedback',qa:'C06'},
 ]}],dir);
 const mf=join(dir,'review.json');
 const save=x=>{const raw=bytes(x);writeFileSync(mf,raw);return hash(raw);};
 const verify=pin=>verifyCourseQaOverlay({source,site:dir,manifestPath:mf,manifestSha256:pin});
 assert.throws(()=>verify(save(draft)),/draft cannot/);
 const approved=structuredClone(draft);approved.status='approved';approved.review={reviewer:'Synthetic test reviewer',scope:'Fixture only'};
 const pin=save(approved),gate=verify(pin);
 assert.deepEqual(gate.totals,{sets:237,entries:1802,formalSets:7,formalEntries:93});
 assert.ok(gate.allowsPinnedSet(changedPath,hash(original.sets.get(changedPath)),hash(bytes(doc))));
 assert.ok(!gate.allowsPinnedSet(changedPath,change.oldSha256,change.newSha256));
 const earlier=prior.sets.find(x=>x.path!==changedPath);
 assert.ok(gate.allowsPinnedSet(earlier.path,hash(original.sets.get(earlier.path)),hash(base.sets.get(earlier.path))));
 assert.throws(()=>verify('0'.repeat(64)),/manifest hash mismatch/);
 assert.throws(()=>verify(save(mutate(approved,x=>x.baseSource='0'.repeat(40)))),/review header changed/);
 assert.throws(()=>verify(save(mutate(approved,x=>x.priorOverlaySha256='0'.repeat(64)))),/review header changed/);
 assert.throws(()=>verify(save(mutate(approved,x=>x.priorV1OverlaySha256='0'.repeat(64)))),/review header changed/);
 assert.equal(save(approved),pin);
 write(v2Path,Buffer.concat([rawV2,Buffer.from('\n')]));
 assert.throws(()=>verify(pin),/prior v2 approval hash mismatch/);
 write(v2Path,rawV2);
 write(v1Path,Buffer.concat([rawV1,Buffer.from('\n')]));
 assert.throws(()=>verify(pin),/prior v1 approval hash mismatch/);
 write(v1Path,rawV1);
 const stale=JSON.parse(base.sets.get(earlier.path));
 const row=earlier.entries[0],field=row.changes[0],entry=stale.entries.find(x=>row.entryId===stale.id+'/'+x.id);
 const pieces=field.pointer.slice(1).split('/').map(s=>s.replace(/~1/g,'/').replace(/~0/g,'~'));
 const owner=pieces.slice(0,-1).reduce((obj,key)=>obj[key],entry);
 delete owner[pieces.at(-1)];
 write(earlier.path,bytes(stale));
 assert.throws(()=>verify(pin),/unapproved class/);
 write(earlier.path,base.sets.get(earlier.path));
 assert.equal(verify(pin).changedSets,gate.changedSets);
});
