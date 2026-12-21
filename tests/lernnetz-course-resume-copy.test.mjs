import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {courseStartResumeCopy} from '../modules/study/course-dashboard.js';
test('Fortsetzen nennt das tatsächliche Ziel, nicht nur Lernweg',()=>{
  assert.equal(courseStartResumeCopy('#lernweg').action[0],'Lernweg öffnen');
  assert.equal(courseStartResumeCopy('./?folge=alltag#lernweg/lernweg-tag-01/x').kind,'lernweg');
  assert.equal(courseStartResumeCopy('#ueben/finder-24/x','hoeren').action[0],'Hörübung fortsetzen');
  assert.equal(courseStartResumeCopy('#ueben/finder-06/x','satzbau').action[1],'继续句子结构练习');
  assert.equal(courseStartResumeCopy('#ueben/finder-24/x').kicker[0],'FREIES ÜBEN');
});
test('Verben: Karte vor geschlossener Verwaltung und Link zu gemeinsamen Einstellungen',()=>{
  const html=readFileSync(new URL('../verben/index.html',import.meta.url),'utf8');
  const card=html.indexOf('id="content"'),settings=html.indexOf('<details class="verb-progress-settings">');
  assert.ok(card>=0&&settings>card);
  assert.match(html.slice(settings),/href="\.\.\/#einstellungen"/);
  assert.equal((html.match(/id="reset"/g)||[]).length,1);
});
