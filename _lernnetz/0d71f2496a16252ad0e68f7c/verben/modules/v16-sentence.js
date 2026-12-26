import {includeAlternates} from './verb-data.js';

/** Render only words in the supplied, already visible sentence. Audio uses an exact whole-sentence key. */
export function inlineSentence(sentence,{esc},emphasis=null,tokenize=includeAlternates){
  let at=0;
  return sentence.split(/(\s+)/).map(part=>{
    const start=at;at+=part.length;
    const word=tokenize(part)[0];
    const from=Math.max(0,(emphasis?.[0]??0)-start),to=Math.min(part.length,(emphasis?.[1]??0)-start);
    const label=from<to?esc(part.slice(0,from))+'<strong>'+esc(part.slice(from,to))+'</strong>'+esc(part.slice(to)):esc(part);
    return word?'<span class="gv-tip-shell"><button type="button" class="word gv-word" data-action="word" data-spoken="'+esc(word)+
      '" data-word-sentence="'+esc(sentence)+'" aria-expanded="false">'+label+'</button></span>':label;
  }).join('');
}
export function sentenceClip(sentence,{hasAudio,audio}){
  return hasAudio?.(sentence)&&typeof audio==='function'?audio(sentence,'sentence'):'';
}
