#!/usr/bin/env node
// Independent V4 data / source parity gate. Use the private Terra inventory,
// never copy it into the Pages tree. Run from the source or the staging copy.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile, readdir} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const baseline = 'f6a65e74abbe0a5eefb4f75cf513d1040ccd2f42';
const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  if (index === -1) return fallback;
  assert.ok(args[index + 1] && !args[index + 1].startsWith('--'), name + ' requires a path');
  return args[index + 1];
}
const site = resolve(option('--site', here));
const source = resolve(option('--source', here));
const terra = resolve(option('--inventory', join(here, '../../lernnetz-v4-work/terra')));
const read = async (root, path) => JSON.parse(await readFile(join(root, path), 'utf8'));
const mod = name => import(pathToFileURL(join(site, 'modules/study', name + '.js')).href);
const sorted = list => [...list].sort();
const unique = (list, message) => {
  const result = new Set(list);
  assert.equal(result.size, list.length, message);
  return result;
};

const git = (...options) => execFileSync('git', ['-C', source, ...options], {encoding: 'utf8'});
assert.equal(git('rev-parse', baseline).trim(), baseline);
const immutable = ['inhalte/lernen/katalog.json', 'inhalte/lernen/sets', 'verben/catalog-index.json', 'verben/data', 'verben/audio-manifest.js', 'medien'];
const immDiff=git('diff','--name-status',baseline,'--',...immutable).trim();
// The 11-question candidate adds one new data asset; no pre-existing A1 file may be changed.
const permittedAdded=args.includes('--allow-added-verb-extension')?new Set(['A\tverben/data/verb-vertiefung-v1.json']):new Set();
assert.ok(immDiff.split('\n').filter(Boolean).every(line=>permittedAdded.has(line)), 'original A1 learning content and media changed: '+immDiff);
assert.equal(git('ls-files', '--others', '--exclude-standard', '--', ...immutable).trim(), '', 'untracked duplicate course / media files');

const [catalogue, verbs, inventory, terraSkills, relationsInventory] = await Promise.all([
  read(site, 'inhalte/lernen/katalog.json'), read(site, 'verben/catalog-index.json'),
  read(terra, 'catalog.json'), read(terra, 'skills.json'), read(terra, 'relations.json'),
]);
assert.equal(inventory.sourceCommit, baseline);
assert.equal(relationsInventory.commit, baseline);
assert.equal(catalogue.sets.length, 237);
const [{isExamSet, canOpenNetworkTarget, canShowNetworkConnection}, {canonicalTaskId, createLearningProgress},
  {createNetwork}, {createV4Index}] = await Promise.all([
  mod('exam-network-policy'), mod('learning-progress-v2'), mod('skill-network-model'), mod('network-v4-data'),
]);
const graph = createNetwork();
const oldSkills = graph.nodes.filter(node => ['step','pilot'].includes(node.kind));
assert.equal(oldSkills.length, 111);
assert.equal(terraSkills.skills.length, 111);
assert.deepEqual(sorted(oldSkills.map(n => n.id)), sorted(terraSkills.skills.map(n => n.id)));
const oldHubs = graph.nodes.filter(node => node.kind === 'hub');
assert.deepEqual(sorted(oldHubs.map(n => n.id)), ['einkaufen','grundlagen','menschen','organisation','unterwegs','zug']);
const examSets = catalogue.sets.filter(isExamSet);
const examSetIds = new Set(examSets.map(set => set.id));
const originalEntries = new Map();
const safePrompts = new Set();
const examPrompts = new Set();
let examCount = 0;
for (const meta of catalogue.sets) {
  const set = await read(site, 'inhalte/lernen/sets/' + meta.file);
  assert.equal(set.id, meta.id, 'set metadata route mismatch');
  for (const entry of set.entries) {
    const id = meta.id + '/' + entry.id;
    assert.ok(!originalEntries.has(id), 'duplicate entry ' + id);
    originalEntries.set(id, {exam: examSetIds.has(meta.id), meta, entry});
    const protectedEntry = examSetIds.has(meta.id);
    if (protectedEntry) examCount++;
    for (const content of [entry.prompt, entry.zh, entry.solution].filter(s => typeof s === 'string' && s.length >= 32)) {
      (protectedEntry ? examPrompts : safePrompts).add(content.trim());
    }
  }
}
assert.equal(originalEntries.size, 1802);
assert.equal(examSets.length, 7);
assert.equal(examCount, 93);

