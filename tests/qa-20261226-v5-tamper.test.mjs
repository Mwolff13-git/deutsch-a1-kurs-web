import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,cpSync,rmSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {verifyCourseQaOverlay} from '../tools/check-course-qa-overlay.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const source=process.env.COURSE_QA_HISTORICAL_SOURCE??root;
const pin='4a81611a35e3a5527e11e5e8ed5aefa1eec547aedcce1e622085a4c65ea7246f';
const sha=b=>createHash('sha256').update(b).digest('hex');
test('independent V5 exact current overlay, prior historical proofs, and corruption fail closed',t=>{
 const site=mkdtempSync(join(tmpdir(),'astra-v5-'));t.after(()=>rmSync(site,{recursive:true,force:true}));
 // Only copy data required by this verifier. Never alter the checkout or live data.
 const base='2a1217e8dd8526399ad3cab857adba39853f8091';
 assert.equal(execFileSync('git',['-C',source,'rev-parse',base+'^{tree}'],{encoding:'utf8'}).trim(),'4b38f7b3834887168b3cfcd3d47f5aec8cbe078c');
 const files=execFileSync('git',['-C',source,'ls-tree','-r','--name-only',base,'--','inhalte/lernen/sets','inhalte/lernen/network-v4'],{encoding:'utf8'}).trim().split('\n');
 files.push('inhalte/lernen/katalog.json',...Array.from({length:5},(_,i)=>'tools/inventories/course-qa-overlay-v'+(i+1)+'.json'));
 for(const p of files){mkdirSync(dirname(join(site,p)),{recursive:true});writeFileSync(join(site,p),execFileSync('git',['-C',source,'show',base+':'+p],{maxBuffer:64*1024*1024}));}
 const manifestPath=join(site,'tools/inventories/course-qa-overlay-v5.json');
 const manifestSha256=sha(readFileSync(manifestPath));
 assert.equal(manifestSha256,pin);
 const run=()=>verifyCourseQaOverlay({site,source,manifestPath,manifestSha256:pin});
 const gate=run();
 assert.deepEqual(gate.totals,{sets:237,entries:1802,formalSets:7,formalEntries:93});
 assert.equal(gate.changedSets,199);
 for(const [path,reason] of [
  ['inhalte/lernen/sets/pruefungstraining-gesamt.json',/protected exam bytes changed/],
  ['inhalte/lernen/sets/a1-m01-l01.json',/unreviewed V5 changed path/],
  ['inhalte/lernen/sets/a1-m07-l01.json',/V5 result digest mismatch/],
  ['tools/inventories/course-qa-overlay-v4.json',/prior v4 approval hash mismatch/],
  ['tools/inventories/course-qa-overlay-v5.json',/reviewed manifest hash mismatch/],
  ['inhalte/lernen/network-v4/catalog.json',/historical graph\/topology\/group proof changed/],
 ]){
  const file=join(site,path),before=readFileSync(file);
  try{writeFileSync(file,Buffer.concat([before,Buffer.from('\n')]));assert.throws(run,reason,path);}
  finally{writeFileSync(file,before);}
 }
 assert.equal(run().changedSets,199,'fixture returns to exact approved bytes');
});
