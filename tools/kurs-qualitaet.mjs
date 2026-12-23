import {spawnSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const argv=process.argv.slice(2);
if(argv.some(a=>!['--fix','--browser','--repair-selftest'].includes(a)))throw Error('Use: node tools/kurs-qualitaet.mjs [--fix] [--browser] [--repair-selftest]');
const fix=argv.includes('--fix'), browser=argv.includes('--browser');
const selftest=argv.includes('--repair-selftest');
if(selftest&&(!fix||browser))throw Error('--repair-selftest erfordert --fix und schließt --browser aus.');
const evidence=process.env.KURS_QA_BERICHT_DIR?resolve(process.env.KURS_QA_BERICHT_DIR):null;
if(evidence&&(evidence===resolve(root)||evidence.startsWith(resolve(root)+'/')))throw Error('Report path must be outside the checkout.');
if(evidence)mkdirSync(evidence,{recursive:true});
const rows=[], passed=[];
function run(label,command,args,{required=true,env=process.env,timeout=180000}={}){
  console.log('\n== '+label+' ==');
  const r=spawnSync(command,args,{cwd:root,env,encoding:'utf8',stdio:'inherit',timeout});
  const ok=r.status===0;
  if(r.error)console.error(String(r.error));
  rows.push([label,ok?'Bestanden':required?'Fehler':'Abweichung erkannt']);
  if(required)passed.push(ok);
  return ok;
}
function git(args, env=process.env){
  const r=spawnSync('git',args,{cwd:root,env,encoding:'buffer',maxBuffer:16*1024*1024,timeout:60000});
  if(r.status!==0)throw Error('Git: '+String(r.error??r.stderr));
  return r.stdout;
}
function listChanges(){
  return git(['diff','--no-renames','--name-only','-z','HEAD','--']).toString().split('\0').filter(Boolean)
    .concat(git(['ls-files','--others','--exclude-standard','-z']).toString().split('\0').filter(Boolean));
}
function allowed(p){
  return ['inhalte/lernen/kursmenue.json','lernnetz-release.json','index.html','faehigkeiten-baum.html','verben/index.html','uhr/index.html'].includes(p)
    || /^_lernnetz\/[0-9a-f]{24}\/[a-z0-9_./-]+$/i.test(p);
}
function report(){
  const text=[selftest?'# Deutsch A1 · Begrenzter Reparatur-Selbsttest':'# Deutsch A1 · Qualitätsprüfung','', 'Quellstand: '+git(['rev-parse','HEAD']).toString().trim(),
    '', '| Station | Ergebnis |','| --- | --- |', ...rows.map(([n,s])=>'| '+n+' | '+s+' |'),'',
    'Automatisch änderbar: abgeleiteter Menüindex und Release-Dateien. Keine Veröffentlichung, kein Push, keine Änderung an Aufgaben, Medien oder Lernständen.','',
    'Manuelle Folgeprüfung: Sprachreihenfolge, Worttipps, Fehlerrückmeldung und Bedienbarkeit an denselben Referenzwegen prüfen. Abweichung dokumentieren, gezielt korrigieren, neu testen.',''].join('\n');
  if(evidence)writeFileSync(join(evidence,'bericht.md'),text);
  console.log('\n'+text);
}

try{
  const initial=git(['status','--porcelain','-z']).length;
  if(fix&&initial)throw Error('--fix braucht einen sauberen Arbeitszweig; fremde Änderungen bleiben unberührt.');
  if(selftest)rows.push(['1 Quellen, Inhalt und Medien','Nicht Teil des begrenzten Selbsttests']);
  const source=selftest||run('1 Quellen, Inhalt und Medien','node',['tools/check-study-site.mjs']);
  const menu=run('2a Menüindex prüfen','node',['tools/build-course-menu.mjs','--check'],{required:!fix});
  const release=run('2b Release prüfen','npm',['run','check:lernnetz'],{required:!fix});
  if(fix&&source&&(!menu||!release)){
    if(!run('3a Menüindex neu erzeugen','node',['tools/build-course-menu.mjs']))throw Error('Menüindex nicht repariert.');
    if(!run('3b Release neu erzeugen','node',['tools/build-lernnetz-release.mjs','--pages-root']))throw Error('Release nicht repariert.');
    const paths=listChanges();
    if(!paths.every(allowed))throw Error('Reparatur berührt nicht freigegebene Pfade: '+paths.filter(p=>!allowed(p)).join(', '));
    rows.push(['3c Nur erzeugte Dateien geändert ('+paths.length+')','Bestanden']);
  }else rows.push(['3 Sichere Reparatur',fix&&source?'Nicht nötig':fix?'Durch Fehler in den Quellen blockiert':'Nur Prüfung, keine Änderung']);
  const checked=selftest
    ?run('4a Menü nach begrenzter Reparatur prüfen','node',['tools/build-course-menu.mjs','--check'])
    :run('4a Inhalte und Menü erneut prüfen','npm',['run','check']);
  const packed=run('4b Versionierte Dateien prüfen','npm',['run','check:lernnetz']);
  if(selftest){
    rows.push(['5 Inhalts- und Freigabetests','Nicht Teil des begrenzten Selbsttests']);
  }else{
    run('5a Aufgaben, Varianten und Fortschritt','npm',['test']);
    run('5b Lernnetz, Worttipps, Prüfungen und Sicherungen','npm',['run','test:lernnetz'],{timeout:300000});
  }
  if(browser&&checked&&packed){
    let executable=process.env.EDGE_PATH;
    if(!executable)for(const name of ['google-chrome','google-chrome-stable','chromium','chromium-browser']){
      if(spawnSync(name,['--version'],{stdio:'ignore',timeout:5000}).status===0){executable=name;break;}
    }
    if(executable){
      const env={...process.env,EDGE_PATH:executable};
      run('6a Mobiler Browser: Start, Aufgaben, Audio und Prüfungsgrenzen','npm',['run','test:browser'],{env});
      run('6b Mobiler Browser: 50 korrigierte Aufgaben und Verben-Grammatik','npm',['run','test:browser:r4'],{env});
      run('6c Browser: neues Lernnetz, Themen, Lernschritte und Zoom','node',['tests/study-browser-v4.mjs'],{env,timeout:600000});
    }
    else {rows.push(['6 Browserprüfungen einschließlich neuem Lernnetz','Nicht ausführbar: Chromium fehlt']);passed.push(false);}
  }else rows.push(['6 Browserprüfungen einschließlich neuem Lernnetz',browser?'Durch frühere Fehler blockiert':'Nicht angefordert']);

  if(fix&&evidence&&passed.every(Boolean)&&listChanges().length){
    const env={...process.env,GIT_INDEX_FILE:join(evidence,'.qa-index')};
    git(['read-tree','HEAD'],env);
    git(['add','-A','--','.'],env);
    writeFileSync(join(evidence,'sichere-korrekturen.patch'),git(['diff','--cached','--no-ext-diff','--binary','HEAD','--'],env));
    rows.push(['7 Korrektur-Patch','Erstellt, nicht übernommen']);
  }
}catch(error){
  console.error(error.message);
  rows.push(['Abbruchgrund im Laufprotokoll','Fehler']);
  passed.push(false);
}finally{
  report();
  process.exitCode=passed.every(Boolean)?0:1;
}