const dataDir = 'inhalte/lernen/network-v4/';
const dataFiles = (await readdir(join(site, dataDir))).filter(name => name.endsWith('.json'));
const [overview, catalog, relations] = await Promise.all(['overview','catalog','relations'].map(name => read(site, dataDir + name + '.json')));
for (const data of [overview, catalog, relations]) assert.equal(data.sourceCommit, baseline);
const index = createV4Index({overview,catalog,relations});
const allNodes = [...overview.nodes, ...catalog.nodes];
const allIds = unique(allNodes.map(n => n.id), 'duplicate generated node ID');
const hrefBase = new URL('https://test.invalid/deutsch-a1-kurs-web/');
function checkRoute(href, target) {
  const url = new URL(href, hrefBase);
  assert.equal(url.origin, hrefBase.origin, 'unexpected offsite href: ' + href);
  assert.ok(url.pathname.startsWith(hrefBase.pathname), 'href escaped course base: ' + href);
  assert.equal(url.hash, target, 'changed existing route: ' + href);
}
for (const n of allNodes) {
  assert.ok(index.get(n.id), 'node lost in index: ' + n.id);
  assert.ok(canOpenNetworkTarget(n), 'protected endpoint in public graph: ' + n.id);
  if (n.href) {
    const url = new URL(n.href, hrefBase);
    assert.equal(url.origin, hrefBase.origin, 'unexpected offsite href: ' + n.href);
    assert.ok(url.pathname.startsWith(hrefBase.pathname), 'href escaped course base: ' + n.href);
  }
}
checkRoute(index.get('a1-root').href, '#lernweg/faehigkeiten');
for (const n of [...oldSkills,...oldHubs]) {
  assert.ok(allIds.has(n.id), 'legacy node missing: ' + n.id);
  const row = index.get(n.id);
  checkRoute(row.href,n.href);
  if (n.step?.source) assert.equal(row.progressId, canonicalTaskId(n.id), 'progress alias changed: ' + n.id);
}
for (const v of verbs.verbs) {
  const n = index.get('verb:' + v.id);
  assert.ok(n, 'verb missing: ' + v.id);
  const url = new URL(n.href,hrefBase);
  assert.equal(url.pathname, hrefBase.pathname + 'verben/');
  assert.equal(url.searchParams.get('verb'), v.id);
}
assert.equal(verbs.verbs.length, 152);
assert.equal(allNodes.filter(node => node.id.startsWith('grammar:')).length, 12);
for (const set of catalogue.sets) {
  const n = index.get('package:set:' + set.id);
  if (examSetIds.has(set.id)) {
    assert.ok(!n, 'formal package duplicated in V4: ' + set.id);
  } else {
    assert.ok(n, 'normal package not preserved: ' + set.id);
    checkRoute(n.href, '#' + set.area + '/' + set.id);
  }
}
for (const [id,{exam,meta,entry}] of originalEntries) {
  const n = index.get(id);
  if (exam) {
    assert.ok(!n, 'formal entry duplicated in V4: ' + id);
  } else {
    assert.ok(n, 'normal entry not preserved: ' + id);
    assert.equal(n.progressId, canonicalTaskId(id), 'progress identity changed: ' + id);
    checkRoute(n.href, '#' + meta.area + '/' + meta.id + '/' + entry.id);
  }
}
const suspicious = new Set(['correct','correctanswer','correctanswers','correctindex','accepted','acceptedanswers',
  'answers','answer','answeroptions','modelanswer','inlineentry','solution','solutions','options','prompt','transcript',
  'feedback','examattempt','fingerprint','rawentries','baselineRaw'].map(s=>s.toLowerCase()));
