import {node,dual} from './components.js?v=skills-site3';
import {studyTopicControls} from './learning-sequence-study-ui.js';
import {buildTopicFilter} from './learning-topic-navigation.js';
export const practiceCategories={
  all:['Alle Bereiche','所有类别'],modul:['Themenmodule','主题模块'],kurs:['A1-Lektionen','A1 课程'],
  wissen:['Wortschatz','词汇'],lesen:['Lesetraining','阅读练习'],schreiben:['Schreibtraining','写作训练'],
  pruefung:['Prüfungstraining','考试练习'],extra:['Weitere Übungen','更多练习']
};
export const practiceGroup=s=>s.track||(/^module-/.test(s.id)?'modul':/^(course|a1)-/.test(s.id)?'kurs':/^vocab-/.test(s.id)?'wissen':/^exam-/.test(s.id)?'pruefung':'extra');
export function groupPractice(sets){
  const groups=new Map(Object.keys(practiceCategories).filter(k=>k!=='all').map(k=>[k,[]]));
  for(const s of sets)(groups.get(practiceGroup(s))??groups.get('extra')).push(s);
  return groups;
}
const types={
 card:['Lernkarte','学习卡'],listen:['Hören','听力'],choice:['Auswahlaufgabe','选择题'],order:['Reihenfolge','排序'],
 self:['Selbst prüfen','自我检查'],text:['Schreiben','写作'],form:['Formular','表格'],match:['Zuordnen','配对']
};
export function moduleTile(set,{opened,filters,load,link}){
  const li=node('li'),details=node('details',null,'study-module');
  details.dataset.module=set.id;
  const summary=dual('summary',set.title,set.zh);
  summary.append(dual('small',set.count+' Einträge',set.count+' 项'));
  const body=node('div',null,'study-module-body');details.append(summary,body);li.append(details);
  const related=studyTopicControls(set.id);
  if(related)details.insertBefore(related,body);
  let loaded=false,busy=false;
  async function fill(){
    if(loaded||busy)return;
    busy=true;
    body.replaceChildren(dual('p','Aufgaben laden …','正在加载练习…','hint'));
    try{
      const rows=await load(set);
      const ul=node('ul',null,'study-module-items');
      const render=items=>{
        ul.replaceChildren();
        for(const {entry:e,index:i} of items){
          const item=node('li');
          const [de,zh]=types[e.type]??['Übung','练习'];
          const a=link((i+1)+'. '+de,zh,'#ueben/'+set.id+'/'+e.id);
          if(e.type==='card')a.append(dual('small',e.prompt,e.zh));
          item.append(a);ul.append(item);
        }
      };
      const append=(parent,child)=>{parent.append(child);return child;};
      body.replaceChildren();
      buildTopicFilter(body,rows,render,(parent,tag,copy)=>append(parent,node(tag,copy)),(parent,tag,copy)=>append(parent,dual(tag,...copy)),{
        selected:filters?.get(set.id),onChange:mode=>filters?.set(set.id,mode),
      });
      body.append(ul);loaded=true;
    }catch{
      const retry=dual('button','Erneut versuchen','重试');retry.type='button';retry.addEventListener('click',fill);
      body.replaceChildren(dual('p','Aufgaben konnten nicht geladen werden.','无法加载练习。','hint'),retry);
    }finally{busy=false;}
  }
  details.open=opened.has(set.id);
  details.addEventListener('toggle',()=>{
    if(!details.isConnected)return;
    if(details.open){opened.add(set.id);void fill();}
    else opened.delete(set.id);
  });
  if(details.open)void fill();
  return li;
}
