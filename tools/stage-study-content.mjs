import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {validateSet,validateCatalogue} from '../modules/study/model.js';
const fields={
  set:['id','title','zh','area','topic','track'],
  entry:['id','type','prompt','zh','words','options','correct','answers','solution','audio','image','imageAlt','ipa','sourceType','passageZh','solutionZh','examples','orders','sentenceCase','title','titleZh','criteriaZh','sourceId','catalog','skill','readingFallback','passage','help','helpZh','feedback','fields','model','criteria','goals','pairs','transcript'],
  word:['text','zh','ipa','ipaScope','audio','start'],option:['text','zh','feedback'],form:['label','zh','multiline','hint','sample','answers'],pair:['left','right'],note:['de','zh']
};
const copy=(o,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]]));
const idsPattern=/^[a-z0-9][a-z0-9._-]{0,127}$/i;
const publicRelease=new Set(['self-authored','authorized']);
const validMedia=/^medien\/lernen\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:wav|mp3|m4a|ogg|png|jpe?g|webp)$/i;
const ALLOWED_APPROVAL_FIELDS=['sets'];
function approved(data,id,area){
  return data?.sets?.some(x=>x.id===id&&x.area===area&&publicRelease.has(x.rights)&&typeof x.evidence==='string'&&x.evidence.trim().length>=8);
}
function lookup(map,value,kind){
  if(typeof value!=='string')return;
  const resolved=Object.hasOwn(map,value)?map[value]:null;
  if(typeof resolved!=='string'||!validMedia.test(resolved)||!kind.test(resolved))return;
  return resolved;
}
function audioData(o,map){
  const aud=/\.(?:ogg|wav|mp3|m4a)$/i,normal=lookup(map,typeof o==='string'?o:o?.normal,aud),slow=lookup(map,o?.slow,aud);
  return normal?{normal,...(slow?{slow}:{}),...(o?.slowRate>=0.65&&o?.slowRate<=1?{slowRate:o.slowRate}:{})}:undefined;
}
function transform(e,map){
  const next=copy(e,fields.entry);
  next.audio=audioData(e.audio,map);
  if(next.words)next.words=next.words.map(w=>({...copy(w,fields.word),audio:audioData(w.audio,map)}));
  if(next.options)next.options=next.options.map(o=>({...copy(o,fields.option),feedback:typeof o.feedback==='string'?o.feedback:o.feedback&&copy(o.feedback,fields.note)}));
  if(next.fields)next.fields=next.fields.map(f=>copy(f,fields.form));
  if(next.pairs)next.pairs=next.pairs.map(p=>copy(p,fields.pair));
  if(next.feedback&&typeof next.feedback!=='string')next.feedback=copy(next.feedback,fields.note);
  if(next.criteria)next.criteria=next.criteria.map(c=>typeof c==='string'?c:copy(c,fields.note));
  if(next.goals)next.goals=next.goals.map(g=>copy(g,fields.note));
  const image=lookup(map,typeof e.image==='string'?e.image:e.image?.path,/\.(?:png|jpe?g|webp)$/i);
  next.image=image?{path:image,alt:String(e.image?.alt||e.imageAlt||'')}:undefined;
  return next;
}
export function stage(docs,map={},approval={},publicMode=false){
  if(!Array.isArray(docs)||!docs.length)throw Error('Source documents are required');
  const sets=[], index=[], withheld=[], usedPaths=new Set();
  let missingAudio=0,missingImage=0; const allIds=new Set();
  for(const data of docs){
    if(data?.schemaVersion!==1||!Array.isArray(data.sets))throw Error('Bad source schema');
    for(const candidate of data.sets){
      if(!idsPattern.test(candidate.id??'')||allIds.has(candidate.id.toLowerCase()))throw Error('Duplicate or invalid set '+candidate.id);
      allIds.add(candidate.id.toLowerCase());
      if(publicMode&&!approved(approval,candidate.id,candidate.area)){
        withheld.push({id:candidate.id,count:candidate.entries.length,reason:'rights-not-confirmed'});continue;
      }
      const clean=copy(candidate,fields.set);const entries=[];
      for(const raw of candidate.entries){
        const e=transform(raw,map);
        if((raw.audio&&!e.audio)||e.type==='listen'&&!e.audio)missingAudio++;
        if(raw.image&&!e.image)missingImage++;
        if(publicMode&&(e.type==='listen'&&!e.audio || raw.image&&!e.image)){
          const script=Array.isArray(e.transcript)?e.transcript.filter(t=>typeof t==='string').join('\n'):e.transcript;
          if(e.type==='listen'&&!e.audio&&!raw.image&&typeof script==='string'&&script.trim()&&(e.options?.length||e.answers?.length)){
            e.type=e.options?.length?'choice':'text';e.passage=script;e.readingFallback=true;delete e.transcript;
          }else{
            withheld.push({set:candidate.id,id:raw.id,reason:e.type==='listen'&&!e.audio?'required-audio-unavailable':'required-image-unavailable'});
            continue;
          }
        }
        for(const a of [e.audio,...(e.words??[]).map(w=>w.audio)])if(a){usedPaths.add(a.normal);if(a.slow)usedPaths.add(a.slow);}
        if(e.image)usedPaths.add(e.image.path);
        entries.push(e);
      }
      if(!entries.length)continue;
      const meta={...clean,file:clean.id+'.json',count:entries.length};
      const payload={...clean,entries};
      validateSet(payload,meta);
      index.push(meta);sets.push({file:meta.file,payload});
    }
  }
  const catalogue={schemaVersion:1,sets:index};validateCatalogue(catalogue);
  return {catalogue,sets,report:{sets:sets.length,entries:index.reduce((n,e)=>n+e.count,0),missingAudio,missingImage,withheld},usedPaths:[...usedPaths].sort()};
}
async function main(){
  const options=Object.fromEntries(process.argv.slice(2).map(x=>x.split(/=(.*)/s).slice(0,2)));
  if(!options['--out']||!options['--source'])throw Error('Use --out=new-directory --source=input1.json,input2.json [--media-map=map.json] [--public=rights.json]');
  const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
  const publicMode=Object.hasOwn(options,'--public'); const rights=publicMode?copy(await read(options['--public']),ALLOWED_APPROVAL_FIELDS):{};
  const docs=await Promise.all(options['--source'].split(',').map(read));
  const map=options['--media-map']?await read(options['--media-map']):{};
  const result=stage(docs,map,rights,publicMode); const start=path.resolve(options['--out']);
  if(publicMode&&!result.sets.length)throw Error('Public release would have no approved content');
  await fs.mkdir(start);
  await fs.mkdir(path.join(start,'sets'));
  const write=(f,d)=>fs.writeFile(path.join(start,f),JSON.stringify(d,null,2)+'\n',{flag:'wx'});
  await write('katalog.json',result.catalogue);
  for(const s of result.sets){await write('sets/'+s.file,s.payload);}
  await write('release-inventory.json',result.report);
  await write('media-paths.json',result.usedPaths);
  console.log(JSON.stringify({...result.report,withheld:result.report.withheld.length,referencedMedia:result.usedPaths.length}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){await main();}
