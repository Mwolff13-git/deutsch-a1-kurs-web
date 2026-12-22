import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {anchoredRoot,fanPositions,mountInMap} from '../modules/study/skill-network-course-detail-map.js';
import {nearestVisibleChild} from '../modules/study/skill-network-course-zoom.js';
import {courseCatalogMatch} from '../modules/study/skill-network-catalog.js';
import {entryChineseTitle} from '../modules/study/skill-network-course-zoom-model.js';
import {createNetwork} from '../modules/study/skill-network-model.js';
import {indexSkills,searchSkills,searchGroupPage} from '../modules/study/skill-network-search.js';
import {findCapabilities} from '../modules/study/skill-network-capabilities-ui.js';
import {findTopics} from '../modules/study/learning-topic-navigation.js';
import {parseVerbIndex,findVerbEntries} from '../modules/study/skill-network-verb-module.js';
const json=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url),'utf8'));

test('R3 #7: every skill, verb, capability and topic match is reachable after its first page',async()=>{
 const source=await indexSkills(createNetwork().nodes,id=>json('inhalte/lernen/sets/'+id+'.json'));
 const skills=searchSkills('Zeit',source).map(hit=>hit.node);
 assert.equal(skills.length,19);
 const verbs=findVerbEntries(parseVerbIndex(await json('verben/catalog-index.json')),'en',Infinity);
 const caps=findCapabilities('e',Infinity);
 const topics=findTopics(await json('inhalte/lernen/lernnetz-suche.json'),'e',Infinity);
 for(const [matches,size] of [[{items:skills,count:19},6],[verbs,5],[caps,6],[topics,6]]){
   const first=searchGroupPage(matches.items,size);
   assert.equal(first.items.length,size);
   assert.equal(first.count,matches.count);
   assert.ok(first.last>=1);
   const pages=Array.from({length:first.last+1},(_,page)=>searchGroupPage(matches.items,size,page));
   assert.deepEqual(pages.flatMap(p=>p.items),matches.items);
   assert.equal(pages.at(-1).end,matches.count);
   assert.ok(pages.every((p,i)=>p.current===i&&p.start===i*size));
   assert.deepEqual(searchGroupPage(matches.items,size,999),pages.at(-1));
 }
});

test('R3 #11/12: real region title matches both spellings; missing Chinese prompt uses authored Chinese title',async()=>{
 const catalogue=await json('inhalte/lernen/katalog.json');
 const furniture=catalogue.sets.find(s=>s.id==='finder-20');
 assert.ok(furniture);
 for(const q of ['Möbel','moebel','Umzug moebel'])assert.ok(courseCatalogMatch(furniture,q),q);
 const entry=(await json('inhalte/lernen/sets/finder-24.json')).entries.find(e=>e.id==='a1-alltag-o02');
 assert.equal(entryChineseTitle(entry,'第 1 项'),'站台变更广播');
});

test('R3 #13: an anchored right-edge label keeps its exact dot, with usable width to its left',()=>{
 for(const width of [320,390]){
   const normal=fanPositions(width,336,8).root;
   const anchor={x:width-32,y:162};
   const root=anchoredRoot(normal,anchor,width);
   assert.deepEqual({x:root.x,y:root.y},anchor);
   assert.equal(root.labelLeft,true);
   assert.ok(root.w>=width*.7);
   const left=anchoredRoot(normal,{x:28,y:162},width);
   assert.equal(left.labelLeft,false);
   assert.ok(left.w>=width*.7);
 }
});

test('R3 #14: blank pinch will not select a distant or offscreen child',()=>{
 const viewport={left:0,top:0,right:320,bottom:390};
 const children=[{child:'offscreen',x:170,y:395},{child:'visible',x:175,y:350}];
 assert.equal(nearestVisibleChild(children,{x:170,y:389},viewport,{radius:24}),null);
 assert.equal(nearestVisibleChild(children,{x:175,y:362},viewport,{radius:24}),'visible');
 assert.equal(nearestVisibleChild(children,{x:175,y:100},viewport),'visible','explicit zoom control can use a visible child');
});

class Element {
 constructor(tag,parent){this.tag=tag;this.parentElement=parent;this.children=[];this.attrs={};this.dataset={};this.classList={toggle(){},add(){}}}
 setAttribute(k,v){this.attrs[k]=String(v);if(k==='data-map-course-node')this.dataset.mapCourseNode=String(v)}
 getAttribute(k){return this.attrs[k]??null}
 removeAttribute(k){delete this.attrs[k]}
 append(n){n.parentElement=this;this.children.push(n)}
 replaceChildren(){for(const n of this.children)n.parentElement=null;this.children=[]}
 contains(n){return n===this||this.children.some(child=>child.contains(n))}
 matches(s){return s.split(',').some(p=>p==='[tabindex]'?this.getAttribute('tabindex')!==null:
   p==='a[href]'?this.tag==='a'&&this.getAttribute('href')!==null:
   p==='[data-map-course-node]'?Boolean(this.dataset.mapCourseNode):p===this.tag)}
 closest(s){return this.matches(s)?this:this.parentElement?.closest(s)}
 querySelectorAll(s){return this.children.flatMap(n=>[...(n.matches(s)?[n]:[]),...n.querySelectorAll(s)])}
 querySelector(s){return this.querySelectorAll(s)[0]??null}
 addEventListener(){}
 getContext(){return null}
 getScreenCTM(){return {a:1,d:1,e:0,f:0}}
 getBoundingClientRect(){return {left:0,top:0,width:320,height:360}}
 focus(){document.activeElement=this}
}
test('R3 #8/9: mounted detail SVG removes base tab stops and reapplies the focused detail node after resize',t=>{
 const {document:priorDocument,ResizeObserver:priorObserver}=globalThis;
 t.after(()=>Object.assign(globalThis,{document:priorDocument,ResizeObserver:priorObserver}));
 let resize;
 globalThis.ResizeObserver=class{constructor(cb){resize=cb}observe(){}};
 globalThis.document={createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag)};
 const graph=new Element('svg'),base=new Element('g');graph.append(base);
 const add=(tag,attrs)=>{
   const n=new Element(tag);base.append(n);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;
 };
 const native=add('a',{href:'/verben/?verb=sein'}),verb=add('a',{href:'/verben/?verb=kaufen',tabindex:0}),node=add('g',{tabindex:-1});
 const map=mountInMap(graph,base,{});
 map.activeState(true);
 assert.equal(base.getAttribute('aria-hidden'),'true');
 for(const n of [native,verb,node])assert.equal(n.getAttribute('tabindex'),'-1');
 map.show({id:'root',title:['Lernnetz','学习网络']},[{id:'child',title:['Zeit','时间']}],{path:'foo'});
 const child=()=>graph.querySelectorAll('[data-map-course-node]').find(n=>n.dataset.mapCourseNode==='child');
 const original=child();original.focus();resize();
 assert.notStrictEqual(child(),original);
 assert.strictEqual(document.activeElement,child());
 map.activeState(false);
 assert.equal(base.getAttribute('aria-hidden'),'false');
 assert.equal(native.getAttribute('tabindex'),null);
 assert.equal(verb.getAttribute('tabindex'),'0');
 assert.equal(node.getAttribute('tabindex'),'-1');
});
