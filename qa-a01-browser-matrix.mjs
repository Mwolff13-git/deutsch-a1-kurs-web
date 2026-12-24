#!/usr/bin/env node
// Actual-course browser check. Uses a disposable CDP profile, never the
// user's browser or saved learning records. Run against a built Pages copy:
// EDGE_PATH=/path/to/chromium node tests/study-browser-v4.mjs /path/to/staging
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const dir = path.resolve(process.argv[2] || '.');
const {buildStepGroups}=await import(pathToFileURL(path.join(dir,'modules/study/network-step-groups.js')).href);
const {createV4Index}=await import(pathToFileURL(path.join(dir,'modules/study/network-v4-data.js')).href);
const prefix = '/deutsch-a1-kurs-web/';
const executable = process.env.EDGE_PATH || (process.platform === 'win32'
  ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : 'chromium');
const type = {'.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript',
  '.json':'application/json', '.txt':'text/plain', '.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4'};
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
const manifest = JSON.parse(await fs.readFile(path.join(dir,'lernnetz-release.json'),'utf8'));
assert.match(manifest.version,/^[a-f0-9]{24}$/);
await fs.access(path.join(dir,'_lernnetz',manifest.version,'modules/study/network-v4-view.js'));
const data = path.join(dir,'inhalte/lernen/network-v4');
const parsed = await Promise.all(['overview','catalog','relations'].map(name=>fs.readFile(path.join(data,name+'.json'),'utf8').then(JSON.parse)));
const [overview,catalog,relations] = parsed;
const stepOverview=buildStepGroups(createV4Index({overview}).projection('steps'));
const semanticGroups=JSON.parse(await fs.readFile(path.join(data,'groups.json'),'utf8'));
const nodes = new Map([...overview.nodes,...catalog.nodes].map(node=>[node.id,node]));
const packageEdge=e=>e.kind==='v4-context-package'||e.kind==='v4-membership'&&e.status==='source-reviewed-membership';
const contexts=(parents,id)=>relations.edges.filter(e=>parents.includes(e.a)&&(!id||e.b===id)&&nodes.get(e.b)?.kind==='package'&&packageEdge(e));
const exactPackageIds=parents=>[...new Set(contexts(parents).map(e=>e.b))].sort();
const requests = [];
let optionalGroupsResponse='normal', heldRequired=null, requiredClosed=0, slowDeep=false;
let optionalGroupsClosed=0;
const server = createServer(async (req,res)=>{
  try {
    const url = new URL(req.url,'http://localhost');
    if (!url.pathname.startsWith(prefix)) { res.writeHead(404).end(); return; }
    const rel = decodeURIComponent(url.pathname.slice(prefix.length));
    const file = path.resolve(dir,rel.endsWith('/')||!rel?rel+'index.html':rel);
    if (!file.startsWith(dir+path.sep)) { res.writeHead(404).end(); return; }
    requests.push(url.pathname);
    if(heldRequired&&rel.endsWith('/network-v4/'+heldRequired+'.json')){
      res.on('close',()=>requiredClosed++);return;
    }
    if(slowDeep&&/\/network-v4\/(?:catalog|relations)\.json$/.test(rel))await wait(1600);
    if(rel.endsWith('/network-v4/groups.json')){
      if(optionalGroupsResponse==='malformed'){res.writeHead(200,{'Content-Type':'application/json'}).end('{}');return;}
      if(optionalGroupsResponse==='missing'){res.writeHead(404).end();return;}
      if(optionalGroupsResponse==='hang'){
        res.on('close',()=>{optionalGroupsClosed++;});return;
      }
    }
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
  const args = ['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--disable-background-networking',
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
  const active = q=>`(()=>{const x=${$(q)};if(!x||x.hidden)return false;return x.getClientRects().length>0&&getComputedStyle(x).visibility!=='hidden';})()`;
  const settle=async()=>ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))');
  const click = async selector=>{await eventually('!!'+$(selector),'missing control '+selector);await ev($(selector)+'.click()');await settle();};
  const clickText = async (selector,prefix0)=>{
    const expression=`${$$(selector)}.find(x=>x.textContent.trim().startsWith(${Q(prefix0)}))`;
    await eventually('!!'+expression,'missing button '+prefix0);
    await ev(expression+'.click()');
  };
  const open = async relative=>{
    const result=await cdp('Page.navigate',{url:home+relative});
    assert.ok(!result.errorText,result.errorText);
  };
  const setWidth=async (width,mobile=true)=>{
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:860,deviceScaleFactor:1,mobile});
    await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  };
  async function openV4(selected='all') {
    await open('faehigkeiten-baum.html?netz-v4='+selected);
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
  const fitBranch=async ()=>{
    const fit='[data-v5-branch-fit]';
    if(await ev(active(fit))&&await ev($(fit)+".getAttribute('aria-pressed')")!=='true'){
      await click(fit);
      await eventually($(fit)+".getAttribute('aria-pressed')==='true'", 'local fit did not restore complete branch');
    }
  };
  const renderedIds=(selector=nodesSelector)=>ev(`${$$(selector)}.map(n=>n.dataset.networkNode).sort()`);
  const allMarkersInFrame=()=>ev(`(()=>{
    const f=${svg}.getBoundingClientRect();
    return ${$$(nodesSelector+' .v4-dot')}.every(c=>{
      const b=c.getBoundingClientRect();
      return b.left>=f.left-1&&b.top>=f.top-1&&b.right<=f.right+1&&b.bottom<=f.bottom+1;
    });
  })()`);
  const select = async id=>{
    const expr=node(id);
    const actionable=`!!${expr} && ${expr}.getAttribute('aria-hidden')!=='true'`;
    if(!await ev(actionable))await fitBranch(true);
    await eventually(actionable,'no actionable graph node '+id);
    // Space focuses without activating a leaf. CDP separately tests pinch.
    await ev(expr+".dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true}))");
    await eventually(`${focus}===${Q(id)}`, 'node click did not select '+id);
    await eventually(`${node(id)}?.getAttribute('aria-pressed')==='true'&&!${graph}.hasAttribute('data-v4-focus-transition')`, 'focused SVG node not yet painted '+id);
    await settle();
  };
  async function search(query) {
    await ev(`${$('#search-input')}.value=${Q(query)}; ${$('#search-input')}.dispatchEvent(new Event('input',{bubbles:true}));`);
    await ev($('#graph-search')+'.requestSubmit()');
    await eventually(`${$$('#search-results li')}.length>0`, 'no graph result for '+query);
  }
  const queryResult = async (query, id) => {
    await search(query);
    const matching=`${$$('#search-results [data-v4-search-id]')}.find(x=>x.dataset.v4SearchId===${Q(id)})`;
    await eventually('!!'+matching, 'no exact result '+id+' for '+query);
    await ev(matching+'.click()');
    await eventually(`${focus}===${Q(id)}`, 'search did not focus canonical ID '+id);
    await eventually(`${node(id)}?.getAttribute('aria-pressed')==='true'&&!${graph}.hasAttribute('data-v4-focus-transition')`, 'focused SVG node not yet painted '+id);
    await settle();
  };
  const geometry = async id => ev(`(()=>{const target=${node(id)};if(!target)return null;
    const q=target.querySelector('circle')||target,r=q.getBoundingClientRect(), s=${svg}.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2,cx:s.left+s.width/2,cy:s.top+s.height/2,
       svg:[s.left,s.top,s.right,s.bottom],viewport:[innerWidth,innerHeight]};
  })()`);
  async function center(id) {
    const check=`(()=>{const n=${node(id)};if(!n)return false;
      const r=(n.querySelector('circle')||n).getBoundingClientRect(), s=${svg}.getBoundingClientRect();
      return Math.hypot(r.left+r.width/2-s.left-s.width/2,r.top+r.height/2-s.top-s.height/2)<=12;})()`;
    if(await ev(`${graph}.dataset.v5Adaptive==='true'`)&&!await ev(check))await click('#zoom-center');
    await eventually(check,'node '+id+' not centered within 12 CSS px');
  }
  async function pinch(x,y,axis,start=14,finish=46,whileHeld=async()=>{}) {
    const points=(radius)=>[[-radius,1],[radius,2]].map(([amount,id])=>({
      x:x+(axis==='x'?amount:0),y:y+(axis==='y'?amount:0),radiusX:1,radiusY:1,id,
    }));
    await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(start)});
    for(let i=1;i<=8;i++) await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(start+(finish-start)*i/8)});
    await whileHeld();
    await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  async function shrinkBranch(fromId, toId, fromScale, expectedCamera, {steps=1}={}) {
    const stored=mode=>`JSON.parse(sessionStorage.getItem('a1-kurs-lernnetz-v4:all')).views[${Q(mode)}]`;
    const cameraState=stored(await ev(mode));
    const scale=cameraState+'.frame.camera.z';
    await scrollGraph();
    // Contractions start at the viewport centre, never a random neighbour.
    const touch=await ev(`(()=>{const r=${svg}.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()`);
    const oldLevel=await ev(level), history=await ev(cameraState+'.history.length');
    if(steps===3)for(let i=1;i<3;i++){
      await pinch(touch.x,touch.y,'x',40,34);
      assert.equal(await ev(focus),fromId,'small contraction left the current node');
      const optical=await ev(scale);
      assert.ok(Math.abs(optical/fromScale-.85**i)<.025,'small contractions did not accumulate optically');
    }
    await pinch(touch.x,touch.y,'x',40,steps===3?34:23,async()=>{
      assert.equal(await ev(focus),fromId,'Back occurred before both fingers were released');
      await settle();
      // Record the actual old point on each rendered transition frame. A
      // mutation observer samples even if CDP scheduling misses the first RAF.
      await ev(`(()=>{
        const s=${svg}, id=${Q(fromId)};
        const point=()=>{const c=${node(fromId)}?.querySelector('.v4-dot');return c?[Number(c.getAttribute('cx')),Number(c.getAttribute('cy'))]:null;};
        window.testBackTrace={start:point(),samples:[]};
        const observer=new MutationObserver(()=>{
          if(!s.querySelector('[data-v4-back-track]'))return;
          window.testBackTrace.samples.push(point());
        });
        observer.observe(s,{attributes:true,subtree:true,childList:true});
        window.testBackTraceStop=()=>observer.disconnect();
      })()`);
    });
    await eventually(`${focus}===${Q(toId)}`,'decisive pinch did not restore previous focus');
    await eventually(`!${graph}.hasAttribute('data-v4-focus-transition')`,'pinch Back animation did not settle');
    await settle();
    assert.equal(await ev(cameraState+'.history.length'),history-1,'pinch moved back more than one actual history frame');
    assert.deepEqual(await ev(cameraState+'.frame.camera'),expectedCamera,'pinch drifted off the exact prior frame');
    const trace=await ev('window.testBackTraceStop();window.testBackTrace');
    assert.ok(trace.start&&trace.samples.length>0&&trace.samples.every(Boolean),'previous node was not visibly tracked');
    assert.ok(Math.hypot(trace.start[0]-trace.samples[0][0],trace.start[1]-trace.samples[0][1])<4,'previous node jumped on the first Back frame');
    if(oldLevel>2&&toId==='t:person')assert.equal(await ev(level),2,'deeper pinch skipped the actual parent level');
  }
  const assertTouchOnGraph=(p,r)=>ev(`[0,-${r},${r}].every(amount=>
    ${svg}.contains(document.elementFromPoint(${p.x}+(${Q(p.axis)}==='x'?amount:0),
      ${p.y}+(${Q(p.axis)}==='y'?amount:0))))`).then(ok=>assert.ok(ok,'CDP pinch target or finger would miss SVG: '+p.id));
  const capture=()=>ev(`JSON.stringify({mode:${mode},level:${level},focus:${focus},viewBox:${svg}.getAttribute('viewBox'),
    group:${graph}.dataset.v5Group??${graph}.dataset.stepGroup,nodes:${$$(nodesSelector)}.map(x=>[x.dataset.networkNode,x.querySelector('circle')?.getAttribute('cx'),x.querySelector('circle')?.getAttribute('cy')]).sort((a,b)=>a[0].localeCompare(b[0]))})`);
  const scrollGraph=()=>ev(svg+".scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})");
  async function pinchOn(id,{enough=36}={}) {
    await scrollGraph();
    const p=await geometry(id);
    assert.ok(p, 'pinch node geometry missing '+id);
    const distanceX=Math.min(p.x-p.svg[0],p.svg[2]-p.x,p.x,p.viewport[0]-p.x);
    const distanceY=Math.min(p.y-p.svg[1],p.svg[3]-p.y,p.y,p.viewport[1]-p.y);
    const axis=distanceX>distanceY?'x':'y';
    const radius=Math.min(50,Math.floor(Math.max(distanceX,distanceY)-3));
    assert.ok(radius>=enough,'node not reachable for full pinch within viewport '+id+': '+JSON.stringify(p));
    await pinch(p.x,p.y,axis,11,radius);
    await eventually(`${focus}===${Q(id)}`,'CDP pinch did not focus '+id);
    await center(id);
  }
  const checkWidth=async width=>{
    assert.equal(await ev('innerWidth'),width,'incorrect browser width');
    assert.ok(await ev('document.documentElement.scrollWidth<=innerWidth'),'course overflows viewport '+width);
  };
  const themeIds=()=>ev(`${$$(nodesSelector+'[data-node-kind=theme]')}.map(x=>x.dataset.networkNode)`);
  const threeKinds = new Set(['subtopic','package','entry']);
  const report=message=>console.log('PASS '+message);
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Network.setCacheDisabled',{cacheDisabled:true});
  await setWidth(320);
  await openV4('all'); // enter the origin before touching sessionStorage

  // Each record is an actual navigation, not a certification of usability.
  // A01 T02 has manual/return-path checks beyond geometry; these remain open.
  const specs=[{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"","zustand":"Start"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"","zustand":"Start"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:person","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:person:daily-routine","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:person:origin-appearance","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:person:family","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:person:personal-contact","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:wohnen","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:wohnen:rent-moving","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:wohnen:neighbors","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:wohnen:household","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:wohnen:rooms-furniture","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:umwelt","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:umwelt:plants-animals","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:umwelt:local-environment","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:umwelt:weather-seasons","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:reisen","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:reisen:train-timetable","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:reisen:travel-accommodation-luggage","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:reisen:directions-transport","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:essen","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:essen:ingredients","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:essen:cafe-restaurant","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:essen:food-drinks","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:essen:meals","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:einkauf","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:einkauf:grocery-shopping","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:einkauf:prices-quantities","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:einkauf:clothes-returns","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:einkauf:shops-goods","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:dienste","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:dienste:police-lostproperty","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:dienste:bank-payment","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:dienste:postal-telecom","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:dienste:publicoffice-medical","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:lernen","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:lernen:school-parents","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:lernen:instructions","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:lernen:language-course","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:arbeit","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:arbeit:timeoff","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:arbeit:schedule-break","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:arbeit:jobs-workplaces","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"t:freizeit","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:freizeit:events","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:freizeit:media-reading","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:freizeit:interests-sport","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"themes","ziel":"sub:freizeit:meet-invitations","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:1:words","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:2:words","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:2:grammar","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:2:reading","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:3:grammar","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:3:listening","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:3:reading","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:3:response","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:4:listening","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:4:reading","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:4:response","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:5:listening","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:5:reading","zustand":"Detail"},{"breite_px":"320","hoehe_px":"568","ansicht":"steps","ziel":"sgrp:5:response","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"","zustand":"Start"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"","zustand":"Start"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:person","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:person:daily-routine","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:person:origin-appearance","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:person:family","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:person:personal-contact","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:wohnen","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:wohnen:rent-moving","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:wohnen:neighbors","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:wohnen:household","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:wohnen:rooms-furniture","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:umwelt","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:umwelt:plants-animals","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:umwelt:local-environment","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:umwelt:weather-seasons","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:reisen","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:reisen:train-timetable","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:reisen:directions-transport","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:reisen:travel-accommodation-luggage","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:essen","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:essen:ingredients","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:essen:cafe-restaurant","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:essen:food-drinks","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:essen:meals","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:einkauf","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:einkauf:grocery-shopping","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:einkauf:clothes-returns","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:einkauf:prices-quantities","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:einkauf:shops-goods","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:dienste","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:dienste:police-lostproperty","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:dienste:postal-telecom","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:dienste:bank-payment","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:dienste:publicoffice-medical","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:lernen","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:lernen:school-parents","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:lernen:instructions","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:lernen:language-course","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:arbeit","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:arbeit:schedule-break","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:arbeit:timeoff","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:arbeit:jobs-workplaces","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"t:freizeit","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:freizeit:events","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:freizeit:interests-sport","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:freizeit:media-reading","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"themes","ziel":"sub:freizeit:meet-invitations","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:1:words","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:2:words","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:2:grammar","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:2:reading","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:3:grammar","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:3:listening","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:3:reading","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:3:response","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:4:listening","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:4:reading","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:4:response","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:5:listening","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:5:reading","zustand":"Detail"},{"breite_px":"360","hoehe_px":"800","ansicht":"steps","ziel":"sgrp:5:response","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"","zustand":"Start"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"","zustand":"Start"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:person","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:person:daily-routine","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:person:origin-appearance","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:person:family","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:person:personal-contact","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:wohnen","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:wohnen:rent-moving","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:wohnen:neighbors","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:wohnen:household","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:wohnen:rooms-furniture","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:umwelt","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:umwelt:local-environment","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:umwelt:plants-animals","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:umwelt:weather-seasons","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:reisen","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:reisen:train-timetable","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:reisen:directions-transport","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:reisen:travel-accommodation-luggage","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:essen","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:essen:ingredients","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:essen:cafe-restaurant","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:essen:food-drinks","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:essen:meals","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:einkauf","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:einkauf:grocery-shopping","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:einkauf:clothes-returns","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:einkauf:prices-quantities","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:einkauf:shops-goods","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:dienste","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:dienste:police-lostproperty","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:dienste:postal-telecom","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:dienste:bank-payment","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:dienste:publicoffice-medical","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:lernen","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:lernen:school-parents","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:lernen:instructions","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:lernen:language-course","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:arbeit","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:arbeit:timeoff","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:arbeit:schedule-break","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:arbeit:jobs-workplaces","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"t:freizeit","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:freizeit:events","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:freizeit:media-reading","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:freizeit:interests-sport","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"themes","ziel":"sub:freizeit:meet-invitations","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:1:words","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:2:words","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:2:grammar","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:2:reading","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:3:grammar","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:3:listening","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:3:reading","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:3:response","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:4:listening","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:4:reading","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:4:response","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:5:listening","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:5:reading","zustand":"Detail"},{"breite_px":"390","hoehe_px":"844","ansicht":"steps","ziel":"sgrp:5:response","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"","zustand":"Start"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"","zustand":"Start"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:person","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:person:origin-appearance","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:person:daily-routine","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:person:family","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:person:personal-contact","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:wohnen","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:wohnen:neighbors","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:wohnen:rent-moving","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:wohnen:household","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:wohnen:rooms-furniture","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:umwelt","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:umwelt:local-environment","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:umwelt:plants-animals","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:umwelt:weather-seasons","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:reisen","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:reisen:train-timetable","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:reisen:travel-accommodation-luggage","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:reisen:directions-transport","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:essen","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:essen:ingredients","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:essen:cafe-restaurant","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:essen:food-drinks","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:essen:meals","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:einkauf","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:einkauf:grocery-shopping","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:einkauf:clothes-returns","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:einkauf:prices-quantities","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:einkauf:shops-goods","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:dienste","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:dienste:police-lostproperty","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:dienste:postal-telecom","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:dienste:publicoffice-medical","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:dienste:bank-payment","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:lernen","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:lernen:instructions","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:lernen:language-course","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:lernen:school-parents","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:arbeit","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:arbeit:timeoff","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:arbeit:schedule-break","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:arbeit:jobs-workplaces","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"t:freizeit","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:freizeit:events","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:freizeit:interests-sport","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:freizeit:media-reading","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"themes","ziel":"sub:freizeit:meet-invitations","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:1:words","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:2:words","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:2:grammar","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:2:reading","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:3:grammar","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:3:listening","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:3:reading","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:3:response","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:4:listening","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:4:reading","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:4:response","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:5:listening","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:5:reading","zustand":"Detail"},{"breite_px":"430","hoehe_px":"932","ansicht":"steps","ziel":"sgrp:5:response","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"","zustand":"Start"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"","zustand":"Start"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:person","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:person:origin-appearance","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:person:daily-routine","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:person:family","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:person:personal-contact","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:wohnen","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:wohnen:neighbors","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:wohnen:rent-moving","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:wohnen:household","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:wohnen:rooms-furniture","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:umwelt","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:umwelt:local-environment","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:umwelt:plants-animals","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:umwelt:weather-seasons","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:reisen","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:reisen:train-timetable","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:reisen:directions-transport","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:reisen:travel-accommodation-luggage","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:essen","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:essen:ingredients","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:essen:cafe-restaurant","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:essen:food-drinks","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:essen:meals","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:einkauf","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:einkauf:shops-goods","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:einkauf:grocery-shopping","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:einkauf:clothes-returns","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:einkauf:prices-quantities","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:dienste","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:dienste:police-lostproperty","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:dienste:postal-telecom","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:dienste:bank-payment","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:dienste:publicoffice-medical","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:lernen","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:lernen:school-parents","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:lernen:instructions","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:lernen:language-course","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:arbeit","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:arbeit:timeoff","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:arbeit:schedule-break","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:arbeit:jobs-workplaces","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"t:freizeit","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:freizeit:events","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:freizeit:media-reading","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:freizeit:interests-sport","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"themes","ziel":"sub:freizeit:meet-invitations","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:1:words","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:2:words","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:2:grammar","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:2:reading","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:3:grammar","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:3:listening","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:3:reading","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:3:response","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:4:listening","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:4:reading","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:4:response","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:5:listening","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:5:reading","zustand":"Detail"},{"breite_px":"768","hoehe_px":"1024","ansicht":"steps","ziel":"sgrp:5:response","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"","zustand":"Start"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"","zustand":"Start"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:person","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:person:origin-appearance","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:person:daily-routine","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:person:family","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:person:personal-contact","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:wohnen","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:wohnen:neighbors","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:wohnen:rent-moving","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:wohnen:rooms-furniture","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:wohnen:household","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:umwelt","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:umwelt:plants-animals","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:umwelt:local-environment","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:umwelt:weather-seasons","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:reisen","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:reisen:train-timetable","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:reisen:travel-accommodation-luggage","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:reisen:directions-transport","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:essen","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:essen:ingredients","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:essen:cafe-restaurant","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:essen:food-drinks","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:essen:meals","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:einkauf","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:einkauf:shops-goods","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:einkauf:grocery-shopping","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:einkauf:clothes-returns","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:einkauf:prices-quantities","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:dienste","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:dienste:postal-telecom","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:dienste:police-lostproperty","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:dienste:bank-payment","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:dienste:publicoffice-medical","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:lernen","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:lernen:instructions","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:lernen:language-course","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:lernen:school-parents","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:arbeit","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:arbeit:jobs-workplaces","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:arbeit:schedule-break","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:arbeit:timeoff","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"t:freizeit","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:freizeit:events","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:freizeit:interests-sport","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:freizeit:media-reading","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"themes","ziel":"sub:freizeit:meet-invitations","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:1:words","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:2:words","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:2:grammar","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:2:reading","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:3:grammar","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:3:listening","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:3:reading","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:3:response","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:4:listening","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:4:reading","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:4:response","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:5:listening","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:5:reading","zustand":"Detail"},{"breite_px":"844","hoehe_px":"390","ansicht":"steps","ziel":"sgrp:5:response","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"","zustand":"Start"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"","zustand":"Start"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:person","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:person:daily-routine","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:person:family","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:person:origin-appearance","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:person:personal-contact","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:wohnen","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:wohnen:household","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:wohnen:neighbors","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:wohnen:rent-moving","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:wohnen:rooms-furniture","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:umwelt","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:umwelt:local-environment","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:umwelt:plants-animals","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:umwelt:weather-seasons","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:reisen","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:reisen:directions-transport","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:reisen:train-timetable","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:reisen:travel-accommodation-luggage","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:essen","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:essen:cafe-restaurant","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:essen:food-drinks","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:essen:ingredients","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:essen:meals","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:einkauf","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:einkauf:clothes-returns","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:einkauf:grocery-shopping","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:einkauf:prices-quantities","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:einkauf:shops-goods","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:dienste","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:dienste:bank-payment","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:dienste:police-lostproperty","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:dienste:postal-telecom","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:dienste:publicoffice-medical","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:lernen","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:lernen:instructions","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:lernen:language-course","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:lernen:school-parents","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:arbeit","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:arbeit:jobs-workplaces","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:arbeit:schedule-break","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:arbeit:timeoff","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"t:freizeit","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:freizeit:events","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:freizeit:interests-sport","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:freizeit:media-reading","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"themes","ziel":"sub:freizeit:meet-invitations","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:1:words","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:2:words","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:2:grammar","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:2:reading","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:3:grammar","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:3:listening","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:3:reading","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:3:response","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:4:listening","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:4:reading","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:4:response","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:5:listening","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:5:reading","zustand":"Detail"},{"breite_px":"1440","hoehe_px":"900","ansicht":"steps","ziel":"sgrp:5:response","zustand":"Detail"}];
  const results=[]; let current='', currentMode='';
  for (const row of specs) {
    const width=+row.breite_px,height=+row.hoehe_px, key=width+'x'+height;
    const out={...row,entry:'faehigkeiten-baum.html?netz-v4=all',evidence:'CDP emulation; no physical device',observed:false};
    try {
      if(key!==current){
        await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
        await cdp('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
        await ev("sessionStorage.removeItem('a1-kurs-lernnetz-v4:all')");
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
        const s=${svg}, root=${graph}, sel=${$('#selection')}, target=${node(row.ziel)};
        const dots=${$$(nodesSelector)};
        const labels=target?[...target.querySelectorAll('.v4-label')].map(x=>({text:x.textContent,lang:x.getAttribute('lang'),rect:rect(x)})):[];
        return {width:innerWidth,height:innerHeight,mode:root.dataset.viewMode,level:root.dataset.level,focus:root.dataset.focusId,group:root.dataset.stepGroup||null,graph:rect(s),navigation:rect(document.querySelector('.bottom-nav,nav[aria-label]')),search:rect(document.querySelector('#graph-search')),selected:rect(target),selectedLabel:labels,selectionText:(sel?.innerText||'').slice(0,800),actionLabels:[...document.querySelectorAll('#selection button,#selection a')].filter(x=>x.getClientRects().length).map(x=>x.innerText.trim()),visibleNodes:dots.length,visibleLines:s?.querySelectorAll('line,path').length||0,activeElement:document.activeElement?.outerHTML?.slice(0,300)||'',bodyScrollWidth:document.documentElement.scrollWidth};
      })()`);
      out.observed=true;
    } catch(error) {out.error=String(error?.message||error).slice(0,240);}
    results.push(out);console.log('MATRIX '+JSON.stringify(out));
  }
  const ok=results.filter(x=>x.observed).length;
  console.log('MATRIX_SUMMARY '+JSON.stringify({expected:434,total:results.length,observed:ok,errors:results.length-ok,ui:'synthetic CDP search and keyboard navigation; not a human, physical device or end-to-end T02 acceptance'}));
  if(errors.length)console.error('Browser exceptions:',JSON.stringify(errors));
  if(results.length!==434||ok!==434||errors.length)process.exitCode=1;
} catch(error){console.error('FATAL',error);process.exitCode=1;} finally {
  try{ws?.close();}catch{}
  if(child&&child.exitCode===null){child.kill();for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);}
  server.close();await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
