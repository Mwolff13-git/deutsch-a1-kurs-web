import {btn,dual,focus,node} from './components.js';
import {MAX_SITE_BACKUP_BYTES} from './course-site-backup.js';

const description={
  backup:['Die Datei enthält keine gültige Lernstandssicherung.','文件不是有效的学习进度备份。'],
  exam:['Beende oder verlasse zuerst die laufende Probeprüfung.','请先完成或退出正在进行的模拟考试。'],
  changed:['Der Lernstand hat sich seit der Vorschau geändert. Bitte wähle die Datei erneut.','预览后学习进度已改变，请重新选择文件。'],
  catalogue:['Die Verben-Daten konnten nicht geladen werden.','无法加载动词数据。'],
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
export function renderCourseSettings(page,{backup,resetCourse,resetExams,move}){
  const view=node('section',null,'course-home'), heading=dual('h2','Einstellungen','设置','course-screen-heading');
  const panel=node('section',null,'panel study-area');
  const input=node('input');
  input.type='file';input.accept='.json,application/json';input.hidden=true;
  const status=node('p');status.setAttribute('role','status');
  const preview=node('section',null,'study-area');
  preview.hidden=true;
  let selection=0,busy=false;
  const here=()=>view.isConnected&&location.hash==='#einstellungen';
  const announce=(de,zh)=>status.replaceChildren(dual('span',de,zh));
  const error=reason=>announce(...(description[reason]??description.storage));
  const clear=()=>{
    selection++;input.value='';preview.replaceChildren();preview.hidden=true;
  };
  const run=async (operation,after)=>{
    if(busy||!here())return;
    busy=true;panel.setAttribute('aria-busy','true');
    try{const result=await operation();if(here())after(result);}
    catch{if(here())error('storage');}
    finally{busy=false;panel.removeAttribute('aria-busy');}
  };
  function confirm(text,lines,action,origin,operation,after){
    const prompt=dual('h3',...text);
    const actions=node('div',null,'controls');
    actions.append(btn('Abbrechen','取消',()=>{clear();origin.focus();}),
      btn(...action,()=>{clear();origin.focus();void run(operation,after);},'primary'));
    preview.replaceChildren(prompt,...lines.map(copy=>dual('p',...copy)),actions);
    preview.hidden=false;focus(prompt);
  }
  const save=btn('Lernstand exportieren','导出学习进度',()=>{
    if(busy)return;
    clear();
    void run(backup.exportBackup,result=>{
      if(!result.ok)return error(result.reason);
      let url, link;
      try {
        url=URL.createObjectURL(new Blob([result.json],{type:'application/json'}));
        link=node('a');link.href=url;link.download=result.filename;link.hidden=true;
        view.append(link);link.click();
        announce('Export gestartet. Die Datei bleibt bei dir.','已开始导出，文件仅保存在你的设备上。');
      } finally {
        link?.remove();
        if(url)setTimeout(()=>URL.revokeObjectURL(url),30000);
      }
    });
  });
  const choose=btn('Lernstand importieren','导入学习进度',()=>{
    if(busy)return;
    clear();status.replaceChildren();input.click();
  });
  input.addEventListener('change',async()=>{
    const file=input.files?.[0];
    clear();
    if(!file||busy)return;
    if(!file.size||file.size>MAX_SITE_BACKUP_BYTES)return error('size');
    const ticket=selection;
    const result=await readFileText(file).then(json=>backup.previewImport(json)).catch(()=>({ok:false,reason:'storage'}));
    if(!here()||ticket!==selection||busy)return;
    if(!result.ok)return error(result.reason);
    const lines=[];
    if(result.course!==null)lines.push(
      ['Kurs: '+result.course+' Einträge in der Datei. Übernommen werden nur fehlende oder neuere Ergebnisse.',
       '课程：备份文件包含 '+result.course+' 条记录，只导入缺少或较新的学习结果。']);
    if(result.verbs!==null)lines.push(
      ['Verben: '+result.verbs+' gelernte Einträge in der Datei. Der bisherige Stand der integrierten Verben wird ersetzt. Exportiere ihn zuerst, wenn du ihn behalten möchtest.',
       '动词：备份文件包含 '+result.verbs+' 个已学习的条目。导入会替换此设备上的动词进度。如需保留，请先导出。']);
    confirm(['Lernstand importieren?','要导入学习进度吗？'],lines,
      ['Import bestätigen','确认导入'],choose,()=>result.apply(here),outcome=>{
        if(!outcome.ok)return error(outcome.reason);
        announce('Lernstand importiert.','学习进度已导入。');
      });
  });
  const reset=btn('Kurs-Lernstand zurücksetzen','重置课程进度',()=>{
    if(busy)return;
    clear();
    confirm(['Kurs-Lernstand zurücksetzen?','要重置课程学习进度吗？'],
      [['Kursübungen und gespeicherte Übungsfolgen auf diesem Gerät werden gelöscht. Verben und Prüfungen bleiben unverändert.',
        '此设备上的课程练习记录和已保存的练习流程将被删除，动词和模拟考试进度不变。']],
      ['Kurs-Lernstand löschen','清除课程进度'],reset,()=>resetCourse(here),result=>result.ok?
        announce('Der Kurs-Lernstand wurde zurückgesetzt.','课程进度已重置。'):error(result.reason));
  });
  const exam=btn('Prüfungsergebnisse zurücksetzen','重置模拟考试结果',()=>{
    if(busy)return;
    clear();
    confirm(['Prüfungsergebnisse zurücksetzen?','要重置模拟考试结果吗？'],
      [['Nur die lokal gespeicherten Ergebnisse der Probeprüfungen werden gelöscht.',
        '只删除此设备上已保存的模拟考试结果。']],
      ['Prüfungsergebnisse löschen','清除模拟考试结果'],exam,()=>resetExams(here),result=>result.ok?
        announce('Die Prüfungsergebnisse wurden zurückgesetzt.','模拟考试结果已重置。'):error(result.reason));
  });
  const back=dual('a','Zum Fortschritt','返回学习进度','course-text-link');back.href='#fortschritt';
  const controls=node('div',null,'controls');controls.append(save,choose,input);
  const resetActions=node('div',null,'controls');resetActions.append(reset,exam);
  panel.append(dual('h3','Lernstand sichern','备份学习进度'),
    dual('p','Eine Datei für den Kurs, die integrierten Verben und ihre Grammatikübungen. Prüfungsergebnisse und eigenständige Webseiten sind nicht enthalten.',
      '一份文件备份课程、内置动词和相关语法练习，不包含模拟考试结果或独立网站上的进度。'),
    controls,dual('h3','Zurücksetzen','重置进度'),resetActions,status,preview);
  view.append(back,heading,panel);page.replaceChildren(view);
  if(move)focus(heading);
}
