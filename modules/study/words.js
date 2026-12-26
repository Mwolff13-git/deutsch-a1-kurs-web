import {bindWordTipDismissal} from './course-learning-ui.js';
import {node,dual,btn} from './components.js?v=skills-site3';
import {audioControl} from './audio.js?v=skills-site3';
let nextTip=0;
export function wordTips(words,dispose,fullText,{allowExactCard=false,inlineOnly=false,allowed=()=>true}={}){
  if(!words?.length)return null;
  if(allowExactCard&&words.length===1&&words[0].text===fullText&&!('start' in words[0])&&!('end' in words[0])){
    // The whole prompt is the one target. In a sentence, never infer offsets.
    words=[{...words[0],start:0}];
  }
  const inline=typeof fullText==='string'&&words.every((w,i)=>Number.isInteger(w.start)&&w.start>=0&&fullText.slice(w.start,w.start+w.text.length)===w.text&&(i===0||words[i-1].start+words[i-1].text.length<=w.start));
  // A hearing prompt may use exact inline tips, never a detached word list.
  if(inlineOnly&&!inline)return null;
  const wrap=node(inline?'p':'div',null,inline?'study-inline-words phrase':'study-words');let cursor=0;wrap.setAttribute('aria-label','Worttipps · 单词提示');
  let active=null;
  for(const w of words){
    const cell=node('span',null,'study-word');const hint=node('span',null,'study-word-tip');hint.id='word-tip-'+(++nextTip);hint.hidden=true;hint.setAttribute('role','group');hint.setAttribute('aria-label','Wortdetails · 单词详情');
    const local=[];let audio=null;
    const toggle=btn(w.text,null,()=>{
      if(!allowed())return;
      const opening=hint.hidden;if(active)active();
      if(opening){
        hint.hidden=false;toggle.setAttribute('aria-expanded','true');
        audio=audioControl(w.audio,local,undefined,{allowed});
        if(audio)hint.append(audio);
        function close(){
          release();
          hint.hidden=true;toggle.setAttribute('aria-expanded','false');
          local.splice(0).forEach(f=>f());audio?.remove();audio=null;active=null;
        }
        const release=bindWordTipDismissal(cell,toggle,close);
        active=close;
      }
    },'study-word-button');
    toggle.setAttribute('aria-controls',hint.id);toggle.setAttribute('aria-expanded','false');
    const form=node('strong',w.text);form.lang='de';hint.append(form);
    if(w.ipa){
      if(w.ipaScope==='noun')hint.append(dual('span','IPA des Nomens','名词的音标'));
      const ipa=node('span',w.ipa,'study-ipa');ipa.lang='de-fonipa';hint.append(ipa);
    }
    if(w.zh){const tr=node('span',w.zh);tr.lang='zh-Hans';hint.append(tr);}
    if(inline){wrap.append(fullText.slice(cursor,w.start));cursor=w.start+w.text.length;}
    if(!w.zh&&!w.ipa&&!w.audio){if(inline)wrap.append(w.text);continue;}
    cell.append(toggle,hint);wrap.append(cell);
  }
  if(inline)wrap.append(fullText.slice(cursor));
  dispose.push(()=>active?.());return {el:wrap,inline};
}
