import {assetURL} from './assets.js?v=skills-site3';
import {node,btn,dual} from './components.js?v=skills-site3';
export function audioControl(audio, dispose, onEnd=()=>{}, {normalOnly=false,completeWithSlowClip=false,explainNormalCompletion=false}={}){
  const normal=assetURL(typeof audio==='string'?audio:audio?.normal);
  const slow=assetURL(audio?.slow);
  if(!normal)return null;
  const box=node('div',null,'study-audio');
  const controls=node('div',null,'controls');
  const status=node('p');status.setAttribute('role','status');
  const player=node('audio');player.preload='none';
  let active=true, playback=0, eligible=false, running=false, completed=false;
  // The static test host can return a complete WAV to a Range request.
  // Prepare same-origin object URLs so play() stays inside the click handler.
  const downloads = new AbortController();
  const pending = new Map();
  const objects = new Map();
  function prepare(url, button){
    button.disabled = true;
    if(!pending.has(url)){
      const request = fetch(url,{credentials:'same-origin',signal:downloads.signal})
        .then(async response=>{
          if(!response.ok)throw Error('Audio download failed');
          const data = await response.arrayBuffer();
          if(!active)return;
          const type = url.endsWith('.wav')?'audio/wav':response.headers.get('Content-Type')||'';
          objects.set(url,URL.createObjectURL(new Blob([data],{type})));
        })
        .finally(()=>pending.delete(url));
      pending.set(url,request);
    }
    pending.get(url).then(()=>{
      if(active){
        button.disabled = false;
        if(status.dataset.loading){status.textContent='';delete status.dataset.loading;}
      }
    }).catch(()=>{
      if(active){
        button.disabled = false;
        status.textContent='Audio konnte nicht geladen werden. · 无法加载音频。';
        delete status.dataset.loading;
      }
    });
  }
  function stop(feedback=false){
    const wasRunning=running;
    playback++;eligible=false;running=false;player.pause();
    try{if(player.currentTime!==0)player.currentTime=0;}catch{}
    if(feedback&&wasRunning)status.textContent='Gestoppt. · 已停止。';
  }
  function play(speed, button){
    const url=speed==='slow'&&slow?slow:normal;
    const src=objects.get(url);
    if(!src){
      status.textContent='Audio wird geladen. · 正在加载音频。';
      status.dataset.loading='true';
      prepare(url,button);
      return;
    }
    delete status.dataset.loading;
    stop();const current=playback;
    if(player.src!==src)player.src=src;
    player.playbackRate=speed==='slow'?(audio?.slowRate??(slow?1:0.82)):1;
    // Only a separate, natively slower recording may complete an opted-in listening task.
    // Replaying the normal clip at a reduced playback rate never completes it.
    eligible=speed==='normal'||(completeWithSlowClip&&!normalOnly&&slow&&slow!==normal&&player.playbackRate===1);
    running=true;
    Promise.resolve(player.play()).then(()=>{if(active&&running&&current===playback)status.textContent='Audio läuft. · 正在播放。';})
      .catch(()=>{if(active&&current===playback){running=false;eligible=false;status.textContent='Audio konnte nicht abgespielt werden. · 无法播放音频。';}});
  }
  const normalButton=btn('Anhören','播放',()=>play('normal',normalButton));
  const slowButton=btn('Langsam','慢速播放',()=>play('slow',slowButton));
  controls.append(normalButton);
  if(!normalOnly)controls.append(slowButton);
  controls.append(btn('Stopp','停止',()=>{
    delete status.dataset.loading;
    stop();status.textContent='Gestoppt. · 已停止。';
  }));
  status.textContent='Audio wird geladen. · 正在加载音频。';
  status.dataset.loading='true';
  prepare(normal,normalButton);
  if(!normalOnly)prepare(slow||normal,slowButton);
  player.addEventListener('ended',()=>{
    if(!active||!running||!player.ended)return;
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
  player.addEventListener('error',()=>{running=false;eligible=false;if(active)status.textContent='Audio konnte nicht geladen werden. · 无法加载音频。';});
  function hide(){if(document.hidden&&running)stop(true);}
  // Stop another player on the same page when a new clip starts.
  const peer=event=>{if(event.detail!==player&&running)stop(true);};
  const announce=()=>{if(running)document.dispatchEvent(new CustomEvent('study-audio-start',{detail:player}));};
  player.addEventListener('play',announce);
  document.addEventListener('study-audio-start',peer);document.addEventListener('visibilitychange',hide);
  dispose.push(()=>{active=false;downloads.abort();stop(true);player.removeAttribute('src');player.load();
    for(const url of objects.values())URL.revokeObjectURL(url);document.removeEventListener('study-audio-start',peer);document.removeEventListener('visibilitychange',hide);});
  box.append(controls,status,player);return box;
}
