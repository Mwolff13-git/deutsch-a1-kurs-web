import {createCourseVerbProgressSlot} from './course-verb-progress-view.js';
import {resolveNumberGroups} from './course-number-groups.js';
import {dual,node,focus,reveal} from './components.js';
import {carryNetworkOrigin,carryCourseModule,networkReturnHref,networkSearchHref} from './network-return-route.js';
import {courseIcon} from './course-navigation.js';
import {courseModuleEntryHref,courseModuleEntryLabel,courseModuleVariants,findCourseModuleRows,moduleDefinitions,courseProgressReadable,courseRevisitTarget,coursePracticeHash} from './course-dashboard-model.js';
import {courseResumeTarget} from './course-resume.js';
import {examRoute} from './exam-attempt-ui.js';
import {canon} from './model.js';
import {canonicalTaskId} from './learning-progress-v2.js?v=netz35';
import {sequenceForTask} from './learning-sequence-navigation.js';
import {verbResumeHref} from '../../verben/modules/verb-resume-model.js';

const makeLink=(href,de,zh,cls)=>{const a=dual('a',de,zh,cls);a.href=carryCourseModule(carryNetworkOrigin(href));return a;};
export const coursePracticeBackLink=()=>makeLink(coursePracticeHash,'Zur Übungsauswahl','返回练习选择','course-text-link');
function stackedCopy(de,zh){
  const copy=node('span',null,'course-copy');
  const detail=node('span',zh,'course-copy-zh');detail.lang='zh-Hans';
  copy.append(node('strong',de),detail);
  return copy;
}
function tile({id,label,href},cls='course-tile'){
  const a=node('a',null,cls);
  a.href=id==='lernnetz'?networkReturnHref(href,undefined,{restore:false}):carryCourseModule(href);a.dataset.moduleAccent=id;
  a.append(courseIcon(id),stackedCopy(...label));
  if(cls==='course-wide-tile')a.append(courseIcon('weiter'));
  return a;
}
const literacy=[
  {id:'lesen',label:['Lesen','阅读'],href:'#ueben/goethe-a1-lesen-alltag'},
  {id:'schreiben',label:['Schreiben','写作'],href:'#ueben/goethe-a1-schreiben-alltag'},
];
function literacyTile(){
  const group=node('div',null,'course-tile course-literacy-tile');
  group.setAttribute('role','group');
  group.setAttribute('aria-label','Lesen und Schreiben · 阅读与写作');
  for(const {id,label,href} of literacy){
    const link=node('a',null,'course-literacy-link');
    link.href=carryNetworkOrigin(href);
    link.dataset.moduleAccent=id;
    link.append(courseIcon(id),stackedCopy(...label));
    group.append(link);
  }
  return group;
}
const wide=[
  {id:'lernnetz',label:['Lernnetz','学习网络'],href:'./faehigkeiten-baum.html'},
  {id:'pruefungen',label:['Prüfungen','考试练习'],href:'#pruefungen'},
];
const hasModuleProgress=id=>id==='verben'||id==='grammatik';
const progressLabels={kurs:['Fortschritt im Kurskatalog','课程目录进度'],lernweg:['Lernweg','学习路径'],
  ...Object.fromEntries(moduleDefinitions.map(({id,label})=>[id,label]))};

