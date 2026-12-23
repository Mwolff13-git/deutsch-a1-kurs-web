import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {describeSetDelta,historicalCorpus,mapDraftQaIssues,proposeCourseQaOverlay,verifyCourseQaOverlay} from '../tools/check-course-qa-overlay.mjs';

const source=process.env.COURSE_QA_HISTORICAL_SOURCE??resolve(dirname(fileURLToPath(import.meta.url)),'..');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const stable=(x)=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const hash=x=>createHash('sha256').update(x).digest('hex');
const pathOf=id=>'inhalte/lernen/sets/'+id+'.json';
function entrySet(id,entry,extra={}){
 return {id,title:'Alt',zh:'本',area:'ueben',track:'a1',entries:[entry],...extra};
}
function tryDelta(old,next){return describeSetDelta(pathOf(old.id),stable(old),stable(next));}
function mutate(x,fn){const y=structuredClone(x);fn(y);return y;}

test('explicit ordinary repair classes allow only additions of reviewed field/answer/translation/hint data',()=>{
 const old=entrySet('a1-m10-l01',{id:'m10-l01-write',type:'self',fields:[{label:'Empfänger',answers:['Tom'],zh:'名字'}],criteria:['Text'],audio:{normal:'medien/lernen/p.mp3'}});
 const next=mutate(old,x=>{x.entries[0].fields.push({label:'Nachricht',zh:'写信息',multiline:true});x.entries[0].criteriaZh=['文本'];});
 const delta=tryDelta(old,next);assert.deepEqual(delta.entries[0].changes.map(c=>[c.pointer,c.eligibleQaIssueIds,c.qaIssueIds]),[
  ['/criteriaZh',['C07'],[]],['/fields/1',['C01'],[]],
 ]);
 const tel=entrySet('a1-m07-l01',{id:'m07-l01-review-write-1',type:'form',fields:[{label:'Tel',answers:['0157009702'],zh:'电话'}]});
 assert.equal(tryDelta(tel,mutate(tel,x=>x.entries[0].fields[0].answers.push('0157 009 702'))).entries[0].changes[0].eligibleQaIssueIds[0],'C03');
 assert.throws(()=>tryDelta(tel,mutate(tel,x=>x.entries[0].fields[0].answers[0]='0157009703')),/unapproved class/);
 const q=entrySet('ordinary',{id:'quiz',type:'listen',skill:'hear',prompt:'Listen',options:[{text:'Ja'},{text:'Nein'}],correct:[0]});
 const okay=mutate(q,x=>{x.entries[0].options[1].feedback={de:'Hinweis',zh:'提示'};x.entries[0].options[0].zh='是';});
 assert.deepEqual(tryDelta(q,okay).entries[0].changes.map(c=>c.eligibleQaIssueIds),[['C08'],['C06']]);
 assert.throws(()=>tryDelta(q,mutate(q,x=>x.entries[0].options[0].feedback={de:'Test',zh:'测试'})),/unapproved class/);
});
test('identity, unknown fields, answer key, audio, relationship metadata, and protected exam bytes fail closed',()=>{
 const old=entrySet('ordinary',{id:'quiz',type:'listen',skill:'hear',options:[{text:'Ja'},{text:'Nein'}],correct:[0],audio:{normal:'x.mp3'}});
 for(const fn of [
  x=>{x.entries[0].options[0].text='Andere';},
  x=>{x.entries[0].correct[0]=1;},
  x=>{x.entries[0].audio.normal='y.mp3';},
  x=>{x.entries[0].unknown='extra';},
  x=>{x.entries[0].themeIds=['new'];},
  x=>{x.entries[0].id='different';},
  x=>{x.entries.push({id:'extra'});},
  x=>{x.title='Andere';},
 ])assert.throws(()=>tryDelta(old,mutate(old,fn)));
 const exam=entrySet('pruefungstraining-test',old.entries[0]);
 assert.throws(()=>tryDelta(exam,mutate(exam,x=>x.entries[0].options[1].zh='否')),/protected exam bytes/);
 assert.throws(()=>describeSetDelta(pathOf(old.id),stable(old),Buffer.from(JSON.stringify(old))),/raw bytes changed without/);
});

