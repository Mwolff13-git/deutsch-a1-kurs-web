import {idOK} from './model.js?v=skills-site3';
import {skillPaths} from './skill-tree-data.js?v=netz11';
import {pilotSteps} from './rail-pilot-data.js?v=skills-site3';
import {sequenceResultRules} from './learning-sequence-result-rules.js';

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
const evidencePrefix = 'seq-evidence:';
const finishedPrefix = 'seq-finished:';
// Shared by the source modules and their cache-busted imports without
// adding metadata to the exported or persisted learner record.
const sequenceEvidence = Symbol.for('a1-kurs-lernstand-v2:sequence-evidence');
const sidecarKey = ({sequence, order}) =>
  evidencePrefix + sequence.skillId + ':' + order + ':' + sequence.startedAt;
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

function readBaseline(value, taskIds) {
  if (!hasFields(value, ['taskIds', 'baseline', 'reservation']) || !validToken(value.reservation) ||
      !Array.isArray(value.taskIds) || value.taskIds.length !== taskIds.length ||
      value.taskIds.some((id, index) => id !== taskIds[index]) ||
      !Array.isArray(value.baseline) || value.baseline.length !== taskIds.length ||
      value.baseline.some(tokens => !Array.isArray(tokens) || !tokens.every(validToken))) return null;
  return value.baseline;
}

// Ephemeral exact run identity for a rendered sequence action. Never put
// this in a URL or the exported learner record.
export const sequenceRunIdentity = (snapshot, sequence) =>
  snapshot?.[sequenceEvidence]?.identities.get(sequence) ?? null;

export const tracksSequenceActions = (snapshot, sequence) =>
  snapshot?.[sequenceEvidence]?.tracked.has(sequence) ?? false;

export function hasNewSequenceAction(snapshot, sequence, id) {
  return snapshot?.[sequenceEvidence]?.tracked.get(sequence)?.has(canonicalTaskId(id)) ?? false;
}

