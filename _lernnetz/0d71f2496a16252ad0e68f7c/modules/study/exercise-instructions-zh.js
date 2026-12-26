import {isExamSet} from './exam-network-policy.js';
import {writingPlansZh} from './exercise-writing-hints.zh.js';

// The hint layer describes the task. Its only content input is the visible
// prompt; it never interpolates passages, transcripts, options, answer values,
// field labels, corrections, or exemplars into pre-answer text.
const own=(obj,key)=>Object.hasOwn(obj,key);
const trueFalseIds=new Set([
  'a1-d-h2-01','a1-d-h2-02',
  'a1-d-l1-01','a1-d-l1-02','a1-d-l3-01','a1-d-l3-02',
]);

function focusOnQuestion(prompt){
  // For a short scene followed by a question, classify the question only.
  const q=prompt.trim().split(/[.!]\s+(?=[A-ZÄÖÜ])/u).at(-1);
  if(/^bis wann\b/i.test(q))return '留意最晚时间或截止日期。';
  if(/^ab wann\b/i.test(q)||/^wann\b.*frühestens/i.test(q))return '留意最早从什么时候开始。';
  if(/^wann\b.*spätestens/i.test(q))return '留意最迟要在什么时候。';
  if(/^(?:bis zu welchem datum|an welchem datum)\b/i.test(q))return '题目问的是日期。';
  if(/^an welchem (?:wochen)?tag\b/i.test(q))return '题目问的是哪一天。';
  if(/^(?:wann|um wie viel uhr|welche [^?]*uhrzeit)\b/i.test(q))return '题目问的是时间。';
  if(/^wie lange\b/i.test(q))return '题目问的是持续多久，不是几点。';
  if(/^von welchem gleis\b/i.test(q))return '留意列车从哪个站台出发。';
  if(/^welche linie\b/i.test(q))return '留意对应的线路。';
  if(/^wie viele\b/i.test(q))return '题目问的是数量。';
  if(/^wie viel\b.*(?:wiegen|käse)/i.test(q))return '题目问的是重量或分量。';
  if(/^was kostet\b.*\bextra\b/i.test(q))return '题目问的是哪项需要收费或不另收费，注意有没有否定。';
  if(/^wie viel\b.*(?:geld|kostet|bezahlt?|bezahlen)/i.test(q)||/^was (?:kostet|kosten|bezahlen)\b/i.test(q)||/^was hat .* bezahlt$/i.test(q)||/^wie hoch ist die gebühr\b/i.test(q))return '题目问的是金额或费用。';
  if(/^wie breit\b/i.test(q))return '题目问的是宽度。';
  if(/^welche (?:hausnummer|nummer|zimmernummer|abholnummer)\b/i.test(q))return '注意区分题目指定的号码和旁边的其他号码。';
  if(/^welche größe\b/i.test(q))return '题目问的是尺码。';
  if(/^welche farbe\b/i.test(q))return '题目问的是颜色。';
  if(/^welche seite\b/i.test(q))return '题目问的是哪一页。';
  if(/^wie schreibt\b/i.test(q))return '留意名字或单词是怎样拼写的。';
  if(/^wie heißt\b/i.test(q))return '题目问的是名字。';
  if(/^welches wort buchstabiert\b|^was buchstabiert\b/i.test(q))return '把听到的字母连起来，判断拼出的词。';
  if(/^was\b.*treffpunkt/i.test(q))return '题目问的是见面的地点。';
  if(/^woher\b/i.test(q))return '题目问的是从哪里来。';
  if(/^wohin\b/i.test(q))return '题目问的是要去哪里或要放到哪里。';
  if(/^in welchem bus\b/i.test(q))return '留意题目问的是哪一辆公交车。';
  if(/^(?:wo|vor welchem raum|in welchem (?:fach|saal|gang)|in welchen raum|an welcher (?:tür|kasse)|an welchem band|zu welchem gate)\b/i.test(q))return '题目问的是地点或位置。';
  if(/^(?:wer|wessen|an wen)\b/i.test(q))return '题目问的是哪一个人。';
  if(/^was\b.*mitbringen/i.test(q))return '留意需要带什么，不要把其他人提到的物品混进去。';
  if(/^was\b.*zuerst/i.test(q))return '留意第一步，而不是后面的步骤。';
  if(/^was\b.*(?:nicht|fehlt|fehlen|vermeiden)/i.test(q))return '留意题目是在问缺少或要排除的内容。';
  if(/^welche anzeige passt\b/i.test(q))return '把题目中的要求与不同广告逐项对照。';
  return '';
}

