import {carryNetworkOrigin,networkReturnHref} from './network-return-route.js';
import {canOpenNetworkTarget} from './exam-network-policy.js';
import {capabilityById, capabilityVariants, learningCapabilities} from './learning-capabilities-v1.js?v=netz35';
import {canonicalTaskId, hasLocalLearningAction, hasNewSequenceAction, tracksSequenceActions} from './learning-progress-v2.js?v=netz35';
import {idOK} from './model.js';
import {pilotRoute, pilotSteps} from './rail-pilot-data.js?v=skills-site3';
import {skillsRoute, skillPaths} from './skill-tree-data.js?v=netz11';
import {directEntryHref} from './skill-network-catalog-model.js?v=netz14';
import {sequenceResultRules} from './learning-sequence-result-rules.js';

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

export function sequenceTaskHref(href, skillId, {full = false} = {}) {
  if (!capabilityById.has(skillId) || typeof href !== 'string' || !/^\.\/#(?:lernweg|ueben)\//.test(href)) return href;
  return './?folge=' + skillId + (full ? '&netz-gruppen=v2-voll' : '') + href.slice(2);
}

const fullPreviewParam = 'netz-gruppen';
const fullPreviewValue = 'v2-voll';

export function isFullSequencePreview(current = globalThis.location?.href) {
  try { return new URL(current).searchParams.get(fullPreviewParam) === fullPreviewValue; }
  catch { return false; }
}

// Direct private task entries need not have a map-return marker. The scope
// remains explicit on local task/ability links, never on outside URLs.
export function carryFullSequencePreview(href, current = globalThis.location?.href) {
  if (!isFullSequencePreview(current)) return href;
  try {
    const base = new URL('./', current);
    const to = new URL(href, current);
    if (!/^https?:$/.test(base.protocol) || to.origin !== base.origin) return href;
    const task = [base.pathname, base.pathname + 'index.html'].includes(to.pathname) &&
      /^#(?:lernweg|ueben)\//u.test(to.hash);
    const map = to.pathname === base.pathname + 'faehigkeiten-baum.html' &&
      (/^#(?:faehigkeiten|alle-kursinhalte)(?:\/|$)/u.test(to.hash));
    if (!task && !map) return href;
    if(map){
      const from=new URL(current),p=from.searchParams;
      // Ability routes explicitly target the full map, not the historical
      // comparison. Carry the validated expanded variant on this exact path.
      if(p.getAll('netz-schritte').length===1&&p.get('netz-schritte')==='v3'&&p.get('netz-gruppen')==='v2-voll'&&
        (!p.has('netz-ursprung')||p.get('netz-ursprung')==='all')&&(!p.has('netz-v4')||p.get('netz-v4')==='all')&&
        to.searchParams.get('netz-v4')==='all'&&to.searchParams.get('netz-gruppen')==='v2-voll')to.searchParams.set('netz-schritte','v3');
      return networkReturnHref(to.href,current,{restore:false});
    }
    return carryNetworkOrigin(to.href,current);
  } catch { return href; }
}

export function matchesAbilitySequence(sequence) {
  const ability = capabilityById.get(sequence?.skillId);
  return !!ability && Array.isArray(sequence.taskIds) && sequence.taskIds.length === ability.steps.length &&
    ability.steps.every((step, i) => canonicalTaskId(sequence.taskIds[i]) === canonicalTaskId(step.targetId));
}

function sequencesForTask(snapshot, targetId, requestedSkillId, full) {
  const task = canonicalTaskId(targetId);
  if (!task || !canOpenNetworkTarget(targetId)) return [];
  const sequences = snapshot.sequences ?? [snapshot.activeSequence].filter(Boolean);
  return sequences.filter(sequence => {
    const ability = capabilityById.get(sequence?.skillId);
    if (!ability || (requestedSkillId && requestedSkillId !== sequence.skillId) ||
        ((full || tracksSequenceActions(snapshot, sequence)) && !matchesAbilitySequence(sequence))) return false;
    return sequence.taskIds.some(id => canonicalTaskId(id) === task) &&
      ability.steps.some(step => canonicalTaskId(step.targetId) === task);
  });
}

export function sequenceForTask(snapshot, targetId, requestedSkillId, {full = false} = {}) {
  if (full && !requestedSkillId) return null;
  return sequencesForTask(snapshot, targetId, requestedSkillId, full)
    .find(sequence => requestedSkillId || !tracksSequenceActions(snapshot, sequence)) ?? null;
}

export function sequenceChoicesForTask(snapshot, taskId, catalogue) {
  const choices = sequencesForTask(snapshot, taskId, null, true);
  if (choices.length < 2) return [];
  const href = capabilityTarget(taskId, null, catalogue);
  if (!href) return [];
  return choices.map(sequence => ({
    id: sequence.skillId, title: capabilityById.get(sequence.skillId).title,
    href: sequenceTaskHref(href, sequence.skillId, {full: tracksSequenceActions(snapshot, sequence)}),
  }));
}

export function requiredSequenceResult(targetId) {
  const canonical = canonicalTaskId(targetId);
  return canonical && Object.hasOwn(sequenceResultRules, canonical) ? sequenceResultRules[canonical] : null;
}

export function sequenceStepDone(snapshot, sequence, targetId, {full = false} = {}) {
  const record = snapshot.records.get(canonicalTaskId(targetId));
  if (tracksSequenceActions(snapshot, sequence)) {
    return hasNewSequenceAction(snapshot, sequence, targetId) &&
      resultMatches(requiredSequenceResult(targetId), record?.result);
  }
  const required = full && requiredSequenceResult(targetId);
  return record?.at != null && record.at >= sequence.startedAt &&
    (full ? hasLocalLearningAction(snapshot, targetId) && resultMatches(required, record.result)
      : ['correct', 'reviewed', 'learned'].includes(record.result));
}

const resultMatches = (required, result) => required !== null && required === result;

export function sequenceNextStep(snapshot, sequence, options) {
  const ability = capabilityById.get(sequence.skillId);
  return ability?.steps.find(step => !sequenceStepDone(snapshot, sequence, step.targetId, options));
}

export function studySequenceNavigation(snapshot, taskId, requestedSkillId, catalogue, options) {
  const sequence = sequenceForTask(snapshot, taskId, requestedSkillId, options);
  if (!sequence) return null;
  const ability = capabilityById.get(sequence.skillId);
  const tracked = tracksSequenceActions(snapshot, sequence);
  const canonical = canonicalTaskId(taskId);
  const index = ability.steps.findIndex(step => canonicalTaskId(step.targetId) === canonical);
  const mapRoute = './faehigkeiten-baum.html' + (tracked ? '?netz-v4=all&netz-gruppen=v2-voll' : '');
  const overview = mapRoute + capabilityHref(ability.id, 'folge');
  const step = ability.steps[index];
  let continuation = null;
  if (requestedSkillId && sequenceStepDone(snapshot, sequence, taskId, options)) {
    const next = sequenceNextStep(snapshot, sequence, options);
    const href = next && capabilityTarget(next.targetId, null, catalogue);
    continuation = next ? {
      href: href ? sequenceTaskHref(href, ability.id, {full: tracked}) : overview,
      copy: ['In der Übungsfolge weiter', '继续练习序列'],
    } : {
      href: mapRoute + capabilityHref(ability.id, 'abschluss'),
      copy: ['Zum Abschluss der Übungsfolge', '查看练习序列总结'],
    };
  }
  return {overview, ability, index, step, continuation};
}

export function capabilityConclusionVariants(ability) {
  const practiced = new Set(ability.steps.map(step => canonicalTaskId(step.targetId)));
  return (ability.variantIds ?? []).filter(id => capabilityVariants.has(id) && !practiced.has(canonicalTaskId(id)));
}
