import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createExamAnswerDraft} from '../modules/study/exam-answer-draft.js';
import {renderExamReview} from '../modules/study/exam-attempt-ui.js';
import {createExamAttempts, clearExamAttempts, examStateIsBlocked, readExamState} from '../modules/study/exam-attempts.js';
import {canUseNetwork} from '../modules/study/exam-network-policy.js';

const setId = 'pruefungstraining-modell-a';
const entries = ['a', 'b'];
const fingerprint = '1'.repeat(64);

function fixture() {
  let value = null, unavailable = false;
  const storage = {
    getItem() {
      if (unavailable) throw Error('test storage offline');
      return value;
    },
    setItem(_key, next) { value = next; },
    removeItem() { value = null; },
  };
  const coordinate = async action => action();
  return {
    storage, coordinate,
    store: createExamAttempts({storage, coordinate}),
    unavailable(next) { unavailable = next; },
  };
}

test('exam draft survives route re-render for the exact active question only; storage remains untouched', async () => {
  const {store} = fixture();
  assert.equal((await store.start(setId, entries, fingerprint)).ok, true);
  const draft = createExamAnswerDraft();
  const state = store.snapshot();
  draft.reconcile(state);
  const raw = ['  Started line\n', ''];
  draft.forQuestion(state.current, 'a').write(raw);
  raw[0] = 'changed outside the draft';
  draft.reconcile(store.snapshot()); // hash / Back off the exam page
  draft.reconcile(store.snapshot()); // linked or browser Forward back into the exam
  assert.deepEqual(draft.forQuestion(state.current, 'a').read(), {value: ['  Started line\n', '']});
  assert.equal(draft.forQuestion(state.current, 'b').read(), undefined);
  assert.equal(draft.forQuestion({...state.current, fingerprint: '2'.repeat(64)}, 'a').read(), undefined);
  assert.deepEqual(store.snapshot().current.answers, {});
  draft.forQuestion(state.current, 'a').discard();
  assert.equal(draft.forQuestion(state.current, 'a').read(), undefined);
});

test('saving, pausing, submitting, resetting or leaving the document cannot revive an older draft', async () => {
  const {store, storage, coordinate} = fixture();
  const draft = createExamAnswerDraft();
  await store.start(setId, entries, fingerprint);
  let state = store.snapshot();
  draft.reconcile(state);
  draft.forQuestion(state.current, 'a').write(0);
  assert.equal((await store.answer(state.current, 'a', 0)).ok, true);
  state = store.snapshot();
  draft.reconcile(state);
  assert.equal(draft.forQuestion(state.current, 'a').read(), undefined);
  assert.equal(state.current.answers.a, 0);
  draft.forQuestion(state.current, 'a').write(1);
  assert.equal((await store.pause(state.current)).ok, true);
  state = store.snapshot();
  draft.reconcile(state);
  assert.equal((await store.resume(state.current)).ok, true);
  state = store.snapshot();
  draft.reconcile(state);
  assert.equal(draft.forQuestion(state.current, 'a').read(), undefined);
  assert.equal((await store.go(state.current, 1)).ok, true);
  state = store.snapshot();
  draft.reconcile(state);
  assert.equal((await store.answer(state.current, 'b', 1)).ok, true);
  state = store.snapshot();
  draft.reconcile(state);
  draft.forQuestion(state.current, 'b').write(0);
  assert.equal((await store.finish(state.current, answers => {
    assert.deepEqual(answers, {a: 0, b: 1});
    return {a: 'correct', b: 'correct'};
  })).ok, true);
  draft.reconcile(store.snapshot());
  assert.equal(draft.forQuestion(state.current, 'b').read(), undefined);
  assert.equal(Object.hasOwn(store.snapshot().completed[setId], 'answers'), false);
  assert.equal((await store.start(setId, entries, fingerprint)).ok, true);
  state = store.snapshot();
  draft.reconcile(state);
  draft.forQuestion(state.current, 'a').write(1);
  draft.clear(); // pagehide
  draft.reconcile(store.snapshot());
  assert.equal(draft.forQuestion(state.current, 'a').read(), undefined);
  draft.forQuestion(state.current, 'a').write(1);
  assert.equal((await clearExamAttempts({storage, coordinate})).ok, true);
  draft.reconcile(store.snapshot());
  assert.equal(draft.forQuestion(state.current, 'a').read(), undefined);
});

test('a temporary storage read failure keeps only already-observed exams blocked until confirmation', async () => {
  const {store, storage, unavailable} = fixture();
  const draft = createExamAnswerDraft();
  unavailable(true);
  assert.equal(examStateIsBlocked(store.snapshot()), false);
  assert.equal(canUseNetwork({storage, href: 'https://example.test/#lernweg'}), true);
  unavailable(false);
  await store.start(setId, entries, fingerprint);
  const state = store.snapshot();
  draft.reconcile(state);
  draft.forQuestion(state.current, 'a').write(1);
  unavailable(true);
  const failed = readExamState(storage);
  assert.equal(failed.reason, 'unavailable');
  assert.equal(failed.lastActiveSetId, setId);
  assert.equal(failed.current, null); // no copy of active answers or exam data
  assert.equal(examStateIsBlocked(failed), true);
  assert.equal(canUseNetwork({storage, href: 'https://example.test/#lernweg'}), false);
  assert.equal(examStateIsBlocked(fixture().store.snapshot()), false);
  draft.reconcile(store.snapshot());
  assert.equal(draft.forQuestion(state.current, 'a').read(), undefined);
  unavailable(false);
  draft.reconcile(store.snapshot());
  assert.deepEqual(draft.forQuestion(state.current, 'a').read(), {value: 1});
  await store.abort(state.current);
  unavailable(true);
  assert.equal(examStateIsBlocked(store.snapshot()), false);
  assert.equal(canUseNetwork({storage, href: 'https://example.test/#lernweg'}), true);
});

test('unknown review links never render another question or its solution', t => {
  class Element extends EventTarget {
    constructor(tag) { super(); this.tagName = tag; this.dataset = {}; this.children = []; }
    append(...elements) { this.children.push(...elements); }
    replaceChildren(...elements) { this.children = elements; }
    setAttribute() {}
  }
  const previous = globalThis.document;
  globalThis.document = {createElement: tag => new Element(tag)};
  t.after(() => { globalThis.document = previous; });
  const page = new Element('main');
  const model = {
    set: {id: setId, title: 'Modell A', zh: '模拟考试A'},
    entries: [{id: 'a', prompt: 'PRÜFUNGSTEST', options: [{text: 'LÖSUNGSTEXT'}], correct: [0]}],
    fingerprint,
    attempt: {fingerprint, entries: ['a'], results: {a: 'correct'}},
    mediaFig: () => null,
    move: false,
  };
  const contents = element => typeof element === 'string' ? element
    : (element.textContent ?? '') + element.children.map(contents).join('');
  renderExamReview(page, {...model, key: 'does-not-exist'});
  assert.match(contents(page), /gehört nicht zu dieser Nachbereitung/);
  assert.doesNotMatch(contents(page), /PRÜFUNGSTEST|LÖSUNGSTEXT/);
  renderExamReview(page, {...model, key: ''});
  assert.match(contents(page), /PRÜFUNGSTEST.*LÖSUNGSTEXT/);
});
