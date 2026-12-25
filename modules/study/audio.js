import {assetURL} from './assets.js?v=skills-site3';
import {node,btn,dual} from './components.js?v=skills-site3';
// Two reviewed pairs have a shorter nominal slow recording. Keep the exact
// normal recording and provide deliberate pitch-preserving slower playback.
// This is deliberately pair-specific: unrelated slow clips and scoring stay unchanged.
const slowFallbacks=new Map([
  ['medien/lernen/56b64985d57f2645f719d503975ef89913d5bb80cdeca1f3777473787e004899.wav','medien/lernen/99482e650c37b7164f18babb609a8ffdd13fbe6b2997efce4049280c84ec0629.wav'],
  ['medien/lernen/62fb002078e03ad24adf7fbd542801b71c5ce10512abeac7b14440fccde9c330.wav','medien/lernen/a716663b60d3ae023db98b139f3e490f61bf7c6cbc95cac6951ea2c03763c9ab.wav']
]);
export function audioControl(audio, dispose, onEnd=()=>{}, {normalOnly=false,completeWithSlowClip=false,explainNormalCompletion=false,allowed=()=>true}={}){
  const normal=assetURL(typeof audio==='string'?audio:audio?.normal);
  const slowFallback=typeof audio?.slow==='string'&&slowFallbacks.get(audio.normal)===audio.slow;
  const slow=slowFallback?normal:assetURL(audio?.slow);
  if(!normal)return null;
  const box=node('div',null,'study-audio');
  const controls=node('div',null,'controls');
  const status=node('p');status.setAttribute('role','status');
  const player=node('audio');player.preload='none';
  const speedNotice=node('p',null,'hint');speedNotice.hidden=true;
  let active=true, playback=0, eligible=false, running=false, completed=false;
  // Only the initial load or latest explicit preparation owns the main
  // status while idle. Independent downloads never own playback feedback.
  let noticeOwner='initial';
  // The static test host can return a complete WAV to a Range request.
  // Prepare same-origin object URLs so play() stays inside the click handler.
  const pending = new Map(), objects = new Map(), retryFresh = new Set();
  const buttons = new Map();
  const canUse=()=>active&&allowed();
  function register(url,button){
    if(!buttons.has(url))buttons.set(url,new Set());
    buttons.get(url).add(button);
  }
  function setDisabled(url,value){for(const button of buttons.get(url)??[])button.disabled=value;}
  function paintRetry(){
    const labels=[[normal,'Anhören','播放'],...(!normalOnly?[[slow||normal,'Langsam','慢速播放']]:[])];
    const hints=labels.filter(([url])=>retryFresh.has(url)).map(([url,de,zh])=>pending.has(url)
      ?'„'+de+'“ wird erneut geladen. · 「'+zh+'」正在重新加载。'
      :'„'+de+'“: Tippe erneut zum Laden. · 请再次点按「'+zh+'」以加载音频。');
    speedNotice.textContent=hints.join(' ');speedNotice.hidden=!hints.length;
  }
  function cancelPending(){
    for(const [url,request] of pending){
      clearTimeout(request.timer);request.controller.abort();setDisabled(url,false);
    }
    pending.clear();
    noticeOwner=null;delete status.dataset.loading;paintRetry();
  }
  function prepare(url,requested=false){
    if(!canUse()||pending.has(url)||objects.has(url))return;
    setDisabled(url,true);
    const controller=new AbortController(),request={controller,timer:null};
    pending.set(url,request);paintRetry();
    const current=()=>pending.get(url)===request;
    function finish(failed){
      if(!current())return;
      clearTimeout(request.timer);pending.delete(url);setDisabled(url,false);
      if(!canUse())return;
      if(failed)retryFresh.add(url);else retryFresh.delete(url);
      paintRetry();
      // Prefetch failure/retry state belongs to its own speed. A late
      // result cannot overwrite a running or already finished playback.
      if(running||(noticeOwner!=='initial'&&noticeOwner!==url))return;
      if(failed){
        status.textContent='Audio konnte nicht geladen werden. Tippe erneut auf die Wiedergabe. · 无法加载音频。请再次点按播放。';
        noticeOwner=null;delete status.dataset.loading;
      }else if(requested&&noticeOwner===url){
        status.textContent='Audio bereit. Tippe erneut auf die gewünschte Wiedergabe. · 音频已就绪。请再次点按所需的播放按钮。';
        noticeOwner=null;delete status.dataset.loading;
      }else if(noticeOwner==='initial'&&!pending.size&&status.dataset.loading){
        status.textContent='';noticeOwner=null;delete status.dataset.loading;
      }
    }
    request.timer=setTimeout(()=>{
      if(!current())return;
      controller.abort();finish(true);
    },8000);
    // A hung response body is bounded by the same deadline as headers.
    Promise.resolve().then(()=>canUse()&&current()?fetch(url,{credentials:'same-origin',signal:controller.signal,...(retryFresh.has(url)?{cache:'no-store'}:{})}):null)
      .then(async response=>{
        if(!response)return;
        if(!response.ok)throw Error('Audio download failed');
        const data=await response.arrayBuffer();
        if(!canUse()||!current()||controller.signal.aborted)return;
        const type=url.endsWith('.wav')?'audio/wav':response.headers.get('Content-Type')||'';
        objects.set(url,URL.createObjectURL(new Blob([data],{type})));
      }).then(()=>finish(false),()=>finish(true));
  }
  function stop(feedback=false){
    const wasRunning=running;
    playback++;eligible=false;running=false;noticeOwner=null;delete status.dataset.loading;player.pause();
    try{if(player.currentTime!==0)player.currentTime=0;}catch{}
    if(feedback&&wasRunning)status.textContent='Gestoppt. · 已停止。';
  }
  function play(speed, button){
    if(!canUse())return;
    const url=speed==='slow'&&slow?slow:normal;
    const src=objects.get(url);
    if(!src){
      if(!running){
        noticeOwner=url;
        status.textContent='Audio wird geladen. · 正在加载音频。';
        status.dataset.loading='true';
      }
      prepare(url,true);
      return;
    }
    delete status.dataset.loading;
    stop();const current=playback;
    if(player.src!==src)player.src=src;
    player.preservesPitch=true;
    if('webkitPreservesPitch' in player)player.webkitPreservesPitch=true;
    player.playbackRate=speed==='slow'?(slowFallback?0.82:(audio?.slowRate??(slow?1:0.82))):1;
    // Only a separate, natively slower recording may complete an opted-in listening task.
    // Replaying the normal clip at a reduced playback rate never completes it.
    eligible=speed==='normal'||(completeWithSlowClip&&!normalOnly&&slow&&slow!==normal&&player.playbackRate===1);
    running=true;
    Promise.resolve(player.play()).then(()=>{if(canUse()&&running&&current===playback)status.textContent='Audio läuft. · 正在播放。';})
      .catch(()=>{if(canUse()&&current===playback){running=false;eligible=false;status.textContent='Audio konnte nicht abgespielt werden. · 无法播放音频。';}});
  }
  const normalButton=btn('Anhören','播放',()=>play('normal',normalButton));
  const slowButton=btn('Langsam','慢速播放',()=>play('slow',slowButton));
  controls.append(normalButton);
  if(!normalOnly)controls.append(slowButton);
  controls.append(btn('Stopp','停止',()=>{
    cancelPending();
    stop();status.textContent='Gestoppt. · 已停止。';
  }));
  status.textContent='Audio wird geladen. · 正在加载音频。';
  status.dataset.loading='true';
  register(normal,normalButton);if(!normalOnly)register(slow||normal,slowButton);
  prepare(normal);if(!normalOnly)prepare(slow||normal);
  player.addEventListener('ended',()=>{
    if(!canUse()||!running||!player.ended)return;
    running=false;
    const allowsCompletion=eligible;
    eligible=false;
    completed||=allowsCompletion;
    status.textContent=explainNormalCompletion&&!completed
      ?'Audio beendet. Höre die Aufnahme mit „Anhören“ ganz an, um die Aufgabe freizuschalten. · 播放完毕。请点「播放」并听完整段原速录音，解锁练习。'
      :'Audio beendet. · 播放完毕。';
    if(allowsCompletion)onEnd();
  });
  player.addEventListener('seeking',()=>{if(player.currentTime>0)eligible=false;});
  player.addEventListener('ratechange',()=>{if(player.playbackRate!==1)eligible=false;});
  player.addEventListener('error',()=>{
    // A successful HTTP response is not proof of decodable media. Release only
    // the object actually assigned to this player; a later click fetches fresh bytes.
    if(!active)return;
    const failed=player.src;
    if(![...objects.values()].includes(failed))return;
    stop();
    for(const [url,object] of objects){
      if(object!==failed)continue;
      objects.delete(url);
      retryFresh.add(url);paintRetry();
      player.removeAttribute('src');
      player.load();
      URL.revokeObjectURL(object);
      break;
    }
    if(canUse()){
      status.textContent='Audio konnte nicht geladen werden. Tippe erneut auf die Wiedergabe. · 无法加载音频。请再次点按播放。';
      delete status.dataset.loading;
    }
  });
  function hide(){if(document.hidden&&running)stop(true);}
  // Stop another player on the same page when a new clip starts.
  const peer=event=>{if(event.detail!==player&&running)stop(true);};
  const announce=()=>{if(running)document.dispatchEvent(new CustomEvent('study-audio-start',{detail:player}));};
  player.addEventListener('play',announce);
  document.addEventListener('study-audio-start',peer);document.addEventListener('visibilitychange',hide);
  dispose.push(()=>{active=false;cancelPending();stop(true);player.removeAttribute('src');player.load();
    for(const url of objects.values())URL.revokeObjectURL(url);document.removeEventListener('study-audio-start',peer);document.removeEventListener('visibilitychange',hide);});
  box.append(controls,status,player,speedNotice);return box;
}
