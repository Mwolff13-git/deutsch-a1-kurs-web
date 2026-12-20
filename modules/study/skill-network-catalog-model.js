import {idOK} from './model.js';

export const allGroup='allgemein';
export const catalogGroups={
 grundlagen:['Gemeinsamer Einstieg','共同基础'],
 menschen:['Menschen & Alltag','人与日常生活'],
 einkaufen:['Einkaufen & Essen','购物与饮食'],
 unterwegs:['Unterwegs & Reisen','出行与旅行'],
 organisation:['Organisation & Termine','事务与预约'],
 zug:['Zugpilot','火车试学'],
 [allGroup]:['Übergreifend & Prüfung','综合练习与备考']
};
const tagGroups=['grundlagen','grundlagen','grundlagen','menschen','grundlagen','einkaufen',null,'grundlagen','grundlagen','organisation','unterwegs','unterwegs','einkaufen',null,'menschen','menschen','menschen','organisation','organisation','unterwegs',null,'unterwegs','einkaufen','organisation','grundlagen',null,null,null,null,null];
const finderGroups=['einkaufen','organisation','unterwegs','menschen','organisation','menschen','organisation','unterwegs','organisation','organisation','einkaufen','organisation','organisation','unterwegs','einkaufen','menschen','organisation','organisation','organisation','menschen','organisation','menschen','organisation','zug','menschen','menschen','einkaufen','menschen','unterwegs','organisation','organisation','einkaufen','organisation','unterwegs','organisation','organisation','einkaufen','menschen','unterwegs','menschen',null];
const moduleGroups={
 kennenlernen:'grundlagen',familie:'menschen',wohnen:'menschen',lebensmittel:'einkaufen',bestellen:'einkaufen',kleidung:'einkaufen',
 wege:'unterwegs',verkehr:'unterwegs',reisen:'unterwegs',freizeit:'menschen',arbeit:'organisation',gesundheit:'organisation',
 dienste:'organisation',termine:'organisation'
};
const thematicGroups={
 '01':'grundlagen','02':'grundlagen','03':'menschen','04':'einkaufen','05':'einkaufen','06':'unterwegs',
 '07':'menschen','08':'unterwegs','09':'organisation','10':'organisation','11':'menschen'
};
function authoredGroup(id){
 let match=/^lernweg-tag-(\d{2})$/.exec(id);
 if(match)return tagGroups[Number(match[1])-1]??allGroup;
 match=/^finder-(\d{2})$/.exec(id);
 if(match)return finderGroups[Number(match[1])-1]??allGroup;
 if(id.startsWith('module-'))return moduleGroups[id.slice(7)]??allGroup;
 if(id==='arzttermin-vertiefen')return 'organisation';
 if(id==='kuchen-kueche')return 'einkaufen';
 if(/^ort-[1-4]$/.test(id))return 'grundlagen';
 match=/^(?:a1|extra|special)-m(\d{2})-l(\d{2})(?:$|-)/.exec(id);
 if(match){
   const [,module,lesson]=match;
   if(module==='02'&&['03','04'].includes(lesson))return 'organisation';
   if(module==='06'&&lesson==='03')return 'zug';
   if(module==='06'&&lesson==='04')return 'organisation';
   return thematicGroups[module]??allGroup;
 }
 match=/^themenwortschatz-m(\d{2})$/.exec(id);
 return match?(thematicGroups[match[1]]??allGroup):allGroup;
}
export const entryKey=(setId,entryId)=>JSON.stringify([setId,entryId]);
export function directEntryHref(set,entry){
 if(!['lernweg','ueben'].includes(set.area)||!idOK.test(set.id??'')||!idOK.test(entry.id??''))throw Error('Invalid course link');
 return './#'+set.area+'/'+set.id+'/'+entry.id;
}
export function collectCourseGroups(sets,network){
 const buckets=new Map(Object.keys(catalogGroups).map(id=>[id,[]]));
 const references=new Map();
 const catalogIds=new Set(sets.map(s=>s.id));
 for(const n of network.nodes){
   if(!n.group)continue;
   for(const [setId] of [n.step?.source,n.step?.audioSource].filter(Array.isArray)){
     if(!catalogIds.has(setId))continue;
     if(!references.has(setId))references.set(setId,new Set());
     references.get(setId).add(n.group);
   }
 }
 let directSets=0,nonDirectAuthored=0,nonDirectGeneral=0;
 for(const set of sets){
   const authored=authoredGroup(set.id), related=references.get(set.id);
   // Assign once globally. Prefer a defensible explicit family when source
   // material is reused under several hubs; retain aliases for direct sources.
   const primary=related?.size===1?[...related][0]:authored;
   buckets.get(buckets.has(primary)?primary:allGroup).push(set);
   if(related)directSets++;
   else if(primary===allGroup)nonDirectGeneral++;
   else nonDirectAuthored++;
 }
 return {buckets,references,directSets,nonDirectAuthored,nonDirectGeneral};
}
