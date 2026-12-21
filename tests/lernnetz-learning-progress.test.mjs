import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  canonicalTaskId, catalogueTaskId, createLearningProgress, learningResult, recommendLearningNext,
} from '../modules/study/learning-progress-v2.js';
import {courseProgressControls} from '../modules/study/learning-progress-backup-ui.js';
import {progressSnapshot, progressState} from '../modules/study/skill-network-progress.js';
import {recommendNext} from '../modules/study/skill-network-guidance.js';
import {createNetwork} from '../modules/study/skill-network-model.js';

const day = 86400000;
const start = Date.UTC(2026, 11, 21);
const graphKey = 'a1-kurs-lernnetz-status-v1';
const studyKey = 'deutsch-a1-web.study.v1';

function memory(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    get length() { return values.size; },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

test('first start, legacy stores, and real route aliases share one record per task', () => {
  const storage = memory();
  const store = createLearningProgress({storage, now: () => start});
  assert.equal(store.snapshot().records.size, 0);
  assert.equal(learningResult(store.snapshot(), 'grundlagen-name'), 'neu');
  const paired = catalogueTaskId('lernweg-tag-08', 'd08-redaktion-01-a');
  storage.setItem(graphKey, JSON.stringify({
    'organisation-passfrage': 'learned', 'grundlagen-volle-stunde': 'correct', 'zug-volle-stunde': 'reviewed',
  }));
  storage.setItem(studyKey, JSON.stringify({[paired]: 'attempted'}));
  assert.equal(canonicalTaskId('grundlagen-volle-stunde'), paired);
  assert.equal(canonicalTaskId('zug-volle-stunde'), paired);
  assert.equal(canonicalTaskId(JSON.stringify(paired.split('/'))), paired);
  assert.deepEqual(store.snapshot().records.get(paired), {
    taskId: paired, result: 'attempted', at: null, stage: null, dueAt: null,
  });
  assert.equal(learningResult(store.snapshot(), 'organisation-passfrage'), 'learned');
  assert.equal(store.record('zug-volle-stunde', 'correct').record.at, start);
  assert.equal(store.snapshot().records.size, 2);
  assert.equal(learningResult(store.snapshot(), paired), 'correct');
  assert.equal(progressState(progressSnapshot(storage), 'grundlagen-volle-stunde'), 'correct');
  assert.equal(progressState(progressSnapshot(storage), 'zug-volle-stunde'), 'correct');
  assert.equal(JSON.parse(storage.getItem(studyKey))[paired], 'attempted');
  assert.equal(canonicalTaskId('zug-nachricht-schreiben'), 'zug-nachricht-schreiben');
});

test('one, three and seven day stages advance on due success and restart after an incorrect answer', () => {
  let time = start;
  const store = createLearningProgress({storage: memory(), now: () => time});
  const answer = (result, stage, dueAt) => {
    const outcome = store.record('termin', result);
    assert.equal(outcome.ok, true);
    assert.deepEqual(outcome.record, {taskId: 'termin', result, at: time, stage, dueAt});
  };
  answer('correct', 0, start + day);
  time += day / 2;
  answer('correct', 0, start + day);
  time = start + day;
  answer('correct', 1, start + 4 * day);
  time = start + 4 * day;
  answer('correct', 2, start + 11 * day);
  time = start + 11 * day;
  answer('correct', 3, null);
  answer('attempted', 0, time + day);
  assert.equal(learningResult(store.snapshot(), 'termin'), 'attempted');
  assert.equal(store.record('schreiben', 'reviewed').record.stage, 0);
  assert.equal(learningResult(store.snapshot(), 'schreiben'), 'reviewed');
  assert.equal(store.record('wortkarte', 'learned').record.dueAt, null);
  assert.equal(store.snapshot().lastPracticed.taskId, 'schreiben');
  assert.equal(store.record('fehlendes-audio', 'audio-unavailable').ok, false);
  assert.equal(learningResult(store.snapshot(), 'fehlendes-audio'), 'neu');
});

test('interleaved writes by two tabs preserve both tasks and one result per alias', () => {
  const storage = memory();
  const first = createLearningProgress({storage, now: () => start});
  const second = createLearningProgress({storage, now: () => start});
  const set = storage.setItem;
  storage.setItem = (key, value) => {
    storage.setItem = set;
    assert.equal(second.record('fahrplan-lesen', 'reviewed').ok, true);
    set(key, value);
  };
  assert.equal(first.record('zug-ziffern', 'attempted').ok, true);
  assert.equal(second.record('grundlagen-ziffern', 'correct').ok, true);
  assert.equal(first.snapshot().records.size, 2);
  assert.equal(learningResult(first.snapshot(), 'zug-ziffern'), 'correct');
  assert.equal(learningResult(first.snapshot(), 'fahrplan-lesen'), 'reviewed');
});

test('backup previews validate metadata, merge newer results and keep concurrent writes', () => {
  const source = createLearningProgress({storage: memory(), now: () => start + day});
  source.record('termin', 'reviewed');
  source.record('praxis', 'correct');
  const backup = source.exportBackup();
  assert.equal(backup.ok, true);
  assert.equal(backup.filename, 'a1-kurs-lernstand-2026-12-22.json');
  const storage = memory();
  const target = createLearningProgress({storage, now: () => start + 2 * day});
  target.record('termin', 'attempted');
  assert.deepEqual(target.previewImport(backup.json), {ok: true, exportedAt: start + day, total: 2, changes: 1});
  assert.equal(learningResult(target.snapshot(), 'praxis'), 'neu');
  const invalid = JSON.parse(backup.json);
  invalid.records[0].answer = 'Vertrauliche Schülerantwort';
  assert.deepEqual(target.importBackup(JSON.stringify(invalid)), {ok: false, reason: 'backup'});
  delete invalid.records[0].answer;
  invalid.records[0].at = start + 500 * day;
  assert.equal(target.previewImport(JSON.stringify(invalid)).ok, false);
  const write = storage.setItem;
  storage.setItem = () => { throw Error('quota'); };
  assert.deepEqual(target.importBackup(backup.json), {ok: false, reason: 'storage'});
  assert.equal(learningResult(target.snapshot(), 'praxis'), 'neu');
  storage.setItem = write;
  assert.deepEqual(target.importBackup(backup.json), {ok: true, changes: 1});
  assert.equal(learningResult(target.snapshot(), 'praxis'), 'correct');
  assert.equal(learningResult(target.snapshot(), 'termin'), 'attempted');
  const legacy = JSON.stringify({format: 'a1-kurs-lernstand', version: 1, exportedAt: start,
    records: {'grundlagen-name': 'learned'}});
  assert.equal(target.importBackup(legacy).changes, 1);
  assert.equal(target.snapshot().records.get(canonicalTaskId('grundlagen-name')).at, null);
  assert.equal(target.importBackup(backup.json).changes, 0);
});

test('corruption is isolated and reset removes the course scope without touching Verben', () => {
  const storage = memory({[graphKey]: '{broken', [studyKey]: '{"satz/frage":"attempted"}',
    'a1-kurs:verben:a1-verben-v2': 'verb-state'});
  const store = createLearningProgress({storage, now: () => start});
  assert.deepEqual(store.snapshot().warnings, ['damaged']);
  assert.equal(learningResult(store.snapshot(), 'satz/frage'), 'attempted');
  assert.equal(store.record('telefon', 'correct').ok, true);
  assert.equal(store.chooseSkill('anrufen').ok, true);
  assert.deepEqual(store.reset(), {ok: true});
  assert.equal(store.snapshot().records.size, 0);
  assert.equal(store.snapshot().preferredSkill, null);
  assert.equal(storage.getItem(graphKey), null);
  assert.equal(storage.getItem(studyKey), null);
  assert.equal(storage.getItem('a1-kurs:verben:a1-verben-v2'), 'verb-state');
  assert.equal(store.record('telefon', 'correct').ok, true);
  assert.equal(store.snapshot().records.size, 1);
});

test('recommendations follow active sequence, due work, new context and starting points', () => {
  let time = start;
  const store = createLearningProgress({storage: memory(), now: () => time});
  const candidates = [
    {id: 'grundlagen-name', skillIds: ['vorstellen'], context: 'Name'},
    {id: 'profil', skillIds: ['vorstellen'], context: ['Profil', '简介'], reason: ['Schreib ein Profil.', '写一份简介。']},
    {id: 'fahrt', skillIds: ['mobil'], context: 'Zug'},
    {id: 'uhrzeit', skillIds: ['mobil'], context: 'Termin'},
  ];
  const next = () => recommendLearningNext({
    progress: store.snapshot(), candidates, branchNext: ['fahrt'], foundations: ['grundlagen-name'], now: time,
  });
  assert.equal(next().kind, 'branch');
  assert.equal(store.suggestEntry('uhrzeit').ok, true);
  assert.equal(next().kind, 'entry');
  assert.equal(store.chooseSkill('vorstellen').ok, true);
  assert.equal(next().kind, 'skill');
  store.record('grundlagen-name', 'correct');
  assert.equal(next().kind, 'context');
  assert.deepEqual(next().reason, candidates[1].reason);
  time += day;
  assert.equal(next().kind, 'due');
  assert.equal(store.startSequence('mobil', ['fahrt', 'uhrzeit']).ok, true);
  assert.equal(next().task.id, 'fahrt');
  store.record('fahrt', 'attempted');
  assert.equal(next().task.id, 'fahrt');
  store.record('fahrt', 'correct');
  assert.equal(next().task.id, 'uhrzeit');
  assert.equal(store.finishSequence().ok, true);
  assert.deepEqual(store.snapshot().warnings, []);
  assert.equal(next().kind, 'due');
});

test('legacy snapshots and old-tab storage events preserve undated tasks through overwrites', () => {
  const storage = memory({[graphKey]: '{"telefon":"correct"}'});
  const store = createLearningProgress({storage, now: () => start});
  assert.equal(learningResult(store.snapshot(), 'telefon'), 'correct');
  storage.setItem(graphKey, '{"abfahrt":"reviewed"}');
  assert.equal(learningResult(store.snapshot(), 'telefon'), 'correct');
  assert.equal(learningResult(store.snapshot(), 'abfahrt'), 'reviewed');
  storage.setItem(studyKey, '{"satz/frage":"attempted"}');
  store.observeLegacyChange({key: studyKey, oldValue: '{"satz/antwort":"correct"}', newValue: storage.getItem(studyKey)});
  assert.equal(store.snapshot().records.get('satz/antwort').at, null);
  assert.equal(store.reset().ok, true);
  storage.setItem(graphKey, '{"telefon":"correct"}');
  store.observeLegacyChange({key: graphKey, oldValue: null, newValue: storage.getItem(graphKey)});
  assert.equal(store.snapshot().records.size, 0);
  assert.equal(store.record('telefon', 'reviewed').ok, true);
  assert.equal(store.snapshot().records.get('telefon').at, start);
});

test('an attempt racing a reset cannot restore retired data or report success', () => {
  const storage = memory();
  const first = createLearningProgress({storage, now: () => start});
  const second = createLearningProgress({storage, now: () => start});
  assert.equal(first.record('alte-frage', 'correct').ok, true);
  const set = storage.setItem;
  storage.setItem = (key, value) => {
    storage.setItem = set;
    assert.equal(second.reset().ok, true);
    assert.equal(second.record('neue-frage', 'reviewed').ok, true);
    set(key, value);
  };
  assert.deepEqual(first.record('alter-tab', 'attempted'), {ok: false, reason: 'reset'});
  assert.deepEqual([...first.snapshot().records.keys()], ['neue-frage']);
  assert.equal(storage.length, 2);
});

test('compaction keeps current evidence and shrinks stale import batches', () => {
  const storage = memory();
  let time = start;
  const store = createLearningProgress({storage, now: () => time});
  const imported = createLearningProgress({storage: memory(), now: () => time});
  const tasks = ['telefon', 'abfahrt', 'name', 'termin'];
  for (const task of tasks) imported.record(task, 'correct');
  assert.equal(store.importBackup(imported.exportBackup().json).changes, 4);
  time += day;
  for (const task of tasks.slice(1)) store.record(task, 'reviewed');
  for (let index = 0; index < 40; index++) store.record('termin', 'reviewed');
  assert.equal(storage.length, tasks.length);
  assert.deepEqual([...store.snapshot().records.keys()].sort(), [...tasks].sort());
  assert.equal(store.snapshot().records.get('telefon').at, start);
  assert.equal(store.snapshot().records.get('termin').stage, 1);
});

test('starting and finishing one sequence preserves others and reads the legacy format', () => {
  const old = {skillId: 'alt', taskIds: ['fahrplan'], startedAt: start};
  const storage = memory({'a1-kurs-lernstand-v2:initial:sequence': JSON.stringify(old)});
  const store = createLearningProgress({storage, now: () => start});
  assert.deepEqual(store.snapshot().activeSequence, old);
  assert.equal(store.startSequence('zweite', ['praxis']).ok, true);
  assert.equal(store.startSequence('dritte', ['profil']).ok, true);
  assert.deepEqual(store.snapshot().sequences.map(seq => seq.skillId), ['dritte', 'zweite', 'alt']);
  assert.equal(store.finishSequence('zweite').ok, true);
  assert.equal(store.finishSequence().ok, true);
  assert.deepEqual(store.snapshot().activeSequence, old);
  assert.equal(store.finishSequence('alt').ok, true);
  assert.deepEqual(store.snapshot().sequences, []);
});

test('Weiterlernen opens real contextual, sequence and due course links', () => {
  const network = createNetwork();
  const content = name => JSON.parse(readFileSync(new URL('../inhalte/lernen/' + name, import.meta.url)));
  const catalogue = new Map(content('katalog.json').sets.map(set => [set.id, set]));
  const courseRows = content('lernnetz-suche.json');
  const storage = memory();
  let time = start;
  const store = createLearningProgress({storage, now: () => time});
  const next = options => recommendNext(network, store.snapshot(), {catalogue, courseRows, now: time, ...options});
  assert.equal(next().node.id, 'grundlagen-name');
  assert.equal(store.suggestEntry('zug-halb').ok, true);
  assert.equal(next().node.id, 'zug-halb');
  store.record('module-kennenlernen/kennenlernen-hear', 'correct');
  assert.equal(next().kind, 'context');
  assert.equal(next().node.href, './#lernweg/faehigkeiten/menschen/menschen-transfer-rueckruf');
  store.record('module-familie/familie-hear', 'attempted');
  assert.equal(next().kind, 'unsure');
  assert.match(next().node.href, /^\.\/#ueben\/module-familie\/familie-hear$/);
  time += day;
  assert.equal(next().kind, 'due');
  assert.equal(store.startSequence('sich-und-andere-vorstellen',
    ['grundlagen-name', 'grundlagen-profil-schreiben', 'module-familie/familie-write']).ok, true);
  store.record('grundlagen-name', 'learned');
  store.record('grundlagen-profil-schreiben', 'reviewed');
  assert.equal(next().kind, 'sequence');
  assert.equal(next().node.href, './?folge=sich-und-andere-vorstellen#ueben/module-familie/familie-write');
  assert.equal(store.reset().ok, true);
  store.record('pruefungstraining-gruppe-1/pruefungstraining-gruppe-1-schreiben', 'attempted');
  assert.equal(next().node.id, 'grundlagen-name');
});

test('backup controls require confirmation, refresh after a merge or reset and report write failure', async t => {
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.listeners = {}; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    setAttribute() {}
    focus() {}
    addEventListener(name, fn) { this.listeners[name] = fn; }
    click() { return this.listeners.click?.(); }
    get text() { return (this.textContent ?? '') + this.children.map(child => child.text ?? child).join(''); }
    find(tag, text) {
      if (this.tag === tag && this.text.startsWith(text)) return this;
      for (const child of this.children) {
        const match = child.find?.(tag, text);
        if (match) return match;
      }
      return null;
    }
  }
  const existingDocument = globalThis.document;
  globalThis.document = {createElement: tag => new Element(tag)};
  t.after(() => { globalThis.document = existingDocument; });

  const old = createLearningProgress({storage: memory(), now: () => start});
  old.record('abfahrt', 'correct');
  const backup = old.exportBackup();
  const storage = memory();
  const progress = createLearningProgress({storage, now: () => start + day});
  progress.record('termin', 'attempted');
  let refreshes = 0;
  const panel = courseProgressControls(progress, () => refreshes++);
  const input = panel.find('input', '');
  const importButton = panel.find('button', 'Lernstand importieren');
  const reset = panel.find('button', 'Lernstand zurücksetzen');
  const upload = async json => {
    importButton.click();
    input.files = [new Blob([json])];
    await input.listeners.change();
  };

  await upload('{ broken');
  assert.match(panel.text, /keine gültige Sicherung/);
  await upload(backup.json);
  assert.match(panel.text, /1 können übernommen werden/);
  assert.equal(learningResult(progress.snapshot(), 'abfahrt'), 'neu');
  panel.find('button', 'Abbrechen').click();
  assert.equal(learningResult(progress.snapshot(), 'abfahrt'), 'neu');
  await upload(backup.json);
  panel.find('button', 'Sicherung zusammenführen').click();
  assert.equal(learningResult(progress.snapshot(), 'abfahrt'), 'correct');
  assert.equal(learningResult(progress.snapshot(), 'termin'), 'attempted');
  assert.equal(refreshes, 1);
  reset.click();
  assert.equal(progress.snapshot().records.size, 2);
  panel.find('button', 'Kursteil zurücksetzen').click();
  assert.equal(progress.snapshot().records.size, 0);
  assert.equal(refreshes, 2);

  await upload(backup.json);
  storage.setItem = () => { throw Error('quota'); };
  panel.find('button', 'Sicherung zusammenführen').click();
  assert.match(panel.text, /konnte nicht importiert werden/);
  assert.equal(progress.snapshot().records.size, 0);
  assert.equal(refreshes, 2);
});
