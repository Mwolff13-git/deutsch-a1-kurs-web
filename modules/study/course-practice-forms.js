// Shared semantic exercise-form filters for the map and course catalogue.
export const practiceFormLabels = new Map([
  ['all', ['Alle Übungen', '所有练习']],
  ['read', ['Lesen', '阅读']],
  ['listen', ['Hören', '听力']],
  ['choice', ['Auswahlaufgaben', '选择题']],
  ['order', ['Satzbau', '句子结构']],
  ['match', ['Zuordnen', '配对']],
  ['write', ['Schreiben', '写作']],
  ['words', ['Wortschatz', '词汇']],
]);
export const practiceForm = entry => entry.type === 'card' ? 'words'
  : entry.type === 'listen' || entry.listeningSelfCheck === true ? 'listen'
  : ['self', 'text', 'form'].includes(entry.type) ? 'write'
  : entry.type === 'choice' ? (entry.skill === 'read' || entry.readingFallback === true ? 'read' : 'choice')
  : entry.type;
