import fs from 'node:fs/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateCatalogue,validateSet} from '../modules/study/model.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {createCourseZoom,entriesInZoom,zoomPath,zoomBranch,tileLimit} from '../modules/study/skill-network-course-zoom-model.js';
import {mountCourseZoom} from '../modules/study/skill-network-course-zoom.js';
import {branchSegments} from '../modules/study/skill-network-course-branch.js';
test('branch lines run through a reserved gutter and end on the dots',()=>{
 const pts=[{x:37,y:100},{x:37,y:170},{x:225,y:110}];
 const lines=branchSegments({x:105,y:20,bottom:62},pts);
 assert.equal(lines.length,8);
 assert.deepEqual(lines[0],[105,20,105,66]);
 for(const {x,y} of pts)assert.ok(lines.some(l=>l.join(',')===[x-13,y,x,y].join(',')));
});
const read=async path=>JSON.parse(await fs.readFile(new URL('../inhalte/lernen/'+path,import.meta.url),'utf8'));
const sets=validateCatalogue(await read('katalog.json')), net=createNetwork(), tree=createCourseZoom(sets,net);
test('every collection and every exact course entry appears once on its primary branch',async()=>{
 const seen=new Set(),seenSets=new Set();
 for(const group of tree.children){
   let count=0;
   for(const pack of group.children.filter(x=>x.type==='bundle')){
     assert.ok(pack.children.length<=tileLimit);
     for(const item of pack.children){
       assert.ok(!seenSets.has(item.id),item.id);seenSets.add(item.id);
       const set=item.set, entries=validateSet(await read('sets/'+set.file),set);
       for(const page of item.children.length?item.children:[item]){
         const row=entriesInZoom(page,entries);
         assert.equal(row.length,page.count);assert.ok(row.length<=tileLimit);
         for(const x of row){
           const e=entries[x.index-1];
           assert.ok(!seen.has(x.id),x.id);seen.add(x.id);count++;
           assert.equal(x.href,'./#'+set.area+'/'+set.id+'/'+e.id);
           assert.equal(x.title[0],e.prompt);assert.ok(x.title[1]);
         }
       }
     }
   }
   assert.equal(count,group.count);
 }
 assert.deepEqual([seenSets.size,seen.size,tree.children.length,tree.count],[235,1785,7,1785]);
});
test('central zoom offers all branches, neighborhood zoom opens the visible branch, exam content remains reachable',()=>{
 const n=net.nodes.find(x=>x.id==='zug');
 assert.equal(zoomBranch(net,'a1-root',{x:0,y:0}),null);
 assert.equal(zoomBranch(net,'a1-root',n),'zug');
 assert.equal(zoomPath(tree,['allgemein','exam-1']).at(-1).children.length,7);
 assert.equal(zoomPath(tree,['allgemein','no-such-pack']).at(-1).id,'allgemein');
 const alias=tree.children.flatMap(g=>g.children.filter(p=>p.type==='alias').flatMap(p=>p.children));
 assert.ok(alias.length>0);for(const a of alias)assert.ok(sets.includes(a.set));
});

class Element{
 constructor(tag){this.tagName=tag;this.children=[];this.events={};this.dataset={};this.attrs={};this.hidden=false;this.classList={add:()=>{}};this.style={setProperty:()=>{}};this.textContent='';}
 querySelector(selector){return this.parts?.[selector];}
 querySelectorAll(s){return this.children.flatMap(c=>[...(c.dataset?.zoomChild&&s==='[data-zoom-child]'?[c]:[]),...(c.querySelectorAll?.(s)??[])]);}
 addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
 replaceChildren(...children){this.children=children;}
 get firstElementChild(){return this.children[0];}
 append(x){x.parentElement=this;this.children.push(x);}
 prepend(x){this.children.unshift(x);}
 focus(){globalThis.document.activeElement=this;}
 setAttribute(k,v){this.attrs[k]=v;}
 toggleAttribute(k,v){this[k]=v;}
 click(){for(const fn of this.events.click??[])fn({detail:0});}
 getBoundingClientRect(){return {top:0,left:0,width:200,height:40};}
}
test('mounted zoom panel opens exact content via package, collection and page, loads only the visible set, and closes back to the map',async t=>{
 const origFetch=globalThis.fetch, origDoc=globalThis.document, origStorage=globalThis.sessionStorage;
 t.after(()=>{globalThis.fetch=origFetch;globalThis.document=origDoc;if(origStorage===undefined)delete globalThis.sessionStorage;else globalThis.sessionStorage=origStorage;});
 const toggle=new Element('button');
 globalThis.document={querySelector:()=>toggle,createTextNode:text=>({text,tagName:'#text'}),createElementNS:(_,tag)=>new Element(tag)};
 const saved=new Map();globalThis.sessionStorage={setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k)??null};
 const requested=[];
 globalThis.fetch=async url=>{
   const filename=url.pathname.split('/inhalte/lernen/').at(-1);requested.push(filename);
   return {ok:true,json:()=>read(filename)};
 };
 const host=new Element('div'),graph=new Element('svg');
 host.parts=Object.fromEntries(['.zoom-course-crumbs','h3','.zoom-course-canvas','.zoom-course-status'].map(x=>[x,new Element(x)]));
 const canvas=host.parts['.zoom-course-canvas'];
 const add=(parent,tag,text,cls)=>{const e=new Element(tag);e.textContent=text??'';e.className=cls;parent.append(e);return e};
 const bilingual=(p,tag,labels)=>add(p,tag,labels.join(' · '));
 let exits=0;
 const ui=mountCourseZoom({network:net,host,graph,add,bilingual,onExit:()=>exits++});
 const settle=async fn=>{for(let i=0;i<80;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('stage did not load')};
 const tile=id=>canvas.querySelectorAll('[data-zoom-child]').find(el=>el.dataset.zoomChild===id);
 const entries=()=>canvas.children.find(el=>el.dataset.activeBranch)?.children.find(el=>el.className==='zoom-branch-children')?.children.map(li=>li.children[0])??[];
 const edges=()=>canvas.children.find(el=>el.dataset.activeBranch)?.children[0]?.children[0]?.attrs.d;
 ui.open();
 await settle(()=>tile('allgemein'));assert.equal(graph.hidden,true);assert.deepEqual(requested,['katalog.json']);
 tile('allgemein').click();await settle(()=>tile('exam-1'));
 tile('exam-1').click();await settle(()=>tile('pruefungstraining-gesamt'));
 tile('pruefungstraining-gesamt').click();
 await settle(()=>tile('page-1')||entries().some(e=>e.href));
 if(tile('page-1'))tile('page-1').click();
 await settle(()=>entries().some(e=>e.href));
 const exact=entries()[0], href=exact.href;
 assert.ok(edges()?.startsWith('M'));
 assert.equal(exact.dataset.parentNode,canvas.children[0].dataset.activeBranch);
 assert.equal(exact.children[0].className,'zoom-branch-dot');
 assert.ok(href.startsWith('./#ueben/pruefungstraining-gesamt/'),href);
 assert.equal(requested.length,2);
 ui.back();assert.equal(ui.isOpen(),true);
 ui.close();assert.equal(graph.hidden,false);assert.equal(exits,1);
});
