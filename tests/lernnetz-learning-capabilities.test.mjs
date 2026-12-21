import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {
  capabilitiesVersion,
  capabilityById,
  capabilityReviewLinks,
  capabilityVariants,
  learningCapabilities,
  topicCapabilities,
} from '../modules/study/learning-capabilities-v1.js';
import {originalEntryLinks} from '../modules/study/skill-network-entry-links.js';
import {createNetwork} from '../modules/study/skill-network-model.js';

const expectedSequences = {
  'sich-und-andere-vorstellen': ['grundlagen-name', 'grundlagen-profil-schreiben', 'module-familie/familie-write'],
  'namen-und-nummern': ['module-kennenlernen/kennenlernen-hear', 'a1-m01-l04/m01-l04-write', 'menschen-transfer-rueckruf'],
  'zeit-und-datum': ['grundlagen-wochentage', 'unterwegs-transfer-dienstag', 'a1-m02-l02/m02-l02-write'],
  'termine-vereinbaren-und-aendern': ['organisation-terminstatus', 'menschen-transfer-treffzeit', 'a1-m10-l03/m10-l03-write'],
  'hoeflich-nachfragen': ['grundlagen-bitte', 'einkaufen-zutat-erfragen', 'organisation-transfer-schalter'],
  'mengen-preise-budget': ['einkaufen-stueck-und-gewicht', 'einkaufen-transfer-preis', 'unterwegs-transfer-fahrkarte'],
  'bestellen-und-zutaten': ['einkaufen-speisekarte', 'einkaufen-transfer-ohne-milch', 'einkaufen-transfer-marktbestellung'],
  'dinge-beschreiben-und-wiederfinden': ['module-kleidung/kleidung-hear', 'einkaufen-situation-umtausch', 'a1-m10-l02/m10-l02-write'],
  'ort-weg-richtung': ['unterwegs-richtung-und-ziel', 'unterwegs-hoertransfer-post', 'organisation-transfer-praxisweg'],
  'verkehrshinweise-weitergeben': ['zug-abfahrt-lesen', 'zug-gleiswechsel-hoeren', 'goethe-a1-schreiben-alltag/r1-reparatur-verspaetung'],
  'unterkunft-anfragen': ['unterwegs-hotelzeiten', 'a1-m08-l01/m08-l01-listen', 'a1-m08-l02/m08-l02-write'],
  'einladen-zusagen-absagen': ['menschen-situation-besuch-mitbringen', 'organisation-zusage-schreiben', 'menschen-schreiben-einladung'],
  'wohnen-und-stoerungen': ['a1-m07-l04/m07-l04-listen', 'a1-m07-l04/m07-l04-write', 'a1-m10-l04/m10-l04-write'],
  'arbeit-kurs-verfuegbarkeit': ['a1-m09-l02/m09-l02-listen', 'a1-m09-l04/m09-l04-read', 'a1-m11-l01/m11-l01-write'],
  'formulare-und-unterlagen': ['organisation-formular-lesen', 'organisation-transfer-kursformular', 'organisation-passfrage'],
  'beschwerden-und-hilfe': ['module-gesundheit/gesundheit-frame', 'module-gesundheit/gesundheit-write', 'menschen-transfer-rueckruf'],
};

const catalogRoot = new URL('../inhalte/lernen/', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, catalogRoot), 'utf8'));
const catalog = new Map(readJson('katalog.json').sets.map(set => [set.id, set]));
const network = createNetwork();
const networkSteps = new Map(network.nodes.filter(node => node.position).map(node => [node.id, node.step]));

function catalogEntry(setId, entryId) {
  const set = catalog.get(setId);
  assert.ok(set, setId);
  const entry = readJson(`sets/${set.file}`).entries.find(item => item.id === entryId);
  assert.ok(entry, `${setId}/${entryId}`);
  return entry;
}

function checkTranslation([de, zh]) {
  assert.ok(de.trim(), 'German text');
  assert.match(zh, /\p{Script=Han}/u, 'Simplified Chinese text');
}

test('the 16 ordered sequences use the exact section 8 anchors', () => {
  assert.equal(capabilitiesVersion, 1);
  assert.equal(learningCapabilities.length, 16);
  assert.equal(capabilityById.size, learningCapabilities.length);
  const actualSequences = learningCapabilities.map(capability => {
    assert.equal(capabilityById.get(capability.id), capability);
    return [capability.id, capability.steps.map(step => step.targetId)];
  });
  assert.deepEqual(actualSequences, Object.entries(expectedSequences));
});

