import {contextualIPA} from './v18-word-ipa.js';
import {contextualGloss} from './v18-word-gloss.js';
import {bindWordTipDismissal} from '../../modules/study/course-learning-ui.js';

/** One anchored, non-modal word hint at a time. */
export function wordTips(mount){
  let current=null;
  const close=()=>{
    if(!current)return;
    const {button,tip,release,onClose}=current;current=null;
    release();
    button.setAttribute('aria-expanded','false');
    button.removeAttribute('aria-controls');
    tip.remove();onClose?.();
  };
  const open=(button,spoken,meaning,{table=false,exercise=false,preferMeaning=false,pronunciation,play,onClose}={})=>{
    if(current?.button===button){close();return false;}
    close();
    const holder=button.closest('.gv-tip-shell');
    if(!holder||!mount.contains(holder))return false;
    const tip=document.createElement('span');tip.className='gv-word-tip';tip.id='gv-word-tip-current';
    tip.setAttribute('role','group');tip.setAttribute('aria-label','Wortdetails · 单词详情');
    const sentence=button.dataset.wordSentence;
    const zh=document.createElement('span');zh.lang='zh-Hans';
    zh.textContent=(table||preferMeaning?meaning:contextualGloss(spoken,sentence)||meaning)||'暂无这个词在本句中的释义';
    const de=document.createElement('strong');de.lang='de';de.textContent=button.textContent||spoken;
    tip.append(de);
    const ipa=contextualIPA(spoken,sentence)||pronunciation;
    if(ipa){
      const pronunciation=document.createElement('span');
      pronunciation.lang='de-fonipa';
      pronunciation.textContent='/'+ipa+'/';tip.append(pronunciation);
    }
    if(exercise&&!ipa){
      const unknown=document.createElement('span');unknown.textContent='Keine Lautschrift · 暂无音标';tip.append(unknown);
    }
    tip.append(zh);
    if(play){
      const audio=document.createElement('button');audio.type='button';audio.className='gv-tip-audio';
      const label=document.createElement('span');label.lang='de';label.textContent='Anhören';
      const translated=document.createElement('span');translated.lang='zh-Hans';translated.textContent='播放';
      audio.append(label,' · ',translated);
      audio.addEventListener('click',play);
      tip.append(audio);
    }else if(table||exercise){
      const missing=document.createElement('span');missing.className='gv-tip-no-audio';
      const deMissing=document.createElement('span');deMissing.lang='de';deMissing.textContent='Keine Aufnahme dieser Form.';
      const zhMissing=document.createElement('span');zhMissing.lang='zh-Hans';zhMissing.textContent='暂无此形式的录音。';
      missing.append(deMissing,' · ',zhMissing);tip.append(missing);
    }
    holder.append(tip);
    button.setAttribute('aria-expanded','true');button.setAttribute('aria-controls',tip.id);
    const viewport=window.visualViewport;
    const dismiss=bindWordTipDismissal(holder,button,close);
    window.addEventListener('resize',adjust,{passive:true});
    viewport?.addEventListener('resize',adjust,{passive:true});
    viewport?.addEventListener('scroll',adjust,{passive:true});
    const release=()=>{
      dismiss();window.removeEventListener('resize',adjust);
      viewport?.removeEventListener('resize',adjust);viewport?.removeEventListener('scroll',adjust);
    };
    current={button,tip,holder,release,onClose};
    adjust();
    return true;
  };
  function adjust(){
    if(!current?.tip.isConnected)return;
    const {tip,holder}=current,viewport=window.visualViewport;
    const leftBound=viewport?.offsetLeft??0, width=viewport?.width??window.innerWidth;
    tip.style.setProperty('--gv-tip-shift','0px');
    const parent=holder.closest('.gv-card,.card')?.getBoundingClientRect();
    const left=Math.max(leftBound+8,(parent?.left??0)+12),right=Math.min(leftBound+width-8,(parent?.right??window.innerWidth)-12);
    if(right>left)tip.style.maxWidth=(right-left)+'px';
    const placed=tip.getBoundingClientRect();
    let shift=0;
    if(placed.right>right)shift-=placed.right-right;
    if(placed.left+shift<left)shift+=left-(placed.left+shift);
    tip.style.setProperty('--gv-tip-shift',shift+'px');
  }
  return {open,close};
}
