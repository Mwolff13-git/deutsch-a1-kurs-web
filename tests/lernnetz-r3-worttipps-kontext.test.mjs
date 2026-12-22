import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

const sets = new URL('../inhalte/lernen/sets/',import.meta.url);
async function entry(day,id) {
  const file = new URL(`lernweg-tag-${String(day).padStart(2,'0')}.json`,sets);
  const item = JSON.parse(await readFile(file,'utf8')).entries.find(e=>e.id===id);
  assert.ok(item,`missing entry: ${id}`);
  assert.equal(item.type,'card');
  return item;
}
function word(item,text) {
  const tip = item.words.find(w=>w.text===text);
  assert.ok(tip,`missing word tip: ${item.id}/${text}`);
  return tip;
}

test('Lernweg word tips retain the meaning selected by the card context',async()=>{
  const cases = [
    [25,'d25-m12-l04-review-wort1','die Bitte','Bitte','请求'],
    [22,'d22-redaktion-01-a','Ist das Frühstück dabei?','dabei','包含在内'],
    [15,'d15-m07-l01-review-wort1','frei ab …','ab','从……起'],
    [22,'d22-redaktion-02-b','Freitag auf Samstag ist eine Nacht.','auf','到（这里表示从星期五晚上到星期六）'],
    [19,'d19-redaktion-02-b','Mir geht es nicht gut.','geht','用于描述某人的感受或身体状况（这里指“我感觉不舒服”）']
  ];
  for(const [day,id,prompt,text,zh] of cases) {
    const item = await entry(day,id);
    assert.equal(item.prompt,prompt);
    assert.equal(word(item,text).zh,zh,id);
  }
});

test('Lernweg separable particles are explained only in the corresponding verb example',async()=>{
  const cases = [
    [2,'d02-redaktion-04-b','an','ankreuzen','勾选'],
    [5,'d05-redaktion-02-b','zu','zuordnen','配对'],
    [21,'d21-redaktion-01-b','an','angeben','指出']
  ];
  for(const [day,id,text,infinitive,meaning] of cases) {
    const tip = word(await entry(day,id),text);
    assert.ok(tip.zh.includes(`可分动词 ${infinitive}`),id);
    assert.ok(tip.zh.includes(meaning),id);
  }
});

test('Lernweg um with a specific clock time is not glossed as an approximation',async()=>{
  for(const [day,id] of [[8,'d08-m02-l02-read-wort2'],[30,'d30-redaktion-01-b']]) {
    const {zh} = word(await entry(day,id),'um');
    assert.equal(zh,'在……点（引出具体钟点）',id);
    assert.ok(!zh.includes('大约'));
  }
});

test('Wohin word-tip IPA matches the single-word card and the reviewed corpus form',async()=>{
  const item = await entry(16,'d16-m07-l03-listen-frage');
  assert.equal(item.prompt,'Wohin?');
  assert.equal(word(item,'Wohin').ipa,item.ipa);
  assert.equal(item.ipa,'voˈhɪn');
});