test('every anchor opens an existing task in its declared form', () => {
  const types = {example: 'card', read: 'choice', hear: 'listen', write: 'self'};
  for (const capability of learningCapabilities) {
    for (const {targetId, mode} of [...capability.steps, ...(capability.optionalSteps ?? [])]) {
      let entry;
      if (targetId.includes('/')) {
        entry = catalogEntry(...targetId.split('/'));
      } else {
        const existing = networkSteps.get(targetId);
        assert.ok(existing, targetId);
        entry = existing.entry ?? catalogEntry(...existing.source);
      }
      assert.equal(entry.type, types[mode], targetId);
      if (mode === 'hear') {
        assert.ok(entry.audio.normal, targetId);
        assert.ok(entry.audio.slow, targetId);
      }
    }
  }
});

test('all sequences describe a context change without carrying task solutions', () => {
  for (const capability of learningCapabilities) {
    for (const field of [capability.title, capability.goal, capability.transferHint]) {
      checkTranslation(field);
    }
    const [first, practice, transfer] = capability.steps;
    assert.notDeepEqual(transfer.context, first.context, capability.id);
    assert.notDeepEqual(transfer.context, practice.context, capability.id);
    for (const step of capability.steps) {
      assert.deepEqual(Object.keys(step), ['targetId', 'mode', 'context', 'reason']);
      checkTranslation(step.context);
      checkTranslation(step.reason);
    }
  }
});

test('all 14 real catalog topics link to existing groups and abilities', () => {
  const topics = [...catalog.keys()].filter(id => id.startsWith('module-')).sort();
  assert.equal(topics.length, 14);
  assert.deepEqual([...topicCapabilities.keys()].sort(), topics);
  const groups = new Set(network.groups.map(group => group.id));
  const linked = new Set();
  for (const topic of topicCapabilities.values()) {
    assert.ok(topic.groups.length);
    assert.ok(topic.capabilityIds.length);
    for (const group of topic.groups) assert.ok(groups.has(group), group);
    for (const id of topic.capabilityIds) {
      assert.ok(capabilityById.has(id), id);
      linked.add(id);
    }
  }
  assert.deepEqual(linked, new Set(capabilityById.keys()));
});

test('new variants and optional routes preserve the plan’s access rules', () => {
  const variantIds = learningCapabilities.flatMap(capability => capability.variantIds ?? []).sort();
  assert.deepEqual(variantIds.filter(id => id.startsWith('lernnetz-transfer/')), [
    'lernnetz-transfer/transfer-bestellen-baeckerei',
    'lernnetz-transfer/transfer-buchstabieren-kurs',
    'lernnetz-transfer/transfer-gleis-nachricht',
    'lernnetz-transfer/transfer-gleis-nachricht-hoeren',
    'lernnetz-transfer/transfer-mitbringen-vereinsraum',
    'lernnetz-transfer/transfer-stoerung-klingel',
    'lernnetz-transfer/transfer-termin-fahrrad',
  ]);
  assert.deepEqual([...capabilityVariants.keys()].sort(), variantIds);
  for (const variant of capabilityVariants.values()) checkTranslation(variant.title);
  assert.equal(capabilityVariants.get('lernnetz-transfer/transfer-gleis-nachricht').mode, 'read');
  const [listeningSupport] = capabilityById.get('verkehrshinweise-weitergeben').optionalSteps;
  assert.equal(listeningSupport.targetId, 'finder-24/a1-alltag-o04');
  assert.equal(listeningSupport.beforeStep, 2);
  assert.equal(capabilityById.get('beschwerden-und-hilfe').languageHelp[0], 'Bis wann soll ich zurückrufen?');

  const [reviewLink] = capabilityReviewLinks;
  assert.equal(reviewLink.reviewOnly, true);
  assert.ok(originalEntryLinks.some(([from, to, , , review]) =>
    review && from.join('/') === reviewLink.sourceId && to.join('/') === reviewLink.targetId));
  const ordinarySteps = learningCapabilities.flatMap(capability => [...capability.steps, ...(capability.optionalSteps ?? [])]);
  assert.ok(ordinarySteps.every(step => !step.targetId.startsWith('pruefungstraining-')));
});
