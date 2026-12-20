import {assetURL} from './assets.js';
import {node,btn,dual} from './components.js';
export function audioControl(audio, dispose, onEnd=()=>{}){
  const normal=assetURL(typeof audio==='string'?audio:audio?.normal);
  const slow=assetURL(audio?.slow);
  if(!normal)return null;
  const box=node('div',null,'study-audio');
  const controls=node('div',null,'controls');
  const status=node('p');status.setAttribute('role','status');
  const player=node('audio');player.preload='none';
  let active=true, playback=0, eligible=false;
  function stop(){
    playback++;eligible=false;player.pause();
    try{if(player.currentTime!==0)player.currentTime=0;}catch{}
  }
  function play(speed){
    stop();const current=playback;const src=speed==='slow'&&slow?slow:normal;
    if(player.src!==src)player.src=src;
    player.playbackRate=speed==='slow'?(audio?.slowRate??(slow?1:0.82)):1;
    eligible=speed==='normal';
    Promise.resolve(player.play()).then(()=>{if(active&&current===playback)status.textContent='Audio läuft. · 正在播放。';})
      .catch(()=>{if(active&&current===playback){eligible=false;status.textContent='Audio konnte nicht abgespielt werden. · 无法播放音频。';}});
  }
  controls.append(btn('Anhören','播放',()=>play('normal')),btn('Langsam','慢速播放',()=>play('slow')),btn('Stopp','停止',()=>{stop();status.textContent='Gestoppt. · 已停止。';}));
  player.addEventListener('ended',()=>{if(active&&player.ended){status.textContent='Audio beendet. · 播放完毕。';if(eligible)onEnd();eligible=false;}});
  // stop() rewinds to zero. Its queued seeking event can arrive after a
  // new play request, but a replay from the beginning still qualifies.
  player.addEventListener('seeking',()=>{if(player.currentTime>0)eligible=false;});
  player.addEventListener('ratechange',()=>{if(player.playbackRate!==1)eligible=false;});
  player.addEventListener('error',()=>{eligible=false;if(active)status.textContent='Audio konnte nicht geladen werden. · 无法加载音频。';});
  function hide(){if(document.hidden)stop();}
  // Stop another player on the same page when a new clip starts.
  const peer=event=>{if(event.detail!==player)stop();};
  const announce=()=>document.dispatchEvent(new CustomEvent('study-audio-start',{detail:player}));
  player.addEventListener('play',announce);
  document.addEventListener('study-audio-start',peer);document.addEventListener('visibilitychange',hide);
  dispose.push(()=>{active=false;stop();player.removeAttribute('src');player.load();document.removeEventListener('study-audio-start',peer);document.removeEventListener('visibilitychange',hide);});
  box.append(controls,status,player);return box;
}
