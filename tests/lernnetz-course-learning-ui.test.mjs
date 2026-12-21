import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bindWordTipDismissal,accuracyCopy,answerResultCopy} from '../modules/study/course-learning-ui.js';

function tip(){
  const listeners=new Map();
  const anchor={};
  const inside={};
  const outside={};
  const doc={
    activeElement:inside,
    addEventListener(name,fn,capture){listeners.set(name,{fn,capture});},
    removeEventListener(name,fn,capture){assert.deepEqual(listeners.get(name),{fn,capture});listeners.delete(name);}
  };
  let count=0,focused=0,handled=0;
  const button={isConnected:true,focus({preventScroll}){assert.equal(preventScroll,true);focused++;}};
  const holder={ownerDocument:doc,contains:element=>[anchor,inside,button].includes(element)};
  const release=bindWordTipDismissal(holder,button,()=>{count++;release();});
  return {
    stats:()=>[count,focused,handled,listeners.size],
    click:target=>listeners.get('click')?.fn({target}),
    key:(key,defaultPrevented=false)=>listeners.get('keydown')?.fn({
      key,defaultPrevented,preventDefault:()=>handled++,
    }),
    anchor,inside,outside,doc,button,release,
  };
}

test('word tip stays open on the anchor and inside; outside tap closes without moving focus',()=>{
  const view=tip();
  view.click(view.anchor);view.click(view.inside);
  assert.deepEqual(view.stats(),[0,0,0,2]);
  view.doc.activeElement=view.outside;view.click(view.outside);
  assert.deepEqual(view.stats(),[1,0,0,0]);
});

test('Escape returns focus only from inside; cleanup detaches the old tip',()=>{
  const view=tip();
  view.key('Enter');view.key('Escape',true);
  assert.deepEqual(view.stats(),[0,0,0,2]);
  view.key('Escape');
  assert.deepEqual(view.stats(),[1,1,1,0]);
  const elsewhere=tip();elsewhere.doc.activeElement=elsewhere.outside;
  elsewhere.key('Escape');assert.deepEqual(elsewhere.stats(),[1,0,0,0]);
  const departed=tip();departed.release();departed.click(departed.outside);
  assert.deepEqual(departed.stats(),[0,0,0,0]);
});

test('accuracy distinguishes unscored from zero and reports existing counts without rounding',()=>{
  assert.match(accuracyCopy(0,0,0)[0],/noch nicht bewertet/);
  assert.match(accuracyCopy(0,null,0)[1],/尚未评分/);
  assert.match(accuracyCopy(0,0,6)[0],/0\/5 Sterne · 0 von 6 richtig/);
  assert.match(accuracyCopy(4,5,6)[1],/4\/5 星 · 6 题中答对 5 题/);
  assert.deepEqual(answerResultCopy(false),['Noch nicht richtig.','还不正确。']);
  assert.deepEqual(answerResultCopy(true),['Richtig.','答对了。']);
});

test('embedded verb shell keeps a German-first label and protected area',()=>{
  const html=readFileSync(new URL('../verben/index.html',import.meta.url),'utf8');
  assert.match(html,/<main data-exam-shield[^>]+>.*<main data-exam-content>/s);
  assert.match(html,/<h1 class="course-verb-title"><span lang="de">Verben im Alltag<\/span><small lang="zh-Hans">日常德语动词<\/small>/);
  assert.match(html,/<button data-tab="conj"><span lang="de">Verbformen<\/span> <span lang="zh-Hans">动词变位<\/span>/);
  assert.match(html,/<section id="content"[^>]*>.*<details class="verb-progress-settings">/s);
});

test('both tip renderers put form and optional IPA before Chinese and audio',()=>{
  const course=readFileSync(new URL('../modules/study/words.js',import.meta.url),'utf8');
  const verb=readFileSync(new URL('../verben/modules/v16-wordtip.js',import.meta.url),'utf8');
  for(const [source,markers] of [[course,["const form=node", "if(w.ipa)", "if(w.zh)"]],
    [verb,["tip.append(de);","if(ipa)","tip.append(zh);","if(play)"]]]){
    const spots=markers.map(marker=>source.indexOf(marker));
    assert.ok(spots[0]>=0&&spots.every((at,i)=>i===0||at>spots[i-1]));
  }
});
