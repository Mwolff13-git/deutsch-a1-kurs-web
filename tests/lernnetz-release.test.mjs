import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {loadRelease} from '../tools/lernnetz-release-loader.mjs';

const originalTools = new URL('../tools/', import.meta.url);
const base = new URL('https://example.test/pilot/');
const graphURL = new URL('faehigkeiten-baum.html?folge=zug#faehigkeiten/zug/folge', base);

test('release snapshots are reproducible and advance together when content changes', async t => {
  const fixture = await mkdtemp(join(tmpdir(), 'lernnetz-release-'));
  t.after(() => rm(fixture, {recursive: true, force: true}));
  const dist = join(fixture, 'dist');
  const tools = join(fixture, 'tools');
  await mkdir(tools);
  for (const tool of ['build-lernnetz-release.mjs', 'lernnetz-release-loader.mjs']) {
    await cp(new URL(tool, originalTools), join(tools, tool));
  }
  const write = async (file, data) => {
    const segments = file.split('/');
    await mkdir(join(dist, ...segments.slice(0, -1)), {recursive: true});
    await writeFile(join(dist, file), data);
  };
  const read = file => readFile(join(dist, file), 'utf8');
  const page = (style, script) => `<head><link rel="stylesheet" href="./${style}"></head>`
    + `<body><script type="module" src="./${script}?v=old"></script></body>`;
  const source = new Map([
    ['index.html', page('study.css', 'modules/study/app.js')],
    ['faehigkeiten-baum.html', page('study.css', 'modules/study/app.js')],
    ['verben/index.html', page('modules/verb.css', 'modules/verb.js').replace('</head>',
      '<link rel="stylesheet" href="../study.css"></head>')],
    ['uhr/index.html',page('styles.css','modules/clock.js')],
    ['uhr/styles.css','body {}'],
    ['uhr/modules/clock.js','export const clock=true;'],
    ['uhr/inhalte/module.json','{}'],
    ['uhr/medien/manifest.json','{}'],
    ['study.css', 'body {}'],
    ['modules/study/app.js', "import {dep} from './dep.js?v=first';"],
    ['modules/study/dep.js', 'export const dep = 1;'],
    ['inhalte/lernen/lernnetz-suche.json', '["abfahren"]'],
    ['inhalte/lernen/sets/zug.json', '{"id":"zug"}'],
    ['verben/modules/verb.css', 'body {}'],
    ['verben/modules/verb.js', 'export const verb = true;'],
    ['verben/data/catalog.json', '{}'],
    ['verben/catalog-index.json', '{}'],
    ['verben/audio-manifest.js', ''],
    ['verben/audio-player.js', ''],
  ]);
  await Promise.all([...source].map(([file, data]) => write(file, data)));

  const build = (...args) => spawnSync(process.execPath, [join(tools, 'build-lernnetz-release.mjs'), ...args], {encoding: 'utf8'});
  const run = (...args) => {
    const result = build(...args);
    assert.equal(result.status, 0, result.stderr);
  };
  const manifest = async () => JSON.parse(await read('lernnetz-release.json'));
  const version = async () => (await manifest()).version;
  const versions = async () => (await readdir(join(dist, '_lernnetz'))).sort();
  run();
  const first = await version();
  run('--check');
  run();
  assert.equal(await version(), first);
  assert.equal(await read(`_lernnetz/${first}/modules/study/app.js`), "import {dep} from './dep.js';");
  assert.equal(await read(`_lernnetz/${first}/inhalte/lernen/lernnetz-suche.json`), '["abfahren"]');

  await write('inhalte/lernen/sets/zug.json', '{"id":"zug","title":"Zug fahren"}');
  const stale = build('--check');
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /Stale or missing release file/);
  run();
  const second = await version();
  assert.notEqual(second, first);
  assert.deepEqual(await manifest(), {version: second, previous: first});
  assert.deepEqual(await versions(), [first, second].sort());
  assert.equal(await read(`_lernnetz/${first}/inhalte/lernen/sets/zug.json`), '{"id":"zug"}');
  assert.equal(await read(`_lernnetz/${second}/inhalte/lernen/sets/zug.json`), '{"id":"zug","title":"Zug fahren"}');
  for (const file of ['index.html', 'faehigkeiten-baum.html', 'verben/index.html','uhr/index.html']) {
    const html = await read(file);
    assert.match(html, new RegExp(`_lernnetz/${second}/`));
    assert.match(html, new RegExp(`void loadRelease\\('${second}'`));
    assert.doesNotMatch(html, /<script[^>]+src=/);
  }
  run('--check');
  run();
  assert.deepEqual(await manifest(), {version: second, previous: first});
  await write('modules/study/dep.js', 'export const dep = 2;');
  run();
  const third = await version();
  assert.deepEqual(await manifest(), {version: third, previous: second});
  assert.deepEqual(await versions(), [second, third].sort());
  assert.equal(await read(`_lernnetz/${second}/modules/study/dep.js`), 'export const dep = 1;');
  run('--check');
  await write('_lernnetz/' + 'e'.repeat(24) + '/file.txt', 'orphan');
  assert.match(build('--check').stderr, /Stale release snapshot/);
  run();
  assert.deepEqual(await versions(), [second, third].sort());
  await rm(join(dist, '_lernnetz', second), {recursive: true});
  assert.match(build('--check').stderr, /Stale or missing release file: lernnetz-release.json/);
});

