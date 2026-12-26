import {idOK} from './model.js';
import {searchLiteral,searchQueryTerms,searchForms,searchFormsMatch} from './skill-network-search.js';
import {isExamSet} from './exam-network-policy.js';
import {numberIds,resolveNumberGroups} from './course-number-groups.js';
import {courseModuleTitle} from './course-module-titles.js';

export const moduleDefinitions=[
  {id:'wortschatz',label:['Wortschatz','词汇'],href:'#modul/wortschatz'},
  {id:'verben',label:['Verben','动词'],href:'./verben/'},
  {id:'grammatik',label:['Grammatik','语法'],href:'./verben/?ansicht=grammatik'},
  {id:'uhrzeit',label:['Uhrzeit','时间'],href:'./uhr/'},
  {id:'zahlen',label:['Zahlen & Mengen','数字与数量'],href:'#modul/zahlen'},
  {id:'hoeren',label:['Hörverstehen','听力'],href:'#modul/hoeren'},
  {id:'satzbau',label:['Satzbau','句子结构'],href:'#modul/satzbau'},
];
export const indexedModules=['wortschatz','hoeren','satzbau'];
const done=new Set(['correct','learned','reviewed']);
const knownResults=new Set([...done,'attempted']);
const valid=id=>idOK.test(id??'')?id:null;

