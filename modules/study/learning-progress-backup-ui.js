import {btn, dual, focus, node} from './components.js?v=skills-site3';

const maxFileBytes = 2 * 1024 * 1024;

export function courseProgressControls(progress, onChange, {resetExam} = {}) {
  const panel = node('details', null, 'panel');
  panel.append(dual('summary', 'Lernstand im Kursteil', '课程学习进度'));
  const controls = node('div', null, 'controls');
  const input = node('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.hidden = true;
  const status = node('p');
  status.setAttribute('role', 'status');
  const confirmation = node('section', null, 'study-area');
  confirmation.hidden = true;
  const confirmationText = node('div');
  const confirmationButtons = node('div', null, 'controls');
  confirmation.append(confirmationText, confirmationButtons);
  let selection = 0;

  function announce(de, zh) {
    status.replaceChildren(dual('span', de, zh));
  }

  function clearConfirmation() {
    selection++;
    input.value = '';
    confirmation.hidden = true;
    confirmationText.replaceChildren();
    confirmationButtons.replaceChildren();
  }

  function confirm({title, text, action, run, origin}) {
    const heading = dual('h3', ...title);
    confirmationText.append(heading, dual('p', ...text));
    const abort = btn('Abbrechen', '取消', () => {
      clearConfirmation();
      origin.focus();
    });
    const accept = btn(...action, () => {
      clearConfirmation();
      origin.focus();
      run();
    });
    confirmationButtons.append(abort, accept);
    confirmation.hidden = false;
    focus(heading);
  }

  function exportBackup() {
    clearConfirmation();
    let url;
    let download;
    try {
      const backup = progress.exportBackup();
      if (!backup.ok) throw Error(backup.reason);
      url = URL.createObjectURL(new Blob([backup.json], {type:'application/json'}));
      download = node('a');
      download.href = url;
      download.download = backup.filename;
      download.hidden = true;
      panel.append(download);
      download.click();
      if (backup.warnings.length) {
        announce('Die lesbaren Lernstände wurden exportiert.', '已导出可以读取的学习进度。');
      } else {
        announce('Der Export wurde gestartet.', '已开始导出。');
      }
    } catch {
      announce('Der Lernstand konnte nicht exportiert werden.', '无法导出学习进度。');
    } finally {
      download?.remove();
      if (url) setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  }

  const exportButton = btn('Lernstand exportieren', '导出学习进度', exportBackup);
  const importButton = btn('Lernstand importieren', '导入学习进度', () => {
    clearConfirmation();
    status.replaceChildren();
    input.click();
  });
  const resetButton = btn('Lernstand zurücksetzen', '重置学习进度', () => {
    clearConfirmation();
    status.replaceChildren();
    confirm({
      title: ['Lernstand im Kursteil zurücksetzen?', '要重置课程学习进度吗？'],
      text: resetExam
        ? ['Übungsergebnisse, gespeicherte Übungsfolgen und der Prüfungsstand einschließlich gespeicherter Antworten werden auf diesem Gerät gelöscht.',
          '此设备上的练习结果、已保存的练习流程以及考试进度和答案将被删除。']
        : ['Alle Übungsergebnisse und gespeicherten Übungsfolgen im Kursteil werden auf diesem Gerät gelöscht.',
          '此设备上的课程练习结果和已保存的练习流程将被删除。'],
      action: ['Kursteil zurücksetzen', '重置课程进度'],
      origin: resetButton,
      run: () => {
        const result = progress.reset();
        if (result.ok) onChange();
        function showResult(exam) {
          resetButton.disabled = false;
          if (!result.ok && !exam.ok) {
            announce('Lernstand und Prüfungsstand konnten nicht zurückgesetzt werden.', '无法重置学习进度和考试进度。');
          } else if (!result.ok) {
            announce('Der Lernstand konnte nicht zurückgesetzt werden.', '无法重置学习进度。');
          } else if (!exam.ok) {
            announce('Der Lernstand wurde zurückgesetzt. Der Prüfungsstand konnte nicht zurückgesetzt werden.',
              '已重置学习进度，但无法重置考试进度。');
          } else if (result.warnings?.length) {
            announce('Die Anzeige wurde zurückgesetzt. Alte Browserdaten konnten nicht vollständig gelöscht werden.',
              '显示的学习进度已重置，但无法完全删除旧的浏览器数据。');
          } else {
            announce('Der Lernstand im Kursteil wurde zurückgesetzt.', '课程学习进度已重置。');
          }
        }
        if (!resetExam) return showResult({ok:true});
        resetButton.disabled = true;
        return Promise.resolve().then(resetExam).then(showResult, () => showResult({ok:false}));
      },
    });
  });

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    clearConfirmation();
    if (!file) return;
    if (!file.size || file.size > maxFileBytes) {
      announce('Wähle eine Sicherungsdatei bis 2 MiB.', '请选择不超过 2 MiB 的备份文件。');
      return;
    }
    const ticket = selection;
    let json;
    try {
      json = await file.text();
    } catch {
      if (ticket === selection) announce('Die Datei konnte nicht gelesen werden.', '无法读取文件。');
      return;
    }
    if (ticket !== selection) return;
    const preview = progress.previewImport(json);
    if (!preview.ok) {
      if (preview.reason === 'storage') {
        announce('Der Lernstand ist derzeit nicht verfügbar.', '暂时无法读取学习进度。');
      } else {
        announce('Die Datei enthält keine gültige Sicherung des Kursteils.', '这不是有效的课程备份文件。');
      }
      return;
    }
    confirm({
      title: ['Lernstand zusammenführen?', '要合并学习进度吗？'],
      text: [`Die Sicherung enthält ${preview.total} Einträge. ${preview.changes} können übernommen werden. Je Aufgabe zählt der jüngere Stand.`,
        `备份中有 ${preview.total} 条记录，其中 ${preview.changes} 条可导入。每道题保留较新的记录。`],
      action: ['Sicherung zusammenführen', '合并备份'],
      origin: importButton,
      run: () => {
        const result = progress.importBackup(json);
        if (result.ok) {
          onChange();
          announce(`Die Zusammenführung hat ${result.changes} Einträge übernommen.`, `已导入 ${result.changes} 条记录。`);
        } else {
          announce('Der Lernstand konnte nicht importiert werden.', '无法导入学习进度。');
        }
      },
    });
  });

  controls.append(exportButton, importButton, resetButton, input);
  panel.append(controls, status, confirmation);
  return panel;
}
