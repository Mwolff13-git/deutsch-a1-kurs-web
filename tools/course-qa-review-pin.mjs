// Update both values only after independent review of a new exact artifact.
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
export const defaultCourseQaManifest=fileURLToPath(new URL('./inventories/course-qa-overlay-v8.json',import.meta.url));
export const defaultCourseQaManifestSha256='1956fdeb4621ef798bbeae5731148160b5a5627b34e22123be11f978de997b12';
export function courseQaReviewPin(env=process.env){
 const path=env.COURSE_QA_REVIEWED_OVERLAY,sha=env.COURSE_QA_REVIEWED_OVERLAY_SHA256;
 if(path!==undefined||sha!==undefined){
  assert.ok(typeof path==='string'&&path.length,'explicit reviewed overlay path required');
  assert.match(sha??'',/^[a-f0-9]{64}$/,'explicit exact manifest SHA256 pin required');
  return {manifestPath:resolve(path),manifestSha256:sha};
 }
 return {manifestPath:defaultCourseQaManifest,manifestSha256:defaultCourseQaManifestSha256};
}
