// The practice catalogue is a projection of the actual full graph and the
// protected-aware course menu. It never consumes exercise content at runtime.
import {isExamSet} from './exam-network-policy.js';
import {courseModuleEntryLabel} from './course-dashboard-model.js';
import {practiceForm,practiceFormLabels} from './course-practice-forms.js';
import {searchLiteral,searchQueryTerms,searchForms,searchFormsMatch} from './skill-network-search.js';

export const crossCuttingTitle=['Themenübergreifend','跨主题'];
export const additionalThemeTitle=['Weitere Übungen zu diesem Thema','该主题的其他练习'];
const keys=(obj,expected)=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).sort().join(',')===expected.split(',').sort().join(',');
const label=t=>typeof t==='string'&&t.trim()===t&&t.length>0&&t.length<=300&&!/[<>\p{Cc}]/u.test(t);
const pair=p=>Array.isArray(p)&&p.length===2&&p.every(label);
const stableTheme=id=>typeof id==='string'&&/^t:[a-z0-9-]+$/u.test(id);
const stableSub=id=>typeof id==='string'&&/^sub:[a-z0-9:-]+$/u.test(id);
const uniqueIds=ids=>Array.isArray(ids)&&ids.every(id=>typeof id==='string')&&new Set(ids).size===ids.length;
const sameIds=(a,b)=>a.length===b.length&&a.every(x=>b.includes(x));
const member=e=>e.kind==='v4-membership'&&e.status==='source-reviewed-membership'&&e.direction==='forward';
const bad=message=>{throw Error('Übungskatalog: '+message);};
const freeRows=menu=>{
  if(!Array.isArray(menu?.all))bad('missing course menu');
  return menu.all.filter(r=>r.set?.area==='ueben'&&!isExamSet(r.set));
};

// The builder derives exactly the real main-topic → subtopic edges, not every
// object of kind subtopic (there is an unrelated orphan in the graph).
export function projectPracticeTaxonomy(network){
  if(!network?.active||!Array.isArray(network.nodes)||!Array.isArray(network.edges))bad('full network unavailable');
  const nodes=new Map(network.nodes.map(n=>[n.id,n]));
  const byTheme=new Map(network.nodes.filter(n=>n.kind==='theme').map(n=>[n.id,{id:n.id,title:n.title,subs:[]}]));
  const parent=new Map();
  for(const edge of network.edges){
    if(!member(edge)||!byTheme.has(edge.a)||nodes.get(edge.b)?.kind!=='subtopic')continue;
    if(parent.has(edge.b))bad('duplicate main/subtopic membership: '+edge.b);
    const sub=nodes.get(edge.b);parent.set(sub.id,edge.a);
    byTheme.get(edge.a).subs.push({id:sub.id,title:sub.title});
  }
  const themes=[...byTheme.values()];
  if(!themes.length||themes.some(t=>!t.subs.length))bad('missing main/subtopic branch');
  validateTaxonomy(themes);
  return {themes,parent,nodes};
}
function validateTaxonomy(themes){
  if(!Array.isArray(themes)||!themes.length)bad('missing derived taxonomy');
  const main=new Map(),sub=new Map();
  for(const theme of themes){
    if(!keys(theme,'id,title,subs')||!stableTheme(theme.id)||!pair(theme.title)||main.has(theme.id)||
      !Array.isArray(theme.subs)||!theme.subs.length)bad('invalid main theme');
    main.set(theme.id,theme);
    for(const item of theme.subs){
      if(!keys(item,'id,title')||!stableSub(item.id)||!pair(item.title)||sub.has(item.id))bad('invalid subtheme');
      sub.set(item.id,{...item,mainId:theme.id});
    }
  }
  return {main,sub};
}
function directMemberships(network,rows,taxonomy){
  const {nodes,parent}=taxonomy,byId=new Map();
  for(const row of rows){
    if(byId.has(row.key))bad('duplicate ordinary ID: '+row.key);
    const n=nodes.get(row.key);
    if(n?.kind!=='entry'||n.setId!==row.set.id||n.setId+'/'+n.entryId!==row.key||n.progressId!==row.key||n.href!==row.href)
      bad('missing canonical graph entry: '+row.key);
    byId.set(row.key,new Set());
  }
  for(const e of network.edges){
    if(!member(e)||!parent.has(e.a)||!byId.has(e.b))continue;
    byId.get(e.b).add(e.a);
  }
  return new Map([...byId].map(([id,ids])=>[id,[...ids]]));
}

