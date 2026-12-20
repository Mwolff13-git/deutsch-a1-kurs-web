import {recommendNext,guidanceTitle,entryQuestions,evaluateEntry} from './skill-network-guidance.js?v=lernnetz-hilfe1';

export function mountGuidance({network,add,bilingual,snapshot}){
 const next=document.querySelector('#next-skill-content');
 const routeLink=(parent,node)=>{
   const a=bilingual(parent,'a',guidanceTitle(node));
   a.href='./'+node.href;a.className='open-step';return a;
 };
 function refresh(){
   const advice=recommendNext(network,snapshot());
   next.replaceChildren();
   if(!advice){
     bilingual(next,'p',['Alle Schritte wurden bereits bearbeitet. Suche einen Schritt, den du wiederholen möchtest.','所有步骤都已练习。可以通过搜索选择想复习的内容。']);
     return;
   }
   bilingual(next,'p',advice.reason);routeLink(next,advice.node);
   if(advice.returnTo){
     const row=add(next,'p');
     bilingual(row,'span',['Danach erneut üben:','之后再练：']);
     routeLink(row,advice.returnTo);
   }
 }
 const entry=document.querySelector('#entry-check');
 const form=entry.querySelector('form'), result=entry.querySelector('[role=status]');
 for(const question of entryQuestions){
   const field=add(form,'fieldset');
   bilingual(field,'legend',question.question);
   question.options.forEach((value,index)=>{
     const label=add(field,'label');
     const radio=add(label,'input');radio.type='radio';radio.value=index;
     radio.name=question.id;radio.required=true;
     add(label,'span',value);
   });
 }
 const submit=bilingual(form,'button',['Einstieg empfehlen','推荐起点']);
 submit.type='submit';
 const skip=bilingual(form,'button',['Ohne Einstufung weiter','不做入门测验']);
 skip.type='button';
 skip.addEventListener('click',()=>{form.reset();result.replaceChildren();entry.open=false;entry.querySelector('summary').focus()});
 form.addEventListener('change',()=>result.replaceChildren());
 form.addEventListener('submit',event=>{
   event.preventDefault();
   const formData=new FormData(form), answers={};
   for(const q of entryQuestions){const value=formData.get(q.id);if(value!==null)answers[q.id]=Number(value);}
   const advice=evaluateEntry(answers,network.nodes);
   result.replaceChildren();
   if(!advice)return;
   bilingual(result,'p',advice.reason);
   routeLink(result,advice.node);
   result.focus();
 });
 refresh();
 return refresh;
}
