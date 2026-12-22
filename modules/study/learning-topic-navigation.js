import {capabilityById, topicCapabilities} from './learning-capabilities-v1.js?v=netz35';
import {capabilityHref} from './learning-sequence-navigation.js';
import {searchCourse} from './skill-network-workflow.js';

export const topicsHash = '#alle-kursinhalte';
export const topicHref = id => topicsHash + (id ? '/' + id : '');
export const topicForHash = hash => {
  const id = hash.slice(topicsHash.length + 1);
  return hash.startsWith(topicsHash + '/') && topicCapabilities.has(id) ? id : null;
};

export function topicNavigation(id) {
  const topic = topicCapabilities.get(id);
  if (!topic) return null;
  const capabilities = topic.capabilityIds.map(id => {
    const {title} = capabilityById.get(id);
    return {id, title, href: capabilityHref(id)};
  });
  return {groups: topic.groups, capabilities};
}

export function topicIdsForCapability(capability) {
  return [...topicCapabilities].filter(([, value]) => value.capabilityIds.includes(capability)).map(([id]) => id);
}

const topicIndexes = new WeakMap();

export function findTopics(rows, query, limit=6) {
  if (!rows) return {count: 0, items: []};
  if (!topicIndexes.has(rows)) {
    const topics = new Map();
    for (const {path, context} of rows) {
      const id = path.find(part => topicCapabilities.has(part));
      if (id && !topics.has(id)) topics.set(id, {id, title: context.slice(0, 2), context: [], href: topicHref(id)});
    }
    topicIndexes.set(rows, [...topics.values()]);
  }
  return searchCourse(topicIndexes.get(rows), query, limit);
}

export function topicLinksInto(parent, rows, bilingual, prefix = '') {
  for (const row of rows) {
    const anchor = bilingual(parent, 'a', row.title);
    anchor.href = prefix + row.href;
    anchor.classList.add('learning-related-link');
  }
}

export function learningRelatedInto(parent, rows, add, bilingual) {
  if (!rows.length) return;
  const related = add(parent, 'details', null, 'learning-related');
  bilingual(related, 'summary', ['Passende Fähigkeiten', '相关学习技能']);
  topicLinksInto(related, rows, bilingual);
}

const moduleFilters = new Map([
  ['all', ['Alle Übungen', '所有练习']],
  ['read', ['Lesen', '阅读']],
  ['listen', ['Hören', '听力']],
  ['choice', ['Auswahlaufgaben', '选择题']],
  ['order', ['Satzbau', '句子结构']],
  ['match', ['Zuordnen', '配对']],
  ['write', ['Schreiben', '写作']],
  ['words', ['Wortschatz', '词汇']],
]);
const moduleMode = entry => entry.type === 'card' ? 'words'
  : entry.type === 'listen' || entry.listeningSelfCheck === true ? 'listen'
  : ['self', 'text', 'form'].includes(entry.type) ? 'write'
  : entry.type === 'choice' ? (entry.skill === 'read' || entry.readingFallback === true ? 'read' : 'choice')
  : entry.type;

export function buildTopicFilter(parent, entries, render, add, bilingual, {selected, onChange} = {}) {
  const label = bilingual(parent, 'label', ['Übungsform', '练习形式']);
  const select = add(label, 'select');
  const modes = new Set(entries.map(moduleMode));
  for (const [mode, copy] of moduleFilters) {
    if (mode !== 'all' && !modes.has(mode)) continue;
    const option = add(select, 'option', copy.join(' · '));
    option.value = mode;
  }
  select.value = moduleFilters.has(selected) && modes.has(selected) ? selected : 'all';
  const draw = () => render(entries.map((entry, index) => ({entry, index}))
    .filter(({entry}) => select.value === 'all' || moduleMode(entry) === select.value));
  select.addEventListener('change', () => { onChange?.(select.value); draw(); });
  draw();
}
