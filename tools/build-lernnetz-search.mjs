import fs from 'node:fs/promises';
const root=await fs.access(new URL('../dist/inhalte/lernen/',import.meta.url)).then(()=>new URL('../dist/',import.meta.url),()=>new URL('../',import.meta.url));
const {validateCatalogue,validateSet}=await import(new URL('modules/study/model.js',root));
const {createNetwork}=await import(new URL('modules/study/skill-network-model.js',root));
const {createCourseZoom,entriesInZoom}=await import(new URL('modules/study/skill-network-course-zoom-model.js',root));
const {canOpenNetworkTarget}=await import(new URL('modules/study/exam-network-policy.js',root));
const dir=new URL('inhalte/lernen/',root);
const read=async p=>JSON.parse(await fs.readFile(new URL(p,dir),'utf8'));
const sets=validateCatalogue(await read('katalog.json')).filter(set=>canOpenNetworkTarget(set));
const rows=[],hrefs=new Set();
for(const group of createCourseZoom(sets,createNetwork()).children)for(const bundle of group.children.filter(x=>x.type==='bundle')){
 for(const collection of bundle.children){
   const entries=validateSet(await read('sets/'+collection.set.file),collection.set);
   for(const page of collection.children.length?collection.children:[collection]){
     const path=[group.id,bundle.id,collection.id];
     if(page!==collection)path.push(page.id);
     for(const item of entriesInZoom(page,entries)){
       if(hrefs.has(item.href))throw Error('duplicate route '+item.href);
       hrefs.add(item.href);
       const source=entries[item.index-1];
       const title=[source.title||item.title[0],source.titleZh||source.zh||item.title[1]];
       const context=[...collection.title,source.prompt,source.zh||''];
       if(/gleiswechsel|换站台|更换站台|站台变更/i.test([...title,...context].join(' ')))context.push('Gleiswechsel 换站台 更换站台');
       rows.push({id:item.id,path,title,context});
     }
   }
 }
}
if(rows.length!==sets.reduce((sum,s)=>sum+s.count,0))throw Error('incomplete search index');
await fs.writeFile(new URL('lernnetz-suche.json',dir),JSON.stringify(rows)+'\n');
console.log(rows.length+' entries indexed');
