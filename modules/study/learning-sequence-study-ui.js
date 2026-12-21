import {canOpenNetworkTarget} from './exam-network-policy.js';
import {dual, node} from './components.js?v=skills-site3';
import {capabilityBacklinks, studySequenceNavigation} from './learning-sequence-navigation.js';
import {topicHref, topicNavigation} from './learning-topic-navigation.js';

const network = './faehigkeiten-baum.html';
const anchor = (copy, href) => {
  const link = dual('a', ...copy, 'learning-related-link');
  link.href = href;
  return link;
};

export function studyRelatedLinks(taskId,topicId){
  const exact=capabilityBacklinks(taskId);
  const topic=topicId?topicNavigation(topicId):null;
  const links=new Map(exact.map(link=>[link.id,link]));
  for(const link of topic?.capabilities??[])if(!links.has(link.id))links.set(link.id,link);
  return {topic,links:[...links.values()]};
}

export function studySequenceControls(taskId, {snapshot, catalogue, screen, topicId}) {
  const requestedSkill = new URLSearchParams(location.search).get('folge');
  const before = node('aside', null, 'study-learning-context');
  const after = node('div', null, 'study-learning-context');
  const refresh = () => {
    before.replaceChildren();
    after.replaceChildren();
    before.hidden = true;
    after.hidden = true;
    if (!canOpenNetworkTarget(taskId)) return;
    const {links,topic}=studyRelatedLinks(taskId,topicId);
    const sequence = studySequenceNavigation(snapshot(), taskId, requestedSkill, catalogue);
    if (!links.length && !topic && !sequence) return;
    if (sequence) {
      const {overview, ability, step, index, continuation} = sequence;
      if (requestedSkill) {
        const count = (index + 1) + ' / ' + ability.steps.length;
        before.append(dual('h3', ...ability.title), dual('p', 'Schritt ' + count, '第 ' + count + ' 步'), dual('p', ...step.reason));
        if (index === ability.steps.length - 1) {
          before.append(dual('p', ...ability.goal));
          if (ability.transferHint) before.append(dual('p', ...ability.transferHint));
          if (ability.languageHelp) before.append(dual('p', ...ability.languageHelp));
        }
      }
      before.append(anchor(['Zurück zur Übungsfolge', '返回练习序列'], overview));
      if (continuation) {
        after.append(anchor(continuation.copy, continuation.href));
        after.hidden = false;
      }
    }
    if (links.length||topic) {
      const related = node('details');
      related.append(dual('summary', 'Passende Fähigkeiten', '相关学习技能'));
      if(topic)related.append(anchor(["Themenmodul im Lernnetz", "学习网络中的主题模块"],network+topicHref(topicId)));
      for (const link of links) related.append(anchor(link.title, network + link.href));
      before.append(related);
    }
    before.hidden = false;
  };
  // Keep live results and choices from another tab in sync when a task is open.
  window.addEventListener('storage', refresh);
  screen.push(() => window.removeEventListener('storage', refresh));
  refresh();
  return {before, after, refresh};
}

export function studyTopicControls(id, {linkToModule = true} = {}) {
  const topic = topicNavigation(id);
  if (!topic || !canOpenNetworkTarget(id)) return null;
  const related = node('details', null, 'study-learning-context');
  related.append(dual('summary', 'Passende Fähigkeiten', '相关学习技能'));
  if (linkToModule) related.append(anchor(['Themenmodul im Lernnetz', '学习网络中的主题模块'], network + topicHref(id)));
  for (const row of topic.capabilities) related.append(anchor(row.title, network + row.href));
  return related;
}
