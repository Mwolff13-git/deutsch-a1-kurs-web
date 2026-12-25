import {audioControl} from './audio.js';
import {btn, dual, focus, node, reveal} from './components.js';
import {assessForm, checkAnswer} from './model.js';
import {examReviewLinks, examReviewRoute} from './exam-reviews.js';

export const examRoute = setId => '#ueben/' + setId;
const writingFields = entry => entry.fields ?? [{label: 'Dein Text', zh: '你的短文', multiline: true}];

function link(de, zh, href) {
  const element = dual('a', de, zh);
  element.href = href;
  return element;
}

function message(de, zh) {
  const text = dual('p', de, zh, 'hint');
  text.setAttribute('role', 'status');
  return text;
}

export function examHelpBlocked() {
  return message('Lernhilfen sind bis zur Abgabe oder zum Abbruch der Probeprüfung gesperrt.',
    '在提交或终止模拟考试之前，学习辅助功能暂不可用。');
}

export function examCoordinationUnavailable(announce = true) {
  const label = ['Der Prüfungsstand konnte nicht sicher zwischen Tabs gespeichert werden. Öffne den Kurs mit verfügbarem Browserspeicher.',
    '无法在多个标签页之间安全保存考试进度。请在可使用浏览器存储的环境中打开课程。'];
  return announce ? message(...label) : dual('span', ...label);
}

function question(panel, entry, mediaFig,{review=false}={}) {
  panel.append(node('p', entry.prompt, 'phrase study-answer'));
  if (entry.passage && entry.type !== 'listen') panel.append(node('p', entry.passage, 'study-answer'));
  const image = mediaFig(entry);
  if (image) panel.append(image);
  if (entry.goals?.length) {
    const list = node('ul');
    for (const goal of entry.goals) list.append(review?dual('li',goal.de,goal.zh):node('li',goal.de));
    panel.append(list);
  }
}

function formAnswer(entry, previous) {
  const form = node('form', null, 'study-writing');
  if (entry.options?.length) {
    const choices = node('fieldset', null, 'study-exam-options');
    choices.append(dual('legend', 'Antwort auswählen', '选择答案'));
    for (const [index, option] of entry.options.entries()) {
      const label = node('label');
      const radio = node('input');
      radio.type = 'radio';
      radio.name = 'answer';
      radio.value = String(index);
      radio.defaultChecked = previous === index;
      radio.required = true;
      label.append(radio, ' ', option.text);
      choices.append(label);
    }
    form.append(choices);
    const value = () => {
      const selected = choices.querySelector('input:checked');
      return selected ? Number(selected.value) : undefined;
    };
    return {form, value, draftValue: value, restore: selected => {
      for (const radio of choices.querySelectorAll('input')) radio.checked = Number(radio.value) === selected;
    }};
  }
  const fields = entry.type === 'text' || entry.answers?.length
    ? [{label: 'Antwort', zh: '答案'}] : writingFields(entry);
  const inputs = fields.map((field, index) => {
    const label = dual('label', field.label, field.zh, 'study-field');
    const input = node(field.multiline ? 'textarea' : 'input');
    input.maxLength = 4000;
    input.required = true;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.defaultValue = (Array.isArray(previous) ? previous[index] : previous) ?? '';
    label.append(input);
    form.append(label);
    return input;
  });
  return {
    form,
    value: () => entry.type === 'text' || entry.answers?.length
      ? inputs[0].value.trim() : inputs.map(input => input.value.trim()),
    draftValue: () => inputs.map(input => input.value),
    restore: values => inputs.forEach((input, index) => { input.value = values[index] ?? ''; }),
  };
}

function setMatches(attempt, entries, fingerprint) {
  return attempt.fingerprint === fingerprint && attempt.entries.length === entries.length
    && entries.every((entry, i) => attempt.entries[i] === entry.id);
}

function taskLinks(view, set, entry) {
  const links = examReviewLinks(set.id, entry.id);
  if (!links.length) return;
  const group = node('aside');
  const list = node('ul');
  for (const {href, title} of links) {
    const item = node('li');
    item.append(link(...title, href));
    list.append(item);
  }
  group.append(dual('h3', 'Passend weiterüben', '相关练习'), list);
  view.append(group);
}

export const appendExamReviewLinks = taskLinks;

function examResults(entries, answers) {
  return Object.fromEntries(entries.map(entry => {
    const answer = answers[entry.id];
    const result = entry.type === 'self' || entry.type === 'form'
      ? assessForm(writingFields(entry), answer).overall : checkAnswer(entry, answer) ? 'correct' : 'attempted';
    return [entry.id, result];
  }));
}

