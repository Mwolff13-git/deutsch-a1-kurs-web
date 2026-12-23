import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {describeSetDelta,describeEditorialDelta,editorialBaseCorpus,mapDraftQaIssues,proposeEditorialOverlay,verifyCourseQaOverlay,EDITORIAL_BASE,PRIOR_OVERLAY_SHA256} from '../tools/check-course-qa-overlay.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const source=process.env.COURSE_QA_HISTORICAL_SOURCE??root;
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const pathOf=id=>'inhalte/lernen/sets/'+id+'.json';
const priorPath='tools/inventories/course-qa-overlay-v1.json';
const mutate=(obj,fn)=>{const next=structuredClone(obj);fn(next);return next;};
const oldSet=(id,entry)=>({id,title:'Test',zh:'测试',area:'ueben',track:'kurs',entries:[entry]});
const delta=(x,fn)=>describeEditorialDelta(pathOf(x.id),bytes(x),bytes(mutate(x,fn)));

test('v2 permits only new ordinary C06/C08 fields and narrow E01 beginner prompt translation; v1 never permits E01',()=>{
 const base=oldSet('a1-m01-l01',{id:'q',type:'choice',skill:'read',prompt:'Wo?',options:[{text:'Bahnhof'},{text:'Bäckerei'}],correct:[0]});
 const patch=x=>{x.entries[0].zh='哪里？';x.entries[0].options[1].zh='面包店';x.entries[0].options[1].feedback={de:'Nicht hier',zh:'不在这里'};};
 assert.deepEqual(delta(base,patch).entries[0].changes.map(x=>[x.pointer,x.eligibleQaIssueIds]),[
  ['/options/1/feedback',['C06']],['/options/1/zh',['C08']],['/zh',['E01']],
 ]);
 assert.throws(()=>describeSetDelta(pathOf(base.id),bytes(base),bytes(mutate(base,patch))),/unapproved class.*\/zh/);
 for(const fn of [
  x=>{x.entries[0].correct=[1];},
  x=>{x.entries[0].options[0].feedback={de:'Lösung',zh:'答案'};},
  x=>{x.entries[0].promptZh='unsupported';},
  x=>{x.entries[0].solution='unsupported';},
  x=>{x.entries[0].audio={normal:'path.mp3'};},
  x=>{x.entries[0].options[0].text='Bremen';},
  x=>{x.entries[0].id='new';},
 ])assert.throws(()=>delta(base,fn));
 assert.throws(()=>delta({...base,id:'a1-m01-l05'},x=>{x.entries[0].zh='哪里？';}),/unapproved class/);
 assert.throws(()=>delta(mutate(base,x=>{x.entries[0].skill='write';}),x=>{x.entries[0].options[0].zh='车站';}),/unapproved class/);
 assert.throws(()=>delta({...base,id:'pruefungstraining-test'},x=>{x.entries[0].options[0].zh='车站';}),/protected exam bytes/);
 const prior=mutate(base,x=>{x.entries[0].options[0].zh='火车站';});
 assert.throws(()=>delta(prior,x=>{x.entries[0].options[0].zh='车站';}),/unapproved class/);
 assert.throws(()=>delta(prior,x=>{delete x.entries[0].options[0].zh;}),/unapproved class/);
 const answered=mutate(base,x=>{x.entries[0].options[1].feedback={de:'Alt',zh:'原解释'};});
 assert.throws(()=>delta(answered,x=>{x.entries[0].options[1].feedback.zh='新解释';}),/unapproved class/);
});

