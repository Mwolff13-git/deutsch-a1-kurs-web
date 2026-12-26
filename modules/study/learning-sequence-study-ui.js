import {carryNetworkOrigin,networkReturnHref} from './network-return-route.js';
import {canDisplayNetworkTarget} from './exam-network-policy.js';
import {btn, dual, focus, node} from './components.js?v=skills-site3';
import {capabilityBacklinks, capabilityTarget, carryFullSequencePreview, isFullSequencePreview,
  requiredSequenceResult, sequenceChoicesForTask, studySequenceNavigation} from './learning-sequence-navigation.js';
import {topicHref, topicNavigation} from './learning-topic-navigation.js';
import {canonicalTaskId,isLearningProgressKey} from './learning-progress-v2.js?v=netz35';
import {examStateKey} from './exam-attempts.js';
import {pilotRoute, pilotSteps} from './rail-pilot-data.js?v=skills-site3';

const trafficSequenceId = 'verkehrshinweise-weitergeben';
const departureId = 'zug-abfahrt-lesen';
const trafficHelpSource = pilotSteps.find(step => step.id === 'gleis').source;
const trafficConclusion = './faehigkeiten-baum.html#faehigkeiten/' + trafficSequenceId + '/abschluss';

function trafficContinuationCopy(continuation) {
  if (continuation.href === trafficConclusion) return ['Übungsfolge abschließen', '完成练习序列'];
  if (continuation.href.endsWith(pilotRoute('gleiswechsel-hoeren'))) return ['Weiter zur Durchsage', '继续听广播'];
  if (continuation.href.endsWith('#ueben/goethe-a1-schreiben-alltag/r1-reparatur-verspaetung')) return ['Nachricht schreiben', '写消息'];
  if (continuation.href.endsWith(pilotRoute('abfahrt-lesen'))) return ['Zur offenen Fahrplanaufgabe', '返回未完成的时刻表练习'];
  return continuation.copy;
}

function trafficVocabularyHelp({taskId, loadEntry, allowed, screen}) {
  const root = node('aside', null, 'study-traffic-help');
  const panel = node('div', null, 'study-learning-context');
  panel.id = 'study-traffic-vocabulary';
  const heading = dual('h3', 'Wortschatzhilfe · das Gleis', '词汇帮助：站台轨道');
  const content = node('div');
  let token = 0, card;
  const canShow = () => allowed() && canDisplayNetworkTarget(taskId) && canDisplayNetworkTarget(trafficHelpSource);
  const close = (restoreFocus = false) => {
    ++token;
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && canShow()) trigger.focus();
  };
  const render = entry => {
    const word = entry.words?.find(word => word.text === entry.prompt);
    content.replaceChildren(dual('p', entry.prompt, entry.zh, 'study-answer'));
    if (word?.ipa) content.append(node('p', word.ipa, 'study-ipa'));
    if (entry.passage) content.append(dual('p', entry.passage, entry.passageZh, 'study-answer'));
  };
  const open = async () => {
    if (!canShow()) return;
    if (!panel.hidden) { close(true); return; }
    const current = ++token;
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    focus(heading);
    if (card) { render(card); return; }
    content.replaceChildren(dual('p', 'Wortschatzhilfe lädt …', '正在加载词汇帮助…'));
    try {
      const entry = await loadEntry(...trafficHelpSource);
      if (current !== token || !canShow()) return;
      if (entry?.id !== trafficHelpSource[1] || entry.type !== 'card') throw Error('Invalid vocabulary source');
      card = entry;
      render(card);
    } catch {
      if (current === token && canShow()) {
        content.replaceChildren(dual('p', 'Die Wortschatzhilfe konnte nicht geladen werden.', '无法加载词汇帮助。'));
      }
    }
  };
  const trigger = btn('Wortschatzhilfe · das Gleis', '词汇帮助：站台轨道', open);
  trigger.setAttribute('aria-controls', panel.id);
  const back = btn('Zurück zur Aufgabe', '返回练习', () => close(true));
  panel.append(heading, content, back);
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); close(true); }
  });
  root.append(trigger, panel);
  root.hidden = true;
  close();
  screen.push(() => { close(); root.hidden = true; });
  return {root, update(show) {
    root.hidden = !show;
    if (!show) close();
  }};
}

const network = './faehigkeiten-baum.html';
const anchor = (copy, href) => {
  const link = dual('a', ...copy, 'learning-related-link');
  link.href = carryFullSequencePreview(carryNetworkOrigin(networkReturnHref(href,location.href,{restore:false})));
  const check = event => { if (!canDisplayNetworkTarget(link.href)) event.preventDefault(); };
  for (const event of ['click','auxclick','contextmenu']) link.addEventListener(event, check);
  return link;
};

export function studyRelatedLinks(taskId,topicId){
  const exact=capabilityBacklinks(taskId);
  const topic=topicId?topicNavigation(topicId):null;
  const links=new Map(exact.map(link=>[link.id,link]));
  for(const link of topic?.capabilities??[])if(!links.has(link.id))links.set(link.id,link);
  return {topic,links:[...links.values()]};
}

