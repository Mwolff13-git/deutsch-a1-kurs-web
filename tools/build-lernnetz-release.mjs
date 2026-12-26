import {createHash} from 'node:crypto';
import {mkdir, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {posix as path} from 'node:path';
import {loadRelease} from './lernnetz-release-loader.mjs';

const root = new URL(process.argv.includes('--pages-root') ? '../' : '../dist/', import.meta.url);
const check = process.argv.includes('--check');
const namespace = '_lernnetz';
// Preserve currently public and already reviewed release bytes in their immutable URLs.
const retainedPublicReleases = new Set(['6ad09c41346eb6cb33d5e33b','4acdf89a183fa6e403116742','719f86170aba16c5265eea59','04e8152b3790f11a3f557af4','7523c28722bf0a928b9ee4f3','8ea35f0df676e70a083e11a9','fd98db414e98a112a7c1d57b','5e398575aa0fe9cb1ad02a16','fb92f76a568b57885eaa1aee','03a80333b2f279e1b748b962','892d26d311fc49265c399f17','0d71f2496a16252ad0e68f7c']);
const marker = /<!-- lernnetz-release:start -->[\s\S]*?<!-- lernnetz-release:end -->\n?/g;
const releaseToken = '{{lernnetz-release}}';
const entryPages = ['index.html', 'faehigkeiten-baum.html', 'verben/index.html','uhr/index.html'];
const sourceDirectories = ['modules/study', 'inhalte/lernen', 'verben/modules', 'verben/data','uhr/modules','uhr/inhalte','uhr/medien'];
const files = new Map();
const pages = new Map();

const read = file => readFile(new URL(file, root));

async function collect(directory) {
  const entries = await readdir(new URL(directory, root), {withFileTypes: true});
  for (const entry of entries) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await collect(file);
    else if (/\.(?:js|css|json|txt)$/.test(file)) await add(file);
  }
}

async function add(file) {
  if (files.has(file)) return;
  let data = await read(file);
  if (file.endsWith('.js')) {
    // A release has one module instance per path. Older query strings are redundant inside it.
    const imports = /((?:\bfrom\s*|\bimport\s*|\bimport\(\s*)(['"])(?:\.\.?\/)[^\s'"?#]+\.js)\?[^\s'"]+\2/g;
    data = Buffer.from(data.toString().replace(imports, '$1$2'));
  }
  files.set(file, data);
}

function sourcePath(page, relative) {
  const file = path.join(path.dirname(page), relative.split(/[?#]/, 1)[0]);
  if (!/^\.{1,2}\//.test(relative) || file.startsWith('../')) {
    throw Error(`Unexpected asset URL in ${page}: ${relative}`);
  }
  return file;
}

for (const directory of sourceDirectories) await collect(directory);
for (const file of ['verben/audio-player.js', 'verben/audio-manifest.js', 'verben/catalog-index.json']) {
  await add(file);
}

for (const page of entryPages) {
  const prefix = page.includes('/') ? '../' : './';
  const css = new Set();
  const scripts = new Set();
  const template = (await read(page)).toString().replace(marker, '')
    .replace(/<link rel="stylesheet" href="([^"]+)"(?: data-release-style="([^"]+)")?>/g, (_, href, previous) => {
      const file = previous ?? sourcePath(page, href);
      css.add(file);
      return `<link rel="stylesheet" href="${prefix}${namespace}/${releaseToken}/${file}" data-release-style="${file}">`;
    })
    .replace(/<script\b([^>]*\bsrc="([^"]+)"[^>]*)><\/script>/g, (_, attributes, src) => {
      const file = sourcePath(page, src);
      const type = attributes.includes('type="module"') ? 'module' : 'script';
      return `<script type="application/lernnetz-${type}" data-release-script="${file}"></script>`;
    })
    .replace(/data-release-script="([^"]+)"/g, (attribute, file) => {
      scripts.add(file);
      return attribute;
    });
  if (!css.size || !scripts.size) throw Error(`No release assets found in ${page}`);
  for (const file of [...css, ...scripts]) await add(file);
  pages.set(page, {prefix, template});
}

const loader = loadRelease.toString();
const digest = createHash('sha256');
function include(file, data) {
  digest.update(file).update('\0').update(String(Buffer.byteLength(data))).update('\0').update(data);
}
for (const file of [...files.keys()].sort()) include(file, files.get(file));
for (const [file, {template}] of pages) include(file, template);
include('release-loader', loader);
const version = digest.digest('hex').slice(0, 24);
const manifestFile = 'lernnetz-release.json';
const versionName = /^[a-f0-9]{24}$/;
const deployed = await read(manifestFile).then(data => JSON.parse(data), () => null).catch(() => null);
const snapshots = await readdir(new URL(namespace + '/', root), {withFileTypes: true})
  .catch(error => { if (error.code === 'ENOENT') return []; throw error; });
const existing = new Set(snapshots.filter(entry => entry.isDirectory() && versionName.test(entry.name))
  .map(entry => entry.name));
const predecessor = deployed?.version === version ? deployed.previous : deployed?.version;
const previous = typeof predecessor === 'string' && predecessor !== version
  && versionName.test(predecessor) && existing.has(predecessor) ? predecessor : null;
const manifest = JSON.stringify(previous ? {version, previous} : {version}) + '\n';

for (const [page, {prefix, template}] of pages) {
  const bootstrap = `<!-- lernnetz-release:start -->\n<script type="module">\nconst loadRelease = ${loader};\n`
    + `void loadRelease('${version}', new URL('${prefix}', import.meta.url));\n</script>\n<!-- lernnetz-release:end -->\n`;
  files.set(page, Buffer.from(template.replaceAll(releaseToken, version).replace('</body>', bootstrap + '</body>')));
}
files.set(manifestFile, Buffer.from(manifest));

async function save(file, data) {
  if (check) {
    const existing = await read(file).catch(() => null);
    if (!existing?.equals(data)) throw Error(`Stale or missing release file: ${file}`);
  } else {
    const target = new URL(file, root);
    await mkdir(new URL('./', target), {recursive: true});
    await writeFile(target, data);
  }
}

const canonical = new Set([...entryPages, manifestFile]);
for (const [file, data] of files) {
  if (!canonical.has(file)) await save(`${namespace}/${version}/${file}`, data);
}
for (const file of canonical) await save(file, files.get(file));
for (const id of existing) {
  if (id === version || id === previous || retainedPublicReleases.has(id)) continue;
  if (check) throw Error(`Stale release snapshot: ${id}`);
  await rm(new URL(`${namespace}/${id}/`, root), {recursive: true, force: true});
}
console.log(`Lernnetz ${version} (${check ? 'verified' : 'generated'})`);
