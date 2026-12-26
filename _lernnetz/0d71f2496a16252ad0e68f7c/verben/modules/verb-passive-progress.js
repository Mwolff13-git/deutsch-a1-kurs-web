import {ordinaryProgressReadable} from './v18-progress-store.js';
import {normalizeState} from './learning-model.js';
import {readRepeatPins,useRepeatPins} from './verb-repeat-pin.js';
import {MIXED_KEY,blankMixed,validateMixed} from './v18-mixed.js';
import {scoreParts} from './verb-eleven-score.js';
import {assessedL1History} from './verb-level-model.js';

export const GUIDED_KEY='a1-verben-guided-v15', VERB_ROUND_KEY='a1-verben-round-v16',
  VERB_NAVIGATION_EPOCH_KEY='a1-verben-navigation-epoch-v16', LEGACY_MASTERED_KEY='a1-verben-v2';

// OBSERVATIONAL ONLY: all bytes used by validators and selectors come from
// the same synchronous capture, even when more than one selector reads them.
export function passiveStorageSnapshot(storage){
  const values=new Map();
  return {getItem(key){
    if(!values.has(key)){
      try{values.set(key,{value:storage.getItem(key)});}
      catch(error){values.set(key,{failed:true,error});}
    }
    const result=values.get(key);
    if(result.failed)throw result.error;
    return result.value;
  }};
}
export function readPassiveVerbProgress(storage,{verbs,groups,exercises}){
  try{
    const snapshot=passiveStorageSnapshot(storage);
    if(!ordinaryProgressReadable(snapshot,verbs,groups,exercises))return null;
    const ids=verbs.map(v=>v.id),names=new Set(verbs.flatMap(v=>[v.id,v.de]));
    const parsed=k=>JSON.parse(snapshot.getItem(k)??'null');
    const legacy=parsed(LEGACY_MASTERED_KEY);
    if(snapshot.getItem(LEGACY_MASTERED_KEY)!==null&&(!legacy||typeof legacy!=='object'||Array.isArray(legacy)||
       Object.entries(legacy).some(([id,v])=>typeof v!=='boolean'||!names.has(id))))return null;
    const state=normalizeState(parsed(GUIDED_KEY),legacy??{},verbs);
    useRepeatPins(state,readRepeatPins(snapshot,ids,{strict:true}));
    return {state,mix:validateMixed(parsed(MIXED_KEY),ids)??blankMixed()};
  }catch{return null;}
}
export function earnedL1Evidence(ids,{state,mix},log){
  const historical=assessedL1History(log);
  return new Set(ids.filter(id=>historical.has(id)||[state.performance?.[id],mix.scores?.[id]].some(raw=>{
    const score=scoreParts(raw);
    return score&&Math.round(5*score.correct/score.total)===5;
  })));
}