export function studySequenceControls(taskId, {snapshot, catalogue, screen, topicId, loadEntry, writingDraft}) {
  const requestedSkill = new URLSearchParams(location.search).get('folge');
  const full = isFullSequencePreview();
  const before = node('aside', null, 'study-learning-context');
  const description = node('div');
  before.append(description);
  let related=null;
  const after = node('div', null, 'study-learning-context');
  const optional = node('div', null, 'study-learning-context');
  optional.hidden = true;
  let trafficActive = false, permitted = false, explicitActive = false;
  let pageActive = true, comparisonEdited = writingDraft?.isDirty()??false;
  const contextListeners = [], trafficListeners = [];
  const help = (requestedSkill === trafficSequenceId || full) && loadEntry &&
    (full ? [departureId,canonicalTaskId(departureId)].includes(taskId) : canonicalTaskId(taskId) === canonicalTaskId(departureId))
    ? trafficVocabularyHelp({taskId, loadEntry, screen, allowed: () => trafficActive || (full && permitted)})
    : null;
  if (help) {
    if (full) help.root.dataset.studyOptionalReturn = 'R11';
    before.append(help.root);
  }
  if (full) before.append(optional);
  // The reviewed optional index is lazy; the existing network/course does
  // not load it. Secondary links keep this exercise and any unsaved input
  // intact in the original tab, without adding answers to navigation state.
  let optionalRows = [];
  const refreshOptional = () => {
    if (!full || !permitted || !pageActive) {
      optional.replaceChildren();
      optional.hidden = true;
      return;
    }
    if (optional.childElementCount) return;
    const rows = optionalRows.filter(row => row.from === taskId &&
      ['optional', 'stage5'].includes(row.type) && canDisplayNetworkTarget(row.to));
    if (!rows.length) return;
    const details = node('details');
    details.append(dual('summary', 'Freiwillig weiterüben', '自选拓展练习'));
    const list = node('ul');
    for (const row of rows) {
      const href = capabilityTarget(row.to, null, catalogue);
      if (!href || !canDisplayNetworkTarget(href)) continue;
      const item = node('li');
      item.dataset.studyOptionalReturn = row.id;
      const link = anchor([row.reason[0] + ' (neuer Tab)', row.reason[1] + '（新标签页）'], href);
      link.target = '_blank';
      link.rel = 'noopener';
      for (const event of ['click','auxclick','contextmenu']) link.addEventListener(event, event => {
        if (!pageActive || !isFullSequencePreview() || !canDisplayNetworkTarget(taskId) ||
            !canDisplayNetworkTarget(row.to)) event.preventDefault();
      });
      item.append(link);
      list.append(item);
    }
    if (!list.childElementCount) return;
    details.append(list);
    optional.append(details);
    optional.hidden = false;
    before.hidden = false;
  };
  if (full) void import('./network-v2-full-data.js').then(({fullNetworkData})=>{
    if (!pageActive) return;
    optionalRows = fullNetworkData.optionalReturns ?? [];
    permitted = canDisplayNetworkTarget(taskId);
    refreshOptional();
  }).catch(()=>{});
  const getSequence = () => studySequenceNavigation(snapshot(), taskId, requestedSkill, catalogue, {full});
  const refresh = () => {
    if (!pageActive) return;
    // The related links are static for this exact task. Keep the same
    // disclosure, and leave it attached altogether for the common standalone
    // task view. If dynamic sequence links change, preserve the still valid
    // focused logical target while updating them.
    const focused=document.activeElement;
    const focusKey=focused?.tagName==='A'&&(description.contains?.(focused)||after.contains?.(focused))
      ?{href:focused.href,label:focused.textContent}:
      focused?.tagName==='SUMMARY'&&related?.contains?.(focused)?{summary:true}:null;
    after.replaceChildren();
    after.hidden = true;
    permitted = canDisplayNetworkTarget(taskId);
    const sequence = permitted ? getSequence() : null;
    trafficActive = requestedSkill === trafficSequenceId && sequence?.ability.id === trafficSequenceId;
    explicitActive = !!(full && requestedSkill && sequence);
    help?.update(trafficActive || (full && permitted));
    for (const notify of trafficListeners) notify(trafficActive, permitted);
    for (const notify of contextListeners) notify(trafficActive || explicitActive, permitted, explicitActive);
    refreshOptional();
    if (!permitted) { description.replaceChildren(); related=null; before.hidden = true; return; }
    const {links,topic}=studyRelatedLinks(taskId,topicId);
    const choices = full && !sequence ? sequenceChoicesForTask(snapshot(), taskId, catalogue) : [];
    const keepRelated=!!related&&!sequence&&!choices.length&&description.childElementCount===1&&description.firstElementChild===related;
    if(!keepRelated)description.replaceChildren();
    if (!links.length && !topic && !sequence && !choices.length && !help && optional.hidden) { before.hidden = true; return; }
    if (choices.length) {
      const choice = node('div', null, 'study-sequence-choices');
      choice.append(dual('h3', 'Zwei offene Übungsfolgen', '有两个尚未完成的练习序列'),
        dual('p', 'Übe frei weiter oder wähle eine Übungsfolge.', '你可以自由练习，也可以选择一个练习序列。'));
      for (const row of choices) {
        const link = anchor(row.title, row.href);
        link.dataset.studySequenceChoice = row.id;
        for (const event of ['click','auxclick','contextmenu']) link.addEventListener(event, event => {
          if (!pageActive || !canDisplayNetworkTarget(taskId) ||
              !sequenceChoicesForTask(snapshot(), taskId, catalogue).some(item => item.id === row.id)) event.preventDefault();
        });
        choice.append(link);
      }
      description.append(choice);
    }
    if (sequence) {
      const {overview, ability, step, index, continuation} = sequence;
      if (requestedSkill) {
        const position=dual('p',`Schritt ${index+1} von ${ability.steps.length}`,`第 ${index+1} 步，共 ${ability.steps.length} 步`,'study-sequence-position');
        position.setAttribute('aria-current','step');
        description.append(position,dual('h3', ...ability.title),dual('p', ...step.reason));
        if (trafficActive && index === 2) description.append(dual('p',
          'Jetzt fährst du mit dem Bus. Du kommst zu spät. Informiere die Werkstatt.',
          '现在你乘坐的是公交车。你会迟到，请通知维修店。','study-traffic-transfer'));
        if (index === ability.steps.length - 1) {
          description.append(dual('p', ...ability.goal));
          if (ability.transferHint) description.append(dual('p', ...ability.transferHint));
          if (ability.languageHelp) description.append(dual('p', ...ability.languageHelp));
        }
      }
      description.append(anchor(['Zurück zur Übungsfolge', '返回练习序列'], overview));
      if (continuation && !comparisonEdited && !writingDraft?.isDirty() && canDisplayNetworkTarget(continuation.href)) {
        const next = anchor(trafficActive ? trafficContinuationCopy(continuation) : continuation.copy, continuation.href);
        if (trafficActive || explicitActive) {
          next.classList.add('study-sequence-primary');
          if (trafficActive) next.dataset.trafficSequenceNext = '';
          if (explicitActive) next.dataset.studySequenceNext = '';
          const stillNext = event => {
            if (!pageActive || comparisonEdited || writingDraft?.isDirty() || !canDisplayNetworkTarget(taskId) ||
                getSequence()?.continuation?.href !== continuation.href) event.preventDefault();
          };
          for (const event of ['click','auxclick','contextmenu']) next.addEventListener(event, stillNext);
        }
        after.append(next);
        after.hidden = false;
      }
    }
    if (links.length||topic) {
      if(!related){
        related = node('details');
        related.append(dual('summary', 'Passende Fähigkeiten', '相关学习技能'));
        if(topic)related.append(anchor(["Themenmodul im Lernnetz", "学习网络中的主题模块"],network+topicHref(topicId)));
        for (const link of links) related.append(anchor(link.title, network + link.href));
      }
      if(!keepRelated)description.append(related);
    }
    before.hidden = false;
    if(focusKey&&document.activeElement===document.body&&canDisplayNetworkTarget(taskId)){
      const replacement=focusKey.summary?related?.querySelector('summary'):
        [...description.querySelectorAll('a'),...after.querySelectorAll('a')]
          .find(link=>link.href===focusKey.href&&link.textContent===focusKey.label&&canDisplayNetworkTarget(link.href));
      replacement?.focus({preventScroll:true});
    }
  };
  // Only the course progress or exam shield can affect this context. A
  // storage clear (null) is relevant to both and must still refresh.
  const observe=event=>{if(isLearningProgressKey(event.key)||event.key===examStateKey)refresh();};
  window.addEventListener('storage', observe);
  screen.push(() => { pageActive = false; window.removeEventListener('storage', observe); });
  refresh();
  return {before, after, refresh, watchTrafficContext(notify) {
    trafficListeners.push(notify);
    notify(trafficActive, permitted);
  }, watchSequenceContext(notify) {
    contextListeners.push(notify);
    notify(trafficActive || explicitActive, permitted, explicitActive);
  }, watchFields(panel) {
    if (requiredSequenceResult(taskId) !== 'reviewed') return;
    panel.addEventListener('input', event => {
      if (comparisonEdited || !event.target.closest?.('.study-writing')) return;
      comparisonEdited = true;
      refresh();
    });
  }, onSaved(result) {
    if (result === 'reviewed') comparisonEdited = false;
    refresh();
  }};

}

export function studyTopicControls(id, {linkToModule = true} = {}) {
  const topic = topicNavigation(id);
  if (!topic || !canDisplayNetworkTarget(id)) return null;
  const related = node('details', null, 'study-learning-context');
  related.append(dual('summary', 'Passende Fähigkeiten', '相关学习技能'));
  if (linkToModule) related.append(anchor(['Themenmodul im Lernnetz', '学习网络中的主题模块'], network + topicHref(id)));
  for (const row of topic.capabilities) related.append(anchor(row.title, network + row.href));
  return related;
}
