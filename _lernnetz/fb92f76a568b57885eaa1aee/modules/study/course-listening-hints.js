// P5: these are the original generic listening hints that used to be
// visible as question text. Only the reviewed ordinary Lernweg item can
// reveal its exact hint; no general access to help or transcripts.
const approvedHints = new Map([
  ["lernweg-tag-06",new Map([["d06-m04-l02-listen-quiz","注意方式或描述。"],["d06-m04-l03-listen-quiz","选出符合原话的陈述。"]])],
  ["lernweg-tag-08",new Map([["d08-m02-l02-listen-quiz","注意时间、星期或日期。"],["d08-m03-l02-listen-quiz","注意时间、星期或日期。"],["d08-transfer-audio-quiz","注意时间、星期或日期。"]])],
  ["lernweg-tag-09",new Map([["d09-m09-l02-listen-quiz","注意时间、星期或日期。"],["d09-m06-l04-listen-quiz","注意时间、星期或日期。"]])],
  ["lernweg-tag-10",new Map([["d10-m02-l03-listen-quiz","注意时间、星期或日期。"],["d10-m10-l03-listen-quiz","注意时间、星期或日期。"]])],
  ["lernweg-tag-11",new Map([["d11-m06-l01-listen-quiz","注意问题问的事物或行为。"],["d11-m06-l02-listen-quiz","选出符合原话的陈述。"]])],
  ["lernweg-tag-12",new Map([["d12-m06-l03-listen-quiz","注意问题问的事物或行为。"],["d12-m08-l01-listen-quiz","注意时间、星期或日期。"]])],
  ["lernweg-tag-13",new Map([["d13-m04-l01-listen-quiz","注意问题问的事物或行为。"],["d13-m05-l01-listen-quiz","注意数量或数字。"]])],
  ["lernweg-tag-14",new Map([["d14-transfer-audio-quiz","注意时间、星期或日期。"]])],
  ["lernweg-tag-15",new Map([["d15-m07-l01-listen-quiz","注意时间、星期或日期。"],["d15-m07-l02-listen-quiz","注意地点。"]])],
  ["lernweg-tag-16",new Map([["d16-m03-l03-listen-quiz","注意问题问的事物或行为。"],["d16-m07-l03-listen-quiz","注意目的地，不是现在的位置。"]])],
  ["lernweg-tag-17",new Map([["d17-m11-l01-listen-quiz","注意问题问的事物或行为。"],["d17-m11-l03-listen-quiz","注意时间、星期或日期。"]])],
  ["lernweg-tag-18",new Map([["d18-m09-l03-listen-quiz","选出符合原话的陈述。"],["d18-m09-l04-listen-quiz","注意目的地，不是现在的位置。"]])],
  ["lernweg-tag-19",new Map([["d19-m07-l04-listen-quiz","选出符合原话的陈述。"],["d19-m10-l04-listen-quiz","注意方式或描述。"]])],
  ["lernweg-tag-20",new Map([["d20-m08-l03-listen-quiz","注意方式或描述。"],["d20-m11-l04-listen-quiz","注意问题问的事物或行为。"]])],
  ["lernweg-tag-22",new Map([["d22-m08-l02-listen-quiz","注意地点。"],["d22-m08-l04-listen-quiz","注意时间、星期或日期。"]])],
  ["lernweg-tag-23",new Map([["d23-m05-l02-listen-quiz","注意时间、星期或日期。"],["d23-m05-l03-listen-quiz","选出符合原话的陈述。"]])],
  ["lernweg-tag-24",new Map([["d24-m10-l02-listen-quiz","注意问题问的事物或行为。"],["d24-m12-l03-listen-quiz","注意问题问的事物或行为。"]])],
  ["lernweg-tag-25",new Map([["d25-m04-l04-listen-quiz","注意问题问的事物或行为。"],["d25-m12-l04-listen-quiz","注意问题问的事物或行为。"]])],
  ["lernweg-tag-27",new Map([["d27-m05-l04-listen-quiz","选出符合原话的陈述。"],["d27-m12-l02-listen-quiz","注意问题问的事物或行为。"]])],
  ["lernweg-tag-28",new Map([["d28-m03-l04-listen-quiz","注意时间、星期或日期。"],["d28-m12-l01-listen-quiz","注意时间、星期或日期。"]])],
]);

export function reviewedLearningListeningHint(set,entry){
  if(set?.area!=='lernweg'||entry?.type!=='listen'||entry.listeningSelfCheck===true||entry.help)return null;
  const hint=approvedHints.get(set.id)?.get(entry.id);
  return hint&&entry.helpZh===hint&&typeof entry.zh==='string'&&entry.zh.trim()&&entry.zh!==hint?hint:null;
}
