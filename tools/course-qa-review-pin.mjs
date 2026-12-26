// Update both values only after independent review of a new exact artifact.
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
export const defaultCourseQaManifest=fileURLToPath(new URL('./inventories/course-qa-overlay-v9.json',import.meta.url));
export const defaultCourseQaManifestSha256='c2d17b3e44f287c8599082b0841492d281107c99175bbb7f410bbf5ce1863db5';
export function courseQaReviewPin(env=process.env){
 const path=env.COURSE_QA_REVIEWED_OVERLAY,sha=env.COURSE_QA_REVIEWED_OVERLAY_SHA256;
 if(path!==undefined||sha!==undefined){
  assert.ok(typeof path==='string'&&path.length,'explicit reviewed overlay path required');
  assert.match(sha??'',/^[a-f0-9]{64}$/,'explicit exact manifest SHA256 pin required');
  return {manifestPath:resolve(path),manifestSha256:sha};
 }
 return {manifestPath:defaultCourseQaManifest,manifestSha256:defaultCourseQaManifestSha256};
}