test('draft, exact approval, pointer/hash rejection and explicit opt-in V5 source proof on real historical fixture',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'course-qa-overlay-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const original=historicalCorpus(source);
 const write=(p,b)=>{const f=join(dir,p);mkdirSync(dirname(f),{recursive:true});writeFileSync(f,b);};
 write('inhalte/lernen/katalog.json',original.catalogue);
 for(const [p,b]of original.sets)write(p,b);
 cpSync(join(root,'inhalte/lernen/network-v4'),join(dir,'inhalte/lernen/network-v4'),{recursive:true});
 const changePath=pathOf('lernweg-tag-11');
 const changed=JSON.parse(original.sets.get(changePath));
 const index=changed.entries.findIndex(e=>e.id==='d11-m06-l01-listen-quiz');
 const option=changed.entries[index].options.findIndex((o,i)=>!changed.entries[index].correct.includes(i)&&!o.feedback);
 assert.ok(option>=0);
 changed.entries[index].options[option].feedback={de:'Synthetischer Testhinweis',zh:'测试提示'};
 write(changePath,stable(changed));
 const draft=proposeCourseQaOverlay({source,site:dir});assert.equal(draft.status,'draft');assert.equal(draft.sets.length,1);
 const field=draft.sets[0].entries[0].changes[0];
 const map=[{path:changePath,before:hash(original.sets.get(changePath)),after:hash(stable(changed)),changes:[{id:changed.entries[index].id,pointer:'/entries/'+index+field.pointer,qa:'C06'}]}];
 assert.throws(()=>mapDraftQaIssues(structuredClone(draft),mutate(map,x=>x[0].changes[0].qa='C08'),dir),/wrong or missing/);
 mapDraftQaIssues(draft,map,dir);assert.equal(draft.status,'draft');assert.deepEqual(field.qaIssueIds,['C06']);
 const mf=join(dir,'manifest.json');
 const save=x=>{const raw=stable(x);writeFileSync(mf,raw);return hash(raw);};
 const verify=pin=>verifyCourseQaOverlay({source,site:dir,manifestPath:mf,manifestSha256:pin});
 assert.throws(()=>verify(save(draft)),/draft cannot/);
 // Synthetic independent approval only for this temporary test fixture.
 const approved=structuredClone(draft);approved.status='approved';approved.review={reviewer:'Synthetic test reviewer',scope:'Fixture only'};
 const pin=save(approved),gate=verify(pin);
 assert.deepEqual(gate.totals,{sets:237,entries:1802,formalSets:7,formalEntries:93});
 assert.ok(gate.allowsPinnedSet(changePath,map[0].before,map[0].after));
 assert.ok(!gate.allowsPinnedSet(changePath,'0'.repeat(64),map[0].after));
 assert.ok(!gate.allowsPinnedSet(changePath,map[0].before,'0'.repeat(64)));
 assert.throws(()=>verify('0'.repeat(64)),/manifest hash mismatch/);
 assert.throws(()=>verify(save(mutate(approved,x=>x.sets[0].entries[0].changes[0].pointer='/audio'))),/approved field mismatch/);
 assert.throws(()=>verify(save(mutate(approved,x=>x.sets[0].entries[0].changes[0].qaIssueIds=[]))),/missing\/wrong QA/);
 assert.throws(()=>verify(save(mutate(approved,x=>x.sets[0].newSha256='0'.repeat(64)))),/set path\/digest mismatch/);
 assert.equal(save(approved),pin);
 // Build the exact same code from a temporary site to test the old strict
 // failure + explicit reviewed exception without changing repository content.
 cpSync(join(root,'modules/study'),join(dir,'modules/study'),{recursive:true});
 for(const p of ['tools/check-course-qa-overlay.mjs','tools/build-network-v5-groups.mjs','package.json'])write(p,readFileSync(join(root,p)));
 write('tools/inventories/network-v5-context-group-review-v1.json',readFileSync(join(root,'tools/inventories/network-v5-context-group-review-v1.json')));
 const builder=await import(pathToFileURL(join(dir,'tools/build-network-v5-groups.mjs')).href);
 // Strict historical mode forces the original pin even when the outer suite
 // is running with a real reviewed course overlay in its environment.
 assert.throws(()=>builder.buildNetworkV5Groups({strictHistorical:true}),/Source review stale/);
 const built=builder.buildNetworkV5Groups({reviewedOverlay:mf,reviewedOverlaySha256:pin,historicalSource:source});
 assert.deepEqual(built.data,JSON.parse(readFileSync(join(dir,'inhalte/lernen/network-v4/groups.json'))));
 write('inhalte/lernen/network-v4/overview.json',Buffer.from('{}'));
 assert.throws(()=>verify(pin),/historical graph/);
});
