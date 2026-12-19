import test from 'node:test';
import assert from 'node:assert/strict';
import {stage} from '../tools/stage-study-content.mjs';
const data=entries=>[{schemaVersion:1,sets:[{id:'tag1',title:'Tag 1',zh:'第一天',area:'lernweg',entries}]}];
const card={id:'c1',type:'card',prompt:'Hallo',audio:{normal:'private.ogg'},words:[{text:'Hallo',zh:'你好',ipa:'[haˈloː]',audio:'private.ogg'}],privateToken:'not copied'};
const rights={sets:[{id:'tag1',area:'lernweg',rights:'self-authored',evidence:'Original review verified.'}]};
const listen={id:'l1',type:'listen',prompt:'Hören',options:[{text:'a'},{text:'b'}],correct:[0],audio:{normal:'private.ogg'}};
test('public stage holds unapproved sets',()=>{const r=stage(data([card]),{}, {},true);assert.equal(r.sets.length,0);assert.equal(r.report.withheld.length,1);});
test('private media pointers and irrelevant fields never leak',()=>{const r=stage(data([card]));assert.doesNotMatch(JSON.stringify(r.sets),/private|\.ogg|Token/);assert.match(JSON.stringify(r.sets),/你好/);});
test('required missing media is tracked and cannot appear in public sets',()=>{
 const r=stage(data([card,listen]),{},rights,true);assert.equal(r.report.entries,1);assert.equal(r.report.withheld[0].id,'l1');
});
test('explicit media paths are reused and outside assets rejected',()=>{
 const map={'private.ogg':'medien/lernen/voice/a.m4a'};const r=stage(data([card,listen]),map,rights,true);
 assert.equal(r.report.entries,2);assert.equal(r.usedPaths.length,1);assert.equal(r.sets[0].payload.entries[1].audio.normal,map['private.ogg']);
 assert.equal(stage(data([card]),{'private.ogg':'medien/lernen/../priv.wav'},rights,true).usedPaths.length,0);
});

test('absent sound can become an honestly labelled reading version only with source transcript',()=>{
 const r=stage(data([{...listen,transcript:['Originaler Hörtext.']}]),{},rights,true);
 const transformed=r.sets[0].payload.entries[0];
 assert.equal(transformed.type,'choice');assert.equal(transformed.passage,'Originaler Hörtext.');
 assert.equal(transformed.readingFallback,true);assert.equal('transcript' in transformed,false);
});

test('staging keeps selected-option bilingual and legacy text explanations but drops extra keys',()=>{
  const e={id:'choice',type:'choice',prompt:'Lesen',options:[{text:'Richtig',feedback:{de:'A',zh:'甲',secret:'never'}},{text:'Falsch',feedback:'B'}],correct:[1]};
  const result=stage(data([e]),{},rights,true).sets[0].payload.entries[0];
  assert.deepEqual(result.options[0].feedback,{de:'A',zh:'甲'});
  assert.equal(result.options[1].feedback,'B');
});
