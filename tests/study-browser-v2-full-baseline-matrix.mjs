#!/usr/bin/env node
// Actual-course browser check. Uses a disposable CDP profile, never the
// user's browser or saved learning records. Run against a built Pages copy:
// EDGE_PATH=/path/to/chrome node tests/study-browser-v2-full-baseline-matrix.mjs /path/to/staging [--width=390] [--evidence=/tmp/matrix.jsonl]
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir = path.resolve(process.argv[2] || '.');
const sizes=[[320,568],[360,800],[390,844],[430,932],[768,1024],[844,390],[1440,900]];
// A01 baseline fixture: 62 exact view/target/states; retain each size's original row ordering.
const detail=[["themes","","Start"],["steps","","Start"],["themes","t:person","Detail"],["themes","sub:person:daily-routine","Detail"],["themes","sub:person:origin-appearance","Detail"],["themes","sub:person:family","Detail"],["themes","sub:person:personal-contact","Detail"],["themes","t:wohnen","Detail"],["themes","sub:wohnen:rent-moving","Detail"],["themes","sub:wohnen:neighbors","Detail"],["themes","sub:wohnen:household","Detail"],["themes","sub:wohnen:rooms-furniture","Detail"],["themes","t:umwelt","Detail"],["themes","sub:umwelt:plants-animals","Detail"],["themes","sub:umwelt:local-environment","Detail"],["themes","sub:umwelt:weather-seasons","Detail"],["themes","t:reisen","Detail"],["themes","sub:reisen:train-timetable","Detail"],["themes","sub:reisen:travel-accommodation-luggage","Detail"],["themes","sub:reisen:directions-transport","Detail"],["themes","t:essen","Detail"],["themes","sub:essen:ingredients","Detail"],["themes","sub:essen:cafe-restaurant","Detail"],["themes","sub:essen:food-drinks","Detail"],["themes","sub:essen:meals","Detail"],["themes","t:einkauf","Detail"],["themes","sub:einkauf:grocery-shopping","Detail"],["themes","sub:einkauf:prices-quantities","Detail"],["themes","sub:einkauf:clothes-returns","Detail"],["themes","sub:einkauf:shops-goods","Detail"],["themes","t:dienste","Detail"],["themes","sub:dienste:police-lostproperty","Detail"],["themes","sub:dienste:bank-payment","Detail"],["themes","sub:dienste:postal-telecom","Detail"],["themes","sub:dienste:publicoffice-medical","Detail"],["themes","t:lernen","Detail"],["themes","sub:lernen:school-parents","Detail"],["themes","sub:lernen:instructions","Detail"],["themes","sub:lernen:language-course","Detail"],["themes","t:arbeit","Detail"],["themes","sub:arbeit:timeoff","Detail"],["themes","sub:arbeit:schedule-break","Detail"],["themes","sub:arbeit:jobs-workplaces","Detail"],["themes","t:freizeit","Detail"],["themes","sub:freizeit:events","Detail"],["themes","sub:freizeit:media-reading","Detail"],["themes","sub:freizeit:interests-sport","Detail"],["themes","sub:freizeit:meet-invitations","Detail"],["steps","sgrp:1:words","Detail"],["steps","sgrp:2:words","Detail"],["steps","sgrp:2:grammar","Detail"],["steps","sgrp:2:reading","Detail"],["steps","sgrp:3:grammar","Detail"],["steps","sgrp:3:listening","Detail"],["steps","sgrp:3:reading","Detail"],["steps","sgrp:3:response","Detail"],["steps","sgrp:4:listening","Detail"],["steps","sgrp:4:reading","Detail"],["steps","sgrp:4:response","Detail"],["steps","sgrp:5:listening","Detail"],["steps","sgrp:5:reading","Detail"],["steps","sgrp:5:response","Detail"]];
const order={"320":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61],"360":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,19,18,20,21,22,23,24,25,26,28,27,29,30,31,33,32,34,35,36,37,38,39,41,40,42,43,44,46,45,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61],"390":[0,1,2,3,4,5,6,7,8,9,10,11,12,14,13,15,16,17,19,18,20,21,22,23,24,25,26,28,27,29,30,31,33,32,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61],"430":[0,1,2,4,3,5,6,7,9,8,10,11,12,14,13,15,16,17,18,19,20,21,22,23,24,25,26,28,27,29,30,31,33,34,32,35,37,38,36,39,40,41,42,43,44,46,45,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61],"768":[0,1,2,4,3,5,6,7,9,8,10,11,12,14,13,15,16,17,19,18,20,21,22,23,24,25,29,26,28,27,30,31,33,32,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61],"844":[0,1,2,4,3,5,6,7,9,8,11,10,12,13,14,15,16,17,18,19,20,21,22,23,24,25,29,26,28,27,30,33,31,32,34,35,37,38,36,39,42,41,40,43,44,46,45,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61],"1440":[0,1,2,3,5,4,6,7,10,9,8,11,12,14,13,15,16,19,17,18,20,22,23,21,24,25,28,26,27,29,30,32,31,33,34,35,37,38,36,39,42,41,40,43,44,46,45,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61]};
const preferredWidth=process.argv.find(x=>x.startsWith('--width='))?.slice(8);
const evidencePath=process.argv.find(x=>x.startsWith('--evidence='))?.slice(11);
const specs=sizes.filter(([width])=>!preferredWidth||Number(preferredWidth)===width).flatMap(([breite_px,hoehe_px])=>
 order[breite_px].map(i=>detail[i]).map(([ansicht,ziel,zustand])=>({breite_px,hoehe_px,ansicht,ziel,zustand})));
