// Update both values only after independent review of a new exact artifact.
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
export const defaultCourseQaManifest=fileURLToPath(new URL('./inventories/course-qa-overlay-v11.json',import.meta.url));
export const defaultCourseQaManifestSha256='a5560c4c6a8119f1775988720a635061e6cf166e40d78d750bf54de3e3b04785';
export function courseQaReviewPin(env=process.env){
 const path=env.COURSE_QA_REVIEWED_OVERLAY,sha=env.COURSE_QA_REVIEWED_OVERLAY_SHA256;
 if(path!==undefined||sha!==undefined){
  assert.ok(typeof path==='string'&&path.length,'explicit reviewed overlay path required');
  assert.match(sha??'',/^[a-f0-9]{64}$/,'explicit exact manifest SHA256 pin required');
  return {manifestPath:resolve(path),manifestSha256:sha};
 }
 return {manifestPath:defaultCourseQaManifest,manifestSha256:defaultCourseQaManifestSha256};
}
