import {idOK} from './model.js?v=skills-site3';
import {skillPaths} from './skill-tree-data.js?v=netz11';
import {pilotSteps} from './rail-pilot-data.js?v=skills-site3';

const schema = 2;
const namespace = 'a1-kurs-lernstand-v2:';
const generationKey = namespace + 'generation';
const legacyNetwork = 'a1-kurs-lernnetz-status-v1';
const legacyStudy = 'deutsch-a1-web.study.v1';
const legacyKeys = [legacyNetwork, legacyStudy];
const format = 'a1-kurs-lernstand';
const maxBackupBytes = 2 * 1024 * 1024;
const day = 24 * 60 * 60 * 1000;
const intervals = [1, 3, 7];
const futureTolerance = 5 * 60 * 1000;
const resultTypes = new Set(['correct', 'attempted', 'reviewed', 'learned']);
const success = new Set(['correct', 'reviewed']);
const forbiddenIds = new Set(['__proto__', 'prototype', 'constructor']);
const recordFields = ['taskId', 'result', 'at', 'stage', 'dueAt'];
const aliases = new Map([
  ...skillPaths.flatMap(path => path.steps).map(step => [step.id, step.source]),
  ...pilotSteps.map(step => ['zug-' + step.id, step.source]),
].filter(([, source]) => source));

export const isLearningProgressKey = key => key === null || legacyKeys.includes(key) || key?.startsWith(namespace);

const isId = value => typeof value === 'string' && idOK.test(value) && !forbiddenIds.has(value);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasFields = (value, fields) => object(value) && Object.keys(value).length === fields.length &&
  fields.every(field => Object.hasOwn(value, field));
const validTime = (time, upper) => Number.isSafeInteger(time) && time >= 0 && time <= upper;
const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byteLength = value => new TextEncoder().encode(value).length;

export function catalogueTaskId(setId, entryId) {
  return isId(setId) && isId(entryId) ? setId + '/' + entryId : null;
}

export function canonicalTaskId(id) {
  if (typeof id !== 'string' || id.length > 270) return null;
  if (id.startsWith('[')) {
    try {
      const pair = JSON.parse(id);
      return Array.isArray(pair) && pair.length === 2 ? catalogueTaskId(...pair) : null;
    } catch {
      return null;
    }
  }
  if (id.includes('/')) {
    const parts = id.split('/');
    return parts.length === 2 ? catalogueTaskId(...parts) : null;
  }
  if (!isId(id)) return null;
  const source = aliases.get(id);
  return source ? catalogueTaskId(...source) : id;
}

const historical = (taskId, result) => ({taskId, result, at: null, stage: null, dueAt: null});
function readRecord(value, upper) {
  if (!hasFields(value, recordFields)) return null;
  const {taskId, result, at, stage, dueAt} = value;
  const key = canonicalTaskId(taskId);
  if (!key || !resultTypes.has(result)) return null;
  if (at === null && stage === null && dueAt === null) return historical(key, result);
  if (!validTime(at, upper)) return null;
  if (result === 'learned') return stage === null && dueAt === null ? {...value, taskId: key} : null;
  if (!Number.isInteger(stage) || stage < 0 || stage > intervals.length) return null;
  if (result === 'attempted' && (stage !== 0 || dueAt !== at + day)) return null;
  if (stage === intervals.length ? dueAt !== null
    : !validTime(dueAt, at + intervals[stage] * day) || dueAt <= at) return null;
  return {...value, taskId: key};
}

function attempt(taskId, result, at, previous) {
  if (result === 'learned') return {...historical(taskId, result), at};
  let stage = 0;
  if (success.has(result) && success.has(previous?.result) && previous.stage !== null) {
    if (previous.dueAt === null || at < previous.dueAt) {
      return {...previous, result, at};
    }
    stage = previous.stage + 1;
  }
  return {taskId, result, at, stage, dueAt: stage < intervals.length ? at + intervals[stage] * day : null};
}

function localStorageIfAvailable() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

let fallbackSerial = 0;
function token() {
  return globalThis.crypto?.randomUUID?.() ??
    Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-' + (++fallbackSerial).toString(36);
}

const validToken = value => typeof value === 'string' && /^[a-z0-9-]{1,100}$/.test(value);
function parse(value) {
  try { return JSON.parse(value); } catch { return undefined; }
}

function readSequence(value, upper) {
  if (!hasFields(value, ['skillId', 'taskIds', 'startedAt']) || !isId(value.skillId) ||
      !Array.isArray(value.taskIds) || !value.taskIds.length || value.taskIds.length > 100 ||
      !validTime(value.startedAt, upper)) return null;
  const ids = value.taskIds.map(canonicalTaskId);
  return !ids.includes(null) && new Set(ids).size === ids.length ? value : null;
}

