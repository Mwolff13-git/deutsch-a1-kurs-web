import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validateCatalogue,validateSet} from '../modules/study/model.js';
const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
const catalogue=await read('inhalte/lernen/katalog.json');
const both=new Set();let n=0;const assets=new Set();
for(const meta of validateCatalogue(catalogue)){
  const entries=validateSet(await read('inhalte/lernen/sets/'+meta.file),meta);n+=entries.length;both.add(meta.area);
  for(const e of entries){
    assert.ok(e.type!=='listen'||e.audio?.normal,'Missing listening media: '+e.id);
    for(const a of [e.audio,...(e.words??[]).map(w=>w.audio)])if(a){assets.add(a.normal);if(a.slow)assets.add(a.slow);}
    if(e.image)assets.add(e.image.path);
  }
}
assert.equal(both.size,2,'Both learning areas must be populated');
const manifest=await read('medien/lernmedien.json');const entries=Object.values(manifest.assets??{});const byPath=new Map(entries.map(x=>[x.path,x]));
assert.equal(entries.length,byPath.size,'Duplicate media manifest paths');assert.equal(assets.size,byPath.size,'Unexpected media inventory count');
for(const f of assets){
  assert.match(f,/^medien\/lernen\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:wav|mp3|m4a|ogg|png|jpe?g|webp)$/i);
  const resolved=path.resolve(f),st=await fs.lstat(resolved);assert.ok(st.isFile()&&!st.isSymbolicLink()&&st.size>44,f);
  const exact=byPath.get(f), d=await fs.readFile(resolved);assert.equal(d.length,exact?.bytes,f);assert.equal(createHash('sha256').update(d).digest('hex'),exact.sha256,f);
}
for(const file of await fs.readdir('modules/study')){
  if(!file.endsWith('.js'))continue;
  const body=await fs.readFile('modules/study/'+file,'utf8');
  assert.doesNotMatch(body,/MediaRecorder|getUserMedia|RTCPeerConnection|SpeechRecognition|speechSynthesis|WebView|android\.bridge/);
}
console.log('PASS',catalogue.sets.length,'topics',n,'entries',assets.size,'media files');
