import {COURSE_VERBS_PREFIX} from './course-verb-metadata.js';
import {grammarTopics} from '../../verben/modules/v20-grammar-registry.js';
import {status} from '../../verben/modules/learning-model.js';
import {createLevelStore,LEVELS_KEY} from '../../verben/modules/verb-level-store.js';
import {displayLevel} from '../../verben/modules/verb-level-model.js';
import {createVerbInsights,INSIGHTS_KEY} from '../../verben/modules/verb-insights-store.js';
import {createInsightsSchema} from '../../verben/modules/verb-insights-model.js';
import {GRAMMAR_HISTORY_KEY,validateGrammarHistory} from '../../verben/modules/v18-progress-store.js';
import {repeatPinKey} from '../../verben/modules/verb-repeat-pin.js';
import {MIXED_KEY} from '../../verben/modules/v18-mixed.js';
import {GUIDED_KEY,VERB_ROUND_KEY,VERB_NAVIGATION_EPOCH_KEY,LEGACY_MASTERED_KEY,
  passiveStorageSnapshot,readPassiveVerbProgress,earnedL1Evidence} from '../../verben/modules/verb-passive-progress.js';

const observed=new Set([GUIDED_KEY,VERB_ROUND_KEY,MIXED_KEY,VERB_NAVIGATION_EPOCH_KEY,LEGACY_MASTERED_KEY,
  LEVELS_KEY,INSIGHTS_KEY,GRAMMAR_HISTORY_KEY].map(key=>COURSE_VERBS_PREFIX+key));
const repeatPrefix=COURSE_VERBS_PREFIX+repeatPinKey('');
export const isCourseVerbProgressKey=key=>key===null||observed.has(key)||key?.startsWith(repeatPrefix)===true;
const available=read=>{try{return read();}catch{return null;}};
const grammar={grammarTopics};
const grammarSchema=createInsightsSchema(grammar);
const objectiveGrammarDrill=drill=>['choose','order'].includes(drill.kind);
// Match the same canonical exercise identities used by the validated history.
// Neither classic random-round aggregates nor self-checked writing supplies
// an objective per-ID completion record.
const grammarObjectiveIds=new Set([...grammarSchema.grammar.values()].flatMap(({entry})=>
  entry.drills.filter(objectiveGrammarDrill).map(drill=>drill.id)));

function grammarPractice(history){
  const attempted=new Set(),correct=new Set();
  for(const [,lane,subject,answers] of history.rounds){
    if(lane!=='grammar')continue;
    const entry=grammarSchema.grammar.get(subject).entry;
    for(const [position,,ok] of answers){
      const drill=entry.drills[position];
      if(!objectiveGrammarDrill(drill))continue;
      attempted.add(drill.id);if(ok)correct.add(drill.id);
    }
  }
  return {attempted:attempted.size,correct:correct.size,total:grammarObjectiveIds.size,truncated:history.cutoff!==null};
}

// Both the progress and Resume selectors read the same scoped bytes in a
// single synchronous pass. No storage fallback or write is involved.
export const captureCourseVerbStorage=storage=>
  passiveStorageSnapshot({getItem:key=>storage.getItem(COURSE_VERBS_PREFIX+key)});

// A successful absent key means no evidence; unreadable or invalid bytes
// are independently reported as null.
export function readCourseVerbProgress(storage,metadata,{snapshot:read=captureCourseVerbStorage(storage)}={}){
  const baseline=available(()=>{
    const raw=read.getItem(GRAMMAR_HISTORY_KEY);
    return raw===null?{attempts:0,best:0}:validateGrammarHistory(JSON.parse(raw));
  });
  if(!metadata)return {verbs:null,levels:null,baseline,practice:null};
  const {verbs}=metadata,ids=verbs.map(v=>v.id);
  const ordinary=readPassiveVerbProgress(read,metadata);
  const counts=ordinary?{learned:0,working:0,review:0,new:0,total:ids.length}:null;
  if(counts)for(const id of ids)counts[status(ordinary.state,id)]++;
  const insights=available(()=>createVerbInsights({storage:read,...metadata,...grammar}).read({strict:true}));
  const levelState=available(()=>createLevelStore({storage:read,ids}).read({strict:true}));
  let levels=null;
  if(levelState){
    // Older versions did not always persist L1; project the same five-star
    // evidence as Verben without calling its migration/writer on the dashboard.
    const evidence=ordinary&&insights?earnedL1Evidence(ids,ordinary,insights):null;
    levels={1:evidence?0:null,2:0,3:0};
    for(const id of ids){
      const highest=displayLevel(levelState.verbs[id]);
      if(evidence&&(highest>=1||evidence.has(id)))levels[1]++;
      if(highest>=2)levels[2]++;
      if(highest>=3)levels[3]++;
    }
  }
  return {verbs:counts,levels,baseline,practice:insights?grammarPractice(insights):null};
}
