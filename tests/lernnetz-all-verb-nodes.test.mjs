import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const fallback=await fs.access(new URL('../dist/',import.meta.url)).then(()=>new URL('../dist/',import.meta.url),()=>new URL('../',import.meta.url));
const root=process.env.SITE_DIST?pathToFileURL(resolve(process.env.SITE_DIST)+'/'):fallback;
const load=async path=>JSON.parse(await fs.readFile(new URL(path,root),'utf8'));
const mod=async name=>import(new URL('modules/study/'+name+'.js',root));
const {createNetwork}=await mod('skill-network-model');
const {createCourseZoom,zoomPath}=await mod('skill-network-course-zoom-model');
const {attachVerbBranches}=await mod('skill-network-verb-tree');
const {parseVerbIndex}=await mod("skill-network-verb-module");
const course=await load('inhalte/lernen/katalog.json');
const index=await load('verben/catalog-index.json');
const {resolveCourseEntry}=await import(new URL('verben/modules/course-entry.js',root));
const knownVerbIds=new Map(index.verbs.map(v=>[v.id,v]));
const origin='https://pilot.example.org/course/';

function* walk(node,ancestors=[]){
 const path=[...ancestors,node.id];
 yield {node,path};
 for(const child of node.children??[])yield* walk(child,path);
}
function fresh(){
 const tree=createCourseZoom(course.sets,createNetwork());
 const lessons=lessonInventory(tree);
 const paths=attachVerbBranches(tree,parseVerbIndex(index));
 return {tree,paths,lessons};
}
function lessonInventory(tree){
 return [...walk(tree)].filter(({node})=>node.set&&['page','collection'].includes(node.type)).map(({node,path})=>({
   path,type:node.type,title:node.title,count:node.count,set:node.set.id,file:node.set.file,range:node.range
 }));
}

test('all 152 verbs are real, unique graph leaves with exact zoom paths and in-course URLs',()=>{
 const {tree,paths}=fresh();
 assert.ok(paths instanceof Map);
 assert.equal(paths.size,152);
 const leaves=[...walk(tree)].filter(({node})=>node.type==='verb');
 assert.equal(leaves.length,152);
 assert.equal(new Set(leaves.map(({node})=>node.id)).size,152);
 for(const verb of index.verbs){
   const id='verb:'+verb.id, path=paths.get(id);
   assert.ok(Array.isArray(path),id+' has no exact path');
   assert.ok(path.length===3||path.length===4,JSON.stringify(path));
   assert.equal(path[1],'verbs');
   assert.equal(path[2],'topic-'+verb.group);
   if(path[3])assert.match(path[3],/^page-[1-9]\d*$/);
   const actual=zoomPath(tree,path);
   assert.deepEqual(actual.slice(1).map(n=>n.id),path,id+' partial zoom');
   const matching=actual.at(-1).children.filter(n=>n.id===id);
   assert.equal(matching.length,1,id+' not shown at exact destination');
   const [leaf]=matching;
   assert.equal(leaf.type,'verb');
   assert.deepEqual(leaf.title,[verb.de,verb.zh]);
   assert.match(leaf.href,/^\.\/verben\/\?verb=/);
   const url=new URL(leaf.href,origin);
   assert.equal(url.origin,new URL(origin).origin);
   assert.equal(url.pathname,'/course/verben/');
   assert.deepEqual([...url.searchParams],[['verb',verb.id]]);
   assert.deepEqual(resolveCourseEntry(url.search,knownVerbIds,new Map()),{type:'verb',id:verb.id});
 }
});

test('13 canonical topics are organized under five existing hubs and open at most six verbs per page',()=>{
 const {tree}=fresh();
 const hubs=tree.children.filter(node=>node.children.some(x=>x.id==='verbs'));
 assert.equal(hubs.length,5);
 const expectedTopics=new Set(index.groups.map(g=>'topic-'+g.id));
 assert.equal(expectedTopics.size,13);
 for(const hub of hubs){
   assert.equal(hub.type,'group');
   const branches=hub.children.filter(x=>x.id==='verbs');
   assert.equal(branches.length,1);
   for(const topic of branches[0].children){
     assert.ok(expectedTopics.delete(topic.id),topic.id+' duplicated or noncanonical');
     const pages=topic.children.some(x=>x.type==='verb')?[topic]:topic.children;
     assert.ok(pages.length);
     for(const page of pages){
       assert.ok(page.children.length>0&&page.children.length<=6,topic.id+' exceeds six leaves');
       assert.ok(page.children.every(x=>x.type==='verb'),topic.id+' contains a non-verb leaf');
     }
   }
 }
 assert.equal(expectedTopics.size,0);
});

test('attaching verb nodes does not change any existing lesson collection or lesson page',()=>{
 const {tree,lessons}=fresh();
 assert.ok(lessons.length>235);
 assert.deepEqual(lessonInventory(tree),lessons);
});
