import assert from 'node:assert/strict';
import {test} from 'node:test';
import {validateSet} from '../modules/study/model.js';
import {audioControl} from '../modules/study/audio.js';
import {buildTopicFilter} from '../modules/study/learning-topic-navigation.js';
import {catalogueTaskId, createLearningProgress, learningResult} from '../modules/study/learning-progress-v2.js';

const set = {
  id: 'lernnetz-transfer', file: 'lernnetz-transfer.json', area: 'ueben',
  title: 'Transferaufgaben', zh: '应用练习', count: 2,
};
const transcript = 'Der Zug nach Bonn um vierzehn Uhr vierzig fährt heute von Gleis vier. Die Abfahrtszeit bleibt gleich.';
const solution = 'Der Zug nach Bonn fährt um 14:40 Uhr von Gleis 4.';
const task = {
  id: 'test-hoer-nachricht', title: 'Einen Gleiswechsel weitergeben', titleZh: '转告站台变更',
  type: 'self', skill: 'listen', listeningSelfCheck: true,
  prompt: 'Höre zu und schreib deiner Freundin eine Nachricht.', zh: '听广播，给朋友写一条消息。',
  passage: 'Fahrplan: Bonn, 14:40 Uhr, Gleis 6.', passageZh: '原时刻表：波恩，14:40，6 号站台。',
  transcript, solution, solutionZh: '去波恩的火车 14:40 从 4 号站台出发。',
  criteria: [{de: 'Ich nenne das aktuelle Gleis.', zh: '我写明了现在的站台。'}],
  audio: {normal: 'medien/lernen/normal.wav', slow: 'medien/lernen/slow.wav'},
};
const reading = {
  id: 'test-lese-nachricht', type: 'self', skill: 'read', readingFallback: true,
  title: 'Einen Gleiswechsel weitergeben · Lesevariante', titleZh: '转告站台变更 · 阅读版',
  prompt: 'Lies die Durchsage und schreib eine Nachricht.', zh: '阅读广播文字并写一条消息。',
  passage: task.passage + '\n\n' + transcript, passageZh: task.passageZh, solution,
};
const payload = {id: set.id, entries: [task, reading]};
const listening = {
  id: 'test-hoer-eingabe', type: 'listen', skill: 'hear',
  prompt: 'Schreibe das gehörte Wort.', audio: task.audio, answers: ['Bahn'],
};
const wordPrompt = {
  id:'test-hoer-worttipp',type:'listen',prompt:'Wer spricht?',
  audio:task.audio,transcript:'Nur der Hörtext nennt Linas Namen.',
  options:[{text:'Lina'},{text:'Milo'}],correct:[0],
  words:[{text:'Wer',start:0,zh:'谁',audio:{normal:'medien/lernen/wer.wav'}}],
};
const detachedPrompt = {...wordPrompt,id:'test-hoer-wortliste',words:[
  ...wordPrompt.words,{text:'Lina',zh:'丽娜'},
]};
const text = {id: 'test-text-eingabe', type: 'text', prompt: 'Ergänze: Ich fahre mit der ___.', answers: ['Bahn']};
const hearingFields = {
  id: 'test-hoer-form', type: 'listen', prompt: 'Notiere Name und Uhrzeit.', audio: task.audio,
  fields: [{label: 'Name', zh: '姓名', answers: ['Liu']}, {label: 'Uhrzeit', zh: '时间', answers: ['17:00']}],
};
const exactWord = {id: 'exact-card', type: 'card', prompt:'die Stadt', words:[
  {text:'die Stadt', zh:'城市', ipa:'ʃtat', ipaScope:'noun'},
]};
const ambiguousWord = {id:'ambiguous-card', type:'card', prompt:'Das ist eine Stadt.', words:[
  {text:'Stadt', zh:'城市', ipa:'ʃtat'},
]};
const criteriaExercise = {
  id:'self-with-criteria',type:'self',prompt:'Beschreib den Weg.',solution:'Bieg rechts ab.',
  criteria:['An der Kreuzung rechts',{de:'Die Apotheke links',zh:'药店在左边'}],
  criteriaZh:['在路口右转','Übersetzung der zweiten Zeile darf nicht die vorhandene ersetzen'],
};
const goalsExercise = {id:'goals-exercise', type:'self', prompt:'Schreib der Schule eine Nachricht.',
  passage:'Schreib der Schule eine Nachricht.', zh:'给学校写一条消息。', passageZh:'请用德语写。',
  solution:'Guten Tag, hier ist meine Nachricht.',
  goals:[{de:'Sag Hallo.',zh:'打招呼。'},{de:'Nenne deinen Namen.',zh:'写出你的名字。'},{de:'Sag Danke.',zh:'表示感谢。'}]};
