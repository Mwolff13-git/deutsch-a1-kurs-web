import {markNetworkDeparture,networkReturnHref} from './network-return-route.js';
import {readJSON} from './assets.js';
import {canDisplayNetwork,canDisplayNetworkTarget} from './exam-network-policy.js';
import {watchExamState} from './exam-attempts.js';
import {capabilityById, capabilityVariants, learningCapabilities} from './learning-capabilities-v1.js?v=netz35';
import {createLearningProgress, sequenceRunIdentity, tracksSequenceActions} from './learning-progress-v2.js?v=netz35';
import {validateCatalogue} from './model.js';
import {searchLiteral,searchForms,searchFormsMatch} from './skill-network-search.js';
import {createNetwork} from './skill-network-model.js?v=netz16-sectors1';
import {progressSnapshotFromView, progressState, statusLabel} from './skill-network-progress.js';
import {capabilityHref, capabilityConclusionVariants, capabilityTarget, carryFullSequencePreview, isFullSequencePreview, matchesAbilitySequence, sequenceNextStep, sequenceTaskHref} from './learning-sequence-navigation.js';
import {topicHref, topicIdsForCapability, topicLinksInto} from './learning-topic-navigation.js';

export {capabilityBacklinks, capabilityConclusionVariants, capabilityTarget} from './learning-sequence-navigation.js';

const overview = '#faehigkeiten';
const unavailableProgress = snapshot => snapshot?.warnings?.some(warning => ['storage','damaged'].includes(warning)) === true;
const viewLabels = new Map([
  ['map', ['Karte', '关系图']],
  ['list', ['Liste', '列表']],
]);
const stepLabels = [
  ['Vorbereiten', '准备'],
  ['Anwenden', '应用'],
  ['Übertragen', '迁移运用'],
];
const modeLabels = new Map([
  ['example', ['Beispiel öffnen', '打开示例']],
  ['read', ['Leseübung öffnen', '打开阅读练习']],
  ['hear', ['Hörübung öffnen', '打开听力练习']],
  ['write', ['Schreibübung öffnen', '打开写作练习']],
]);

export function parseCapabilityHash(hash) {
  if (hash === overview) return {id: null, phase: null, valid: true};
  if (!hash.startsWith(overview + '/')) return null;
  const [id, phase, ...extra] = hash.slice(overview.length + 1).split('/');
  const valid = capabilityById.has(id) && (phase === undefined || ['folge', 'abschluss'].includes(phase)) && !extra.length;
  return {id: valid ? id : null, phase: valid ? phase ?? null : null, valid};
}

export function findCapabilities(query, limit = 6) {
  const literal=searchLiteral(query);
  if (!literal) return {count: 0, items: []};
  const normalized=searchForms(query),terms=literal.split(' ').map(searchForms);
  const ranked = [];
  for (const ability of learningCapabilities) {
    const titles = ability.title.map(searchForms);
    const keywords = ability.keywords.flat().map(searchForms);
    const words = [...titles, ...keywords, ...ability.goal.map(searchForms)];
    if (!terms.every(term => words.some(word => searchFormsMatch(word,term,(a,b)=>a.includes(b))))) continue;
    const rank = titles.some(title=>searchFormsMatch(title,normalized,(a,b)=>a===b)) ? 0
      : keywords.some(word=>searchFormsMatch(word,normalized,(a,b)=>a===b)) ? 1
      : titles.some(title=>searchFormsMatch(title,normalized,(a,b)=>a.startsWith(b))) ? 2 : 3;
    ranked.push({rank, id: ability.id, title: ability.title, goal: ability.goal, href: capabilityHref(ability.id)});
  }
  ranked.sort((a, b) => a.rank - b.rank);
  return {count: ranked.length, items: ranked.slice(0, limit)};
}

function add(parent, tag, copy = null, className = null) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (copy) {
    element.textContent = copy[0];
    const zh = document.createElement('span');
    zh.lang = 'zh-Hans';
    zh.textContent = copy[1];
    zh.className = 'zh';
    element.append(zh);
  }
  parent.append(element);
  return element;
}