export function renderExamAttempt(page, {set, entries, fingerprint, state, store, draft, dispose, mediaFig, move, redraw}) {
  const view = node('section', null, 'panel study-area');
  const heading = dual('h2', set.title, set.zh);
  view.append(heading);
  const current = state.current;
  const completed = state.completed[set.id];
  const notice = message('', '');
  let pending = false;
  async function save(action, href) {
    if (pending) return;
    pending = true;
    // The accepted value must remain the only editable answer until this
    // transaction settles. Otherwise a newer unsaved draft can be lost when
    // the committed revision triggers a redraw.
    const controls = [...view.querySelectorAll('input, textarea, select, button')];
    const states = controls.map(control => control.disabled);
    controls.forEach(control => { control.disabled = true; });
    notice.replaceChildren(dual('span','Prüfung wird gespeichert …','正在保存考试…'));
    let result;
    try { result = await action(); }
    catch { result = {ok:false,reason:'storage'}; }
    finally {
      pending = false;
      controls.forEach((control,index)=>{ control.disabled = states[index]; });
    }
    if (!view.isConnected) {
      if (result.ok) redraw();
      return;
    }
    if (!result.ok) {
      if (result.reason === 'changed') { redraw(); return; }
      notice.replaceChildren(result.reason === 'coordination' ? examCoordinationUnavailable(false)
        : dual('span', 'Die Prüfung konnte nicht gespeichert werden. Versuche es erneut.', '无法保存考试，请重试。'));
      return;
    }
    if (href && location.hash !== href) location.hash = href;
    else redraw();
  }
  if (!state.ok) {
    if (state.reason === 'damaged') {
      view.append(message('Der gespeicherte Prüfungsstand ist beschädigt.', '保存的考试状态已损坏。'));
      view.append(reveal('Prüfungsstand reparieren', '修复考试状态',
        dual('p', 'Lesbare Versuche, gespeicherte Antworten und Nachbereitungen bleiben erhalten. Nur beschädigte Daten werden verworfen.',
          '可读取的考试记录、已保存的答案和复盘将保留。仅删除损坏的数据。'),
        btn('Beschädigte Daten reparieren', '修复损坏的数据', () => save(() => store.recover(state)))));
    } else if (state.reason === 'unsupported') {
      view.append(message('Dein Prüfungsstand stammt aus einer neueren Kursversion. Die Daten bleiben unverändert.',
        '保存的考试状态来自较新的课程版本。数据不会被修改。'));
    } else view.append(message('Der Prüfungsstand konnte nicht gelesen werden. Öffne den Kurs mit verfügbarem Browserspeicher.',
      '无法读取考试状态。请在可使用浏览器存储的环境中打开课程。'));
  } else if (!current) {
    view.append(dual('p', 'Deine Antworten werden bis zur Abgabe oder zum Abbruch auf diesem Gerät gespeichert.',
      '你的答案会保存在此设备上，直至提交或终止考试。'));
    const controls = node('div', null, 'controls');
    controls.append(btn(completed ? 'Neue Probeprüfung starten' : 'Probeprüfung starten',
      completed ? '开始新的模拟考试' : '开始模拟考试',
      () => save(() => store.start(set.id, entries.map(entry => entry.id), fingerprint), examRoute(set.id)), 'primary'));
    if (completed && setMatches(completed, entries, fingerprint)) controls.append(link('Letzte Nachbereitung öffnen', '打开上次考试复盘', examReviewRoute(set.id)));
    view.append(controls);
  } else {
    const abort = reveal('Prüfung abbrechen', '终止考试',
      dual('p', 'Beim Abbruch werden die Antworten dieses Versuchs verworfen.', '终止后，此次考试的答案将被丢弃。'),
      btn('Versuch verwerfen', '丢弃本次考试', () => save(() => store.abort(current), '#ueben')));
    if (!setMatches(current, entries, fingerprint)) {
      view.append(message('Die Aufgabenfassung wurde geändert. Dieser Versuch kann abgebrochen werden.', '试题版本已更改。你可以终止这次考试。'));
    } else if (current.status === 'paused') {
      view.append(message('Die Probeprüfung ist pausiert. Gespeicherte Antworten bleiben erhalten.', '模拟考试已暂停。已保存的答案会保留。'),
        btn('Prüfung fortsetzen', '继续考试', () => save(() => store.resume(current)), 'primary'));
    } else {
      const index = current.index;
      const entry = entries[index];
      const answer = current.answers[entry.id];
      const count = Object.keys(current.answers).length;
      const panel = node('article', null, 'panel');
      panel.dataset.examEntry = entry.id;
      view.append(dual('p', 'Aufgabe ' + (index + 1) + ' von ' + entries.length + ' · ' + count + ' Antworten gespeichert',
        '第 ' + (index + 1) + ' / ' + entries.length + ' 题 · 已保存 ' + count + ' 个答案'), panel);
      question(panel, entry, mediaFig);
      if (entry.type === 'listen') {
        const audio = audioControl(entry.audio, dispose, undefined, {normalOnly: true});
        panel.append(audio ?? message('Dieses Hörbeispiel ist gerade nicht verfügbar.', '暂时无法播放此听力题。'));
      }
      const {form, value, draftValue, restore} = formAnswer(entry, answer);
      const unsaved = draft?.forQuestion(current, entry.id);
      const submit = dual('button', 'Antwort speichern', '保存答案', 'primary');
      submit.type = 'submit';
      form.append(submit);
      const saved = message('Antwort gespeichert.', '答案已保存。');
      const edited = message('Änderungen sind noch nicht gespeichert.', '更改尚未保存。');
      const baseline = JSON.stringify(draftValue());
      const previousDraft = unsaved?.read();
      if (previousDraft) restore(previousDraft.value);
      let dirty = false;
      const leave = event => { event.preventDefault(); event.returnValue = true; };
      const syncDraft = () => {
        const editedAnswer = draftValue();
        dirty = JSON.stringify(editedAnswer) !== baseline;
        if (dirty) unsaved?.write(editedAnswer);
        else unsaved?.discard();
        saved.hidden = dirty || answer === undefined;
        edited.hidden = !dirty;
        discard.hidden = !dirty;
        if (dirty) globalThis.addEventListener('beforeunload', leave);
        else globalThis.removeEventListener('beforeunload', leave);
      };
      const discard = btn('Änderungen verwerfen', '放弃更改', () => { form.reset(); syncDraft(); submit.focus(); });
      form.addEventListener('input', syncDraft);
      form.addEventListener('change', syncDraft);
      dispose.push(() => globalThis.removeEventListener('beforeunload', leave));
      syncDraft();
      const afterSave = action => () => {
        if (dirty) {
          notice.replaceChildren(dual('span', 'Speichere oder verwirf zuerst deine Änderungen.', '请先保存或放弃更改。'));
          submit.focus();
        } else action();
      };
      form.addEventListener('submit', event => {
        event.preventDefault();
        const response = value();
        if (response === undefined || response === '' || Array.isArray(response) && response.some(part => !part)) {
          notice.replaceChildren(dual('span', 'Bitte beantworte die Aufgabe vollständig.', '请完整作答。'));
          return;
        }
        void save(() => store.answer(current, entry.id, response));
      });
      panel.append(form, saved, edited, discard);
      const controls = node('div', null, 'controls');
      const previous = btn('Vorige Aufgabe', '上一题', afterSave(() => save(() => store.go(current, index - 1))));
      previous.disabled = index === 0;
      const next = btn('Nächste Aufgabe', '下一题', afterSave(() => save(() => store.go(current, index + 1))));
      next.disabled = index === entries.length - 1;
      controls.append(previous, next, btn('Prüfung pausieren', '暂停考试', afterSave(() => save(() => store.pause(current)))));
      view.append(controls);
      if (count === entries.length) view.append(reveal('Zur Abgabe', '准备提交',
        dual('p', 'Nach der Abgabe werden deine Eingaben gelöscht. In der Nachbereitung siehst du dein Ergebnis mit Lösungen und Beispielen.',
          '提交后，你的输入将被删除。在复盘中可查看结果、参考答案和示例。'),
        btn('Prüfung abgeben', '提交考试', afterSave(() => save(() => store.finish(current, answers => examResults(entries, answers)),
          examReviewRoute(set.id))), 'primary')));
    }
    view.append(abort);
  }
  view.append(notice);
  page.replaceChildren(view);
  if (move) focus(heading);
}

