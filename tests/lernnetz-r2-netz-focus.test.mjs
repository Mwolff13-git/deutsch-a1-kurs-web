import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mountCourseZoom} from '../modules/study/skill-network-course-zoom.js';
import {createNetwork} from '../modules/study/skill-network-model.js';

class Element {
 constructor(tag,parent){
   this.tag=tag;this.parentElement=parent;this.children=[];this.attributes={};this.dataset={};
   this.listeners={};this.hidden=false;this.style={setProperty(){}};
   this.classList={add(){},toggle(){}};
 }
 set textContent(value){this.replaceChildren();this.text=value;}
 get textContent(){return (this.text??'')+this.children.map(n=>n?.textContent??n).join('');}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;this.text='';}
 setAttribute(key,value){
   this.attributes[key]=String(value);
   if(key.startsWith('data-'))this.dataset[key.slice(5).replace(/-(.)/g,(_,c)=>c.toUpperCase())]=String(value);
 }
 getAttribute(key){return this.attributes[key]??null;}
 toggleAttribute(key,on){if(on)this.setAttribute(key,'');else delete this.attributes[key];}
 addEventListener(key,fn){this.listeners[key]=fn;}
 click(){this.listeners.click?.({});}
 getContext(){return null;}
 getScreenCTM(){return {a:1,d:1,e:0,f:0};}
 getBoundingClientRect(){return {left:0,top:0,x:0,y:0,width:320,height:440,bottom:440};}
 matches(selector){
   return selector.startsWith('.')?this.className===selector.slice(1):
     selector.startsWith('[data-')?Object.hasOwn(this.dataset,selector.slice(6,-1).replace(/-(.)/g,(_,c)=>c.toUpperCase())):
     selector.startsWith('[')?this.getAttribute(selector.slice(1,-1))!==null:this.tag===selector;
 }
 querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
 querySelectorAll(selector){
   return this.children.filter(n=>n instanceof Element).flatMap(n=>[...(n.matches(selector)?[n]:[]),...n.querySelectorAll(selector)]);
 }
 closest(selector){return this.matches(selector)?this:this.parentElement?.closest(selector);}
 focus(){document.activeElement=this;}
 prepend(...nodes){this.children.unshift(...nodes);}
 get firstElementChild(){return this.children[0]??null;}
}
const add=(parent,tag,text,cls)=>{
 const el=new Element(tag,parent);el.textContent=text??'';el.className=cls;parent.append(el);return el;
};
const bilingual=(parent,tag,[de,zh])=>add(parent,tag,[de,zh].join(' · '));
const tick=()=>new Promise(resolve=>setTimeout(resolve,5));
async function eventually(check,context){
 for(let i=0;i<100;i++){const result=check();if(result)return result;await tick();}
 assert.fail(context);
}
test('late optional verb enrichment retains focus and list scroll',async t=>{
 const {document:oldDocument,fetch:oldFetch,location:oldLocation}=globalThis;
 t.after(()=>{globalThis.document=oldDocument;globalThis.fetch=oldFetch;globalThis.location=oldLocation;});
 let note,toggle;const releases=[];
 globalThis.document={querySelector:key=>key==='#zoom-courses'?toggle:note,
   createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag),createTextNode:text=>text};
 globalThis.location={href:'https://example.invalid/faehigkeiten-baum.html'};
 globalThis.fetch=async url=>{
   const path=url.pathname;
   if(path.endsWith('/verben/catalog-index.json'))await new Promise(resolve=>{releases.push(resolve);});
   const rel=path.slice(path.indexOf(path.includes('/verben/')?'/verben/':'/inhalte/')+1);
   return new Response(await readFile(new URL('../'+rel,import.meta.url)),{headers:{'Content-Type':'application/json'}});
 };
 function pane(group){
   const shell=new Element('section'),zoomReadout=add(shell,'output'),graph=add(shell,'svg'),base=add(graph,'g'),host=add(shell,'div');
   note=add(shell,'aside');toggle=add(shell,'button');
   add(host,'div','','zoom-course-crumbs');add(host,'h3');
   const canvas=add(host,'div','','zoom-course-canvas');add(host,'p','','zoom-course-status');
   const zoom=mountCourseZoom({network:createNetwork(),host,graph,base,zoomReadout,skillName:n=>n.title,bilingual,add,onExit:()=>{}});
   zoom.open(group,null,{view:'list',focus:false});return canvas;
 }
 const active=pane('organisation'),other=pane('unterwegs'),nodes=canvas=>canvas.querySelectorAll('[data-zoom-child]');
 await eventually(()=>releases.length&&nodes(active).length&&nodes(other).length,'ordinary content while catalogue is pending');
 const ordinary=nodes(active)[0];ordinary.focus();active.scrollTop=110;other.scrollTop=73;
 releases.forEach(release=>release());
 await eventually(()=>[active,other].every(c=>nodes(c).some(n=>n.dataset.zoomChild==='verbs')),'both branches get optional verbs');
 assert.equal(document.activeElement.dataset.zoomChild,ordinary.dataset.zoomChild);
 assert.ok(nodes(active).includes(document.activeElement));assert.equal(active.scrollTop,110);assert.equal(other.scrollTop,73);
});
