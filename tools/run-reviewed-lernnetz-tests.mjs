#!/usr/bin/env node
// The current course includes independently approved ordinary-content repairs.
// Keep historical tests strict; run current tests with the exact reviewed manifest.
import {spawnSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const defaultManifest=fileURLToPath(new URL('./inventories/course-qa-overlay-v3.json',import.meta.url));
const defaultSha='3d07535704dc68cf20d3c2a2e2b4e013a38aaa5cd40c4ee5d2cb681a01228c8e';
// Pre-release candidate testing requires both independently supplied inputs.
// Do not change the default manifest/hash until independent review is complete.
const args=process.argv.slice(2);
assert.ok(args.length===0||(args.length===4&&args[0]==='--reviewed-overlay'&&args[2]==='--manifest-sha256'),
 'usage: run-reviewed-lernnetz-tests.mjs [--reviewed-overlay PATH --manifest-sha256 SHA256]');
const manifest=args.length?resolve(args[1]):defaultManifest;
const sha=args.length?args[3]:defaultSha;
assert.match(sha,/^[a-f0-9]{64}$/,'explicit exact manifest SHA256 pin required');
const env={...process.env,COURSE_QA_REVIEWED_OVERLAY:manifest,COURSE_QA_REVIEWED_OVERLAY_SHA256:sha};
const check=spawnSync(process.execPath,['tools/check-course-qa-overlay.mjs','--verify',manifest,'--manifest-sha256',sha],{cwd:root,env,stdio:'inherit'});
if(check.error||check.status!==0)process.exit(check.status??1);
const files=readdirSync(new URL('../tests/',import.meta.url))
 .filter(x=>/^(?:lernnetz-|network-v4-).*\.test\.mjs$/.test(x)).sort().map(x=>'tests/'+x);
const result=spawnSync(process.execPath,['--test',...files],{cwd:root,env,stdio:'inherit'});
process.exit(result.status??1);