function progressMeter(label,count){
  const bar=node('progress');
  bar.max=count.total||1;bar.value=count.done;
  bar.setAttribute('aria-label',label.join(' · '));
  return bar;
}
function progressLine(id,count){
  const row=node('div',null,'course-progress-line');
  row.dataset.moduleAccent=id;
  const label=stackedCopy(...progressLabels[id]);
  const bar=progressMeter(progressLabels[id],count);
  const numbers=dual('span',count.done+' / '+count.total+' abgeschlossen',
    '已完成 '+count.done+' / '+count.total,'hint');
  row.append(label,bar,numbers);
  return row;
}
function dashboardHeading(de,zh){
  return dual('h2',de,zh,'course-screen-heading');
}
export function courseStartResumeCopy(href,module){
  const kind=href.match(/#(lernweg|ueben)\//)?.[1];
  if(kind==='ueben'){
    const action=({
      hoeren:['Hörübung fortsetzen','继续听力练习'],
      satzbau:['Satzbauübung fortsetzen','继续句子结构练习'],
      wortschatz:['Wortschatz weiterlernen','继续学习词汇'],
    })[module]??['Übung fortsetzen','继续练习'];
    return {kind,kicker:['FREIES ÜBEN','自由练习'],title:action,action};
  }
  if(kind==='lernweg'){
    const action=['Lernweg fortsetzen','继续学习路径'];
    return {kind,kicker:['DEIN LERNWEG','学习路径'],title:action,action};
  }
  return {kind:null,kicker:['DEIN LERNWEG','学习路径'],title:['Mit dem Lernweg starten','开始学习'],action:['Lernweg öffnen','打开学习路径']};
}
export function courseStartActions({overview,snapshot,catalogue}){
  const hasHistory=!!overview?.latest||!!snapshot?.lastPracticed||!!snapshot?.activeSequence;
  const recommendation=hasHistory||snapshot?.entrySuggestion||snapshot?.preferredSkill?courseResumeTarget(snapshot,catalogue):null;
  const resume=hasHistory||recommendation?.kind==='entry'||(snapshot?.preferredSkill&&recommendation?.kind==='skill')?recommendation:null;
  const latest=overview?.latest;
  const sequenceId=resume?.kind==='sequence'&&resume.href.match(/^\.\/\?folge=([a-z0-9-]+)(?:&netz-gruppen=v2-voll)?#/i)?.[1];
  const active=sequenceId&&sequenceForTask(snapshot,resume.taskId,sequenceId)?resume:null;
  const same=active&&latest&&(active.href.split('#')[1]===latest.href.split('#')[1]||
    canonicalTaskId(active.taskId)===canonicalTaskId(latest.key));
  // If the latest ordinary item differs, keep it as primary and offer the
  // active sequence separately. If they match, preserve the sequence context.
  const available=resume?.kind==='sequence'?active:resume;
  const href=(same?active.href:latest?.href)||available?.href||'#lernweg';
  return {href,resume:available,sequence:active&&latest&&!same?active:null};
}
function createCourseVerbResumeSlot(){
  const section=node('section',null,'panel course-verb-resumes');
  section.dataset.courseVerbResumes='';section.hidden=true;
  const heading=dashboardHeading('Offene Verbrunden','未完成的动词练习');
  heading.id='course-verb-resume-heading';section.setAttribute('aria-labelledby',heading.id);
  const links=node('div',null,'course-verb-resume-links');
  section.append(heading,links);return section;
}
export function patchCourseVerbResumes(slot,records,nameFor=id=>id){
  const list=slot.lastElementChild;
  const existing=new Map([...list.children].map(link=>[link.getAttribute('href'),link]));
  let next=list.firstElementChild;
  for(const record of records){
    const href=verbResumeHref(record);
    if(!href)continue;
    const name=nameFor(record.id);
    const copy=record.mode==='level'?['Level '+record.level+' fortsetzen','继续第 '+record.level+' 级']:
      record.mode==='mixed'?['Gemischte Verbrunde fortsetzen','继续动词混合练习']:['Verbtraining fortsetzen','继续动词训练'];
    const link=existing.get(href)??node('a',null,'course-verb-resume-link');
    if(!link.hasAttribute('href'))link.setAttribute('href',href);
    if(link!==next)list.insertBefore(link,next);
    next=link.nextElementSibling;existing.delete(href);
    const count=record.answered+' / '+record.total;
    const children=[stackedCopy(copy[0]+' · '+name,copy[1]+' · '+name),
      dual('small',count+' beantwortet','已作答 '+count,'hint')];
    if(link.childElementCount!==children.length||children.some((child,i)=>!child.isEqualNode(link.children[i])))
      link.replaceChildren(...children);
  }
  for(const link of existing.values())link.remove();
  slot.hidden=!list.firstElementChild;
}
export function renderCourseStart(page,{overview,snapshot,catalogue,move,focusPractice=false}){
  const home=node('section',null,'course-home');
  const heading=dashboardHeading('Dein Lernweg','学习路径');heading.classList.add('course-sr');
  const hero=node('section',null,'study-resume course-hero');
  const readable=courseProgressReadable(snapshot);
  const {href,resume,sequence}=courseStartActions({overview,snapshot:readable?snapshot:null,catalogue});
  const copy=!readable?{kind:null,kicker:['DEIN LERNWEG','学习路径'],title:['Lernweg öffnen','打开学习路径'],action:['Lernweg öffnen','打开学习路径']}:resume?.kind==='entry'&&href===resume.href&&!overview?.latest
    ?{kind:'lernweg',kicker:['DEIN LERNWEG','学习路径'],title:['Empfohlener Einstieg','推荐学习起点'],action:['Vorschlag öffnen','打开推荐内容']}
    :resume?.kind==='skill'&&href===resume.href&&!overview?.latest&&!snapshot?.lastPracticed
      ?{kind:'lernweg',kicker:['DEIN LERNWEG','学习路径'],title:['Mit gewählter Fähigkeit starten','从所选技能开始'],action:['Fähigkeit öffnen','打开技能']}
      :courseStartResumeCopy(href,overview?.latest?.module);
  hero.append(dual('p',...copy.kicker,'course-kicker'),dual('h3',...copy.title));
  if(overview?.latest){
    const {set,title,titleZh}=overview.latest;
    hero.append(dual('p','Zuletzt: '+(title||set.title),'上次：'+(titleZh||set.zh),'hint'));
  } else if(resume) hero.append(dual('p',...resume.title,'hint'));
  else if(!readable)hero.append(dual('p','Der Lernstand ist gerade nicht verfügbar. Gespeicherte Daten bleiben unverändert.','暂时无法读取学习进度，已保存的数据保持不变。','hint'));
  else hero.append(dual('p','Von der ersten Lernkarte zur passenden Übung.','从第一张学习卡开始，再做配套练习。','hint'));
  if(copy.kind==='lernweg'&&overview?.counts.get('lernweg')?.done)hero.append(progressLine('lernweg',overview.counts.get('lernweg')));
  hero.append(makeLink(href,...copy.action,'study-resume-action'));
  const revisit=readable?courseRevisitTarget(overview):null;
  if(revisit)hero.append(makeLink(revisit.href,'Jetzt wiederholen','去复习','course-text-link course-start-review'));
  if(sequence)hero.append(makeLink(sequence.href,'Aktive Übungsfolge fortsetzen','继续当前练习流程','course-text-link'));
  const practiceHeading=dashboardHeading('Freies Üben','自由练习');
  practiceHeading.id='course-free-practice';practiceHeading.tabIndex=-1;
  const modules=node('div',null,'course-module-grid');
  modules.setAttribute('role','group');modules.setAttribute('aria-labelledby',practiceHeading.id);
  modules.append(...moduleDefinitions.map(m=>{
    const card=tile(m),count=overview?.counts.get(m.id);
    if(hasModuleProgress(m.id)){
      const copy=card.querySelector('.course-copy'),description=createCourseVerbProgressSlot(m.id);
      copy.id='course-'+m.id+'-tile-label';
      card.setAttribute('aria-labelledby',copy.id);
      card.setAttribute('aria-describedby',description.id);
      card.append(description);
    }
    if(count&&(count.done||m.id==='zahlen')){card.append(progressMeter(m.label,count));if(m.id==='zahlen')card.append(dual('small',count.done+' / '+count.total+' abgeschlossen','已完成 '+count.done+' / '+count.total,'hint'));}
    return card;
  }),literacyTile());
  const destinations=node('div',null,'course-wide-grid');destinations.append(...wide.map(m=>tile(m,'course-wide-tile')));
  const practiceLinks=node('div',null,'course-practice-links');
  const search=dual('a','Thema oder Übung finden','搜索主题或练习','course-text-link');
  search.href=networkSearchHref();
  practiceLinks.append(makeLink('#ueben','Alle Übungsbereiche','所有练习类别','course-text-link'),search);
  home.append(heading,hero,createCourseVerbResumeSlot(),practiceHeading,modules,practiceLinks,destinations,
    makeLink('#einstellungen','Einstellungen','设置','course-text-link'));
  page.replaceChildren(home);
  if(focusPractice){
    practiceHeading.focus({preventScroll:true});
    practiceHeading.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
  }else if(move)focus(heading);
}
export function renderCourseProgress(page,{overview,move,examState,clock=null,fullRailSeries=false}){
  const view=node('section',null,'course-home'), h=dashboardHeading('Dein Fortschritt','学习进度');
  const summary=node('section',null,'panel course-progress-summary');
  if(overview){
    const count=overview.counts.get('kurs'), percent=count.total?Math.floor(100*count.done/count.total):0;
    const chart=node('div',null,'course-progress-hero');
    const ring=node('div',null,'course-progress-ring');
    ring.setAttribute('aria-hidden','true');ring.style.setProperty('--course-done',percent+'%');
    ring.append(node('strong',percent+'%'));
    const text=node('div',null,'course-progress-hero-copy');
    text.append(progressLine('kurs',count),dual('p','Als abgeschlossen zählen gelernte Karten, richtig gelöste und selbst geprüfte Aufgaben. Ein Versuch allein zählt nicht.',
      '已完成包括学过的卡片、答对的练习和已自查的任务。仅尝试不计入。','hint'),
      dual('p',...(fullRailSeries?[
        'Gezählt werden nur Einträge im Kurskatalog. Zusätzliche Lernschritte und Prüfungen sind nicht enthalten.',
        '只统计课程目录中的条目，不含额外的学习步骤和考试。']:[
        'Gezählt werden nur Einträge im Kurskatalog. Eigene Lernschritte im Lernnetz, der Zugpilot und Prüfungen sind nicht enthalten.',
        '只统计课程目录中的条目，不含学习网络中的独立学习步骤、火车试学和考试。']),'hint'),
      dual('p','Verben und Grammatik haben eigene Kennzahlen und zählen nicht zum Kurskatalog-Fortschritt.',
        '动词和语法各有独立统计，不计入课程目录进度。','hint'));
    chart.append(ring,text);summary.append(chart);
    for(const id of ['lernweg','wortschatz','hoeren','satzbau','zahlen'])summary.append(progressLine(id,overview.counts.get(id)));
  }else summary.append(dual('p','Die Übersicht ist gerade nicht verfügbar. Deine gespeicherten Lernstände bleiben erhalten.','暂时无法显示概览，已保存的学习进度不受影响。','hint'));
  const review=node('section',null,'panel');
  const r=courseRevisitTarget(overview);
  if(r){
    review.append(dashboardHeading('Zum Wiederholen','建议复习'),
      makeLink(r.href,r.title||r.set.title,r.titleZh||r.set.zh,'course-text-link'));
  }else if(overview) review.append(dual('p','Noch keine Wiederholung vorgeschlagen.','暂无复习建议。','hint'));
  else review.append(dual('p','Wiederholungsvorschläge gerade nicht verfügbar.','暂时无法显示复习建议。','hint'));
  const moduleProgress=moduleDefinitions.filter(({id})=>hasModuleProgress(id)).map(m=>{
    const card=node('section',null,'panel course-module-progress');
    card.dataset.moduleAccent=m.id;
    card.append(dashboardHeading(...m.label),createCourseVerbProgressSlot(m.id,true),
      makeLink(m.href,...m.label,'course-text-link'));
    return card;
  });
  const other=node('section',null,'panel');
  const clockModule=moduleDefinitions.find(({id})=>id==='uhrzeit');
  other.append(makeLink(clockModule.href,...clockModule.label,'course-text-link'));
  if(clock)other.append(dual('p','Uhrzeit: '+clock.answered+' / 14 Lektionen mit mindestens einer Antwort. '+clock.correct+' / '+clock.attempts+' Antworten richtig.','时间：已作答 '+clock.answered+' / 14 课，'+clock.correct+' / '+clock.attempts+' 次回答正确。','hint'));
  else other.append(dual('p','Uhrzeit-Lernstand gerade nicht verfügbar.','时间学习进度暂不可用。','hint'));
  const examCount=examState?.ok?Object.keys(examState.completed).length:null;
  view.append(h,summary,review,...moduleProgress,other);
  if(examCount!==null){
    const exam=node('section',null,'panel');
    exam.append(dashboardHeading('Prüfungstraining','考试练习'),dual('p',
      examCount+' gespeicherte Ergebnisse','已保存 '+examCount+' 份结果','hint'),
      makeLink('#pruefungen','Zu den Prüfungen','查看考试练习','course-text-link'));
    view.append(exam);
  }
  page.replaceChildren(view);if(move)focus(h);
}
export function createCourseModuleViewState(){
  return {query:'',opened:new Map(),searchOpened:new Map()};
}
export function renderCourseModule(page,{id,index,move,state=createCourseModuleViewState()}){
  const m=moduleDefinitions.find(module=>module.id===id);
  const view=node('section',null,'study-area course-module-view');view.dataset.moduleAccent=id;
  const h=dashboardHeading(...m.label);
  view.append(coursePracticeBackLink(),h);
  if(id==='zahlen'&&index){
    try{
      const groups=resolveNumberGroups(index);
      view.append(makeLink('./uhr/','Uhrzeit üben','练习时间表达','course-text-link'));
      view.append(dual('p','Übe Zahlen in vorhandenen Kursaufgaben. Eine vollständige Zahlenreihe ist hier noch nicht enthalten.','用现有课程内容练习数字。目前尚未包含完整数字序列。','hint'));
      const field=dual('label','Themen und Aufgaben suchen','搜索主题与任务','study-field'), input=node('input');
      input.type='search';input.value=state.query;field.append(input);
      const result=node('p',null,'hint');result.setAttribute('role','status');
      const list=node('ul',null,'study-list');
      function draw(){
        if(state.query!==input.value){state.query=input.value;state.searchOpened.clear();}
        const searching=!!canon(state.query),opened=searching?state.searchOpened:state.opened;
        let count=0;
        const items=[];
        for(const group of groups){
          const rows=findCourseModuleRows(group.rows.map(r=>({...r,title:r.numberLabel[0]+' '+group.title[0],titleZh:r.numberLabel[1]+' '+group.title[1]})),state.query);
          if(!rows.length)continue;
          count+=rows.length;
          const ul=node('ul',null,'study-list study-module-items'),li=node('li');
          for(const row of rows){
            const item=node('li');
            item.append(makeLink(courseModuleEntryHref(row.href,id),...row.numberLabel));ul.append(item);
          }
          const box=reveal(...group.title,ul);box.className='study-module';
          const initial=opened.get(group.id)??searching;box.open=initial;let previous=initial;
          box.addEventListener('toggle',()=>{if(!box.isConnected||box.open===previous)return;previous=box.open;opened.set(group.id,box.open);});
          li.append(box);items.push(li);
        }
        result.replaceChildren(dual('span',count+' Einträge',count+' 项'));list.replaceChildren(...items);
      }
      input.addEventListener('input',draw);draw();view.append(field,result,list);
    }catch{view.append(dual('p','Zahlenauswahl konnte nicht vollständig geladen werden.','数字练习未能完整加载。','hint'));}
    page.replaceChildren(view);if(move)focus(h);return;
  }
  const rows=index?.byModule.get(id);
  if(!rows){
    view.append(dual('p','Diese Auswahl ist gerade nicht verfügbar.','暂时无法显示此练习类别。','hint'),
      makeLink('#ueben','Alle Übungsbereiche','所有练习类别','course-text-link'));
  }else{
    const field=dual('label','Themen und Aufgaben suchen','搜索主题与任务','study-field'), input=node('input');
    input.type='search';input.value=state.query;field.append(input);
    const result=node('p',null,'hint');result.setAttribute('role','status');
    const groups=node('ul',null,'study-list');
    const variants=courseModuleVariants(rows);
    function draw(){
      if(state.query!==input.value){
        state.query=input.value;
        state.searchOpened.clear();
      }
      const searching=!!canon(state.query);
      const opened=searching?state.searchOpened:state.opened;
      const found=findCourseModuleRows(rows,state.query);
      const bySet=new Map();
      for(const row of found){
        if(!bySet.has(row.set.id))bySet.set(row.set.id,[]);
        bySet.get(row.set.id).push(row);
      }
      result.replaceChildren(dual('span',found.length+' Einträge',found.length+' 项'));
      groups.replaceChildren(...[...bySet.values()].map(entries=>{
        const li=node('li'), set=entries[0].set;
        const ul=node('ul',null,'study-list study-module-items');
        for(const row of entries){
          const item=node('li'), number=variants.get(row.key);
          const [de,zh]=courseModuleEntryLabel(row);
          const link=makeLink(courseModuleEntryHref(row.href,id),de||m.label[0],zh||m.label[1]);
          if(number)link.append(dual('small','Variante '+number,'第 '+number+' 项','hint course-variant'));
          item.append(link);
          ul.append(item);
        }
        const box=reveal(set.title,set.zh,ul);
        box.className='study-module';
        const initiallyOpen=opened.get(set.id)??(searching||bySet.size===1);
        box.open=initiallyOpen;
        let previous=initiallyOpen;
        box.addEventListener('toggle',()=>{
          // Setting open while restoring the UI also dispatches toggle.
          if(!box.isConnected||box.open===previous)return;
          previous=box.open;
          opened.set(set.id,box.open);
        });
        li.append(box);return li;
      }));
    }
    input.addEventListener('input',draw);draw();view.append(field,result,groups);
  }
  page.replaceChildren(view);if(move)focus(h);
}
export function renderCourseExams(page,{sets,examState,move}){
  const view=node('section',null,'study-area course-exams');view.dataset.moduleAccent='pruefungen';
  const h=dashboardHeading('Prüfungen','考试练习'),list=node('ul',null,'study-list');
  for(const set of sets){
    const li=node('li'),a=makeLink(examRoute(set.id),set.title,set.zh);
    const saved=examState?.ok&&Object.hasOwn(examState.completed,set.id);
    if(saved)a.append(dual('small','Ergebnis gespeichert','已有考试结果','hint'));
    li.append(a);list.append(li);
  }
  view.append(makeLink('#start','Start','首页','course-text-link'),h,
    dual('p','Wähle ein Prüfungstraining. Lösungen bleiben während des Versuchs verborgen.',
      '选择一项模拟考试。作答期间不会显示答案。','hint'),list);
  page.replaceChildren(view);if(move)focus(h);
}
