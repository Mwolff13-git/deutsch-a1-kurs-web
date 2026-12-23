import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {createExerciseMedia,createExerciseMarkup,mediaKey} from '../verben/modules/verb-exercise-media.js';
import {plusMarkup} from '../verben/modules/verb-eleven-view.js';
import {roundMarkup} from '../verben/modules/v16-round-view.js';
const window={};
runInNewContext(await readFile(new URL('../verben/audio-player.js',import.meta.url),'utf8'),{window,URL});
const api=window.A1VerbenAudio;
const hash='1234567890abcdef12345678', file=`${hash}.mp3`, local=`audio/${file}`, shared=`shared-audio/${file}`;
const host='https://mwolff13-git.github.io/a1-verben-web/audio/';
const page='https://preview.invalid/course/verben/';
const malformed=[`${host}${file}`,`https://elsewhere.invalid/audio/${file}`,`//mwolff13-git.github.io/a1-verben-web/audio/${file}`,`shared-audio/../${file}`,`shared-audio/%2e%2e/${file}`,`${shared}?via=1`,`${shared}#x`,`${shared}\n`,`shared-audio/${hash.toUpperCase()}.mp3`,`shared-audio/${hash}.ogg`];
test('shared playback has one fixed destination, invokes play synchronously and leaves legacy manifest local',()=>{
  const calls=[], statuses=[];
  const manifest={local,shared};
  const p=api.create(manifest,{page,makeAudio:url=>({addEventListener(){},play(){calls.push(url);},pause(){}}),onStatus:x=>statuses.push(x)});
  assert.equal(p.speak('local'),true);
  assert.equal(p.speak('shared'),false);
  assert.equal(api.hasRecording(manifest,'shared'),false);
  assert.equal(p.speak('exact',shared),true);
  assert.equal(p.speak('exact',`shared-audio/${hash}.wav`),true);
  for(const path of malformed)assert.equal(p.speak('local',path),false,path);
  assert.deepEqual(calls,[page+local,host+file,host+`${hash}.wav`]);
  assert.equal(statuses.at(-1),'missing');
});
test('reviewed registry keeps exact Voice 27 matches; no loose path or gap playback',()=>{
  const sentence='Ich bin heute zu Hause.', prompt='Ich ___ heute zu Hause.';
  const row={voice:27,text:sentence,clip:shared};
  const make=row=>createExerciseMedia({version:1,sentences:{a:row},words:{bin:{voice:27,text:'bin',clip:shared}}},()=>true,{Alt:local,Fremd:shared});
  const media=make(row);
  assert.equal(media.sentence('a',sentence).clip,shared);
  assert.equal(media.word('a','bin').clip,shared);
  assert.equal(media.sentence('a',prompt),null);
  assert.equal(media.sentence('a',sentence+'!'),null);
  assert.equal(media.sentence('a','Fremd'),null);
  assert.equal(media.sentence('a','Alt').text,'Alt');
  for(const clip of malformed)assert.equal(make({...row,clip}).sentence('a',sentence),null,clip);
  assert.equal(make({...row,voice:76}).sentence('a',sentence),null);
});
test('reviewed shared model audio is not registered in plus exercise until feedback',()=>{
  const id=JSON.stringify(['plus','sein','slot','model']), modelDe='Ich bin heute zu Hause.';
  const media=createExerciseMedia({version:1,sentences:{[id]:{voice:27,text:modelDe,clip:shared}}});
  const buttons=new Map(), ui={esc:String,words:(_,de)=>de,title:(_,de)=>de,action:()=>''};
  ui.exercise=createExerciseMarkup(ui,media,(k,v)=>buttons.set(k,v));
  const item={kind:'plus',slot:'slot',key:0,count:7,total:11,stemDe:'Ich ___ heute zu Hause.',cueZh:'',shown:['bin'],order:[0],modelDe,modelZh:'',whyDe:'Hinweis',whyZh:''};
  const render=choice=>plusMarkup({id:'sein',de:'sein'},item,{plus:{choice}},ui,false);
  assert.doesNotMatch(render(null),/exerciseSentence|Ich bin heute zu Hause/);
  assert.equal(buttons.size,0);
  assert.match(render(0),/exerciseSentence/);
  assert.equal(buttons.get(id).clip,shared);
});
test('existing six-question embedded model now uses exact shared recording after feedback',()=>{
  const id=mediaKey('round','sein','main',0), model='Ich bin heute zu Hause.';
  const media=createExerciseMedia({version:1,sentences:{[id]:{voice:27,text:model,clip:shared}}});
  const buttons=new Map(), ui={esc:String,words:(_,de)=>de,title:(_,de)=>de,note:(_,de)=>de,action:()=>''};
  ui.exercise=createExerciseMarkup(ui,media,(k,v)=>buttons.set(k,v));
  const v={id:'sein',de:'sein'},item={kind:'main',person:0,count:1,total:11,de:'Ich ___ heute zu Hause.',answer:'bin',zh:'我今天在家。',options:['bin','bist','ist']};
  assert.doesNotMatch(roundMarkup(v,item,{feedback:null},ui,false),/exerciseSentence/);assert.equal(buttons.size,0);
  const fb=roundMarkup(v,item,{feedback:{ok:true,choice:'bin'}},ui,false);
  assert.match(fb,/exerciseSentence/);assert.match(fb,/gv-exercise-word/);assert.equal(buttons.get(id).clip,shared);
});
test('explicit course recordings are same-origin below the current course root and share the stop transport',()=>{
  const media='medien/lernen/'+ 'abcdef09'.repeat(8)+'.wav';
  const requests=[],events=[];let paused=0;
  const makeAudio=url=>({addEventListener(){},play(){requests.push(url);},pause(){paused++;}});
  const player=api.create({sentence:media},{page:page+'index.html?verb=fahren',makeAudio,onStatus:x=>events.push(x)});
  assert.equal(player.speak('sentence'),false,'manifest fallback still accepts only its legacy audio shape');
  assert.equal(player.speak('transcript',media),true);
  assert.deepEqual(requests,['https://preview.invalid/course/'+media]);
  player.stop();assert.equal(paused,1);assert.equal(events.at(-1),'stopped');
  for(const clip of ['../'+media, 'https://preview.invalid/course/'+media, media+'?v=1',
    media.replace('/lernen/','/lernen/%2e%2e/'),media.replace('.wav','.mp3'),media+'\n']){
    assert.equal(player.speak('transcript',clip),false,clip);
  }
  const unrelated=api.create({}, {page:'https://preview.invalid/course/not-verben/',makeAudio});
  assert.equal(unrelated.speak('transcript',media),false);
  assert.equal(requests.length,1);
});
