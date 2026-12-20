import {validateCatalogue,validateSet,findSets,idOK} from './model.js';
import {readJSON,assetURL} from './assets.js';
import {node,dual,btn,focus,reveal} from './components.js';
import {getProgress,saveProgress,readPerformance,starRating} from './progress.js?v=stars1';
import {audioControl} from './audio.js';
import {wordTips} from './words.js';
import {exercise} from './exercise.js';
import {practiceCategories,practiceGroup,groupPractice,moduleTile} from './module-directory.js';
import {pilotId, loadPilotStep} from './rail-pilot-data.js';
import {renderPilot} from './rail-pilot.js?v=netz12-design1';
import {loadSkillStep, skillPaths, skillsId, skillsRoute} from './skill-tree-data.js?v=netz11';
import {renderSkills, skillsInvitation} from './skill-tree.js?v=netz12-design1';
const page=document.querySelector('#inhalt'),nav=[...document.querySelectorAll('[data-area]')];
let catalogue=[], storage, screen=[], generation=0;
try{storage=localStorage;}catch{}
const cache=new Map();
const practiceDirectory={query:'',group:'all',opened:new Set()};
async function loadSet(entry){
  if(!cache.has(entry.id)){
    const payload=await readJSON('inhalte/lernen/sets/'+entry.file);
    cache.set(entry.id,validateSet(payload,entry));
  }
  return cache.get(entry.id);
}
const labels={lernweg:['Lernweg','学习路径'],ueben:['Gezielt üben','专项练习']};
const link=(text,zh,href)=>{const a=dual('a',text,zh);a.href=href;return a;};
function cleanup(){for(const f of screen.splice(0))f();}
function parts(){
  const [area,id,key,stepId]=location.hash.slice(1).split('/');
  return {area:area==='ueben'?'ueben':'lernweg',id:idOK.test(id??'')?id:null,
    key:idOK.test(key??'')?key:null,stepId:idOK.test(stepId??'')?stepId:null};
}
function ratingBadge(score){
  const {correct,checked,stars}=starRating(score);
  const row=node('small',null,'study-rating');row.dataset.stars=String(stars);
  const icons=node('span','★'.repeat(stars)+'☆'.repeat(5-stars),'study-rating-icons');
  icons.setAttribute('aria-hidden','true');
  row.append(icons,dual('span',
    checked?stars+'/5 Sterne: '+correct+' von '+checked+' richtig':'Noch nicht bewertet',
    checked?stars+'/5 星：'+checked+' 题中答对 '+correct+' 题':'尚未评分'));
  return row;
}
function directory(area,move){
  const h=dual('h2',...labels[area]);const pane=node('section',null,'panel study-area');const ul=node('ul',null,'study-list');
  const label=dual('label','Thema suchen','搜索主题','study-field');const input=node('input');input.type='search';label.append(input);
  const group=node('select');const groupLabel=dual('label','Bereich','学习类别','study-field');groupLabel.append(group);
  for(const [id,[de,zh]] of Object.entries(practiceCategories)){
    if(id==='all'||catalogue.some(s=>s.area===area&&practiceGroup(s)===id)){const o=dual('option',de,zh);o.value=id;group.append(o);}
  }
  if(area==='ueben'){input.value=practiceDirectory.query;group.value=practiceDirectory.group;}

  const ratings=area==='lernweg'?readPerformance(storage):null;
  const counter=node('p');counter.setAttribute('aria-live','polite');
  const ordinary=s=>{
    const li=node('li'),a=link(s.title,s.zh,'#'+area+'/'+s.id);
    a.append(dual('small',s.count+' Einträge',s.count+' 项'));
    if(ratings)a.append(ratingBadge(ratings.get(s.id)));li.append(a);return li;
  };
  function draw(){
    if(area==='ueben'){practiceDirectory.query=input.value;practiceDirectory.group=group.value;}
    const found=findSets(catalogue,area,input.value).filter(s=>area==='lernweg'||group.value==='all'||practiceGroup(s)===group.value);
    ul.replaceChildren();
    if(area==='lernweg'){for(const s of found)ul.append(ordinary(s));}
    else{
      for(const [category,sets] of groupPractice(found)){
        if(!sets.length)continue;
        if(category==='modul'){
          const heading=node('li',null,'study-group-heading');heading.append(dual('h3',...practiceCategories.modul));ul.append(heading);
          for(const set of sets)ul.append(moduleTile(set,{opened:practiceDirectory.opened,load:loadSet,link}));
        }else if(group.value!=='all'){
          for(const set of sets)ul.append(ordinary(set));
        }else{
          const li=node('li'),details=node('details',null,'study-other-group');
          details.open=!!input.value.trim();
          const inside=node('ul',null,'study-module-items');for(const set of sets)inside.append(ordinary(set));
          const heading=dual('summary',...practiceCategories[category]);
          heading.append(dual('small',sets.length+' Themen',sets.length+' 个主题'));
          details.append(heading,inside);li.append(details);ul.append(li);
        }
      }
    }
    counter.textContent=found.length?String(found.length)+' Themen · '+found.length+' 个主题':'Keine Themen gefunden. · 未找到主题。';
  }
  input.addEventListener('input',draw);group.addEventListener('change',draw);draw();pane.append(h);
  if(ratings)pane.append(skillsInvitation());
  if(ratings)pane.append(dual('p','Sterne zeigen den Anteil richtiger Antworten bei geprüften Aufgaben. Pro Aufgabe zählt das letzte Ergebnis.','星级根据已批改题目的正确率计算，每题以最近一次结果为准。','hint study-rating-help'));
  else pane.append(dual('p','Ein Themenmodul aufklappen und die passende Aufgabe auswählen.','展开一个主题模块，再选择想做的练习。','hint'));
  pane.append(label);if(area==='ueben'&&group.options.length>2)pane.append(groupLabel);pane.append(counter,ul);page.replaceChildren(pane);if(move)focus(h);
}
function mediaFig(e){
  const path=assetURL(typeof e.image==='string'?e.image:e.image?.path);if(!path)return null;
  const img=node('img',null,'study-media');img.src=path;img.alt=e.image?.alt||e.imageAlt||'';img.loading='lazy';return img;
}
function renderEntry(panel,e,dispose,progress,onResult=()=>{}){
  const lead=node('p',e.prompt,'phrase study-answer');const tips=e.type==='listen'?null:wordTips(e.words,dispose,e.prompt);panel.append(tips?.inline?tips.el:lead);if(e.ipa)panel.append(node('p',e.ipa,'study-ipa'));
  if(e.zh){const tr=node('p',e.zh,'hint study-answer');tr.lang='zh-Hans';panel.append(tr);}
  if(e.readingFallback)panel.append(dual('p','Lesefassung: Dieses Hörbeispiel steht noch nicht bereit.','阅读版：此听力音频暂不可用。','hint'));
  const img=mediaFig(e);if(img)panel.append(img);
  if(e.passage&&e.type!=='listen')panel.append(dual('p',e.passage,e.passageZh,'study-answer'));
  if(tips&&!tips.inline)panel.append(tips.el);
  let unlock=()=>{};
  const audio=audioControl(e.audio,dispose,()=>unlock());
  if(audio)panel.append(audio);
  if(e.type==='listen'&&!audio)panel.append(dual('p','Dieses Hörbeispiel ist noch nicht verfügbar.','此听力音频暂不可用。','hint'));
  if(e.type!=='listen'&&(e.help||e.helpZh))panel.append(reveal('Hinweis','提示',dual('p',e.help||'',e.helpZh)));
  if(progress)panel.append(progress);
  unlock=exercise(e,panel,{unlocked:e.type!=='listen',onResult});
}
function item(area,set,entries,k,move){
  const i=Math.max(0,entries.findIndex(e=>e.id===k)),e=entries[i];
  const view=node('section',null,'study-area');const panel=node('article',null,'panel');const h=dual('h2',set.title,set.zh,'study-set-title');
  view.dataset.courseSet=set.id;view.dataset.courseEntry=e.id;
  const header=node('div',null,'study-toolbar');header.append(link('Alle Themen','所有主题','#'+area),link('Kursinhalte im Lernnetz','学习网络课程目录','./faehigkeiten-baum.html#alle-kursinhalte'),dual('span',(i+1)+' / '+entries.length,'进度','counter'));
  view.append(header,h,panel);
  const p=node('p',null,'hint');
  const state=(result)=>{p.textContent=({learned:'Gelernt · 已学习',correct:'Richtig gelöst · 已答对',reviewed:'Selbst geprüft · 已自查',attempted:'Geübt · 已练习'})[result]??'';};
  state(getProgress(storage,set.id,e.id));
  renderEntry(panel,e,screen,p,result=>{saveProgress(storage,set.id,e.id,result);state(result);});
  const controls=node('div',null,'controls');
  const route=j=>'#'+area+'/'+set.id+'/'+entries[j].id;
  const prev=btn('Zurück','上一项',()=>{location.hash=route(i-1);});prev.disabled=i===0;
  const next=btn(i===entries.length-1?'Zur Themenliste':'Weiter',i===entries.length-1?'返回主题列表':'下一项',()=>{location.hash=i===entries.length-1?'#'+area:route(i+1);},'primary');
  controls.append(prev,next);view.append(controls);
  page.replaceChildren(view);if(move)focus(h);
}
async function loadEntry(setId,entryId){
  const set=catalogue.find(candidate=>candidate.id===setId);
  const entry=set&&(await loadSet(set)).find(candidate=>candidate.id===entryId);
  if(!entry)throw Error('Unknown study entry');
  return entry;
}
async function show(move=true){
  const n=++generation;cleanup();
  const {area,id,key,stepId}=parts();
  for(const a of nav){if(a.dataset.area===area)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
  if(area==='lernweg'&&id===pilotId){
    if(key)page.replaceChildren(dual('p','Pilotschritt lädt …','正在加载试学步骤…'));
    try{
      const step=await loadPilotStep(key,loadEntry);
      if(n===generation)renderPilot(page,{key,step,move,dispose:screen,renderEntry});
    }catch{
      if(n===generation)page.replaceChildren(
        dual('p','Der Pilotschritt konnte nicht geladen werden.','无法加载试学步骤。'),
        link('Zur Pilotübersicht','返回试学目录','#lernweg/'+pilotId),
        link('Zum Lernweg','返回学习路径','#lernweg'));
    }
    return;
  }
  if(area==='lernweg'&&id===skillsId){
    const path=skillPaths.find(candidate=>candidate.id===key);
    const planned=path?.steps.find(candidate=>candidate.id===stepId);
    if(planned)page.replaceChildren(dual('p','Lernschritt lädt …','正在加载学习步骤…'));
    try{
      const step=await loadSkillStep(planned,loadEntry);
      if(n===generation)renderSkills(page,{path,step,stepId,move,dispose:screen,renderEntry});
    }catch{
      if(n===generation)page.replaceChildren(
        dual('p','Der Lernschritt konnte nicht geladen werden.','无法加载学习步骤。'),
        link('Zum Fähigkeitenbaum','返回技能树',skillsRoute()),
        link('Gezielt üben','专项练习','#ueben'));
    }
    return;
  }
  const entry=catalogue.find(s=>s.area===area&&s.id===id);
  if(!entry){directory(area,move);return;}
  if(!cache.has(entry.id))page.replaceChildren(dual('p','Thema lädt …','正在加载主题…'));
  try{
    const entries=await loadSet(entry);
    if(n===generation)item(area,entry,entries,key,move);
  }catch{if(n===generation)page.replaceChildren(dual('p','Dieses Thema konnte nicht geladen werden.','无法加载此主题。'),link('Alle Themen','所有主题','#'+area));}
}
try {
  catalogue=validateCatalogue(await readJSON('inhalte/lernen/katalog.json'));
  window.addEventListener('hashchange',()=>show());
  window.addEventListener('pagehide',cleanup);
  window.addEventListener('pageshow',e=>{if(e.persisted)show(false);});
  await show(false);
}catch{page.replaceChildren(dual('p','Lerninhalte konnten nicht geladen werden.','无法加载学习内容。'),link('Lernweg neu laden','重新打开学习路径','./'));}