const fresh = 'a'.repeat(24);
const old = 'b'.repeat(24);
const relativeEntry = 'modules/study/app.js';
const shieldEntry = 'modules/study/exam-page-shield.js';
const styleURL = version => new URL(`_lernnetz/${version}/study.css`, base).href;
const entryURL = (version, path = relativeEntry) => new URL(`_lernnetz/${version}/${path}`, base).href;

function simulate({
  pinned = fresh, live = fresh, retry = false, stylesheet = true, wrongCSS = false,
  offline = false, failedPath, guarded = false,
  paths = guarded ? [shieldEntry, relativeEntry] : [relativeEntry],
} = {}) {
  const url = new URL(graphURL);
  if (retry) url.searchParams.set('lernnetz-neu', '1');
  const replaced = [], cleaned = [], listeners = new Map(), alerts = [], imports = [];
  const fetches = [];
  const createElement = tag => ({
    tag, children: [], attributes: {}, events: new Map(),
    setAttribute(name, value) { this.attributes[name] = value; },
    append(...children) { this.children.push(...children); },
    addEventListener(name, listener) { this.events.set(name, listener); },
    focus() { this.focused = true; },
  });
  const body = Object.assign(createElement('body'), {prepend: node => alerts.push(node)});
  if (guarded) body.setAttribute('data-exam-blocked', '');
  const browser = {
    location: {href: url.href, replace: url => replaced.push(new URL(url))},
    history: {state: {}, replaceState: (_, title, url) => cleaned.push(new URL(url))},
    document: {
      body,
      createElement,
      querySelector(selector) { return selector === '[data-exam-shield]' && guarded ? {} : null; },
      querySelectorAll(selector) {
        return selector === '[data-release-style]' ? [{
          sheet: stylesheet, href: styleURL(wrongCSS ? old : pinned), dataset: {releaseStyle: 'study.css'},
        }] : paths.map(path => ({dataset: {releaseScript: path}, type: 'application/lernnetz-module'}));
      },
    },
    fetch: async url => {
      fetches.push(url.href);
      if (offline) throw Error('Deployment pointer unavailable');
      return {ok: true, json: async () => ({version: live})};
    },
    addEventListener: (event, listener) => listeners.set(event, listener),
  };
  const importModule = async url => {
    imports.push(url);
    if (failedPath && url.endsWith(failedPath)) throw Error('Versioned asset unavailable');
    return {};
  };
  return {browser, importModule, replaced, cleaned, alerts, imports, listeners, fetches};
}

test('cached HTML loads only its pinned prior release after the deployment pointer changes', async () => {
  const sim = simulate({pinned: old, live: fresh});
  await loadRelease(old, base, sim.browser, sim.importModule);
  assert.deepEqual(sim.imports, [entryURL(old)]);
  assert.deepEqual(sim.replaced, []);
  assert.deepEqual(sim.fetches, []);
  assert.equal(sim.listeners.has('pageshow'), false);
});

test('a temporary manifest outage does not block a coherent release', async () => {
  const sim = simulate({offline: true});
  await loadRelease(fresh, base, sim.browser, sim.importModule);
  assert.deepEqual(sim.imports, [entryURL(fresh)]);
  assert.deepEqual(sim.fetches, []);
  assert.deepEqual(sim.replaced, []);
});

