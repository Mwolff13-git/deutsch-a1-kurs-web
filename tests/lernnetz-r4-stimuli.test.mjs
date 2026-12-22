import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {test} from 'node:test';
import {checkAnswer} from '../modules/study/model.js';

const base=new URL('../inhalte/lernen/sets/',import.meta.url);
const load=async short=>{
  const files=(await readdir(base)).filter(file=>file.endsWith('-'+short+'.json')&&file.startsWith('extra-'));
  assert.equal(files.length,1,short);
  return JSON.parse(await readFile(new URL(files[0],base))).entries;
};
const weekdays=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'];
const parts=text=>text.match(/\d+/g)?.map(Number)||[];

const cases={
  addressCheck:[[1,2,0],e=>{
    const [nachricht,formular]=e.passage.split('\n');
    const mismatch={};
    const number=nachricht.match(/Gartenstraße zwölf|Parkweg 5|Marktweg 8/)?.[0];
    mismatch.Hausnummer=/zwölf/.test(number)?!formular.includes('Hausnummer: 12'):!formular.includes('Hausnummer: '+number.at(-1));
    mismatch.Straße=!formular.includes('Straße: '+number.split(' ')[0]);
    const city=nachricht.match(/Kiel|Leipzig|Bonn/)[0];
    mismatch.Wohnort=!formular.includes('Wohnort: '+city);
    mismatch.Postleitzahl=!formular.includes('Postleitzahl: '+(nachricht.match(/\d{5}/)?.[0]||'-'));
    mismatch['E-Mail']=!formular.includes('E-Mail: lina.berg@example.org');
    return e.options.map(o=>!!mismatch[o.text]);
  }],
  'postcard-gap':[[2,0,1],e=>{
    const slot=s=>/^Ich bin in/i.test(s)?'ort':/^(Heute|Morgen) (?:ist es|regnet es)/.test(s)?'wetter':/^Morgen (?:fahre|besuche|gehe) ich/.test(s)?'plan':null;
    const present=new Set(e.passage.split(/[.!_\n]+\s*/).map(slot).filter(Boolean));
    assert.equal(present.size,2,e.id);
    return e.options.map(({text})=>!!slot(text)&&!present.has(slot(text)));
  }],
  'shared-appointment':[[2,1,0],e=>{
    const [a,b]=e.passage.split('\n');
    return e.options.map(o=>a.includes(o.text)&&b.includes(o.text));
  }],
  'hotel-nights':[[1,1],e=>{
    const [,aDay,aMonth,bDay,bMonth]=e.passage.match(/Anreise: (\d+)\. (April|Mai)\.\s+Abreise: (\d+)\. (April|Mai)\./);
    const date=(day,month)=>Date.UTC(2026,month==='April'?3:4,Number(day));
    const nights=(date(bDay,bMonth)-date(aDay,aMonth))/86400000;
    return e.options.map(o=>parts(o.text)[0]===nights);
  }],
  'postcard-time':[[1,0,2],e=>{
    assert.match(e.prompt,/Lea schreibt am Montag/);
    assert.match(e.prompt,/(An welchem Tag|Für welchen Tag)/);
    const delta=Object.entries({Gestern:-1,Heute:0,Morgen:1}).find(([word])=>e.passage.includes(word))[1];
    return e.options.map(o=>o.text===weekdays[(delta+7)%7]);
  }],
  'course-packing':[[0,1,2],e=>{
    const [,required,bag]=e.passage.split(/\nListe: |\nIn der Tasche: /);
    assert.ok(required&&bag);
    const missing=['Buch','Heft','Stift'].filter(noun=>required.includes(noun)&&!bag.includes(noun));
    return e.options.map(o=>missing.length===0?o.text==='Nichts':missing.length===1&&o.text==='Das '+missing[0]);
  }],
  'postal-destination':[[1,2,0],e=>{
    const destination=(e.passage.match(/Nein, nach (Berlin|Bonn|Hamburg), bitte\./)
      ||e.passage.match(/(?:Nach |Paket nach )(Berlin|Bonn|Hamburg)\?\n(?:Kundin|Kunde): Ja,/))[1];
    return e.options.map(o=>o.text===destination);
  }],
  'repair-status':[[1,2,0],e=>{
    const [,id,list]=e.passage.match(/Auftrag (\d+)\.\nListe: (.*)/);
    const detail=list.match(new RegExp('(?:^| )'+id+' – ([^.]+)'));
    const answer=!detail?'Das steht hier nicht.':detail[1]==='fertig'?'Ja.':'Nein, noch nicht.';
    return e.options.map(o=>o.text===answer);
  }],
  'shared-interests':[[0,1,2],e=>{
    const [,a,b]=e.passage.split('\n');
    const verb={Kochen:'koche',Tanzen:'tanze',Schwimmen:'schwimme'};
    return e.options.map(o=>a.includes(verb[o.text])&&b.includes(verb[o.text]));
  }],
  'apartment-rent':[[0,1,2],e=>{
    const units=[...e.passage.matchAll(/Wohnung ([ABC]): (\d+) € Warmmiete, (mit|ohne) Balkon/g)]
      .map(([,id,rent,balcony])=>({id,rent:Number(rent),balcony:balcony==='mit'}));
    assert.equal(units.length,3);
    const budget=e.passage.match(/höchstens (\d+) €/);
    const filtered=units.filter(u=>(!budget||u.rent<=Number(budget[1]))
      &&(!/Du brauchst einen Balkon|nur die Wohnungen mit Balkon/.test(e.passage)||u.balcony));
    const candidates=/am günstigsten/.test(e.passage)?filtered.filter(u=>u.rent===Math.min(...filtered.map(v=>v.rent))):
      /höhere Warmmiete/.test(e.passage)?filtered.filter(u=>u.rent===Math.max(...filtered.map(v=>v.rent))):filtered;
    return e.options.map(o=>candidates.some(u=>o.text==='Wohnung '+u.id));
  }],
  cinema:[[2,0,1],e=>{
    if(e.passage.includes('derselben Reihe')){
      const free=parts(e.passage.split('Sitzplan:')[1]);
      return e.options.map(({text})=>{const [a,b]=parts(text);return b===a+1&&free.includes(a)&&free.includes(b);});
    }
    if(e.passage.includes('Ich möchte in Reihe')){
      const row=parts(e.passage.split('\n')[0])[0];
      const free=[...e.passage.matchAll(/In Reihe (\d+) ist Platz (\d+) frei/g)];
      return e.options.map(({text})=>{const [r,p]=parts(text);return r===row&&free.some(m=>Number(m[1])===r&&Number(m[2])===p);});
    }
    const rows=[...e.passage.matchAll(/Reihe (\d+): Plätze ([^.]+) frei\./g)];
    return e.options.map(({text})=>rows.some(m=>{
      const free=parts(m[2]);
      return parts(text)[0]===Number(m[1])&&free.some(n=>free.includes(n+1)&&free.includes(n+2));
    }));
  }],
  exchange:[[1,2,0],e=>{
    assert.match(e.passage,/in diesem erfundenen Geschäft/i);
    const [limit,days]=parts(e.passage);
    const withReceipt=e.passage.includes('Ich habe den Kassenbon dabei.');
    return e.options.map(o=>days>limit?/Tage sind schon vorbei/.test(o.text):
      withReceipt?o.text.startsWith('Ja,'):/Kassenbon nicht dabei/.test(o.text));
  }],
  'floor-path':[[2,0,1],e=>{
    const floors=['Erdgeschoss','ersten Stock','zweiten Stock'];
    const start=floors.findIndex(f=>e.passage.includes('startest im '+f));
    assert.notEqual(start,-1);
    assert.match(e.prompt,/Wo kommst du an\?/);
    const end=start+(e.passage.includes('nach oben')?1:-1);
    return e.options.map(o=>o.text==='Im '+floors[end]+'.');
  }],
  'parcel-pickup':[[1,1,0],e=>{
    const ask=e.prompt.match(/am (\w+) abholen/)[1];
    const [,start,end,closed]=e.passage.match(/Ab (\w+) bis einschließlich (\w+)\. (\w+) geschlossen\./);
    const day=weekdays.indexOf(ask);
    return e.options.map(o=>o.text===(day>=weekdays.indexOf(start)&&day<=weekdays.indexOf(end)&&ask!==closed?'Ja':'Nein'));
  }],
};