test('v2 composes independently pinned prior review with exact additive review, rejecting stale/mutated/draft approvals',t=>{
 const dir=mkdtempSync(join(tmpdir(),'course-editorial-overlay-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const base=editorialBaseCorpus(source);
 const write=(p,b)=>{const f=join(dir,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,b);};
 write('inhalte/lernen/katalog.json',base.catalogue);
 for(const [p,b]of base.sets)write(p,b);
 cpSync(join(root,'inhalte/lernen/network-v4'),join(dir,'inhalte/lernen/network-v4'),{recursive:true});
 const priorRaw=readFileSync(join(root,priorPath));assert.equal(hash(priorRaw),PRIOR_OVERLAY_SHA256);write(priorPath,priorRaw);
 const prior=JSON.parse(priorRaw);
 const changedPath=pathOf('a1-m01-l01');
 const changed=JSON.parse(base.sets.get(changedPath));
 const entryIndex=changed.entries.findIndex(e=>e.id==='m01-l01-read');assert.ok(entryIndex>=0);
 assert.equal(changed.entries[entryIndex].zh,undefined);
 changed.entries[entryIndex].zh='老师叫什么名字？';
 write(changedPath,bytes(changed));
 const draft=proposeEditorialOverlay({source,site:dir});
 assert.equal(draft.baseSource,EDITORIAL_BASE);
 assert.equal(draft.priorOverlaySha256,PRIOR_OVERLAY_SHA256);
 assert.equal(draft.sets.length,1);assert.equal(draft.status,'draft');
 assert.equal(draft.sets[0].oldSha256,hash(base.sets.get(changedPath)));
 mapDraftQaIssues(draft,[{path:changedPath,before:draft.sets[0].oldSha256,after:draft.sets[0].newSha256,changes:[{id:'m01-l01-read',pointer:'/entries/'+entryIndex+'/zh',qa:'E01'}]}],dir);
 const mf=join(dir,'review.json');
 const save=x=>{const raw=bytes(x);writeFileSync(mf,raw);return hash(raw);};
 const verify=pin=>verifyCourseQaOverlay({source,site:dir,manifestPath:mf,manifestSha256:pin});
 assert.throws(()=>verify(save(draft)),/draft cannot/);
 const approved=structuredClone(draft);approved.status='approved';approved.review={reviewer:'Synthetic test reviewer',scope:'Fixture only'};
 const pin=save(approved),gate=verify(pin);
 assert.deepEqual(gate.totals,{sets:237,entries:1802,formalSets:7,formalEntries:93});
 const changedPrior=prior.sets.find(row=>row.path===changedPath),unchangedPrior=prior.sets.find(row=>row.path!==changedPath);
 assert.ok(changedPrior&&unchangedPrior);
 assert.ok(gate.allowsPinnedSet(changedPath,changedPrior.oldSha256,hash(bytes(changed))));
 assert.ok(!gate.allowsPinnedSet(changedPath,changedPrior.oldSha256,changedPrior.newSha256));
 assert.ok(gate.allowsPinnedSet(unchangedPrior.path,unchangedPrior.oldSha256,unchangedPrior.newSha256));
 assert.ok(!gate.allowsPinnedSet(unchangedPrior.path,'0'.repeat(64),unchangedPrior.newSha256));
 assert.throws(()=>verify('0'.repeat(64)),/manifest hash mismatch/);
 assert.throws(()=>verify(save(mutate(approved,x=>x.baseSource='0'.repeat(40)))) ,/review header changed/);
 assert.throws(()=>verify(save(mutate(approved,x=>x.priorOverlaySha256='0'.repeat(64)))) ,/review header changed/);
 assert.throws(()=>verify(save(mutate(approved,x=>x.sets[0].entries[0].changes[0].newValueSha256='0'.repeat(64)))) ,/approved field mismatch/);
 assert.equal(save(approved),pin);
 // Merely replacing the old approval (even with whitespace) fails, and a
 // previously approved data field cannot be removed from the v2 candidate.
 write(priorPath,Buffer.concat([priorRaw,Buffer.from('\n')]));
 assert.throws(()=>verify(pin),/prior v1 approval hash mismatch/);
 write(priorPath,priorRaw);
 const stale=JSON.parse(base.sets.get(unchangedPrior.path));
 const row=unchangedPrior.entries[0],field=row.changes[0];
 const entry=stale.entries.find(e=>row.entryId===stale.id+'/'+e.id);
 const pieces=field.pointer.slice(1).split('/').map(s=>s.replace(/~1/g,'/').replace(/~0/g,'~'));
 const owner=pieces.slice(0,-1).reduce((obj,key)=>obj[key],entry);
 const key=pieces.at(-1);if(Array.isArray(owner))owner.splice(Number(key),1);else delete owner[key];
 write(unchangedPrior.path,bytes(stale));
 assert.throws(()=>verify(pin),/unapproved class/);
 write(unchangedPrior.path,base.sets.get(unchangedPrior.path));
 assert.equal(verify(pin).changedSets,prior.sets.length);
});
