export const pilotId = 'pilot-zug';
export const pilotTitle = ['Zahlen, Uhrzeiten und Zugdurchsagen', '数字、时间和火车广播'];

export const pilotSections = [
  {
    title: ['Zahlen und Ziffernfolgen', '数字和号码'],
    steps: [
      {id: 'ziffern', source: ['lernweg-tag-03', 'd03-redaktion-01-b']},
      {id: 'telefonnummer', source: ['lernweg-tag-03', 'd03-redaktion-01-quiz']},
      {
        id: 'zahlwort',
        entry: {
          type: 'card',
          prompt: 'Ziffernfolge, Zahlwort oder Uhrzeit?',
          zh: '是逐个读出的号码、数词，还是时间？',
          passage: '„Null, eins, zwei“ → Nummer 012.\n„zwölf“ → Zahl 12, zum Beispiel Gleis 12.\n„zwölf Uhr“ → Uhrzeit 12:00.',
          passageZh: '零、一、二 → 号码 012。\n十二 → 数字 12，例如 12 号站台。\n十二点 → 时间 12:00。',
        },
      },
      {
        id: 'zahlrollen',
        entry: {
          type: 'choice',
          prompt: 'Welche Zahl gibt das Gleis an?',
          zh: '哪个数字表示站台？提示：留意数字旁边的词。',
          passage: 'Der Zug fährt um elf Uhr von Gleis zwölf. Deine Buchungsnummer ist null, eins, zwei.',
          options: [{text: '11'}, {text: '12'}, {text: '012'}],
          correct: [1],
          feedback: {de: '„Gleis zwölf“ ist Gleis 12. 11 Uhr ist die Zeit. 012 ist die Buchungsnummer.',
            zh: '“Gleis zwölf”是 12 号站台。11 点是时间，012 是预订号码。'},
        },
      },
    ],
  },
  {
    title: ['Uhrzeiten', '时间'],
    steps: [
      {id: 'volle-stunde', source: ['lernweg-tag-08', 'd08-redaktion-01-a']},
      {id: 'nachmittags', source: ['lernweg-tag-08', 'd08-redaktion-01-b']},
      {id: 'stunde-und-minuten', source: ['lernweg-tag-08', 'd08-redaktion-02-a']},
      {id: 'zeit-hoeren', source: ['lernweg-tag-08', 'd08-transfer-audio-quiz']},
      {id: 'viertel-nach', source: ['lernweg-tag-09', 'd09-redaktion-02-a']},
      {id: 'halb', source: ['lernweg-tag-09', 'd09-redaktion-01-b']},
      {id: 'viertel-vor', source: ['lernweg-tag-09', 'd09-redaktion-02-b']},
      {id: 'zeit-umrechnen', source: ['lernweg-tag-09', 'd09-redaktion-02-quiz']},
    ],
  },
  {
    title: ['Fahrplan lesen', '读时刻表'],
    steps: [
      {id: 'ankunft-lesen', source: ['extra-m06-l03-train-timetable', 'extra-m06-l03-train-timetable-1']},
      {id: 'abfahrt-lesen', source: ['extra-m06-l03-train-timetable', 'extra-m06-l03-train-timetable-3']},
      {id: 'gleis', source: ['module-verkehr', 'verkehr-word-2']},
    ],
  },
  {
    title: ['Durchsage verstehen und weitergeben', '听懂并转告广播内容'],
    steps: [
      {id: 'gleiswechsel-beispiel', source: ['special-m06-l03-walkthrough', 'special-m06-l03-walkthrough-1']},
      {id: 'gleiswechsel-lesen', source: ['extra-m06-l03-stationNotice', 'extra-m06-l03-stationNotice-2']},
      {id: 'gleiswechsel-hoeren', source: ['module-verkehr', 'verkehr-hear']},
      {
        id: 'nachricht-schreiben',
        audioSource: ['a1-m06-l03', 'm06-l03-lh1'],
        entry: {
          type: 'self',
          prompt: 'Hör die Durchsage. Schreib Mei eine kurze Nachricht mit Ziel, Abfahrtszeit und aktuellem Gleis.',
          zh: '听广播。给小梅写一条简短的德语消息，说明目的地、发车时间和现在的站台。',
          solution: 'Hallo Mei, der Zug nach Köln fährt um 11 Uhr von Gleis 6.',
          solutionZh: '你好，小梅，去科隆的火车 11 点从 6 号站台发车。',
          criteria: [
            {de: 'Ziel: Köln', zh: '目的地：科隆'},
            {de: 'Abfahrt: 11 Uhr', zh: '发车时间：11 点'},
            {de: 'Aktuelles Gleis: 6', zh: '现在的站台：6 号'},
          ],
        },
      },
    ],
  },
];

export const pilotSteps = pilotSections.flatMap(section =>
  section.steps.map(step => ({...step, title: section.title})));

export function pilotRoute(step) {
  return '#lernweg/' + pilotId + (step ? '/' + step : '');
}

export async function loadPilotStep(id, loadEntry) {
  const step = pilotSteps.find(candidate => candidate.id === id);
  if (!step) return null;
  if (step.source) return {...step, entry: await loadEntry(...step.source)};
  if (!step.audioSource) return step;
  const {audio} = await loadEntry(...step.audioSource);
  if (!audio?.normal) throw Error('Pilot audio unavailable');
  return {...step, audio};
}
