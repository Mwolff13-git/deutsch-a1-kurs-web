import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {capabilityById} from '../modules/study/learning-capabilities-v1.js';
import {canonicalTaskId} from '../modules/study/learning-progress-v2.js';
import {studySequenceControls} from '../modules/study/learning-sequence-study-ui.js';
import {validateCatalogue} from '../modules/study/model.js';

const payload = await readFile(new URL('../inhalte/lernen/katalog.json', import.meta.url), 'utf8');
const catalogue = new Map(validateCatalogue(JSON.parse(payload)).map(row => [row.id, row]));
const card = JSON.parse(await readFile(new URL('../inhalte/lernen/sets/module-verkehr.json', import.meta.url), 'utf8'))
  .entries.find(e => e.id === 'verkehr-word-2');
const skillId = 'verkehrshinweise-weitergeben';
const ids = capabilityById.get(skillId).steps.map(step => step.targetId);

function fixture(t, requested = skillId) {
  let focused, shield = false;
  class Element extends EventTarget {
    children = []; dataset = {}; attrs = new Map(); hidden = false; ownText = '';
    classList = {add: name => this.className += ' ' + name};
    constructor(tag) { super(); this.tag = tag; }
    append(...rows) { this.children.push(...rows); }
    replaceChildren(...rows) { this.children = rows; }
    setAttribute(name, value) { this.attrs.set(name, value); }
    focus() { focused = this; }
    set textContent(value) { this.ownText = value; this.children = []; }
    get textContent() { return this.ownText + this.children.map(row => row?.textContent ?? row).join(''); }
  }
  const route = new URL('https://example.test/kurs/');
  if (requested) route.searchParams.set('folge', requested);
  const previous = new Map(['document','window','location','localStorage'].map(key =>
    [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const mock = {
    location: route, window: new EventTarget(),
    document: {createElement: name => new Element(name), body: {hasAttribute: () => shield}},
    localStorage: {getItem: () => null, length: 0, key: () => null},
  };
  for (const [key, value] of Object.entries(mock)) Object.defineProperty(globalThis, key, {value, configurable: true});
  const screen = [];
  t.after(() => {
    for (const dispose of screen) dispose();
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const current = {records: new Map(), sequences: []};
  const options = {snapshot: () => current, screen, catalogue};
  const activate = () => { current.sequences = [{skillId, startedAt: 100, taskIds: ids}]; };
  const record = (index, result, at = 101) => current.records.set(canonicalTaskId(ids[index]), {result, at});
  const click = el => el.dispatchEvent(new Event('click', {cancelable:true}));
  return {options, activate, record, click, current, focused: () => focused, shield: value => { shield = value; }};
}

test('A14a: only the validated active context gets its clear next action, and current mistakes revoke it', t => {
  const f = fixture(t);
  const controls = studySequenceControls(ids[0], f.options);
  const changes = [];
  controls.watchTrafficContext((active, permitted) => changes.push([active, permitted]));
  assert.deepEqual(changes.at(-1), [false, true]);
  assert.ok(controls.after.hidden);
  f.activate();
  f.record(0, 'correct', 90);
  controls.refresh();
  assert.deepEqual(changes.at(-1), [true, true]);
  assert.ok(controls.after.hidden, 'prior success is not from this run');
  assert.match(controls.before.textContent, /Schritt 1 von 3/);
  f.record(0, 'correct');
  controls.refresh();
  assert.equal(controls.after.children.length, 1);
  const next = controls.after.children[0];
  assert.match(next.textContent, /^Weiter zur Durchsage/);
  assert.match(next.href, /\?folge=verkehrshinweise-weitergeben#lernweg\/pilot-zug\/gleiswechsel-hoeren$/);
  assert.ok(f.click(next));
  f.record(0, 'attempted');
  assert.equal(f.click(next), false, 'stale link cannot click through even before storage refresh');
  controls.refresh();
  assert.ok(controls.after.hidden);
  assert.equal(f.current.records.size, 1);
});

test('A14a: out-of-order and W20 navigation follow engine results; there is no fourth obligation', t => {
  const f = fixture(t);
  f.activate();
  f.record(1, 'correct');
  const second = studySequenceControls(ids[1], f.options);
  assert.match(second.after.textContent, /^Zur offenen Fahrplanaufgabe/);
  f.record(0, 'correct');
  second.refresh();
  assert.match(second.after.textContent, /^Nachricht schreiben/);
  assert.match(second.after.children[0].href, /\?folge=verkehrshinweise-weitergeben#ueben\/goethe-a1-schreiben-alltag\/r1-reparatur-verspaetung$/);
  const third = studySequenceControls(ids[2], f.options);
  assert.match(third.before.textContent, /Schritt 3 von 3.*Jetzt fährst du mit dem Bus/);
  assert.ok(third.after.hidden);
  f.record(2, 'reviewed');
  third.refresh();
  assert.match(third.after.textContent, /^Übungsfolge abschließen/);
  assert.match(third.after.children[0].href, /#faehigkeiten\/verkehrshinweise-weitergeben\/abschluss$/);
  f.shield(true);
  third.refresh();
  assert.ok(third.after.hidden);
  assert.ok(third.before.hidden);
});

test('A14a: the exact R11 glossary is non-scoring, stable over result refresh, and invalidated when shielded', async t => {
  const f = fixture(t);
  f.activate();
  const pending = [];
  f.options.loadEntry = (...source) => {
    assert.deepEqual(source, ['module-verkehr','verkehr-word-2']);
    return new Promise(resolve => pending.push(resolve));
  };
  const controls = studySequenceControls(canonicalTaskId(ids[0]), f.options);
  const help = controls.before.children[1], [trigger, panel] = help.children;
  const btnBack = panel.children[2];
  assert.equal(help.hidden, false);
  f.click(trigger);
  assert.equal(panel.hidden, false);
  assert.equal(f.focused(), panel.children[0]);
  pending[0](card);
  await Promise.resolve();
  assert.match(panel.textContent, /das Gleis.*ɡlaɪ̯s/);
  assert.doesNotMatch(panel.textContent, /Als gelernt markieren/);
  assert.equal(f.current.records.size, 0);
  f.record(0, 'correct');
  controls.refresh();
  assert.equal(panel.hidden, false, 'existing panel is not torn down by result refresh');
  f.click(btnBack);
  assert.equal(f.focused(), trigger);
  assert.equal(panel.hidden, true);
  assert.equal(f.current.records.size, 1);
  f.click(trigger);
  assert.equal(pending.length, 1, 'same source reused');
  assert.match(panel.textContent, /das Gleis.*ɡlaɪ̯s/);
  f.shield(true);
  controls.refresh();
  assert.ok(controls.before.hidden);
  assert.ok(help.hidden&&panel.hidden);
  assert.equal(f.current.records.size, 1);
});

test('A14a: traffic flow never takes over from an unrequested standalone context', t => {
  const f = fixture(t, null);
  f.activate();
  f.record(0, 'correct');
  const controls = studySequenceControls(ids[0], f.options);
  controls.watchTrafficContext(active => assert.equal(active, false));
  assert.ok(controls.after.hidden);
});
