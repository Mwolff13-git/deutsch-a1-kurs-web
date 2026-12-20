import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {groupPractice} from '../modules/study/module-directory.js';
const source=JSON.parse(fs.readFileSync(new URL('../inhalte/lernen/katalog.json',import.meta.url),'utf8'));
test('the 14 modules come first and every exercise set remains reachable exactly once',()=>{
  const practice=source.sets.filter(x=>x.area==='ueben');
  const groups=groupPractice(practice);
  assert.equal(groups.keys().next().value,'modul');
  assert.equal(groups.get('modul').length,14);
  assert.deepEqual(groups.get('modul').map(x=>x.id),practice.filter(x=>x.track==='modul').map(x=>x.id));
  const listed=[...groups.values()].flat();
  assert.equal(listed.length,practice.length);
  assert.deepEqual(new Set(listed.map(x=>x.id)),new Set(practice.map(x=>x.id)));
  for(const set of groups.get('modul')){
    const data=JSON.parse(fs.readFileSync(new URL('../inhalte/lernen/sets/'+set.file,import.meta.url),'utf8'));
    assert.equal(data.entries.length,set.count);
  }
});
