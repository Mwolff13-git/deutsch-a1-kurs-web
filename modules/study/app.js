import {validateCatalogue,validateSet,findSets,idOK} from './model.js';
import {readJSON,assetURL} from './assets.js';
import {node,dual,btn,focus,reveal} from './components.js';
import {getProgress,saveProgress,readPerformance,starRating} from './progress.js?v=stars1';
import {audioControl} from './audio.js';
import {wordTips} from './words.js';
import {exercise} from './exercise.js';
const page=document.querySelector('#inhalt'),nav=[...document.querySelectorAll('[data-area]')];
let catalogue=[], storage, screen=[], generation=0;
try{storage=localStorage;}catch{}
const cache=new Map();
const labels={lernweg:['Lernweg','学习路径'],ueben:['Gezielt üben','专项练习']};
const link=(text,zh,href)=>{const a=dual('a',text,zh);a.href=href;return a;};
function cleanup(){for(const f of screen.splice(0))f();}
function parts(){
  const [area,id,key]=location.hash.slice(1).split('/');
  return {area:area==='ueben'?'ueben':'lernweg',id:idOK.test(id??'')?id:null,key:idOK.test(key??'')?key:null};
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
  const categories={all:['Alle','全部'],modul:['Themenmodule','主题模块'],kurs:['A1-Lektionen','A1 课程'],wissen:['Wortschatz','词汇'],extra:['Weitere Übungen','更多练习'],lesen:['Lesetraining','阅读练习'],schreiben:['Schreibtraining','写作训练'],pruefung:['Prüfungstraining','考试练习']};
  const classOf=s=>s.track||(/^module-/.test(s.id)?'modul':/^(course|a1)-/.test(s.id)?'kurs':/^vocab-/.test(s.id)?'wissen':/^exam-/.test(s.id)?'pruefung':'extra');
  const group=node('select');const groupLabel=dual('label','Bereich','学习类别','study-field');groupLabel.append(group);
  for(const [id,[de,zh]] of Object.entries(categories)){if(id==='all'||catalogue.some(s=>s.area===area&&classOf(s)===id)){const o=dual('option',de,zh);o.value=id;group.append(o);}}

  const ratings=area==='lernweg'?readPerformance(storage):null;
  const counter=node('p');counter.setAttribute('aria-live','polite');
  function draw(){
    const found=findSets(catalogue,area,input.value).filter(s=>area==='lernweg'||group.value==='all'||classOf(s)===group.value);ul.replaceChildren();
    for(const s of found){const li=node('li'),a=link(s.title,s.zh,'#'+area+'/'+s.id);
      a.append(dual('small',s.count+' Einträge',s.count+' 项'));
      if(ratings)a.append(ratingBadge(ratings.get(s.id)));li.append(a);ul.append(li);}
    counter.textContent=found.length?String(found.length)+' Themen · '+found.length+' 个主题':'Keine Themen gefunden. · 未找到主题。';
  }
  input.addEventListener('input',draw);group.addEventListener('change',draw);draw();pane.append(h);if(ratings)pane.append(dual('p','Sterne zeigen den Anteil richtiger Antworten bei geprüften Aufgaben. Pro Aufgabe zählt das letzte Ergebnis.','星级根据已批改题目的正确率计算，每题以最近一次结果为准。','hint study-rating-help'));pane.append(label);if(area==='ueben'&&group.options.length>2)pane.append(groupLabel);pane.append(counter,ul);page.replaceChildren(pane);if(move)focus(h);
}
function mediaFig(e){
  const path=assetURL(typeof e.image==='string'?e.image:e.image?.path);if(!path)return null;
  const img=node('img',null,'study-media');img.src=path;img.alt=e.image?.alt||e.imageAlt||'';img.loading='lazy';return img;
}
function item(area,set,entries,k,move){
  const i=Math.max(0,entries.findIndex(e=>e.id===k)),e=entries[i];
  const view=node('section',null,'study-area');const panel=node('article',null,'panel');const h=dual('h2',set.title,set.zh,'study-set-title');
  const header=node('div',null,'study-toolbar');header.append(link('Alle Themen','所有主题','#'+area),dual('span',(i+1)+' / '+entries.length,'进度','counter'));
  const lead=node('p',e.prompt,'phrase study-answer');view.append(header,h,panel);const tips=e.type==='listen'?null:wordTips(e.words,screen,e.prompt);panel.append(tips?.inline?tips.el:lead);if(e.ipa)panel.append(node('p',e.ipa,'study-ipa'));
  if(e.zh){const tr=node('p',e.zh,'hint study-answer');tr.lang='zh-Hans';panel.append(tr);}
  if(e.readingFallback)panel.append(dual('p','Lesefassung: Dieses Hörbeispiel steht noch nicht bereit.','阅读版：此听力音频暂不可用。','hint'));
  const img=mediaFig(e);if(img)panel.append(img);
  if(e.passage&&e.type!=='listen')panel.append(dual('p',e.passage,e.passageZh,'study-answer'));
  if(tips&&!tips.inline)panel.append(tips.el);
  let unlock=()=>{};
  const audio=audioControl(e.audio,screen,()=>unlock());
  if(audio)panel.append(audio);
  if(e.type==='listen'&&!audio)panel.append(dual('p','Dieses Hörbeispiel ist noch nicht verfügbar.','此听力音频暂不可用。','hint'));
  if(e.type!=='listen'&&(e.help||e.helpZh))panel.append(reveal('Hinweis','提示',dual('p',e.help||'',e.helpZh)));
  const p=node('p',null,'hint');
  const state=(result)=>{p.textContent=({learned:'Gelernt · 已学习',correct:'Richtig gelöst · 已答对',reviewed:'Selbst geprüft · 已自查',attempted:'Geübt · 已练习'})[result]??'';};
  state(getProgress(storage,set.id,e.id));panel.append(p);
  unlock=exercise(e,panel,{unlocked:e.type!=='listen',onResult:result=>{saveProgress(storage,set.id,e.id,result);state(result);}});
  const controls=node('div',null,'controls');
  const route=j=>'#'+area+'/'+set.id+'/'+entries[j].id;
  const prev=btn('Zurück','上一项',()=>{location.hash=route(i-1);});prev.disabled=i===0;
  const next=btn(i===entries.length-1?'Zur Themenliste':'Weiter',i===entries.length-1?'返回主题列表':'下一项',()=>{location.hash=i===entries.length-1?'#'+area:route(i+1);},'primary');
  controls.append(prev,next);view.append(controls);
  page.replaceChildren(view);if(move)focus(h);
}
async function show(move=true){
  const n=++generation;cleanup();
  const {area,id,key}=parts();
  for(const a of nav){if(a.dataset.area===area)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
  const entry=catalogue.find(s=>s.area===area&&s.id===id);
  if(!entry){directory(area,move);return;}
  if(!cache.has(entry.id))page.replaceChildren(dual('p','Thema lädt …','正在加载主题…'));
  try{
    if(!cache.has(entry.id)){
      const payload=await readJSON('inhalte/lernen/sets/'+entry.file);
      cache.set(entry.id,validateSet(payload,entry));
    }
    if(n===generation)item(area,entry,cache.get(entry.id),key,move);
  }catch{if(n===generation)page.replaceChildren(dual('p','Dieses Thema konnte nicht geladen werden.','无法加载此主题。'),link('Alle Themen','所有主题','#'+area));}
}
try {
  catalogue=validateCatalogue(await readJSON('inhalte/lernen/katalog.json'));
  window.addEventListener('hashchange',()=>show());
  window.addEventListener('pagehide',cleanup);
  window.addEventListener('pageshow',e=>{if(e.persisted)show(false);});
  await show(false);
}catch{page.replaceChildren(dual('p','Lerninhalte konnten nicht geladen werden.','无法加载学习内容。'),link('Lernweg neu laden','重新打开学习路径','./'));}
