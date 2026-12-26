import {networkReturnHref,carryCourseNavigation} from './network-return-route.js';

export const navDestinations = [
  ['start', 'Start', '首页', '#start'],
  ['lernweg', 'Lernweg', '学习路径', '#lernweg'],
  ['lernnetz', 'Lernnetz', '学习网络', 'faehigkeiten-baum.html'],
  ['fortschritt', 'Fortschritt', '学习进度', '#fortschritt'],
];

const icons = {
  start: 'M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z',
  lernweg: 'M3 6h3m4 0h11M3 12h3m4 0h11M3 18h3m4 0h11',
  lernnetz: 'M12 3a3 3 0 1 0 .001 6A3 3 0 0 0 12 3ZM5 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm14 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM10.6 8.6 6.4 15.4m7-6.8 4.2 6.8M8 18h8',
  fortschritt: 'M3 20h18M6 16v-4m6 4V4m6 12V8',
  wortschatz: 'M3 4h7a2 2 0 0 1 2 2v14a3 3 0 0 0-3-3H3zm18 0h-7a2 2 0 0 0-2 2v14a3 3 0 0 1 3-3h6z',
  verben: 'M4 5h16M4 12h16M4 19h16M9 5v14m6-14v14',
  grammatik: 'M4 5h16M4 10h11M4 15h16M4 20h11',
  uhrzeit: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2',
  zahlen: 'M8 3 5 21m7-18L9 21M3 9h18M2 15h18',
  hoeren: 'M3 13v-1a9 9 0 0 1 18 0v1m-18 0h4v7H5a2 2 0 0 1-2-2zm18 0h-4v7h2a2 2 0 0 0 2-2z',
  satzbau: 'M3 4h7v7H3zm11 0h7v7h-7zM3 15h7v5H3zm11 0h7v5h-7z',
  lesen: 'M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5',
  schreiben: 'm4 16-1 5 5-1L21 7l-4-4zM14 6l4 4',
  pruefungen: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h7',
  ueben: 'm3 6 2 2 4-4m3 2h9M3 12l2 2 4-4m3 2h9m-18 6 2 2 4-4m3 2h9',
  einstellungen: 'M4 7h16M4 12h16M4 17h16M9 4v6m6-1v6m-6-1v6',
  weiter: 'm9 6 6 6-6 6',
};
export function courseIcon(name){
  const ns='http://www.w3.org/2000/svg', svg=document.createElementNS(ns,'svg');
  svg.setAttribute('class','course-icon');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',icons[name]);
  svg.append(path);
  return svg;
}
function caption(text,lang){
  const span=document.createElement('span');
  span.lang=lang;
  span.textContent=text;
  return span;
}
export function mountCourseNavigation(nav,{base=nav.dataset.courseBase}={}){
  if(!nav)return;
  if(!nav.children.length) for(const [id,de,zh,path] of navDestinations){
    const a=document.createElement('a');
    a.dataset.courseLink=id;
    const href=base==='.'&&path.startsWith('#') ? path : (base==='.'?'./':base)+path;
    const resolve=()=>id==='lernnetz'?networkReturnHref(href):carryCourseNavigation(href);
    a.href=resolve();
    // A/B can change with history.replaceState after navigation was mounted.
    a.addEventListener('click',()=>{a.href=resolve();});
    a.append(courseIcon(id),caption(de,'de'),caption(zh,'zh-Hans'));
    nav.append(a);
  }
  setCurrentCourseNavigation(nav,nav.dataset.courseCurrent,!nav.hasAttribute('data-course-section'));
}
export function setCurrentCourseNavigation(nav,current,exact=true){
  for(const a of nav?.children??[]){
    if(!a.dataset.courseLink)continue;
    if(a.dataset.courseLink===current)a.setAttribute('aria-current',exact?'page':'location');
    else a.removeAttribute('aria-current');
  }
}
if(typeof document!=='undefined'){
  for(const nav of document.querySelectorAll('[data-course-nav]'))mountCourseNavigation(nav);
}
