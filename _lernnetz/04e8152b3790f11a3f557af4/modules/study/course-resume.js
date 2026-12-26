import {dual, node} from './components.js';
import {canOpenNetworkTarget} from './exam-network-policy.js';
import {recommendNext} from './skill-network-guidance.js';
import {createNetwork} from './skill-network-model.js';

let network;
export function courseResumeTarget(snapshot, catalogue) {
  network ??= createNetwork();
  const recommendation = recommendNext(network, snapshot, {catalogue});
  const target = recommendation?.node;
  // Resume is always a course route. It must never become an exam or external link.
  if (!target || !/^\.\/(?:\?folge=[a-z0-9-]+(?:&netz-gruppen=v2-voll)?)?#(?:ueben|lernweg)\/[a-z0-9._-]+(?:\/[a-z0-9._-]+){0,2}$/i.test(target.href)
      || !canOpenNetworkTarget(target)) return null;
  return {href: target.href.startsWith('./#') ? target.href.slice(2) : target.href, title: target.title, taskId: target.id, reason: recommendation.reason, kind: recommendation.kind};
}

export function courseResumeCard({snapshot, catalogue}) {
  const suggestion = courseResumeTarget(snapshot, catalogue);
  if (!suggestion) return null;
  const card = node('section', null, 'study-resume');
  const heading = dual('h2', 'Weiterlernen', '继续学习');
  heading.id = 'study-resume-title';
  card.setAttribute('aria-labelledby', heading.id);
  const route = dual('a', ...suggestion.title, 'study-resume-action');
  route.href = suggestion.href;
  card.append(heading, dual('p', ...suggestion.reason), route);
  return card;
}