const resultLabels = {
  correct: ['Richtig.', '答对了。'],
  attempted: ['Noch nicht richtig.', '还不正确。'],
  reviewed: ['Vergleiche mit dem Beispiel.', '请参照示例自查。'],
};

function reviewAnswer(panel, entry, result) {
  panel.append(dual('h3', 'Dein Ergebnis', '你的结果'), dual('p', ...resultLabels[result]));
  if (entry.options?.length) {
    const answers = node('ul');
    for (const index of entry.correct) answers.append(dual('li', entry.options[index].text, entry.options[index].zh));
    panel.append(dual('h3', 'Lösung', '答案'), answers);
    const feedback = entry.feedback;
    if (feedback) panel.append(dual('p', typeof feedback === 'string' ? feedback : feedback.de || '', feedback.zh));
  } else if (entry.answers?.length) {
    panel.append(dual('p', 'Lösung: ' + entry.answers.join(' / '), '答案'));
  } else {
    const fields = writingFields(entry);
    for (const field of fields) {
      if (field.answers?.length) panel.append(node('p', field.label + ': ' + field.answers.join(' / '), 'study-answer'));
    }
    if (entry.solution || entry.model) panel.append(dual('h3', 'Beispiel zum Selbstcheck', '自查示例'),
      dual('p', entry.solution ?? entry.model, entry.solutionZh, 'study-answer'));
    if (entry.criteria?.length) {
      const list = node('ul');
      for (const item of entry.criteria) list.append(typeof item === 'string' ? node('li', item) : dual('li', item.de, item.zh));
      panel.append(dual('h3', 'Darauf kommt es an', '检查要点'), list);
    }
  }
  if (entry.transcript) panel.append(reveal('Hörtext anzeigen', '查看听力原文',
    node('p', Array.isArray(entry.transcript) ? entry.transcript.join('\n') : entry.transcript, 'study-answer')));
}