// Build once from exact source data. No editor may assign an already mapped
// task by guessing from its package, name, search terms or crosslinks.
export function buildPracticeCatalog({menu,entries,before,after,reviewed}){
  const free=freeRows(menu),baselineTaxonomy=projectPracticeTaxonomy(before),taxonomy=projectPracticeTaxonomy(after);
  if(JSON.stringify(baselineTaxonomy.themes)!==JSON.stringify(taxonomy.themes))bad('review changed the original taxonomy');
  const old=directMemberships(before,free,baselineTaxonomy),current=directMemberships(after,free,taxonomy);
  const missing=new Set([...old].filter(([,subIds])=>!subIds.length).map(([id])=>id)),approved=new Map();
  if(!Array.isArray(reviewed))bad('missing editorial review');
  for(const row of reviewed){
    if(!keys(row,'id,type,mainIds,subIds')||!missing.has(row.id)||approved.has(row.id)||
       !uniqueIds(row.mainIds)||!uniqueIds(row.subIds)||row.mainIds.some(id=>!taxonomy.themes.some(t=>t.id===id))||
       row.subIds.some(id=>!taxonomy.parent.has(id)))bad('invalid editorial row: '+row?.id);
    if(row.type==='thematic'){
      if(!row.subIds.length||!sameIds(row.mainIds,[...new Set(row.subIds.map(id=>taxonomy.parent.get(id)))]))
        bad('unproven thematic parent: '+row.id);
    }else if(row.type==='theme-only'){
      if(!row.mainIds.length||row.subIds.length)bad('invalid main-only row: '+row.id);
    }else if(row.type==='cross-cutting'){
      if(row.mainIds.length||row.subIds.length)bad('incorrect cross-cutting row: '+row.id);
    }else bad('unknown editorial classification: '+row.id);
    approved.set(row.id,row);
  }
  if(approved.size!==missing.size)bad('editorial register does not cover exactly all unmapped entries');
  const rows=free.map(row=>{
    const source=entries.get(row.set.id)?.[row.index-1];
    if(!source||row.set.id+'/'+source.id!==row.key)bad('invalid set roster: '+row.key);
    const form=practiceForm(source);
    if(!practiceFormLabels.has(form)||form==='all')bad('unknown exercise form: '+row.key);
    const review=approved.get(row.key),expected=[...old.get(row.key),...(review?.type==='thematic'?review.subIds:[])];
    if(!sameIds(current.get(row.key),expected))bad('unexpected graph membership change: '+row.key);
    const title=after.titles?.get(row.key)??null;
    if(title!==null&&!pair(title))bad('invalid reviewed display title: '+row.key);
    return {id:row.key,form,subIds:current.get(row.key),mainOnlyIds:review?.type==='theme-only'?review.mainIds:[],
      crossCutting:review?.type==='cross-cutting',reviewedTitle:title};
  });
  return {version:1,themes:taxonomy.themes,rows};
}

