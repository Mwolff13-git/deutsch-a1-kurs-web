import {canOpenNetworkTarget} from './exam-network-policy.js';

// Only curated sequence edges are learning-order recommendations.
export function sequenceFor(network,id){
 const selected=network.nodes.find(n=>n.id===id);
 const steps=network.nodes.filter(n=>n.position&&n.group===selected?.group&&canOpenNetworkTarget(n)).sort((a,b)=>a.position-b.position);
 if(!selected?.group||!canOpenNetworkTarget(selected)||!steps.length)return {nodes:[],edges:new Set()};
 const lines=network.edges.filter(e=>e.kind==='sequence');
 const byId=new Map(steps.map(n=>[n.id,n]));
 const chain=[],edges=new Set(),seen=new Set();
 let n=selected.position?selected:steps[0];
 while(n&&!seen.has(n.id)){
   chain.push(n);seen.add(n.id);
   const e=lines.find(line=>selected.position?line.b===n.id&&byId.has(line.a):line.a===n.id&&byId.has(line.b));
   if(!e||seen.has(selected.position?e.a:e.b))break;
   edges.add(e);n=byId.get(selected.position?e.a:e.b);
 }
 return {nodes:selected.position?chain.reverse():chain,edges};
}
const normalize=value=>(value??'').toLocaleLowerCase('de').normalize('NFKC').replace(/ß/g,'ss').replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function fold(value){return normalize(value).normalize('NFD').replace(/\p{M}/gu,'')}
export const courseSearchPageSize=8;
export function searchCourse(rows,input,limit=10,offset=0){
 const q=fold(input), parts=q.split(' ').filter(Boolean);
 if(!q)return {count:0,items:[]};
 const matched=[];
 for(const row of rows){
   if(!canOpenNetworkTarget(row))continue;
   const terms=row.title.map(fold),context=row.context.map(fold), all=[row.id,...terms,...context].join(' ');
   if(!parts.every(word=>all.includes(word)))continue;
   const score=terms.includes(q)?95:terms.some(t=>t.startsWith(q))?80:terms.some(t=>t.includes(q))?65:parts.every(w=>terms.some(t=>t.includes(w)))?48:row.id.includes(q)?40:25;
   matched.push({row,score});
 }
 matched.sort((a,b)=>b.score-a.score||a.row.title[0].length-b.row.title[0].length||a.row.title[0].localeCompare(b.row.title[0],'de'));
 return {count:matched.length,items:matched.slice(offset,offset+limit).map(({row})=>row)};
}
