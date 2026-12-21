import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {test} from 'node:test';

const root = await fs.access(new URL('../inhalte/lernen/', import.meta.url))
  .then(() => new URL('../', import.meta.url), () => new URL('../', import.meta.url));
const read = async path => JSON.parse(await fs.readFile(new URL(path, root), 'utf8'));
const {assessForm, validateCatalogue, validateSet} = await import(new URL('modules/study/model.js', root));
const {directEntryHref} = await import(new URL('modules/study/skill-network-catalog-model.js', root));

const catalogue = validateCatalogue(await read('inhalte/lernen/katalog.json'));
const set = catalogue.find(item => item.id === 'lernnetz-transfer');
const tasks = validateSet(await read('inhalte/lernen/sets/' + set.file), set);

test('all original transfer scenarios use accessible bilingual self-checks', () => {
  assert.deepEqual(tasks.map(task => task.id), [
    'transfer-termin-fahrrad',
    'transfer-bestellen-baeckerei',
    'transfer-stoerung-klingel',
    'transfer-gleis-nachricht',
    'transfer-gleis-nachricht-hoeren',
    'transfer-buchstabieren-kurs',
    'transfer-mitbringen-vereinsraum',
  ]);
  for (const task of tasks) {
    assert.equal(directEntryHref(set, task), './#ueben/lernnetz-transfer/' + task.id);
    assert.equal(task.type, 'self');
    assert.ok(task.titleZh && task.zh && task.passageZh && task.solution && task.solutionZh);
    assert.ok(task.criteria.length && task.criteria.every(({de, zh}) => de && zh));
    const fields = task.fields ?? [{label: 'Dein Text', multiline: true}];
    assert.equal(assessForm(fields, ['   ']).overall, 'incomplete');
    assert.equal(assessForm(fields, ['Meine eigene Antwort.']).overall, 'reviewed');
  }
});

test('the platform-change reading variant gives no listening credit', () => {
  const task = tasks.find(item => item.id === 'transfer-gleis-nachricht');
  assert.equal(task.skill, 'read');
  assert.equal(task.readingFallback, true);
  assert.match(task.title, /Lesevariante/);
  assert.match(task.titleZh, /阅读版/);
  assert.equal(task.audio, undefined);
  assert.match(task.passage, /Bonn, 14:40 Uhr, Gleis 6/);
  assert.match(task.passage, /heute von Gleis vier/);
  assert.match(task.solution, /14:40 Uhr von Gleis 4/);
});

test('Gleiswechsel has separate local Voice 27 audio earns a separate proof after listening', async () => {
  const hearing = tasks.find(item => item.id === 'transfer-gleis-nachricht-hoeren');
  const reading = tasks.find(item => item.id === 'transfer-gleis-nachricht');
  assert.equal(hearing.type, 'self');
  assert.equal(hearing.skill, 'listen');
  assert.equal(hearing.listeningSelfCheck, true);
  assert.equal(hearing.passage, 'Fahrplan: Bonn, 14:40 Uhr, Gleis 6.');
  assert.match(hearing.transcript, /Bonn um vierzehn Uhr vierzig fährt heute von Gleis vier/);
  assert.notEqual(directEntryHref(set, hearing), directEntryHref(set, reading));
  assert.notEqual(hearing.audio.normal, hearing.audio.slow);
  const {assetURL} = await import(new URL('modules/study/assets.js', root));
  for (const path of Object.values(hearing.audio)) {
    assert.equal(assetURL(path), new URL(path, root).href);
    const wav = await fs.readFile(new URL(path, root));
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
    assert.equal(path, 'medien/lernen/' + createHash('sha256').update(wav).digest('hex') + '.wav');
  }
});
