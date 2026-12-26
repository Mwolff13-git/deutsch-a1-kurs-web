import {searchLiteral,searchQueryTerms,searchForms,searchFormsMatch} from './skill-network-search.js';

export const idOK = /^[a-z0-9][a-z0-9._-]{0,127}$/i;
const kinds = new Set(['card','choice','text','self','listen','form','order','match']);
const string = x => typeof x==='string' && x.trim().length>0;
const listeningClip = /^medien\/lernen\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:wav|mp3|ogg|m4a)$/i;
export const canon = s => String(s ?? '').normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('de');
// Fixed-answer fields are scored individually. Open fields remain self-checks.
export function assessForm(fields,values){
  const state=fields.map((f,i)=>{
    const given=canon(values[i]);
    if(!given) return 'blank';
    if(!f.answers?.length) return 'open';
    return f.answers.some(x=>canon(x)===given)?'correct':'incorrect';
  });
  const overall=state.includes('blank')?'incomplete':state.includes('incorrect')?'attempted':state.includes('open')?'reviewed':'correct';
  return {state,overall};
}
// Only authored sentence-order tasks request position-sensitive capitalization.
// Keep the underlying token index and exact grading unchanged.
export function orderOptionText(entry,optionIndex,positionIndex){
  const text=entry.options[optionIndex].text;
  return entry.sentenceCase===true&&positionIndex===0
    ?text.replace(/^\p{L}/u,c=>c.toLocaleUpperCase('de')):text;
}
export function validateCatalogue(data){
  if(data?.schemaVersion!==1 || !Array.isArray(data.sets)) throw Error('Invalid study catalogue');
  const seen=new Set();
  for(const s of data.sets){
    if(!idOK.test(s.id??'') || seen.has(s.id) || !string(s.title) || !idOK.test(s.file??'') || !s.file.endsWith('.json')
      || !['lernweg','ueben'].includes(s.area) || !Number.isSafeInteger(s.count) || s.count<1) throw Error('Invalid set: '+s.id);
    seen.add(s.id);
  }
  return data.sets;
}
export function validateSet(s, expected) {
  if(!s || s.id!==expected.id || !Array.isArray(s.entries) || s.entries.length!==expected.count) throw Error('Invalid set payload: '+expected.id);
  const seen=new Set();
  for(const e of s.entries){
    if(!idOK.test(e.id??'') || seen.has(e.id) || !kinds.has(e.type) || !string(e.prompt)) throw Error('Invalid entry: '+e.id);
    seen.add(e.id);
    if(e.listeningSelfCheck!==undefined && (e.listeningSelfCheck!==true || e.type!=='self' ||
      e.skill!=='listen' || e.readingFallback || !string(e.transcript) || !string(e.passage) ||
      canon(e.passage).includes(canon(e.transcript)) || !string(e.solution) ||
      !string(e.audio?.normal) || !listeningClip.test(e.audio.normal) ||
      !string(e.audio?.slow) || !listeningClip.test(e.audio.slow) ||
      e.audio.normal.toLowerCase()===e.audio.slow.toLowerCase() ||
      e.audio.slowRate!==undefined && e.audio.slowRate!==1 ||
      e.fields?.some(f=>f.answers!==undefined))) throw Error('Invalid listening self-check: '+e.id);
    if(e.type==='choice' || e.type==='listen'&&!e.answers?.length&&!e.fields?.length){
      if(!Array.isArray(e.options) || e.options.length<2 || e.options.some(o=>!string(o?.text)) ||
        !Array.isArray(e.correct) || !e.correct.length || e.correct.some(x=>!Number.isInteger(x)||x<0||x>=e.options.length)
        || e.correct.length!==new Set(e.correct).size) throw Error('Invalid choices: '+e.id);
    }
    if((e.type==='text'||e.type==='listen'&&e.answers?.length)&&(!Array.isArray(e.answers)||!e.answers.length||!e.answers.every(string))) throw Error('Invalid answers: '+e.id);
    if((e.type==='form'||e.fields!==undefined)&&(!Array.isArray(e.fields)||!e.fields.length||
      !e.fields.every(f=>string(f?.label)&&(f.answers===undefined||
        Array.isArray(f.answers)&&f.answers.length&&f.answers.every(string))))) throw Error('Invalid form: '+e.id);
    if(e.goals!==undefined&&(!['self','form'].includes(e.type)||!Array.isArray(e.goals)||e.goals.length!==3||
      !e.goals.every(g=>string(g?.de)&&string(g?.zh)))) throw Error('Invalid writing goals: '+e.id);
    if(e.type==='order'&&(!Array.isArray(e.options)||!e.options.every(o=>string(o?.text))||e.options.length<2||!Array.isArray(e.correct)||e.correct.length!==e.options.length||new Set(e.correct).size!==e.options.length||e.correct.some(x=>!Number.isInteger(x)||x<0||x>=e.options.length))) throw Error('Invalid order: '+e.id);
    if(e.sentenceCase!==undefined&&(e.type!=='order'||e.sentenceCase!==true)) throw Error('Invalid sentence case: '+e.id);
    if(e.type==='match'&&(!Array.isArray(e.pairs)||e.pairs.length<2||!e.pairs.every(p=>string(p?.left)&&string(p?.right)))) throw Error('Invalid matching: '+e.id);
    if(e.words!==undefined&&(!Array.isArray(e.words)||!e.words.every(w=>string(w?.text)&&(w.ipaScope===undefined||w.ipaScope==='noun'&&string(w.ipa))))) throw Error('Invalid word tips: '+e.id);
  }
  return s.entries;
}
// Only the selected option receives an explanation. Wrong answers without a
// targeted hint must not display the correct answer automatically.
export function answerFeedback(e,ok,index){
  const detail=Number.isInteger(index)?e.options?.[index]?.feedback:undefined;
  const usable=note=>string(note)||string(note?.de)||string(note?.zh);
  if(usable(detail))return detail;
  return ok&&usable(e.feedback)?e.feedback:null;
}
export function checkAnswer(e, given){
  if(e.type==='listen'&&e.fields?.length) return Array.isArray(given)&&given.length===e.fields.length&&e.fields.every((f,i)=>canon(given[i])&&f.answers?.some(x=>canon(x)===canon(given[i])));
  if(e.type==='text'||e.type==='listen'&&e.answers?.length) return Boolean(canon(given)) && e.answers.some(x=>canon(x)===canon(given));
  if(e.type==='choice'||e.type==='listen') return e.correct.includes(given);
  if(e.type==='order') return Array.isArray(given)&&given.length===e.correct.length&&[e.correct,...(e.orders??[])].some(seq=>seq.length===given.length&&seq.every((x,i)=>typeof x==='number'?e.options[x]?.text===e.options[given[i]]?.text:x===e.options[given[i]]?.text));
  if(e.type==='match') return Array.isArray(given)&&given.length===e.pairs.length&&e.pairs.every((x,i)=>e.pairs[given[i]]?.right===x.right);
  return null;
}
export function findSets(sets, area, query=''){
  const terms=searchQueryTerms(query);
  return sets.filter(s=>{
    if(s.area!==area)return false;
    const text=searchForms(searchLiteral([s.title,s.zh,s.topic].filter(Boolean).join(' ')));
    return terms.every(t=>searchFormsMatch(text,t,(a,b)=>a.includes(b)));
  });
}
