import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {readingSituations} from '../modules/study/skill-situations.js';
import {listeningTransfers} from '../modules/study/skill-listening-transfers.js';

const read=Object.values(readingSituations).flat();
const hear=Object.values(listeningTransfers).flat();
const pinned=p=>readFileSync(new URL('../'+p,import.meta.url));
test('seven situations have unique routes, meaningful connections and exact bilingual answer keys',()=>{
 const net=createNetwork(), entries=[...hear,...read];
 const keys=['16 Uhr, in der Eingangshalle.','An der Ampel links. Die Post liegt rechts.','Montag um 15 Uhr passt mir.','Sonntag um 10 Uhr kommen und zwei Äpfel mitbringen.','Mit Jacke und Kassenbon zum Service rechts gehen.','Vor der Apotheke.','In Raum 21, mit dem Ausweis.'];
 assert.equal(read.length,4);assert.equal(hear.length,3);
 assert.equal(new Set(entries.map(x=>x.id)).size,7);
 entries.forEach(({id,entry,from},i)=>{
  assert.equal(entry.correct.length,1);
  assert.equal(entry.options[entry.correct[0]].text,keys[i]);
  assert.equal(new Set(entry.options.map(o=>o.text)).size,3);
  assert.ok(entry.zh&&entry.options.every(o=>o.zh)&&entry.feedback.de&&entry.feedback.zh);
  assert.ok(net.nodes.some(n=>n.id===id&&n.href));
  assert.ok(from.length>=2&&from.every(a=>net.edges.some(e=>e.a===a&&e.b===id&&e.kind==='relation')));
 });
});
test('each new listening question uses intact normal and slow original WAVs and verified transcript',()=>{
 for (const {entry,audioSource:[set,id]} of hear){
  const original=JSON.parse(pinned('inhalte/lernen/sets/'+set+'.json')).entries.find(e=>e.id===id);
  assert.deepEqual(entry.audio,original.audio);
  assert.deepEqual(entry.transcript,original.transcript);
  for(const path of Object.values(entry.audio)){
   const wav=pinned(path);
   assert.equal(wav.toString('ascii',0,4),'RIFF');
   assert.equal(createHash('sha256').update(wav).digest('hex'),path.split('/').at(-1).slice(0,-4));
  }
 }
});