test('a missing pinned asset retries once and preserves the active route', async () => {
  const sim = simulate({pinned: old, live: fresh, failedPath: relativeEntry});
  await loadRelease(old, base, sim.browser, sim.importModule);
  assert.deepEqual(sim.imports, [entryURL(old)]);
  assert.equal(sim.replaced.length, 1);
  const [retry] = sim.replaced;
  assert.equal(retry.pathname, graphURL.pathname);
  assert.equal(retry.searchParams.get('folge'), 'zug');
  assert.ok(retry.searchParams.get('lernnetz-neu'));
  assert.equal(retry.hash, graphURL.hash);
  sim.listeners.get('lernnetz-release-unavailable')();
  assert.equal(sim.replaced.length, 1);
});

test('a mixed stylesheet or off-origin/script traversal path cannot start the release', async () => {
  for (const opts of [{wrongCSS: true}, {paths: ['../replacement.js']},
    {paths: ['https://another.test/replacement.js']}]) {
    const sim = simulate(opts);
    await loadRelease(fresh, base, sim.browser, sim.importModule);
    assert.deepEqual(sim.imports, []);
    assert.equal(sim.replaced.length, 1);
  }
  const sim = simulate();
  await loadRelease(fresh, new URL('https://another.test/pilot/'), sim.browser, sim.importModule);
  assert.deepEqual(sim.imports, []);
  assert.equal(sim.replaced[0].origin, graphURL.origin);
});

test('a failed second attempt offers a bilingual, keyboard-accessible reload', async () => {
  const sim = simulate({retry: true, stylesheet: false});
  await loadRelease(fresh, base, sim.browser, sim.importModule);
  assert.equal(sim.replaced.length, 0);
  assert.equal(sim.cleaned.length, 0);
  assert.equal(sim.alerts.length, 1);
  const [message, button] = sim.alerts[0].children;
  assert.equal(sim.alerts[0].attributes.role, 'alert');
  assert.equal(message.children[0].lang, 'zh-Hans');
  assert.equal(button.focused, true);
  button.events.get('click')();
  assert.equal(sim.replaced.length, 1);
});

test('successful retry opens the exact snapshot and stays safe if a lazy file fails', async () => {
  const sim = simulate({retry: true});
  await loadRelease(fresh, base, sim.browser, sim.importModule);
  assert.deepEqual(sim.imports, [entryURL(fresh)]);
  assert.equal(sim.cleaned[0].href, graphURL.href);
  const unavailable = sim.listeners.get('lernnetz-release-unavailable');
  unavailable();
  unavailable();
  assert.equal(sim.alerts.length, 1);
  assert.equal(sim.replaced.length, 0);
});

test('retained releases load the exam shield first; an unavailable or misplaced shield leaves the page blocked', async () => {
  const sim = simulate({guarded: true, pinned: old, live: fresh});
  await loadRelease(old, base, sim.browser, sim.importModule);
  assert.deepEqual(sim.imports, [entryURL(old, shieldEntry), entryURL(old)]);
  assert.ok(Object.hasOwn(sim.browser.document.body.attributes, 'data-exam-blocked'));
  for (const opts of [{failedPath: shieldEntry}, {paths: [relativeEntry, shieldEntry]}, {paths: []}]) {
    const failed = simulate({guarded: true, retry: true, ...opts});
    await loadRelease(fresh, base, failed.browser, failed.importModule);
    assert.deepEqual(failed.imports, opts.failedPath ? [entryURL(fresh, shieldEntry)] : []);
    assert.ok(Object.hasOwn(failed.browser.document.body.attributes, 'data-exam-blocked'));
    assert.equal(failed.alerts.length, 1);
    assert.deepEqual(failed.replaced, []);
  }
});

test('startup retry cleanup preserves navigation changes made during module startup', async () => {
  const sim = simulate({retry:true});
  const latest=new URL(sim.browser.location.href);
  latest.searchParams.set('netz-gesten','b');latest.hash='#lernweg/pilot-zug';
  await loadRelease(fresh,base,sim.browser,async url=>{
    const value=await sim.importModule(url);
    sim.browser.location.href=latest.href;
    return value;
  });
  latest.searchParams.delete('lernnetz-neu');
  assert.equal(sim.cleaned[0].href,latest.href);
});
