import {node,dual,btn} from './components.js';
import {audioControl} from './audio.js';
export function wordTips(words,dispose){
  if(!words?.length)return null;
  const wrap=node('div',null,'study-words');wrap.setAttribute('aria-label','Worttipps · 单词提示');
  let active=null;
  for(const [i,w] of words.entries()){
    const cell=node('span',null,'study-word');const hint=node('span',null,'study-word-tip');hint.id='word-tip-'+i;hint.hidden=true;
    const local=[];let audio=null;
    const toggle=btn(w.text,null,()=>{
      const opening=hint.hidden;if(active)active();
      if(opening){hint.hidden=false;toggle.setAttribute('aria-expanded','true');if(!audio){audio=audioControl(w.audio,local);if(audio)hint.append(audio);}
        active=()=>{hint.hidden=true;toggle.setAttribute('aria-expanded','false');local.splice(0).forEach(f=>f());audio?.remove();audio=null;active=null;};}
    },'study-word-button');
    toggle.setAttribute('aria-controls',hint.id);toggle.setAttribute('aria-expanded','false');
    if(w.zh){const tr=node('span',w.zh);tr.lang='zh-Hans';hint.append(tr);}
    if(w.ipa)hint.append(node('span',w.ipa,'study-ipa'));
    if(!w.zh&&!w.ipa&&!w.audio)continue;
    cell.append(toggle,hint);wrap.append(cell);
  }
  dispose.push(()=>active?.());return wrap.childElementCount?wrap:null;
}
