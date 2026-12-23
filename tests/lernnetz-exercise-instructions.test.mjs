import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {chineseExerciseInstruction as instruction} from '../modules/study/exercise-instructions-zh.js';
import {isExamSet} from '../modules/study/exam-network-policy.js';

const read=path=>JSON.parse(readFileSync(new URL('../inhalte/lernen/'+path,import.meta.url),'utf8'));
const catalogue=read('katalog.json').sets;
const rows=catalogue.flatMap(set=>read('sets/'+set.file).entries.map(entry=>[entry,set]));
function forEntry(setID,entryID){
  const row=rows.find(([entry,set])=>set.id===setID&&entry.id===entryID);
  assert.ok(row,'route exists');
  return instruction(...row);
}

test('every untranslated ordinary task has Chinese guidance, and no translated or exam task gets a duplicate hint',()=>{
  let regular=0;
  const counts={choice:0,listen:0,text:0,order:0,self:0};
  for(const [entry,set] of rows){
    const hint=instruction(entry,set);
    if(!isExamSet(set))regular++;
    if(isExamSet(set)||entry.zh?.trim()){
      assert.equal(hint,null,set.id+'/'+entry.id);
    }else{
      assert.match(hint,/\p{Script=Han}/u,set.id+'/'+entry.id);
      counts[entry.type]++;
    }
  }
  assert.equal(regular,1709);
  assert.deepEqual(counts,{choice:231,listen:217,text:39,order:36,self:76});
  const beginner=rows.filter(([entry,set])=>/^a1-m01-l0[1-4]$/.test(set.id));
  assert.equal(beginner.length,30);
  assert.ok(beginner.every(([entry,set])=>/\p{Script=Han}/u.test(entry.zh)&&instruction(entry,set)===null));
});

test('sentence ordering preserves the instructed opener, alternative starts and intended kind of sentence',()=>{
  assert.match(forEntry('finder-06','a1-alltag-f05'),/「Am Sonntag」开头。留意谁去拜访、谁被拜访/);
  assert.match(forEntry('finder-06','a1-alltag-f06'),/「Heute」或「Meine Schwester」开头.*句末/);
  assert.match(forEntry('finder-24','a1-alltag-o06'),/问句.*「Von welchem Gleis」/);
  assert.match(forEntry('finder-28','a1-alltag-ab06'),/订购句.*先说要几张票/);
});

test('different interaction modes receive appropriate actionable Chinese instructions',()=>{
  assert.match(forEntry('finder-08','a1-alltag-r03'),/哪项.*收费/);
  assert.equal(forEntry('a1-m01-l01','m01-l01-read'),null);
  assert.match(rows.find(([entry,set])=>set.id==='a1-m01-l01'&&entry.id==='m01-l01-read')[0].zh,/名字/);
  assert.match(forEntry('finder-01','a1-alltag-e04'),/金额.*逗号/);
  assert.match(forEntry('finder-02','a1-alltag-t02'),/时间.*冒号/);
  assert.match(forEntry('finder-03','a1-alltag-w04'),/只填写站台号码/);
  assert.match(forEntry('finder-41','a1-d-h2-01'),/判断.*一致/);
  assert.match(forEntry('finder-41','a1-d-l1-01'),/阅读材料后判断/);
  assert.match(forEntry('a1-m11-l03','m11-l03-review'),/地点/);
  assert.match(forEntry('finder-08','a1-alltag-r05'),/过去分词/);
  assert.match(forEntry('finder-41','a1-d-w1-02'),/订票单.*票数.*日期.*邮箱/);
  assert.match(forEntry('finder-41','a1-d-w2-01'),/30 词.*哪天到.*住几晚.*早餐.*称呼和落款/);
  assert.equal(forEntry('a1-m01-l03','m01-l03-review-write-1'),null);
  assert.match(rows.find(([entry,set])=>set.id==='a1-m01-l03'&&entry.id==='m01-l03-review-write-1')[0].zh,/分别填写名、姓/);
  assert.match(forEntry('special-m07-l02-room-gap','special-m07-l02-room-gap-1'),/介词和冠词合在一起/);
});

test('the hint has no access to solution-bearing data, even for typed answers and writing',()=>{
  for(const [original,set] of rows){
    const entry={id:original.id, type:original.type, skill:original.skill, zh:original.zh, prompt:original.prompt,
      listeningSelfCheck:original.listeningSelfCheck};
    for(const key of ['answers','fields','options','correct','solution','solutionZh','transcript','passage','passageZh','feedback','criteria','model','examples']){
      if(Object.hasOwn(original,key))Object.defineProperty(entry,key,{get(){throw Error('Hint consulted '+key);}});
    }
    assert.equal(instruction(entry,set),instruction(original,set));
  }
  const missing={type:'listen',prompt:'Welches Wort hören Sie?'};
  assert.equal(instruction(missing,{id:'beispiel',track:'pruefung'}),null);
  assert.equal(instruction(missing,{id:'pruefungstraining-modell-y'}),null);
  assert.equal(instruction({...missing,zh:'你听到了哪个词？'},{id:'ordinary'}),null);
});
