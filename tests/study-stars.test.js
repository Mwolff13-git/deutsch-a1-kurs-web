import test from 'node:test';
import assert from 'node:assert/strict';
import {readPerformance,saveProgress,starRating} from '../modules/study/progress.js';

test('only scored checks count, separated by day, with the latest result once',()=>{
  const key='deutsch-a1-web.study.v1';
  const raw=JSON.stringify({'day1/a':'correct','day1/b':'attempted','day1/c':'learned',
    'day1/d':'reviewed','day1/e':'incomplete','day2/a':'attempted','day1/bad/extra':'correct'});
  const map=new Map([[key,raw]]);
  const storage={
    get length(){return map.size;},
    key:index=>[...map.keys()][index]??null,
    getItem:name=>map.get(name)??null,
    setItem:(name,value)=>map.set(name,value),
    removeItem:name=>map.delete(name),
  };
  let ratings=readPerformance(storage);
  assert.deepEqual(starRating(ratings.get('day1')),{correct:1,checked:2,stars:3});
  assert.deepEqual(starRating(ratings.get('day2')),{correct:0,checked:1,stars:0});
  assert.deepEqual(starRating(ratings.get('new')),{correct:0,checked:0,stars:0});
  assert.equal(storage.getItem(key),raw);
  saveProgress(storage,'day1','b','correct');
  ratings=readPerformance(storage);
  assert.deepEqual(starRating(ratings.get('day1')),{correct:2,checked:2,stars:5});
});
test('missing or invalid local progress never blocks the list',()=>{
  for(const value of [null,'[1]','null','not json','4'])
    assert.equal(readPerformance({getItem:()=>value}).size,0);
  assert.equal(readPerformance({getItem:()=>{throw Error('disabled');}}).size,0);
});
