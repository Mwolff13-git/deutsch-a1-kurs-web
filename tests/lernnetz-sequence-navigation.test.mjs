import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {capabilityById, topicCapabilities} from '../modules/study/learning-capabilities-v1.js';
import {canonicalTaskId} from '../modules/study/learning-progress-v2.js';
import {validateCatalogue} from '../modules/study/model.js';
import {sequenceTaskHref, studySequenceNavigation} from '../modules/study/learning-sequence-navigation.js';
import {findTopics, topicForHash, topicHref, topicNavigation} from '../modules/study/learning-topic-navigation.js';
import {collectCourseGroups} from '../modules/study/skill-network-catalog-model.js';
import {createNetwork} from '../modules/study/skill-network-model.js';

const read = async path => JSON.parse(await readFile(new URL('../inhalte/lernen/' + path, import.meta.url), 'utf8'));
const sets = validateCatalogue(await read('katalog.json'));
const catalogue = new Map(sets.map(set => [set.id, set]));

test('task continuation uses the requested sequence and results from that run', () => {
  const skillId = 'sich-und-andere-vorstellen';
  const targets = capabilityById.get(skillId).steps.map(step => step.targetId);
  const sequence = {skillId, taskIds: targets, startedAt: 100};
  const snapshot = {sequences: [sequence], records: new Map()};
  const record = (target, result, at) => snapshot.records.set(canonicalTaskId(target), {result, at});
  const visit = index => studySequenceNavigation(snapshot, canonicalTaskId(targets[index]), skillId, catalogue);

  record(targets[0], 'correct', 80);
  assert.match(visit(0).overview, /#faehigkeiten\/sich-und-andere-vorstellen\/folge$/);
  assert.equal(visit(0).continuation, null);
  assert.equal(studySequenceNavigation(snapshot, targets[0], 'namen-und-nummern', catalogue), null);
  record(targets[0], 'learned', 101);
  assert.match(visit(0).continuation.href, /^\.\/\?folge=sich-und-andere-vorstellen#lernweg\/.*grundlagen-profil-schreiben$/);
  record(targets[1], 'attempted', 102);
  assert.equal(visit(1).continuation, null);
  record(targets[1], 'reviewed', 103);
  assert.match(visit(1).continuation.href, /^\.\/\?folge=sich-und-andere-vorstellen#ueben\/module-familie\/familie-write$/);
  record(targets[2], 'reviewed', 104);
  assert.match(visit(2).continuation.href, /#faehigkeiten\/sich-und-andere-vorstellen\/abschluss$/);
  assert.equal(sequenceTaskHref('./#lernweg/foo/bar', 'ungueltig'), './#lernweg/foo/bar');
});

test('each thematic collection has searchable bilingual names and a direct catalogue route', async () => {
  const rows = await read('lernnetz-suche.json');
  const {buckets, references} = collectCourseGroups(sets, createNetwork());
  for (const [id, {groups, capabilityIds}] of topicCapabilities) {
    const set = catalogue.get(id);
    assert.ok(buckets.get(groups[0]).some(item => item.id === id), id);
    assert.ok(groups.slice(1).every(group => references.get(id).has(group)), id);
    assert.equal(topicForHash(topicHref(id)), id);
    assert.deepEqual(topicNavigation(id).capabilities.map(item => item.id), capabilityIds);
    for (const title of [set.title, set.zh]) {
      assert.ok(findTopics(rows, title).items.some(item => item.id === id), title);
    }
  }
  assert.equal(topicForHash('#alle-kursinhalte/module-ungueltig'), null);
});
