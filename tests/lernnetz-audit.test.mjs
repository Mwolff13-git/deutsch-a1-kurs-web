import assert from 'node:assert/strict';
import {test} from 'node:test';
import {assertExcludedPairs, compareAudit, loadAudit} from '../scripts/lernnetz-audit.mjs';

const audit = await loadAudit();

test('v34 register rows retain exact endpoints, origins, priorities and release contexts', () => {
  assert.deepEqual(audit.issues, []);
  const active = audit.register.filter(row => row.decision === 'Übernommen');
  assert.equal(active.length, 50);
  assert.equal(active.filter(row => row.id.startsWith('Kurs-')).length, 19);
  assert.equal(active.filter(row => row.id.startsWith('V')).length, 11);
  assert.equal(active.filter(row => row.id.startsWith('G')).length, 12);
  assert.equal(active.filter(row => row.id.startsWith('T')).length, 8);
  assert.deepEqual(active.filter(row => row.priority === 'Reserve').map(row => row.id), ['V12', 'G3', 'G6', 'T4', 'T7']);
  assert.deepEqual(active.filter(row => row.context !== 'Üben').map(row => row.id), ['Kurs-08', 'Kurs-15', 'Kurs-16', 'Kurs-17', 'Kurs-19']);
  assert.ok(active.every(row => row.source && row.fromRoute && row.toRoute));
  assert.equal(active.find(row => row.id === 'V11').toRoute, './verben/?verb=m%C3%B6chten');
  assert.equal(active.find(row => row.id === 'G1').toRoute, './verben/?grammatik=ort-zeit');
  assert.equal(active.find(row => row.id === 'Kurs-01').toRoute, './#ueben/a1-m10-l04/m10-l04-write');
});

test('V9 and T9 resolve as IDs and fail the merged-source guard in either orientation', () => {
  const rejected = audit.register.filter(row => row.decision === 'Ausgeschlossen');
  assert.deepEqual(rejected.map(row => row.id), ['V9', 'T9']);
  assert.ok(rejected.every(row => row.fromRoute && row.toRoute));
  assert.doesNotThrow(() => assertExcludedPairs(audit.register, audit.links));
  for (const {id, from, to} of rejected) {
    const unsafeMerge = [...audit.links, {origin: 'Neue Quelle', from, to}];
    assert.throws(() => assertExcludedPairs(audit.register, unsafeMerge), new RegExp(id));
    assert.throws(() => assertExcludedPairs(audit.register, [{origin: 'Rückverweis', from: to, to: from}]), new RegExp(id));
  }
});

test('audit inventories the canonical targets and preserves distinct source roles', () => {
  const ids = new Map(audit.targets.map(target => [target.id, target]));
  assert.equal(ids.size, audit.targets.length);
  assert.ok(audit.links.every(link => ids.has(link.from) && ids.has(link.to)));
  assert.ok(audit.summary.steps >= 110);
  assert.ok(audit.summary.sets >= 235);
  assert.ok(audit.summary.entries >= 1785);
  assert.equal(audit.summary.modules, 14);
  assert.equal(audit.summary.verbs, 152);
  assert.equal(audit.summary.grammar, 15);
  for (const id of ['personalpronomen', 'trennbare-verben','zeitformen']) {
    assert.equal(ids.get('grammar:' + id)?.href, './verben/?grammatik=' + id);
  }
  assert.equal(audit.summary.directVerbSites, 53);
  assert.ok([...ids.values()].filter(row => row.kind === 'entry').every(row => /^\.\/#(?:lernweg|ueben)\//u.test(row.href)));
  const authored = audit.overlaps.find(row => row.from === 'zug-gleiswechsel-hoeren' && row.to === 'unterwegs-transfer');
  assert.deepEqual(authored.sources.map(row => row.kind), ['relation', 'authored']);
  assert.match(authored.decision, /beide Quellen erhalten/u);
  const card = audit.overlaps.find(row => row.from === 'einkaufen-obst-bestellen' && row.to === 'verb:bestellen');
  assert.deepEqual(card.sources.map(row => row.kind), ['fixed', 'reference']);
});

test('comparison emits an individual decision for changed, added and missing targets or links', () => {
  assert.deepEqual(compareAudit(audit, audit), {targets: [], links: []});
  const {targets, links} = audit;
  const changed = {...targets[0], href: './#lernweg/neu'};
  const added = {id: 'neu', origin: 'tests/fixture', href: './#lernweg/neu'};
  const differences = compareAudit(audit, {targets: [changed, ...targets.slice(2), added], links: links.slice(1)});
  assert.deepEqual(differences.targets.map(row => row.key), [targets[0].id, targets[1].id, 'neu']);
  assert.deepEqual(differences.targets[0].before, targets[0]);
  assert.equal(differences.targets[0].after.href, added.href);
  assert.equal(differences.targets[1].after, null);
  assert.equal(differences.targets[2].before, null);
  assert.ok(differences.targets.every(row => row.origin && row.decision));
  assert.equal(differences.links.length, 1);
  assert.deepEqual(differences.links[0].before, links[0]);
});