export const courseRepeatHref=(href,repeating)=>repeating?href+'?wiederholen=1':href;
export function courseFinishReady(priorResult,{repeating=false,sequenceContext=false}={}){
  return priorResult==='reviewed'&&!repeating&&!sequenceContext;
}
export const coursePracticeHash='#start/freies-ueben';
export function courseRoute(hash){
  if(hash===coursePracticeHash)return {page:'start',area:'lernweg',practice:true};
  const repeated=/^(#lernweg\/(?:faehigkeiten\/[a-z0-9._-]+(?:\/[a-z0-9._-]+)?|pilot-zug\/[a-z0-9._-]+))\?wiederholen=1$/.exec(hash);
  const moduleHash=/^(#(?:ueben|lernweg)\/[a-z0-9._-]+\/[a-z0-9._-]+)\?modul=[a-z]+$/i.exec(hash);
  const [route,id,key,stepId]=(repeated?.[1]??moduleHash?.[1]??hash).replace(/^#/,'').split('/');
  const area=route==='ueben'||route==='nachbereitung'?'ueben':'lernweg';
  if(route==='nachbereitung'&&(!valid(id)||(stepId!==undefined)||(key!==undefined&&!valid(key)))){
    return {page:'directory',area,review:true,id:valid(id),key:null,stepId:null,invalidReview:true};
  }
  if(route==='modul'&&(indexedModules.includes(id)||id==='zahlen'))return {page:'modul',area:'ueben',moduleId:id};
  if(route===''||route==='start'||route==='fortschritt'||route==='pruefungen'||route==='einstellungen'){
    return {page:route||'start',area};
  }
  return {area,review:route==='nachbereitung',id:valid(id),key:valid(key),stepId:valid(stepId),page:'directory',...(repeated?{repeating:true}:{})};
}
// Ordinary catalogue routes may omit the entry completely, never silently
// substitute another entry when an explicit entry is invalid.
export function courseEntryPosition(hash,entries){
  const parts=hash.replace(/^#/,'').split('/');
  if(parts.length===2)return entries.length?0:-1;
  if(parts.length!==3||!valid(parts[2]))return -1;
  return entries.findIndex(entry=>entry.id===parts[2]);
}
export const courseModuleEntryHref=(href,module)=>
  (indexedModules.includes(module)||module==='zahlen')?href+'?modul='+module:href;
export function numberModuleScope(hash,index){
  const match=/^(#(?:ueben|lernweg)\/[a-z0-9._-]+\/[a-z0-9._-]+)\?modul=zahlen$/i.exec(hash);
  if(!match||!index)return null;
  const groups=resolveNumberGroups(index);
  const group=groups.find(g=>g.rows.some(r=>r.href===match[1]));
  if(!group)return null;
  return {hash:match[1],rows:group.rows,group,index:group.rows.findIndex(r=>r.href===match[1])};
}
export function courseModuleScope(hash,area,set,entries,{inSequence=false}={}){
  const match=/^(#(?:ueben|lernweg)\/[a-z0-9._-]+\/[a-z0-9._-]+)\?modul=([a-z]+)$/i.exec(hash);
  if(!match)return {hash,entries,module:null};
  const [,target,module]=match;
  const current=entries[courseEntryPosition(target,entries)];
  if(inSequence||area!=='ueben'||!target.startsWith('#ueben/'+set.id+'/')||isExamSet(set)||!indexedModules.includes(module)||!current||entryModule(area,current)!==module){
    return {hash:target,entries,module:null};
  }
  return {hash:target,entries:entries.filter(entry=>entryModule(area,entry)===module),module};
}
export function courseNavPosition(route){
  if(route.page==='fortschritt')return ['fortschritt',true];
  if(route.page==='einstellungen')return ['fortschritt',false];
  if(route.page==='directory'&&route.area==='lernweg')return ['lernweg',!route.id];
  return ['start',route.page==='start'];
}
export function entryModule(area,entry){
  if(area!=='ueben')return '';
  if(entry.type==='card')return 'wortschatz';
  if((entry.type==='listen'||entry.listeningSelfCheck===true)&&entry.audio?.normal)return 'hoeren';
  if(entry.type==='order')return 'satzbau';
  return '';
}
// One derived index, with stable keys from the published course. No progress is
// stored here. Full exercise text and answer keys are still loaded by the original route.
export function courseEntryIndex(catalogue,entrySets){
  return catalogue.filter(set=>!isExamSet(set)).map(set=>[
    set.id,entrySets.get(set.id).map((entry,i)=>{
      const module=entryModule(set.area,entry);
      const [de,zh]=courseModuleTitle(module,set.id,entry.id);
      const row=[entry.id,module,entry.title?.trim()?entry.title:de,entry.titleZh?.trim()?entry.titleZh:zh,i+1];
      // Only the learner-facing headword and translation of a vocabulary card
      // may enter the searchable menu, never fields from assessable entries.
      if(module==='wortschatz')row.push([entry.prompt,typeof entry.zh==='string'?entry.zh:'']);
      return row;
    }),
  ]);
}
export function courseObjectiveKeys(catalogue,entrySets){
  return catalogue.filter(set=>!isExamSet(set)).flatMap(set=>entrySets.get(set.id)
    .filter(e=>['choice','text','listen','order','match'].includes(e.type)
      || (['self','form'].includes(e.type)&&e.fields?.some(f=>f.answers?.length)))
    .map(e=>set.id+'/'+e.id));
}
export function courseMixedObjectiveKeys(catalogue,entrySets){
  return catalogue.filter(set=>!isExamSet(set)).flatMap(set=>entrySets.get(set.id)
    .filter(e=>['self','form'].includes(e.type)&&e.fields?.some(f=>f.answers?.length)
      &&e.fields.some(f=>!f.answers?.length)).map(e=>set.id+'/'+e.id));
}
export function resolveCourseIndex(payload,catalogue){
  if(payload?.version!==1||!Array.isArray(payload.sets))throw Error('Invalid course menu index');
  const all=[], seen=new Set(), byModule=new Map(indexedModules.map(m=>[m,[]]));
  for(const [setId, entries] of payload.sets){
    const set=catalogue.get(setId);
    if(!set||isExamSet(set)||entries.length!==set.count||seen.has(setId))throw Error('Invalid course menu group');
    seen.add(setId);
    const ids=new Set();
    for(const [entryId,module,title,titleZh,index,word] of entries){
      if(!valid(entryId)||ids.has(entryId)||(module&&!byModule.has(module))||typeof title!=='string'||
        typeof titleZh!=='string'||!Number.isInteger(index)||index!==ids.size+1||
        (word!==undefined&&(module!=='wortschatz'||!Array.isArray(word)||word.length!==2||
          !word.every(value=>typeof value==='string')||!word[0].trim())))throw Error('Invalid course menu entry');
      ids.add(entryId);
      const row={key:setId+'/'+entryId,set,module,index,title,titleZh,word,href:'#'+set.area+'/'+setId+'/'+entryId};
      all.push(row);byModule.get(module)?.push(row);
    }
  }
  if(seen.size!==[...catalogue.values()].filter(set=>!isExamSet(set)).length)throw Error('Incomplete course menu index');
  const keys=new Set(all.map(row=>row.key)), objectiveKeys=new Set();
  if(payload.objectiveKeys!==undefined){
    if(!Array.isArray(payload.objectiveKeys))throw Error('Invalid objective menu index');
    for(const key of payload.objectiveKeys){
      if(!keys.has(key)||objectiveKeys.has(key))throw Error('Invalid objective menu key');
      objectiveKeys.add(key);
    }
  }
  const mixedObjectiveKeys=new Set();
  if(payload.mixedObjectiveKeys!==undefined){
    if(!Array.isArray(payload.mixedObjectiveKeys))throw Error('Invalid mixed objective menu index');
    for(const key of payload.mixedObjectiveKeys){
      if(!objectiveKeys.has(key)||mixedObjectiveKeys.has(key))throw Error('Invalid mixed objective menu key');
      mixedObjectiveKeys.add(key);
    }
  }
  return {all,byModule,objectiveKeys,mixedObjectiveKeys};
}
export function courseModuleEntryLabel(row){
  return [row.word?.[0]||row.title,row.word?.[1]||row.titleZh];
}
export function findCourseModuleRows(rows,query){
  const terms=searchQueryTerms(query);
  return rows.filter(row=>{
    const text=searchForms(searchLiteral([row.set.title,row.set.zh,row.title,row.titleZh,...(row.word??[]),...(row.numberAliases??[])].join(' ')));
    return terms.every(term=>searchFormsMatch(text,term,(a,b)=>a.includes(b)));
  });
}
// Give otherwise identical labels within a topic a stable variant number.
export function courseModuleVariants(rows){
  const groups=new Map(), numbers=new Map();
  for(const row of rows){
    const key=JSON.stringify([row.set.id,...courseModuleEntryLabel(row)]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row.key);
  }
  for(const keys of groups.values())if(keys.length>1)keys.forEach((key,i)=>numbers.set(key,i+1));
  return numbers;
}
export function courseProgressReadable(snapshot){
  return !!snapshot&&!snapshot.warnings?.some(w=>w==='storage'||w==='damaged');
}
// Both dashboard surfaces use the same concrete ordinary-course suggestion.
export function courseRevisitTarget(overview){
  const row=overview?.revisit;
  if(typeof row?.key!=='string')return null;
  const [setId,entryId,extra]=row.key.split('/');
  const area=row.set?.area;
  if(extra!==undefined||!valid(setId)||!valid(entryId)||row.set?.id!==setId||
     !['lernweg','ueben'].includes(area)||isExamSet(row.set))return null;
  return row.href==='#'+area+'/'+setId+'/'+entryId?row:null;
}
export function courseOverview(index,snapshot,now=Date.now()){
  if(!courseProgressReadable(snapshot))return null;
  const counts=new Map([['kurs',{done:0,total:0,repeat:0}],['lernweg',{done:0,total:0,repeat:0}],
    ...[...indexedModules,'zahlen'].map(m=>[m,{done:0,total:0,repeat:0}])]);
  let latest=null, revisit=null, due=null;
  function add(key,result){
    const count=counts.get(key);
    if(!count)return;
    count.total++;
    if(done.has(result))count.done++;
    if(result==='attempted')count.repeat++;
  }
  for(const row of index.all){
    const record=snapshot?.records?.get(row.key);
    const result=record?.result;
    add('kurs',result);
    if(row.set.area==='lernweg')add('lernweg',result);
    add(row.module,result);
    if(numberIds.has(row.key))add('zahlen',result);
    if(knownResults.has(result)&&Number.isSafeInteger(record.at)&&(!latest||record.at>latest.at)){
      latest={...row,at:record.at};
    }
    if(result==='attempted'&&(!revisit||(record.at??-1)>(revisit.at??-1)))revisit={...row,at:record.at};
    if(knownResults.has(result)&&Number.isSafeInteger(record.dueAt)&&record.dueAt<=now&&(!due||record.dueAt<due.dueAt)){
      due={...row,at:record.at,dueAt:record.dueAt};
    }
  }
  return {counts,latest,revisit:due??revisit};
}
