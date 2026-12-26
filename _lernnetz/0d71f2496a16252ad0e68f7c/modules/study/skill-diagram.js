import {skillPaths, skillsRoute} from './skill-tree-data.js';
const mount = document.querySelector('#skill-diagram');
function element(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}
function bilingual(de, zh, cls) {
  const node = element('span', cls, de);
  const other = element('span', 'zh', zh);
  other.lang = 'zh-Hans';
  node.append(other);
  return node;
}
function card(path, index) {
  const link = element('a', 'tree-card');
  link.href = './' + skillsRoute(path.id);
  if (index < 0) {
    link.append(bilingual('Empfohlener Einstieg', '推荐从这里开始', 'tree-kicker'));
  }
  link.append(bilingual(...path.title, 'tree-title'),
    bilingual(...path.description, 'tree-description'),
    bilingual(path.steps.length + ' Schritte', path.steps.length + ' 步', 'tree-count'));
  return link;
}
const [foundation, ...branches] = skillPaths;
if (mount && foundation && branches.length) {
  const tree = element('div', 'tree');
  const root = element('div', 'tree-root');
  root.append(card(foundation, -1));
  const limbs = element('ul', 'tree-branches');
  branches.forEach((path, index) => {
    const item = element('li', 'tree-branch');
    item.style.setProperty('--branch-index', index);
    item.append(card(path, index));
    limbs.append(item);
  });
  tree.append(root, limbs);
  mount.replaceChildren(tree);
}
