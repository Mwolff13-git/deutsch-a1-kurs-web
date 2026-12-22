import {catalogGroups,collectCourseGroups,directEntryHref,entryKey} from './skill-network-catalog-model.js?v=netz14';

const families={
 times:['Uhrzeit','时间表达'], notices:['Zug und Durchsagen','列车与广播'], appointments:['Termine','预约与日程'],
 path:['Lernweg','学习路径'], course:['A1-Lektionen','A1 课程'], practice:['Übungsmodule','专项练习'],
 words:['Wortschatz','词汇'], exam:['Prüfungstraining','备考'], extra:['Vertiefung','拓展练习'],
};
const family=({id,title})=>{
 if(!/^(?:pruefung|modell|prüfung|exam|model)/.test(id)){
   if(/uhrzeit|viertelstunde|volle stunden/i.test(title))return 'times';
   if(/durchsage|zugfahrt|gleiswechsel|bahnsteig/i.test(title))return 'notices';
   if(/termin/i.test(title))return 'appointments';
 }
 return id.startsWith('lernweg-')?'path':
 /^a1-m\d/.test(id)?'course':id.startsWith('module-')?'practice':
 id.startsWith('themenwortschatz-')?'words':
 /^(?:pruefung|modell|prüfung|exam|model)/.test(id)?'exam':'extra';
};
export const tileLimit=8;
const parts=(items,n)=>Array.from({length:Math.ceil(items.length/n)},(_,i)=>items.slice(i*n,(i+1)*n));
const numbered=([de,zh],i,total)=>total>1?[de+' '+(i+1),zh+' '+(i+1)]:[de,zh];
const total=sets=>sets.reduce((a,s)=>a+s.count,0);
const node=(type,id,title,count,children=[],set=null,range=null)=>({type,id,title,count,children,set,range});
const collection=set=>{
 const label=[set.title,set.zh||'课程主题'];
 const pages=set.count>tileLimit?Array.from({length:Math.ceil(set.count/tileLimit)},(_,i)=>{
   const start=i*tileLimit,end=Math.min(start+tileLimit,set.count), printed=(start+1)+'–'+end;
   return node('page','page-'+(i+1),['Einträge '+printed,'条目 '+printed],end-start,[],set,[start,end]);
 }):[];
 return node('collection',set.id,label,set.count,pages,set,pages.length?null:[0,set.count]);
};
export function createCourseZoom(sets,network){
 const {buckets,references}=collectCourseGroups(sets,network);
 const root=node('root','course-zoom',['Kursinhalte im Lernnetz','学习网络中的课程内容'],total(sets));
 for(const [id,title] of Object.entries(catalogGroups)){
   const own=buckets.get(id), ownIds=new Set(own.map(s=>s.id));
   const aliases=sets.filter(s=>!ownIds.has(s.id)&&references.get(s.id)?.has(id));
   const group=node('group',id,title,total(own));
   for(const [kind,labels] of Object.entries(families)){
     const chunks=parts(own.filter(s=>family(s)===kind),tileLimit);
     group.children.push(...chunks.map((chunk,i)=>node('bundle',kind+'-'+(i+1),numbered(labels,i,chunks.length),total(chunk),chunk.map(collection))));
   }
   const other=parts(aliases,tileLimit);
   group.children.push(...other.map((chunk,i)=>node('alias','alias-'+(i+1),numbered(['Auch hier verknüpft','此分支的关联内容'],i,other.length),total(chunk),chunk.map(collection))));
   if(group.children.length)root.children.push(group);
 }
 return root;
}
export function zoomPath(tree,ids){
 const path=[tree];
 if(!Array.isArray(ids))return path;
 for(const id of ids.slice(0,4)){
   const next=path.at(-1).children.find(n=>n.id===id);
   if(!next)break;
   path.push(next);
 }
 return path;
}
// Authored Chinese content labels take precedence over generic topic/position labels.
export const entryChineseTitle=(entry,fallback='')=>entry.zh?.trim()||entry.titleZh?.trim()||fallback;
export function entriesInZoom(node,entries){
 if(!node.set||!node.range||entries.length!==node.set.count)throw Error('Invalid course ranges');
 return entries.slice(...node.range).map((e,i)=>({
   id:entryKey(node.set.id,e.id),type:'entry',index:node.range[0]+i+1,
   href:directEntryHref(node.set,e),title:[e.prompt,entryChineseTitle(e,'第 '+(node.range[0]+i+1)+' 项')]
 }));
}
export function zoomBranch(network,picked,view){
 const node=network.nodes.find(n=>n.id===picked);
 if(node?.group&&node.position)return node.group;
 if(Math.hypot(view.x,view.y)<100)return null;
 const nearest=network.nodes.filter(n=>n.group).reduce((best,n)=>{
   const d=Math.hypot(n.x-view.x,n.y-view.y);
   return d<best.d?{d,group:n.group}:best;
 },{d:125,group:null});
 return nearest.group;
}

