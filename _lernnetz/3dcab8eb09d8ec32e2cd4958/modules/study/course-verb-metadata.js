import {readReleaseFile} from './release-files.js';
import {corpus} from '../../verben/modules/verb-data.js';
import {practiceCorpus} from '../../verben/modules/v16-round-model.js';
import {extendGoethe} from '../../verben/modules/v17-goethe.js';

export const COURSE_VERBS_PREFIX='a1-kurs:verben:';

async function readCatalogue(read){
  const names=['catalog-index.json','data/verb-expansion.json','data/v16-practice.json','data/v17-catalogue.json',
    ...[1,2,3,4].map(i=>'data/v17-source/batch-'+i+'.txt')];
  const [index,expansion,practice,meta,...batches]=await Promise.all(names.map((name,i)=>
    read(new URL('../../verben/'+name,import.meta.url),i<4?'json':'text',{recover:false})));
  // The original 20 identifiers and display names come from the same release
  // catalogue as the graph. The six exact forms are already in the practice
  // corpus. Example sentences are not needed for state validation.
  const base=index.verbs.slice(0,20).map(verb=>[verb.de,verb.zh,
    practice.verbs[verb.id].round.map(row=>row.answer.toLocaleLowerCase('de-DE')),[]]);
  const original=corpus(base,expansion);
  const {verbs,groups,entries}=extendGoethe(original,meta,batches);
  const ids=verbs.map(verb=>verb.id);
  if(index.schemaVersion!==1||index.verbs.length!==ids.length||new Set(ids).size!==ids.length||
     index.verbs.some(({id},i)=>id!==ids[i]))throw Error('Unvollständiger Verbkatalog');
  return {verbs,groups,exercises:new Map([...practiceCorpus(practice,original.verbs),...entries])};
}

// Immutable catalogue only; learner progress is never cached. Failed reads
// are not cached, and the large optional level bank belongs to Backup alone.
let shared,metadata;
export const currentCourseVerbMetadata=()=>metadata;
export function loadCourseVerbMetadata(read=readReleaseFile){
  if(read!==readReleaseFile)return readCatalogue(read);
  return shared??=readCatalogue(read).then(result=>metadata=result,error=>{shared=undefined;throw error;});
}
