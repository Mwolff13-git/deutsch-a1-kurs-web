import {answerResultCopy} from './course-learning-ui.js';
import {checkAnswer,assessForm,answerFeedback,orderOptionText} from './model.js?v=skills-site3';
import {node,dual,btn,shuffled,reveal} from './components.js?v=skills-site3';
function field(label,zh,tag='input'){
  const parent=node('label',null,'study-field'),control=node(tag);
  parent.append(dual('span',label,zh),control);return {parent,control};
}
export function exercise(e,root,{unlocked=true,onResult,writingDraft,allowed=()=>true}){
  let lock=!unlocked, controls=[];
  const choices=node('div',null,'controls');
  const result=node('div',null,'study-area');result.setAttribute('aria-live','polite');
  const permit=()=>!lock&&allowed();
  const answer=typeof e.solution==='string'?e.solution:null;
  function feedback(ok,index){
    if(!permit())return;
    onResult(ok?'correct':'attempted');
    if(!permit())return;
    const message=dual('p',...answerResultCopy(ok),'feedback');
    message.dataset.correct=String(ok);
    result.replaceChildren(message);
    const note=answerFeedback(e,ok,index);
    if(note)result.append(dual('p',typeof note==='string'?note:note.de||'',note.zh,'study-option-feedback'));
    if(e.type==='listen'&&e.transcript){const t=Array.isArray(e.transcript)?e.transcript.join('\n'):e.transcript;result.append(reveal('Hörtext anzeigen','查看听力原文',node('p',t,'study-answer')));}
    // Correct choices sometimes contain only a word or a gap completion.
    // Make the authored full bilingual solution reachable after either outcome,
    // but keep it in the deliberate post-answer disclosure.
    const translatedSolution=typeof e.solutionZh==='string'&&e.solutionZh.trim()&&answer;
    if((!ok||translatedSolution)&&(answer||e.answers?.length||(e.correct?.length&&e.options))){
      const solution=dual('p',answer||e.answers?.join(' / ')||e.correct.map((i,pos)=>e.type==='order'?orderOptionText(e,i,pos):e.options[i]?.text).join(' / '),translatedSolution?e.solutionZh:undefined,'study-answer');
      // A keyed overall explanation may name the right answer. Keep it inside
      // the deliberate post-answer disclosure rather than an automatic hint.
      const explanation=answerFeedback(e,true);
      const details=reveal('Lösung ansehen','查看答案',solution);
      if(explanation)details.append(dual('p',typeof explanation==='string'?explanation:explanation.de||'',explanation.zh,'study-answer'));
      result.append(details);
    }
  }
  function requireTypedAnswer(inputs){
    const empty=inputs.find(input=>!input.value.trim());
    if(!empty)return true;
    result.replaceChildren(inputs.length===1
      ?dual('p','Bitte gib eine Antwort ein.','请输入答案。','feedback')
      :dual('p','Bitte fülle alle Felder aus.','请填写所有项目。','feedback'));
    empty.focus();
    return false;
  }
  function append(b){b.disabled=lock;controls.push(b);choices.append(b);}
  if(e.type==='choice'||e.type==='listen'&&!e.answers?.length&&!e.fields?.length){
    for(const [i,o] of shuffled(e.options.map((o,i)=>[i,o]))){
      const choice=btn(o.text,o.zh,()=>{
        if(!permit())return;
        const verdict=checkAnswer(e,i);
        for(const b of controls)b.removeAttribute('data-choice-result');
        choice.dataset.choiceResult=verdict?'correct':'incorrect';
        feedback(verdict,i);
      });
      append(choice);
    }
  } else if(e.type==='text'||e.type==='listen'&&e.answers?.length){
    const {parent,control}=field('Antwort','答案');control.autocomplete='off';
    const form=node('form');form.append(parent);const submit=btn('Prüfen','检查',()=>{if(permit())form.requestSubmit();});submit.disabled=lock;controls.push(submit);form.append(submit);
    form.addEventListener('submit',evt=>{evt.preventDefault();if(permit()&&requireTypedAnswer([control]))feedback(checkAnswer(e,control.value));});
    control.addEventListener('input',()=>result.replaceChildren());
    choices.append(form);
  } else if(e.type==='listen'&&e.fields?.length){
    const form=node('form');const inputs=e.fields.map(f=>{const x=field(f.label,f.zh);form.append(x.parent);x.control.disabled=lock;controls.push(x.control);return x.control;});
    const submit=btn('Prüfen','检查',()=>{if(permit())form.requestSubmit();});submit.disabled=lock;controls.push(submit);form.append(submit);
    form.addEventListener('submit',evt=>{
      evt.preventDefault();
      if(!permit()||!requireTypedAnswer(inputs))return;
      const {state,overall}=assessForm(e.fields,inputs.map(x=>x.value));
      const ok=overall==='correct';
      feedback(ok);
      if(!permit())return;
      const details=node('ul',null,'study-field-note');
      const corrections=node('ul');
      e.fields.forEach((f,i)=>{
        const correct=state[i]==='correct';
        inputs[i].setAttribute('aria-invalid',String(!correct));
        details.append(dual('li',f.label+': '+(correct?'Richtig.':'Überprüfe diese Angabe.'), (f.zh?f.zh+'：':'')+(correct?'答对了。':'请核对这一项。')));
        if(!correct&&f.answers?.length)corrections.append(dual('li',f.label+': '+f.answers.join(' / '),f.zh));
      });
      result.append(details);
      if(corrections.childNodes.length)result.append(reveal('Lösungen zu diesen Eingaben','查看这些项目的答案',corrections));
    });
    inputs.forEach(input=>input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');result.replaceChildren();}));
    choices.append(form);
  } else if(e.type==='order'||e.type==='match'){
    const group=node('div',null,'study-order');const order=e.type==='order';
    const src=order?e.options.map(o=>o.text):e.pairs.map(p=>p.right);
    const selects=src.map((_,i)=>{
      const {parent,control}=field(order?'Position '+(i+1):e.pairs[i].left,order?'第 '+(i+1)+' 项':null,'select');
      const empty=node('option','Auswählen · 请选择');empty.value='';control.append(empty);
      const unique=[...new Map(src.map((t,j)=>[t,j]))];
      for(const [text,j] of shuffled(unique)){const option=node('option',order?orderOptionText(e,j,i):text);option.value=String(j);control.append(option);}
      control.addEventListener('change',()=>result.replaceChildren());
      group.append(parent);return control;
    });
    root.append(group);
    append(btn('Prüfen','检查',()=>{
      if(!permit())return;
      if(selects.some(s=>!s.value)){result.replaceChildren(dual('p','Bitte jede Zeile beantworten.','请完成每一项。'));return;}
      feedback(checkAnswer(e,selects.map(s=>Number(s.value))));
    }));
  } else if(e.type==='self'||e.type==='form'){
    const form=node('form',null,'study-writing');
    if(e.goals?.length){
      const list=node('ul');
      for(const g of e.goals)list.append(dual('li',g.de,g.zh));
      const instructions=node('div',null,'study-writing-goals');
      instructions.append(dual('h3','Deine drei Schreibaufträge','三个写作要点'),list);
      form.append(instructions);
    }
    const fields=e.fields??[{label:'Dein Text',zh:'你的短文',multiline:true}];
    const previous=writingDraft?.read();
    let pendingComparison=null;
    const inputs=fields.map((f,i)=>{
      const {parent,control}=field(f.label,f.zh,f.multiline?'textarea':'input');
      if(f.hint)control.placeholder=f.hint;
      if(previous?.[i]!=null)control.value=previous[i];
      control.autocomplete='off';
      const status=node('small',null,'study-field-note');
      status.id='writing-status-'+i;
      control.setAttribute('aria-describedby',status.id);
      parent.append(status);
      form.append(parent);
      control.addEventListener('input',()=>{
        if(!allowed())return;
        pendingComparison=null;
        writingDraft?.write(inputs.map(x=>x.control.value));
        status.replaceChildren();
        control.removeAttribute('aria-invalid');
        result.replaceChildren();
      });
      return {control,status};
    });
    const objective=fields.some(f=>f.answers?.length);
    const submit=btn(objective?'Prüfen':'Selbst prüfen',objective?'检查':'自我检查',()=>{if(permit())form.requestSubmit();});
    submit.disabled=lock;controls.push(submit);form.append(submit);root.append(form);
    form.addEventListener('submit',ev=>{
      ev.preventDefault();
      if(!permit())return;
      pendingComparison=null;
      const values=inputs.map(x=>x.control.value);
      const {state,overall}=assessForm(fields,values);
      const labels={blank:['Bitte ausfüllen.','请填写。'],correct:['Richtig.','答对了。'],incorrect:['Überprüfe diese Angabe.','请核对这一项。']};
      inputs.forEach(({control,status},i)=>{
        status.replaceChildren();
        const tag=state[i],label=labels[tag];
        if(label)status.append(dual('span',...label));
        if(tag==='blank'||tag==='incorrect')control.setAttribute('aria-invalid','true');
        else control.removeAttribute('aria-invalid');
      });
      if(overall==='incomplete'){
        result.replaceChildren(dual('p','Bitte fülle alle Felder aus.','请填写所有项目。','feedback'));
        inputs[state.indexOf('blank')].control.focus();return;
      }
      if(objective){
        // A future mixed form can report scored fields now, but a reviewed
        // result still means the learner checked the open part explicitly.
        if(overall!=='reviewed')onResult(overall);
        if(!permit())return;
        const scored=fields.filter(f=>f.answers?.length).length;
        const correct=state.filter(x=>x==='correct').length;
        result.replaceChildren(dual('p',correct+' von '+scored+' prüfbaren Angaben richtig.',scored+' 项可核对的信息中，'+correct+' 项正确。','feedback'));
        if(state.includes('incorrect')){
          const errors=node('ul');
          fields.forEach((f,i)=>{if(state[i]==='incorrect')errors.append(node('li',f.label+': '+f.answers.join(' / ')));});
          result.append(reveal('Lösungen zu diesen Eingaben','查看这些项目的答案',errors));
        }
      } else {
        result.replaceChildren(dual('p','Vergleiche deine Antwort mit den Hinweisen unten. Es wird keine Note vergeben.','请对照下方的示例或要点核对你的答案。不评分。','feedback'));
      }
      if(state.includes('open')){
        const sample=answer||(typeof e.model==='string'?e.model:'');
        const examples=Array.isArray(e.examples)?[...new Set(e.examples.filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))]:[];
        const reference=fields.filter(f=>f.sample).map(f=>f.label+': '+f.sample);
        if(reference.length)result.append(node('p',reference.join('\n'),'study-answer'));
        // These two authored weather tasks offer a choice of different
        // plans, with one aligned translation per line. Unlike them, a
        // room-description's two lines are both needed for the same answer.
        const weatherAlternatives=e.sourceType==='a1-written-self-check'&&e.sourceId==='m08-l03'
          &&examples.length>1&&examples.join('\n')===sample
          &&typeof e.solutionZh==='string'&&e.solutionZh.split('\n').length===examples.length;
        const sampleLines=new Set(sample.split('\n').map(x=>x.trim()));
        const alternatives=weatherAlternatives?examples:examples.filter(x=>x!==sample.trim()&&!sampleLines.has(x));
        let displayed=0;
        const showExample=(de,zh)=>{
          result.append(dual('h3',displayed?'Alternatives Beispiel':'Beispiel',displayed?'另一种示例':'示例'),node('p',de,'study-answer'));
          if(zh)result.append(dual('p','',zh,'study-answer'));
          displayed++;
        };
        if(weatherAlternatives){
          const translations=e.solutionZh.split('\n');
          alternatives.forEach((example,i)=>showExample(example,translations[i]));
        }else{
          if(sample)showExample(sample,e.solutionZh);
          else if(e.solutionZh)result.append(dual('p','',e.solutionZh,'study-answer'));
          alternatives.forEach(example=>showExample(example));
        }
        if(e.criteria?.length){
          const ul=node('ul');
          const translated=Array.isArray(e.criteriaZh)&&e.criteriaZh.length===e.criteria.length?e.criteriaZh:[];
          e.criteria.forEach((c,i)=>{
            const zh=typeof translated[i]==='string'?translated[i]:undefined;
            ul.append(typeof c==='string'?dual('li',c,zh):dual('li',c.de||'',c.zh||zh));
          });
          result.append(dual('h3','Darauf kommt es an','检查要点'),ul);
        }
        if(e.listeningSelfCheck===true)result.append(reveal('Hörtext anzeigen','查看听力原文',node('p',e.transcript,'study-answer')));
        // An authored self-check explanation is part of the comparison, not
        // a grade or a pre-answer hint. Only a complete review can expose it.
        const note=e.feedback;
        const noteDe=typeof note==='string'?note:typeof note?.de==='string'?note.de:'';
        const noteZh=typeof note?.zh==='string'?note.zh:'';
        if(overall==='reviewed'&&(noteDe.trim()||noteZh.trim())){
          result.append(dual('p',noteDe,noteZh,'study-self-feedback'));
        }
      }
      if(overall==='reviewed'){
        const comparison=values;
        pendingComparison=comparison;
        const confirm=btn('Vergleich bestätigen','确认已核对',()=>{
          if(!permit()||pendingComparison!==comparison||inputs.some(({control},i)=>control.value!==comparison[i]))return;
          if(onResult('reviewed')===false)return;
          pendingComparison=null;
          confirm.disabled=true;
          if(!permit())return;
          result.append(dual('p','Vergleich bestätigt.','已确认核对。','feedback'));
        });
        result.append(confirm);
      }
    });
  } else if(e.type==='card'){
    append(btn('Gelernt','已学习',()=>{
      if(!permit())return;
      const saved=onResult('learned');
      if(!permit())return;
      result.replaceChildren(saved===true
        ?dual('p','Als gelernt markiert.','已标记为学过。')
        :dual('p','Lernstand nicht gespeichert. Bitte versuche es erneut.','学习进度未保存，请重试。','feedback'));
    }));
  }
  if(choices.childNodes.length)root.append(choices);
  root.append(result);
  return ()=>{if(!allowed())return;lock=false;for(const c of controls)c.disabled=false;};
}
