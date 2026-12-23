import {catalogueTaskId, createLearningProgress} from './learning-progress-v2.js';

export function getProgress(storage,setId,id){
  return createLearningProgress({storage}).snapshot().records.get(catalogueTaskId(setId,id))?.result??null;
}
export function saveProgress(storage,setId,id,result){
  createLearningProgress({storage}).record(catalogueTaskId(setId,id),result);
}

// Count the latest stored result per auto-checked exercise, not views or self-assessment.
export function readPerformance(storage,records,objectiveKeys){
  const bySet=new Map();
  try{
    const saved=records??createLearningProgress({storage}).snapshot().records;
    for(const [key,{result}] of saved){
      if(result!=='correct'&&result!=='attempted')continue;
      if(objectiveKeys&&!objectiveKeys.has(key))continue;
      const [setId,itemId,...rest]=key.split('/');
      if(!setId||!itemId||rest.length)continue;
      const score=bySet.get(setId)??{correct:0,checked:0};
      score.checked++;
      if(result==='correct')score.correct++;
      bySet.set(setId,score);
    }
  }catch{}
  return bySet;
}
export function starRating(score){
  const checked=score?.checked??0,correct=score?.correct??0;
  return {correct,checked,stars:checked?Math.round(5*correct/checked):0};
}