function wordOrder(prompt){
  const opener=prompt.match(/(?:\bmit) „([^“]+)“/i)?.[1];
  const kind=/höfliche bestellung/i.test(prompt)?'礼貌的订购句':/höfliche frage/i.test(prompt)?'礼貌的问句':/frage/i.test(prompt)?'问句':'句子';
  if(/„Heute“ oder „Meine Schwester“/.test(prompt))return '把给出的词块排成一句话。可以用「Heute」或「Meine Schwester」开头；把交通工具放在句末。';
  const start=opener?'用「'+opener+'」开头。':'按题目要求选择开头。';
  const extra=/wer besucht wen/i.test(prompt)?'留意谁去拜访、谁被拜访。':/zuerst die anzahl/i.test(prompt)?'先说要几张票。':'';
  return '按顺序选择词块，组成一个'+kind+'。'+start+extra;
}

function gap(prompt){
  if(/trennbaren teil|abtrennbaren teil|fehlenden teil/i.test(prompt))return '只填可分动词缺少的部分，不用重写整句。留意空格在句中的位置。';
  if(/partizip II|form im perfekt/i.test(prompt))return '只填空格中需要的过去分词，不用重复已有的助动词或重写整句。';
  if(/fragewort/i.test(prompt))return '只填符合题意的疑问词。';
  if(/präposition/i.test(prompt))return '只填写空格里缺少的介词。';
  if(/kurzform/i.test(prompt))return '把题目给出的介词和冠词合成一个词，只写合成后的形式。';
  if(/gegenteil/i.test(prompt))return '在空格里填入题目所给词语的反义词，只写这个词。';
  if(/passenden tag/i.test(prompt))return '根据题目所给的信息填入合适的一天，不必写整句。';
  return '根据题意，在空格中填写缺少的德语词，不用重写整句。';
}

const grammarHints=Object.freeze({
  'special-m07-l02-room-gap':'读改写要求，选出介词和冠词合在一起的形式，保持句意不变。',
  'special-m08-l03-weather-take':'根据主语选择动词形式，并用同一个选项补齐句中的两个空格。',
  'special-m09-l01-workplace-person':'读题目的句子和改写要求，根据句意和主语，选出空格处合适的动词。',
});

export function chineseExerciseInstruction(entry,set){
  if(!entry||isExamSet(set)||(typeof entry.zh==='string'&&entry.zh.trim()))return null;
  const prompt=String(entry.prompt??'');
  const id=entry.id;
  switch(entry.type){
    case 'order': return wordOrder(prompt);
    case 'text': return gap(prompt);
    case 'form':
    case 'self':
      if(entry.listeningSelfCheck===true)return '先听完音频，再按题目要求写德语消息。完成后可以自行检查。';
      if(own(writingPlansZh,id))return writingPlansZh[id];
      return own(entry,'fields')
        ?'阅读题目提供的资料，把要求的内容分别填入对应栏位，不要混淆人员、时间或地点。'
        :'读清写给谁、要写哪些要点，再按题意用德语作答。写完后自行检查。';
    case 'listen':
      if(own(entry,'fields'))return '听完音频后，按各栏要求填写听到的信息。';
      if(own(entry,'answers')){
        if(/gleisnummer/i.test(prompt))return '听完后只填写站台号码，不用写完整句子。';
        if(/uhrzeit in ziffern/i.test(prompt))return '听完后用数字写出时间：小时和分钟用冒号分隔。';
        if(/betrag in ziffern/i.test(prompt))return '听完后用数字写出金额；小数用逗号分隔。';
        return '听完音频后，按题意输入听到的答案。';
      }
      if(trueFalseIds.has(id))return '听完音频后判断：题目中的说法和你听到的内容一致吗？';
      return '先听完音频，再选择与题意和所听内容相符的一项。'+focusOnQuestion(prompt);
    case 'choice':
      if(own(grammarHints,set?.id))return grammarHints[set.id];
      if(entry.skill==='write'){
        if(/artikel/i.test(prompt))return '根据句子选择合适的冠词。';
        if(/präposition/i.test(prompt))return '根据题意选择合适的介词。';
        if(/fragewort/i.test(prompt))return '选择适合这个问句的疑问词。';
        if(/welche form/i.test(prompt))return '看清句子的主语，选择与它搭配的动词形式。';
        return '阅读题目和给出的描述，选择合适的德语词。';
      }
      if(trueFalseIds.has(id))return '阅读材料后判断：题目中的说法与材料一致吗？';
      return '阅读题目和给出的材料，再选择符合题意的一项。'+focusOnQuestion(prompt);
    case 'match': return '逐项阅读左边的内容，从下拉菜单中选择与它对应的一项。';
    default: return null;
  }
}
