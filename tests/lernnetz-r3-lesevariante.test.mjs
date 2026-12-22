import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

test('Tag 7 prompts learners to read when used without audio',()=>{
 const file=new URL('../inhalte/lernen/sets/lernweg-tag-07.json',import.meta.url);
 const exercise=JSON.parse(readFileSync(file,'utf8')).entries.find(e=>e.id==='d07-transfer-audio-quiz');
 assert.equal(exercise.type,'choice');
 assert.equal(exercise.readingFallback,true);
 assert.equal(exercise.audio,undefined);
 assert.equal(exercise.prompt,'Welchen Namen liest du?');
 assert.equal(exercise.zh,'你读到了哪个名字？');
 assert.equal(exercise.helpZh,exercise.zh);
 assert.equal(exercise.passage,'Mein Name ist Jörg.');
 assert.deepEqual(exercise.options.map(o=>o.text),['Jörg.','Lea.','Mia.']);
 assert.deepEqual(exercise.correct,[0]);
 assert.equal(exercise.feedback.de,'Die Person sagt: „Mein Name ist Jörg.“');
});
