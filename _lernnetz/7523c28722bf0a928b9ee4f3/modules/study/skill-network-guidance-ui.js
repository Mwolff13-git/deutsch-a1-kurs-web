import {readJSON} from './assets.js';
import {canDisplayNetwork,canDisplayNetworkTarget} from './exam-network-policy.js';
import {watchExamState} from './exam-attempts.js';
import {validateCatalogue} from './model.js';
import {recommendNext,guidanceCandidates,guidanceTitle,entryQuestions,evaluateEntry} from './skill-network-guidance.js';

export function mountGuidance({network,add,bilingual,progress,selected,selectedTargets=()=>[],loadCourseRows,onAdvice,scopedHref=href=>href,projection=()=>null,requiresProjection=false}){
 const next=document.querySelector('#next-skill-content');
 let catalogue,courseRows,loadingCatalogue,loadingRows,index;
 const routeLink=(parent,node,href)=>{
   if(!canDisplayNetworkTarget({...node,href}))return null;
   const a=bilingual(parent,'a',guidanceTitle(node));
   a.href=scopedHref(href);a.className='open-step';
   const check=event=>{if(!canDisplayNetworkTarget({...node,href:a.href}))event.preventDefault();};
   for(const event of ['click','auxclick','contextmenu'])a.addEventListener(event,check);
   return a;
 };
 function refresh(){
   if(!canDisplayNetwork()){
     onAdvice?.(null,null);
     next.replaceChildren();
     return;
   }
   const snapshot=progress.snapshot();
   const projected=projection();
   index=guidanceCandidates(network,catalogue,courseRows,projected);
   if(snapshot.warnings?.some(w=>['storage','damaged'].includes(w))||requiresProjection&&!projected){
     onAdvice?.(null,snapshot);next.replaceChildren();
     bilingual(next,'p',snapshot.warnings?.some(w=>['storage','damaged'].includes(w))?
       ['Lernstand nicht verfügbar.','学习进度不可用。']:['Lernziele werden geladen. Falls nötig, lade das Lernnetz erneut.','正在加载学习目标。必要时请重新加载学习网络。']);
     return;
   }
   const unknown=[...snapshot.records.values()].some(record=>
     (record.dueAt!==null||record.result==='attempted')&&record.taskId.includes('/')&&!index.canonical.has(record.taskId));
   if(!loadingCatalogue&&(unknown||snapshot.sequences.length||snapshot.preferredSkill||snapshot.lastPracticed)){
     loadingCatalogue=readJSON('inhalte/lernen/katalog.json',{recover:false}).then(validateCatalogue).then(items=>{
       if(!canDisplayNetwork())return;
       catalogue=new Map(items.map(item=>[item.id,item]));
       index=null;
       refresh();
     }).catch(()=>{loadingCatalogue=null;});
   }
   if(catalogue&&unknown&&!loadingRows){
     loadingRows=loadCourseRows().then(items=>{
       if(!items||!canDisplayNetwork()){loadingRows=null;return;}
       courseRows=items;
       index=null;
       refresh();
     }).catch(()=>{loadingRows=null;});
   }
   const advice=recommendNext(network,snapshot,{selected:selected(),selectedTargets:selectedTargets(),index});
   onAdvice?.(advice,snapshot);
   next.replaceChildren();
   if(!advice){
     bilingual(next,'p',['Alle Schritte wurden bereits bearbeitet. Suche einen Schritt, den du wiederholen möchtest.','所有步骤都已练习。可以通过搜索选择想复习的内容。']);
     return;
   }
   bilingual(next,'p',advice.reason);routeLink(next,advice.node,advice.node.href);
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
   if(!canDisplayNetwork())return;
   const formData=new FormData(form), answers={};
   for(const q of entryQuestions){const value=formData.get(q.id);if(value!==null)answers[q.id]=Number(value);}
   const advice=evaluateEntry(answers,network.nodes);
   result.replaceChildren();
   if(!advice)return;
   bilingual(result,'p',advice.reason);
   routeLink(result,advice.node,'./'+advice.node.href);
   if(!progress.suggestEntry(advice.node.id).ok){
     bilingual(result,'p',['Die Empfehlung konnte nicht gespeichert werden.','未能保存推荐起点。']);
   }
   refresh();
   result.focus();
 });
 watchExamState(()=>{if(!canDisplayNetwork()){entry.open=false;result.replaceChildren();next.replaceChildren();}});
 refresh();
 return refresh;
}
