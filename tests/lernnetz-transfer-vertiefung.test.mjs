import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {
  capabilityVariants, learningCapabilities,
} from '../modules/study/learning-capabilities-v1.js';
import {
  capabilityBacklinks, capabilityConclusionVariants,
} from '../modules/study/learning-sequence-navigation.js';
import {assessForm, validateCatalogue, validateSet} from '../modules/study/model.js';
import {directEntryHref} from '../modules/study/skill-network-catalog-model.js';

const setId = 'lernnetz-transfer-vertiefung';
const expected = new Map([
  ['sich-und-andere-vorstellen', 'transfer-vorstellung-sportgruppe'],
  ['zeit-und-datum', 'transfer-zeit-buecherei'],
  ['hoeflich-nachfragen', 'transfer-nachfrage-kopierladen'],
  ['mengen-preise-budget', 'transfer-budget-uebernachtung'],
  ['dinge-beschreiben-und-wiederfinden', 'transfer-fundsache-sporthalle'],
  ['ort-weg-richtung', 'transfer-weg-sporthalle'],
  ['unterkunft-anfragen', 'transfer-unterkunft-jugendherberge'],
  ['einladen-zusagen-absagen', 'transfer-absage-buechereifuehrung'],
  ['arbeit-kurs-verfuegbarkeit', 'transfer-verfuegbarkeit-reparaturtreff'],
  ['beschwerden-und-hilfe', 'transfer-hilfe-zahnarztpraxis'],
]);
const read = path => JSON.parse(readFileSync(new URL('../inhalte/lernen/' + path, import.meta.url), 'utf8'));
const catalogue = validateCatalogue(read('katalog.json'));
const set = catalogue.find(row => row.id === setId);
const tasks = validateSet(read('sets/' + set.file), set);
const taskById = new Map(tasks.map(entry => [entry.id, entry]));
const isBilingual = (de, zh) => de.trim() && /\p{Script=Han}/u.test(zh);

test('every sequence offers an independent final situation and preserves its three core anchors', () => {
  assert.equal(learningCapabilities.length, 16);
  for (const ability of learningCapabilities) {
    const variants = capabilityConclusionVariants(ability);
    assert.ok(variants.length > 0, ability.id);
    assert.equal(ability.steps.length, 3, ability.id);
    if (!expected.has(ability.id)) continue;
    const id = expected.get(ability.id);
    const target = `${setId}/${id}`;
    assert.deepEqual(variants, [target], ability.id);
    assert.ok(ability.steps.every(step => step.targetId !== target));
    assert.deepEqual(capabilityBacklinks(target).map(link => link.href), ['#faehigkeiten/' + ability.id]);
    assert.equal(directEntryHref(set, taskById.get(id)), './#ueben/' + target);
    assert.deepEqual(capabilityVariants.get(target), {
      title: [taskById.get(id).title, taskById.get(id).titleZh], mode: 'write',
    });
  }
  assert.deepEqual([...taskById.keys()], [...expected.values()]);
});

test('the ten new variants are bilingual writing self-checks, not hearing tasks or exams', () => {
  assert.equal(tasks.length, 10);
  for (const task of tasks) {
    assert.equal(task.type, 'self', task.id);
    assert.equal(task.skill, 'write', task.id);
    assert.equal(task.audio, undefined, task.id);
    assert.notEqual(task.passage, task.solution);
    for (const [de, zh] of [[task.title, task.titleZh], [task.prompt, task.zh],
      [task.passage, task.passageZh], [task.solution, task.solutionZh]]) {
      assert.ok(isBilingual(de, zh), task.id);
    }
    assert.ok(task.criteria.length >= 2 && task.criteria.every(({de, zh}) => isBilingual(de, zh)), task.id);
    const fields = task.fields ?? [{label: 'Dein Text', multiline: true}];
    assert.equal(assessForm(fields, [' ']).overall, 'incomplete');
    assert.equal(assessForm(fields, [task.solution]).overall, 'reviewed');
  }
});
