import {dual,node,btn,focus} from './components.js';
import {coursePracticeBackLink} from './course-dashboard.js';
import {crossCuttingTitle,additionalThemeTitle,filterPracticeRows,matchingPracticeRows} from './course-practice-catalog-model.js';
import {practiceFormLabels} from './course-practice-forms.js';

const historyKey='coursePracticeView';
const modes=new Map([['themes',['Themen','主题']],['all',['Alle Übungen','所有练习']],['packages',['Nach Lektion / Paket','按课与练习包']]]);
const PAGE_SIZE=24,PACKAGE_SIZE=16;
const validKey=value=>typeof value==='string'&&value.length>0&&value.length<=350&&/^[a-zA-Z0-9:._/|+-]+$/u.test(value);
const limitNumber=value=>Number.isInteger(value)&&value>0&&value<=2000;
export function createPracticeCatalogState(raw){
  const state={mode:'themes',query:'',form:'all',open:new Set(),limits:new Map(),scroll:null,focus:null};
  if(raw?.version!==1)return state;
  if(modes.has(raw.mode))state.mode=raw.mode;
  if(typeof raw.query==='string'&&raw.query.length<=160)state.query=raw.query;
  if(practiceFormLabels.has(raw.form))state.form=raw.form;
  if(Array.isArray(raw.open)&&raw.open.length<=260)state.open=new Set(raw.open.filter(validKey));
  if(Array.isArray(raw.limits)&&raw.limits.length<=300)for(const row of raw.limits)
    if(Array.isArray(row)&&row.length===2&&validKey(row[0])&&limitNumber(row[1]))state.limits.set(...row);
  if(Number.isFinite(raw.scroll)&&raw.scroll>=0&&raw.scroll<=10000000)state.scroll=raw.scroll;
  if(validKey(raw.focus))state.focus=raw.focus;
  return state;
}
export const practiceHistoryState=(historyState,fallback)=>
  historyState?.[historyKey]?.version===1?createPracticeCatalogState(historyState[historyKey]):fallback;
export function rememberPracticeCatalog(history,state){
  // This is only local history-entry navigation state, never learner data,
  // URLs or a new durable learning key.
  const raw={version:1,mode:state.mode,query:state.query,form:state.form,
    open:[...state.open].slice(0,260),limits:[...state.limits].slice(0,300),scroll:state.scroll,focus:state.focus};
  try{history.replaceState({...history.state,[historyKey]:raw},'');}catch{}
}
const tasks=n=>[n+(n===1?' Aufgabe':' Aufgaben'),n+' 道练习'];
const packages=n=>[n+(n===1?' Paket':' Pakete'),n+' 个练习包'];
const titledLink=(href,title,cls)=>{const a=dual('a',...title,cls);a.href=href;return a;};
const countNode=(n,kind=tasks)=>{const c=dual('small',...kind(n),'practice-catalog-count');c.dataset.practiceCount=String(n);return c;};
const pathCopy=paths=>[0,1].map(i=>paths.map(parts=>parts.map(p=>p[i]).join(' › ')).join(' · '));

