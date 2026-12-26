import {currentCourseVerbMetadata,loadCourseVerbMetadata} from './course-verb-metadata.js';
import {captureCourseVerbStorage,isCourseVerbProgressKey,readCourseVerbProgress} from './course-verb-progress.js';
import {captureVerbResume,loadVerbResumeAssets,selectVerbResumes} from '../../verben/modules/verb-resume-model.js';
import {patchCourseVerbProgress} from './course-verb-progress-view.js';
import {readClockProgress,clockSummary,resetClockProgress,CLOCK_PROGRESS_KEY} from './course-clock-progress.js';
import {accuracyCopy} from './course-learning-ui.js';
import {validateCatalogue,validateSet,findSets} from './model.js?v=skills-site3';
import {readJSON,assetURL} from './assets.js?v=skills-site3';
import {node,dual,btn,focus,reveal} from './components.js?v=skills-site3';
import {readPerformance,starRating} from './progress.js?v=netz35';
import {canonicalTaskId,catalogueTaskId,createLearningProgress,learningResult,isLearningProgressKey} from './learning-progress-v2.js?v=netz35';
import {createCourseSiteBackup} from './course-site-backup.js';
import {renderCourseSettings} from './course-settings.js';
import {examStorageCoordinator} from './exam-storage-coordination.js';
import {createExamAnswerDraft} from './exam-answer-draft.js';
import {audioControl} from './audio.js?v=skills-site3';
import {wordTips} from './words.js?v=skills-site3';
import {exercise} from './exercise.js?v=skills-site3';
import {createWritingDrafts} from './writing-drafts.js';
import {practiceCategories,practiceGroup,groupPractice,moduleTile} from './module-directory.js?v=skills-site3';
import {pilotId, loadPilotStep} from './rail-pilot-data.js?v=skills-site3';
import {renderPilot} from './rail-pilot.js?v=netz35';
import {loadSkillStep, skillPaths, skillsId, skillsRoute} from './skill-tree-data.js?v=netz11';
import {renderSkills, skillsInvitation} from './skill-tree.js?v=netz35';
import {chineseExerciseInstruction} from './exercise-instructions-zh.js';
import {reviewedLearningListeningHint} from './course-listening-hints.js';
import {canDisplayNetworkTarget, canOpenNetworkTarget, completedExam, isExamSet} from './exam-network-policy.js';
import {clearExamAttempts, createExamAttempts, examSetFingerprint, examStateIsBlocked, watchExamState} from './exam-attempts.js';
import {appendExamReviewLinks, examCoordinationUnavailable, examHelpBlocked, examRoute, renderExamAttempt, renderExamReview} from './exam-attempt-ui.js';
import {isFullSequencePreview,sequenceForTask} from './learning-sequence-navigation.js';
import {studySequenceControls} from './learning-sequence-study-ui.js';
import {courseEntryPosition,courseModuleEntryHref,courseModuleScope,numberModuleScope,courseProgressReadable,courseNavPosition,courseOverview,courseRoute,moduleDefinitions,resolveCourseIndex} from './course-dashboard-model.js';
import {coursePracticeBackLink,createCourseModuleViewState,patchCourseVerbResumes,renderCourseExams,renderCourseModule,renderCourseProgress,renderCourseStart} from './course-dashboard.js';
import {numberIds} from './course-number-groups.js';
import {networkReturnHref} from './network-return-route.js';
import {setCurrentCourseNavigation} from './course-navigation.js';
import {resolvePracticeCatalog,resolvePracticeFallback} from './course-practice-catalog-model.js';
import {createPracticeCatalogState,practiceHistoryState,rememberPracticeCatalog,renderPracticeCatalog} from './course-practice-catalog-view.js';
const page=document.querySelector('#inhalt'),navigation=document.querySelector('[data-course-nav]');
document.querySelector('.skip')?.addEventListener('click',event=>{event.preventDefault();focus(page);});
let catalogue=[], catalogueById=new Map(), storage, screen=[], generation=0;
try{storage=localStorage;}catch{}
const learningProgress=createLearningProgress({storage});
const examAttempts=createExamAttempts({storage});
const examDraft=createExamAnswerDraft({warningTarget:window});
const withExamGuard=(stillHere,operation)=>examStorageCoordinator()(()=>{
  const state=examAttempts.snapshot();
  return stillHere()&&state.ok&&!state.current?operation():{ok:false,reason:'exam'};
});
const examSignature=state=>JSON.stringify([state.ok,state.reason,state.current?.id,state.current?.revision,state.lastActiveSetId,Object.values(state.completed).map(attempt=>attempt.id)]);
let seenExamState;
const cache=new Map();
const writingDrafts=createWritingDrafts();
const practiceDirectory={query:'',group:'all',opened:new Set(),filters:new Map()};
const courseModuleViews=new Map();
let practiceViewState=createPracticeCatalogState();
let learningDirectoryQuery="";
async function loadSet(entry){
  if(!cache.has(entry.id)){
    const payload=await readJSON('inhalte/lernen/sets/'+entry.file,{recover:false});
    cache.set(entry.id,validateSet(payload,entry));
  }
  return cache.get(entry.id);
}
const labels={lernweg:['Lernweg','学习路径'],ueben:['Gezielt üben','专项练习']};
const link=(text,zh,href)=>{const a=dual('a',text,zh);a.href=href;return a;};
function cleanup(){for(const f of screen.splice(0))f();}
let menuIndex,menuRequest;
async function getMenuIndex(){
  if(menuIndex)return menuIndex;
  if(!menuRequest){
    const controller=new AbortController();
    let timer;
    menuRequest=Promise.race([
      readJSON('inhalte/lernen/kursmenue.json',{recover:false,signal:controller.signal})
        .then(json=>resolveCourseIndex(json,catalogueById)),
      new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Menu timeout'));},6000);}),
    ]).then(index=>menuIndex=index).catch(()=>null).finally(()=>{clearTimeout(timer);menuRequest=null;});
  }
  return menuRequest;
}
let practiceIndex,practiceRequest;
async function getPracticeCatalog(){
  if(practiceIndex)return practiceIndex;
  if(!practiceRequest){
    const controller=new AbortController();let timer;
    practiceRequest=Promise.race([
      // Let the already-running safe menu finish even when the new index
      // fails first. This preserves all 1,122 direct ordinary task entries
      // instead of falling back to a less precise package-only list.
      Promise.all([getMenuIndex(),readJSON('inhalte/lernen/kursuebungen.json',{recover:false,signal:controller.signal}).catch(()=>null)])
        .then(([menu,payload])=>menu&&payload?resolvePracticeCatalog(payload,menu):null),
      new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Practice catalogue timeout'));},6500);}),
    ]).then(index=>index?(practiceIndex=index):null).catch(()=>null).finally(()=>{clearTimeout(timer);practiceRequest=null;});
  }
  return practiceRequest;
}
function passiveRetry(){
  return btn('Übersicht erneut laden','重新加载概览',()=>show(false));
}
function currentSequence(route,hash){
  const url=new URL(location.href),requested=url.searchParams.get('folge');
  if(!url.searchParams.has('folge'))return false;
  let taskId=null;
  if(route.page==='directory'&&!route.review&&route.id&&route.key&&!/\?modul=/.test(hash)){
    if(route.id===skillsId)taskId=route.stepId;
    else if(route.id===pilotId)taskId='zug-'+route.key;
    else taskId=catalogueTaskId(route.id,route.key);
  }
  const valid=!!(requested&&taskId&&sequenceForTask(learningProgress.snapshot(),taskId,requested,{full:isFullSequencePreview(url.href)}));
  if(!valid){url.searchParams.delete('folge');history.replaceState(history.state,'',url);}
  return valid;
}
function ratingBadge(score){
  const {correct,checked,stars}=starRating(score);
  const row=node('small',null,'study-rating');row.dataset.stars=String(stars);row.dataset.scored=String(checked>0);
  const icons=node('span',checked?'★'.repeat(stars)+'☆'.repeat(5-stars):'—','study-rating-icons');
  icons.setAttribute('aria-hidden','true');
  row.append(icons,dual('span',...accuracyCopy(stars,correct,checked)));
  return row;
}
function directory(area,move){
  const h=dual('h2',...labels[area]);const pane=node('section',null,'panel study-area');const ul=node('ul',null,'study-list');
  const label=dual('label','Thema suchen','搜索主题','study-field');const input=node('input');input.type='search';label.append(input);
  const group=node('select');const groupLabel=dual('label','Bereich','学习类别','study-field');groupLabel.append(group);
  for(const [id,[de,zh]] of Object.entries(practiceCategories)){
    if(id==='all'||catalogue.some(s=>s.area===area&&(area!=='ueben'||!isExamSet(s))&&practiceGroup(s)===id)){const o=dual('option',de,zh);o.value=id;group.append(o);}
  }
  if(area==='ueben'){input.value=practiceDirectory.query;group.value=practiceDirectory.group;}
  else input.value=learningDirectoryQuery;

  const learning=area==='lernweg';
  const getRatings=()=>{
    const snapshot=learning?learningProgress.snapshot():null;
    return learning&&menuIndex&&courseProgressReadable(snapshot)?
      readPerformance(storage,snapshot.records,menuIndex.objectiveKeys,menuIndex.mixedObjectiveKeys):null;
  };
  let ratings=getRatings();
  const ratingRows=new Map();
  const ratingHelp=dual('p','Treffsicherheit: Pro bewerteter Aufgabe gilt das letzte Ergebnis. Selbst geprüfte Texte zählen nicht; bei gemischten Aufgaben zählen nur die prüfbaren Angaben nach bestätigtem Vergleich.','答题准确率：每道计分题以最近一次结果为准。自查文本不计分；综合任务须确认核对，且仅统计可评分的信息。','hint study-rating-help');
  const ratingWarning=node('div');ratingWarning.append(dual('p','Treffsicherheit nicht verfügbar.','暂时无法显示答题准确率。','hint'),passiveRetry());
  const updateRatingHelp=()=>{ratingHelp.hidden=!ratings;ratingWarning.hidden=!!ratings;};
  const refreshRatings=()=>{
    ratings=getRatings();
    for(const [id,a] of ratingRows){
      a.querySelector('.study-rating')?.remove();
      if(ratings)a.append(ratingBadge(ratings.get(id)));
    }
    updateRatingHelp();
  };
  const counter=node('p');counter.setAttribute('aria-live','polite');
  const ordinary=s=>{
    const li=node('li'),a=link(s.title,s.zh,'#'+area+'/'+s.id);
    a.append(dual('small',s.count+' Einträge',s.count+' 项'));
    if(learning)ratingRows.set(s.id,a);if(ratings)a.append(ratingBadge(ratings.get(s.id)));li.append(a);return li;
  };
  function draw(){
    if(area==='ueben'){practiceDirectory.query=input.value;practiceDirectory.group=group.value;}
    else learningDirectoryQuery=input.value;
    const found=findSets(catalogue,area,input.value).filter(s=>area==='lernweg'||(!isExamSet(s)&&(group.value==='all'||practiceGroup(s)===group.value)));
    ul.replaceChildren();ratingRows.clear();
    if(area==='lernweg'){for(const s of found)ul.append(ordinary(s));}
    else{
      for(const [category,sets] of groupPractice(found)){
        if(!sets.length)continue;
        if(category==='modul'){
          const heading=node('li',null,'study-group-heading');heading.append(dual('h3',...practiceCategories.modul));ul.append(heading);
          for(const set of sets)ul.append(moduleTile(set,{opened:practiceDirectory.opened,filters:practiceDirectory.filters,load:loadSet,link}));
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
    counter.textContent=found.length?area==='ueben'?String(found.length)+' Übungspakete · '+found.length+' 个练习包':String(found.length)+' Themen · '+found.length+' 个主题':'Keine Themen gefunden. · 未找到主题。';
  }
  input.addEventListener('input',draw);group.addEventListener('change',draw);draw();pane.append(h);
  if(learning)pane.append(skillsInvitation(isFullSequencePreview()));
  if(learning){
    pane.append(ratingHelp,ratingWarning);updateRatingHelp();
    const observe=event=>{if(isLearningProgressKey(event.key))refreshRatings();};
    window.addEventListener('storage',observe);
    screen.push(()=>window.removeEventListener('storage',observe));
  }else pane.append(dual('p','Ein Themenmodul aufklappen und die passende Aufgabe auswählen.','展开一个主题模块，再选择想做的练习。','hint'));
  pane.append(label);if(area==='ueben'&&group.options.length>2)pane.append(groupLabel);pane.append(counter,ul);
  if(area==='ueben')pane.prepend(coursePracticeBackLink());
  page.replaceChildren(pane);if(move)focus(h);
}
function mediaFig(e){
  const path=assetURL(typeof e.image==='string'?e.image:e.image?.path);if(!path)return null;
  const img=node('img',null,'study-media');img.src=path;img.alt=e.image?.alt||e.imageAlt||'';img.loading='lazy';return img;
}
const taskProgressLabels={
  learned:['Gelernt','已学习'],
  correct:['Geübt','已练习'],
  reviewed:['Selbst geprüft','已自查'],
  attempted:['Wiederholen','待复习'],
};
function trackEntry(taskId,afterSave,topicId){
  const box=node('div',null,'hint');
  const label=node('p');
  const notice=node('div');
  box.setAttribute('role','status');
  box.append(label,notice);
  const snapshot=learningProgress.snapshot();
  const writingDraft=writingDrafts.forTask(canonicalTaskId(taskId));
  const taskGeneration=generation;
  const allowed=()=>taskGeneration===generation&&canDisplayNetworkTarget(taskId);
  const sequence=studySequenceControls(taskId,{snapshot:learningProgress.snapshot,catalogue:catalogueById,screen,topicId,loadEntry,writingDraft});
  const showStatus=result=>{
    const copy=taskProgressLabels[result];
    label.replaceChildren(...(copy?[dual('span',...copy)]:[]));
    label.hidden=!copy;
  };
  const priorResult=courseProgressReadable(snapshot)?learningResult(snapshot,taskId):null;
  const refreshStatus=()=>{
    const current=learningProgress.snapshot();
    showStatus(courseProgressReadable(current)?learningResult(current,taskId):null);
    if(!courseProgressReadable(current)) notice.replaceChildren(dual('p',
      'Der gespeicherte Lernstand konnte nicht vollständig gelesen werden.','无法完整读取已保存的学习进度。'));
    else if(notice.dataset.readWarning==='true')notice.replaceChildren();
    notice.dataset.readWarning=String(!courseProgressReadable(current));
  };
  refreshStatus();
  // Update only the badge: an exercise's unsubmitted fields and disclosures
  // remain in the current DOM, even when another tab writes a result.
  const observe=event=>{if(isLearningProgressKey(event.key))refreshStatus();};
  window.addEventListener('storage',observe);
  screen.push(()=>window.removeEventListener('storage',observe));
  const onResult=result=>{
    if(!allowed())return false;
    const saved=learningProgress.record(taskId,result);
    if(saved.ok){
      if(result==='reviewed')writingDraft.confirm();
      afterSave?.(result);
      showStatus(result);
      notice.replaceChildren();
      delete notice.dataset.readWarning;
      refreshStatus();
      sequence.onSaved(result);
    }else{
      delete notice.dataset.readWarning;
      notice.replaceChildren(dual('p',
        'Der Lernstand konnte nicht gespeichert werden. Du kannst die Aufgabe weiter bearbeiten.',
        '无法保存学习进度。你可以继续做这道题。'));
    }
    return saved.ok;
  };
  return {box,onResult,sequence,priorResult,writingDraft,allowed};
}
function renderEntry(panel,e,dispose,progress,onResult=()=>{},set,taskDraft,taskAllowed,ordinaryLearningItem=false){
  const taskGeneration=generation;
  const allowed=taskAllowed??(()=>taskGeneration===generation&&canDisplayNetworkTarget(set??e));
  // Native disclosure controls (summary, hint) also need the fresh guard.
  const guard=event=>{if(!allowed()){event.preventDefault();event.stopImmediatePropagation();}};
  panel.addEventListener('click',guard,true);panel.addEventListener('keydown',guard,true);
  const listenToWrite=e.listeningSelfCheck===true, requiresAudio=e.type==='listen'||listenToWrite;
  if(set?.id==='lernweg-tag-08'&&e.type==='card'&&canOpenNetworkTarget(set)&&canOpenNetworkTarget(e)&&(
    (e.id==='d08-transfer-audio-a'&&e.prompt==='Zuerst die Stunde, dann die Minuten.')||
    (e.id==='d08-transfer-audio-b'&&e.prompt==='„Uhr“ steht nach der Stundenangabe.')
  ))panel.append(dual('p','Formelle Uhrzeit','正式报时','hint'));
  const lead=node('p',e.prompt,'phrase study-answer');
  const ordinaryListening=e.type==='listen'&&canOpenNetworkTarget(set)&&canOpenNetworkTarget(e);
  const tips=!requiresAudio||ordinaryListening
    ?wordTips(e.words,dispose,e.prompt,{allowExactCard:e.type==='card',inlineOnly:requiresAudio,allowed})
    :null;
  panel.append(tips?.inline?tips.el:lead);if(e.ipa&&!listenToWrite)panel.append(node('p',e.ipa,'study-ipa'));
  if(e.zh){const tr=node('p',e.zh,'hint study-answer');tr.lang='zh-Hans';panel.append(tr);}
  if(e.readingFallback)panel.append(dual('p','Lesevariante: Lies den Text, statt ihn anzuhören.','阅读版：请阅读文字，不需要播放音频。','hint'));
  const instruction=chineseExerciseInstruction(e,set);
  if(instruction&&canOpenNetworkTarget(e)){
    const hint=node('p',instruction,'hint study-instruction-zh');hint.lang='zh-Hans';
    const disclosure=reveal('Chinesische Aufgabenhilfe','中文提示',hint);
    disclosure.className='study-instruction';panel.append(disclosure);
  }
  const img=mediaFig(e);if(img)panel.append(img);
  if(e.passage&&e.type!=='listen'){
    if(e.passage!==e.prompt)panel.append(dual('p',e.passage,e.passageZh,'study-answer'));
    else if(e.passageZh&&e.passageZh!==e.zh){
      const translation=node('p',e.passageZh,'study-answer');translation.lang='zh-Hans';panel.append(translation);
    }
  }
  if(tips&&!tips.inline)panel.append(tips.el);
  if(listenToWrite)panel.append(dual('p','Höre zuerst die ganze Durchsage. Danach kannst du deinen Text selbst prüfen.',
    '请先听完整段广播，再自行检查你写的内容。','hint'));
  let unlock=()=>{};
  const audio=audioControl(e.audio,dispose,()=>unlock(),{completeWithSlowClip:listenToWrite,explainNormalCompletion:e.type==='listen',allowed});
  if(audio)panel.append(audio);
  if(requiresAudio&&!audio)panel.append(dual('p','Dieses Hörbeispiel ist noch nicht verfügbar.','此听力音频暂不可用。','hint'));
  if(!requiresAudio&&(e.help||e.helpZh))panel.append(reveal('Hinweis','提示',dual('p',e.help||'',e.helpZh)));
  else if(ordinaryLearningItem&&ordinaryListening&&allowed()){
    const hint=reviewedLearningListeningHint(set,e);
    if(hint){
      const content=node('p',hint);content.lang='zh-Hans';
      const detail=reveal('Hinweis','提示',content);
      detail.addEventListener('toggle',()=>{if(detail.open&&!allowed())detail.open=false;});
      panel.append(detail);
    }
  }
  if(progress)panel.append(progress);
  const writingDraft=(e.type==='self'||e.type==='form')?taskDraft:undefined;
  unlock=exercise(e,panel,{unlocked:!requiresAudio,onResult,writingDraft,allowed});
}
function item(area,set,allEntries,hash,move,numberIndex,inSequence=false){
  const numbersRequested=!inSequence&&/\?modul=zahlen$/i.test(hash);
  const scope=courseModuleScope(hash,area,set,allEntries,{inSequence});
  const entries=scope.entries;
  const i=courseEntryPosition(scope.hash,entries);
  if(i<0){
    const h=dual('h2','Eintrag nicht gefunden','未找到此条目');
    page.replaceChildren(h,dual('p','Dieser Link führt zu keinem Eintrag in diesem Thema.','此链接未指向该主题中的条目。'),
      link('Zum Thema','打开主题','#'+area+'/'+set.id),link('Alle Themen','所有主题','#'+area));
    if(move)focus(h);
    return;
  }
  const e=entries[i];
  // The static number roster proves that this is a reviewed number exercise;
  // the optional menu supplies only the complete, ordered group. Do not fall
  // back to an unrelated catalogue order while that index is unavailable.
  const reviewedNumber=numbersRequested&&scope.hash==='#'+area+'/'+set.id+'/'+e.id&&numberIds.has(set.id+'/'+e.id);
  let numbers=null;
  if(reviewedNumber&&numberIndex){
    try{numbers=numberModuleScope(hash,numberIndex);}catch{}
    // An incomplete group is not a successful index for this route. Allow a
    // later scoped retry to fetch a new index instead of reusing bad data.
    if(!numbers)menuIndex=undefined;
  }
  const numbersUnavailable=reviewedNumber&&!numbers;
  const unverifiedNumbers=numbersUnavailable;
  const module=reviewedNumber?'zahlen':scope.module;
  const view=node('section',null,'study-area');const panel=node('article',null,'panel');const h=dual('h2',set.title,set.zh,'study-set-title');
  view.dataset.courseSet=set.id;view.dataset.courseEntry=e.id;
  if(e.type==='listen'||e.listeningSelfCheck===true)view.dataset.moduleAccent='hoeren';
  else if(e.type==='order')view.dataset.moduleAccent='satzbau';
  else if(e.type==='card')view.dataset.moduleAccent='wortschatz';
  const header=node('div',null,'study-toolbar');
  const moduleLabel=moduleDefinitions.find(candidate=>candidate.id===module)?.label;
  const returnHref=module?'#modul/'+module:'#'+area;
  const returnCopy=moduleLabel?['Zur Auswahl: '+moduleLabel[0],'返回'+moduleLabel[1]+'列表']:['Zur Themenliste','返回主题列表'];
  header.append(moduleLabel?link(...returnCopy,returnHref):link('Alle Themen','所有主题',returnHref));
  if(canOpenNetworkTarget(set))header.append(link('Kursinhalte im Lernnetz','学习网络课程目录',networkReturnHref('./faehigkeiten-baum.html#alle-kursinhalte',location.href,{restore:false})));
  if(reviewedNumber)setCurrentCourseNavigation(navigation,'start',false);
  if(numbers)header.append(dual('span',numbers.group.title[0],numbers.group.title[1],'hint'));
  const directoryPosition=unverifiedNumbers?null:
    dual('span',numbers?(numbers.index+1)+' / '+numbers.rows.length:(i+1)+' / '+entries.length,'进度','counter');
  if(directoryPosition)header.append(directoryPosition);
  if(unverifiedNumbers){
    const notice=node('div',null,'hint');
    const unavailable=dual('p','Zahlenauswahl nicht verfügbar. Die Aufgabe bleibt offen; die Reihenfolge kann noch nicht geprüft werden.',
      '数字练习暂不可用。当前题目仍可作答，但暂时无法确认练习顺序。');
    unavailable.setAttribute('role','status');
    notice.append(unavailable,passiveRetry());
    header.append(notice);
  }
  view.append(header,h,panel);
  const {box,onResult,sequence,writingDraft,allowed}=trackEntry(catalogueTaskId(set.id,e.id),undefined,set.id);
  panel.append(sequence.before);
  renderEntry(panel,e,screen,box,onResult,set,writingDraft,allowed,area==='lernweg');
  sequence.watchFields(panel);
  panel.append(sequence.after);
  if(!unverifiedNumbers){
    const controls=node('div',null,'controls');
    const position=numbers?numbers.index:i,total=numbers?numbers.rows.length:entries.length;
    const route=j=>courseModuleEntryHref(numbers?numbers.rows[j].href:'#'+area+'/'+set.id+'/'+entries[j].id,module);
    const prev=btn('Zurück','上一项',()=>{location.hash=route(position-1);});prev.disabled=position===0;
    const next=btn(...(position===total-1?returnCopy:['Weiter','下一项']),()=>{location.hash=position===total-1?returnHref:route(position+1);},'primary');
    controls.dataset.studyOrdinaryActions='';
    controls.append(prev,next);view.append(controls);
    sequence.watchSequenceContext((active, permitted)=>{
      controls.hidden=active||!permitted;
      directoryPosition.hidden=active||!permitted;
    });
  }
  appendExamReviewLinks(view,set,e);
  page.replaceChildren(view);if(move)focus(h);
}
async function loadEntry(setId,entryId){
  const set=catalogueById.get(setId);
  if(isExamSet(set))throw Error('Exam entry requires an exam route');
  const entry=set&&(await loadSet(set)).find(candidate=>candidate.id===entryId);
  if(!entry)throw Error('Unknown study entry');
  return entry;
}
const passive=()=>['start','fortschritt'].includes(courseRoute(location.hash).page);
let verbMetadataRequest,verbResumeRevision=0;
function refreshVerbProgress(n=generation,hash=location.hash){
  const liveFrame=()=>n===generation&&hash===location.hash&&!page.hidden&&passive()&&
    page.querySelector('[data-verb-progress]');
  const allowed=()=>{
    if(!liveFrame())return false;
    const exam=examAttempts.snapshot();
    return exam.ok&&exam.current===null;
  };
  const render=(metadata,pending=false)=>{
    if(!allowed())return;
    const snapshot=captureCourseVerbStorage(storage);
    patchCourseVerbProgress(page,readCourseVerbProgress(storage,metadata,{snapshot}),{pending});
    const slot=page.querySelector('[data-course-verb-resumes]');
    if(!slot)return;
    const revision=++verbResumeRevision;
    const candidate=captureVerbResume(snapshot,metadata);
    if(!candidate.options.length){patchCourseVerbResumes(slot,[]);return;}
    // Progress and Resume used the same current bytes above. The bank and
    // plus catalogue are immutable, but a newer tab/import can change the
    // stored round or activate an exam while those assets are loading.
    void loadVerbResumeAssets(candidate,metadata).then(assets=>{
      if(!allowed()||revision!==verbResumeRevision||!page.contains(slot))return;
      const snapshot=captureCourseVerbStorage(storage);
      const records=selectVerbResumes(captureVerbResume(snapshot,metadata),assets);
      patchCourseVerbProgress(page,readCourseVerbProgress(storage,metadata,{snapshot}));
      patchCourseVerbResumes(slot,records,id=>metadata.verbs.find(verb=>verb.id===id)?.de??id);
    },()=>{
      if(allowed()&&revision===verbResumeRevision&&page.contains(slot))patchCourseVerbResumes(slot,[]);
    });
  };
  if(!liveFrame())return;
  const exam=examAttempts.snapshot();
  if(!exam.ok||exam.current!==null){
    // Inaccessible storage without a known active attempt keeps the ordinary
    // shell, but must not show a loading or zero progress indefinitely.
    if(!examStateIsBlocked(exam))patchCourseVerbProgress(page,{verbs:null,levels:null,baseline:null,practice:null});
    verbResumeRevision++;
    const slot=page.querySelector('[data-course-verb-resumes]');
    if(slot)patchCourseVerbResumes(slot,[]);
    return;
  }
  const metadata=currentCourseVerbMetadata();
  render(metadata,!metadata);
  if(metadata||(verbMetadataRequest?.n===n&&verbMetadataRequest.hash===hash))return;
  const request={n,hash};verbMetadataRequest=request;
  async function settle(){
    let result;
    try{result=await loadCourseVerbMetadata();}
    catch{
      // A new passive route can inherit an in-flight request from an old
      // frame. If that request fails, the *current* permitted frame gets one
      // real retry, even if no further navigation/storage event happens.
      if(!allowed())return;
      try{result=await loadCourseVerbMetadata();}catch{}
    }
    render(result);
  }
  void settle().finally(()=>{if(verbMetadataRequest===request)verbMetadataRequest=undefined;});
}
async function show(move=true,{initial=false}={}){
  const n=++generation;cleanup();
  const hash=location.hash;
  const route=courseRoute(hash);
  const {area,id,key,stepId,review}=route;
  const examState=examAttempts.snapshot();
  examDraft.reconcile(examState);
  seenExamState=examSignature(examState);
  const current=examState.current;
  const examSet=catalogueById.get(id);
  const currentSetId=current && (examState.ok || catalogueById.has(current.setId)) ? current.setId
    : catalogueById.has(examState.lastActiveSetId) ? examState.lastActiveSetId : null;
  const blocked=examStateIsBlocked(examState);
  if(blocked||review||isExamSet(examSet))page.replaceChildren();
  navigation.hidden=blocked;
  page.hidden=false;
  setCurrentCourseNavigation(navigation,...courseNavPosition(route));
  if(blocked&&(review||(currentSetId?currentSetId!==id:!isExamSet(examSet)))){
    const h=dual('h2','Probeprüfung','模拟考试');
    page.replaceChildren(h,examHelpBlocked(),link('Zur Probeprüfung','返回模拟考试',examRoute(currentSetId??'pruefungstraining-gesamt')));
    if(move)focus(h);
    return;
  }
  if(route.invalidReview){
    const h=dual('h2','Diese Nachbereitung ist nicht verfügbar.','此复盘链接不可用。');
    page.replaceChildren(h,link('Zum Prüfungstraining','查看考试练习','#pruefungen'));
    if(move)focus(h);
    return;
  }
  if(current||review||isExamSet(examSet)){
    if(!isExamSet(examSet)){
      page.replaceChildren(dual('p','Dieses Prüfungstraining ist nicht verfügbar.','此考试练习不可用。'));
      if(current)page.append(btn('Versuch abbrechen','终止考试',async()=>{
        const result=await examAttempts.abort(current);
        if(result.ok)location.hash='#ueben';
        else if(result.reason==='coordination'){if(!page.querySelector('[role=status]'))page.append(examCoordinationUnavailable());}
        else void show();
      }));
      else page.append(link('Zum Prüfungstraining','查看考试练习','#ueben'));
      return;
    }
    page.replaceChildren(dual('p','Prüfungstraining lädt …','正在加载考试练习…'));
    try{
      const attempt=review?completedExam(id,storage):null;
      const entries=review&&!attempt||!examState.ok?[]:await loadSet(examSet);
      const fingerprint=entries.length?await examSetFingerprint(entries):null;
      if(n!==generation)return;
      if(examSignature(examAttempts.snapshot())!==seenExamState){void show(move);return;}
      if(review){
        const reviewed=completedExam(id,storage);
        renderExamReview(page,{set:examSet,entries,fingerprint,attempt:reviewed,key,mediaFig,move,dispose:screen,
          allowed:()=>n===generation&&(reviewed
            ? completedExam(id,storage)?.id===reviewed.id
            : !examStateIsBlocked(examAttempts.snapshot()))});
      }
      else renderExamAttempt(page,{set:examSet,entries,fingerprint,state:examState,store:examAttempts,draft:examDraft,dispose:screen,mediaFig,move,redraw:()=>show()});
    }catch{
      if(n!==generation)return;
      const error=dual('p','Das Prüfungstraining konnte nicht geladen werden.','无法加载考试练习。');
      const retry=btn('Erneut laden','重新加载',()=>show());
      page.replaceChildren(error,retry);
      if(current)page.append(btn('Versuch abbrechen','终止考试',async()=>{
        const result=await examAttempts.abort(current);
        if(result.ok)location.hash='#ueben';
        else if(result.reason==='coordination'){if(!page.querySelector('[role=status]'))page.append(examCoordinationUnavailable());}
        else void show();
      }));
    }
    return;
  }
  // Ordinary routes may finish an await after an exam opened in another tab.
  // Re-read the existing shield before drawing any asynchronously loaded task.
  const ordinaryFrame=()=>{
    if(n!==generation)return false;
    if(examSignature(examAttempts.snapshot())!==seenExamState){void show(move);return false;}
    return true;
  };
  const sequenceContext=currentSequence(route,hash);
  if(route.page==='pruefungen'){
    renderCourseExams(page,{sets:catalogue.filter(isExamSet),examState,move});return;
  }
  if(route.page==='einstellungen'){
    const backup=createCourseSiteBackup({storage,examState:examAttempts.snapshot,
      examIds:new Set(catalogue.filter(isExamSet).map(set=>set.id))});
    renderCourseSettings(page,{backup,move,
      resetClock:stillHere=>withExamGuard(stillHere,()=>resetClockProgress(storage)),
      resetCourse:stillHere=>withExamGuard(stillHere,learningProgress.reset),
      resetExams:stillHere=>clearExamAttempts({storage,coordinate:operation=>withExamGuard(stillHere,operation)})});
    return;
  }
  if(['start','modul','fortschritt'].includes(route.page)){
    if(!menuIndex)page.replaceChildren(dual('p','Übersicht lädt …','正在加载概览…'));
    const index=await getMenuIndex();
    if(n!==generation)return;
    if(examSignature(examAttempts.snapshot())!==seenExamState){void show(move);return;}
    if(route.page==='modul'){
      if(!courseModuleViews.has(route.moduleId))courseModuleViews.set(route.moduleId,createCourseModuleViewState());
      renderCourseModule(page,{id:route.moduleId,index,move,state:courseModuleViews.get(route.moduleId)});if(!index)page.append(passiveRetry());return;
    }
    const snapshot=learningProgress.snapshot();
    const overview=index?courseOverview(index,snapshot):null;
    if(route.page==='start'){
      renderCourseStart(page,{overview,snapshot,catalogue:catalogueById,move,focusPractice:route.practice&&(move||initial)});
      if(!index)page.append(dual('p','Übersicht nicht verfügbar.','概览暂不可用。','hint'),passiveRetry());
      refreshVerbProgress(n,hash);return;
    }
    let clock=null;try{clock=clockSummary(readClockProgress(storage));}catch{}
    renderCourseProgress(page,{overview,clock,examState:examAttempts.snapshot(),move,fullRailSeries:isFullSequencePreview()});
    const settings=link('Einstellungen','设置','#einstellungen');
    settings.className='course-text-link';
    page.firstElementChild.append(settings);if(!index)page.append(passiveRetry());
    refreshVerbProgress(n,hash);return;
  }
  if(hash==='#ueben'){
    if(!practiceIndex)page.replaceChildren(dual('p','Übungsbereiche laden …','正在加载练习类别…'));
    const index=await getPracticeCatalog();
    if(!ordinaryFrame())return;
    const usable=index??(menuIndex?resolvePracticeFallback(menuIndex):null);
    if(usable){
      practiceViewState=practiceHistoryState(history.state,practiceViewState);
      const allowed=()=>n===generation&&hash===location.hash&&!page.hidden&&!examStateIsBlocked(examAttempts.snapshot());
      renderPracticeCatalog(page,{index:usable,state:practiceViewState,move,dispose:screen,allowed,
        remember:state=>rememberPracticeCatalog(history,state),retry:()=>show(false)});
    }else{
      directory('ueben',move);
      page.firstElementChild?.prepend(dual('p','Die neue Übungsauswahl ist vorübergehend nicht verfügbar. Originalpakete sind weiterhin erreichbar.',
        '新版练习目录暂不可用，仍可打开原练习包。','hint'),passiveRetry(),link('Prüfungen separat öffnen','单独进入考试练习','#pruefungen'));
    }
    return;
  }
  if(area==='lernweg'&&id===pilotId){
    const fullRailSeries=isFullSequencePreview();
    if(key)page.replaceChildren(dual('p',...(fullRailSeries?['Lernschritt lädt …','正在加载学习步骤…']:['Pilotschritt lädt …','正在加载试学步骤…'])));
    try{
      const step=await loadPilotStep(key,loadEntry);
      if(ordinaryFrame())renderPilot(page,{key,step,move,dispose:screen,renderEntry,trackEntry,sourceSet:id=>catalogueById.get(id),repeating:route.repeating,sequenceContext,fullRailSeries});
    }catch{
      if(ordinaryFrame())page.replaceChildren(
        dual('p',...(fullRailSeries?['Der Lernschritt konnte nicht geladen werden.','无法加载学习步骤。']:['Der Pilotschritt konnte nicht geladen werden.','无法加载试学步骤。'])),
        btn('Erneut laden','重新加载',()=>show()),
        link(...(fullRailSeries?['Zur Übersicht der Lernreihe','返回学习系列总览']:['Zur Pilotübersicht','返回试学目录']),'#lernweg/'+pilotId),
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
      if(ordinaryFrame())renderSkills(page,{path,step,stepId,move,dispose:screen,renderEntry,trackEntry,sourceSet:id=>catalogueById.get(id),repeating:route.repeating,sequenceContext,fullRailSeries:isFullSequencePreview()});
    }catch{
      if(ordinaryFrame())page.replaceChildren(
        dual('p','Der Lernschritt konnte nicht geladen werden.','无法加载学习步骤。'),
        btn('Erneut laden','重新加载',()=>show()),
        link('Zum Fähigkeitenbaum','返回技能树',skillsRoute()),
        link('Gezielt üben','专项练习','#ueben'));
    }
    return;
  }
  const entry=catalogue.find(s=>s.area===area&&s.id===id);
  if(!entry){
    if(id||(!['','#lernweg','#ueben'].includes(hash))){
      const h=dual('h2','Thema nicht gefunden','未找到此主题');
      page.replaceChildren(h,dual('p','Dieser Link führt zu keinem Thema.','此链接未指向任何主题。'),link('Alle Themen','所有主题','#'+area));if(move)focus(h);return;
    }
    if(area==='lernweg'&&!menuIndex){
      page.replaceChildren(dual('p','Übersicht lädt …','正在加载概览…'));
      await getMenuIndex();
      if(n!==generation)return;
      if(examSignature(examAttempts.snapshot())!==seenExamState){void show(move);return;}
    }
    directory(area,move);return;
  }
  if(!cache.has(entry.id)||(/\?modul=zahlen$/i.test(hash)&&!menuIndex))page.replaceChildren(dual('p','Thema lädt …','正在加载主题…'));
  try{
    const entries=await loadSet(entry);
    let numberIndex;
    if(/\?modul=zahlen$/i.test(hash))numberIndex=await getMenuIndex();
    if(n!==generation)return;
    if(examSignature(examAttempts.snapshot())!==seenExamState){void show(move);return;}
    item(area,entry,entries,hash,move,numberIndex,sequenceContext);
  }catch{if(ordinaryFrame())page.replaceChildren(dual('p','Dieses Thema konnte nicht geladen werden.','无法加载此主题。'),btn('Erneut laden','重新加载',()=>show()),link('Alle Themen','所有主题','#'+area));}
}
try {
  catalogue=validateCatalogue(await readJSON('inhalte/lernen/katalog.json',{recover:false}));
  catalogueById=new Map(catalogue.map(set=>[set.id,set]));
  async function refreshPassive(){
    const hash=location.hash,focused=document.activeElement;
    const focusedLink=page.contains(focused)&&focused.tagName==='A'
      ?{href:focused.getAttribute('href'),label:focused.textContent,labelId:focused.getAttribute('aria-labelledby')}:null;
    const practiceFocus=page.contains(focused)&&focused.id==='course-free-practice';
    await show(false);
    if(practiceFocus&&hash===location.hash&&document.activeElement===document.body){
      page.querySelector('#course-free-practice')?.focus({preventScroll:true});
    }
    if(focusedLink&&hash===location.hash&&document.activeElement===document.body){
      const replacement=[...page.querySelectorAll('a')].find(a=>a.getAttribute('href')===focusedLink.href&&(focusedLink.labelId?a.getAttribute('aria-labelledby')===focusedLink.labelId:a.textContent===focusedLink.label));
      replacement?.focus({preventScroll:true});
    }
  }
  window.addEventListener('storage',event=>{
    if(event.storageArea&&event.storageArea!==storage)return;
    learningProgress.observeLegacyChange(event);
    if(!passive())return;
    if(isLearningProgressKey(event.key)||event.key===CLOCK_PROGRESS_KEY)void refreshPassive();
    else if(isCourseVerbProgressKey(event.key))refreshVerbProgress();
  });
  window.addEventListener('hashchange',()=>show());
  window.addEventListener('pagehide',()=>{cleanup();examDraft.clear();writingDrafts.clear();page.hidden=true;navigation.hidden=true;});
  window.addEventListener('pageshow',e=>{
    if(e.persisted){if(passive())void refreshPassive();else void show(false);}
    else if(passive())refreshVerbProgress();
  });
  // Same-tab embedded navigation normally reloads or restores this page. On
  // focus, also recapture bytes after a same-tab import or a background edit.
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible'&&passive())refreshVerbProgress();
  });
  watchExamState(()=>{if(examSignature(examAttempts.snapshot())!==seenExamState)void show(false);});
  await show(false,{initial:true});
}catch{page.replaceChildren(dual('p','Lerninhalte konnten nicht geladen werden.','无法加载学习内容。'),btn('Erneut laden','重新加载',()=>location.reload()));}