function link(parent, copy, href, className) {
  const element = add(parent, 'a', copy, className);
  element.href = href;
  const check = event => { if (!canDisplayNetworkTarget(element.href)) event.preventDefault(); };
  for (const event of ['click','auxclick','contextmenu']) element.addEventListener(event, check);
  return element;
}

// V4 keeps capabilities out of the course-entry index. These fixed hashes
// open the same accessible detail as the original capability directory.
export function appendCapabilitySearchResults(parent, query) {
  if (!isFullSequencePreview() || !canDisplayNetwork()) return 0;
  const items = findCapabilities(query, learningCapabilities.length).items
    .filter(item => canDisplayNetworkTarget(item.href));
  if (!items.length) return 0;
  const group = add(parent, 'li', null, 'network-search-capabilities');
  add(group, 'strong', ['Fähigkeiten', '学习技能']);
  const list = add(group, 'ul');
  for (const item of items) {
    link(add(list, 'li'), item.title, item.href);
  }
  return items.length;
}

function button(parent, copy, run) {
  const element = add(parent, 'button', copy);
  element.type = 'button';
  element.addEventListener('click', event => { if (canDisplayNetwork()) run(event); });
  return element;
}

// A placeholder is not a completed directory. The catalogue promise may
// settle while the disclosure is closed; on reopening, reuse that promise
// rather than refusing the next load because a loading message remains.
export function relatedTopicLoader({available,loadCatalogue,loading,show,failed}) {
  let pending=false, ready=false;
  return async function load() {
    if (!available() || pending || ready) return;
    pending=true;
    loading();
    try {
      const catalogue=await loadCatalogue();
      if (!available()) return;
      show(catalogue);
      ready=true;
    } catch {
      if (available()) failed();
    } finally {
      pending=false;
    }
  };
}

// One consistent view for the labels and current sequence marker. A
// partially readable store is still unknown, even when a record happened
// to be recovered before the read failed.
export function capabilityProgressLabels(snapshot,targets,{sequence=null,full=false}={}){
  const view=progressSnapshotFromView(snapshot);
  const next=!unavailableProgress(snapshot)&&sequence&&sequenceNextStep(snapshot,sequence,
    {full:full||tracksSequenceActions(snapshot,sequence)});
  return targets.map(target=>({result:progressState(view,target),current:next?.targetId===target}));
}