export function renderPracticeCatalog(page,{index,state,move=true,dispose=[],allowed=()=>true,remember=()=>{},retry}){
  const pane=node('section',null,'panel study-area practice-catalog');
  pane.dataset.practiceCatalog='';
  const heading=dual('h2','Übungsbereiche','练习类别');heading.id='practice-catalog-title';
  pane.append(coursePracticeBackLink(),heading);
  if(index.degraded){
    pane.append(dual('p','Die Themen und Übungsformen sind gerade nicht verfügbar. Alle Aufgaben bleiben über ihre Originaleinstiege erreichbar.',
      '暂时无法加载主题和练习形式，仍可通过原入口打开所有练习。','hint'));
    if(retry)pane.append(btn('Erneut laden','重新加载',retry));
  }
  const searchLabel=dual('label','Thema oder Aufgabe suchen','搜索主题或练习','study-field');
  const input=node('input');input.type='search';input.maxLength=160;input.value=state.query;
  input.dataset.practiceQuery='';searchLabel.append(input);
  const formLabel=dual('label','Übungsform','练习形式','study-field');
  const select=node('select');select.dataset.practiceForm='';
  for(const [id,title] of practiceFormLabels){
    const option=dual('option',...title);option.value=id;select.append(option);
  }
  select.value=index.degraded?'all':state.form;select.disabled=!!index.degraded;formLabel.append(select);
  const filters=node('div',null,'practice-catalog-filters');filters.append(searchLabel,formLabel);
  const switches=node('div',null,'practice-catalog-views');switches.setAttribute('role','group');
  switches.setAttribute('aria-label','Ansicht der Übungen · 练习视图');
  const switchesByMode=new Map();
  const counter=node('p',null,'hint practice-catalog-total');counter.dataset.practiceTotal='';
  counter.setAttribute('role','status');counter.setAttribute('aria-live','polite');
  const results=node('div',null,'practice-catalog-results');
  for(const [mode,title] of modes){
    const b=btn(...title,()=>{
      if(!allowed())return;
      state.mode=mode;state.focus=null;state.scroll=null;save();draw();
    });
    b.dataset.practiceView=mode;switchesByMode.set(mode,b);switches.append(b);
  }
  // Capture scroll on a real outgoing link, not after history traversal
  // has already changed the viewport. Preserve focus by exact occurrence.
  function save(){if(allowed())remember(state);}
  function keepEntry(a,occurrence){
    a.dataset.practiceOccurrence=occurrence;
    a.addEventListener('click',event=>{
      if(event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey||!allowed())return;
      state.scroll=window.scrollY;state.focus=occurrence;save();
    });
  }
  function entryRow(row,key,showPath){
    const li=node('li',null,'practice-catalog-entry');
    const a=titledLink(row.href,row.title,'practice-catalog-entry-link');
    a.dataset.practiceEntry=row.id;
    keepEntry(a,key+'|'+row.id);
    const context=[row.form?practiceFormLabels.get(row.form):null,[row.set.title,row.set.zh],row.displayPosition].filter(Boolean);
    a.append(dual('small',context.map(x=>x[0]).join(' · '),context.map(x=>x[1]).join(' · '),'hint practice-catalog-context'));
    if(showPath&&row.paths.length)a.append(dual('small',...pathCopy(row.paths),'hint practice-catalog-path'));
    li.append(a);return li;
  }
  function appendRows(host,rows,key,{showPath=false}={}){
    const list=node('ul',null,'study-list practice-catalog-list');host.append(list);
    if(!rows.length)return;
    let visible=0,limit=Math.min(rows.length,state.limits.get(key)??PAGE_SIZE);
    function addUntil(n){for(let i=visible;i<n;i++)list.append(entryRow(rows[i],key,showPath));visible=n;}
    addUntil(limit);
    const more=btn('Weitere Aufgaben anzeigen','查看更多练习',()=>{
      if(!allowed())return;
      const before=visible;limit=Math.min(rows.length,visible+PAGE_SIZE);addUntil(limit);
      state.limits.set(key,limit);save();update();
      if(more.hidden)list.children[before]?.firstElementChild?.focus();
    });
    more.classList.add('practice-catalog-more');
    function update(){
      more.hidden=visible>=rows.length;
      more.replaceChildren(dual('span','Weitere Aufgaben ('+visible+' / '+rows.length+')','更多练习（'+visible+' / '+rows.length+'）'));
    }
    update();host.append(more);
  }
  function createGroup({key,title,count,attribute,value,body,kind=tasks}){
    const details=node('details',null,'practice-catalog-group');
    details.setAttribute(attribute,value??'');
    const summary=node('summary',null,'practice-catalog-summary');
    summary.append(dual('span',...title,'practice-catalog-summary-label'),countNode(count,kind));details.append(summary);
    const inside=node('div',null,'practice-catalog-group-body');details.append(inside);
    let drawn=false,wasOpen=state.open.has(key);
    const populate=()=>{if(!drawn&&allowed()){drawn=true;body(inside);}};
    details.open=wasOpen;if(wasOpen)populate();
    details.addEventListener('toggle',()=>{
      if(!details.isConnected||!allowed()||details.open===wasOpen)return;
      wasOpen=details.open;
      if(details.open){state.open.add(key);populate();}else state.open.delete(key);
      save();
    });
    return details;
  }
  function renderThemes(rows,filtered){
    const chosen=new Set(rows.map(r=>r.id));
    for(const theme of index.themes){
      const all=matchingPracticeRows(index.byMain.get(theme.id),chosen);
      if(filtered&&!all.length)continue;
      results.append(createGroup({key:'theme:'+theme.id,title:theme.title,count:all.length,attribute:'data-practice-theme',
        value:theme.id,body:host=>{
          for(const sub of theme.subs){
            const found=matchingPracticeRows(index.bySub.get(sub.id),chosen);
            if(filtered&&!found.length)continue;
            host.append(createGroup({key:'sub:'+sub.id,title:sub.title,count:found.length,attribute:'data-practice-subtopic',
              value:sub.id,body:section=>appendRows(section,found,'sub:'+sub.id)}));
          }
          const extra=matchingPracticeRows(index.mainOnly.get(theme.id),chosen);
          if(extra.length){
            // UI-only: these specific exercises have a verified main theme,
            // but no current subtopic. Never invent a graph node here.
            const section=node('section',null,'practice-extra-group');
            section.dataset.practiceMainOnly=theme.id;
            const subheading=dual('h3',...additionalThemeTitle);subheading.append(countNode(extra.length));
            section.append(subheading);appendRows(section,extra,'main-only:'+theme.id);host.append(section);
          }
        }}));
    }
    const generic=matchingPracticeRows(index.cross,chosen);
    if(generic.length||!filtered)results.append(createGroup({key:'cross-cutting',title:crossCuttingTitle,count:generic.length,
      attribute:'data-practice-cross',body:host=>appendRows(host,generic,'cross-cutting')}));
  }
  function renderPackages(rows){
    const chosen=new Set(rows.map(r=>r.id)),groups=[];
    for(const {set,rows:group} of index.byPackage.values()){
      const found=matchingPracticeRows(group,chosen);if(found.length)groups.push({set,found});
    }
    let visible=0,limit=Math.min(groups.length,state.limits.get('packages')??PACKAGE_SIZE);
    const list=node('div',null,'practice-catalog-packages');results.append(list);
    const addUntil=n=>{
      for(let i=visible;i<n;i++){
        const {set,found}=groups[i],key='package:'+set.id;
        const original=host=>{
          const jump=titledLink('#ueben/'+set.id,['Ganzes Originalpaket öffnen','打开原练习包'],'course-text-link');
          keepEntry(jump,key+'|original');host.append(jump);appendRows(host,found,key);
        };
        if(found.length===1){
          const single=node('section',null,'practice-extra-group');single.dataset.practicePackage=set.id;
          const h=dual('h3',set.title,set.zh);h.append(countNode(1));single.append(h);
          appendRows(single,found,key);list.append(single);
        }else list.append(createGroup({key,title:[set.title,set.zh],count:found.length,attribute:'data-practice-package',value:set.id,body:original}));
      }
      visible=n;
    };
    addUntil(limit);
    const more=btn('Weitere Pakete','更多练习包',()=>{
      if(!allowed())return;
      limit=Math.min(groups.length,visible+PACKAGE_SIZE);addUntil(limit);state.limits.set('packages',limit);save();update();
    });
    more.classList.add('practice-catalog-more');
    function update(){more.hidden=visible>=groups.length;more.replaceChildren(dual('span','Weitere Pakete ('+visible+' / '+groups.length+')',
      '更多练习包（'+visible+' / '+groups.length+'）'));}
    update();results.append(more);
  }
  function draw(){
    if(!allowed())return;
    const searching=!!state.query.trim(),form=index.degraded?'all':state.form,
      mode=searching?'all':(index.degraded&&state.mode==='themes'?'all':state.mode);
    const rows=filterPracticeRows(index,{query:state.query,form});
    const packageCount=new Set(rows.map(r=>r.set.id)).size;
    for(const [id,b] of switchesByMode){
      b.setAttribute('aria-pressed',String(mode===id));
      b.disabled=searching||(index.degraded&&id==='themes');
    }
    counter.dataset.practiceCount=String(rows.length);
    const taskCount=tasks(rows.length),packageLabel=packages(packageCount);
    counter.replaceChildren(dual('span',
      (searching?'Suchergebnisse aus allen Übungen: ':'')+taskCount[0]+' in '+packageLabel[0],
      (searching?'全部练习的搜索结果：':'')+packageLabel[1]+'中有'+taskCount[1]));
    results.replaceChildren();
    if(!rows.length){results.append(dual('p','Keine passenden Aufgaben gefunden.','没有找到符合条件的练习。','hint'));return;}
    if(mode==='themes')renderThemes(rows,form!=='all');
    else if(mode==='packages')renderPackages(rows);
    else appendRows(results,rows,searching?'search':'all',{showPath:true});
  }
  input.addEventListener('input',()=>{
    if(!allowed())return;
    state.query=input.value;state.focus=null;state.scroll=null;state.limits.delete('search');save();draw();
  });
  select.addEventListener('change',()=>{
    if(!allowed()||index.degraded)return;
    state.form=select.value;state.focus=null;state.scroll=null;state.limits.clear();save();draw();
  });
  const reset=btn('Filter zurücksetzen','重置筛选',()=>{
    if(!allowed())return;
    state.query='';state.form='all';state.focus=null;state.scroll=null;state.limits.clear();
    input.value='';select.value='all';save();draw();input.focus();
  });
  pane.append(filters,reset,switches,counter,results);
  const exam=titledLink('#pruefungen',['Prüfungen separat öffnen','单独进入考试练习'],'course-text-link');
  pane.append(dual('p','Prüfungstraining ist ein eigener geschützter Bereich.','考试练习属于独立的受保护区域。','hint'),exam);
  keepEntry(exam,'navigation|pruefungen');
  page.replaceChildren(pane);draw();
  if(state.scroll!==null){
    const y=state.scroll,wanted=state.focus;
    requestAnimationFrame(()=>{
      if(!allowed()||!pane.isConnected)return;
      const a=[...pane.querySelectorAll('[data-practice-occurrence]')].find(el=>el.dataset.practiceOccurrence===wanted);
      a?.focus({preventScroll:true});window.scrollTo({top:y,behavior:'instant'});
    });
  }else if(move)focus(heading);
  // Only UI state in this document's history entry; no learner storage
  // or new server request on filter, scroll, expand, search or Back.
  let timer;
  const capture=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>{if(pane.isConnected&&allowed()){state.scroll=window.scrollY;save();}},210);
  };
  window.addEventListener('scroll',capture,{passive:true});
  dispose.push(()=>{window.removeEventListener('scroll',capture);clearTimeout(timer);});
  save();
}
