import {topics} from './grammar-topics.js?v=22-praep';
import {inlineSentence,sentenceClip} from './v16-sentence.js';

function resolvedSentence(q){
  const answer=q.choices[q.correct];
  if(!answer)return '';
  const gaps=q.de.match(/_{3,}/g)||[];
  if(!gaps.length)return /^\p{Lu}[^:]+[.!?]$/u.test(answer)?answer:'';
  const stem=q.de.replace(/ \([^()]+\)$/,'');
  const forms=answer.split(' / ');
  if(gaps.length!==forms.length||forms.some(form=>!/^\p{L}+(?: \p{L}+)*$/u.test(form)))return '';
  return stem.replace(/_{3,}/g,()=>forms.shift());
}

function trainingPrompt(q){
  if(q.topic==='Ja/Nein-Frage')return {de:'Bilde eine neutrale Ja/Nein-Frage, bei der das konjugierte Verb zuerst steht.',cn:'哪一句是动词放在句首的一般疑问句？'};
  if(q.topic==='Aussagesatz'&&q.de==='请选择正确的德语语序。')return {de:'Wähle die richtige deutsche Wortstellung.',instructionZh:q.de};
  return {};
}
const labels=['规则动词','不规则动词','陈述句','一般疑问句','特殊疑问句','否定','情态动词','礼貌表达愿望'];
export function groupQuestions(original){
  return [...Array.from(new Set(original.map(q=>q.topic)),(de,i)=>({
    id:'v17-'+(i+1),de,zh:labels[i],items:original.flatMap((q,j)=>q.topic===de?[{...q,...trainingPrompt(q),id:'v17-item-'+(j+1),correct:q.choices.indexOf(q.answer)}]:[])
  })),...topics];
}
const pair=(de,zh)=>'<span lang="de">'+de+'</span> · <span lang="zh-Hans">'+zh+'</span>';
const btn=(de,zh,cls='primary')=>'<button type="button" class="'+cls+'">'+pair(de,zh)+'</button>';
function focus(el){el?.setAttribute('tabindex','-1');el?.focus();}
export function appendRules(mount,launch){
  for(const t of topics){
    const article=document.createElement('article');article.className='card';
    article.innerHTML='<h3>'+pair(t.de,t.zh)+'</h3><p lang="de">'+t.rule+'</p><p class="zh-guide" lang="zh-Hans">'+t.ruleZh+'</p><p class="tip" lang="de">'+t.example+'</p><p lang="zh-Hans">'+t.exampleZh+'</p>'+btn('Dieses Thema üben','练习此主题');
    article.querySelector('button').onclick=()=>launch(t.id);
    mount.append(article);
  }
}
/** Same-document sessions: each of the small, known scopes has a single score
 * and a stable selected answer. Neither history nor storage receives answers. */
