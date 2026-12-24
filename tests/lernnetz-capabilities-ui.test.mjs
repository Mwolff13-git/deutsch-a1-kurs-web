import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

const root = new URL('../', import.meta.url);
const study = name => import(new URL('modules/study/' + name + '.js', root));
const json = async name => JSON.parse(await readFile(new URL('inhalte/lernen/' + name + '.json', root), 'utf8'));

const {capabilityBacklinks, capabilityConclusionVariants, capabilityTarget, findCapabilities, parseCapabilityHash, relatedTopicLoader} = await study('skill-network-capabilities-ui');
const {capabilityVariants, learningCapabilities} = await study('learning-capabilities-v1');
const {canonicalTaskId} = await study('learning-progress-v2');
const {createNetwork} = await study('skill-network-model');
const {validateCatalogue, validateSet} = await study('model');
const catalogue = new Map(validateCatalogue(await json('katalog')).map(set => [set.id, set]));
const nodes = new Map(createNetwork().nodes.map(node => [node.id, node]));

test('every ability has a valid direct route and a following view', () => {
  assert.equal(learningCapabilities.length, 16);
  assert.deepEqual(parseCapabilityHash('#faehigkeiten'), {id: null, phase: null, valid: true});
  for (const {id} of learningCapabilities) {
    assert.deepEqual(parseCapabilityHash('#faehigkeiten/' + id), {id, phase: null, valid: true});
    assert.deepEqual(parseCapabilityHash('#faehigkeiten/' + id + '/folge'), {id, phase: 'folge', valid: true});
    assert.deepEqual(parseCapabilityHash('#faehigkeiten/' + id + '/'), {id: null, phase: null, valid: false});
  }
  assert.deepEqual(parseCapabilityHash('#faehigkeiten/unbekannt'), {id: null, phase: null, valid: false});
  assert.equal(parseCapabilityHash('#alle-kursinhalte'), null);
});

test('indexed bilingual capability search returns direct links to the same ability', () => {
  for (const query of ['Höflich nachfragen', 'Nachfrage', '询问', '礼貌询问']) {
    const {items} = findCapabilities(query);
    assert.equal(items[0].id, 'hoeflich-nachfragen', query);
    assert.equal(items[0].href, '#faehigkeiten/hoeflich-nachfragen');
  }
  assert.deepEqual(findCapabilities(' '), {count: 0, items: []});
  assert.equal(findCapabilities('nurxyz').count, 0);
  assert.equal(capabilityBacklinks('menschen-transfer-rueckruf').length, 2);
  assert.equal(capabilityBacklinks('lernnetz-transfer/transfer-gleis-nachricht')[0].href,
    '#faehigkeiten/verkehrshinweise-weitergeben');
});

test('ability links reach real practice entries and never bypass the exam policy', async () => {
  const loaded = new Map();
  for (const ability of learningCapabilities) {
    const targets = [...ability.steps, ...ability.optionalSteps ?? []].map(step => step.targetId);
    for (const targetId of [...targets, ...ability.variantIds ?? []]) {
      const href = capabilityTarget(targetId, nodes, catalogue);
      assert.ok(href, ability.id + ' / ' + targetId);
      if (!targetId.includes('/')) {
        assert.equal(href, './' + nodes.get(targetId).href);
        continue;
      }
      const [setId, entryId] = targetId.split('/');
      const set = catalogue.get(setId);
      if (!loaded.has(setId)) loaded.set(setId, validateSet(await json('sets/' + set.file.slice(0, -5)), set));
      assert.ok(loaded.get(setId).some(entry => entry.id === entryId), targetId);
      assert.equal(href, './#' + set.area + '/' + targetId);
    }
  }
  assert.equal([...capabilityVariants.keys()].filter(id => id.startsWith('lernnetz-transfer/')).length, 7);
  assert.equal(capabilityVariants.get('lernnetz-transfer/transfer-gleis-nachricht').mode, 'read');
  assert.match(capabilityVariants.get('lernnetz-transfer/transfer-gleis-nachricht').title[0], /Lesevariante/);
  assert.equal(capabilityTarget('pruefungstraining-gruppe-1/pruefungstraining-gruppe-1-schreiben', nodes, catalogue), null);
  assert.equal(capabilityTarget('nicht-vorhanden/aufgabe', nodes, catalogue), null);
});

test('the end of a sequence offers only a distinct additional practice situation', () => {
  const withAlternative = learningCapabilities.filter(ability => capabilityConclusionVariants(ability).length);
  assert.equal(withAlternative.length, learningCapabilities.length);
  for (const ability of withAlternative) {
    const sequence = new Set(ability.steps.map(step => canonicalTaskId(step.targetId)));
    assert.ok(capabilityConclusionVariants(ability).every(id => !sequence.has(canonicalTaskId(id))));
    const variantId = capabilityConclusionVariants(ability)[0];
    const withRepeatedTarget = {...ability, steps: [...ability.steps.slice(0, -1), {targetId: variantId}]};
    assert.ok(!capabilityConclusionVariants(withRepeatedTarget).includes(variantId));
  }
  for (const ability of learningCapabilities.filter(ability => !ability.variantIds?.length)) {
    assert.deepEqual(capabilityConclusionVariants(ability), []);
  }
});


test('A03 related topic loading resumes after collapse but never paints into a blocked or detached disclosure', async () => {
  let resolve, open=true, allowed=true, connected=true, paints=0, starts=0, placeholder='';
  const cataloguePromise=new Promise(done=>{resolve=done;});
  const load=relatedTopicLoader({
    available:()=>open&&allowed&&connected,
    loadCatalogue:()=>{starts++;return cataloguePromise;},
    loading:()=>{placeholder='loading';},
    show:()=>{paints++;placeholder='ready';},
    failed:()=>{placeholder='failed';},
  });
  const pending=load();
  assert.equal(placeholder,'loading');
  open=false;await load();assert.equal(starts,1);
  resolve(catalogue);await pending;assert.equal(paints,0);
  open=true;await load();assert.equal(placeholder,'ready');assert.equal(paints,1);
  await load();assert.equal(starts,2);assert.equal(paints,1);

  for(const field of ['exam','detached']){
    let finish, shows=0, failures=0, visible=true;
    const result=new Promise(done=>{finish=done;});
    const guarded=relatedTopicLoader({available:()=>visible,loadCatalogue:()=>result,
      loading:()=>{},show:()=>{shows++;},failed:()=>{failures++;}});
    const waiting=guarded();visible=false;finish(catalogue);await waiting;await guarded();
    assert.equal(shows,0,field);assert.equal(failures,0,field);
  }

  let attempts=0, failures=0, shown=0;
  const retry=relatedTopicLoader({available:()=>true,loading:()=>{},
    loadCatalogue:async()=>{if(++attempts===1)throw Error('load failed');return catalogue;},
    show:()=>{shown++;},failed:()=>{failures++;}});
  await retry();await retry();await retry();
  assert.deepEqual([attempts,failures,shown],[2,1,1]);
});
