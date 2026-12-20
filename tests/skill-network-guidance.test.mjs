import assert from 'node:assert/strict';
import test from 'node:test';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {entryQuestions,evaluateEntry,explainEdge,recommendNext} from '../modules/study/skill-network-guidance.js';
import {progressSnapshot} from '../modules/study/skill-network-progress.js';

const net=createNetwork();
const entryAnswers=Object.fromEntries(entryQuestions.map(q=>[q.id,q.correct]));
test('starts with foundations even when browser storage is inaccessible',()=>{
  const storage={getItem(){throw new Error('blocked')}};
  assert.equal(recommendNext(net,progressSnapshot(storage)).node.id,'grundlagen-name');
  assert.equal(recommendNext(net,{constructor:'attempted','fake':'attempted'}).node.id,'grundlagen-name');
});
test('an attempted appointment points back to its real unpracticed half-hour foundation',()=>{
  const snapshot=Object.freeze({'organisation-transfer-arztzeit':'attempted'});
  const advice=recommendNext(net,snapshot);
  assert.equal(advice.node.href,'#lernweg/pilot-zug/halb');
  assert.equal(advice.returnTo.id,'organisation-transfer-arztzeit');
  assert.equal(recommendNext(net,{...snapshot,'zug-halb':'correct'}).node.id,advice.returnTo.id);
});
test('previous self-check permits a sequence suggestion, not a correctness claim',()=>{
  const advice=recommendNext(net,{'grundlagen-name':'reviewed'});
  assert.equal(advice.node.id,'grundlagen-herkunft');
  assert.doesNotMatch(advice.reason[0],/richtig|bestanden/i);
});
test('every real edge type has bilingual reasons and ab/bis is explained concretely',()=>{
  assert.ok(net.edges.some(e=>e.a==='organisation-zeitangaben'&&e.b==='einkaufen-transfer-abholen'));
  assert.match(explainEdge({a:'organisation-zeitangaben',b:'einkaufen-transfer-abholen',kind:'relation'}).reason[0],/„ab“ und „bis“.*abholen/);
  for(const edge of net.edges){
    for(const field of ['label','reason'])assert.equal(explainEdge(edge)[field].filter(Boolean).length,2);
  }
});
test('entry check is optional, priorities run from simple to transfer, and inputs stay unchanged',()=>{
  assert.equal(evaluateEntry({},net.nodes),null);
  assert.equal(evaluateEntry({...entryAnswers,'halb':99},net.nodes),null);
  const outcomes=['grundlagen-volle-stunde','zug-halb','zug-abfahrt-lesen'];
  entryQuestions.forEach((q,i)=>{
    const bad=Object.freeze({...entryAnswers,[q.id]:(q.correct+1)%q.options.length});
    assert.equal(evaluateEntry(bad,net.nodes).node.id,outcomes[i]);
  });
  assert.equal(evaluateEntry(Object.freeze(entryAnswers),net.nodes).node.href,'#lernweg/pilot-zug/gleiswechsel-lesen');
});
