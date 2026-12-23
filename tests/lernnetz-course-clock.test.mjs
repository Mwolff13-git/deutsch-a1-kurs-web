import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {clockExpressions,adjustTime} from '../uhr/modules/free-clock-model.js';
import {validateContent} from '../uhr/modules/clock-model.js';
import {voiceClip} from '../uhr/modules/free-clock-audio.js';
import {CLOCK_PROGRESS_KEY,CLOCK_LESSON_IDS,readClockProgress,validateClockProgress,resetClockProgress,clockSummary} from '../modules/study/course-clock-progress.js';
import {resolveNumberGroups} from '../modules/study/course-number-groups.js';
import {resolveCourseIndex,courseRoute,moduleDefinitions} from '../modules/study/course-dashboard-model.js';
const json=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url)));
test('all 14 exact clock lessons and all 4442 variants retain approved exact audio paths',async()=>{
 const module=await json('uhr/inhalte/module.json'),media=await json('uhr/medien/manifest.json');
 const lessons=await Promise.all(module.modules[0].lessons.map(p=>json('uhr/inhalte/'+p)));
 assert.equal(lessons.length,14);
 assert.deepEqual(lessons.map(l=>l.id),CLOCK_LESSON_IDS);
 assert.deepEqual(validateContent({version:1,lessons},media),[]);
 const raw=await readFile(new URL('../uhr/medien/freie-uhr/index.json',import.meta.url));const index=JSON.parse(raw);
 const git=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
 assert.equal(git,'f263daf82fdcf8a966f70daa558f95f2575d06ef');
 const files=new Set();let count=0;
 for(let h=0;h<24;h++)for(let m=0;m<60;m++)for(const expression of clockExpressions(h,m)){
  const url=voiceClip(index,expression.text);assert.ok(url,expression.text);
  assert.ok(url.startsWith('https://mwolff13-git.github.io/deutsch-a1-web/medien/freie-uhr/'));files.add(url);count++;
 }
 assert.equal(count,4442);assert.equal(files.size,3674);
 assert.deepEqual(adjustTime(23,59,1),{hour:0,minute:0});
 assert.ok(clockExpressions(0,0).some(v=>v.text==='vierundzwanzig Uhr'));
 assert.ok(!clockExpressions(0,1).some(v=>v.text==='vierundzwanzig Uhr'));
 assert.equal(voiceClip({byText:{x:'../private.mp3'}},'x'),null);
});
test('native clock and independent numbers tiles use real canonical routes, no duplicate or new score IDs',async()=>{
 const cat=await json('inhalte/lernen/katalog.json'),menu=await json('inhalte/lernen/kursmenue.json');
 const index=resolveCourseIndex(menu,new Map(cat.sets.map(x=>[x.id,x])));
 const rows=resolveNumberGroups(index).flatMap(g=>g.rows);
 assert.equal(rows.length,65);assert.equal(new Set(rows.map(r=>r.key)).size,65);
 assert.ok(rows.every(r=>r.href==='#'+r.set.area+'/'+r.key));
 assert.equal(courseRoute('#modul/zahlen').moduleId,'zahlen');
 assert.equal(moduleDefinitions.find(x=>x.id==='uhrzeit').href,'./uhr/');
});
test('clock stats validate exact IDs and bound count; isolated reset leaves original clock and course untouched',()=>{
 const data=new Map([['deutsch-a1-web.clock.v1','keep'],['course','keep'],[CLOCK_PROGRESS_KEY,JSON.stringify({version:1,lessons:{'halb-acht':{attempts:3,correct:2}}})]]);
 const storage={getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k)};
 assert.deepEqual(clockSummary(readClockProgress(storage)),{answered:1,attempts:3,correct:2});
 for(const lessons of [{unknown:{attempts:1,correct:1}},{'halb-acht':{attempts:1,correct:2}}, {'halb-acht':{attempts:1e9,correct:0}}])assert.throws(()=>validateClockProgress({version:1,lessons}));
 assert.ok(resetClockProgress(storage).ok);assert.equal(data.get('deutsch-a1-web.clock.v1'),'keep');assert.equal(data.get('course'),'keep');
});
