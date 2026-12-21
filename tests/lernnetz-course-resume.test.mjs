import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {courseResumeTarget} from '../modules/study/course-resume.js';

const catalogue = new Map(JSON.parse(await readFile(new URL('../inhalte/lernen/katalog.json',import.meta.url))).sets.map(s=>[s.id,s]));
const snapshot = {records:new Map(),sequences:[],preferredSkill:null,lastPracticed:null};

test('course start has a bilingual recommendation pointing to an existing non-exam activity', () => {
  const target = courseResumeTarget(snapshot, catalogue);
  assert.ok(target?.title.every(Boolean));
  assert.match(target.href, /^#(?:lernweg|ueben)\//);
  assert.ok(!target.href.includes('pruefung'));
  assert.ok(target.reason.every(Boolean));
});

test('course start does not recommend anything on an exam route', () => {
  globalThis.location = {href:'https://example.invalid/kurs/#ueben/pruefungstraining-gesamt'};
  try { assert.equal(courseResumeTarget(snapshot,catalogue),null); }
  finally { delete globalThis.location; }
});

test('graph entry places map above details, uses 5 controls, and keeps the list collapsed', async () => {
  const html=await readFile(new URL('../faehigkeiten-baum.html',import.meta.url),'utf8');
  assert.ok(html.indexOf('id="graph"')<html.indexOf('id="selection"'));
  assert.ok(html.indexOf('id="graph"')<html.indexOf('id="graph-search"'));
  assert.deepEqual([...html.matchAll(/<button[^>]+id="(zoom-[^"]+)"/g)].map(m=>m[1]),
    ['zoom-in','zoom-out','zoom-center','zoom-reset','zoom-courses']);
  assert.match(html,/id="zoom-courses" aria-expanded="false"/);
  assert.match(html,/id="zoom-course"[^>]*hidden/);
});