// Equal safe title, source title and exercise form can belong to distinct
// exercises. Preserve the original source ordinal only in such collisions.
// Do not use entry prompt, choices, transcript or solutions to disambiguate.
function markPracticeTitleCollisions(rows){
  const groups=new Map();
  for(const r of rows){
    const key=JSON.stringify([r.title,r.set.title,r.set.zh,r.form]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(r);
  }
  for(const group of groups.values())if(group.length>1){
    const positions=new Map();
    for(const item of group)positions.set(item.index,(positions.get(item.index)??0)+1);
    const ordinalUse=new Map();
    for(const item of group){
      const n=item.index,extra=positions.get(n)>1;
      const variant=(ordinalUse.get(n)??0)+1;ordinalUse.set(n,variant);
      item.displayPosition=[`Aufgabe ${n}${extra?' / Variante '+variant:''}`,`第${n}题${extra?'（版本'+variant+'）':''}`];
      const terms=searchForms(searchLiteral(item.displayPosition.join(' ')));
      item.contextSearch=item.contextSearch.map((f,i)=>f+' '+terms[i]);
    }
  }
}

export function resolvePracticeCatalog(payload,menu){
  if(!keys(payload,'version,themes,rows')||payload.version!==1||!Array.isArray(payload.rows))bad('invalid derived index');
  const {main,sub}=validateTaxonomy(payload.themes),free=freeRows(menu),source=new Map(free.map(row=>[row.key,row]));
  if(source.size!==free.length||payload.rows.length!==source.size)bad('incorrect free exercise roster');
  const byId=new Map(),byMain=new Map([...main.keys()].map(id=>[id,[]])),bySub=new Map([...sub.keys()].map(id=>[id,[]])),
    mainOnly=new Map([...main.keys()].map(id=>[id,[]])),byPackage=new Map(),cross=[];
  for(const row of payload.rows){
    const original=source.get(row?.id);
    if(!keys(row,'id,form,subIds,mainOnlyIds,crossCutting,reviewedTitle')||!original||byId.has(row.id)||
      row.form==='all'||!practiceFormLabels.has(row.form)||!uniqueIds(row.subIds)||!uniqueIds(row.mainOnlyIds)||
      row.subIds.some(id=>!sub.has(id))||row.mainOnlyIds.some(id=>!main.has(id))||
      typeof row.crossCutting!=='boolean'||(row.reviewedTitle!==null&&!pair(row.reviewedTitle))||
      Number(row.subIds.length>0)+Number(row.mainOnlyIds.length>0)+Number(row.crossCutting)!==1)
      bad('invalid free exercise metadata: '+row?.id);
    const title=row.form==='words'?courseModuleEntryLabel(original):row.reviewedTitle??courseModuleEntryLabel(original);
    const paths=row.subIds.map(id=>[main.get(sub.get(id).mainId).title,sub.get(id).title])
      .concat(row.mainOnlyIds.map(id=>[main.get(id).title,additionalThemeTitle]))
      .concat(row.crossCutting?[[crossCuttingTitle]]:[]);
    const pathTerms=paths.flat(2);
    const titleSearch=searchForms(searchLiteral([...title,original.title,original.titleZh,...(original.word??[])].join(' ')));
    const contextSearch=searchForms(searchLiteral([original.set.title,original.set.zh,...pathTerms,
      ...practiceFormLabels.get(row.form),row.id].join(' ')));
    const item={id:row.id,set:original.set,href:original.href,form:row.form,title,paths,titleSearch,contextSearch,index:original.index};
    byId.set(row.id,item);
    for(const id of row.subIds)bySub.get(id).push(item);
    for(const id of row.mainOnlyIds)mainOnly.get(id).push(item);
    for(const id of new Set([...row.subIds.map(id=>sub.get(id).mainId),...row.mainOnlyIds]))byMain.get(id).push(item);
    if(row.crossCutting)cross.push(item);
    if(!byPackage.has(item.set.id))byPackage.set(item.set.id,{set:item.set,rows:[]});
    byPackage.get(item.set.id).rows.push(item);
  }
  const rows=[...byId.values()];markPracticeTitleCollisions(rows);
  return {themes:payload.themes,rows,byId,byMain,bySub,mainOnly,byPackage,cross};
}
const contains=(a,b)=>searchFormsMatch(a,b,(text,term)=>text.includes(term));
export function filterPracticeRows(catalog,{query='',form='all'}={}){
  const terms=searchQueryTerms(query);
  return catalog.rows.filter(row=>form==='all'||row.form===form).map((row,order)=>{
    let score=0;
    for(const q of terms){
      if(contains(row.titleSearch,q))score+=3;
      else if(contains(row.contextSearch,q))score++;
      else return null;
    }
    return {row,order,score};
  }).filter(Boolean).sort((a,b)=>b.score-a.score||a.order-b.order).map(r=>r.row);
}
export function matchingPracticeRows(rows,selected){
  return rows.filter(row=>selected.has(row.id));
}

// If only the new compact index fails, retain every ordinary direct exercise
// from the already validated course menu without guessing any form or theme.
export function resolvePracticeFallback(menu){
  const rows=freeRows(menu).map(row=>({id:row.key,set:row.set,href:row.href,form:null,
    title:courseModuleEntryLabel(row),paths:[],index:row.index,
    titleSearch:searchForms(searchLiteral([row.title,row.titleZh,...(row.word??[])].join(' '))),
    contextSearch:searchForms(searchLiteral([row.set.title,row.set.zh,row.key].join(' ')))}));
  const byPackage=new Map();
  for(const item of rows){
    if(!byPackage.has(item.set.id))byPackage.set(item.set.id,{set:item.set,rows:[]});
    byPackage.get(item.set.id).rows.push(item);
  }
  markPracticeTitleCollisions(rows);
  return {degraded:true,rows,byPackage,themes:[],cross:[]};
}
