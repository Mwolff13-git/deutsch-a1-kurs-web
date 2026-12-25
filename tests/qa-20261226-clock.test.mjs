import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validateClockAudioIndex} from '../uhr/modules/free-clock-audio.js';
import {makeTimePool,selectTimeRound} from '../uhr/modules/clock-practice-model.js';
import {loadClockDialogData,validateClockDialogData} from '../uhr/tools/validate-clock-dialog-data.mjs';

const clockRoot=new URL('../uhr/',import.meta.url);
const raw=await readFile(new URL('medien/freie-uhr/index.json',clockRoot));
const index=JSON.parse(raw);

test('M04: exact 3,674 mappings validated, incomplete and malformed maps rejected',()=>{
 assert.equal(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),'f263daf82fdcf8a966f70daa558f95f2575d06ef');
 assert.equal(Object.keys(validateClockAudioIndex(index).byText).length,3674);
 const partial={version:1,source:index.source,byText:{'null uhr':index.byText['null uhr']}};
 assert.throws(()=>validateClockAudioIndex(partial),/incomplete clock audio index/);
 for(const mutate of [
   x=>delete x.byText['null uhr'],
   x=>{delete x.byText['null uhr'];x.byText['invented']='clock-99999.mp3'},
   x=>x.byText['null uhr']='../private.mp3',
   x=>x.byText['null uhr']=x.byText['eins'],
   x=>x.source='unreviewed',
 ]){const altered=structuredClone(index);mutate(altered);assert.throws(()=>validateClockAudioIndex(altered));}
 for(const level of [1,2,3])for(const mode of ['listen-set','time-expression']){
  const pool=makeTimePool(validateClockAudioIndex(index),level,mode);
  for(const count of [6,10])for(const seed of [.01,.2,.7,.99])assert.equal(selectTimeRound(pool,count,()=>seed).length,count);
 }
});

test('M04: a valid-looking partial HTTP response never populates cache; fresh retry succeeds',async t=>{
 const {loadClockAudio}=await import('../uhr/modules/free-clock-audio.js?qa-m04');
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);
 let calls=0;
 globalThis.fetch=async(_,options)=>{
  assert.equal(options.cache,'no-store');
  return Response.json(++calls===1?{version:1,source:index.source,byText:{'null uhr':index.byText['null uhr']}}:index);
 };
 await assert.rejects(loadClockAudio(),/incomplete clock audio index/);
 const recovered=await loadClockAudio();
 assert.deepEqual(recovered,index);
 assert.ok(Object.isFrozen(recovered.byText));
 assert.equal(await loadClockAudio(),recovered);
 assert.equal(calls,2);
});

test('M03: every item keeps its bound Chinese transcript, bilingual title, kind and learning level',()=>{
 const [data,course,google]=loadClockDialogData();
 assert.deepEqual(validateClockDialogData(data,course,google),{stimuli:23,questions:56,levels:[4,5,14]});
 for(const [mutate,expected] of [
  [i=>i.transcript.zh+='变更',/reviewed Chinese transcript mismatch/],
  [i=>i.title.zh+='新标题',/reviewed title mismatch/],
  [i=>i.title.de+=' geändert',/reviewed title mismatch/],
  [i=>i.kind=i.kind==='notice'?'dialogue':'notice',/reviewed kind mismatch/],
  [i=>i.level=i.level%3+1,/reviewed level mismatch/],
 ])for(let i=0;i<data.stimuli.length;i++){
  const changed=structuredClone(data);mutate(changed.stimuli[i]);
  assert.throws(()=>validateClockDialogData(changed,course,google,{verifyLocal:false}),expected);
 }
});

