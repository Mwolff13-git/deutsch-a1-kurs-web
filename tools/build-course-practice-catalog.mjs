import {readFile,writeFile} from 'node:fs/promises';
import {validateCatalogue,validateSet} from '../modules/study/model.js';
import {resolveCourseIndex} from '../modules/study/course-dashboard-model.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';
import {prepareFullNetwork} from '../modules/study/network-v2-full-overlay.js';
import {fullNetworkData} from '../modules/study/network-v2-full-data.js';
import {reviewedPracticeMemberships} from '../modules/study/practice-memberships-reviewed.js';
import {buildPracticeCatalog,resolvePracticeCatalog} from '../modules/study/course-practice-catalog-model.js';
const base=new URL('../inhalte/lernen/',import.meta.url);
const read=async file=>JSON.parse(await readFile(new URL(file,base),'utf8'));
const sets=validateCatalogue(await read('katalog.json')),catalogue=new Map(sets.map(set=>[set.id,set]));
const free=sets.filter(set=>set.area==='ueben'&&!isExamSet(set));
const entries=new Map(await Promise.all(free.map(async set=>[set.id,validateSet(await read('sets/'+set.file),set)])));
const menu=resolveCourseIndex(await read('kursmenue.json'),catalogue);
const [overview,catalog,relations]=await Promise.all(['overview','catalog','relations'].map(name=>read('network-v4/'+name+'.json')));
const docs={overview,catalog,relations,data:fullNetworkData};
const before=prepareFullNetwork({...docs,includePracticeReview:false}),after=prepareFullNetwork(docs);
const payload=buildPracticeCatalog({menu,entries,before,after,reviewed:reviewedPracticeMemberships});
const index=resolvePracticeCatalog(payload,menu);
const data=JSON.stringify(payload)+'\n',out=new URL('kursuebungen.json',base);
if(process.argv.includes('--check')){
  if(await readFile(out,'utf8')!==data)throw Error('Übungskatalog ist nicht aktuell.');
}else await writeFile(out,data);
console.log('Übungskatalog: '+index.rows.length+' Aufgaben / '+index.byPackage.size+' Pakete / '+index.themes.length+' Themen / '+
 index.themes.reduce((n,t)=>n+t.subs.length,0)+' Unterthemen; '+index.cross.length+' themenübergreifend, '+data.length+' Zeichen');