export function renderExamReview(page, {set, entries, fingerprint, attempt, key, mediaFig, move, dispose, allowed}) {
  const view = node('section', null, 'panel study-area');
  const heading = dual('h2', 'Nachbereitung · ' + set.title, '考试复盘 · ' + set.zh);
  const back = link('Zum Prüfungstraining', '返回考试练习', examRoute(set.id));
  view.append(heading, back);
  const index = key ? entries.findIndex(entry => entry.id === key) : 0;
  if (typeof allowed==='function'&&!allowed()) {
    view.append(examHelpBlocked());
  } else if (!attempt || (typeof allowed==='function'&&attempt.status!=='completed') || !setMatches(attempt, entries, fingerprint)) {
    view.append(message('Die Nachbereitung ist nach Abgabe eines vollständigen Versuchs verfügbar.', '完成并提交考试后可查看复盘。'));
  } else if (index < 0) {
    view.append(message('Diese Aufgabe gehört nicht zu dieser Nachbereitung.', '本次复盘中没有这道题。'),
      link('Zur ersten Aufgabe', '前往第一题', examReviewRoute(set.id)));
  } else {
    const entry = entries[index];
    const panel = node('article', null, 'panel');
    panel.dataset.examReview = entry.id;
    view.append(dual('p', 'Aufgabe ' + (index + 1) + ' von ' + entries.length, '第 ' + (index + 1) + ' / ' + entries.length + ' 题'), panel);
    question(panel, entry, mediaFig,{review:true});
    // Replay the exact original recording only inside a completed and currently
    // permitted review. This player neither scores nor unlocks any exercise.
    if(entry.type==='listen'&&attempt.status==='completed'&&Array.isArray(dispose)&&typeof allowed==='function'&&allowed()){
      const audio=audioControl(entry.audio,dispose,undefined,{normalOnly:true,allowed});
      panel.append(audio??message('Dieses Hörbeispiel ist gerade nicht verfügbar.', '暂时无法播放此听力题。'));
    }
    if (entry.zh) panel.append(dual('p', '', entry.zh, 'study-answer'));
    reviewAnswer(panel, entry, attempt.results[entry.id]);
    taskLinks(panel, set, entry);
    const actions = node('div', null, 'controls');
    if (index > 0) actions.append(link('Vorige Aufgabe', '上一题', examReviewRoute(set.id, entries[index - 1].id)));
    if (index < entries.length - 1) actions.append(link('Nächste Aufgabe', '下一题', examReviewRoute(set.id, entries[index + 1].id)));
    const label = dual('label', 'Aufgabe auswählen', '选择题目', 'study-field');
    const select = node('select');
    entries.forEach((item, i) => {
      const option = node('option', String(i + 1));
      option.value = item.id;
      select.append(option);
    });
    select.value = entry.id;
    select.addEventListener('change', () => { location.hash = examReviewRoute(set.id, select.value); });
    label.append(select);
    view.append(actions, label);
  }
  page.replaceChildren(view);
  if (move) focus(heading);
}
