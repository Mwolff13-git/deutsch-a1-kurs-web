export const CLOCK_PROGRESS_KEY='a1-kurs:uhr:deutsch-a1-web.clock.v1';
export const CLOCK_LESSON_IDS=Object.freeze(['uhr-volle-stunden','uhr-stunden-minuten','uhr-sieben-neunzehn','uhr-vor-nach','halb-acht','viertel-vor-acht','uhr-rund-um-halb','uhr-tageszeiten','uhr-zeit-im-satz','uhr-ungefaehr','uhr-zeitraeume','uhr-regional','uhr-unterwegs','uhr-wiederholung']);
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function validateClockProgress(x){
 if(!plain(x)||Object.keys(x).sort().join(',')!=='lessons,version'||x.version!==1||!plain(x.lessons))throw Error('Invalid clock progress');
 const lessons=Object.create(null);
 for(const [id,v] of Object.entries(x.lessons)){
  if(!CLOCK_LESSON_IDS.includes(id)||!plain(v)||Object.keys(v).sort().join(',')!=='attempts,correct'||![v.attempts,v.correct].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000)||v.correct>v.attempts)throw Error('Invalid clock lesson');
  lessons[id]={attempts:v.attempts,correct:v.correct};
 }
 return {version:1,lessons};
}
export function readClockProgress(storage){
 const raw=storage.getItem(CLOCK_PROGRESS_KEY);
 return validateClockProgress(raw===null?{version:1,lessons:{}}:JSON.parse(raw));
}
export function clockSummary(progress){
 return Object.values(progress.lessons).reduce((s,v)=>({answered:s.answered+Number(v.attempts>0),attempts:s.attempts+v.attempts,correct:s.correct+v.correct}),{answered:0,attempts:0,correct:0});
}
export function resetClockProgress(storage){
 try {storage.removeItem(CLOCK_PROGRESS_KEY);return storage.getItem(CLOCK_PROGRESS_KEY)===null?{ok:true}:{ok:false,reason:'storage'};}catch{return {ok:false,reason:'storage'};}
}
