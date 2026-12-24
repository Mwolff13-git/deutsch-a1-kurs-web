import {examStateIsBlocked, isExamSet, readExamState} from './exam-attempts.js';

export {isExamSet};

export function isExamCourseRoute(href) {
  if (typeof href !== 'string') return false;
  const hash = href.indexOf('#');
  if (hash < 0) return false;
  const [area, setId] = href.slice(hash + 1).split('/');
  try {
    return ['ueben', 'lernweg', 'nachbereitung'].includes(area) && isExamSet(decodeURIComponent(setId ?? ''));
  } catch {
    return false;
  }
}

export function canUseNetwork({status, href = globalThis.location?.href, storage} = {}) {
  return status !== 'active' && status !== 'paused' && !examStateIsBlocked(readExamState(storage)) && !isExamCourseRoute(href);
}

// The page shield also covers page-hide/recovery, when there may not be a
// readable exam record yet. Do not let a delayed view repaint behind it.
export function canDisplayNetwork(context) {
  return !globalThis.document?.body?.hasAttribute('data-exam-blocked') && canUseNetwork(context);
}

export function canDisplayNetworkTarget(target, context) {
  return !globalThis.document?.body?.hasAttribute('data-exam-blocked') && canOpenNetworkTarget(target, context);
}

export function completedExam(setId, storage) {
  const {ok, current, completed} = readExamState(storage);
  return ok && !current && isExamSet(setId) && Object.hasOwn(completed, setId) ? completed[setId] : null;
}

function isExamId(id) {
  if (typeof id !== 'string') return false;
  if (isExamSet(id) || isExamCourseRoute(id)) return true;
  if (!id.startsWith('[')) return false;
  try {
    const key = JSON.parse(id);
    return Array.isArray(key) && isExamSet(key[0]);
  } catch {
    return false;
  }
}

export function canOpenNetworkTarget(target, context) {
  if (!target || !canUseNetwork(context)) return false;
  if (typeof target === 'string') return !isExamId(target);
  if (Array.isArray(target)) return !isExamSet(target[0]);
  if (typeof target !== 'object') return false;
  const step = target.step ?? target;
  return !isExamSet(target) && !isExamSet(target.set) && !isExamSet(target.setId)
    && !isExamId(target.id) && !isExamCourseRoute(target.href)
    && !(Array.isArray(target.path) && target.path.some(isExamSet))
    && !isExamSet(step.source?.[0]) && !isExamSet(step.audioSource?.[0]);
}

export function canShowNetworkConnection(connection, context) {
  return !!connection && !connection.review && !connection.exam
    && canOpenNetworkTarget(connection, context)
    && (connection.source == null || canOpenNetworkTarget(connection.source, context))
    && (connection.target == null || canOpenNetworkTarget(connection.target, context));
}