const expected=preferredWidth?62:434;
assert.equal(specs.length,expected,'Invalid matrix size/shard');
const mapEntry='faehigkeiten-baum.html?netz-v4=all&netz-gruppen=v2-voll&netz-gesten=b';
const sessionKey='a1-kurs-lernnetz-v4:all-v2-full';
const prefix = '/deutsch-a1-kurs-web/';
const executable = process.env.EDGE_PATH || (process.platform === 'win32'
  ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : 'chromium');
const type = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript',
  '.json':'application/json', '.txt':'text/plain', '.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4'};
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
const manifest = JSON.parse(await fs.readFile(path.join(dir,'lernnetz-release.json'),'utf8'));
assert.match(manifest.version,/^[a-f0-9]{24}$/);
await fs.access(path.join(dir,'_lernnetz',manifest.version,'modules/study/network-v4-view.js'));
const server = createServer(async (req,res)=>{
  try {
    const url = new URL(req.url,'http://localhost');
    if (!url.pathname.startsWith(prefix)) { res.writeHead(404).end(); return; }
    const rel = decodeURIComponent(url.pathname.slice(prefix.length));
    const file = path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
    if (!file.startsWith(dir+path.sep)) { res.writeHead(404).end(); return; }
    const bytes = await fs.readFile(file);
    res.writeHead(200,{'Content-Type':type[path.extname(file)]||'application/octet-stream',
      'Cache-Control':'no-store','Content-Length':bytes.length}).end(bytes);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end();
  }
});

