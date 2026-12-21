import {reviewedSkills} from './skill-network-reviewed-round2.js?v=netz34';
// The course uses a pinned, same-origin copy, not the standalone site.
const indexURL=new URL('../../verben/catalog-index.json', import.meta.url);
const slug=/^[\p{L}\p{N}][\p{L}\p{N}-]{0,63}$/u;

export const originalVerbRecommendations=Object.freeze({
 grundlagen:[['verb','sein'],['verb','heißen']],
 'grundlagen-herkunft':[['verb','kommen'],['grammar','w-fragen']],
 'grundlagen-bitte':[['grammar','bitten'],['verb','helfen']],
 'grundlagen-profil-schreiben':[['verb','heißen'],['verb','wohnen']],
 menschen:[['verb','wohnen'],['grammar','pronomen']],
 'menschen-person-beschreiben':[['grammar','pronomen'],['verb','sein']],
 'menschen-haushalt':[['verb','waschen'],['grammar','regelmaessig']],
 'menschen-transfer-rueckruf':[['verb','anrufen'],['grammar','bitten']],
 'menschen-schreiben-einladung':[['verb','einladen'],['grammar','w-fragen']],
 einkaufen:[['verb','kaufen'],['grammar','artikel']],
 'einkaufen-anprobe':[['verb','anziehen'],['grammar','bitten']],
 'einkaufen-obst-bestellen':[['verb','bestellen'],['grammar','artikel']],
 'einkaufen-zutat-erfragen':[['verb','fragen'],['grammar','ja-nein']],
 'einkaufen-transfer-abholen':[['verb','abholen'],['grammar','ort-zeit']],
 'einkaufen-transfer-marktbestellung':[['verb','bestellen'],['grammar','wuensche']],
 unterwegs:[['verb','abfahren'],['verb','einsteigen']],
 'unterwegs-richtung-und-ziel':[['grammar','ort-zeit'],['verb','gehen']],
 'unterwegs-transfer-fahrkarte':[['verb','kaufen'],['grammar','wuensche']],
 'unterwegs-schreiben-bahnhof':[['verb','abfahren'],['verb','einsteigen']],
 organisation:[['verb','anmelden'],['grammar','bitten']],
 'organisation-formular-lesen':[['verb','ausfüllen'],['grammar','bitten']],
 'organisation-transfer-schalter':[['verb','helfen'],['grammar','bitten']],
 'organisation-transfer-kursformular':[['verb','anmelden'],['verb','ausfüllen']],
 zug:[['verb','abfahren'],['verb','einsteigen']],
 'zug-ankunft-lesen':[['verb','ankommen'],['grammar','ort-zeit']],
 'zug-abfahrt-lesen':[['verb','abfahren'],['verb','ankommen']],
 'zug-gleiswechsel-hoeren':[['verb','aussteigen'],['verb','einsteigen']],
 'zug-nachricht-schreiben':[['verb','schreiben'],['grammar','aussage']],
});

const reviewedBySkill=new Map();
const combined=Object.fromEntries(Object.entries(originalVerbRecommendations).map(([id,rows])=>[id,[...rows]]));
for(const [,priority,source,kind,target,de,zh] of reviewedSkills){
 const key=kind+':'+target;
 const rows=combined[source]??(combined[source]=[]);
 rows.push([kind,target]);
 const byTarget=reviewedBySkill.get(source)??new Map();
 byTarget.set(key,{priority,reason:[de,zh]});reviewedBySkill.set(source,byTarget);
}
export const verbRecommendations=Object.freeze(combined);

export function parseVerbIndex(raw){
 const items=[],byId=new Map();
 for(const [kind,rows] of [['verb',raw?.verbs],['grammar',raw?.grammar]]){
   if(!Array.isArray(rows)||!rows.length)throw Error('Invalid verb index');
   for(const row of rows){
     if(!row||typeof row.id!=='string'||!slug.test(row.id)||typeof row.de!=='string'||!row.de.trim()||typeof row.zh!=='string'||!row.zh.trim())throw Error('Invalid verb entry');
     const key=kind+':'+row.id;
     if(byId.has(key))throw Error('Duplicate verb entry');
     const param=kind==='verb'?'verb':'grammatik';
     const aliases=Array.isArray(row.aliases)?row.aliases.filter(x=>typeof x==='string').slice(0,24):[];
     const item={id:key,kind,group:kind==='verb'&&typeof row.group==='string'?row.group:null,title:[row.de,row.zh],aliases,href:'./verben/?'+param+'='+encodeURIComponent(row.id)};
     items.push(item);byId.set(key,item);
   }
 }
 const groups=[];
 const seen=new Set();
 for(const row of Array.isArray(raw?.groups)?raw.groups:[]){
   if(!row||typeof row.id!=='string'||!slug.test(row.id)||typeof row.de!=='string'||!row.de.trim()||typeof row.zh!=='string'||!row.zh.trim()||seen.has(row.id)||row.id==='weitere')throw Error('Invalid verb topic');
   seen.add(row.id);groups.push({id:row.id,de:row.de,zh:row.zh});
 }
 return {items,byId,groups};
}

let cached;
export function loadVerbIndex(){
 if(!cached)cached=fetch(indexURL,{credentials:'same-origin',redirect:'error'}).then(res=>{
   if(!res.ok)throw Error('Verb index unavailable');
   return res.json();
 }).then(parseVerbIndex).catch(error=>{cached=null;throw error;});
 return cached;
}
export function verbNodes(index,skillId){
 return (Object.hasOwn(verbRecommendations,skillId)?verbRecommendations[skillId]:[])
   .map(([kind,id])=>{
     const key=kind+':'+id,item=index?.byId.get(key);
     const reviewed=reviewedBySkill.get(skillId)?.get(key);
     return item&&reviewed?{...item,...reviewed}:item;
   }).filter(Boolean);
}
const fold=value=>(value??'').toLowerCase().normalize('NFKC').replace(/ß/g,'ss').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue')
 .normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function findVerbEntries(index,value,limit=5){
 const q=fold(value),words=q.split(/ +/u).filter(Boolean);
 if(!q||!index)return {count:0,items:[]};
 const matches=index.items.flatMap(item=>{
   const titles=item.title.map(fold);
   const fields=[...titles,...item.aliases.map(fold),fold(item.id.split(':').at(-1))];
   if(!words.every(w=>fields.some(field=>field.includes(w))))return [];
   const score=titles.includes(q)?100:fields.includes(q)?98:titles.some(field=>field.startsWith(q))?85:fields.some(field=>field.startsWith(q))?75:55;
   return [{...item,score,exact:score>=98}];
 });
 matches.sort((a,b)=>b.score-a.score||a.title[0].length-b.title[0].length||a.title[0].localeCompare(b.title[0],'de'));
 return {count:matches.length,items:matches.slice(0,limit)};
}
