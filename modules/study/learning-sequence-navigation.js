import {canOpenNetworkTarget} from './exam-network-policy.js';
import {capabilityById, capabilityVariants, learningCapabilities} from './learning-capabilities-v1.js?v=netz35';
import {canonicalTaskId} from './learning-progress-v2.js?v=netz35';
import {idOK} from './model.js';
import {pilotRoute, pilotSteps} from './rail-pilot-data.js?v=skills-site3';
import {skillsRoute, skillPaths} from './skill-tree-data.js?v=netz11';
import {directEntryHref} from './skill-network-catalog-model.js?v=netz14';

const taskRoutes = new Map([
  ...skillPaths.flatMap(path => path.steps.map(step => [step.id, {
    id: step.id, step, href: skillsRoute(path.id, step.id),
  }])),
  ...pilotSteps.map(step => ['zug-' + step.id, {id: 'zug-' + step.id, step, href: pilotRoute(step.id)}]),
]);

export const capabilityHref = (id, phase) => '#faehigkeiten/' + id + (phase ? '/' + phase : '');

export function capabilityTarget(targetId, nodes, catalogue) {
  const node = nodes?.get(targetId) ?? taskRoutes.get(targetId);
  if (node) return canOpenNetworkTarget(node) ? './' + node.href : null;
  const [setId, entryId, ...extra] = targetId.split('/');
  const set = catalogue?.get(setId);
  if (!set || extra.length || !idOK.test(entryId ?? '')) return null;
  const href = directEntryHref(set, {id: entryId});
  return canOpenNetworkTarget({id: targetId, set, href}) ? href : null;
}

export function capabilityBacklinks(targetId) {
  const taskId = canonicalTaskId(targetId);
  if (!taskId) return [];
  return learningCapabilities.filter(ability => {
    const ids = ability.steps.concat(ability.optionalSteps ?? []).map(step => step.targetId);
    return ids.concat(ability.variantIds ?? []).some(id => canonicalTaskId(id) === taskId);
  }).map(ability => ({id: ability.id, title: ability.title, href: capabilityHref(ability.id)}));
}

export function sequenceTaskHref(href, skillId) {
  if (!capabilityById.has(skillId) || typeof href !== 'string' || !/^\.\/#(?:lernweg|ueben)\//.test(href)) return href;
  return './?folge=' + skillId + href.slice(2);
}

export function sequenceForTask(snapshot, targetId, requestedSkillId) {
  const task = canonicalTaskId(targetId);
  if (!task || !canOpenNetworkTarget(targetId)) return null;
  const sequences = snapshot.sequences ?? [snapshot.activeSequence].filter(Boolean);
  return sequences.find(sequence => {
    const ability = capabilityById.get(sequence.skillId);
    if (!ability || (requestedSkillId && requestedSkillId !== sequence.skillId)) return false;
    return sequence.taskIds.some(id => canonicalTaskId(id) === task) &&
      ability.steps.some(step => canonicalTaskId(step.targetId) === task);
  }) ?? null;
}

export function sequenceStepDone(snapshot, sequence, targetId) {
  const record = snapshot.records.get(canonicalTaskId(targetId));
  return record?.at != null && record.at >= sequence.startedAt &&
    ['correct', 'reviewed', 'learned'].includes(record.result);
}

export function sequenceNextStep(snapshot, sequence) {
  const ability = capabilityById.get(sequence.skillId);
  return ability?.steps.find(step => !sequenceStepDone(snapshot, sequence, step.targetId));
}

export function studySequenceNavigation(snapshot, taskId, requestedSkillId, catalogue) {
  const sequence = sequenceForTask(snapshot, taskId, requestedSkillId);
  if (!sequence) return null;
  const ability = capabilityById.get(sequence.skillId);
  const canonical = canonicalTaskId(taskId);
  const index = ability.steps.findIndex(step => canonicalTaskId(step.targetId) === canonical);
  const overview = './faehigkeiten-baum.html' + capabilityHref(ability.id, 'folge');
  const step = ability.steps[index];
  let continuation = null;
  if (requestedSkillId && sequenceStepDone(snapshot, sequence, taskId)) {
    const next = sequenceNextStep(snapshot, sequence);
    const href = next && capabilityTarget(next.targetId, null, catalogue);
    continuation = next ? {
      href: href ? sequenceTaskHref(href, ability.id) : overview,
      copy: ['In der Übungsfolge weiter', '继续练习序列'],
    } : {
      href: './faehigkeiten-baum.html' + capabilityHref(ability.id, 'abschluss'),
      copy: ['Zum Abschluss der Übungsfolge', '查看练习序列总结'],
    };
  }
  return {overview, ability, index, step, continuation};
}

export function capabilityConclusionVariants(ability) {
  const practiced = new Set(ability.steps.map(step => canonicalTaskId(step.targetId)));
  return (ability.variantIds ?? []).filter(id => capabilityVariants.has(id) && !practiced.has(canonicalTaskId(id)));
}
