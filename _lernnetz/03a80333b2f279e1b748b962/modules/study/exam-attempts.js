import {examStorageCoordinator} from './exam-storage-coordination.js';

export const examStateKey = 'de-a1.exam-attempts.v1';
const schemaVersion = 1;
const validId = /^[a-z0-9][a-z0-9._-]{0,127}$/;
const results = new Set(['correct', 'attempted', 'reviewed']);
const fingerprintPattern = /^[0-9a-f]{64}$/;

export async function examSetFingerprint(entries) {
  const raw = new TextEncoder().encode(JSON.stringify(entries));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', raw);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function isExamSet(setOrId) {
  const id = typeof setOrId === 'string' ? setOrId : setOrId?.id;
  return setOrId?.track === 'pruefung' || /^pruefungstraining(?:-|$)/.test(id ?? '');
}

function getStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

function validAnswer(answer) {
  return Number.isSafeInteger(answer) && answer >= 0
    || typeof answer === 'string' && answer.trim().length > 0 && answer.length <= 4000
    || Array.isArray(answer) && answer.length > 0 && answer.length <= 40
      && answer.every(value => typeof value === 'string' && value.trim().length > 0 && value.length <= 4000);
}

function validAttempt(attempt, status) {
  return record(attempt) && typeof attempt.id === 'string' && validId.test(attempt.id)
    && typeof attempt.setId === 'string' && validId.test(attempt.setId) && isExamSet(attempt.setId)
    && typeof attempt.fingerprint === 'string' && fingerprintPattern.test(attempt.fingerprint)
    && status.includes(attempt.status) && Number.isSafeInteger(attempt.revision) && attempt.revision >= 0
    && Array.isArray(attempt.entries) && attempt.entries.length > 0 && attempt.entries.length <= 200
    && new Set(attempt.entries).size === attempt.entries.length && attempt.entries.every(id => typeof id === 'string' && validId.test(id))
    && Number.isSafeInteger(attempt.index) && attempt.index >= 0 && attempt.index < attempt.entries.length;
}

const record = value => value && typeof value === 'object' && !Array.isArray(value);
const validAnswers = attempt => record(attempt.answers)
  && Object.entries(attempt.answers).every(([id, answer]) => attempt.entries.includes(id) && validAnswer(answer));
const validResults = (entries, summary) => record(summary) && Object.keys(summary).length === entries.length
  && entries.every(id => Object.hasOwn(summary, id) && results.has(summary[id]));

const emptyState = () => ({schemaVersion, current: null, completed: {}});
const failedState = reason => ({ok: false, reason, ...emptyState()});
const attemptFields = ({id, setId, fingerprint, revision, status, entries, index}) =>
  ({id, setId, fingerprint, revision, status, entries, index});
const nextAttemptId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
const nextRevision = attempt => attempt.revision < Number.MAX_SAFE_INTEGER
  ? {...attempt, revision: attempt.revision + 1} : {...attempt, id: nextAttemptId(), revision: 0};

function readExamStorage(storage) {
  let raw;
  try {
    raw = storage.getItem(examStateKey);
  } catch {
    return {state: failedState('unavailable')};
  }
  if (raw === null) return {raw, state: {ok: true, ...emptyState()}};
  try {
    const {current, completed, schemaVersion: version} = JSON.parse(raw);
    if (Number.isSafeInteger(version) && version > schemaVersion) {
      return {raw, state: failedState('unsupported')};
    }
    const hasCurrent = validAttempt(current, ['active', 'paused']);
    const allCompleted = record(completed) ? Object.entries(completed) : [];
    const usableCompleted = allCompleted.filter(([setId, attempt]) => validAttempt(attempt, ['completed'])
      && attempt.setId === setId && validResults(attempt.entries, attempt.results));
    if (version === schemaVersion && (current === null || (hasCurrent && validAnswers(current)))
        && record(completed) && usableCompleted.length === allCompleted.length
        && usableCompleted.every(([, attempt]) => !Object.hasOwn(attempt, 'answers'))) {
      return {raw, state: {ok: true, schemaVersion, current, completed}};
    }
    const recoverableCurrent = hasCurrent ? {
      ...attemptFields(current),
      answers: Object.fromEntries((record(current.answers) ? Object.entries(current.answers) : [])
        .filter(([id, answer]) => current.entries.includes(id) && validAnswer(answer))),
    } : null;
    return {
      raw,
      state: {...failedState('damaged'), current: recoverableCurrent},
      recovered: {
        schemaVersion,
        current: recoverableCurrent,
        completed: Object.fromEntries(usableCompleted.map(([id, attempt]) => [id, {
          ...attemptFields(attempt), results: attempt.results,
        }])),
      },
    };
  } catch {
    return {raw, state: failedState('damaged'), recovered: emptyState()};
  }
}

// A temporary read failure must not unlock a known attempt. Remember only
// the set id, never a second copy of answers. An ordinary first visit that
// cannot read storage is not evidence of an exam.
const lastActiveSet = new WeakMap();