export function openTraining(mount,original,selected,showZh,openOriginal,initialFocus=true,afterChoose=()=>{},wordUI=null,sessionOptions={}){
  const groups=groupQuestions(original);
  const {sessions=new Map(),selectScope,allowed=()=>true}=sessionOptions;
  const show=(markup,move=true)=>{wordUI?.closeTip?.();mount.innerHTML=markup;if(move)focus(mount.querySelector('h2'));};
  const choose=(move=true)=>{
    show('<article class="card"><h2>'+pair('Grammatiktraining','语法训练')+'</h2><div class="choices">'+btn('Alle Themen (36 Aufgaben)','全部主题（36 题）')+groups.map(t=>btn(t.de,t.zh,'option')).join('')+btn('Bisherige Runde (12 Aufgaben)','原版练习（12 题）','option')+'</div></article>',move);
    mount.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
      if(!allowed())return;
      if(i===groups.length+1)return openOriginal();
      const group=i?groups[i-1]:null;
      if(selectScope)return selectScope(group?.id??'all');
      start(group);
    });
    afterChoose();
  };
  const menu=()=>{if(!allowed())return;if(selectScope)selectScope(null);else choose();};
  const start=(group)=>{
    const scope=group?.id??'all';
    const queue=(group?[group]:groups).flatMap(t=>t.items.map(q=>({t,q})));
    let state=sessions.get(scope);
    if(!state){state={index:0,score:0,choice:null};sessions.set(scope,state);}
    const reset=()=>{state={index:0,score:0,choice:null};sessions.set(scope,state);draw();};
    const note='<p class="hint">'+pair('Separate Rundenwertung, keine Einträge in der Verben-Analyse.','此轮独立计分，不计入动词分析。')+'</p>';
    const draw=()=>{
      if(state.index===queue.length){
        show('<article class="card"><h2>'+pair('Runde beendet','练习完成')+'</h2><p>'+pair(state.score+' von '+queue.length+' richtig','答对 '+state.score+' / '+queue.length+' 题')+'</p>'+note+btn('Noch einmal üben','再练一次')+btn('Thema wählen','选择主题','option')+'</article>');
        const buttons=mount.querySelectorAll('button');buttons[0].onclick=()=>{if(allowed())reset();};buttons[1].onclick=menu;return;
      }
      const {t,q}=queue[state.index];
      const safe=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      const visibleStem=wordUI&&/_{3,}/.test(q.de)?inlineSentence(q.de,wordUI):safe(q.de);
      show('<article class="card"><small>'+pair(t.de,t.zh)+' · '+(state.index+1)+' / '+queue.length+'</small>'+note+'<h2'+(wordUI&&/_{3,}/.test(q.de)?' data-grammar-wordtips':'')+'>'+ (q.instructionZh?pair(safe(q.de),safe(q.instructionZh)):'<span lang="'+(/^[\u4e00-\u9fff]/.test(q.de)?'zh-Hans':'de')+'">'+visibleStem+'</span>') +'</h2><p class="zh gv-translation" lang="zh-Hans"'+(showZh()?'':' hidden')+'>'+safe(q.cn)+'</p><div class="choices">'+q.choices.map(a=>'<button type="button" class="option" lang="de">'+safe(a)+'</button>').join('')+'</div><div role="status"></div><div class="grammar-next" hidden>'+btn('Weiter','下一步')+'</div><div class="grammar-actions">'+btn('Zur Themenwahl','返回主题列表','option')+btn('Runde neu starten','重新开始本轮','option')+'</div></article>');
      const choices=[...mount.querySelectorAll('.choices button')];
      const next=mount.querySelector('.grammar-next'), status=mount.querySelector('[role=status]');
      const [back,restart]=mount.querySelectorAll('.grammar-actions button');
      back.onclick=menu;
      restart.onclick=()=>{if(allowed()&&confirm('Diese Runde neu starten? · 重新开始本轮？'))reset();};
      const shownIndex=state.index;
      next.querySelector('button').onclick=()=>{if(allowed()&&state.index===shownIndex&&state.choice!==null){state.index++;state.choice=null;draw();}};
      const reveal=(move)=>{
        const ok=state.choice===q.correct;
        choices.forEach((c,j)=>{c.disabled=true;if(j===q.correct)c.classList.add('correct');});if(!ok)choices[state.choice].classList.add('wrong');
        wordUI?.closeTip?.();
        const sentence=wordUI?resolvedSentence(q):'';
        const details=sentence?'<p lang="de" data-grammar-wordtips>'+inlineSentence(sentence,wordUI)+'</p>'+sentenceClip(sentence,wordUI):'';
        status.innerHTML='<div class="feedback"><strong>'+pair(ok?'Richtig':'Richtig ist: '+safe(q.choices[q.correct]),ok?'答对了':'正确选项：'+safe(q.choices[q.correct]))+'</strong>'+details+'<p lang="de">'+safe(q.ex)+'</p><p class="zh-guide" lang="zh-Hans">'+safe(q.zh)+'</p></div>';
        next.hidden=false;if(move)next.querySelector('button').focus();
      };
      if(state.choice!==null)reveal(false);
      choices.forEach((b,i)=>b.onclick=()=>{
        if(!allowed()||state.index!==shownIndex||state.choice!==null)return;
        state.choice=i;if(i===q.correct)state.score++;reveal(true);
      });
    };
    draw();
  };
  const group=groups.find(t=>t.id===selected);
  if(group||selected==='all')start(group??null);else choose(initialFocus);
}
