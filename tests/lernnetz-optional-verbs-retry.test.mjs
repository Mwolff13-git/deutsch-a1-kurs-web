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
 focus(){}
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
test('course zoom and its own retry remain usable while the optional verb index hangs or is offline',async t=>{
 const {document:oldDocument,fetch:oldFetch,location:oldLocation}=globalThis;
 t.after(()=>{globalThis.document=oldDocument;globalThis.fetch=oldFetch;globalThis.location=oldLocation;});
 const reloads=[];
 globalThis.location={href:'https://example.invalid/faehigkeiten-baum.html?ansicht=karte#lernnetz',replace:url=>reloads.push(new URL(url))};
 const shell=new Element('section'),zoomReadout=add(shell,'output'),graph=add(shell,'svg'),base=add(graph,'g');
 const host=add(shell,'div'),notes=add(shell,'aside'),toggle=add(shell,'button');
 add(host,'div','','zoom-course-crumbs');add(host,'h3');add(host,'div','','zoom-course-canvas');add(host,'p','','zoom-course-status');
 globalThis.document={
   querySelector:key=>key==='#zoom-courses'?toggle:notes,
   createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag),
   createTextNode:text=>text,elementFromPoint:()=>null
 };
 let firstFailure,verbCalls=0,verbOnline=false,setsOnline=false,setCalls=0;
 globalThis.fetch=async url=>{
   const path=url.pathname;
   if(path.endsWith('/verben/catalog-index.json')){
     verbCalls++;
     if(verbCalls===1)await new Promise((_,reject)=>{firstFailure=()=>reject(Error('offline'));});
     if(!verbOnline)throw Error('offline');
   }
   if(path.endsWith('/sets/finder-24.json')){
     setCalls++;
     if(!setsOnline)throw Error('course set offline');
   }
   const rel=path.slice(path.indexOf(path.includes('/verben/')?'/verben/':'/inhalte/')+1);
   return new Response(await readFile(new URL('../'+rel,import.meta.url)),{headers:{'Content-Type':'application/json'}});
 };
 const zoom=mountCourseZoom({network:createNetwork(),host,graph,base,zoomReadout,skillName:n=>n.title,bilingual,add,onExit:()=>{}});
 const root=()=>graph.querySelector('[data-map-course-node]')?.dataset.mapCourseNode;
 const retry=()=>shell.querySelector('.course-data-retry');
 zoom.open('grundlagen',null,{focus:false});
 await eventually(()=>root()==='grundlagen'&&firstFailure,'ordinary branch visible while optional fetch is still pending');
 firstFailure();
 await eventually(()=>!retry().hidden,'separate verb retry offered after the offline error');
 const child=graph.querySelectorAll('[data-map-course-child]').find(node=>node.dataset.mapCourseChild);
 const branch=child.dataset.mapCourseChild;
 zoom.zoomAt({x:40,y:40,hit:child});
 await eventually(()=>root()===branch,'plus/pinch still enters the ordinary child');
 assert.equal(verbCalls,1,'normal course zoom does not retry a failed optional request');
 assert.match(retry().textContent,/Verben erneut laden/u);
 assert.doesNotMatch(retry().textContent,/Seite neu laden/u);

 zoom.reveal(['zug','notices-1','finder-24'],JSON.stringify(['finder-24','a1-alltag-o02']));
 await eventually(()=>/Inhalte konnten nicht geladen werden/u.test(zoomReadout.textContent),'mandatory set gets its own retry message');
 assert.equal(retry().hidden,false);
 assert.match(retry().textContent,/Inhalte erneut laden/u);
 assert.match(retry().textContent,/Seite neu laden/u);
 assert.equal(setCalls,1);
 assert.equal(reloads.length,0,'nothing reloads automatically');
 retry().querySelectorAll('button').find(button=>button.textContent.startsWith('Seite neu laden')).click();
 assert.equal(reloads.length,1);
 assert.equal(reloads[0].searchParams.get('ansicht'),'karte');
 assert.ok(reloads[0].searchParams.has('lernnetz-neu'));
 assert.equal(reloads[0].hash,'#lernnetz');
 setsOnline=true;
 zoom.zoomAt();
 await eventually(()=>root()==='finder-24','plus retries the mandatory layer at the same path');
 assert.equal(setCalls,2);
 assert.equal(verbCalls,1);

 zoom.reveal(['grundlagen','verbs']);
 await eventually(()=>verbCalls===2&&!retry().hidden&&zoomReadout.textContent.startsWith('Verben'),'verb-only branch is blocked, not silently replaced by its parent');
 assert.equal(root(),undefined);
 verbOnline=true;
 retry().querySelector('button').click();
 await eventually(()=>root()==='verbs'&&retry().hidden,'explicit retry restores the exact verb branch');
 assert.equal(verbCalls,3);
});
