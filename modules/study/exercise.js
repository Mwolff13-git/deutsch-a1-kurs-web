import {checkAnswer} from './model.js';
import {node,dual,btn,shuffled,reveal} from './components.js';
function field(label,zh,tag='input'){
  const parent=node('label',null,'study-field'),control=node(tag);
  parent.append(dual('span',label,zh),control);return {parent,control};
}
export function exercise(e,root,{unlocked=true,onResult}){
  let lock=!unlocked, controls=[];
  const choices=node('div',null,'controls');
  const result=node('div',null,'study-area');result.setAttribute('aria-live','polite');
  const answer=typeof e.solution==='string'?e.solution:null;
  function feedback(ok){
    onResult(ok?'correct':'attempted');result.replaceChildren(dual('p',ok?'Richtig.':'Noch nicht richtig.',ok?'答对了。':'还不正确。','feedback'));
    if(ok && e.feedback)result.append(dual('p',typeof e.feedback==='string'?e.feedback:e.feedback.de,e.feedback.zh));
    if(e.type==='listen'&&e.transcript){const t=Array.isArray(e.transcript)?e.transcript.join('\n'):e.transcript;result.append(reveal('Hörtext anzeigen','查看听力原文',node('p',t,'study-answer')));}
    if(!ok&&(answer||e.answers?.length||(e.correct?.length&&e.options)))result.append(reveal('Lösung ansehen','查看答案',node('p',answer||e.answers?.join(' / ')||e.correct.map(i=>e.options[i]?.text).join(' / '),'study-answer')));
  }
  function append(b){b.disabled=lock;controls.push(b);choices.append(b);}
  if(e.type==='choice'||e.type==='listen'&&!e.answers?.length&&!e.fields?.length){
    for(const [i,o] of shuffled(e.options.map((o,i)=>[i,o])))append(btn(o.text,o.zh,()=>feedback(checkAnswer(e,i))));
  } else if(e.type==='text'||e.type==='listen'&&e.answers?.length){
    const {parent,control}=field('Antwort','答案');control.autocomplete='off';
    const form=node('form');form.append(parent);const submit=btn('Prüfen','检查',()=>form.requestSubmit());submit.disabled=lock;controls.push(submit);form.append(submit);
    form.addEventListener('submit',evt=>{evt.preventDefault();if(!lock)feedback(checkAnswer(e,control.value));});
    choices.append(form);
  } else if(e.type==='listen'&&e.fields?.length){
    const form=node('form');const inputs=e.fields.map(f=>{const x=field(f.label,f.zh);form.append(x.parent);x.control.disabled=lock;controls.push(x.control);return x.control;});
    const submit=btn('Prüfen','检查',()=>form.requestSubmit());submit.disabled=lock;controls.push(submit);form.append(submit);
    form.addEventListener('submit',evt=>{evt.preventDefault();if(!lock)feedback(checkAnswer(e,inputs.map(x=>x.value)));});
    choices.append(form);
  } else if(e.type==='order'||e.type==='match'){
    const group=node('div',null,'study-order');const order=e.type==='order';
    const src=order?e.options.map(o=>o.text):e.pairs.map(p=>p.right);
    const selects=src.map((_,i)=>{
      const {parent,control}=field(order?'Position '+(i+1):e.pairs[i].left,order?'第 '+(i+1)+' 项':null,'select');
      const empty=node('option','Auswählen · 请选择');empty.value='';control.append(empty);
      const unique=[...new Map(src.map((t,j)=>[t,j]))];
      for(const [text,j] of shuffled(unique)){const option=node('option',text);option.value=String(j);control.append(option);}
      group.append(parent);return control;
    });
    root.append(group);
    append(btn('Prüfen','检查',()=>{
      if(selects.some(s=>!s.value)){result.replaceChildren(dual('p','Bitte jede Zeile beantworten.','请完成每一项。'));return;}
      feedback(checkAnswer(e,selects.map(s=>Number(s.value))));
    }));
  } else if(e.type==='self'||e.type==='form'){
    const fields=e.type==='form'?e.fields:[{label:'Dein Text',zh:'你的答案',multiline:true}];
    for(const f of fields){const {parent,control}=field(f.label,f.zh,f.multiline?'textarea':'input');if(f.hint)control.placeholder=f.hint;root.append(parent);}
    append(btn('Selbst prüfen','自我检查',()=>{
      result.replaceChildren(dual('p','Vergleiche deine Antwort. Es wird keine Note vergeben.','请对照答案。本练习不计分。'));
      const sample=answer||e.model||(Array.isArray(e.examples)?e.examples.filter(x=>typeof x==='string').join('\n'):'');
      if(sample)result.append(dual('h3','Beispiel','示例'),node('p',sample,'study-answer'));if(e.solutionZh)result.append(dual('p','',e.solutionZh,'study-answer'));
      if(e.criteria?.length){const ul=node('ul');for(const c of e.criteria)ul.append(node('li',typeof c==='string'?c:(c.de||c.zh)));result.append(dual('h3','Darauf kommt es an','检查要点'),ul);}
      onResult('reviewed');
    }));
  } else if(e.type==='card'){
    append(btn('Gelernt','已学习',()=>{onResult('learned');result.replaceChildren(dual('p','Als gelernt markiert.','已标记为学过。'));}));
  }
  if(choices.childNodes.length)root.append(choices);
  root.append(result);
  return ()=>{lock=false;for(const c of controls)c.disabled=false;};
}
