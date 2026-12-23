import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';

test('bounded QA repair accepts a new generated clock bootstrap, not arbitrary clock files', () => {
  const cwd=mkdtempSync(join(tmpdir(),'a1-qa-repair-'));
  const env={...process.env,npm_config_update_notifier:'false'};
  delete env.KURS_QA_BERICHT_DIR;
  function run(command,args,extraEnv={},expect=0){
    // The real repair CLI starts several nested Node/npm processes. On a busy
    // test runner their startup can exceed 30 seconds even for this tiny site.
    const r=spawnSync(command,args,{cwd,env:{...env,...extraEnv},encoding:'utf8',timeout:120000});
    assert.equal(r.error,undefined,command+' '+args.join(' ')+'\n'+r.stdout+'\n'+r.stderr);
    assert.equal(r.status,expect,r.stdout+'\n'+r.stderr);
    return r;
  }
  function put(file,contents){
    mkdirSync(dirname(join(cwd,file)),{recursive:true});
    writeFileSync(join(cwd,file),contents);
  }
  function node(...args){return run(process.execPath,args);}
  function git(...args){return run('git',['-c','core.hooksPath='+join(cwd,'no-hooks'),...args]);}
  function commit(){
    git('add','-A');
    git('-c','user.name=A1 QA','-c','user.email=qa@example.invalid','-c','commit.gpgsign=false','commit','-qm','Fixture');
  }

  try{
    mkdirSync(join(cwd,'tools'));
    for(const file of ['kurs-qualitaet.mjs','build-lernnetz-release.mjs','lernnetz-release-loader.mjs']){
      copyFileSync(new URL('../tools/'+file,import.meta.url),join(cwd,'tools',file));
    }
    put('package.json',JSON.stringify({private:true,type:'module',scripts:{'check:lernnetz':'node tools/build-lernnetz-release.mjs --pages-root --check'}}));
    // Real release builder and real repair CLI, minimal data rather than a second course test run.
    for(const dir of ['modules/study','inhalte/lernen','verben/modules','verben/data','uhr/modules','uhr/inhalte','uhr/medien']){
      mkdirSync(join(cwd,dir),{recursive:true});
    }
    for(const file of ['verben/audio-player.js','verben/audio-manifest.js','modules/study/app.js','uhr/modules/clock.js']){
      put(file,'export const fixture=1;\n');
    }
    put('verben/catalog-index.json','{}\n');
    put('inhalte/lernen/kursmenue.json','{}\n');
    put('style.css','body{margin:0}\n');
    for(const page of ['index.html','faehigkeiten-baum.html','verben/index.html','uhr/index.html']){
      const prefix=page.includes('/')?'../':'./';
      const src=page==='uhr/index.html'?'./modules/clock.js':prefix+'modules/study/app.js';
      put(page,`<!doctype html><html><head><link rel="stylesheet" href="${prefix}style.css"></head><body><script type="module" src="${src}"></script></body></html>`);
    }
    put('tools/build-course-menu.mjs',`
      import {readFileSync,writeFileSync} from 'node:fs';
      const path='inhalte/lernen/kursmenue.json', expected='{}\\n';
      if(process.argv.includes('--check'))process.exitCode=Number(readFileSync(path,'utf8')!==expected);
      else {
        writeFileSync(path,expected);
        if(process.env.QA_FIXTURE_UNEXPECTED_CLOCK_FILE)writeFileSync('uhr/unexpected.html','must be refused');
      }
    `);
    node('tools/build-lernnetz-release.mjs','--pages-root');
    git('init','--quiet');
    commit();
    const prior=JSON.parse(readFileSync(join(cwd,'lernnetz-release.json'),'utf8')).version;

    put('uhr/modules/clock.js','export const fixture=2;\n');
    put('inhalte/lernen/kursmenue.json','{}\n\n');
    commit();
    const result=node('tools/kurs-qualitaet.mjs','--fix','--repair-selftest');
    assert.match(result.stdout,/Nur erzeugte Dateien geändert/);
    assert.match(result.stdout,/Nicht Teil des begrenzten Selbsttests/);
    assert.doesNotMatch(result.stdout,/== (?:5[ab]|6[abc]) /);
    const release=JSON.parse(readFileSync(join(cwd,'lernnetz-release.json'),'utf8'));
    assert.notEqual(release.version,prior);
    assert.equal(release.previous,prior);
    assert.ok(readFileSync(join(cwd,'uhr/index.html'),'utf8').includes(release.version));
    assert.deepEqual(readFileSync(join(cwd,'uhr/modules/clock.js'),'utf8'),'export const fixture=2;\n');
    assert.ok(git('diff','--name-only').stdout.trim().split('\n').includes('uhr/index.html'));

    commit();
    put('inhalte/lernen/kursmenue.json','{}\n\n');
    commit();
    const rejected=run(process.execPath,['tools/kurs-qualitaet.mjs','--fix','--repair-selftest'],{QA_FIXTURE_UNEXPECTED_CLOCK_FILE:'1'},1);
    assert.match(rejected.stderr,/Reparatur berührt nicht freigegebene Pfade: uhr\/unexpected\.html/);
  }finally{
    rmSync(cwd,{recursive:true,force:true});
  }
});
