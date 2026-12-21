import {canOpenNetworkTarget} from './exam-network-policy.js';

// Search utility shared by the graph controls and isolated tests.
const terms=Object.freeze({
 'zug-gleis':['Gleis','站台'],
 'zug-gleiswechsel-beispiel':['Gleiswechsel','换站台'],
 'zug-gleiswechsel-lesen':['Gleiswechsel','换站台'],
 'zug-gleiswechsel-hoeren':['Gleiswechsel','换站台'],
 'grundlagen-volle-stunde':['Uhrzeit','整点','时间'],
 'zug-halb':['Uhrzeit','半点','时间'],
 'organisation-schreiben-arzt':['Arzttermin','医生预约','预约'],
 'organisation-transfer-arztzeit':['Arzttermin','看医生','预约']
});
const canon=s=>String(s??'').toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/ß/g,'ss').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function searchSkills(query,records){
 const words=canon(query).split(/\s+/).filter(Boolean);
 if(!words.length)return [];
 return records.flatMap(({node,entry})=>{
   if(!node.position)return [];
   const titles=[...node.title,...(terms[node.id]??[])].map(canon);
   const more=[entry?.prompt,entry?.title,entry?.zh,entry?.titleZh,...(node.step?.instruction??[])].map(canon);
   const score=words.map(q=>titles.some(t=>t===q)?9:titles.some(t=>t.includes(q))?5:more.some(t=>t.includes(q))?2:0);
   return score.includes(0)?[]:[{node,entry,score:score.reduce((sum,x)=>sum+x,0)}];
 }).sort((a,b)=>b.score-a.score||a.node.id.localeCompare(b.node.id));
}

export function indexSkills(nodes,loadSet){
 return Promise.all(nodes.filter(n=>n.position&&canOpenNetworkTarget(n)).map(async node=>{
   if(!node.step?.source)return {node,entry:node.step?.entry};
   const [set,id]=node.step.source;
   try{return {node,entry:(await loadSet(set)).entries.find(e=>e.id===id)};}
   catch{return {node,unavailable:true};}
 }));
}
