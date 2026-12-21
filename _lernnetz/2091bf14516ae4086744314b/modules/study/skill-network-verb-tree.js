// The verb catalogue has one canonical location per verb. Course-context
// recommendations may additionally link to that same card.
export const verbHubByTopic=Object.freeze({
 'basis-kontakt':'grundlagen','basis-alltag':'menschen','basis-bedarf':'einkaufen',
 'basis-lernen':'grundlagen','restaurant-einkauf':'einkaufen','kontakte-termine':'organisation',
 verkehr:'unterwegs',verstaendigung:'grundlagen',tagesablauf:'menschen',
 'ausbau-wege':'unterwegs','ausbau-lernen':'organisation','ausbau-alltag':'menschen',
 'ausbau-dienste':'organisation',
});
export const verbsPerPage=6;
const groupRoot='verbs';
const branch=(type,id,title,count,children)=>({type,id,title,count,children});
const topicId=id=>'topic-'+id;

export function attachVerbBranches(tree,verbIndex){
 const paths=new Map();
 if(!verbIndex)return paths;
 const hubs=new Map(tree.children.map(hub=>[hub.id,hub]));
 const themes=new Map();
 const topics=verbIndex.groups??[];
 const byTopic=new Map(topics.map(group=>[group.id,[]]));
 const miscellaneous=[];
 for(const item of verbIndex.items){
   if(item.kind!=='verb')continue;
   (byTopic.get(item.group)??miscellaneous).push(item);
 }
 const allTopics=[...topics,{id:'weitere',de:'Weitere Verben',zh:'其他动词'}];
 byTopic.set('weitere',miscellaneous);
 for(const topic of allTopics){
   const cards=[...(byTopic.get(topic.id)??[])].sort((a,b)=>a.title[0].localeCompare(b.title[0],'de'));
   if(!cards.length)continue;
   const hubId=hubs.has(verbHubByTopic[topic.id])?verbHubByTopic[topic.id]:
     hubs.has('allgemein')?'allgemein':tree.children[0]?.id;
   if(!hubId)throw Error('No course hub for verb catalogue');
   const path=[hubId,groupRoot,topicId(topic.id)];
   const leaves=cards.map(item=>({...item,type:'verb'}));
   const chunks=[];
   for(let i=0;i<leaves.length;i+=verbsPerPage)chunks.push(leaves.slice(i,i+verbsPerPage));
   const children=chunks.length===1?leaves:chunks.map((chunk,i)=>{
     const page='page-'+(i+1), range=(i*verbsPerPage+1)+'–'+(i*verbsPerPage+chunk.length);
     for(const item of chunk)paths.set(item.id,[...path,page]);
     return branch('verbPage',page,['Verben '+range,'动词 '+range],chunk.length,chunk);
   });
   if(chunks.length===1)for(const item of leaves)paths.set(item.id,path.slice());
   const title=[topic.de,topic.zh];
   const list=themes.get(hubId)??[];
   list.push(branch('verbTopic',topicId(topic.id),title,cards.length,children));
   themes.set(hubId,list);
 }
 for(const [hubId,children] of themes){
   const hub=hubs.get(hubId);
   hub.children=hub.children.filter(child=>child.id!==groupRoot);
   hub.children.unshift(branch('verbRoot',groupRoot,['Verben','动词'],children.reduce((a,x)=>a+x.count,0),children));
 }
 return paths;
}

export function verbBranches(tree){
 return (tree?.children??[]).flatMap(hub=>{
   const node=hub.children.find(child=>child.id===groupRoot);
   return node?[{title:hub.title,count:node.count,path:[hub.id,groupRoot]}]:[];
 });
}
