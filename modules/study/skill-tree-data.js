import {withTransfers} from './skill-transfers.js?v=netz11';
import {people} from './skills-people.js?v=skills-site3';
import {shopping} from './skills-shopping.js?v=skills-site3';
import {organization} from './skills-organization.js?v=skills-site3';

export const skillsId = 'faehigkeiten';
export const skillsTitle = ['Fähigkeitenbaum', '技能树'];

const foundations = {
  id: 'grundlagen',
  title: ['Gemeinsamer Einstieg', '共同基础'],
  description: ['Stell dich vor und übe Zahlen, Wochentage und volle Stunden für alle vier Zweige.',
    '练习自我介绍、数字、星期和整点，为四个分支打基础。'],
  steps: [
    {id: 'grundlagen-name', source: ['module-kennenlernen', 'kennenlernen-word-1']},
    {id: 'grundlagen-herkunft', source: ['module-kennenlernen', 'kennenlernen-word-2']},
    {id: 'grundlagen-wohnort', source: ['module-kennenlernen', 'kennenlernen-read']},
    {id: 'grundlagen-bitte', source: ['lernweg-tag-02', 'd02-m01-l04-read-wort1']},
    {id: 'grundlagen-ziffern', source: ['lernweg-tag-03', 'd03-redaktion-01-b']},
    {id: 'grundlagen-wochentage', entry: {
      type: 'card', prompt: 'Am Montag, am Dienstag …', zh: '在星期一、在星期二……',
      passage: 'Montag, Dienstag, Mittwoch, Donnerstag, Freitag, Samstag, Sonntag.\nWann? Am Samstag. Um wie viel Uhr? Um drei Uhr.\nWir treffen uns am Samstag um drei Uhr.',
      passageZh: '星期一、二、三、四、五、六、日。\n哪一天？周六。几点？三点。\n我们星期六三点见面。',
    }},
    {id: 'grundlagen-volle-stunde', source: ['lernweg-tag-08', 'd08-redaktion-01-a']},
    {id: 'grundlagen-nachmittags', source: ['lernweg-tag-08', 'd08-redaktion-01-b']},
    {id: 'grundlagen-zeit-lesen', source: ['lernweg-tag-08', 'd08-redaktion-01-quiz']},
    {id: 'grundlagen-profil-schreiben', source: ['module-kennenlernen', 'kennenlernen-write']},
  ],
};

const travel = {
  id: 'unterwegs',
  title: ['Unterwegs & Reisen', '出行与旅行'],
  description: ['Finde den Weg, übe Fahrplan und Zugdurchsage im Zugpilot und lies einen Hotelhinweis.',
    '练习问路、在火车试学中读时刻表和听广播，并看懂酒店提示。'],
  steps: [
    {id: 'unterwegs-geradeaus', source: ['module-wege', 'wege-word-1']},
    {id: 'unterwegs-links', source: ['module-wege', 'wege-word-2']},
    {id: 'unterwegs-rechts', source: ['module-wege', 'wege-word-3']},
    {id: 'unterwegs-richtung-und-ziel', entry: {
      type: 'choice', prompt: 'Wo biegst du ab?', zh: '你在哪里转弯？请区分转弯的位置和目的地的位置。',
      passage: 'An der Ampel gehst du rechts. Die Apotheke ist danach links neben der Post.',
      passageZh: '到了红绿灯处向右走。接下来药店在左边，就在邮局旁边。',
      options: [{text: 'An der Ampel.', zh: '在红绿灯处。'}, {text: 'An der Post.', zh: '在邮局处。'}],
      correct: [0], feedback: {de: 'An der Ampel geht es rechts. Die Post hilft dir, die Apotheke zu finden.',
        zh: '在红绿灯处右转。邮局是找药店时的参照物。'},
    }},
    {id: 'unterwegs-weg-lesen', source: ['module-wege', 'wege-read']},
    {id: 'unterwegs-weg-hoeren', source: ['module-wege', 'wege-hear']},
    {id: 'unterwegs-zugpilot', pilot: true},
    {id: 'unterwegs-zimmer', source: ['module-reisen', 'reisen-word-1']},
    {id: 'unterwegs-naechte', source: ['module-reisen', 'reisen-frame']},
    {id: 'unterwegs-ab-und-bis', entry: {
      type: 'card', prompt: 'Hotelzeiten mit ab und bis', zh: '酒店通知里的 ab 和 bis',
      passage: 'Das Zimmer ist ab 15 Uhr frei. Du kannst also frühestens um 15 Uhr hinein. Gib den Schlüssel bis 11 Uhr ab. Du kannst ihn auch früher abgeben.',
      passageZh: '15 点起房间可以入住，最早 15 点可以进去。请在 11 点前交还钥匙，也可以更早交。',
    }},
    {id: 'unterwegs-hotelzeiten', source: ['module-reisen', 'reisen-read']},
    {id: 'unterwegs-transfer', entry: {
      type: 'self',
      prompt: 'Schreib Mei eine kurze Nachricht. Nenne das Zugziel, die Abfahrtszeit, das aktuelle Gleis und die früheste Zeit fürs Hotelzimmer.',
      zh: '用德语给小梅写一条短消息。写清火车的目的地、发车时间、现在的站台以及最早几点可以入住酒店。',
      passage: 'Fahrplan: Bonn · 16:20 Uhr · Gleis 7.\nNeue Info am Bahnhof: „Der Zug fährt heute von Gleis 5 statt Gleis 7. Er fährt pünktlich.“\nHotel: „Das Zimmer ist ab 18 Uhr frei.“',
      passageZh: '时刻表：波恩，16:20，7 号站台。\n车站最新消息：火车改从 5 号站台发车，准时发车。\n酒店：18 点起可以入住。',
      solution: 'Hallo Mei, der Zug nach Bonn fährt um 16:20 Uhr von Gleis 5. Das Zimmer ist ab 18 Uhr frei.',
      solutionZh: '你好，小梅！去波恩的火车 16:20 从 5 号站台发车。酒店 18 点起可以入住。',
      criteria: [
        {de: 'Bonn und Abfahrt um 16:20 Uhr.', zh: '去波恩，16:20 发车。'},
        {de: 'Gleis 5 ist das aktuelle Gleis.', zh: '现在从 5 号站台发车。'},
        {de: 'Das Zimmer ist ab 18 Uhr frei.', zh: '18 点起可以入住。'},
      ],
    }},
  ],
};

export const skillPaths = [foundations, people, shopping, travel, organization].map(withTransfers);

export function skillsRoute(path, step) {
  return '#lernweg/' + skillsId + (path ? '/' + path : '') + (path && step ? '/' + step : '');
}

export async function loadSkillStep(step, loadEntry) {
  if (!step?.source) return step;
  const entry = await loadEntry(...step.source);
  const criteria = entry.criteriaZh?.length && entry.criteria?.every(item => typeof item === 'string')
    ? entry.criteria.map((de, index) => ({de, zh: entry.criteriaZh[index]}))
    : entry.criteria;
  const [prompt, zh] = step.instruction ?? [entry.prompt, entry.zh];
  return {...step, entry: {...entry, prompt, zh, criteria}};
}