function compareEvidence(a, b) {
  return (a.record.at ?? -1) - (b.record.at ?? -1) || a.priority - b.priority ||
    a.order - b.order || compareText(a.source, b.source) || compareText(a.key, b.key);
}

function addEvidence(winners, record, priority, order = 0, key = '', source = key) {
  const current = winners.get(record.taskId);
  const candidate = {record, priority, order, key, source};
  if (!current || compareEvidence(candidate, current) > 0) winners.set(record.taskId, candidate);
  return candidate;
}

function legacyRecords(winners, contents, priority, warnings) {
  if (!object(contents)) { warnings.add('damaged'); return; }
  for (const [id, result] of Object.entries(contents)) {
    const key = canonicalTaskId(id);
    if (key && resultTypes.has(result)) addEvidence(winners, historical(key, result), priority, 0, id);
    else warnings.add('damaged');
  }
}

function readBackup(json, upper) {
  if (typeof json !== 'string' || json.length > maxBackupBytes || byteLength(json) > maxBackupBytes) return null;
  const data = parse(json.replace(/^\uFEFF/, ''));
  if (!hasFields(data, ['format', 'version', 'exportedAt', 'records']) || data.format !== format ||
      !validTime(data.exportedAt, upper)) return null;
  if (data.version === 1) {
    const records = new Map();
    const warnings = new Set();
    legacyRecords(records, data.records, 0, warnings);
    return warnings.size ? null : {...data, records: [...records.values()].map(item => item.record)};
  }
  if (data.version !== schema || !Array.isArray(data.records)) return null;
  const records = new Map();
  for (const value of data.records) {
    const entry = readRecord(value, data.exportedAt);
    if (!entry) return null;
    addEvidence(records, entry, 0);
  }
  return {...data, records: [...records.values()].map(item => item.record)};
}