test('all 41 extra tasks yield only the existing scored option from the visible stimulus',async()=>{
  let count=0;
  for(const [name,[keys,solve]] of Object.entries(cases)){
    const entries=await load(name);
    assert.equal(entries.length,keys.length,name);
    assert.deepEqual(entries.map(e=>e.correct),keys.map(i=>[i]),name);
    for(const e of entries){
      count++;
      assert.equal(e.type,'choice',e.id);
      assert.ok(e.passage&&e.passage!==e.prompt,e.id);
      assert.match(e.passageZh,/\p{Script=Han}/u,e.id);
      assert.equal(e.audio,undefined,e.id);
      assert.equal(e.transcript,undefined,e.id);
      assert.equal(e.solution,undefined,e.id);
      assert.notEqual(e.feedback?.de,e.passage,e.id);
      assert.equal(e.help,undefined,e.id);
      assert.equal(e.helpZh,undefined,e.id);
      assert.deepEqual(solve(e),e.options.map((_,i)=>checkAnswer(e,i)),e.id);
    }
  }
  assert.equal(count,41);
});

test('the six Chinese passages carry the German facts rather than a question or a solution',async()=>{
  const positions=await load('room-position');
  assert.equal(positions.length,3);
  for(const e of positions){
    assert.match(e.passageZh,/正面.*视角.*\n.*床、桌子、柜子。/);
    assert.notEqual(e.passageZh,e.zh);
    assert.notEqual(e.passageZh,e.feedback.zh);
  }
  const shifts=await load('shift');
  assert.equal(shifts.length,3);
  for(const e of shifts){
    assert.match(e.passageZh,/08:00–16:00.*12:00–12:30/);
    assert.ok(e.passageZh.includes(e.passage.match(/Es ist (\d\d:\d\d)/)[1]));
    assert.notEqual(e.passageZh,e.feedback.zh);
  }
});

test('three route exercises expose the full route just once without duplicate answer focus',async()=>{
  const entries=await load('route');
  assert.equal(new Set(entries.map(e=>e.passage)).size,1);
  for(const e of entries){
    assert.equal(e.passage,'Gehen Sie geradeaus bis zur Ampel. Biegen Sie dort rechts ab. Die Apotheke ist dann links.');
  }
});
