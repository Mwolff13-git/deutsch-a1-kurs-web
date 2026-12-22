import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {cardMarkup} from '../verben/modules/v16-card.js';
import {corpus} from '../verben/modules/verb-data.js';
import {extendGoethe} from '../verben/modules/v17-goethe.js';
import {exactTableAudio} from '../verben/modules/v21-conjugation.js';
import {groupQuestions,openTraining} from '../verben/modules/grammar-training.js';
import {blank} from '../verben/modules/learning-model.js';
import {createProgressTransfer} from '../verben/modules/v18-progress-store.js';
import {contextualGloss} from '../verben/modules/v18-word-gloss.js';
import {roundMarkup} from '../verben/modules/v16-round-view.js';
import {firstRound,prompt,answerRound} from '../verben/modules/v16-round-model.js';
import {pilot} from '../verben/modules/v20-grammar-pilot.js';

const read=path=>readFile(new URL('../verben/'+path,import.meta.url),'utf8');
const json=async path=>JSON.parse(await read(path));
const window={};
const storageSource=await read('modules/course-storage.js');
runInNewContext(await read('audio-player.js'),{window,URL});
runInNewContext(await read('audio-manifest.js'),{window});
const hasAudio=text=>window.A1VerbenAudio.hasRecording(window.A1_VERBEN_GOOGLE_AUDIO,text);
const esc=s=>String(s??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
const words=(z,d)=>esc(d)+' · '+esc(z);
const ui={esc,words,hasAudio,audio:(text)=>'<button data-action="audio" data-spoken="'+esc(text)+'">Listen</button>',
  pair:words,action:words,title:words,note:words};
const legacy=await read('modules/legacy.js');
const base=JSON.parse(runInNewContext(legacy.slice(0,legacy.indexOf('const $='))+'\nJSON.stringify(verbs);'));
const original=corpus(base,await json('data/verb-expansion.json'));
const data=extendGoethe(original,await json('data/v17-catalogue.json'),await Promise.all([1,2,3,4].map(i=>read('data/v17-source/batch-'+i+'.txt'))));
const group={de:'Basis',zh:'基础'};
const verb=id=>data.verbs.find(x=>x.id===id);

test('kennenlernen in the actual catalogue shows trennbar and the detached word',()=>{
  const v=verb('kennenlernen');
  assert.equal(v.separable,true);
  assert.equal(v.showForms[0],'lerne kennen');
  assert.match(cardMarkup(v,data.entries.get(v.id),group,1,152,ui,false),/trennbar/);
  assert.equal(verb('kennen').separable,false);
  for(const x of ['rad-fahren','weh-tun'])assert.equal(verb(x).separable,false);
});

test('five sein idioms render anchored word tips without fictitious sentence recordings',()=>{
  const v=verb('sein'),html=cardMarkup(v,{},group,1,152,ui,false);
  for(const [,zh,sentence] of v.expressions){
    assert.ok(html.includes(zh));
    assert.ok(html.includes('data-word-sentence="'+esc(sentence)+'"'));
    assert.equal(hasAudio(sentence),false);
    assert.ok(!html.includes('data-action="audio" data-spoken="'+esc(sentence)+'"'));
  }
  assert.equal(contextualGloss('zu','Die Tür ist zu.'),'关着');
  assert.equal(contextualGloss('weg','Anna ist schon weg.'),'不在；已离开');
  assert.ok(html.includes('data-action="audio" data-spoken="Ich bin müde."'));
});

test('guided answer adds word tips only after answer; completed sentence audio is exact and conditional',()=>{
  const v=verb('kennenlernen'),r=firstRound(v.id,123);
  const item=prompt(r,v,data.entries.get(v.id));
  const full=item.de.replace('___',item.answer);
  const mockUI={...ui,hasAudio:s=>s===full};
  const before=roundMarkup(v,item,r,mockUI,false);
  assert.ok(before.includes('___'));
  assert.ok(!before.includes('data-word-sentence='));
  assert.ok(!before.includes('data-action="audio"'));
  assert.ok(answerRound(r,item,item.options.indexOf(item.answer)));
  const after=roundMarkup(v,item,r,mockUI,false);
  assert.ok(after.includes('data-word-sentence="'+esc(full)+'"'));
  assert.ok(after.includes('<strong>'+esc(item.answer)+'</strong>'));
  assert.ok(after.includes('data-action="audio" data-spoken="'+esc(full)+'"'));
  assert.ok(!roundMarkup(v,item,r,{...ui,hasAudio:()=>false},false).includes('data-action="audio"'));
});

test('unique word recordings support case variants, but ambiguous folds and invalid recordings do not',()=>{
  const names=Object.keys(window.A1_VERBEN_GOOGLE_AUDIO);
  assert.equal(exactTableAudio('Die',hasAudio,names),'die');
  assert.equal(exactTableAudio('Es',hasAudio,names),'es');
  assert.equal(exactTableAudio('Heute',hasAudio,names),'heute');
  assert.equal(exactTableAudio('Weg',hasAudio,names),'Weg');
  assert.equal(exactTableAudio('weg',hasAudio,names),'');
  assert.equal(exactTableAudio('DiE',n=>n!=='DiE',['Die','die']),'');
  assert.equal(window.A1VerbenAudio.hasRecording({Die:'../improper.wav'},'Die'),false);
});

test('the 36-question grammar prompt has separate German and Chinese language tags, and answer is preserved',()=>{
  const input={topic:'Aussagesatz',de:'请选择正确的德语语序。',cn:'我今天学习德语。',choices:['Ich heute lerne Deutsch.','Ich lerne heute Deutsch.'],answer:'Ich lerne heute Deutsch.'};
  const [group]=groupQuestions([input]);
  assert.equal(group.items[0].correct,1);
  assert.equal(group.items[0].cn,input.cn);
  const node=()=>({setAttribute(){},focus(){},querySelector(){return this;}});
  const mount={querySelector:node,querySelectorAll:()=>[node(),node()]};
  openTraining(mount,[input],group.id,()=>true,()=>{});
  assert.match(mount.innerHTML,/<h2><span lang="de">Wähle die richtige deutsche Wortstellung\.<\/span> · <span lang="zh-Hans">请选择正确的德语语序。<\/span><\/h2>/);
});

test('advanced W-question follow-up keeps the same café and answer in both languages',()=>{
  const follow=pilot.flatMap(x=>x.drills).find(d=>d.follow?.id==='w-fragen-neu')?.follow;
  assert.ok(follow);
  assert.ok(JSON.stringify(follow).includes('öffnet das Café'));
  assert.ok(JSON.stringify(follow).includes('咖啡馆几点开门'));
  assert.ok(!JSON.stringify(follow).includes('电影'));
  assert.equal(follow.choices[follow.correct].de,'Wann');
});

test('a stopped recording clears the playback status, ignores stale events, and does not affect the next clip',async()=>{
  const {create}=window.A1VerbenAudio, statuses=[], audio=[];
  function makeAudio(){
    let finish, reject; const events={};
    const a={paused:false,addEventListener:(name,f)=>{events[name]=f;},play:()=>new Promise((resolve,rej)=>{finish=resolve;reject=rej;}),
      pause:()=>{a.paused=true;},finish:()=>finish(),reject:()=>reject(new Error('aborted')),events};
    audio.push(a);return a;
  }
  const clip='audio/'+'a'.repeat(24)+'.wav';
  const player=create({a:clip,b:clip},{makeAudio,onStatus:s=>statuses.push(s),page:'https://example.invalid/site/'});
  assert.equal(player.speak('a'),true);
  audio[0].finish();await Promise.resolve();
  assert.equal(player.speak('b'),true);
  assert.equal(audio[0].paused,true);
  assert.deepEqual(statuses,['playing','stopped']);
  audio[0].events.ended();audio[0].events.error();
  player.stop();audio[1].reject();await Promise.resolve();audio[1].events.ended();
  assert.equal(audio[1].paused,true);
  assert.deepEqual(statuses,['playing','stopped','stopped']);
});

function fixture(initial=[]){
  const prefix='a1-kurs:verben:', storageStatus={hidden:true};
  const map=new Map(initial);
  const root={document:{querySelector:id=>id==='#verbStorageStatus'?storageStatus:null}};
  let errorKey='';
  root.localStorage={
    getItem:k=>map.get(k)??null,
    setItem(k,v){if(k===errorKey)throw new Error('quota');map.set(k,v);},
    removeItem(k){if(k===errorKey)throw new Error('quota');map.delete(k);}
  };
  runInNewContext(storageSource,{window:root});
  return {root,storage:root.A1CourseVerbsStorage,map,prefix,storageStatus,fail:k=>{errorKey=k?prefix+k:'';}};
}

test('failed Verb saves visibly warn and restore the previous batch; success in another view does not hide the warning',()=>{
  const {storage,storageStatus,fail}=fixture();
  assert.equal(storage.save('guided',[['first','old'],['second','before']]),true);
  fail('second');
  assert.equal(storage.save('guided',[['first','new'],['second','updated']]),false);
  assert.equal(storage.getItem('first'),'old');
  assert.equal(storage.getItem('second'),'before');
  assert.equal(storageStatus.hidden,false);
  assert.equal(storage.save('legacy',[['third','complete']]),true);
  assert.equal(storageStatus.hidden,false);
  fail('');
  assert.equal(storage.save('guided',[['first','new'],['second','updated']]),true);
  assert.equal(storageStatus.hidden,true);
});

test('reset confirmation states scope and permanence twice; rejected writes leave existing stored progress alone',()=>{
  const {root,storage,storageStatus,fail}=fixture();
  const nodes=new Map(),element=()=>({classList:{},style:{},setAttribute(){},querySelector(){},querySelectorAll:()=>[]});
  const get=k=>{if(!nodes.has(k))nodes.set(k,element());return nodes.get(k);};
  root.document.querySelector=(k)=>k==='#verbStorageStatus'?storageStatus:get(k);
  root.document.querySelectorAll=()=>[];
  root.document.createElement=element;
  get('#showZh').checked=true;
  const seen=[];
  storage.setItem('a1-verben-v2','{"sein":true}');
  storage.setItem('a1-verben-errors-v3','{"sein":2}');
  fail('a1-verben-errors-v3');
  runInNewContext(legacy,{window:root,document:root.document,console,confirm:(copy)=>{seen.push(copy);return true;}});
  get('#reset').onclick();
  assert.match(seen[0],/Nur den Verben-Lernstand.*nicht rückgängig/);
  assert.match(seen[0],/仅重置本设备上的动词学习进度.*无法撤销/);
  assert.equal(storage.getItem('a1-verben-v2'),'{"sein":true}');
  assert.equal(storageStatus.hidden,false);
});

test('invalid imported performance is rejected, older backups and valid 0–6 scores are retained',()=>{
  const {storage}=fixture(),transfer=createProgressTransfer({
    storage,verbs:data.verbs,groups:data.groups,exercises:data.entries,live:()=>({guided:blank(),round:null,mixed:null})
  });
  const legacyBackup=transfer.read();
  assert.doesNotThrow(()=>transfer.validate(legacyBackup));
  for(const performance of [null,[],{}, {sein:0},{sein:6},{sein:7},{sein:-1},{sein:4.25},{fremd:3}]){
    const input={...legacyBackup,guided:{...legacyBackup.guided,performance}};
    if(performance!==null&&!Array.isArray(performance)&&[undefined,0,6].includes(performance.sein)&&!Object.hasOwn(performance,'fremd')){
      const valid=transfer.validate(input);
      if(Object.hasOwn(performance,'sein'))assert.equal(valid.state.guided.performance.sein,performance.sein);
    } else assert.throws(()=>transfer.validate(input),/Ungültiger Lernstand/);
  }
});