import {audioControl} from '../modules/study/audio.js';
class Element extends EventTarget{
 constructor(tag){super();this.tag=tag;this.children=[];this.dataset={};this.src='';this.disabled=false;this.currentTime=0;this.playbackRate=1;this.paused=true;this.ended=false;this.playCount=0;}
 append(...nodes){this.children.push(...nodes);}
 setAttribute(){}
 removeAttribute(key){if(key==='src')this.src='';}
 load(){}
 pause(){this.paused=true;}
 play(){this.playCount++;this.paused=false;this.ended=false;this.dispatchEvent(new Event('play'));return Promise.resolve();}
 end(){this.ended=true;this.dispatchEvent(new Event('ended'));}
 click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
 find(tag,start=''){
  if(this.tag===tag&&(this.textContent??'').startsWith(start))return this;
  for(const item of this.children){const found=item.find?.(tag,start);if(found)return found;}
 }
}
const tick=()=>new Promise(r=>setImmediate(r));
function fakeAudio(t,fetcher){
 const document=new EventTarget();document.createElement=tag=>new Element(tag);
 const keys={document,fetch:fetcher};const previous={};
 for(const [key,val] of Object.entries(keys)){previous[key]=Object.getOwnPropertyDescriptor(globalThis,key);Object.defineProperty(globalThis,key,{value:val,configurable:true,writable:true});}
 const urls=new Map(),revoked=[];let generation=0;
 const originalCreate=URL.createObjectURL,originalRevoke=URL.revokeObjectURL;
 URL.createObjectURL=blob=>{const url='blob:fake/'+(++generation);urls.set(url,blob);return url;};
 URL.revokeObjectURL=url=>revoked.push(url);
 const dispose=[];
 t.after(()=>{dispose.forEach(f=>f());URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke;for(const [key,desc] of Object.entries(previous)){if(desc)Object.defineProperty(globalThis,key,desc);else delete globalThis[key];}});
 return {document,dispose,urls,revoked};
}
const wav=h=>'medien/lernen/'+h+'.wav';
const pairs=[
 ['56b64985d57f2645f719d503975ef89913d5bb80cdeca1f3777473787e004899','99482e650c37b7164f18babb609a8ffdd13fbe6b2997efce4049280c84ec0629'],
 ['62fb002078e03ad24adf7fbd542801b71c5ce10512abeac7b14440fccde9c330','a716663b60d3ae023db98b139f3e490f61bf7c6cbc95cac6951ea2c03763c9ab']
];
test('M02: only the two cited source pairs use normal exact bytes at pitch-preserving 0.82 rate',async t=>{
 const fetched=[],env=fakeAudio(t,async url=>{
  const name=new URL(url).pathname.split('/').at(-1);fetched.push(name);
  return new Response(await readFile(new URL('../medien/lernen/'+name,import.meta.url)),{headers:{'content-type':'audio/wav'}});
 });
 for(const [normal,slow] of pairs){
  let completed=0;
  const el=audioControl({normal:wav(normal),slow:wav(slow)},env.dispose,()=>completed++,{completeWithSlowClip:true});
  const player=el.find('audio'),slowButton=el.find('button','Langsam'),normalButton=el.find('button','Anhören');
  for(let i=0;i<100&&slowButton.disabled;i++)await new Promise(r=>setTimeout(r,10));
  assert.equal(slowButton.disabled,false);slowButton.click();await tick();
  assert.equal(player.playbackRate,.82);assert.equal(player.preservesPitch,true);
  assert.equal(createHash('sha256').update(Buffer.from(await env.urls.get(player.src).arrayBuffer())).digest('hex'),normal);
  player.end();assert.equal(completed,0,'slowed normal must never count as native slow completion');
  normalButton.click();assert.equal(player.playbackRate,1);player.end();assert.equal(completed,1);
 }
 assert.deepEqual(fetched,pairs.map(p=>p[0]+'.wav'));
});

test('S08/X02: explicit retry cue, native invalid-media error releases cached blob once, no silent auto-start and fresh refetch',async t=>{
 let calls=0,completion=0;const cacheModes=[];
 const env=fakeAudio(t,async(_,options)=>{
  cacheModes.push(options.cache);
  if(++calls===1)return new Response('',{status:503});
  if(calls===2)return new Response(new Uint8Array([0]),{headers:{'content-type':'audio/wav'}});
  return new Response(await readFile(new URL('../'+wav(pairs[0][0]),import.meta.url)),{headers:{'content-type':'audio/wav'}});
 });
 const el=audioControl({normal:wav(pairs[0][0])},env.dispose,()=>completion++,{normalOnly:true});
 const player=el.find('audio'),play=el.find('button','Anhören'),status=el.find('p');
 for(let i=0;i<100&&play.disabled;i++)await new Promise(r=>setTimeout(r,10));assert.match(status.textContent,/konnte nicht geladen/);assert.equal(play.disabled,false);
 play.click();for(let i=0;i<100&&play.disabled;i++)await new Promise(r=>setTimeout(r,10));assert.match(status.textContent,/Audio bereit.*erneut/);assert.equal(player.playCount,0);
 play.click();await tick();assert.equal(player.playCount,1);
 const invalid=player.src;player.dispatchEvent(new Event('error'));player.dispatchEvent(new Event('error'));
 assert.deepEqual(env.revoked,[invalid]);assert.equal(completion,0);assert.equal(player.paused,true);
 play.click();for(let i=0;i<100&&play.disabled;i++)await new Promise(r=>setTimeout(r,10));
 assert.equal(calls,3);assert.match(status.textContent,/Audio bereit.*erneut/);assert.equal(player.playCount,1);
 assert.deepEqual(cacheModes,[undefined,'no-store','no-store']);
 play.click();await tick();assert.notEqual(player.src,invalid);assert.equal(player.playCount,2);
 env.document.hidden=true;env.document.dispatchEvent(new Event('visibilitychange'));
 player.end();assert.equal(completion,0);
 env.document.hidden=false;play.click();player.end();assert.equal(completion,1);
});
