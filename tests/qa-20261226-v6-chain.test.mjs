import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,cpSync,rmSync,symlinkSync,renameSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {verifyCourseQaOverlay,proposeChainedOverlay,QA6_BASE,QA5_APPROVAL_SHA256} from '../tools/check-course-qa-overlay.mjs';
import {createExpansionPinVerifier} from '../tools/verify-step-expansion-pin.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const source=process.env.COURSE_QA_HISTORICAL_SOURCE||root;
const sha=b=>createHash('sha256').update(b).digest('hex');
const path='inhalte/lernen/sets/finder-01.json';
const id='finder-01/a1-alltag-e04';
const inv='tools/inventories/course-qa-overlay-v';
const pins='tools/inventories/step-expansion-v4-source-pins.json';
const git=(dir,args,options={})=>execFileSync('git',['-C',dir,...args],{maxBuffer:64*1024*1024,...options});
const jsonBytes=o=>Buffer.from(JSON.stringify(o,null,2)+'\n');
test('synthetic v6 and v7 exact independent approval fixtures; prior grandparent, protected paths, and expansion pins fail closed',t=>{
 const site=mkdtempSync(join(tmpdir(),'qa-chain-site-'));const repo=mkdtempSync(join(tmpdir(),'qa-chain-git-'));
 t.after(()=>{rmSync(site,{force:true,recursive:true});rmSync(repo,{force:true,recursive:true});});
 // Use the actual pinned V5 corpus, not the candidate's evolving content.
 const rows=git(source,['ls-tree','-r','--name-only',QA6_BASE,'--','inhalte/lernen/sets','inhalte/lernen/network-v4'],{encoding:'utf8'}).trim().split('\n');
 for(const p of [...rows,'inhalte/lernen/katalog.json',...Array.from({length:5},(_,i)=>inv+(i+1)+'.json'),pins]){
  mkdirSync(dirname(join(site,p)),{recursive:true});writeFileSync(join(site,p),git(source,['show',QA6_BASE+':'+p]));
 }
 const initial=readFileSync(join(site,path));
 const originalPin=JSON.parse(readFileSync(join(site,pins))).entries[id];
 const entry=()=>JSON.parse(readFileSync(join(site,path))).entries.find(e=>e.id==='a1-alltag-e04');
 const change=fn=>{const o=JSON.parse(readFileSync(join(site,path)));fn(o.entries.find(e=>e.id==='a1-alltag-e04'),o);writeFileSync(join(site,path),jsonBytes(o));};
 const manifest=n=>join(site,inv+n+'.json');
 const review=(proposal,n)=>{writeFileSync(manifest(n),jsonBytes({...proposal,status:'approved',review:{reviewer:'Synthetic test fixture ONLY',scope:'Exact test mutation, never release approval'}}));return sha(readFileSync(manifest(n)));};
 const verify=(n,pin,src=source)=>verifyCourseQaOverlay({site,source:src,manifestPath:manifest(n),manifestSha256:pin});
 const v5=verify(5,QA5_APPROVAL_SHA256);assert.equal(v5.changedSets,199);
 change(e=>e.answers.push('3,2 Euro'));
 const v6=proposeChainedOverlay({site,source,version:6,base:QA6_BASE,priorOverlaySha256:QA5_APPROVAL_SHA256});
 assert.equal(v6.status,'draft');assert.deepEqual(v6.counts,{files:1,entries:1,pointers:1});
 writeFileSync(manifest(6),jsonBytes(v6));
 assert.throws(()=>verify(6,sha(readFileSync(manifest(6)))),/draft cannot authorize/);
 const pin6=review(v6,6),gate6=verify(6,pin6);
 assert.deepEqual(gate6.totals,v5.totals);
 const changed=readFileSync(join(site,path));
 assert.ok(!gate6.allowsPinnedSet(path,'0'.repeat(64),sha(changed)));
 const testPin=env=>createExpansionPinVerifier({site,source,env});
 const target={id,path,entry:entry(),expectedDigest:originalPin};
 // Direct helper must not accept a forged pin matching forged current entry
 // before it validates the immutable reviewed source-pin artifact.
 const originalPinBytes=readFileSync(join(site,pins)),forged=JSON.parse(originalPinBytes);
 forged.entries[id]=sha(JSON.stringify(entry()));
 writeFileSync(join(site,pins),jsonBytes(forged));
 try{assert.throws(()=>testPin({})({...target,expectedDigest:forged.entries[id]}),/original expansion source-pin artifact changed/);}
 finally{writeFileSync(join(site,pins),originalPinBytes);}

 assert.equal(testPin({COURSE_QA_REVIEWED_OVERLAY:manifest(6),COURSE_QA_REVIEWED_OVERLAY_SHA256:pin6})(target),true);
 assert.throws(()=>testPin({COURSE_QA_REVIEWED_OVERLAY:manifest(6)})(target),/explicit exact manifest SHA256/);
 assert.throws(()=>testPin({COURSE_QA_REVIEWED_OVERLAY:manifest(5),COURSE_QA_REVIEWED_OVERLAY_SHA256:QA5_APPROVAL_SHA256})(target),/V5|unreviewed/,'old exact V5 pin cannot authorize a changed source');
 // A valid independently hashed manifest with the wrong counts, fields or
 // previous digest cannot replace exact proof.
 const raw6=readFileSync(manifest(6));
 const altered=(fn,regex)=>{const o=JSON.parse(raw6);fn(o);writeFileSync(manifest(6),jsonBytes(o));assert.throws(()=>verify(6,sha(readFileSync(manifest(6)))),regex);writeFileSync(manifest(6),raw6);};
 altered(o=>o.counts.pointers++,/counts differ/);
 altered(o=>o.files[0].entries[0].pointers.pop(),/digest\/pointer proof mismatch/);
 altered(o=>o.priorOverlaySha256='0'.repeat(64),/previous V5 approval pin mismatch/);
 altered(o=>o.baseTree='0'.repeat(40),/base tree pin mismatch/);
 altered(o=>o.base='0'.repeat(40),/V6 base must be exact/);
 assert.throws(()=>verify(6,'0'.repeat(64)),/reviewed manifest hash mismatch/);
 const mutateRaw=(p,fn,regex)=>{const raw=readFileSync(join(site,p));try{writeFileSync(join(site,p),fn(raw));assert.throws(()=>verify(6,pin6),regex);}finally{writeFileSync(join(site,p),raw);}};
 mutateRaw(path,r=>Buffer.concat([r,Buffer.from('\n')]),/digest\/pointer proof mismatch/);
 mutateRaw('inhalte/lernen/sets/pruefungstraining-gesamt.json',r=>Buffer.concat([r,Buffer.from('\n')]),/protected exam bytes changed/);
 mutateRaw('inhalte/lernen/network-v4/catalog.json',r=>Buffer.concat([r,Buffer.from('\n')]),/graph\/topology\/group proof changed/);
 mutateRaw(inv+'1.json',r=>Buffer.concat([r,Buffer.from('\n')]),/retained prior approval bytes changed/);
 mutateRaw(path,r=>{const j=JSON.parse(r);j.entries[0].id+='x';return jsonBytes(j);},/roster\/order changed/);
 mutateRaw(path,r=>{const j=JSON.parse(r);j.entries.find(e=>e.id==='a1-alltag-e04').sourceType='changed';return jsonBytes(j);},/identity\/relationship changed/);
 mutateRaw(path,r=>{const j=JSON.parse(r);j.title+='x';return jsonBytes(j);},/set metadata changed/);
 const p=join(site,path);renameSync(p,p+'.real');symlinkSync(p+'.real',p);assert.throws(()=>verify(6,pin6),/non-regular proof path/);rmSync(p);renameSync(p+'.real',p);
 // Build a disposable test-only commit for V7 without changing the real Git
 // repo. Alternate objects are read-only; newly created objects stay here.
 git(repo,['init','-q']);
 const objects=git(source,['rev-parse','--path-format=absolute','--git-common-dir'],{encoding:'utf8'}).trim()+'/objects';
 writeFileSync(join(repo,'.git/objects/info/alternates'),objects+'\n');
 git(repo,['read-tree',QA6_BASE]);
 for(const rel of [path,inv+'6.json']){
  const hash=git(repo,['hash-object','-w','--stdin'],{input:readFileSync(join(site,rel)),encoding:'utf8'}).trim();
  git(repo,['update-index','--add','--cacheinfo','100644,'+hash+','+rel]);
 }
 const tree=git(repo,['write-tree'],{encoding:'utf8'}).trim();
 const commit=git(repo,['-c','user.name=Test Fixture','-c','user.email=test@example.invalid','commit-tree',tree,'-p',QA6_BASE,'-m','Synthetic chain fixture ONLY'],{encoding:'utf8'}).trim();
 change(e=>e.answers.push('3.2 Euro'));
 const v7=proposeChainedOverlay({site,source:repo,version:7,base:commit,priorOverlaySha256:pin6});
 const pin7=review(v7,7);
 assert.deepEqual(v7.counts,{files:1,entries:1,pointers:1});
 assert.deepEqual(verify(7,pin7,repo).totals,v5.totals);
 // Mutating a grandparent while its immediate child remains exact fails.
 const prior5=readFileSync(manifest(5));writeFileSync(manifest(5),Buffer.concat([prior5,Buffer.from('\n')]));
 assert.throws(()=>verify(7,pin7,repo),/retained prior approval bytes changed/);writeFileSync(manifest(5),prior5);
 const raw7=readFileSync(manifest(7));const skipped={...v7,status:'approved',review:{reviewer:'Synthetic fixture',scope:'negative'},schema:'course-qa-reviewed-overlay/v8'};
 writeFileSync(manifest(7),jsonBytes(skipped));assert.throws(()=>verify(7,sha(readFileSync(manifest(7))),repo),/v7|prior approval|proof path|ENOENT/);writeFileSync(manifest(7),raw7);
 const expanded=createExpansionPinVerifier({site,source:repo,env:{COURSE_QA_REVIEWED_OVERLAY:manifest(7),COURSE_QA_REVIEWED_OVERLAY_SHA256:pin7}});
 assert.equal(expanded({...target,entry:entry()}),true);
 // Independent exact overlay alone does not authorize expansion prompt/audio
 // drift: the original review remains invariant even with valid V7 approval.
 writeFileSync(join(site,path),changed);
 change(e=>e.prompt+=' Synthetic wording change.');
 const drift=proposeChainedOverlay({site,source:repo,version:7,base:commit,priorOverlaySha256:pin6});
 const driftPin=review(drift,7);
 assert.doesNotThrow(()=>verify(7,driftPin,repo));
 const driftVerify=createExpansionPinVerifier({site,source:repo,env:{COURSE_QA_REVIEWED_OVERLAY:manifest(7),COURSE_QA_REVIEWED_OVERLAY_SHA256:driftPin}});
 assert.throws(()=>driftVerify({...target,entry:entry()}),/invariant changed.*prompt/);
 // Restore to immutable base fixture and demonstrate original V5 still works.
 writeFileSync(join(site,path),initial);assert.equal(verify(5,QA5_APPROVAL_SHA256).changedSets,199);
});
