import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,access,readdir} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const root=await access(new URL('../verben/',import.meta.url)).then(()=>new URL('../',import.meta.url),()=>new URL('../',import.meta.url));
const {verbRecommendations,parseVerbIndex,verbNodes,findVerbEntries}=await import(new URL('modules/study/skill-network-verb-module.js',root));
const {resolveCourseEntry}=await import(new URL('verben/modules/course-entry.js',root));
const {grammarTopics}=await import(new URL('verben/modules/v20-grammar-registry.js',root));
const {createNetwork}=await import(new URL('modules/study/skill-network-model.js',root));
const read=path=>readFile(new URL(path,root),'utf8');
const raw=JSON.parse(await read('verben/catalog-index.json'));
const idx=parseVerbIndex(raw);
const verbs=new Map(raw.verbs.map(x=>[x.id,x])), grammar=new Map(raw.grammar.map(x=>[x.id,x]));
test('every pinned verb and grammar lesson has an exact same-origin course route',()=>{
 assert.equal(verbs.size,152);assert.equal(grammar.size,14);
 assert.deepEqual([...grammar.keys()].sort(),grammarTopics.map(t=>t.id).sort());assert.equal(verbs.get('sein').expressions.length,5);
 const site='https://example.test/test/faehigkeiten-baum.html?v=29';
 for(const item of idx.items){
   const url=new URL(item.href,site);
   assert.equal(url.origin,new URL(site).origin);assert.equal(url.pathname,'/test/verben/');
   const resolved=resolveCourseEntry(url.search,verbs,grammar);
   assert.equal(item.id,item.kind+':'+resolved.id);
 }
 assert.equal(resolveCourseEntry('?verb=wrong&grammatik=ort-zeit',verbs,grammar),null);
 assert.equal(resolveCourseEntry('?verb=%C3%BCberraschung',verbs,grammar),null);
});
test('every curriculum connection points to an actual skill and existing practice',()=>{
 const nodes=new Set(createNetwork().nodes.map(n=>n.id));
 assert.ok(Object.keys(verbRecommendations).length>20);
 for(const [key,values] of Object.entries(verbRecommendations)){
   assert.ok(nodes.has(key),key);
   const targets=verbNodes(idx,key);
   assert.equal(targets.length,values.length,key);
   assert.equal(new Set(targets.map(x=>x.id)).size,targets.length,key);
 }
 assert.deepEqual(verbNodes(idx,'unterwegs-schreiben-bahnhof').map(x=>x.id),['verb:abfahren','verb:einsteigen']);
});
test('German, Chinese, ASCII spelling and expressions find the matching card and grammar',()=>{
 for(const [q,id] of [['abfahren','verb:abfahren'],['可以','verb:dürfen'],['koennen','verb:können'],['weg sein','verb:sein'],['语法',''],['方向','grammar:ort-zeit']]){
   const found=findVerbEntries(idx,q);
   if(id)assert.ok(found.items.some(x=>x.id===id),q+' '+found.items.map(x=>x.id));
 }
 assert.deepEqual(findVerbEntries(idx,'不存在的词').items,[]);
});
test('all 792 audio files used by the verb module are included as local assets',async()=>{
 const window={};runInNewContext(await read('verben/audio-manifest.js'),{window});
 const values=Object.values(window.A1_VERBEN_GOOGLE_AUDIO);
 const files=new Set(values);assert.equal(values.length,795);assert.equal(files.size,792);
 const shipped=new Set(await readdir(new URL('verben/audio/',root)));
 for(const p of files){assert.match(p,/^audio\/[a-f0-9]{24}\.(?:ogg|mp3|wav)$/);assert.ok(shipped.has(p.slice(6)),p);}
});
