import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clearExamAttempts, createExamAttempts, examStateKey} from '../modules/study/exam-attempts.js';
import {examStorageCoordinator} from '../modules/study/exam-storage-coordination.js';

function nativeTransactionModel() {
  const waiting = [];
  let exclusive = false;
  let database, store;
  const drain = () => {
    if (exclusive || !waiting.length) return;
    exclusive = true;
    const request = waiting.shift();
    queueMicrotask(() => {
      request.onsuccess();
      exclusive = false;
      drain();
    });
  };
  return {
    get exclusive() { return exclusive; },
    open(name, version) {
      if (database === undefined) database = name;
      assert.equal(name, database);
      assert.equal(version, 1);
      const request = {result: {
        close() {},
        transaction(storage, mode) {
          if (store === undefined) store = storage;
          assert.equal(storage, store);
          assert.equal(mode, 'readwrite');
          return {objectStore(name) {
            assert.equal(name, store);
            return {get(key) {
              assert.equal(key, 'exclusive');
              const latch = {};
              waiting.push(latch);
              drain();
              return latch;
            }};
          }};
        },
      }};
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
}

const setId = 'pruefungstraining-gesamt';
const entries = ['test'];
const fingerprint = '4'.repeat(64);

test('independent exam tabs share the same readwrite transaction arbiter for all writes', async () => {
  const indexedDB = nativeTransactionModel();
  let raw = null;
  const storage = {
    getItem: () => raw,
    setItem(key,value) {
      assert.ok(indexedDB.exclusive);
      assert.equal(key,examStateKey);
      raw = value;
    },
    removeItem(key) {
      assert.ok(indexedDB.exclusive);
      assert.equal(key,examStateKey);
      raw = null;
    },
  };
  const a = createExamAttempts({storage, coordinate:examStorageCoordinator(indexedDB)});
  const b = createExamAttempts({storage, coordinate:examStorageCoordinator(indexedDB)});
  const clear = () => clearExamAttempts({storage, coordinate:examStorageCoordinator(indexedDB)});
  assert.deepEqual(await Promise.all([a.start(setId,entries,fingerprint),b.start(setId,entries,fingerprint)]),
    [{ok:true},{ok:false,reason:'changed'}]);
  const same = a.snapshot().current;
  assert.deepEqual(await Promise.all([a.answer(same,'test',0),b.pause(same)]),
    [{ok:true},{ok:false,reason:'changed'}]);
  assert.equal(b.snapshot().current.answers.test,0);
  const fresh = b.snapshot().current;
  assert.deepEqual(await Promise.all([clear(),b.pause(fresh)]),
    [{ok:true},{ok:false,reason:'changed'}]);
  assert.equal(b.snapshot().current,null);
});

test('unavailable coordination does not attempt any storage write, repair or reset', async () => {
  const gated = examStorageCoordinator({open() {
    const request = {};
    queueMicrotask(() => request.onblocked());
    return request;
  }});
  let raw = null, writes = 0;
  const storage = {getItem: () => raw, setItem: () => writes++, removeItem: () => writes++};
  const store = createExamAttempts({storage, coordinate:gated});
  const failure = {ok:false,reason:'coordination'};
  assert.deepEqual(await store.start(setId,entries,fingerprint),failure);
  raw = '{broken';
  assert.deepEqual(await store.recover(store.snapshot()),failure);
  assert.deepEqual(await clearExamAttempts({storage,coordinate:gated}),failure);
  assert.equal(writes,0);
  assert.equal(raw,'{broken');
});
