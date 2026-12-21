import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clearExamAttempts, createExamAttempts, examStateIsBlocked, examStateKey} from '../modules/study/exam-attempts.js';
import {canUseNetwork, completedExam} from '../modules/study/exam-network-policy.js';

const fingerprint = 'f'.repeat(64);
const currentSet = 'pruefungstraining-gesamt';
const completedSet = 'pruefungstraining-gruppe-1';
const brokenSet = 'pruefungstraining-gruppe-2';
const coordinate = async operation => operation();

const attempt = (setId = currentSet) => ({
  id: setId + '-attempt', setId, fingerprint, status: 'active', revision: 7,
  entries: ['choice', 'writing'], index: 1, answers: {choice: 0, writing: ['Testentwurf']},
});
const review = (setId = completedSet) => {
  const {answers, ...base} = attempt(setId);
  return {...base, status: 'completed', results: {choice: 'correct', writing: 'reviewed'}};
};

function fixture(start) {
  let value = start;
  const storage = {
    getItem(key) { assert.equal(key, examStateKey); return value; },
    setItem(key, next) { assert.equal(key, examStateKey); value = next; },
    removeItem(key) { assert.equal(key, examStateKey); value = null; },
  };
  const state = (current, completed = {}) => ({schemaVersion: 1, current, completed});
  const fill = (current, completed) => storage.setItem(examStateKey, JSON.stringify(state(current, completed)));
  return {storage, fill};
}

test('confirmed repair keeps the active draft and valid reviews, strips damaged data and invalidates stale actions', async () => {
  const {storage, fill} = fixture();
  const old = attempt(), validReview = review();
  const store = createExamAttempts({storage,coordinate});
  fill(old, {[completedSet]: validReview, [brokenSet]: {...review(brokenSet), results: {choice: 'invalid'}}});
  const damaged = store.snapshot();
  assert.equal(damaged.reason, 'damaged');
  assert.ok(!canUseNetwork({storage}));
  assert.equal(completedExam(completedSet, storage), null);
  assert.ok((await store.recover(damaged)).ok);
  const repaired = store.snapshot();
  assert.ok(repaired.ok);
  assert.deepEqual(repaired.current, {...old, revision: old.revision + 1});
  assert.deepEqual(repaired.completed, {[completedSet]: validReview});
  assert.ok(!canUseNetwork({storage}));
  assert.equal((await store.answer(old, 'writing', ['Veralteter Entwurf'])).reason, 'changed');
  assert.ok((await store.pause(repaired.current)).ok);
  assert.ok((await store.resume(store.snapshot().current)).ok);
  assert.ok((await store.finish(store.snapshot().current, () => validReview.results)).ok);
  assert.ok(!storage.getItem(examStateKey).includes('Testentwurf'));
  assert.ok(canUseNetwork({storage}));
  assert.deepEqual(completedExam(completedSet, storage), validReview);
});

test('a paused attempt keeps readable answers; a completed summary drops accidentally stored private input', async () => {
  const {storage, fill} = fixture();
  const current = {...attempt(), status: 'paused', answers: {choice: 0, writing: [''], foreign: 'No'}};
  const completed = {...review(), answers: {writing: ['Private Eingabe']}, rawNote: 'Private Notiz'};
  fill(current, {[completedSet]: completed});
  const store = createExamAttempts({storage,coordinate});
  assert.ok((await store.recover(store.snapshot())).ok);
  const state = store.snapshot();
  assert.equal(state.current.status, 'paused');
  assert.deepEqual(state.current.answers, {choice: 0});
  assert.deepEqual(state.completed, {[completedSet]: review()});
  assert.doesNotMatch(storage.getItem(examStateKey), /Private|foreign|writing":\[""\]/);
  assert.ok((await store.resume(state.current)).ok);
  assert.equal(store.snapshot().current.index, 1);
  assert.ok((await store.answer(store.snapshot().current, 'writing', ['Neu'])).ok);
});

test('unrecoverable drafts do not erase valid reviews and explicit reset remains separate', async () => {
  const {storage, fill} = fixture();
  fill({...attempt(), entries: ['same', 'same']}, {[completedSet]: review()});
  const store = createExamAttempts({storage,coordinate});
  assert.ok((await store.recover(store.snapshot())).ok);
  assert.equal(store.snapshot().current, null);
  assert.deepEqual(completedExam(completedSet, storage), review());
  assert.ok((await clearExamAttempts({storage,coordinate})).ok);
  assert.equal(storage.getItem(examStateKey), null);
});

test('confirmation only repairs the exact damaged value seen in its own tab, even across the lock wait', async () => {
  const {storage, fill} = fixture();
  fill(attempt(), {[brokenSet]: 'invalid'});
  let unlock;
  const waitForLock = operation => new Promise(resolve => {unlock = () => resolve(operation());});
  const first = createExamAttempts({storage, coordinate:waitForLock}), second = createExamAttempts({storage,coordinate});
  const firstSnapshot = first.snapshot();
  assert.equal((await second.recover(firstSnapshot)).reason, 'changed');
  const pending = first.recover(firstSnapshot);
  fill(attempt(), {[brokenSet]: 'another-damage-with-same-visible-attempt-revision'});
  const fromOtherTab = storage.getItem(examStateKey);
  unlock();
  assert.deepEqual(await pending, {ok: false, reason: 'changed'});
  assert.equal(storage.getItem(examStateKey), fromOtherTab);
  assert.ok((await second.recover(second.snapshot())).ok);
  const repaired = storage.getItem(examStateKey);
  const olderConfirmation = first.recover(firstSnapshot);
  unlock();
  assert.equal((await olderConfirmation).reason, 'changed');
  assert.equal(storage.getItem(examStateKey), repaired);
});

test('future schema is kept byte-for-byte; failed repairs never report success', async () => {
  const future = JSON.stringify({schemaVersion: 2, current: attempt(), completed: {}, extra: true});
  const {storage} = fixture(future);
  const store = createExamAttempts({storage,coordinate});
  const snapshot = store.snapshot();
  assert.equal(snapshot.reason, 'unsupported');
  assert.ok(examStateIsBlocked(snapshot));
  assert.ok(!canUseNetwork({storage}));
  assert.equal((await store.recover(snapshot)).reason, 'changed');
  assert.equal(storage.getItem(examStateKey), future);
  storage.setItem(examStateKey, '{invalid');
  const unavailable = createExamAttempts({storage: {...storage, setItem: () => {throw Error('quota');}},coordinate});
  assert.equal((await unavailable.recover(unavailable.snapshot())).reason, 'unavailable');
  assert.equal(storage.getItem(examStateKey), '{invalid');
});
