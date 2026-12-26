import {dual,node} from './components.js';
import {GRAMMAR_ROUND_SIZE} from '../../verben/modules/v18-progress-store.js';

const verbStatuses=[
  ['learned','Gelernt','已学会'],['working','In Arbeit','学习中'],
  ['review','Wiederholen','待复习'],['new','Neu','新动词'],
];
const unavailable=()=>dual('span','Lernstand nicht verfügbar','暂时无法读取学习进度','hint');
const loading=()=>dual('span','Lernstand lädt …','正在加载学习进度…','hint');
const metric=(de,zh)=>dual('span',de,zh,'hint');
function meter(done,total,de,zh){
  const bar=node('progress');
  bar.max=total;bar.value=done;
  bar.setAttribute('aria-label',de+' · '+zh);
  return bar;
}
function setMetrics(host,rows){
  const next=host.cloneNode(false);next.append(...rows);
  if(!host.isEqualNode(next))host.replaceChildren(...rows);
}
function verbMetrics(state,detail,pending){
  const rows=[],v=state.verbs;
  if(v){
    rows.push(metric(v.learned+' / '+v.total+' Verben gelernt','已学会 '+v.learned+' / '+v.total+' 个动词'),
      meter(v.learned,v.total,'Gelernte Verben','已学会的动词'));
    if(detail){
      const statuses=node('ul',null,'course-module-statuses');
      for(const [key,de,zh] of verbStatuses)statuses.append(dual('li',v[key]+' '+de,zh+' '+v[key]));
      rows.push(statuses);
    }
  }else rows.push(pending?loading():unavailable());
  if(detail){
    const levels=node('div',null,'course-module-levels');
    levels.append(dual('strong','Gemeisterte Verb-Level','已掌握的动词等级'));
    if(state.levels){
      const list=node('ul',null,'course-module-statuses');
      for(const level of [1,2,3]){
        const value=state.levels[level],count=value===null?'':String(value);
        list.append(dual('li','Level '+level+': '+(count||'nicht verfügbar'),'第 '+level+' 级：'+(count||'暂不可用')));
      }
      levels.append(list,metric('Ein Verb kann in mehreren Levels zählen.','同一个动词可以计入多个等级。'));
    }else levels.append(pending?loading():unavailable());
    rows.push(levels);
  }
  return rows;
}
function grammarMetrics({baseline,practice},detail,pending){
  const rows=[];
  if(baseline){
    const {attempts,best}=baseline;
    const de=attempts===1?'1 abgeschlossene Runde':attempts+' abgeschlossene Runden';
    const zh='已完成 '+attempts+' 轮';
    const bestDe=attempts?', Bestwert '+best+' / '+GRAMMAR_ROUND_SIZE:'';
    const bestZh=attempts?'，最高 '+best+' / '+GRAMMAR_ROUND_SIZE:'';
    rows.push(metric('Klassische Grammatikrunde: '+de+bestDe,'基础语法：'+zh+bestZh));
    if(attempts)rows.push(meter(best,GRAMMAR_ROUND_SIZE,'Bestwert der klassischen Grammatikrunde','基础语法最高分'));
  }else rows.push(metric('Klassische Grammatikrunde: Lernstand nicht verfügbar','基础语法：暂时无法读取学习进度'));
  if(practice){
    const {correct,attempted,truncated}=practice;
    const objective=correct===1?'1 Vertiefungsaufgabe':correct+' verschiedene Vertiefungsaufgaben';
    rows.push(metric(objective+' im gespeicherten Verlauf beim ersten Versuch richtig gelöst.',
      '在保留的记录中，有 '+correct+' 道不同的进阶题首次作答正确。'));
    if(detail){
      rows.push(metric('Im gespeicherten Verlauf bearbeitet: '+attempted+' verschiedene Aufgaben mit eindeutiger Lösung.',
        '保留的记录中，共作答过 '+attempted+' 道不同的有明确答案的题。'));
    }
    if(truncated)rows.push(correct===0?metric(
      'Keine richtige Antwort auf Vertiefungsaufgaben im erhaltenen Verlauf nachweisbar. Ältere Versuche können fehlen.',
      '保留的记录中未找到答对的进阶题。较早的作答可能不在记录中。'):metric(
      'Ältere Versuche können in den gespeicherten Daten fehlen.','较早的作答可能不在保留的记录中。'));
    else if(detail&&attempted===0)rows.push(metric('Noch keine gespeicherten Antworten.','尚无已保存的作答记录。'));
  }else rows.push(pending?loading():metric('Vertiefung: Lernstand nicht verfügbar','进阶练习：暂时无法读取学习进度'));
  return rows;
}
export function createCourseVerbProgressSlot(id,detail=false){
  const el=node(detail?'div':'span',null,'course-verb-progress-slot course-progress-line');
  el.dataset.verbProgress=id;
  el.dataset.moduleAccent=id;
  if(detail)el.dataset.detail='';
  else el.id='course-'+id+'-progress-description';
  el.append(loading());
  return el;
}
export function patchCourseVerbProgress(page,state,{pending=false}={}){
  for(const host of page.querySelectorAll('[data-verb-progress]')){
    const detail=Object.hasOwn(host.dataset,'detail');
    const rows=host.dataset.verbProgress==='verben'?verbMetrics(state,detail,pending):grammarMetrics(state,detail,pending);
    setMetrics(host,rows);
  }
}