function inspect(value, file) {
  if (Array.isArray(value)) { value.forEach(x=>inspect(x,file)); return; }
  if (value && typeof value==='object') {
    for (const [key,child] of Object.entries(value)) {
      assert.ok(!suspicious.has(key.toLowerCase()), 'raw learning/answer field ' + key + ' in ' + file);
      inspect(child,file);
    }
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    assert.ok(!examPrompts.has(trimmed) || safePrompts.has(trimmed), 'formal-only prompt/solution duplicated in ' + file);
    for (const set of examSetIds) assert.ok(!trimmed.includes(set), 'protected set ID leaked in ' + file);
  }
}
for (const file of dataFiles) inspect(await read(site,dataDir + file),file);
function signature(row) { return JSON.stringify([row.a,row.b,row.kind,row.direction]); }
function multiset(rows) {
  const count = new Map();
  for (const row of rows) {
    const key = signature(row);
    count.set(key,(count.get(key) ?? 0)+1);
  }
  return count;
}
const oldRaw = Object.values(relationsInventory.records).flat();
const masked = oldRaw.filter(row=>row.examProtected);
assert.equal(masked.length,5);
const expected = multiset(oldRaw.filter(row=>!row.examProtected).map(row=>({
  a:row.fromId,b:row.toId,kind:row.relationType,direction:row.direction,
})));
const allEdges=[...overview.edges,...relations.edges];
const actual = multiset(allEdges);
for (const [key,count] of expected) assert.equal(actual.get(key),count,'legacy edge multiset mismatch: ' + key);
for (const edge of allEdges) {
  assert.ok(allIds.has(edge.a) && allIds.has(edge.b),'broken V4 edge endpoint: '+edge.id);
  assert.ok(canShowNetworkConnection({source:index.get(edge.a),target:index.get(edge.b)}),'protected legacy edge: '+edge.id);
}
for (const edge of graph.edges) {
  assert.ok(allEdges.some(row=>row.a===edge.a&&row.b===edge.b&&row.kind==='graph-'+edge.kind),
    'missing model edge '+JSON.stringify(edge));
}
const allThemes = index.projection('themes',{pilot:false});
assert.equal(allThemes.nodes.filter(row=>row.kind==='theme').length,10);
assert.equal(allThemes.rootId,'a1-root');
// Round 2 adds sampled reference paths, not blanket review of all entries.
const coverage=overview.reviewCoverage;
assert.equal(coverage.sampledThemes,10);
assert.equal(coverage.sampledSubtopics,36);
assert.equal(coverage.confirmedEntries,62);
assert.deepEqual(coverage.openSubtopics,['sub:lernen:childcare']);
const reviewedSample=n=>n.kind==='entry'&&/^(?:source-reviewed|baseline-source-checked)/.test(n.status??'');
assert.equal(allNodes.filter(reviewedSample).length,coverage.fullReview?0:62);
const authoredEntry=n=>coverage.fullReview?n.kind==='entry'&&n.status==='astra-full-entry-reviewed':reviewedSample(n);
if(coverage.fullReview){
 assert.equal(allNodes.filter(authoredEntry).length,1274);
 assert.equal(allNodes.filter(n=>n.status==='astra-full-entry-neutral').length,419);
}
const allSubtopics=allNodes.filter(n=>n.kind==='subtopic');
assert.equal(allSubtopics.length,37);
assert.deepEqual(allSubtopics.filter(n=>!n.themeIds?.length).map(n=>n.id),['sub:lernen:childcare']);
for(const theme of allThemes.nodes.filter(n=>n.kind==='theme')){
  const subtopics=index.children(theme.id).filter(n=>n.kind==='subtopic');
  assert.ok(subtopics.length,'theme without real subtopic path: '+theme.id);
  assert.ok(subtopics.every(n=>index.children(n.id).some(authoredEntry)),'sampled theme lacks accessible evidence: '+theme.id);
}

const pilot = index.projection('themes',{pilot:true});
assert.ok(pilot.nodes.filter(row=>row.kind==='theme').length>=3, 'pilot needs ≥3 real hub themes');

const recommended = new Set(allEdges.filter(edge => edge.a==='grammar:bitten' || edge.b==='grammar:bitten').map(edge=>edge.a==='grammar:bitten'?edge.b:edge.a));
assert.ok(recommended.size>=8, 'grammar:bitten must preserve ≥8 known neighbors');
assert.ok(index.neighbors('grammar:bitten').length >= recommended.size, 'display truncation accidentally changed index');
assert.ok(allEdges.some(edge=>edge.a==='a1-m08-l03'||edge.a==='package:set:a1-m08-l03'), 'weather package relation missing');

const memory = () => {
  const data = new Map();
  return {get length(){return data.size;}, key:i=>[...data.keys()][i]??null,
    getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,String(value)),
    removeItem:key=>data.delete(key)};
};
const alias = oldSkills.find(n=>Array.isArray(n.step?.source));
const progress = createLearningProgress({storage:memory(),now:()=>10000});
const exact = canonicalTaskId(alias.id);
assert.ok(progress.record(exact,'learned').ok);
assert.ok(progress.record(alias.id,'learned').ok);
assert.equal(progress.snapshot().records.size,1);
const backup = progress.exportBackup();
assert.equal(backup.ok,true);
const restored = createLearningProgress({storage:memory(),now:()=>10000});
assert.equal(restored.importBackup(backup.json).ok,true);
assert.equal(restored.importBackup(backup.json).ok,true);
assert.deepEqual([...restored.snapshot().records.keys()],[exact]);
console.log(JSON.stringify({
  checked:'V4 parity',baseline,sets:237,entries:1802,masked:{sets:7,entries:93,expectedLegacyEdges:5},
  skills:111,legacyHubs:6,verbs:152,grammar:12,legacyEdgeSignatures:expected.size,
  pilotThemes:pilot.nodes.filter(row=>row.kind==='theme').length,
  graphFiles:dataFiles,progressAlias:alias.id,progressAfterTwoImports:restored.snapshot().records.size,
},null,2));
