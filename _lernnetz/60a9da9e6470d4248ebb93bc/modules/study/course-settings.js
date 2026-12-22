import {btn,dual,focus,node} from './components.js';
import {MAX_SITE_BACKUP_BYTES} from './course-site-backup.js';

const description={
  backup:['Die Datei enthält keine gültige Lernstandssicherung.','文件不是有效的学习进度备份。'],
  exam:['Beende oder verlasse zuerst die laufende Probeprüfung.','请先完成或退出正在进行的模拟考试。'],
  changed:['Der Lernstand hat sich seit der Vorschau geändert. Bitte wähle die Datei erneut.','预览后学习进度已改变，请重新选择文件。'],
  catalogue:['Die Verben-Daten konnten nicht geladen werden.','无法加载动词数据。'],
  'course-storage':['Der gespeicherte Kurs-Lernstand ist nicht lesbar. Es wurde keine Datei erstellt.',
    '无法读取已保存的课程进度，未创建文件。'],
  'verb-storage':['Der gespeicherte Verben-Lernstand ist nicht vollständig lesbar. Es wurde keine Datei erstellt.',
    '无法完整读取已保存的动词进度，未创建文件。'],
  coordination:['Speichern ist in diesem Browser gerade nicht möglich.','此浏览器目前无法保存。'],
  rollback:['Speichern und vollständiges Wiederherstellen sind fehlgeschlagen. Bitte prüfe den Lernstand.','保存与完整恢复失败，请检查学习进度。'],
  size:['Die Datei ist leer oder größer als 4 MiB.','文件为空或超过 4 MiB。'],
  storage:['Der Lernstand konnte nicht gelesen oder gespeichert werden.','无法读取或保存学习进度。'],
};
function readFileText(file){
  if(typeof file.text==='function')return file.text();
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=reader.onabort=()=>reject(reader.error);
    reader.readAsText(file,'UTF-8');
  });
}
export function importScopeCopy(result){
  const lines=[];
  if(result.course!==null)lines.push(
    ['Kurs: '+result.course+' Einträge in der Datei. Übernommen werden nur fehlende oder neuere Ergebnisse.',
     '课程：备份文件包含 '+result.course+' 条记录，只导入缺少或较新的学习结果。']);
  else lines.push(['Keine Kursdaten in dieser Datei. Der Kurs-Lernstand bleibt unverändert.',
    '此文件不含课程数据，原课程进度不会改变。']);
  if(result.verbs!==null)lines.push(
    ['Verben: '+result.verbs+' gelernte Einträge in der Datei. Der bisherige Stand der integrierten Verben wird ersetzt. Exportiere ihn zuerst, wenn du ihn behalten möchtest.',
     '动词：备份文件包含 '+result.verbs+' 个已学习的条目。导入会替换此设备上的动词进度。如需保留，请先导出。']);
  else lines.push(['Keine Verben in dieser Datei. Der Verben-Lernstand bleibt unverändert.',
    '此文件不含动词进度，原动词进度不会改变。']);
  return lines;
}
export function importOutcomeCopy(result){
  const n=result.course;
  return [n===null?['Kurs-Lernstand unverändert.','课程进度未改变。']:
    [n===1?'Kurs: 1 Übungseintrag wurde geändert.':'Kurs: '+n+' Übungseinträge wurden geändert.',
     '课程：已更新 '+n+' 条练习记录。'],
    result.verbs===null?['Verben-Lernstand unverändert.','动词进度未改变。']:
      ['Verben: Lernstand übernommen ('+result.verbs+(result.verbs===1?' gelernter Eintrag':' gelernte Einträge')+' in der Datei).',
       '动词：已导入动词进度，备份中有 '+result.verbs+' 个已学习的条目。']];
}
const pendingCopy={
  export:['Lernstand wird für den Export geprüft …','正在检查要导出的学习进度…'],
  preview:['Datei wird gelesen und geprüft …','正在读取并检查备份文件…'],
  import:['Lernstand wird importiert …','正在导入学习进度…'],
  reset:['Lernstand wird zurückgesetzt …','正在重置学习进度…'],
};
export function renderCourseSettings(page,{backup,resetCourse,resetExams,move}){
  const view=node('section',null,'course-home'), heading=dual('h2','Einstellungen','设置','course-screen-heading');
  const panel=node('section',null,'panel study-area');
  const input=node('input');
  input.type='file';input.accept='.json,application/json';input.hidden=true;
  const status=node('div',null,'course-settings-status');
  status.setAttribute('role','status');status.setAttribute('aria-atomic','true');
  const preview=node('section',null,'study-area');
  preview.hidden=true;
  let selection=0,busy=false;
  const here=()=>view.isConnected&&location.hash==='#einstellungen';
  const announce=(de,zh)=>status.replaceChildren(dual('span',de,zh));
  const error=reason=>announce(...(description[reason]??description.storage));
  const clear=()=>{
    selection++;input.value='';preview.replaceChildren();preview.hidden=true;
  };
  // Keep the live status outside the busy groups.
  const setBusy=value=>{
    busy=value;
    for(const group of [controls,resetActions]){
      if(value)group.setAttribute('aria-busy','true');else group.removeAttribute('aria-busy');
    }
    for(const button of [save,choose,reset,exam]){
      if(value)button.setAttribute('aria-disabled','true');else button.removeAttribute('aria-disabled');
    }
    if(!value){status.removeAttribute('data-pending');status.replaceChildren();}
  };
  const run=async (kind,operation,after)=>{
    if(busy||!here())return;
    const ticket=selection,active=()=>here()&&ticket===selection;
    setBusy(true);status.setAttribute('data-pending','');announce(...pendingCopy[kind]);
    try{
      let result;
      try{result=await operation(active);}finally{setBusy(false);}
      if(active())after(result);
    }catch{if(active())error('storage');}
  };
  function confirm(text,lines,action,origin,kind,operation,after){
    const prompt=dual('h3',...text),ticket=selection;
    const actions=node('div',null,'controls');
    const valid=()=>!busy&&here()&&!preview.hidden&&ticket===selection;
    actions.append(btn('Abbrechen','取消',()=>{if(valid()){clear();origin.focus();}}),
      btn(...action,()=>{if(valid()){clear();origin.focus();void run(kind,operation,after);}},'primary'));
    preview.replaceChildren(prompt,...lines.map(copy=>dual('p',...copy)),actions);
    preview.hidden=false;focus(prompt);
  }
  function download(result){
    let url, link;
    try {
      url=URL.createObjectURL(new Blob([result.json],{type:'application/json'}));
      link=node('a');link.href=url;link.download=result.filename;link.hidden=true;
      view.append(link);link.click();
      if(result.scope==='course')announce(
        result.partialCourse?'Nur lesbare Kursdaten exportiert. Verben sind nicht enthalten.':'Kursdaten exportiert. Verben sind nicht enthalten.',
        result.partialCourse?'只导出了可读取的课程数据，不含动词进度。':'已导出课程数据，不含动词进度。');
      else if(result.partialCourse)announce(
        'Export gestartet. Die Sicherung enthält alle lesbaren Kursdaten und den Verben-Lernstand; einzelne alte Kursdaten waren nicht lesbar.',
        '已开始导出。备份包含可读取的课程记录和动词进度，部分旧课程记录无法读取。');
      else announce('Export gestartet. Die Datei bleibt bei dir.','已开始导出，文件仅保存在你的设备上。');
    } finally {
      link?.remove();
      if(url)setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
  }
  const save=btn('Lernstand exportieren','导出学习进度',()=>{
    if(busy||!here())return;
    clear();
    void run('export',()=>backup.exportBackup(),result=>{
      if(!result.ok)return error(result.reason);
      if(result.scope==='course'){
        const lines=[['Der Verben-Lernstand konnte nicht geprüft werden. Diese Datei enthält keine Verben-Daten. Dein bisheriger Verben-Lernstand bleibt unverändert.',
          '无法验证动词学习进度。此文件不含动词数据，原动词进度不会改变。']];
        if(result.partialCourse)lines.push(['Auch einige alte Kursdaten waren nicht lesbar.','部分旧课程记录也无法读取。']);
        confirm(['Nur Kursdaten exportieren?','只导出课程数据吗？'],lines,
          ['Nur Kursdaten exportieren','只导出课程数据'],save,'export',
          ()=>backup.mayStart()?result:{ok:false,reason:'exam'},
          ready=>ready.ok?download(ready):error(ready.reason));
        return;
      }
      download(result);
    });
  });
  const choose=btn('Lernstand importieren','导入学习进度',()=>{
    if(busy||!here())return;
    clear();status.replaceChildren();input.click();
  });
  input.addEventListener('change',()=>{
    if(busy||!here())return;
    const file=input.files?.[0];
    clear();
    if(!file)return;
    if(!file.size||file.size>MAX_SITE_BACKUP_BYTES)return error('size');
    void run('preview',active=>readFileText(file).then(json=>active()?backup.previewImport(json):null),result=>{
      if(!result.ok)return error(result.reason);
      confirm(['Lernstand importieren?','要导入学习进度吗？'],importScopeCopy(result),
        ['Import bestätigen','确认导入'],choose,'import',stillHere=>result.apply(stillHere),outcome=>{
          if(!outcome.ok)return error(outcome.reason);
          status.replaceChildren(...importOutcomeCopy(outcome).map(copy=>dual('p',...copy)));
        });
    });
  });
  const reset=btn('Kurs-Lernstand zurücksetzen','重置课程进度',()=>{
    if(busy||!here())return;
    clear();
    confirm(['Kurs-Lernstand zurücksetzen?','要重置课程学习进度吗？'],
      [['Der Kurs-Lernstand und die gespeicherten Übungsfolgen werden zurückgesetzt. Verben und Prüfungen bleiben unverändert.',
        '课程学习进度和已保存的练习流程将被重置。动词和模拟考试进度不变。']],
      ['Kurs-Lernstand zurücksetzen','重置课程进度'],reset,'reset',resetCourse,result=>{
        if(!result.ok)return error(result.reason);
        if(result.warnings?.includes('cleanup'))return announce(
          'Der Kurs-Lernstand wurde zurückgesetzt. Ältere Daten konnten nicht vollständig gelöscht werden und sind möglicherweise noch auf diesem Gerät gespeichert.',
          '课程学习进度已重置。旧数据未能完全删除，可能仍保存在此设备上。');
        announce('Der Kurs-Lernstand wurde zurückgesetzt.','课程进度已重置。');
      });
  });
  const exam=btn('Prüfungsergebnisse zurücksetzen','重置模拟考试结果',()=>{
    if(busy||!here())return;
    clear();
    confirm(['Prüfungsergebnisse zurücksetzen?','要重置模拟考试结果吗？'],
      [['Nur die lokal gespeicherten Ergebnisse der Probeprüfungen werden gelöscht.',
        '只删除此设备上已保存的模拟考试结果。']],
      ['Prüfungsergebnisse löschen','清除模拟考试结果'],exam,'reset',resetExams,result=>result.ok?
        announce('Die Prüfungsergebnisse wurden zurückgesetzt.','模拟考试结果已重置。'):error(result.reason));
  });
  const back=dual('a','Zum Fortschritt','返回学习进度','course-text-link');back.href='#fortschritt';
  const controls=node('div',null,'controls');controls.append(save,choose,input);
  const resetActions=node('div',null,'controls');resetActions.append(reset,exam);
  panel.append(dual('h3','Lernstand sichern','备份学习进度'),
    dual('p','Die Datei sichert deine Ergebnisse aus Kursübungen und deinen Lernstand für die integrierten Verben und ihre Grammatikübungen.',
      '此文件备份课程练习结果，以及内置动词和相关语法练习的学习进度。'),
    dual('p','Begonnene Kursübungsfolgen, die gespeicherte Startposition zum Weitermachen und Prüfungsergebnisse werden nicht in einen anderen Browser übertragen. Lernstände eigenständiger Webseiten sind ebenfalls nicht enthalten.',
      '已开始的课程练习流程、继续学习的位置和模拟考试结果不会导入其他浏览器。备份也不包含独立网站上的学习进度。'),
    controls,status,dual('h3','Zurücksetzen','重置进度'),resetActions,preview);
  view.append(back,heading,panel);page.replaceChildren(view);
  if(move)focus(heading);
}
