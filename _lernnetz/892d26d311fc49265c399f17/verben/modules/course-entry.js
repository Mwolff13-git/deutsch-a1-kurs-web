import {validInsightRoundId} from './verb-insights-model.js';

// Canonical course-side entry points. Unrecognized, repeated and mixed
// selections land on the normal start; the actual lesson catalog is authoritative.
export function resolveCourseEntry(search, verbs, grammar) {
  const params = new URLSearchParams(search);
  const values = [...params.getAll('verb'), ...params.getAll('grammatik')];
  if (!values.length) {
    const view=params.getAll('ansicht');
    return view.length===1&&view[0]==='grammatik'?{type:'basics'}:null;
  }
  if (values.length !== 1) return null;
  const id = values[0];
  if (id.length > 100 || !/^[\p{L}\p{M}\p{N}-]+$/u.test(id)) return null;
  if (params.has('verb') && verbs.has(id)) return {type:'verb',id};
  if (params.has('grammatik') && grammar.has(id)) return {type:'grammatik',id};
  return null;
}

export const resumeParameters=Object.freeze(['fortsetzen','resume-verb','resume-level']);
export const hasCourseResume=search=>{
  const params=new URLSearchParams(search);
  return resumeParameters.some(key=>params.has(key));
};

// Only the embedded Verben entry calls this parser. Unknown or conflicting
// parameters never fall through to a conventional verb/grammar launch.
export function resolveCourseResume(search,verbs){
  const p=new URLSearchParams(search);
  const mode=p.get('fortsetzen'),id=p.get('resume-verb'),level=p.get('resume-level');
  const count=mode==='level'?3:2;
  const retry=p.getAll('lernnetz-neu');
  if(retry.length>1||retry.length===1&&!/^\d{13}$/.test(retry[0]))return null;
  if([...p.keys()].some(k=>k!=='lernnetz-neu'&&!resumeParameters.includes(k))||
     [...p].length!==count+retry.length||p.getAll('fortsetzen').length!==1||
     p.getAll('resume-verb').length!==1||!verbs.has(id)||
     typeof id!=='string'||id.length>100||!/^[\p{L}\p{M}\p{N}-]+$/u.test(id))return null;
  if(mode==='level'&&p.getAll('resume-level').length===1&&['2','3'].includes(level))return {mode,id,level:Number(level)};
  if((mode==='guided'||mode==='mixed')&&level===null)return {mode,id};
  return null;
}

export function clearCourseResume(win){
  try{
    const url=new URL(win.location.href);
    for(const key of [...resumeParameters,'verb','grammatik','ansicht','lernnetz-neu'])url.searchParams.delete(key);
    win.history.replaceState(win.history.state,'',url.href);
  }catch{/* The same guarded entry can be retained if URL cleanup is denied. */}
}

export function restorableCourseRoute(entry,{epoch,verbs,grammar,guided,mixed,levels}) {
  if (!entry || entry.epoch!==epoch) return false;
  const {view,routeKey,exerciseView,manual,levelVerb,levelToken}=entry;
  if(view==='levelDay')return routeKey==='levelDay';
  if(view==='levelMenu')return verbs.has(levelVerb)&&levels?.verbs?.[levelVerb]?.l1===true&&routeKey==='level-menu:'+levelVerb;
  if(view==='levelSession')return verbs.has(levelVerb)&&levels?.active?.id===levelVerb&&
    validInsightRoundId(levelToken)&&
    levels.active.token===levelToken&&routeKey==='level-session:'+levelToken;
  if (['home','overview','practice','progress','application'].includes(view)) return routeKey===view;
  if (view==='legacy') {
    if (routeKey!=='legacy:'+exerciseView || typeof exerciseView!=='string') return false;
    return ['conj','gap','order','grammar','practice','practice-v17','test'].includes(exerciseView) ||
      (exerciseView.startsWith('depth:') && grammar.has(exerciseView.slice(6))) ||
      /^grammar:(all|v17-[1-8]|artikel|ort-zeit|pronomen|bitten)$/.test(exerciseView);
  }
  if (view!=='flow') return false;
  if (routeKey==='mixed') return !!mixed;
  if (routeKey==='guided') return !!guided && manual==null;
  const c=manual?.cursor;
  if (!c || !verbs.has(c.id) || !['card','task','feedback','review','reviewFeedback','contrast','contrastFeedback','dialogue','dialogueFeedback'].includes(c.kind)) return false;
  return routeKey==='free:'+c.id+':'+(c.kind==='card'?'card':'task');
}
