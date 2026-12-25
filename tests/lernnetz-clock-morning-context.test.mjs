import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const json=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url)));
test('corrected morning lessons match retained source audio, options and day-period evidence',async()=>{
 const a=await json('uhr/inhalte/uhr/halb.json'),b=await json('uhr/inhalte/uhr/viertel-vor.json');
 const index=await json('uhr/medien/freie-uhr/index.json'),manifest=await json('uhr/medien/manifest.json');
 for(const [l,id,time,text,recording,evening,options,clip,path,digest] of [
  [a,'halb-acht','07:30','halb acht morgens','uhr-0730-normal','19:30',['07:00','08:30','07:30'],'clock-v-0908.mp3','medien/uhr/halb-acht-morgens.wav','1d13dad80f5a44af7e7fe314301d2f7186ee53d9ce8780f767777a9f916594e8'],
  [b,'viertel-vor-acht','07:45','Viertel vor acht morgens','uhr-0745-normal','19:45',['07:45','07:15','08:15'],'clock-v-0938.mp3','medien/uhr/viertel-vor-acht-morgens.wav','779662e09c52d3673f2e4cd5d0c14410475e89fdfc7dfef5c9b217e1245f0dc9']
 ]){
  assert.equal(l.id,id);assert.equal(l.time,time);assert.equal(l.de,text);
  assert.deepEqual(l.audio,{normal:recording,slow:recording,slowRate:.82});assert.deepEqual(l.options,options);
  assert.equal(index.byText[text.toLowerCase()],clip);
  assert.equal(manifest.assets[recording].path,path);assert.equal(manifest.assets[recording].sha256,digest);
  assert.ok(l.rule.de.toLowerCase().includes(text.toLowerCase())&&l.rule.de.includes(evening));
  assert.ok(l.rule.zh.includes('早上')&&l.rule.zh.includes('晚上'));
 }
});
