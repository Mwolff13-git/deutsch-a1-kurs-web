#!/usr/bin/env node
// The current course includes independently approved ordinary-content repairs.
// Keep historical tests strict; run current tests with the exact reviewed manifest.
import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const manifest=fileURLToPath(new URL('./inventories/course-qa-overlay-v1.json',import.meta.url));
const sha='0de35c223df2d858b35d6ef7307d83779e0cdc2d9c3ec57700f1a55a7c6b9def';
const env={...process.env,COURSE_QA_REVIEWED_OVERLAY:manifest,COURSE_QA_REVIEWED_OVERLAY_SHA256:sha};
const check=spawnSync(process.execPath,['tools/check-course-qa-overlay.mjs','--verify',manifest,'--manifest-sha256',sha],{cwd:root,env,stdio:'inherit'});
if(check.error||check.status!==0)process.exit(check.status??1);
const files=readdirSync(new URL('../tests/',import.meta.url)).filter(x=>/^lernnetz-.*\.test\.mjs$/.test(x)).sort().map(x=>'tests/'+x);
const result=spawnSync(process.execPath,['--test',...files],{cwd:root,env,stdio:'inherit'});
process.exit(result.status??1);
