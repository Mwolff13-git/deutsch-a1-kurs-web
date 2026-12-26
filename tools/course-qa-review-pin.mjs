// Update both values only after independent review of a new exact artifact.
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
export const defaultCourseQaManifest=fileURLToPath(new URL('./inventories/course-qa-overlay-v12.json',import.meta.url));
export const defaultCourseQaManifestSha256='cb036fe32e5dfe82a86eb5a8e790e9e28ed72a0badb63a3ea6c967c63a89b978';
export function courseQaReviewPin(env=process.env){
 const path=env.COURSE_QA_REVIEWED_OVERLAY,sha=env.COURSE_QA_REVIEWED_OVERLAY_SHA256;
 if(path!==undefined||sha!==undefined){
  assert.ok(typeof path==='string'&&path.length,'explicit reviewed overlay path required');
  assert.match(sha??'',/^[a-f0-9]{64}$/,'explicit exact manifest SHA256 pin required');
  return {manifestPath:resolve(path),manifestSha256:sha};
 }
 return {manifestPath:defaultCourseQaManifest,manifestSha256:defaultCourseQaManifestSha256};
}
