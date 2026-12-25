import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {capabilityById} from '../modules/study/learning-capabilities-v1.js';
import {canonicalTaskId, createLearningProgress, recommendLearningNext, tracksSequenceActions}
  from '../modules/study/learning-progress-v2.js';
import {capabilityTarget, requiredSequenceResult, sequenceNextStep, sequenceStepDone, studySequenceNavigation}
  from '../modules/study/learning-sequence-navigation.js';
import {courseResumeTarget} from '../modules/study/course-resume.js';
import {courseStartActions} from '../modules/study/course-dashboard.js';
import {recommendNext} from '../modules/study/skill-network-guidance.js';
import {createNetwork} from '../modules/study/skill-network-model.js';

const time = Date.UTC(2026, 11, 25), day = 86_400_000;
const name = 'namen-und-nummern', other = 'beschwerden-und-hilfe';
const ids = (skill = name) => capabilityById.get(skill).steps.map(row => row.targetId);
const [first, second, shared] = ids();
const catalogue = new Map(JSON.parse(readFileSync(new URL('../inhalte/lernen/katalog.json', import.meta.url)))
  .sets.map(row => [row.id, row]));
const syntheticBackup = (id, result, at) => JSON.stringify({
  format: 'a1-kurs-lernstand', version: 2, exportedAt: at,
  records: [result === 'learned' ? {taskId: canonicalTaskId(id), result, at, stage: null, dueAt: null}
    : {taskId: canonicalTaskId(id), result, at, stage: 0, dueAt: at + day}],
});
function fixture() {
  const values = new Map();
  const storage = {
    get length() { return values.size; },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  const store = () => createLearningProgress({storage, now: () => time});
  return {values, storage, store, progress: store()};
}
const start = (progress, skill = name) => {
  assert.deepEqual(progress.startSequence(skill, ids(skill), {trackActions: true}), {ok: true});
};
const record = (progress, id, result = requiredSequenceResult(id)) => {
  const outcome = progress.record(id, result);
  assert.ok(outcome.ok);
  return outcome.record;
};
const active = (snapshot, skill = name) => snapshot.sequences.find(row => row.skillId === skill);
const isDone = (progress, id, skill = name) => {
  const snapshot = progress.snapshot();
  return sequenceStepDone(snapshot, active(snapshot, skill), id, {full: true});
};
const next = (progress, skill = name) => {
  const snapshot = progress.snapshot();
  return sequenceNextStep(snapshot, active(snapshot, skill), {full: true})?.targetId;
};
const exactRoute = id => capabilityTarget(id, null, catalogue).slice(2);
const fullPath = id => './?folge=' + name + '&netz-gruppen=v2-voll' + exactRoute(id);

test('QA R12: valid future import before start or during a run never advances a protected sequence', () => {
  const {progress, store} = fixture();
  assert.equal(second, 'a1-m01-l04/m01-l04-write');
  const imported = syntheticBackup(second, 'reviewed', time + 60_000);
  assert.deepEqual(progress.importBackup(imported), {ok: true, changes: 1});
  const before = progress.exportBackup().json;
  start(progress);
  assert.equal(progress.exportBackup().json, before, 'start never changes the export schema or payload');
  assert.equal(isDone(progress, second), false);
  record(progress, first);
  assert.equal(next(progress), second, 'the imported step remains required after locally completing step 1');
  assert.deepEqual(progress.importBackup(syntheticBackup(shared, 'correct', time + 120_000)), {ok: true, changes: 1});
  assert.equal(isDone(store(), shared), false);
  const sameTime = record(progress, second);
  assert.equal(sameTime.at, time + 60_000, 'scheduling still clamps to the imported timestamp');
  assert.equal(isDone(store(), second), true, 'a genuine correct result in the same clamped millisecond counts after reload');
  assert.equal(next(progress), shared);
  record(progress, shared);
  assert.equal(next(store()), undefined);
});

test('QA R12: both real recommendations and contextual navigation name the same next item', () => {
  const {progress} = fixture();
  start(progress);
  record(progress, first);
  assert.ok(progress.importBackup(syntheticBackup(second, 'reviewed', time + 60_000)).ok);
  const snapshot = progress.snapshot();
  const network = createNetwork();
  const route = studySequenceNavigation(snapshot, first, name, catalogue, {full: true});
  assert.equal(route.continuation.href, fullPath(second));
  assert.equal(recommendNext(network, snapshot, {catalogue, full: false}).node.href, fullPath(second));
  assert.equal(recommendNext(network, snapshot, {catalogue, full: true}).node.href, fullPath(second));
  assert.equal(recommendLearningNext({progress:snapshot, candidates:ids().map(id=>({id}))}).task.id, second);
  const resume = courseResumeTarget(snapshot, catalogue);
  assert.equal(resume.href, fullPath(second));
  const startActions = courseStartActions({snapshot, catalogue});
  assert.equal(startActions.href, fullPath(second));
  const withOrdinary = courseStartActions({snapshot, catalogue, overview:{latest:{href:'#ueben/finder-01/test',key:'finder-01/test'}}});
  assert.equal(withOrdinary.href, '#ueben/finder-01/test');
  assert.equal(withOrdinary.sequence.href, fullPath(second));
});

test('QA R12: same-ms repeat, typed correctness, alias sharing and independent sequence starts', () => {
  const {progress, store, values} = fixture();
  record(progress, first);
  start(progress);
  assert.equal(isDone(progress, first), false, 'same-ms result already present before start cannot count');
  const alias = JSON.stringify(canonicalTaskId(first).split('/'));
  assert.equal(record(progress, alias).at, time);
  assert.equal(isDone(store(), first), true);
  start(progress, other);
  record(progress, shared);
  assert.equal(isDone(progress, shared), true);
  assert.equal(isDone(progress, shared, other), true);
  start(progress);
  assert.equal(isDone(store(), shared), false, 'new same-ms run has its own baseline');
  assert.equal(isDone(store(), shared, other), true, 'other active context remains unchanged');
  record(progress, shared, 'attempted');
  assert.equal(isDone(progress, shared, other), false, 'wrong attempt revokes the earlier completion');
  record(progress, shared, 'reviewed');
  assert.equal(isDone(progress, shared), false, 'wrong success type cannot count or escape recommendation');
  record(progress, shared, 'correct');
  assert.equal(isDone(progress, shared), true);
  const persisted = [...values].find(([key])=>key.endsWith(':sequence:'+name))[1];
  const saved = JSON.parse(persisted);
  assert.deepEqual(Object.keys(saved), ['sequence', 'order']);
  assert.deepEqual(saved.sequence, {skillId: name, taskIds: ids(), startedAt: time});
  assert.equal([...values.keys()].filter(key => key.includes(':seq-evidence:')).length, 2);
  assert.deepEqual(progress.finishSequence(name), {ok: true});
  assert.equal(active(progress.snapshot()), undefined);
  assert.equal([...values.keys()].filter(key => key.includes(':seq-evidence:')).length, 1);
  assert.ok(progress.reset().ok);
  assert.equal(store().snapshot().sequences.length, 0);
  assert.equal([...values.keys()].filter(key => key.includes(':seq-evidence:')).length, 0);
});

test('QA R12: rolling back a staged settings import does not revive old local evidence as a new answer', () => {
  const {progress, store, values, storage} = fixture();
  record(progress, second);
  const before = new Set(values.keys());
  assert.ok(progress.stageBackup(syntheticBackup(second, 'reviewed', time + 60_000), () => true).ok);
  const importKey = [...values.keys()].find(key => !before.has(key));
  assert.ok(importKey?.includes(':event:'));
  start(progress);
  assert.equal(isDone(progress, second), false);
  storage.removeItem(importKey);
  assert.equal(progress.snapshot().records.get(second).at, time);
  assert.equal(isDone(store(), second), false);
  record(progress, second);
  assert.equal(isDone(store(), second), true);
});

test('QA R12: failed or interleaved start does not overwrite an active baseline, malformed evidence fails closed', () => {
  const {progress, store, values, storage} = fixture();
  start(progress);
  record(progress, first);
  const original = storage.setItem;
  storage.setItem = (key, value) => {
    if (key.endsWith(':sequence:'+name)) throw Error('blocked test storage');
    original(key, value);
  };
  assert.equal(progress.startSequence(name, ids(), {trackActions:true}).ok, false);
  assert.equal(isDone(store(), first), true, 'failed write preserves old active sequence and baseline');
  assert.equal([...values.keys()].filter(key => key.includes(':seq-evidence:')).length, 1);
  let interleaved = false;
  storage.setItem = (key, value) => {
    if (!interleaved && key.includes(':seq-evidence:')) {
      interleaved = true;
      start(store());
      record(store(), first);
    }
    original(key, value);
  };
  assert.equal(progress.startSequence(name, ids(), {trackActions:true}).ok, false);
  assert.equal(isDone(store(), first), true, 'the successful concurrent start stays authoritative');
  const key = [...values.keys()].find(key => key.includes(':seq-evidence:'));
  original(key,'{}');
  const snapshot = store().snapshot();
  assert.ok(tracksSequenceActions(snapshot, active(snapshot)));
  assert.equal(isDone(store(), first), false, 'a damaged matching companion never becomes a legacy run');
});

test('QA R12: prior unmarked sequence remains readable; full navigation requires local evidence', () => {
  const {progress, store} = fixture();
  assert.ok(progress.startSequence(name, ids()).ok);
  assert.ok(progress.importBackup(syntheticBackup(second, 'reviewed', time + 60_000)).ok);
  const snapshot = store().snapshot();
  assert.equal(tracksSequenceActions(snapshot, active(snapshot)), false);
  assert.equal(sequenceStepDone(snapshot, active(snapshot), second), true, 'unchanged historical legacy comparison');
  assert.equal(sequenceStepDone(snapshot, active(snapshot), second, {full:true}), false, 'no imported success in full mode');
  record(progress, second);
  assert.equal(isDone(store(), second), true);
});

test('QA R12: a verified restart remains successful if optional stale metadata cleanup fails', () => {
  const {progress, storage, store} = fixture();
  start(progress);
  record(progress,first);
  assert.equal(next(progress),second);
  const remove = storage.removeItem;
  storage.removeItem = key => {
    if (key.includes(':seq-evidence:')) throw Error('blocked test cleanup');
    remove(key);
  };
  start(progress);
  assert.equal(next(store()),first);
  assert.equal(isDone(store(),first),false);
});

test('QA R12: racing identical sequence identities cannot replace the winning baseline', () => {
  const {progress, storage, store, values} = fixture();
  const original = storage.setItem, randomness = Math.random;
  let interleaved = false;
  try {
    // Force the numeric order collision while preserving separate reservation
    // tokens. Both tabs read the same initial state at the same clock tick.
    Math.random = () => 0.25;
    storage.setItem = (key, value) => {
      if (!interleaved && key.includes(':seq-evidence:')) {
        interleaved = true;
        record(store(),first);
        start(store());
        assert.equal(isDone(store(),first),false,'winning tab saw a pre-existing local result');
      }
      original(key,value);
    };
    assert.equal(progress.startSequence(name,ids(),{trackActions:true}).ok,false);
    assert.equal([...values.keys()].filter(key=>key.includes(':seq-evidence:')).length,2);
    assert.equal(isDone(store(),first),false,'the loser cannot turn a pre-start result into a new answer');
    record(progress,first);
    assert.equal(isDone(store(),first),true,'a genuine new answer still counts');
    const one = [...values.keys()].find(key=>key.includes(':seq-evidence:'));
    original(one,'{}');
    assert.equal(isDone(store(),first),false,'a malformed matching reservation fails closed');
    start(progress);
    assert.equal([...values.keys()].filter(key=>key.includes(':seq-evidence:')).length,1);
  } finally {
    Math.random = randomness;
    storage.setItem = original;
  }
});
