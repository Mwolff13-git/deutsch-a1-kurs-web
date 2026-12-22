import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createLearningProgress} from '../modules/study/learning-progress-v2.js';
import {importOutcomeCopy,renderCourseSettings} from '../modules/study/course-settings.js';
const settled=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{
 let resolve;const promise=new Promise(yes=>{resolve=yes;});return {promise,resolve};
};
function dom(t,backup,resetCourse){
 const original={document:globalThis.document,location:globalThis.location};
 const element=tag=>({tag,isConnected:true,children:[],attrs:{},listeners:{},clicks:0,
   append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;},
   setAttribute(name,value){this.attrs[name]=value;},removeAttribute(name){delete this.attrs[name];},
   addEventListener(name,cb){this.listeners[name]=cb;},click(){this.clicks++;this.listeners.click?.();},focus(){this.focused=true;},
 });
 globalThis.location={hash:'#einstellungen'};globalThis.document={createElement:element};
 t.after(()=>{for(const [key,value] of Object.entries(original)){if(value===undefined)delete globalThis[key];else globalThis[key]=value;}});
 const page=element('main');renderCourseSettings(page,{backup,resetCourse});
 const panel=page.children[0].children[2],controls=panel.children.find(el=>el.className==='controls');
 const [save,choose,input]=controls.children;
 const status=panel.children.find(el=>el.attrs.role==='status'),preview=panel.children.find(el=>el.tag==='section');
 const select=text=>{input.files=[{size:1,text}];input.listeners.change();};
 const reset=panel.children.filter(el=>el.className==='controls')[1].children[0];
 return {controls,save,choose,input,status,preview,select,reset};
}
const statusText=el=>el.children.flatMap(x=>[x.textContent,...x.children.map(n=>n.textContent)]).join(' ');
test('actual import counts distinguish zero from absent and course from verbs',()=>{
 assert.match(importOutcomeCopy({course:0,verbs:3})[0][0],/0 Übungseinträge/);
 assert.match(importOutcomeCopy({course:1,verbs:0})[1][0],/übernommen.*0 gelernte/);
 assert.ok(importOutcomeCopy({course:null,verbs:null}).every(([de])=>de.includes('unverändert')));
});
test('import visibly waits through file read, preview, and one confirmed apply',async t=>{
 const file=deferred(),parse=deferred(),apply=deferred();let reads=0,applies=0,exports=0;
 const ui=dom(t,{previewImport:()=>parse.promise,exportBackup:()=>{exports++;}});
 ui.choose.click();ui.select(()=>{reads++;return file.promise;});
 assert.equal(ui.controls.attrs['aria-busy'],'true');assert.match(statusText(ui.status),/Datei wird gelesen.*正在读取/);
 ui.choose.click();ui.save.click();ui.input.listeners.change();assert.deepEqual([ui.input.clicks,reads,exports],[1,1,0]);
 file.resolve('{}');await settled();assert.equal(ui.choose.attrs['aria-disabled'],'true');
 parse.resolve({ok:true,course:8,verbs:2,apply:guard=>{assert.equal(guard(),true);applies++;return apply.promise;}});
 await settled();assert.equal(ui.preview.hidden,false);
 const confirm=ui.preview.children.at(-1).children[1];confirm.click();confirm.click();assert.equal(applies,1);
 assert.match(statusText(ui.status),/Lernstand wird importiert.*正在导入/);
 apply.resolve({ok:true,course:0,verbs:2});await settled();
 assert.match(statusText(ui.status),/0 Übungseinträge.*Verben: Lernstand übernommen/);
 assert.equal(ui.controls.attrs['aria-busy'],undefined);
});
test('leaving settings aborts stale preview; export reports exam gate and re-enables controls',async t=>{
 const old=deferred(),pending=deferred();let previews=0;
 const ui=dom(t,{previewImport:()=>{previews++;},exportBackup:()=>pending.promise});
 ui.select(()=>old.promise);globalThis.location.hash='#fortschritt';old.resolve('{}');await settled();
 assert.equal(previews,0);assert.equal(ui.choose.attrs['aria-disabled'],undefined);
 globalThis.location.hash='#einstellungen';ui.save.click();assert.match(statusText(ui.status),/Export geprüft.*正在检查/);
 ui.choose.click();assert.equal(ui.input.clicks,0);pending.resolve({ok:false,reason:'exam'});await settled();
 assert.match(statusText(ui.status),/laufende Probeprüfung.*模拟考试/);ui.choose.click();assert.equal(ui.input.clicks,1);
});

for (const cleanupFails of [false,true]) {
 test(`course reset reports ${cleanupFails?'incomplete cleanup':'normal success'} after confirmation`,async t=>{
  const legacy='a1-kurs-lernnetz-status-v1';
  const entries=new Map([[legacy,JSON.stringify({'grundlagen-name':'correct'})]]);
  const storage={
   get length(){return entries.size;},
   key:i=>[...entries.keys()][i]??null,
   getItem:key=>entries.get(key)??null,
   setItem:(key,value)=>entries.set(key,value),
   removeItem:key=>{if(cleanupFails&&key===legacy)throw Error('cleanup');entries.delete(key);},
  };
  const progress=createLearningProgress({storage});
  assert.equal(progress.snapshot().records.size,1);
  const ui=dom(t,{},progress.reset);
  ui.reset.click();
  assert.equal(ui.preview.hidden,false);
  assert.doesNotMatch(statusText(ui.preview),/werden gelöscht/);
  ui.preview.children.at(-1).children[1].click();
  await settled();
  assert.equal(progress.snapshot().records.size,0);
  assert.equal(entries.has(legacy),cleanupFails);
  assert.match(statusText(ui.status),/Der Kurs-Lernstand wurde zurückgesetzt.*课程.*重置/);
  if(cleanupFails)assert.match(statusText(ui.status),/nicht vollständig gelöscht.*旧数据未能完全删除/);
  else assert.doesNotMatch(statusText(ui.status),/nicht vollständig gelöscht/);
 });
}
