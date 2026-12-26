import {readReleaseFile} from '../../modules/study/release-files.js';
import {MIXED_KEY} from './v18-mixed.js';
import {ELEVEN_TOTAL,plusCorpus,practicePhase,matchesPracticeSnapshot,sanitizePracticeRound} from './verb-eleven-round.js';
import {LEVEL_SIZE,createLevelBank,isBankRound} from './verb-level-model.js';
import {LEVELS_KEY,createLevelStore} from './verb-level-store.js';
import {GUIDED_KEY,VERB_ROUND_KEY,VERB_NAVIGATION_EPOCH_KEY,passiveStorageSnapshot,readPassiveVerbProgress} from './verb-passive-progress.js';

const modes=new Set(['task','feedback','review','reviewFeedback']);
const capturedKeys=[GUIDED_KEY,VERB_ROUND_KEY,MIXED_KEY,LEVELS_KEY,VERB_NAVIGATION_EPOCH_KEY];
const knownVerb=id=>typeof id==='string'&&id.length<=100&&/^[\p{L}\p{M}\p{N}-]+$/u.test(id);

// Warm the five slots before yielding to the network on an explicit entry.
// Errors are retained by the snapshot, not replaced by an empty record.
export function snapshotVerbResume(storage){
  const snapshot=passiveStorageSnapshot(storage);
  for(const key of capturedKeys)try{snapshot.getItem(key);}catch{}
  return snapshot;
}

export function captureVerbResume(snapshot,metadata){
  const options=[];
  if(!metadata)return {options};
  const {verbs}=metadata;
  const ids=verbs.map(v=>v.id), known=new Set(ids);
  const parse=key=>JSON.parse(snapshot.getItem(key));
  try{
    const raw=snapshot.getItem(VERB_NAVIGATION_EPOCH_KEY);
    const epoch=raw===null?0:JSON.parse(raw);
    if(!Number.isSafeInteger(epoch)||epoch<0||epoch>=Number.MAX_SAFE_INTEGER)return {options};
    const ordinary=readPassiveVerbProgress(snapshot,metadata);
    if(!ordinary)return {options};
    const practice=(mode,cursor,raw,owner)=>{
      if(!modes.has(cursor?.kind)||!known.has(cursor.id)||!raw||raw.id!==cursor.id)return;
      const round=sanitizePracticeRound(raw,cursor.id);
      const namedFeedback=cursor.kind==='feedback'||cursor.kind==='reviewFeedback';
      if(!matchesPracticeSnapshot(raw,round)||round.settled||
         namedFeedback&&!round.feedback&&round.plus?.choice==null||
         !['main','retry','plus','plusRetry'].includes(practicePhase(round).kind))return;
      options.push({mode,id:cursor.id,answered:round.main.length+(round.plus?.first.length??0),
        total:round.plus?ELEVEN_TOTAL:6,round,owner});
    };
    const guided=parse(GUIDED_KEY);
    practice('guided',guided?.cursor,parse(VERB_ROUND_KEY),guided);
    const mixed=ordinary.mix;
    practice('mixed',mixed?.cursor,mixed?.round,mixed);
    // A corrupt optional Level slot cannot invent a resume or hide valid
    // ordinary rounds. Strict reads reject locked levels and invalid rows.
    try{
      const active=createLevelStore({storage:snapshot,ids}).read({strict:true}).active;
      if(active)options.push({mode:'level',id:active.id,level:active.level,answered:active.results.length,total:LEVEL_SIZE,round:active});
    }catch{}
    return {epoch,options};
  }catch{return {options:[]};}
}

const catalogues=new WeakMap();
export async function loadVerbResumeAssets(capture,metadata,read=readReleaseFile){
  if(!metadata||!capture?.options?.length)return {};
  let cache=catalogues.get(metadata);
  if(!cache||read!==readReleaseFile){
    cache={};if(read===readReleaseFile)catalogues.set(metadata,cache);
  }
  const ids=metadata.verbs.map(v=>v.id);
  const load=(key,name,decode)=>cache[key]??=(async()=>{
    try{return decode(await read(new URL('../data/'+name,import.meta.url),'json',{recover:false}));}
    catch{delete cache[key];return null;}
  })();
  const [plus,levelBank]=await Promise.all([
    capture.options.some(entry=>entry.round.plus)
      ?load('plus','verb-vertiefung-v1.json',data=>plusCorpus(data,ids)):null,
    capture.options.some(entry=>entry.mode==='level')
      ?load('levelBank','verb-levels-v1.json',data=>{
        const bank=createLevelBank(data,ids);
        if(!ids.every(id=>bank.get(id)?.[2]&&bank.get(id)?.[3]))throw Error('Incomplete level catalogue');
        return bank;
      }):null
  ]);
  return {plus,levelBank};
}
function confirmed(option,{plus,levelBank}={}){
  if(option.mode==='level')return !!levelBank&&isBankRound(levelBank,option.round);
  return !option.round.plus||plus?.get(option.id)?.length===ELEVEN_TOTAL-6;
}
const claimMatches=(entry,request)=>request&&entry.mode===request.mode&&entry.id===request.id&&entry.level===request.level;

// No saved choices, private round token, epoch or learner answers leave the
// public Hub descriptor; a destination must re-read its own scoped snapshot.
export function selectVerbResumes(capture,assets){
  return (capture?.options??[]).filter(entry=>confirmed(entry,assets))
    .map(({mode,id,level,answered,total})=>({mode,id,...(level===undefined?{}:{level}),answered,total}));
}
export function findVerbResume(capture,request,assets){
  return capture?.options.find(entry=>claimMatches(entry,request)&&confirmed(entry,assets))??null;
}
export function sameVerbResume(previous,current,request){
  if(previous?.epoch!==current?.epoch||previous?.epoch===undefined)return false;
  const a=previous.options.find(entry=>claimMatches(entry,request)), b=current.options.find(entry=>claimMatches(entry,request));
  return !!a&&!!b&&JSON.stringify(a.round)===JSON.stringify(b.round)&&
    JSON.stringify(a.owner?.cursor)===JSON.stringify(b.owner?.cursor)&&a.owner?.turn===b.owner?.turn;
}

export function verbResumeHref({mode,id,level}={}){
  if(!knownVerb(id)||!['guided','mixed','level'].includes(mode)||
     (mode==='level'?![2,3].includes(level):level!==undefined))return null;
  const params=new URLSearchParams({fortsetzen:mode,'resume-verb':id});
  if(mode==='level')params.set('resume-level',String(level));
  return './verben/?'+params;
}