const profile = await fs.mkdtemp(path.join(os.tmpdir(),'lernnetz-v4-browser-'));
let child,ws;
const errors=[];
try {
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const home = `http://127.0.0.1:${server.address().port}${prefix}`;
  const args = ['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--disable-background-networking',
    '--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'];
  child = spawn(executable,args,{stdio:['ignore','ignore','pipe'],windowsHide:true});
  let launchError,stderr='';
  child.once('error',error=>{launchError=error;});
  child.stderr.on('data',chunk=>{stderr=(stderr+String(chunk)).slice(-1200);});
  let target;
  for(let i=0;i<100&&!target;i++) {
    if (launchError) throw new Error('Chromium/Edge executable unavailable: '+executable,{cause:launchError});
    if (child.exitCode!==null) throw Error('Browser exited before CDP '+child.exitCode+': '+stderr);
    try {
      const [port] = (await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n');
      target = (await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(tab=>tab.type==='page');
    } catch {}
    if (!target) await wait(100);
  }
  assert.ok(target, 'no CDP browser page for '+executable+': '+stderr);
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let serial=0;
  const pending=new Map();
  ws.addEventListener('message',event=>{
    const message=JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const entry=pending.get(message.id);
      pending.delete(message.id); clearTimeout(entry.timer);
      if (message.error) entry.reject(new Error(JSON.stringify(message.error))); else entry.resolve(message.result);
    }
    if (message.method==='Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  });
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++serial;
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},10000);
    pending.set(id,{resolve,reject,timer});
    ws.send(JSON.stringify({id,method,params}));
  });
  const Q=JSON.stringify;
  const ev=async expression=>{
    const answer=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
    if (answer.exceptionDetails) throw Error('evaluate '+expression.slice(0,140)+': '+JSON.stringify(answer.exceptionDetails));
    return answer.result.value;
  };
  async function eventually(expression, message, timeout=10000) {
    const end=Date.now()+timeout;
    let last;
    while(Date.now()<end) {
      try {const value=await ev(expression);if (value) return value;}
      catch(error){last=error.message;}
      await wait(80);
    }
    throw Error(message+(last?' ('+last+')':''));
  }
  const $ = selector => 'document.querySelector('+Q(selector)+')';
  const $$ = selector => '[...document.querySelectorAll('+Q(selector)+')]';
  const graph = $('#graph');
  const svg = $('#graph > svg');
  const focus = `${graph}.dataset.focusId`;
  const mode = `${graph}.dataset.viewMode`;
  const level = `Number(${graph}.dataset.level)`;
  const nodesSelector = '#graph > svg g[data-network-node]';
  const node=(id)=>`${$$(nodesSelector)}.find(x=>x.dataset.networkNode===${Q(id)})`;
  const settle=async()=>ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
  const click = async selector=>{await eventually('!!'+$(selector),'missing control '+selector);await ev($(selector)+'.click()');await settle();};
  const open = async relative=>{
    const result=await cdp('Page.navigate',{url:home+relative});
    assert.ok(!result.errorText,result.errorText);
  };
  const setWidth=async (width,mobile=true)=>{
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:860,deviceScaleFactor:1,mobile});
    await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  };
  async function openV4(selected='all') {
    await open(mapEntry);
    await eventually(`${graph}?.dataset.networkV4===${Q(selected)}&&${$$(nodesSelector)}.length>0`, 'V4 '+selected+' did not mount actual graph entry');
    assert.equal(await ev(`${$$('#graph > svg')}.length`),1,'V4 double-mounted');
  }
  async function reset() {
    await click('#zoom-reset');
    await eventually(`${level}===1`,'overview reset did not return level 1');
  }
  async function switchMode(selected) {
    if (await ev(mode) !== selected) await click('[data-v4-mode='+selected+']');
    await eventually(`${mode}===${Q(selected)}`,'mode selector did not change projection');
    await settle();
  }
  const scrollGraph=()=>ev(svg+".scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})");
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Network.setCacheDisabled',{cacheDisabled:true});
  await setWidth(320);
  await openV4('all'); // enter the origin before touching sessionStorage

  // Each record is an actual navigation, not a certification of usability.
  // A01 T02 has manual/return-path checks beyond geometry; these remain open.
  const results=[]; let current='', currentMode='';
  for (const row of specs) {
    const width=+row.breite_px,height=+row.hoehe_px, key=width+'x'+height;
    const out={...row,entry:mapEntry,evidence:'CDP emulation; no physical device',observed:false};
    try {
      if(key!==current){
        await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
        await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
        await ev("sessionStorage.removeItem("+Q(sessionKey)+")");
        await openV4('all');current=key;currentMode='';
      }
      if(row.ansicht!==currentMode){await switchMode(row.ansicht);currentMode=row.ansicht;}
      if(row.zustand==='Start'){await reset();await settle();}
      else if(row.ansicht==='themes'){
        // Query by stable ID through the real graph search, then select exact result.
        await ev(`${$('#search-input')}.value=${Q(row.ziel)};${$('#search-input')}.dispatchEvent(new Event('input',{bubbles:true}));${$('#graph-search')}.requestSubmit()`);
        const match=`${$$('#search-results [data-v4-search-id]')}.find(x=>x.dataset.v4SearchId===${Q(row.ziel)})`;
        await eventually('!!'+match,'missing exact search result '+row.ziel,4000);
        await ev(match+'.click()');
        await eventually(`${focus}===${Q(row.ziel)}&&!${graph}.hasAttribute('data-v4-focus-transition')`,'focus did not settle '+row.ziel,4000);
      }else{
        await reset();
        await eventually('!!'+node(row.ziel),'missing group '+row.ziel,4000);
        await ev(`${node(row.ziel)}.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))`);
        await eventually(`${graph}.dataset.stepGroup===${Q(row.ziel)}`,'group did not open '+row.ziel,4000);
      }
      await settle();await scrollGraph();await settle();
      out.snapshot=await ev(`(()=>{
        const rect=n=>{if(!n)return null;const r=n.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)};};
        const s=${svg}, root=${graph}, sel=${$('#selection')}, target=${node(row.ziel||'a1-root')};
        const dots=${$$(nodesSelector)};
        const labels=target?[...target.querySelectorAll('.v4-label')].map(x=>({text:x.textContent,lang:x.getAttribute('lang'),rect:rect(x)})):[];
        return {width:innerWidth,height:innerHeight,mode:root.dataset.viewMode,level:root.dataset.level,focus:root.dataset.focusId,group:root.dataset.stepGroup||null,graph:rect(s),navigation:rect(document.querySelector('.bottom-nav,nav[aria-label]')),search:rect(document.querySelector('#graph-search')),selected:rect(target),tapArea:rect(target),selectedLabel:labels,selectionText:(sel?.innerText||'').slice(0,800),actionLabels:[...document.querySelectorAll('#selection button,#selection a')].filter(x=>x.getClientRects().length).map(x=>({label:x.innerText.trim(),href:x.getAttribute('href'),rect:rect(x)})),visibleNodes:dots.length,visibleLines:s?.querySelectorAll('line,path').length||0,activeElement:document.activeElement?.outerHTML?.slice(0,300)||'',bodyScrollWidth:document.documentElement.scrollWidth};
      })()`);
      assert.ok(out.snapshot.graph?.width>0&&out.snapshot.graph?.height>0,'Rendered SVG size absent');
      assert.equal(out.snapshot.width,width,'Unexpected viewport width');
      assert.equal(out.snapshot.height,height,'Unexpected viewport height');
      assert.equal(out.snapshot.mode,row.ansicht,'Unexpected renderer mode');
      assert.ok(out.snapshot.bodyScrollWidth<=width+1,'Page horizontally overflows');
      if(row.zustand==='Detail')assert.ok(out.snapshot.tapArea?.width>0,'Focused SVG tap bounds absent');
      out.observed=true;
    } catch(error) {out.error=String(error?.message||error).slice(0,240);}
    results.push(out);if(!out.observed)console.error('MATRIX_ERROR '+JSON.stringify(out));
  }
  const ok=results.filter(x=>x.observed).length;
  console.log('MATRIX_SUMMARY '+JSON.stringify({expected,total:results.length,observed:ok,errors:results.length-ok,bySize:Object.fromEntries(sizes.filter(([w])=>!preferredWidth||w===Number(preferredWidth)).map(([w,h])=>[w+'x'+h,results.filter(r=>r.breite_px===w&&r.hoehe_px===h&&r.observed).length])),ui:'synthetic CDP search and keyboard navigation; not a human, physical device or end-to-end T02 acceptance'}));
  if(evidencePath)await fs.writeFile(evidencePath,results.map(x=>JSON.stringify(x)).join('\n')+'\n');
 if(errors.length)console.error('Browser exceptions:',JSON.stringify(errors));
  if(results.length!==expected||ok!==expected||errors.length)process.exitCode=1;
} catch(error){console.error('FATAL',error);process.exitCode=1;} finally {
  try{ws?.close();}catch{}
  if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
  server.close();await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
