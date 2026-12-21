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
  const version = async () => JSON.parse(await read('lernnetz-release.json')).version;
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
  assert.deepEqual(await readdir(join(dist, '_lernnetz')), [second]);
  for (const file of ['index.html', 'faehigkeiten-baum.html', 'verben/index.html']) {
    const html = await read(file);
    assert.match(html, new RegExp(`_lernnetz/${second}/`));
    assert.match(html, new RegExp(`void loadRelease\\('${second}'`));
    assert.doesNotMatch(html, /<script[^>]+src=/);
  }
  run('--check');
});

function simulate({version = 'fresh', retry = false, stylesheet = true} = {}) {
  const url = new URL(graphURL);
  if (retry) url.searchParams.set('lernnetz-neu', '1');
  const replaced = [], cleaned = [], listeners = new Map(), alerts = [], imports = [];
  const createElement = tag => ({
    tag, children: [], attributes: {}, events: new Map(),
    setAttribute(name, value) { this.attributes[name] = value; },
    append(...children) { this.children.push(...children); },
    addEventListener(name, listener) { this.events.set(name, listener); },
    focus() { this.focused = true; },
  });
  const browser = {
    location: {href: url.href, replace: url => replaced.push(new URL(url))},
    history: {state: {}, replaceState: (_, title, url) => cleaned.push(new URL(url))},
    document: {
      body: {prepend: node => alerts.push(node)},
      createElement,
      querySelectorAll(selector) {
        return selector === '[data-release-style]' ? [{sheet: stylesheet}]
          : [{dataset: {releaseScript: 'modules/study/app.js'}, type: 'application/lernnetz-module'}];
      },
    },
    fetch: async (url, options) => {
      assert.equal(url.href, new URL('lernnetz-release.json', base).href);
      assert.equal(options.cache, 'no-store');
      return {ok: true, json: async () => ({version})};
    },
    addEventListener: (event, listener) => listeners.set(event, listener),
  };
  const importModule = async url => { imports.push(url); return {}; };
  return {browser, importModule, replaced, cleaned, alerts, imports, listeners};
}

test('a version mismatch retries once and preserves the active route', async () => {
  const sim = simulate({version: 'new'});
  await loadRelease('old', base, sim.browser, sim.importModule);
  assert.equal(sim.imports.length, 0);
  assert.equal(sim.replaced.length, 1);
  const [retry] = sim.replaced;
  assert.equal(retry.pathname, graphURL.pathname);
  assert.equal(retry.searchParams.get('folge'), 'zug');
  assert.ok(retry.searchParams.get('lernnetz-neu'));
  assert.equal(retry.hash, graphURL.hash);
});

test('a failed second attempt offers a bilingual, keyboard-accessible reload', async () => {
  const sim = simulate({retry: true, stylesheet: false});
  await loadRelease('fresh', base, sim.browser, sim.importModule);
  assert.equal(sim.replaced.length, 0);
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
  await loadRelease('fresh', base, sim.browser, sim.importModule);
  assert.deepEqual(sim.imports, [new URL('_lernnetz/fresh/modules/study/app.js', base).href]);
  assert.equal(sim.cleaned[0].href, graphURL.href);
  const unavailable = sim.listeners.get('lernnetz-release-unavailable');
  unavailable();
  unavailable();
  assert.equal(sim.alerts.length, 1);
  assert.equal(sim.replaced.length, 0);
});