const expandedPayload = {...payload, entries: [
  ...payload.entries, listening, wordPrompt, detachedPrompt, text, hearingFields, exactWord, ambiguousWord, goalsExercise, criteriaExercise,
]};
const expandedSet = {...set, count: expandedPayload.entries.length};

test('listening-to-writing requires distinct sound files, an unrevealed transcript, and self-check data', () => {
  assert.deepEqual(validateSet(payload, set), [task, reading]);
  const invalid = [
    {...task, type: 'listen'}, {...task, skill: 'read'}, {...task, readingFallback: true},
    {...task, audio: {normal: task.audio.normal}}, {...task, audio: {normal: task.audio.normal, slow: task.audio.normal}},
    {...task, audio: {...task.audio, slowRate: 0.82}},
    {...task, audio: {...task.audio, slow: 'https://example.com/slow.wav'}},
    {...task, transcript: ''}, {...task, passage: task.passage + ' ' + transcript},
    {...task, fields: [{label: 'Gleis', answers: ['4']}]},
  ];
  for (const entry of invalid) assert.throws(() => validateSet({...payload, entries: [entry, reading]}, set), /Invalid listening self-check/);
});

class Element extends EventTarget {
  constructor(tag) {
    super(); this.tag = tag; this.children = []; this.dataset = {}; this.value = '';
    this.disabled = false; this.open = false; this.ended = false; this.currentTime = 0; this.playbackRate = 1;
  }
  append(...items) { for (const item of items) if (item instanceof Element) item.parentElement = this; this.children.push(...items); }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this); }
  replaceChildren(...items) { this.textContent = ''; this.children = items; }
  insertBefore(child, anchor) { this.children.splice(this.children.indexOf(anchor), 0, child); }
  get childNodes() { return this.children; }
  setAttribute() {}
  removeAttribute() {}
  focus() { this.focused = true; }
  load() {}
  pause() { this.paused = true; }
  play() { this.paused = false; this.ended = false; this.dispatchEvent(new Event('play')); return Promise.resolve(); }
  end() { this.ended = true; this.dispatchEvent(new Event('ended')); }
  requestSubmit() { this.dispatchEvent(new Event('submit', {cancelable: true})); }
  click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
  get text() { return (this.textContent ?? '') + this.children.map(child => child.text ?? child).join(''); }
  find(tag, text = '') {
    if (this.tag === tag && this.text.startsWith(text)) return this;
    for (const child of this.children) {
      const match = child.find?.(tag, text);
      if (match) return match;
    }
    return null;
  }
}

test('the hearing filter includes audio-first self-checks but not the reading alternative', () => {
  const root = new Element('section');
  const add = (parent, tag, copy) => {
    const element = new Element(tag);
    element.textContent = copy;
    if (tag === 'select') element.value = 'all';
    parent.append(element);
    return element;
  };
  let visible;
  buildTopicFilter(root, [task, reading], rows => { visible = rows.map(({entry}) => entry.id); },
    add, (parent, tag, copy) => add(parent, tag, copy.join(' · ')));
  assert.deepEqual(visible, [task.id, reading.id]);
  const select = root.find('select');
  select.value = 'listen';
  select.dispatchEvent(new Event('change'));
  assert.deepEqual(visible, [task.id]);
});