export function hasLocalLearningAction(snapshot, id) {
  // Plain/synthetic snapshots and historical in-memory consumers have no
  // source metadata. Their intentionally legacy navigation remains usable.
  const evidence = snapshot?.[sequenceEvidence];
  return evidence ? evidence.local.has(canonicalTaskId(id)) : true;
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
    const sequenceRaw = new Map();
    const finished = [];
    const sidecars = new Map();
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
        if (legacySequence) sequences.set(legacySequence.skillId, {sequence: legacySequence, order: 0, legacyRaw:sequence});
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
        } else if (suffix.startsWith(evidencePrefix)) {
          const [skillId, order, startedAt, reservation, ...extra] = suffix.slice(evidencePrefix.length).split(':');
          if (isId(skillId) && /^\d+$/.test(order ?? '') &&
              Number.isSafeInteger(Number(order)) && Number(order) > 0 &&
              /^\d+$/.test(startedAt ?? '') && Number.isSafeInteger(Number(startedAt))) {
            sidecars.set(suffix, {skillId, order: Number(order), raw,
              identity: evidencePrefix + skillId + ':' + order + ':' + startedAt,
              reservation, validSuffix: !extra.length && (reservation === undefined || validToken(reservation))});
          }
        } else if (suffix.startsWith(finishedPrefix)) {
          const marker=parse(raw);
          if(hasFields(marker,['skillId','primary','companions'])&&isId(marker.skillId)&&
             typeof marker.primary==='string'&&Array.isArray(marker.companions)&&
             marker.companions.every(key=>typeof key==='string'&&key.startsWith(evidencePrefix)))
            finished.push(marker);
          else warnings.add('damaged');
        } else if (suffix.startsWith('sequence:')) {
          const id = suffix.slice('sequence:'.length);
          sequenceRaw.set(id,raw);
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
      const identities=new Map();
      const candidates=ordered.filter(saved=>{
        const id=saved.sequence.skillId,primary=sequenceRaw.get(id)??saved.legacyRaw;
        const companions=[...sidecars].filter(([,row])=>row.identity===sidecarKey(saved)).map(([key])=>key).sort();
        // Retiring one run is append-only. A later primary or newly reserved
        // companion cannot be made invisible by a stale finish operation.
        if(finished.some(marker=>marker.skillId===id&&marker.primary===primary&&
            companions.every(key=>marker.companions.includes(key))))return false;
        identities.set(saved.sequence,JSON.stringify({generation,skillId:id,primary,companions}));
        return true;
      });
      const sequences = candidates.map(item => item.sequence);
      const prefix = namespace + generation + ':event:';
      const local = new Map([...winners].filter(([, winner]) => winner.priority === 3)
        .map(([id, winner]) => [id, winner.key.slice(prefix.length)]));
      const tracked = new Map();
      for (const saved of candidates) {
        const companions = [...sidecars.values()].filter(row => row.identity === sidecarKey(saved));
        if (!companions.length) continue;
        const taskIds = saved.sequence.taskIds.map(canonicalTaskId);
        const baselines = companions.map(companion => {
          const value = parse(companion.raw);
          return companion.validSuffix &&
            (companion.reservation === undefined || value?.reservation === companion.reservation)
            ? readBaseline(value, taskIds) : null;
        });
        // Even two simultaneous starts with the same legacy identity have
        // separate immutable reservations. Use the union of their baselines
        // (conservative on a collision); neither can restore prior credit.
        // Malformed matching evidence never becomes an untracked start.
        tracked.set(saved.sequence, new Set(baselines.every(Boolean) ? taskIds.filter((id, i) =>
          local.has(id) && baselines.every(baseline => !baseline[i].includes(local.get(id)))) : []));
      }
      const view = {
        records, lastPracticed, sequences, activeSequence: sequences[0] ?? null, preferredSkill, entrySuggestion,
        warnings: [...warnings],
      };
      Object.defineProperty(view, sequenceEvidence, {value: {local, tracked, identities}});
      return {generation, winners, events, legacy, sidecars, sequenceRaw, sequenceOrder: ordered[0]?.order ?? 0, view};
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

  function startSequence(skillId, taskIds, {trackActions = false, preserveActive = false, restartCompleted = null} = {}) {
    const at = now();
    const sequence = readSequence({skillId, taskIds, startedAt: at}, at);
    if (!sequence) return {ok: false, reason: 'input'};
    const state = read();
    if(state.view.warnings.includes('storage'))return {ok:false,reason:'storage'};
    const matchesSaved = saved => saved?.skillId===skillId && saved.taskIds.length===taskIds.length &&
      saved.taskIds.every((id,i)=>canonicalTaskId(id)===canonicalTaskId(taskIds[i]));
    const existing=state.view.sequences.find(matchesSaved);
    // An explicit replay may replace a completed run, never an unfinished
    // peer run. The caller supplies the canonical completion predicate and
    // we verify the same primary record again before the write.
    const replay=!!(preserveActive&&existing&&typeof restartCompleted==='function'&&restartCompleted(state.view,existing));
    const expectedPrimary=state.sequenceRaw.get(skillId)??null;
    if(preserveActive&&existing&&!replay)return {ok:true,resumed:true};
    function replayStillAllowed(){
      const fresh=read(), active=fresh.view.sequences.find(matchesSaved);
      if(fresh.view.warnings.includes('storage'))return {ok:false,reason:'storage'};
      if((fresh.sequenceRaw.get(skillId)??null)!==expectedPrimary||!active)
        return {ok:false,reason:'changed'};
      return restartCompleted(fresh.view,active)?null:{ok:true,resumed:true};
    }
    const maxOrder = [...state.sidecars.values()].reduce((order, row) => Math.max(order, row.order), state.sequenceOrder);
    // Leave distinct room for independent starts racing from the same stored
    // view, while preserving the legacy reader's ascending integer ordering.
    const order = maxOrder + (trackActions ? 2 + Math.floor(Math.random() * 0x1000000) : 1);
    if (!Number.isSafeInteger(order)) return {ok: false, reason: 'storage'};
    const primary = 'sequence:' + skillId;
    if (!trackActions) {
      if(replay){const outcome=replayStillAllowed();if(outcome)return outcome;}
      else if(preserveActive&&read().view.sequences.some(matchesSaved))return {ok:true,resumed:true};
      return write(state, primary, JSON.stringify({sequence, order}));
    }
    const reservation = token();
    const key = sidecarKey({sequence, order}) + ':' + reservation;
    const scope = namespace + state.generation + ':';
    const prefix = scope + 'event:';
    const canonicalIds = taskIds.map(canonicalTaskId);
    const localBefore = new Map(canonicalIds.map(id => [id, []]));
    // Capture even pre-existing local losers. A staged import can be rolled
    // back, making an old local result visible again without any new action.
    for (const evidence of state.events.values()) {
      for (const item of evidence) {
        const id = item.record.taskId;
        if (item.priority === 3 && localBefore.has(id)) {
          localBefore.get(id).push(item.key.slice(prefix.length));
        }
      }
    }
    const payload = JSON.stringify({taskIds: canonicalIds,
      baseline: canonicalIds.map(id => localBefore.get(id)), reservation});
    const saved = JSON.stringify({sequence, order});
    try {
      const previous = storage.getItem(scope + primary);
      if(replay){
        if(previous!==expectedPrimary)return {ok:false,reason:'changed'};
        const outcome=replayStillAllowed();if(outcome)return outcome;
      }else if(preserveActive&&read().view.sequences.some(matchesSaved))
        return {ok:true,resumed:true};
      if (storage.getItem(scope + key) !== null) return {ok: false, reason: 'changed'};
      const reserved = write(state, key, payload);
      if (!reserved.ok) return reserved;
      if (storage.getItem(scope + key) !== payload || storage.getItem(scope + primary) !== previous) {
        if (storage.getItem(scope + key) === payload && storage.getItem(scope + primary) !== saved) {
          storage.removeItem(scope + key);
        }
        return {ok: false, reason: 'changed'};
      }
      if(replay){
        const outcome=replayStillAllowed();
        if(outcome){
          if(storage.getItem(scope + key)===payload&&storage.getItem(scope + primary)!==saved)
            storage.removeItem(scope+key);
          return outcome;
        }
      }
      const result = write(state, primary, saved);
      if (!result.ok) {
        if (storage.getItem(scope + key) === payload && storage.getItem(scope + primary) !== saved) {
          storage.removeItem(scope + key);
        }
        return result;
      }
      if (storage.getItem(scope + primary) !== saved || storage.getItem(scope + key) !== payload) {
        return {ok: false, reason: 'changed'};
      }
      // Do not clear evidence reserved by a newer concurrent start.
      try {
        for (const [staleKey, stale] of state.sidecars) {
          if (stale.skillId === skillId && stale.order < order && storage.getItem(scope + primary) === saved &&
              storage.getItem(scope + staleKey) === stale.raw) storage.removeItem(scope + staleKey);
        }
      } catch { /* The committed new run is valid even if old cleanup fails. */ }
      return result;
    } catch {
      return {ok: false, reason: 'storage'};
    }
  }

  function finishSequence(skillId, {expected} = {}) {
    if (skillId !== undefined && !isId(skillId)) return {ok: false, reason: 'input'};
    const state = read();
    if (state.view.warnings.includes('storage')) return {ok: false, reason: 'storage'};
    const id = skillId ?? state.view.activeSequence?.skillId;
    const active=state.view.sequences.find(sequence=>sequence.skillId===id);
    if (!active) return expected===undefined?{ok:true}:{ok:false,reason:'changed'};
    const identity=sequenceRunIdentity(state.view,active);
    if(!identity||expected!==undefined&&expected!==identity)return {ok:false,reason:'changed'};
    const {generation,skillId:markerId,primary,companions}=JSON.parse(identity);
    const scope=namespace+generation+':';
    const key=finishedPrefix+token();
    const raw=JSON.stringify({skillId:markerId,primary,companions});
    try{
      if(storage.getItem(scope+key)!==null)return {ok:false,reason:'changed'};
      const outcome=write(state,key,raw);
      if(!outcome.ok)return outcome;
      // Never overwrite a sequence primary or delete any reservation belonging
      // to a newly started run. The exact old primary + companion receipt is
      // sufficient even when localStorage interleaves two tabs' writes.
      if(storage.getItem(scope+key)!==raw)return {ok:false,reason:'changed'};
      for(const staleKey of expected===undefined?companions:[]){
        try{
          if(currentGeneration()===generation&&storage.getItem(scope+staleKey)===state.sidecars.get(staleKey)?.raw)
            storage.removeItem(scope+staleKey);
        }catch{}
      }
      const newest=read();
      if(newest.view.warnings.includes('storage'))return {ok:false,reason:'storage'};
      if(newest.view.sequences.some(sequence=>sequence.skillId===id))
        return {ok:false,reason:'changed'};
      return {ok:true};
    }catch{return {ok:false,reason:'storage'};}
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
    const newGeneration=token(),newScope=namespace+newGeneration+':';
    try { storage.setItem(generationKey,newGeneration); }
    catch { return {ok:false,reason:'storage'}; }
    let warning=false;
    // Once the generation changed, older scopes cannot become current again.
    // Never delete another tab's newly created scope if resets interleave.
    try{
      const retired=[];
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i);
        if(key!==generationKey&&key?.startsWith(namespace)&&!key.startsWith(newScope)) retired.push(key);
      }
      for(const key of [...retired,legacyNetwork,legacyStudy]){
        if(currentGeneration()!==newGeneration)return {ok:true,warnings:['cleanup']};
        try{storage.removeItem(key);}catch{warning=true;}
      }
      if(currentGeneration()!==newGeneration)warning=true;
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i);
        if(key===legacyNetwork||key===legacyStudy||key!==generationKey&&key?.startsWith(namespace)&&!key.startsWith(newScope))warning=true;
      }
    }catch{warning=true;}
    return warning?{ok:true,warnings:['cleanup']}:{ok:true};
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

export function recommendLearningNext({progress, candidates = [], branchNext = [], foundations = [], now = Date.now(),
    sequenceDone = null}) {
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
      const done = sequenceDone ? sequenceDone(progress, sequence, id) : tracksSequenceActions(progress, sequence)
        ? hasNewSequenceAction(progress, sequence, id) &&
          previous?.result === sequenceResultRules[canonicalTaskId(id)]
        : previous?.at != null && previous.at >= sequence.startedAt && previous.result !== 'attempted';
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
