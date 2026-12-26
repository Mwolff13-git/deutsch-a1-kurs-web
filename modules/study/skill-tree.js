import {networkReturnHref} from './network-return-route.js';
import {courseStudyNavigation} from './course-study-origin.js';
import {courseFinishReady,courseRepeatHref} from './course-dashboard-model.js';
import {node, dual, focus} from './components.js?v=skills-site3';
import {pilotRoute} from './rail-pilot-data.js?v=skills-site3';
import {railSeriesLinkTitle,railSeriesTitle} from './rail-series-labels.js';
import {skillPaths, skillsRoute, skillsTitle} from './skill-tree-data.js?v=netz11';

const skillNavigation=courseStudyNavigation();

function link(de, zh, href, primary = false) {
  const anchor = dual('a', de, zh, primary ? 'pilot-link pilot-primary' : 'pilot-link');
  anchor.href = href;
  return anchor;
}

const railLinkTitle=full=>full?railSeriesLinkTitle:['Direkt zum Zugpilot','直接打开火车试学'];
const pathDescription=(path,full)=>full&&path.id==='unterwegs'?
  ['Finde den Weg, übe Fahrplan und Zugdurchsagen und lies einen Hotelhinweis.','练习问路、读时刻表和听火车广播，并看懂酒店提示。']:path.description;

export function skillsInvitation(fullRailSeries=false) {
  const section = node('aside', null, 'pilot-invitation skills-invitation');
  section.append(dual('h3', ...skillsTitle), dual('p', 'Ein Einstieg und vier Wege für den Alltag.', '一个共同起点，四条日常学习路径。'),
    link('Fähigkeitenbaum öffnen', '打开技能树', skillsRoute(), true),
    link(...railLinkTitle(fullRailSeries), pilotRoute()),
    link('Gezielt üben', '专项练习', '#ueben'));
  return section;
}

function pathCard(path, recommended, fullRailSeries=false) {
  const card = node('article', null, 'panel skill-path');
  card.dataset.skillPath = path.id;
  card.append(dual('h3', ...path.title), dual('p', ...pathDescription(path,fullRailSeries)),
    link(recommended ? 'Mit dem Einstieg beginnen' : 'Zweig öffnen', recommended ? '开始学基础' : '打开分支', skillsRoute(path.id), recommended));
  return card;
}

function pathLinks(view, path, fullRailSeries) {
  const grid = node('div', null, 'skills-grid');
  for (const other of skillPaths) {
    if (other !== path) grid.append(pathCard(other, false, fullRailSeries));
  }
  view.append(grid);
}