export function createLearningProgress({storage = localStorageIfAvailable(), now = Date.now} = {}) {
  function currentGeneration() {
    const saved = storage.getItem(generationKey);
    return saved === null ? 'initial' : validToken(saved) ? saved : null;
  }

  function read() {
    const winners = new Map();
    const warnings = new Set();
    const upper = now() + futureTolerance;
    const sequences = new Map();
    const events = new Map();
    const legacy = [];
    let generation;
    let preferredSkill = null;
    let entrySuggestion = null;
    try {
      generation = currentGeneration();
      if (generation === null) warnings.add('damaged');
      const scope = namespace + generation + ':';
      if (generation === 'initial') {
        for (const [priority, key] of legacyKeys.entries()) {
          const raw = storage.getItem(key);
          if (raw === null) continue;
          const observed = new Map();
          legacyRecords(observed, parse(raw), priority, warnings);
          for (const {record} of observed.values()) {
            legacy.push({key: 'legacy:' + priority + ':' + record.taskId, result: record.result});
            addEvidence(winners, record, priority);
          }
        }
      }
      const selected = storage.getItem(scope + 'skill');
      if (isId(selected)) preferredSkill = selected;
      else if (selected !== null) warnings.add('damaged');
      const entry = storage.getItem(scope + 'entry');
      if (canonicalTaskId(entry)) entrySuggestion = entry;
      else if (entry !== null) warnings.add('damaged');
      const sequence = storage.getItem(scope + 'sequence');
      if (sequence !== null && sequence !== 'null') {
        const legacySequence = readSequence(parse(sequence), upper);
        if (legacySequence) sequences.set(legacySequence.skillId, {sequence: legacySequence, order: 0});
        else warnings.add('damaged');
      }
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (!key?.startsWith(scope)) continue;
        const suffix = key.slice(scope.length);
        const raw = storage.getItem(key);
        if (raw === null) continue;
        if (suffix.startsWith('event:')) {
          const event = parse(raw);
          let evidence;
          if (hasFields(event, ['order', 'record']) && Number.isSafeInteger(event.order) && event.order > 0) {
            const record = readRecord(event.record, upper);
            if (record?.at != null) evidence = [addEvidence(winners, record, 3, event.order, key)];
          } else {
            const compacted = hasFields(event, ['source', 'records']) && validToken(event.source);
            const batch = compacted ? event.records : event;
            const source = compacted ? scope + 'event:' + event.source : key;
            if (Array.isArray(batch)) {
              const records = batch.map(item => readRecord(item, upper));
              const valid = records.filter(Boolean);
              const candidates = valid.map(record => addEvidence(winners, record, 2, 0, key, source));
              if (valid.length === records.length) evidence = candidates;
            }
          }
          if (evidence) events.set(key, evidence);
          else warnings.add('damaged');
        } else if (suffix.startsWith('sequence:')) {
          const id = suffix.slice('sequence:'.length);
          if (raw === 'null') {
            sequences.delete(id);
            continue;
          }
          const saved = parse(raw);
          const value = hasFields(saved, ['sequence', 'order']) && readSequence(saved.sequence, upper);
          if (value?.skillId === id && Number.isSafeInteger(saved.order) && saved.order > 0) sequences.set(id, saved);
          else warnings.add('damaged');
        } else if (generation === 'initial' && suffix.startsWith('legacy:')) {
          const [, from, id] = suffix.split(':');
          const taskId = canonicalTaskId(id);
          if (taskId && ['0', '1'].includes(from) && resultTypes.has(raw)) {
            addEvidence(winners, historical(taskId, raw), Number(from), -1, key);
          } else warnings.add('damaged');
        }
      }
      const ordered = [...sequences.values()].sort((a, b) => b.order - a.order ||
        b.sequence.startedAt - a.sequence.startedAt || compareText(a.sequence.skillId, b.sequence.skillId));
      return finish(ordered);
    } catch {
      warnings.add('storage');
      return finish([]);
    }

    function finish(ordered) {
      const records = new Map([...winners].map(([id, winner]) => [id, winner.record]));
      const lastPracticed = [...records.values()].filter(record => record.at !== null && success.has(record.result))
        .sort((a, b) => b.at - a.at || compareText(a.taskId, b.taskId))[0] ?? null;
      const sequences = ordered.map(item => item.sequence);
      return {generation, winners, events, legacy, sequenceOrder: ordered[0]?.order ?? 0, view: {
        records, lastPracticed, sequences, activeSequence: sequences[0] ?? null, preferredSkill, entrySuggestion,
        warnings: [...warnings],
      }};
    }
  }

  function write(state, key, value) {
    if (!state.generation || state.view.warnings.includes('storage')) return {ok: false, reason: 'storage'};
    const fullKey = namespace + state.generation + ':' + key;
    try {
      if (currentGeneration() !== state.generation) return {ok: false, reason: 'reset'};
      storage.setItem(fullKey, value);
      if (currentGeneration() !== state.generation) {
        storage.removeItem(fullKey);
        return {ok: false, reason: 'reset'};
      }
      return {ok: true};
    } catch {
      return {ok: false, reason: 'storage'};
    }
  }

  function preserveLegacy(state, observed = state.legacy) {
    if (state.generation !== 'initial') return;
    const scope = namespace + 'initial:';
    for (const {key, result} of observed) {
      try {
        if (storage.getItem(scope + key) !== result) write(state, key, result);
      } catch { return; }
    }
  }

  function observeLegacyChange({key, oldValue, newValue}) {
    const priority = legacyKeys.indexOf(key);
    if (priority < 0) return;
    const state = read();
    if (state.generation !== 'initial') return;
    const observed = new Map();
    for (const raw of [oldValue, newValue]) {
      if (raw === null) continue;
      const batch = new Map();
      legacyRecords(batch, parse(raw), priority, new Set());
      for (const {record} of batch.values()) {
        observed.set(record.taskId, {key: 'legacy:' + priority + ':' + record.taskId, result: record.result});
      }
    }
    preserveLegacy(state, observed.values());
    preserveLegacy(state);
  }

  function compact(state) {
    const scope = namespace + state.generation + ':event:';
    for (const [key, evidence] of state.events) {
      const retained = evidence.filter(item => compareEvidence(state.winners.get(item.record.taskId), item) <= 0);
      if (retained.length && (retained.length * 2 > evidence.length || retained[0].priority !== 2)) continue;
      try {
        if (currentGeneration() !== state.generation) return;
        if (retained.length) {
          const replacement = {source: retained[0].source.slice(scope.length), records: retained.map(item => item.record)};
          if (!write(state, 'event:' + token(), JSON.stringify(replacement)).ok) continue;
        }
        // A competing compactor can only replace this evidence or remove it when stronger evidence exists.
        storage.removeItem(key);
      } catch { return; }
    }
  }

  function writeEvent(state, event, records, priority, order = 0) {
    const id = 'event:' + token();
    const key = namespace + state.generation + ':' + id;
    const json = JSON.stringify(event);
    let saved = write(state, id, json);
    if (!saved.ok && saved.reason === 'storage') {
      compact(state);
      saved = write(state, id, json);
    }
    if (saved.ok) {
      for (const record of records) addEvidence(state.winners, record, priority, order, key);
      compact(state);
      preserveLegacy(state);
    }
    return saved;
  }

  const snapshot = () => {
    const state = read();
    preserveLegacy(state);
    return state.view;
  };
  function record(id, result) {
    const taskId = canonicalTaskId(id);
    const at = now();
    if (!taskId || !resultTypes.has(result) || !validTime(at, Number.MAX_SAFE_INTEGER - 7 * day)) {
      return {ok: false, reason: 'input'};
    }
    const state = read();
    const old = state.winners.get(taskId);
    const value = attempt(taskId, result, Math.max(at, old?.record.at ?? 0), old?.record);
    const order = (old?.order ?? 0) + 1;
    const saved = writeEvent(state, {order, record: value}, [value], 3, order);
    return saved.ok ? {ok: true, record: value} : saved;
  }

  function chooseSkill(skillId) {
    return isId(skillId) ? write(read(), 'skill', skillId) : {ok: false, reason: 'input'};
  }

  function suggestEntry(taskId) {
    return canonicalTaskId(taskId) ? write(read(), 'entry', taskId) : {ok: false, reason: 'input'};
  }

  function startSequence(skillId, taskIds) {
    const at = now();
    const sequence = readSequence({skillId, taskIds, startedAt: at}, at);
    if (!sequence) return {ok: false, reason: 'input'};
    const state = read();
    const order = state.sequenceOrder + 1;
    return write(state, 'sequence:' + skillId, JSON.stringify({sequence, order}));
  }

  function finishSequence(skillId) {
    if (skillId !== undefined && !isId(skillId)) return {ok: false, reason: 'input'};
    const state = read();
    if (state.view.warnings.includes('storage')) return {ok: false, reason: 'storage'};
    const id = skillId ?? state.view.activeSequence?.skillId;
    if (!state.view.sequences.some(sequence => sequence.skillId === id)) return {ok: true};
    return write(state, 'sequence:' + id, 'null');
  }

  function exportBackup({include = () => true} = {}) {
    const view = read().view;
    if (view.warnings.includes('storage')) return {ok: false, reason: 'storage'};
    const records = [...view.records.values()].filter(include).sort((a, b) => compareText(a.taskId, b.taskId));
    const exportedAt = records.reduce((at, record) => Math.max(at, record.at ?? 0), now());
    const json = JSON.stringify({format, version: schema, exportedAt, records});
    if (byteLength(json) > maxBackupBytes) return {ok: false, reason: 'size'};
    return {ok: true, json, filename: 'a1-kurs-lernstand-' + new Date(exportedAt).toISOString().slice(0, 10) + '.json',
      warnings: view.warnings};
  }

  function checkImport(json, include = () => true) {
    const backup = readBackup(json, now() + futureTolerance);
    if (!backup) return {ok: false, reason: 'backup'};
    const state = read();
    if (state.view.warnings.includes('storage')) return {ok: false, reason: 'storage'};
    const incoming = backup.records.filter(record => {
      const current = state.view.records.get(record.taskId);
      return include(record) && (!current || (record.at ?? -1) > (current.at ?? -1));
    });
    return {ok: true, exportedAt: backup.exportedAt, total: backup.records.length, changes: incoming.length, incoming, state};
  }

  function previewImport(json) {
    const preview = checkImport(json);
    if (!preview.ok) return preview;
    return {ok: true, exportedAt: preview.exportedAt, total: preview.total, changes: preview.changes};
  }

  function importBackup(json) {
    const preview = checkImport(json);
    if (!preview.ok) return preview;
    if (preview.changes) {
      const saved = writeEvent(preview.state, preview.incoming, preview.incoming, 2);
      if (!saved.ok) return saved;
    }
    return {ok: true, changes: preview.changes};
  }

  // A course+verbs import may need to roll back as a unit. It appends one
  // ordinary import event, without compacting or migrating existing records.
  function stageBackup(json, include) {
    const preview = checkImport(json, include);
    if (!preview.ok) return preview;
    const {generation} = preview.state;
    if (!generation) return {ok: false, reason: 'storage'};
    if (preview.changes) {
      const id = 'event:' + token();
      const key = namespace + generation + ':' + id;
      if (storage.getItem(key) !== null) return {ok: false, reason: 'changed'};
      const saved = write(preview.state, id, JSON.stringify(preview.incoming));
      if (!saved.ok) return saved;
    }
    return {ok: true, total: preview.total, changes: preview.changes};
  }

  function reset() {
    const state = read();
    if (state.view.warnings.includes('storage')) return {ok: false, reason: 'storage'};
    try {
      storage.setItem(generationKey, token());
    } catch {
      return {ok: false, reason: 'storage'};
    }
    try {
      if (state.generation) {
        const oldPrefix = namespace + state.generation + ':';
        for (let index = storage.length - 1; index >= 0; index--) {
          const key = storage.key(index);
          if (key?.startsWith(oldPrefix)) storage.removeItem(key);
        }
      }
      storage.removeItem(legacyNetwork);
      storage.removeItem(legacyStudy);
      return {ok: true};
    } catch {
      return {ok: true, warnings: ['cleanup']};
    }
  }

  return {snapshot, record, chooseSkill, suggestEntry, startSequence, finishSequence, observeLegacyChange,
    exportBackup, previewImport, importBackup, stageBackup, reset};
}