test('the exact course route unlocks only after a full recording and reveals the transcript only after submitting', async t => {
  const page = new Element('main'), navigation = new Element('nav');
  const window = new EventTarget(), document = new EventTarget();
  document.querySelector = selector => selector === '#inhalt' ? page : navigation;
  document.querySelectorAll = () => [];
  document.createElement = tag => Object.assign(new Element(tag), {ownerDocument:document});
  const saved = new Map();
  const storage = {
    get length() { return saved.size; },
    key: index => [...saved.keys()][index] ?? null,
    getItem: k => saved.get(k) ?? null,
    setItem: (k, v) => saved.set(k, v),
    removeItem: k => saved.delete(k),
  };
  const route = id => '#ueben/' + set.id + '/' + id;
  const location = new URL('https://course.example/' + route(task.id));
  const requests = [];
  const fetch = async input => {
    const path = new URL(input).pathname;
    if (path.endsWith('/katalog.json')) return Response.json({schemaVersion: 1, sets: [expandedSet]});
    if (path.endsWith('/' + set.file)) return Response.json(expandedPayload);
    if (path.endsWith('.wav')) {
      requests.push(path.split('/').at(-1));
      return new Response(new Uint8Array([0]), {headers: {'content-type': 'audio/wav'}});
    }
    throw Error('Unexpected fetch: ' + path);
  };
  const bindings = {
    window, document, location, fetch, localStorage: storage,
    addEventListener: window.addEventListener.bind(window), dispatchEvent: window.dispatchEvent.bind(window),
  };
  const restore = Object.fromEntries(Object.keys(bindings).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(bindings)) Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
  t.after(() => {
    window.dispatchEvent(new Event('pagehide'));
    for (const [key, descriptor] of Object.entries(restore)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
    }
  });
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const open = async id => {
    location.hash = route(id);
    window.dispatchEvent(new Event('hashchange'));
    await tick();
  };
  const result = id => learningResult(createLearningProgress({storage}).snapshot(), catalogueTaskId(set.id, id));

  await import('../modules/study/app.js?listening-self-check-test');
  await tick();
  let submit = page.find('button', 'Selbst prüfen'), player = page.find('audio');
  assert.equal(page.find('section').dataset.courseEntry, task.id);
  assert.match(page.text, /Bonn, 14:40 Uhr, Gleis 6/);
  assert.ok(!page.text.includes(transcript) && !page.text.includes(solution));
  assert.equal(submit.disabled, true);
  page.find('textarea').value = 'Nachricht vor der Durchsage';
  page.find('form').requestSubmit();
  assert.equal(result(task.id), 'neu');
  assert.deepEqual(requests, ['normal.wav', 'slow.wav']);

  page.find('button', 'Langsam').click();
  assert.equal(player.playbackRate, 1);
  page.find('button', 'Stopp').click();
  player.end();
  assert.equal(submit.disabled, true);
  page.find('button', 'Anhören').click();
  player.currentTime = 3;
  player.dispatchEvent(new Event('seeking'));
  player.end();
  assert.equal(submit.disabled, true);

  page.find('button', 'Langsam').click();
  player.end();
  assert.equal(submit.disabled, false);
  assert.ok(!page.text.includes(transcript));
  page.find('textarea').value = '   ';
  submit.click();
  assert.equal(result(task.id), 'neu');
  assert.ok(!page.text.includes(transcript));
  page.find('textarea').value = 'Bonn, 14:40, Gleis 4.';
  submit.click();
  assert.equal(result(task.id), 'neu', 'first submit reveals the comparison but does not finish the task');
  const oldConfirm = page.find('button','Vergleich bestätigen');
  assert.ok(page.text.includes(solution));
  assert.ok(oldConfirm);
  page.find('textarea').value = 'Der Zug fährt von Gleis 4.';
  page.find('textarea').dispatchEvent(new Event('input'));
  assert.equal(page.find('button','Vergleich bestätigen'), null, 'editing discards the pending comparison');
  assert.ok(!page.text.includes(solution));
  oldConfirm.click();
  assert.equal(result(task.id), 'neu', 'a stale confirmation cannot record new input');
  submit.click();
  page.find('button','Vergleich bestätigen').click();
  assert.equal(result(task.id), 'reviewed');
  assert.equal(result(reading.id), 'neu');
  assert.equal(page.find('details', 'Hörtext anzeigen').open, false);
  assert.match(page.find('details', 'Hörtext anzeigen').text, /fährt heute von Gleis vier/);
  assert.ok(page.text.includes(solution));

  await open(reading.id);
  submit = page.find('button', 'Selbst prüfen');
  assert.equal(page.find('section').dataset.courseEntry, reading.id);
  assert.equal(submit.disabled, false);
  assert.equal(page.find('audio'), null);
  assert.ok(page.text.includes(transcript));
  assert.equal(page.find('textarea').value, '', 'draft is isolated from another exercise');
  page.find('textarea').value = 'Meine Antwort zur Leseübung.';
  page.find('textarea').dispatchEvent(new Event('input'));
  await open(task.id);
  assert.notEqual(page.find('textarea').value, 'Meine Antwort zur Leseübung.');
  await open(reading.id);
  assert.equal(page.find('textarea').value, 'Meine Antwort zur Leseübung.');
  assert.ok(!JSON.stringify([...saved]).includes('Meine Antwort zur Leseübung.'));
  page.find('button', 'Selbst prüfen').click();
  assert.equal(result(reading.id), 'neu');
  page.find('button','Vergleich bestätigen').click();
  assert.equal(result(reading.id), 'reviewed');

  await open(task.id);
  submit = page.find('button', 'Selbst prüfen');
  player = page.find('audio');
  assert.equal(submit.disabled, true);
  assert.ok(!page.text.includes(transcript));
  page.find('button', 'Anhören').click();
  player.end();
  assert.equal(submit.disabled, false);

  let completions = 0;
  const cleanup = [];
  const legacy = audioControl(task.audio, cleanup, () => completions++, {explainNormalCompletion: true});
  const exam = audioControl(task.audio, cleanup, undefined, {normalOnly: true, completeWithSlowClip: true});
  await tick();
  assert.equal(exam.find('button', 'Langsam'), null);
  legacy.find('button', 'Langsam').click();
  legacy.find('audio').end();
  assert.equal(completions, 0, 'ordinary exercises still require normal playback');
  assert.match(legacy.text, /Aufgabe freizuschalten.*原速录音/);
  legacy.find('button', 'Anhören').click();
  await tick();
  assert.match(legacy.text, /Audio läuft/);
  exam.find('button', 'Anhören').click();
  await tick();
  assert.match(legacy.text, /Gestoppt/);
  assert.equal(legacy.find('audio').paused, true);
  legacy.find('audio').end();
  assert.equal(completions, 0, 'another audio cannot accidentally complete the first');
  legacy.find('button', 'Anhören').click();
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  document.hidden = false;
  await tick();
  assert.match(legacy.text, /Gestoppt/);
  legacy.find('audio').end();
  assert.equal(completions, 0, 'backgrounding cannot accidentally complete playback');
  legacy.find('button', 'Anhören').click();
  legacy.find('audio').end();
  assert.equal(completions, 1);
  assert.doesNotMatch(legacy.text, /Aufgabe freizuschalten/);
  legacy.find('button', 'Anhören').click();
  await tick();
  cleanup.forEach(dispose => dispose());
  assert.match(legacy.text, /Gestoppt/);
  assert.equal(legacy.find('audio').paused, true);

  for(const example of [text, listening, hearingFields]){
    await open(example.id);
    const player=page.find('audio');
    if(player){
      page.find('button', 'Anhören').click();player.end();
    }
    const input=page.find('input'), check=page.find('button', 'Prüfen');
    assert.equal(check.disabled,false);
    input.value='  ';
    check.click();
    assert.equal(input.focused,true);
    assert.match(page.text, /请输入答案|请填写所有项目/);
    assert.equal(result(example.id),'neu');
    assert.ok(!page.find('details', 'Lösung ansehen'));
    input.value='Falsche Antwort';
    if(example.fields)page.find('form').children[1].find('input').value='16:00';
    check.click();
    assert.equal(result(example.id),'attempted');
  }
  await open(wordPrompt.id);
  const answerChoice = page.find('button','Lina');
  const mainAudio = page.find('audio');
  assert.equal(answerChoice.disabled,true);
  assert.equal(page.find('details','Hörtext anzeigen'),null);
  const tipButton = page.find('button','Wer');
  assert.ok(tipButton);
  tipButton.click();
  await tick();
  const tip = page.find('span','Wer谁');
  assert.ok(tip?.text.includes('谁'));
  tip.find('button','Anhören').click();
  tip.find('audio').end();
  assert.equal(answerChoice.disabled,true,'word-tip audio cannot unlock the listening question');
  assert.equal(page.find('details','Hörtext anzeigen'),null);
  [...page.find('article').children].find(el=>el.className==='study-audio').find('button','Anhören').click();
  mainAudio.end();
  assert.equal(answerChoice.disabled,false);
  answerChoice.click();
  assert.equal(page.find('details','Hörtext anzeigen').open,false);
  await open(detachedPrompt.id);
  assert.equal(page.find('button','Wer'),null,'no detached gloss list is rendered for a listening prompt');
  assert.doesNotMatch(page.text,/丽娜|Nur der Hörtext nennt/);

  await open(criteriaExercise.id);
  assert.doesNotMatch(page.text,/在路口右转|药店在左边/);
  page.find('textarea').value='Meine Wegbeschreibung.';
  page.find('button','Selbst prüfen').click();
  assert.match(page.find('li','An der Kreuzung rechts').text,/在路口右转/);
  assert.match(page.find('li','Die Apotheke links').text,/药店在左边/);
  assert.doesNotMatch(page.text,/zweiten Zeile/);
  assert.equal(result(criteriaExercise.id),'neu','comparison steps are still required');

  await open(exactWord.id);
  assert.ok(!page.find('p', exactWord.prompt).className.includes('study-answer'));
  const wordButton = page.find('button', exactWord.prompt);
  wordButton.click();
  assert.equal(wordButton.text, exactWord.prompt);
  assert.match(page.text,/IPA des Nomens.*名词的音标.*ʃtat/);
  await open(ambiguousWord.id);
  assert.match(page.find('p', ambiguousWord.prompt).className,/study-answer/);
  assert.ok(page.find('button','Stadt'), 'the tip still appears without guessing its location');
  await open(goalsExercise.id);
  assert.equal(page.text.split(goalsExercise.prompt).length, 2, 'exact duplicate prompt rendered once');
  assert.equal(page.find('p',goalsExercise.passageZh).lang, 'zh-Hans', 'distinct translation retained');
  assert.ok(page.find('form').find('li','Sag Hallo.'));
  assert.ok(page.find('form').find('li','Sag Danke.'));
  assert.ok(!page.text.includes(goalsExercise.solution), 'goals are not the model solution');
  page.find('textarea').value='Meine Antwort.';
  page.find('button','Selbst prüfen').click();
  assert.ok(page.text.includes(goalsExercise.solution));
  assert.equal(result(goalsExercise.id),'neu');
  page.find('button','Vergleich bestätigen').click();
  assert.equal(result(goalsExercise.id),'reviewed');
  window.dispatchEvent(new Event('pagehide'));
  await open(reading.id);
  assert.equal(page.find('textarea').value, '', 'leaving the document clears writing drafts');
});
