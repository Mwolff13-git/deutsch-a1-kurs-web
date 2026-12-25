import {readFile,writeFile} from 'node:fs/promises';
import {validateCatalogue,validateSet} from '../modules/study/model.js';
import {courseEntryIndex,courseObjectiveKeys,courseMixedObjectiveKeys} from '../modules/study/course-dashboard-model.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
const base=new URL('../inhalte/lernen/',import.meta.url);
const read=async file=>JSON.parse(await readFile(new URL(file,base),'utf8'));
const sets=validateCatalogue(await read('katalog.json'));
const ordinary=sets.filter(set=>!isExamSet(set));
const entries=new Map(await Promise.all(ordinary.map(async set=>[set.id,validateSet(await read('sets/'+set.file),set)])));
const out=new URL('kursmenue.json',base);
const data=JSON.stringify({version:1,sets:courseEntryIndex(sets,entries),objectiveKeys:courseObjectiveKeys(sets,entries),mixedObjectiveKeys:courseMixedObjectiveKeys(sets,entries)})+'\n';
if(process.argv.includes('--check')){
  if(await readFile(out,'utf8')!==data)throw Error('Kursmenü ist nicht aktuell.');
}else await writeFile(out,data);
console.log('Kursmenü: '+ordinary.length+' Themen');
