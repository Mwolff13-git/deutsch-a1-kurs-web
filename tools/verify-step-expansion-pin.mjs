// An independently reviewed chained content overlay may advance an entry's
// raw digest without rewriting the original expansion review commitment.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {verifyCourseQaOverlay,historicalCorpus} from './check-course-qa-overlay.mjs';
import {courseQaReviewPin} from './course-qa-review-pin.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const origin='befd9d50be081a91b2b43ee5c22b3c61c6cabd9b';
export const expansionPinsSha256='8de6ec09145e9bfd1bc9e7cf8e9349a00c815d3571707accb65cdb6cb4e64dc5';
const invariantFields=['id','type','sourceId','sourceType','skill','prompt','audio','themeIds','relatedIds','prerequisites'];
export function createExpansionPinVerifier({site,source=process.env.COURSE_QA_HISTORICAL_SOURCE||site,env=process.env}={}){
 assert.ok(typeof site==='string'&&site.length,'site path required');
 let gate=null,original=null,pins=null;
 return ({id,path,entry,expectedDigest})=>{
  assert.match(expectedDigest??'',/^[a-f0-9]{64}$/,'original expansion entry digest required');
  const [setId,entryId,...extra]=id.split('/');
  assert.ok(!extra.length&&path==='inhalte/lernen/sets/'+setId+'.json'&&entry.id===entryId,'noncanonical expansion target');
  if(!pins){
   const pinsPath=join(site,'tools/inventories/step-expansion-v4-source-pins.json');
   assert.ok(lstatSync(pinsPath).isFile(),'non-regular expansion source-pin artifact');
   const raw=readFileSync(pinsPath);
   assert.equal(hash(raw),expansionPinsSha256,'original expansion source-pin artifact changed');
   pins=JSON.parse(raw);
  }
  assert.equal(pins.entries[id],expectedDigest,'entry digest differs from original expansion pin');
  const currentSha=hash(JSON.stringify(entry));
  if(currentSha===expectedDigest)return true;
  // No implicit approval from current filesystem data. Resolve an explicit
  // independently pinned manifest or the runner's reviewed fixed pin.
  if(!gate){
   assert.equal(execFileSync('git',['-C',source,'rev-parse',origin+'^{commit}'],{encoding:'utf8'}).trim(),origin,'original expansion commit missing');
   const pin=courseQaReviewPin(env);
   gate=verifyCourseQaOverlay({site,source,...pin});
   original=historicalCorpus(source);
  }
  const originDoc=JSON.parse(execFileSync('git',['-C',source,'show',origin+':'+path],{maxBuffer:64*1024*1024}));
  const before=originDoc.entries.find(e=>e.id===entryId);
  assert.equal(originDoc.id,setId);assert.ok(before,'original expansion entry missing');
  assert.equal(hash(JSON.stringify(before)),expectedDigest,'original expansion entry pin mismatch');
  const currentRaw=readFileSync(join(site,path)),current=JSON.parse(currentRaw);
  assert.equal(current.id,setId);assert.deepEqual(current.entries.find(e=>e.id===entryId),entry,'current expansion entry differs from actual site bytes');
  assert.ok(original.sets.has(path)&&gate.allowsPinnedSet(path,hash(original.sets.get(path)),hash(currentRaw)),'current expansion set digest not approved by exact overlay chain');
  for(const k of invariantFields)assert.deepEqual(entry[k],before[k],'reviewed expansion invariant changed: '+id+'/'+k);
  return true;
 };
}