export function renderSkills(page, {path, step, stepId, move, dispose, renderEntry, trackEntry, sourceSet=()=>undefined, repeating=false, sequenceContext=false, fullRailSeries=false}) {
  const stepHref=(pathId,stepId)=>courseRepeatHref(skillsRoute(pathId,stepId),repeating);
  const view = node('section', null, 'study-area rail-pilot skills-view');
  view.dataset.skillView = step?.id ?? (path ? path.id + (stepId === 'abschluss' ? '-abschluss' : '') : 'uebersicht');
  const toolbar = node('nav', null, 'study-toolbar');
  toolbar.setAttribute('aria-label', 'Lernbereiche · 学习区域');
  const returnHref=skillNavigation.returnHref();
  const branchLink=(...args)=>skillNavigation.carry(link(...args));
  const netLink=href=>link('Zum Lernnetz zurück', '返回学习网络', href);
  if(step)toolbar.append(branchLink('Abschnitt', '学习目录', stepHref(path.id)));
  else if(path)toolbar.append(link(...skillsTitle, skillsRoute()));
  if(returnHref)toolbar.append(netLink(returnHref));
  const heading = dual('h2', ...(path?.title ?? skillsTitle));
  if(toolbar.childElementCount)view.append(toolbar);
  view.append(heading);
  if (!path) {
    const [start, ...branches] = skillPaths;
    const recommended = node('section', null, 'study-area');
    recommended.append(dual('p', 'Empfohlener Einstieg', '推荐从这里开始', 'eyebrow'), pathCard(start, true));
    const grid = node('div', null, 'skills-grid');
    for (const branch of branches) grid.append(pathCard(branch, false, fullRailSeries));
    view.append(link('Animierte Baumansicht', '动画树状图', networkReturnHref('./faehigkeiten-baum.html',undefined,{restore:false}), true));
    view.append(recommended, dual('h3', 'Vier Lernzweige', '四条学习分支'), grid);
  } else if (!step && stepId === 'abschluss') {
    view.append(dual('p', 'Wähle einen weiteren Zweig oder wiederhole diesen Abschnitt.', '选择另一条分支，或复习这一部分。'),
      branchLink('Abschnitt wiederholen', '复习这一部分', courseRepeatHref(skillsRoute(path.id),true), true));
    pathLinks(view, path, fullRailSeries);
  } else if (!step) {
    const panel = node('article', null, 'panel');
    panel.append(dual('p', ...pathDescription(path,fullRailSeries)), branchLink('Ersten Schritt öffnen', '打开第一步', stepHref(path.id, path.steps[0].id), true));
    if (path.id === 'unterwegs') panel.append(link(...railLinkTitle(fullRailSeries), pilotRoute()));
    const transfers = path.steps.filter(item => item.transferTitle);
    if (transfers.length) {
      const extra = node('section', null, 'panel');
      extra.append(dual('h3', 'Im Alltag anwenden', '学以致用'),
        dual('p', 'Verbinde, was du aus anderen Lernzweigen schon kennst.', '把其他学习分支中学到的知识用起来。'));
      for (const item of transfers) extra.append(branchLink(...item.transferTitle, stepHref(path.id, item.id)));
      view.append(panel, extra);
    } else view.append(panel);
  } else {
    const index = path.steps.findIndex(candidate => candidate.id === step.id);
    const following = path.steps[index + 1];
    const panel = node('article', null, 'panel');
    const footer = node('nav', null, 'pilot-actions');
    footer.setAttribute('aria-label', 'Schritte im Abschnitt · 学习步骤');
    const previous = path.steps[index - 1];
    footer.append(branchLink('Zurück', '上一步', stepHref(path.id, previous?.id)));
    const next = following
      ? branchLink('Weiter', '下一步', stepHref(path.id, following.id), true)
      : branchLink('Abschnitt abschließen', '完成这一部分', skillsRoute(path.id, 'abschluss'), true);
    const pathPosition = dual('span', (index + 1) + ' / ' + path.steps.length, '进度', 'counter');
    toolbar.append(pathPosition);
    if (step.pilot) {
      panel.append(dual('h3', ...(fullRailSeries?railSeriesTitle:['Zugpilot','火车试学'])),
        dual('p', ...(fullRailSeries?[
          'Übe Fahrpläne und Zugdurchsagen. Am Ende führt ein Link zurück in diesen Zweig.',
          '练习读时刻表和听火车广播。结束后可通过链接返回这一分支。']:[
          'Übe Fahrpläne und Durchsagen im Zugpilot. Am Ende führt ein Link zurück in diesen Zweig.',
          '在火车试学中练习读时刻表和听广播。结束后可通过链接返回这一分支。'])),
        link(...(fullRailSeries?railSeriesLinkTitle:['Zugpilot öffnen','打开火车试学']), pilotRoute(), true));
    } else {
      const requiresSelfCheck = !following && step.entry.type === 'self';
      const progress = trackEntry(step.id);
      next.hidden = requiresSelfCheck&&(!!progress.writingDraft?.isDirty()||!courseFinishReady(progress.priorResult,{repeating,sequenceContext}));
      if(requiresSelfCheck&&(repeating||sequenceContext))panel.append(dual('p',
        'Prüfe deinen neuen Text, um diesen Durchgang abzuschließen.',
        '请自查新写的文本，以完成本轮练习。','hint'));
      panel.append(progress.sequence.before);
      renderEntry(panel, step.entry, dispose, progress.box, result => {
        const saved=progress.onResult(result);
        if (requiresSelfCheck) next.hidden = result !== 'reviewed'||saved===false;
        return saved;
      },step.source?sourceSet(step.source[0]):undefined,progress.writingDraft,progress.allowed);
      progress.sequence.watchFields(panel);
      progress.sequence.watchSequenceContext((_active, permitted, fullSequence) => {
        footer.hidden = fullSequence || !permitted;
        pathPosition.hidden = fullSequence || !permitted;
      });
      panel.append(progress.sequence.after);
      if (requiresSelfCheck) panel.querySelector('textarea').addEventListener('input', () => { next.hidden = true; });
    }
    footer.append(next);
    view.append(panel, footer);
  }
  page.replaceChildren(view);
  if (move) focus(heading);
}
