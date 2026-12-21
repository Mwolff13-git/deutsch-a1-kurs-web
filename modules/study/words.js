import {node,dual,btn} from './components.js?v=skills-site3';
import {audioControl} from './audio.js?v=skills-site3';
export function wordTips(words,dispose,fullText){
  if(!words?.length)return null;
  const inline=typeof fullText==='string'&&words.every((w,i)=>Number.isInteger(w.start)&&w.start>=0&&fullText.slice(w.start,w.start+w.text.length)===w.text&&(i===0||words[i-1].start+words[i-1].text.length<=w.start));
  const wrap=node(inline?'p':'div',null,inline?'study-inline-words phrase':'study-words');let cursor=0;wrap.setAttribute('aria-label','Worttipps · 单词提示');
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
    if(inline){wrap.append(fullText.slice(cursor,w.start));cursor=w.start+w.text.length;}
    if(!w.zh&&!w.ipa&&!w.audio){if(inline)wrap.append(w.text);continue;}
    cell.append(toggle,hint);wrap.append(cell);
  }
  if(inline)wrap.append(fullText.slice(cursor));
  dispose.push(()=>active?.());return {el:wrap,inline};
}
