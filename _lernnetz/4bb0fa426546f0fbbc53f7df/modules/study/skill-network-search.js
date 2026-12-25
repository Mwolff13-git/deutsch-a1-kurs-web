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
export const searchLiteral=s=>String(s??'').toLocaleLowerCase('de').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export const searchAlias=s=>searchLiteral(s).replace(/ß/g,'ss').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').normalize('NFD').replace(/\p{M}/gu,'');
// Match German umlauts either as base letters or their conventional ae/oe/ue spelling.
export const searchForms=value=>{
 const literal=String(value??'').trim().toLocaleLowerCase('de').normalize('NFKC').replace(/[\u2010-\u2013]/gu,'-');
 const fold=text=>text.normalize('NFKD').replace(/\p{M}/gu,'').replace(/ß/gu,'ss');
 return [fold(literal),fold(literal.replace(/ä/gu,'ae').replace(/ö/gu,'oe').replace(/ü/gu,'ue'))];
};
export const searchQueryTerms=value=>searchLiteral(value).split(/\s+/u).filter(Boolean).map(searchForms);
export const searchFormsMatch=(a,b,match)=>match(a[0],b[0])||match(a[1],b[1]);
export function searchSkills(query,records){
 const words=searchLiteral(query).split(/\s+/).filter(Boolean);
 if(!words.length)return [];
 return records.flatMap(({node,entry})=>{
   if(!node.position)return [];
   const titles=[...node.title,...(terms[node.id]??[])].map(searchLiteral);
   const more=[entry?.prompt,entry?.title,entry?.zh,entry?.titleZh,...(node.step?.instruction??[])].map(searchLiteral);
   const aliases=titles.map(searchForms),fallback=more.map(searchForms);
   const score=words.map(q=>{
     const alias=searchForms(q);
     return titles.includes(q)?10:aliases.some(t=>searchFormsMatch(t,alias,(a,b)=>a===b))?9:titles.some(t=>t.includes(q))?6:aliases.some(t=>searchFormsMatch(t,alias,(a,b)=>a.includes(b)))?5:more.some(t=>t.includes(q))?3:fallback.some(t=>searchFormsMatch(t,alias,(a,b)=>a.includes(b)))?2:0;
   });
   return score.includes(0)?[]:[{node,entry,score:score.reduce((sum,x)=>sum+x,0)}];
 }).sort((a,b)=>b.score-a.score||a.node.id.localeCompare(b.node.id));
}

// Each category pages independently and reports the actual visible range.
export function searchGroupPage(items, size, page=0){
 const count=items.length, last=Math.max(0,Math.ceil(count/size)-1);
 const current=Math.max(0,Math.min(last,page));
 const start=current*size;
 return {count,items:items.slice(start,start+size),start,end:Math.min(start+size,count),current,last};
}

export function resolveSearchSubmit(input,groups,unavailable=false){
 if(unavailable)return null;
 const q=searchLiteral(input);
 if(!q)return null;
 const candidates=groups.flatMap(({kind,items})=>items.map(row=>({kind,row})));
 const literal=candidates.filter(({row})=>row.title.some(title=>searchLiteral(title)===q));
 const exact=literal.length?literal:candidates.filter(({kind,row})=>kind==='verb'&&row.exact);
 if(exact.length===1)return exact[0];
 return !exact.length&&groups.reduce((n,group)=>n+group.count,0)===1?candidates[0]??null:null;
}

export function indexSkills(nodes,loadSet){
 return Promise.all(nodes.filter(n=>n.position&&canOpenNetworkTarget(n)).map(async node=>{
   if(!node.step?.source)return {node,entry:node.step?.entry};
   const [set,id]=node.step.source;
   try{return {node,entry:(await loadSet(set)).entries.find(e=>e.id===id)};}
   catch{return {node,unavailable:true};}
 }));
}
