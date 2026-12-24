import {examStateIsBlocked, readExamState, watchExamState} from './exam-attempts.js';
import {dual, focus} from './components.js';

const notice = document.querySelector('[data-exam-shield]');
const courseHome = notice.dataset.course;
let previous;
function sync() {
  const state = readExamState();
  const attempt = examStateIsBlocked(state) ? state.current?.setId ?? state.lastActiveSetId ?? 'pruefungstraining-gesamt' : null;
  if (previous && !attempt) {
    location.reload();
    return;
  }
  document.body.toggleAttribute('data-exam-blocked', Boolean(attempt));
  notice.hidden = !attempt;
  if (attempt) {
    for (const audio of document.querySelectorAll('[data-exam-content] audio')) audio.pause();
    globalThis.A1Legacy?.stop();
    if (attempt !== previous) {
      const heading = dual('h1', 'Probeprüfung', '模拟考试');
      const message = dual('p', 'Lernhilfen sind bis zur Abgabe oder zum Abbruch der Probeprüfung gesperrt.',
        '在提交或终止模拟考试之前，学习辅助功能暂不可用。');
      const resume = dual('a', 'Zur Probeprüfung', '返回模拟考试');
      resume.href = `${courseHome}#ueben/${attempt}`;
      notice.replaceChildren(heading, message, resume);
      focus(heading);
    }
  }
  previous = attempt;
}

globalThis.addEventListener('pagehide', () => {
  document.body.setAttribute('data-exam-blocked', '');
});
watchExamState(sync);
sync();
