import {courseStudyNavigation} from './course-study-origin.js';
import {courseFinishReady,courseRepeatHref} from './course-dashboard-model.js';
import {saveSkillResult} from './skill-network-progress.js';
import {node, dual, focus} from './components.js?v=skills-site3';
import {audioControl} from './audio.js?v=skills-site3';
import {exercise} from './exercise.js?v=skills-site3';
import {pilotTitle, pilotSections, pilotSteps, pilotRoute} from './rail-pilot-data.js?v=skills-site3';

function link(de, zh, href, className = 'pilot-link') {
  const anchor = dual('a', de, zh, className);
  anchor.href = href;
  return anchor;
}

const railNavigation=courseStudyNavigation();
const seriesLink=(...args)=>railNavigation.carry(link(...args));

function overview(repeating=false) {
  const list = node('ol', null, 'pilot-sections');
  for (const section of pilotSections) {
    const item = node('li');
    item.append(seriesLink(...section.title, courseRepeatHref(pilotRoute(section.steps[0].id),repeating)));
    list.append(item);
  }
  return list;
}

export function renderPilot(page, {key, step, move, dispose, renderEntry, trackEntry, sourceSet=()=>undefined, repeating=false, sequenceContext=false, fullRailSeries=false}) {
  const stepHref=id=>courseRepeatHref(pilotRoute(id),!!id&&repeating);
  const view = node('section', null, 'study-area rail-pilot');
  view.dataset.pilotStep = step?.id ?? (key === 'abschluss' ? 'abschluss' : 'uebersicht');
  const panel = node('article', null, 'panel');
  const heading = dual('h2', ...(step?.title ?? pilotTitle));
  const toolbar = node('div', null, 'study-toolbar');
  const returnHref=railNavigation.returnHref();
  if (step || key === 'abschluss') toolbar.append(seriesLink(...(fullRailSeries?['Übersicht der Lernreihe','学习系列总览']:['Pilotübersicht','试学目录']), pilotRoute()));
  if(returnHref)toolbar.append(link('Zum Lernnetz zurück', '返回学习网络', returnHref));
  if(step||toolbar.childElementCount)view.append(toolbar);
  view.append(heading,panel);

  if (key === 'abschluss') {
    panel.append(
      dual('h3', ...(fullRailSeries?['Abschluss der Lernreihe','学习系列结束']:['Abschluss des Piloten','试学结束'])),
      dual('p', 'Wiederhole einen Abschnitt oder lerne im Reisezweig weiter.', '你可以复习某一部分，也可以继续学习旅行分支。'),
      link('Weiter zum Hotel', '继续学习酒店场景', '#lernweg/faehigkeiten/unterwegs/unterwegs-zimmer', 'pilot-link pilot-primary'),
      overview(true),
    );
  } else if (!step) {
    panel.append(
      dual('h3', 'Dein Lernpfad', '你的学习路径'),
      dual('p', 'Übe erst Zahlen und Uhrzeiten. Lies dann einen Fahrplan und schreib zum Schluss eine Nachricht zu einer Durchsage.',
        '先练习数字和时间，再读时刻表，最后听广播写一条消息。'),
      seriesLink('Mit Zahlen beginnen', '从数字开始', pilotRoute(pilotSteps[0].id), 'pilot-link pilot-primary'),
      overview(),
    );
  } else {
    const index = pilotSteps.findIndex(candidate => candidate.id === key);
    const position=fullRailSeries?
      [`Lernschritt ${index+1} von ${pilotSteps.length}`,`第 ${index+1} 步，共 ${pilotSteps.length} 步`]:
      [`Zugpilot · ${index+1} von ${pilotSteps.length}`,`火车试学 · 第 ${index+1} 步，共 ${pilotSteps.length} 步`];
    if(sequenceContext){
      const pilotPosition=node('details',null,'pilot-position');
      pilotPosition.append(dual('summary',...(fullRailSeries?['Position in der Lernreihe','学习系列进度']:['Zugpilot-Position','火车试学位置'])),dual('p',...position));toolbar.append(pilotPosition);
    }else toolbar.append(dual('span',...position,'counter'));
    const previous = seriesLink('Zurück', '上一步', stepHref(pilotSteps[index - 1]?.id));
    const navigation = node('nav', null, 'pilot-actions');
    navigation.setAttribute('aria-label', fullRailSeries?'Schritte der Lernreihe · 学习系列步骤':'Schritte im Pilot · 试学步骤');
    navigation.append(previous);
    const progress = trackEntry('zug-'+step.id, result => {
      if(step.audioSource && result==='reviewed')saveSkillResult('unterwegs-zugpilot','learned');
    });
    for(const event of ['click','keydown'])panel.addEventListener(event,e=>{if(!progress.allowed()){e.preventDefault();e.stopImmediatePropagation();}},{capture:true});
    progress.sequence.watchSequenceContext((active, permitted)=>{
      navigation.hidden=active||!permitted;
    });
    panel.append(progress.sequence.before);
    if (step.audioSource) {
      panel.append(
        dual('p', step.entry.prompt, step.entry.zh, 'study-answer phrase'),
        dual('p', 'Hör die Ansage einmal in normalem Tempo bis zum Ende. Danach kannst du deine Nachricht eingeben.',
          '请先用正常速度听完整段广播，然后输入你的消息。', 'hint'),
      );
      let enableWriting = () => {};
      const player = audioControl(step.audio, dispose, () => enableWriting(),{allowed:progress.allowed});
      if (!player) throw Error('Invalid pilot audio');
      panel.append(player, progress.box);
      const finish = seriesLink(...(fullRailSeries?['Lernreihe abschließen','完成学习系列']:['Pilot abschließen','完成试学']), pilotRoute('abschluss'), 'pilot-link pilot-primary');
      finish.hidden = !!progress.writingDraft?.isDirty()||!courseFinishReady(progress.priorResult,{repeating,sequenceContext});
      if(repeating||sequenceContext)panel.append(dual('p',
        'Prüfe deine neue Nachricht, um diesen Durchgang abzuschließen.',
        '请自查新写的消息，以完成本轮练习。','hint'));
      const unlock = exercise(step.entry, panel, {
        unlocked: false,
        writingDraft:progress.writingDraft, allowed:progress.allowed,
        onResult: result => {
          const saved=progress.onResult(result);
          finish.hidden = result !== 'reviewed'||saved===false;
          return saved;
        },
      });
      const message = panel.querySelector('textarea');
      message.disabled = true;
      enableWriting = () => {
        message.disabled = false;
        unlock();
      };
      message.addEventListener('input', () => { finish.hidden = true; });
      navigation.append(finish);
    } else {
      renderEntry(panel, step.entry, dispose, progress.box, progress.onResult,step.source?sourceSet(step.source[0]):undefined,progress.writingDraft,progress.allowed);
      navigation.append(seriesLink('Weiter', '下一步', stepHref(pilotSteps[index + 1].id), 'pilot-link pilot-primary'));
    }
    progress.sequence.watchFields(panel);
    panel.append(progress.sequence.after);
    view.append(navigation);
  }
  page.replaceChildren(view);
  if (move) focus(heading);
}