function observeRead(storage, state) {
  if (state.reason === 'unavailable') {
    const lastActiveSetId = lastActiveSet.get(storage);
    return lastActiveSetId ? {...state, lastActiveSetId} : state;
  }
  if (state.current) lastActiveSet.set(storage, state.current.setId);
  else if (state.ok) lastActiveSet.delete(storage);
  return state;
}

export const readExamState = (storage = getStorage()) => observeRead(storage, readExamStorage(storage).state);

export const examStateIsBlocked = state => Boolean(state.current || state.reason === 'damaged' || state.reason === 'unsupported'
  || state.reason === 'unavailable' && state.lastActiveSetId);

export function watchExamState(listener) {
  globalThis.addEventListener('storage', event => {
    if (event.key === examStateKey || event.key === null) listener();
  });
  globalThis.addEventListener('focus', listener);
  globalThis.addEventListener('pageshow', listener);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) listener(); });
}

async function withExamLock(coordinate, operation) {
  try {
    return await coordinate(operation);
  } catch {
    return {ok: false, reason: 'unavailable'};
  }
}

export function clearExamAttempts({storage = getStorage(), coordinate = examStorageCoordinator()} = {}) {
  return withExamLock(coordinate, () => {
    storage.removeItem(examStateKey);
    lastActiveSet.delete(storage);
    return {ok: true};
  });
}

export function createExamAttempts({storage = getStorage(), coordinate = examStorageCoordinator()} = {}) {
  // Keep the exact observed storage value private. An old confirmation must not
  // repair (or delete) a different record written by another tab.
  const damagedSnapshots = new WeakMap();
  function snapshot() {
    const {raw, state} = readExamStorage(storage);
    if (state.reason === 'damaged') damagedSnapshots.set(state, raw);
    return observeRead(storage, state);
  }
  async function update(edit) {
    const write = () => {
      const state = snapshot();
      if (!state.ok) return {ok: false, reason: state.reason};
      const next = edit(state);
      if (!next) return {ok: false, reason: 'changed'};
      try {
        storage.setItem(examStateKey, JSON.stringify({schemaVersion, current: next.current, completed: next.completed}));
        observeRead(storage, {...next, ok: true});
      } catch {
        return {ok: false, reason: 'unavailable'};
      }
      return {ok: true};
    };
    return withExamLock(coordinate, write);
  }

  function change(expected, edit) {
    return update(state => {
      const current = state.current;
      if (!current || current.id !== expected?.id || current.revision !== expected?.revision) return null;
      return edit(state, nextRevision(current));
    });
  }

  return {
    snapshot,
    recover(expected) {
      if (!damagedSnapshots.has(expected)) return Promise.resolve({ok: false, reason: 'changed'});
      return withExamLock(coordinate, () => {
        const {raw, state, recovered} = readExamStorage(storage);
        if (state.reason === 'unavailable') return {ok: false, reason: 'unavailable'};
        if (state.reason !== 'damaged' || raw !== damagedSnapshots.get(expected)) return {ok: false, reason: 'changed'};
        // Invalidate stale answer/pause actions which predate this repair.
        if (recovered.current) recovered.current = nextRevision(recovered.current);
        storage.setItem(examStateKey, JSON.stringify(recovered));
        observeRead(storage, {...recovered, ok: true});
        return {ok: true};
      });
    },
    start(setId, entries, fingerprint) {
      const id = nextAttemptId();
      const current = {id, setId, entries, fingerprint, revision: 0, status: 'active', index: 0, answers: {}};
      if (!validAttempt(current, ['active'])) return Promise.resolve({ok: false, reason: 'invalid'});
      return update(state => state.current ? null : {...state, current});
    },
    answer(expected, entryId, answer) {
      return change(expected, (state, current) => {
        if (current.status !== 'active' || current.entries[current.index] !== entryId || !validAnswer(answer)) return null;
        return {...state, current: {...current, answers: {...current.answers, [entryId]: answer}}};
      });
    },
    go(expected, index) {
      return change(expected, (state, current) => current.status === 'active' && Number.isSafeInteger(index)
        && index >= 0 && index < current.entries.length ? {...state, current: {...current, index}} : null);
    },
    pause(expected) {
      return change(expected, (state, current) => current.status === 'active'
        ? {...state, current: {...current, status: 'paused'}} : null);
    },
    resume(expected) {
      return change(expected, (state, current) => current.status === 'paused'
        ? {...state, current: {...current, status: 'active'}} : null);
    },
    abort(expected) {
      return change(expected, state => ({...state, current: null}));
    },
    finish(expected, grade) {
      return change(expected, (state, current) => {
        if (current.status !== 'active' || !current.entries.every(id => Object.hasOwn(current.answers, id))) return null;
        const {answers} = current;
        const attempt=attemptFields(current);
        const summary = grade(answers);
        if (!validResults(attempt.entries, summary)) return null;
        const completed = {...attempt, results: summary, status: 'completed'};
        return {current: null, completed: {...Object.fromEntries(Object.entries(state.completed).map(([id,row])=>[id,{...attemptFields(row),results:row.results}])), [current.setId]: completed}};
      });
    },
  };
}
