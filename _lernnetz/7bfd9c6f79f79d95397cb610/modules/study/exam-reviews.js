import {entryLinks} from './skill-network-entry-links.js';
import {completedExam, isExamSet} from './exam-network-policy.js';

export const examReviewRoute = (setId, entryId) => '#nachbereitung/' + setId + (entryId ? '/' + entryId : '');

export function examReviewLinks(setId, entryId, storage) {
  const links = [];
  for (const [a, b, de, zh, review] of entryLinks) {
    if (!review) continue;
    const here = endpoint => endpoint[0] === setId && endpoint[1] === entryId;
    const target = here(a) ? b : here(b) ? a : null;
    if (!target) continue;
    const canReview = ([set, entry]) => !isExamSet(set) || completedExam(set, storage)?.entries.includes(entry);
    if (!canReview(a) || !canReview(b)) continue;
    const [targetSet, targetEntry] = target;
    const href = isExamSet(targetSet) ? examReviewRoute(targetSet, targetEntry) : '#ueben/' + target.join('/');
    links.push({href, title: [de, zh]});
  }
  return links;
}