function mountCapabilities(shell) {
  const content = shell.querySelector('.capabilities-content');
  const status = shell.querySelector('.capabilities-status');
  const progress = createLearningProgress();
  let catalogueRequest, nodes, rendered, storageFailure, renderedSequence, renderedUnavailable;
  let view = 'map';
  let renderVersion = 0;
  const getNodes = () => nodes ??= new Map(createNetwork().nodes.map(node => [node.id, node]));

  function loadCatalogue() {
    catalogueRequest ??= readJSON('inhalte/lernen/katalog.json',{recover:false})
      .then(validateCatalogue)
      .then(sets => new Map(sets.map(set => [set.id, set])))
      .catch(error => {
        catalogueRequest = null;
        throw error;
      });
    return catalogueRequest;
  }

  function directory() {
    const list = add(content, 'ul', null, 'capability-directory');
    for (const ability of learningCapabilities) {
      link(add(list, 'li'), ability.title, capabilityHref(ability.id));
    }
  }

  function targetActions(parent, step, sequenceId, tracked = false) {
    const actions = add(parent, 'div', null, 'capability-actions');
    const showTarget = href => {
      if (!actions.isConnected || !canDisplayNetworkTarget(step.targetId)) return;
      actions.replaceChildren();
      if (!href || !canDisplayNetworkTarget(href)) {
        add(actions, 'p', ['Übung gerade nicht verfügbar.', '练习暂不可用。']);
        return;
      }
      const scope=document.querySelector('#graph')?.dataset.networkV4;
      const marked=carryFullSequencePreview(markNetworkDeparture(sequenceTaskHref(href, sequenceId, {full:tracked}),location.href,scope));
      link(actions, modeLabels.get(step.mode) ?? ['Übung öffnen', '打开练习'], marked, 'open-step');
      button(actions, ['Im Netz zentrieren', '在网络中居中显示'], () => {
        document.dispatchEvent(new CustomEvent('lernnetz:focus-target', {detail: step.targetId}));
      });
    };
    const network = getNodes();
    if (network.has(step.targetId)) {
      showTarget(capabilityTarget(step.targetId, network));
      return;
    }
    function tryLoad() {
      if (!actions.isConnected || !canDisplayNetworkTarget(step.targetId)) return;
      actions.replaceChildren();
      add(actions, 'p', ['Übungslink wird geladen …', '正在加载练习链接…']);
      void loadCatalogue()
        .then(catalogue => {
          if (actions.isConnected) showTarget(capabilityTarget(step.targetId, network, catalogue));
        })
        .catch(() => {
          if (!actions.isConnected || !canDisplayNetworkTarget(step.targetId)) return;
          actions.replaceChildren();
          add(actions, 'p', ['Übungslink konnte nicht geladen werden.', '未能加载练习链接。']);
          button(actions, ['Erneut laden', '重新加载'], tryLoad);
        });
    }
    tryLoad();
  }

  function stepCard(parent, step, index, sequenceId, tracked) {
    const entry = add(parent, 'li', null, 'capability-step');
    entry.dataset.targetId = step.targetId;
    add(entry, 'h4', stepLabels[index]);
    add(entry, 'p', step.context, 'capability-context');
    add(entry, 'p', step.reason);
    const progressLabel = add(entry, 'p', null, 'capability-progress');
    progressLabel.dataset.progressTarget = step.targetId;
    targetActions(entry, step, sequenceId, tracked);
  }

  function begin(ability,{restart=false}={}) {
    const ids = ability.steps.map(step => step.targetId);
    const snapshot = progress.snapshot();
    if(unavailableProgress(snapshot)){refreshProgress();return;}
    const active=savedSequence(snapshot,ability.id);
    const trackActions = isFullSequencePreview() || tracksSequenceActions(snapshot, active);
    // The detail may have been open before another tab started this ability.
    // Resume that actual run rather than replacing its baseline.
    const outcome = active&&!restart?{ok:true,resumed:true}:progress.startSequence(ability.id, ids, {
      trackActions,preserveActive:true,
      restartCompleted:restart?(fresh,run)=>!sequenceNextStep(fresh,run,{full:isFullSequencePreview()||tracksSequenceActions(fresh,run)}):null,
    });
    remember(outcome);
    if (!outcome.ok) return;
    const route = capabilityHref(ability.id, 'folge');
    if (location.hash === route) render({focus: true});
    else location.hash = route;
  }

  const savedSequence = (snapshot, id) => (snapshot.sequences ?? [snapshot.activeSequence])
    .find(sequence => sequence?.skillId === id && (!isFullSequencePreview() || matchesAbilitySequence(sequence)));

  const sequenceSignature=(snapshot,sequence)=>JSON.stringify(sequence?[
    sequenceRunIdentity(snapshot,sequence),tracksSequenceActions(snapshot,sequence),
    !sequenceNextStep(snapshot,sequence,{full:isFullSequencePreview()||tracksSequenceActions(snapshot,sequence)})
  ]:null);

  function relatedTopics(article, id) {
    const ids = topicIdsForCapability(id);
    if (!ids.length) return;
    const section = add(article, 'details', null, 'capability-extras');
    add(section, 'summary', ['Passende Themenmodule', '相关主题模块']);
    const links = add(section, 'div');
    const load = relatedTopicLoader({
      available: () => canDisplayNetwork() && section.isConnected && section.open,
      loadCatalogue,
      loading: () => {
        links.replaceChildren();
        add(links, 'p', ['Themenmodule laden …', '正在加载主题模块…']);
      },
      show: catalogue => {
        links.replaceChildren();
        const rows = ids.map(id => catalogue.get(id)).filter(set => set && canDisplayNetworkTarget(set))
          .map(set => ({title: [set.title, set.zh], href: topicHref(set.id)}));
        topicLinksInto(links, rows, add);
      },
      failed: () => {
        links.replaceChildren();
        add(links, 'p', ['Themenmodule konnten nicht geladen werden.', '无法加载主题模块。']);
        button(links, ['Erneut laden', '重新加载'], load);
      },
    });
    section.addEventListener('toggle', load);
  }

  function conclusion(article, ability) {
    const actions = add(article, 'div', null, 'capability-actions');
    button(actions, ['Nochmal üben', '再练习一遍'], () => begin(ability,{restart:true}));
    link(actions, ['Zur Fähigkeit', '返回学习技能'], capabilityHref(ability.id), 'open-step');
    const returnRoute=networkReturnHref();
    if(returnRoute!=='./faehigkeiten-baum.html')link(actions,['Zur Ausgangskarte','返回原来的地图位置'],returnRoute);

    const alternatives = capabilityConclusionVariants(ability);
    if (alternatives.length) {
      add(article, 'h4', ['Andere Situation öffnen', '打开另一个情境']);
      addVariants(add(article, 'ul', null, 'capability-extra-list'), alternatives);
    }
  }

  function addVariants(list, targets) {
    for (const targetId of targets) {
      const variant = capabilityVariants.get(targetId);
      if (!variant) continue;
      const entry = add(list, 'li');
      add(entry, 'h4', variant.title);
      targetActions(entry, {targetId, mode: variant.mode});
    }
  }

  function showStorageStatus(snapshot = progress.snapshot()) {
    status.querySelector('.capability-storage-status')?.remove();
    if (unavailableProgress(snapshot)) {
      add(status, 'span', statusLabel.unknown.slice(1), 'capability-storage-status');
    } else if (storageFailure) {
      add(status, 'span', ['Der Lernstand konnte nicht gespeichert werden.', '未能保存学习进度。'], 'capability-storage-status');
    }
  }

  function remember(result) {
    storageFailure = !result.ok;
    showStorageStatus();
  }

  function refreshProgress({snapshot} = {}) {
    if (!canDisplayNetwork()) return;
    snapshot ??= progress.snapshot();
    const unavailable = unavailableProgress(snapshot);
    showStorageStatus(snapshot);
    const labels = content.querySelectorAll('[data-progress-target]');
    const route = parseCapabilityHash(location.hash);
    const ability = route?.id && capabilityById.get(route.id);
    const active = !unavailable && ability && savedSequence(snapshot, ability.id);
    if (ability&&(renderedUnavailable!==unavailable||route.phase!=='abschluss'&&renderedSequence!==sequenceSignature(snapshot,active))) {
      // Rebuild the toolbar and task links when storage availability or
      // sequence context changes. Do not infer fresh work from damaged data.
      rendered = undefined;
      render({snapshot});
      return;
    }
    if (!labels.length) return;
    const sequence = route?.phase==='folge'&&active;
    const states=capabilityProgressLabels(snapshot,[...labels].map(label=>label.dataset.progressTarget),
      {sequence,full:isFullSequencePreview()});
    for (const [index,label] of labels.entries()) {
      const {result,current}=states[index];
      const [, de, zh] = statusLabel[result];
      label.replaceChildren();
      add(label, 'span', [de, zh]);
      const item = label.closest('.capability-step');
      if (current) {
        item.setAttribute('aria-current', 'step');
        add(label, 'strong', ['Hier weiterüben', '在这里继续练习']);
      } else {
        item.removeAttribute('aria-current');
      }
    }
  }

  function renderDetail(ability, phase, snapshot) {
    const article = add(content, 'article', null, 'capability-detail');
    const toolbar = add(article, 'div', null, 'capability-toolbar');
    link(toolbar, ['Alle Fähigkeiten', '所有学习技能'], overview, 'capability-back');
    const heading = add(article, 'h3', ability.title);
    heading.tabIndex = -1;
    const unavailable = unavailableProgress(snapshot);
    const active = !unavailable && savedSequence(snapshot, ability.id);
    const tracked = tracksSequenceActions(snapshot, active);
    renderedUnavailable=unavailable;
    renderedSequence=sequenceSignature(snapshot,active);
    if (phase === 'abschluss') {
      if (unavailable) {
        add(article,'p',statusLabel.unknown.slice(1));
        link(article,['Zur Fähigkeit','返回学习技能'],capabilityHref(ability.id),'open-step');
        return heading;
      }
      const full = isFullSequencePreview() || tracked;
      const unfinished = active && sequenceNextStep(snapshot, active, {full});
      if (unfinished && full) {
        add(article, 'p', ['Diese Übungsfolge ist noch nicht abgeschlossen.', '这个练习序列尚未完成。']);
        link(article, ['Zur offenen Übungsfolge', '返回未完成的练习序列'], capabilityHref(ability.id, 'folge'), 'open-step');
        return heading;
      }
      if (active && !unfinished) {
        const fresh=progress.snapshot();
        if(unavailableProgress(fresh)){
          add(article,'p',statusLabel.unknown.slice(1));
          link(article,['Zur Fähigkeit','返回学习技能'],capabilityHref(ability.id),'open-step');
          renderedUnavailable=true;
          return heading;
        }
        const outcome=progress.finishSequence(ability.id,{expected:sequenceRunIdentity(snapshot,active)});
        remember(outcome);
        if(!outcome.ok){
          link(article,['Zur offenen Übungsfolge','返回未完成的练习序列'],capabilityHref(ability.id,'folge'),'open-step');
          return heading;
        }
      }
      conclusion(article, ability);
      return heading;
    }

    add(article, 'p', ability.goal, 'capability-goal');
    if (ability.languageHelp) add(article, 'p', ability.languageHelp, 'capability-transfer-hint');
    const sequence = add(article, 'div', null, 'capability-toolbar');
    if (unavailable) {
      add(sequence,'p',['Übungsfolge momentan nicht verfügbar.','练习序列暂不可用。']);
    } else if (phase === 'folge' && active) {
      const full = isFullSequencePreview() || tracked;
      const expected=sequenceRunIdentity(snapshot,active);
      if(full&&!sequenceNextStep(snapshot,active,{full})){
        const finish=link(sequence,['Übungsfolge abschließen','完成练习序列'],capabilityHref(ability.id,'abschluss'),'open-step');
        const stillSame=event=>{
          const fresh=progress.snapshot(),current=savedSequence(fresh,ability.id);
          if(unavailableProgress(fresh)||!current||sequenceRunIdentity(fresh,current)!==expected||sequenceNextStep(fresh,current,{full})){
            event.preventDefault();refreshProgress();
          }
        };
        for(const event of ['click','auxclick','contextmenu'])finish.addEventListener(event,stillSame);
      }
      button(sequence, full ? ['Übungsfolge verlassen', '退出练习序列'] : ['Übungsfolge jetzt beenden', '现在结束练习序列'], () => {
        if(unavailableProgress(progress.snapshot())){refreshProgress();return;}
        const outcome = progress.finishSequence(ability.id,{expected});
        remember(outcome);
        if (outcome.ok) location.hash = capabilityHref(ability.id, full ? undefined : 'abschluss');
      });
    } else {
      if (active) {
        link(sequence, ['Übungsfolge fortsetzen', '继续练习序列'], capabilityHref(ability.id, 'folge'), 'open-step');
      } else {
        button(sequence, ['Übungsfolge starten', '开始练习序列'], () => begin(ability));
      }
    }
    const panel = add(article, 'div', null, 'capability-view');
    panel.dataset.view = view;
    const switcher = add(sequence, 'div', null, 'capability-view-switch');
    switcher.setAttribute('role', 'group');
    switcher.setAttribute('aria-label', 'Darstellung · 显示方式');
    const viewButtons = new Map();
    for (const [mode, label] of viewLabels) {
      const toggle = button(switcher, label, () => {
        view = mode;
        panel.dataset.view = view;
        for (const [value, control] of viewButtons) control.setAttribute('aria-pressed', String(value === view));
      });
      toggle.setAttribute('aria-pressed', String(mode === view));
      viewButtons.set(mode, toggle);
    }
    const steps = add(panel, 'ol', null, 'capability-steps');
    steps.setAttribute('role', 'list');
    const sequenceId = phase === 'folge' && active ? ability.id : null;
    ability.steps.forEach((step, index) => stepCard(steps, step, index, sequenceId, tracked));
    if (ability.transferHint) add(article, 'p', ability.transferHint, 'capability-transfer-hint');
    relatedTopics(article, ability.id);

    const supplemental = (ability.optionalSteps ?? []).filter(step => !step.reviewOnly);
    if (supplemental.length || ability.variantIds?.length) {
      const disclosure = add(article, 'details', null, 'capability-extras');
      add(disclosure, 'summary', ['Alle Verbindungen', '查看所有关联']);
      const list = add(disclosure, 'ul', null, 'capability-extra-list');
      for (const step of supplemental) {
        const entry = add(list, 'li');
        add(entry, 'h4', step.context);
        add(entry, 'p', step.reason);
        if (Number.isInteger(step.beforeStep) && stepLabels[step.beforeStep]) {
          const [de, zh] = stepLabels[step.beforeStep];
          add(entry, 'p', ['Vor „' + de + '“', '在“' + zh + '”之前']);
        }
        targetActions(entry, step);
      }
      addVariants(list, ability.variantIds ?? []);
    }
    return heading;
  }

  function closeIfBlocked() {
    if (canDisplayNetwork()) return false;
    ++renderVersion;
    rendered = undefined;
    shell.open = false;
    content.replaceChildren();
    status.replaceChildren();
    return true;
  }

  function render({focus = false,snapshot} = {}) {
    if (closeIfBlocked()) return;
    const route = parseCapabilityHash(location.hash);
    if (!shell.open && !route) return;
    if (route) shell.open = true;
    const key = JSON.stringify(route ?? {id: null});
    if (rendered === key && !focus) return;
    rendered = key;
    const version = ++renderVersion;
    status.replaceChildren();
    content.replaceChildren();
    if (route?.valid === false) {
      add(status, 'span', ['Diese Fähigkeit ist nicht verfügbar.', '找不到此学习技能。']);
    }
    snapshot ??= progress.snapshot();
    showStorageStatus(snapshot);
    const heading = route?.id ? renderDetail(capabilityById.get(route.id), route.phase,snapshot) : shell.querySelector('summary');
    if (!route?.id) directory();
    // The conclusion has no progress labels and may have finished a
    // sequence. Its own fresh guard handles the transition without recursion.
    if(route?.phase!=='abschluss')refreshProgress({snapshot});
    if (focus && route) requestAnimationFrame(() => {
      if (version !== renderVersion || !canDisplayNetwork()) return;
      heading.focus({preventScroll: true});
      shell.scrollIntoView({block: 'start'});
    });
  }

  shell.addEventListener('toggle', () => render());
  window.addEventListener('hashchange', () => render({focus: true}));
  window.addEventListener('pageshow', refreshProgress);
  window.addEventListener('focus', refreshProgress);
  window.addEventListener('storage', refreshProgress);
  watchExamState(closeIfBlocked);
  document.addEventListener('click', event => {
    if (!canDisplayNetwork()) return;
    const anchor = event.target.closest('a[href^="#faehigkeiten"]');
    if (!anchor || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const hash = anchor.getAttribute('href');
    const route = parseCapabilityHash(hash);
    if (route?.id && !route.phase && !unavailableProgress(progress.snapshot())) remember(progress.chooseSkill(route.id));
    if (hash === location.hash) render({focus: true});
  });
  render({focus: Boolean(parseCapabilityHash(location.hash))});
}

if (typeof document !== 'undefined') {
  const shell = document.querySelector('#faehigkeiten');
  if (shell) mountCapabilities(shell);
}