export const learningResult = (snapshot, id) => snapshot?.records.get(canonicalTaskId(id))?.result ?? 'neu';

const reasons = {
  sequence: ['Setze deine Übungsfolge hier fort.', '从这里继续你的练习流程。'],
  due: ['Diese Aufgabe ist zur Wiederholung fällig.', '这道题到了复习时间。'],
  unsure: ['Versuche diese Aufgabe noch einmal.', '再试一次这道题。'],
  context: ['Wende dieselbe Fähigkeit in einer anderen Situation an.', '在不同的情境中运用同一项技能。'],
  skill: ['Beginne mit deiner gewählten Fähigkeit.', '开始练习你选择的技能。'],
  entry: ['Hier kannst du nach dem Einstiegstest beginnen.', '入门测试后可以从这里开始。'],
  branch: ['Hier geht es in deinem Lernbereich weiter.', '从这里继续当前学习领域。'],
  foundation: ['Beginne mit den Grundlagen.', '从基础内容开始。'],
};

export function recommendLearningNext({progress, candidates = [], branchNext = [], foundations = [], now = Date.now()}) {
  const byRoute = new Map(candidates.map(task => [task.id, task]));
  const byTask = new Map();
  for (const task of candidates) {
    const id = canonicalTaskId(task.id);
    if (id && !byTask.has(id)) byTask.set(id, task);
  }
  const find = id => byRoute.get(id) ?? byTask.get(canonicalTaskId(id));
  const get = id => progress?.records.get(canonicalTaskId(id));
  const suggest = (task, kind, reason = reasons[kind]) => ({task, kind, reason});
  const sequences = progress?.sequences ?? [progress?.activeSequence].filter(Boolean);
  for (const sequence of sequences) {
    for (const id of sequence.taskIds) {
      const task = find(id);
      const previous = get(id);
      const done = previous?.at != null && previous.at >= sequence.startedAt && previous.result !== 'attempted';
      if (task && !done) return {...suggest(task, 'sequence'), sequenceSkillId: sequence.skillId};
    }
  }
  const due = [...byTask].filter(([id]) => {
    const at = get(id)?.dueAt;
    return at !== null && at !== undefined && at <= now;
  }).sort(([a], [b]) => get(a).dueAt - get(b).dueAt)[0];
  if (due) return suggest(due[1], 'due');
  const unsure = [...byTask].find(([id]) => get(id)?.result === 'attempted');
  if (unsure) return suggest(unsure[1], 'unsure');

  const contexts = task => task?.contexts ?? new Map((task?.skillIds ?? []).map(id => [id, task]));
  const context = item => Array.isArray(item?.context) ? item.context[0] : item?.context;
  const last = find(progress?.lastPracticed?.taskId);
  const previousContexts = contexts(last);
  if (previousContexts.size) {
    for (const task of candidates) {
      if (get(task.id)) continue;
      for (const [skill, item] of contexts(task)) {
        const previousContext = context(previousContexts.get(skill));
        if (previousContext && context(item) && previousContext !== context(item)) {
          return suggest(task, 'context', item.reason);
        }
      }
    }
  }
  const preferred = progress?.preferredSkill && candidates.find(task =>
    contexts(task).has(progress.preferredSkill) && !get(task.id));
  if (preferred) return suggest(preferred, 'skill');
  const entry = find(progress?.entrySuggestion);
  if (entry && !get(entry.id)) return suggest(entry, 'entry');
  for (const [ids, kind] of [[branchNext, 'branch'], [foundations, 'foundation']]) {
    const task = ids.map(find).find(task => task && !get(task.id));
    if (task) return suggest(task, kind);
  }
  return null;
}
