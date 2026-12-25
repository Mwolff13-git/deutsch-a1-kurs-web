import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {audioControl} from '../modules/study/audio.js';
const root=new URL('../',import.meta.url);
const set=JSON.parse(readFileSync(new URL('inhalte/lernen/sets/module-kennenlernen.json',root),'utf8'));
const entry=set.entries.find(x=>x.id==='kennenlernen-word-1');
assert.ok(entry.audio.normal&&entry.audio.slow&&entry.audio.normal!==entry.audio.slow);
class Elem extends EventTarget{
 constructor(tag){super();this.tag=tag;this.own='';this.children=[];this.dataset={};this.disabled=false;this.paused=true;this.currentTime=0;this.playbackRate=1;this.ended=false;this.hidden=false;this.playCount=0;}
 get textContent(){return this.own+this.children.map(c=>typeof c==='string'?c:c.textContent).join('');}
 set textContent(v){this.own=String(v??'');this.children=[];}
 append(...cs){this.children.push(...cs);}
 setAttribute(){}
 removeAttribute(k){if(k==='src')this.src='';}
 play(){this.paused=false;this.ended=false;this.playCount++;return Promise.resolve();}
 pause(){this.paused=true;}
 load(){}
 click(){if(!this.disabled)this.dispatchEvent(new Event('click'));}
 end(){this.ended=this.paused=true;this.dispatchEvent(new Event('ended'));}
}
const sleep=()=>new Promise(r=>setTimeout(r,0));
async function wait(fn){for(let i=0;i<40&&!fn();i++)await sleep();assert.ok(fn(),'observed async state');}
async function setup(t){
 const orig={document:globalThis.document,fetch:globalThis.fetch},dispose=[],requests=[];
 t.after(()=>{dispose.forEach(fn=>fn());Object.assign(globalThis,orig);});
 const doc=new EventTarget();doc.hidden=false;doc.createElement=tag=>new Elem(tag);globalThis.document=doc;
 globalThis.fetch=(url,options)=>new Promise((resolve,reject)=>requests.push({url:String(url),options,resolve,reject}));
 let finishes=0;
 const box=audioControl(entry.audio,dispose,()=>finishes++,{explainNormalCompletion:true});
 const [controls,status,player,hint]=box.children,[normal,slow,stop]=controls.children;
 await wait(()=>requests.length===2);
 const get=(speed,index=0)=>requests.filter(x=>x.url.endsWith(entry.audio[speed]))[index];
 function succeed(speed,index=0){const bytes=readFileSync(new URL(entry.audio[speed],root));get(speed,index).resolve({ok:true,headers:{get:()=> 'audio/wav'},arrayBuffer:async()=>bytes});}
 function fail(speed,index=0){get(speed,index).reject(Error('independent speed failed'));}
 return {box,status,player,hint,normal,slow,stop,requests,get,succeed,fail,finishes:()=>finishes};
}
test('R3M02: exact normal clip playback owns status despite optional slow prefetch failure and retry',async t=>{
 const f=await setup(t);f.succeed('normal');await wait(()=>!f.normal.disabled);
 assert.equal(f.slow.disabled,true);
 f.normal.click();await wait(()=>f.status.textContent.includes('Audio läuft'));
 const src=f.player.src;assert.equal(f.player.paused,false);
 f.fail('slow');await wait(()=>!f.slow.disabled);
 assert.match(f.status.textContent,/Audio läuft/);assert.equal(f.player.paused,false);assert.equal(f.player.src,src);assert.equal(f.finishes(),0);
 assert.equal(f.hint.hidden,false);assert.match(f.hint.textContent,/„Langsam“: Tippe erneut/);
 f.slow.click();await wait(()=>f.requests.length===3);
 assert.equal(f.get('slow',1).options.cache,'no-store');
 assert.match(f.status.textContent,/Audio läuft/);assert.match(f.hint.textContent,/„Langsam“ wird erneut geladen/);
 f.succeed('slow',1);await wait(()=>!f.slow.disabled);
 assert.equal(f.hint.hidden,true);assert.match(f.status.textContent,/Audio läuft/);assert.equal(f.player.playCount,1);
 assert.equal(f.player.src,src);f.player.end();assert.equal(f.finishes(),1);assert.match(f.status.textContent,/Audio beendet/);
 // Explicit later click may play slow; the normal completion is not counted twice.
 f.slow.click();await wait(()=>!f.player.paused);assert.notEqual(f.player.src,src);f.player.end();assert.equal(f.finishes(),1);
});
test('R3M02: deferred result from other speed cannot replace completed/explicit stopped playback; explicit own retry remains visible while idle',async t=>{
 const f=await setup(t);f.succeed('slow');await wait(()=>!f.slow.disabled);
 f.slow.click();await wait(()=>f.status.textContent.includes('Audio läuft'));
 f.player.end();assert.equal(f.finishes(),0);assert.match(f.status.textContent,/Audio beendet.*„Anhören“/);
 f.fail('normal');await wait(()=>!f.normal.disabled);assert.match(f.status.textContent,/Audio beendet.*„Anhören“/);
 assert.match(f.hint.textContent,/„Anhören“: Tippe erneut/);
 f.normal.click();await wait(()=>f.requests.length===3);
 assert.match(f.status.textContent,/Audio wird geladen/);
 f.fail('normal',1);await wait(()=>!f.normal.disabled);assert.match(f.status.textContent,/Audio konnte nicht geladen/);
 f.normal.click();await wait(()=>f.requests.length===4);f.succeed('normal',2);await wait(()=>!f.normal.disabled);
 assert.match(f.status.textContent,/Audio bereit.*erneut/);assert.equal(f.player.playCount,1);
 f.normal.click();await wait(()=>!f.player.paused);f.stop.click();assert.match(f.status.textContent,/Gestoppt/);
 f.player.end();assert.equal(f.finishes(),0);assert.match(f.status.textContent,/Gestoppt/);
});
