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
import {buildStepGroups} from '../modules/study/network-step-groups.js';
import {createV4Index} from '../modules/study/network-v4-data.js';
const dir = path.resolve(process.argv[2] || '.');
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
  const args = ['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
    '--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'];
  child = spawn(executable,args,{stdio:['ignore','ignore','pipe'],windowsHide:true});
  let launchError,stderr='';
  child.once('error',error=>{launchError=error;});
  child.stderr.on('data',chunk=>{stderr=(stderr+String(chunk)).slice(-1200);});
  let target;
  for(let i=0;i<300&&!target;i++) {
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
  // Exercise the real default network and its error paths, not an old-map
  // route or a static screenshot. The timeout is the production timeout.
  async function repairChecks(){
    const networkUrl='faehigkeiten-baum.html?netz-v4=all&view-repairs=';
    const key='a1-kurs-lernnetz-v4:all';
    const clearView=()=>ev(`sessionStorage.removeItem(${Q(key)})`);
    const loadStatus='[data-v4-load]', retry='[data-v4-retry]';
    heldRequired='overview';
    await open(networkUrl+'overview');
    await eventually(`${$(loadStatus)}?.textContent.includes('Netzdaten laden')`,'required overview never started');
    await eventually('!!'+$(retry),'hung overview did not recover',20000);
    assert.ok(requiredClosed>=1,'required overview was not aborted');
    heldRequired=null;await click(retry);
    await eventually(`${focus}==='a1-root'`,'overview retry did not mount');
    assert.ok(await ev('!!'+$('.v4-legend .v4-legend-cross')));
    assert.equal(await ev($('#graph-search button[type=submit] span')+".lang"),'zh-Hans');
    await click('#zoom-courses');
    assert.match(await ev($('#zoom-courses')+'.textContent'),/Astliste schließen/);
    await click('#zoom-courses');
    assert.match(await ev($('#zoom-courses')+'.textContent'),/Ast als Liste/);
    await ev(`${$('#sequence-toggle')}.checked=true;${$('#sequence-toggle')}.dispatchEvent(new Event('change'))`);
    await eventually(`${$('#sequence-status')}.textContent.includes('Keine sichtbare Lernreihenfolge')`,'sequence claim is not aligned with drawn edges');
    assert.equal(await ev($('#sequence-status span[lang]')+'.lang'),'zh-Hans');
    await ev(`${$('#sequence-toggle')}.checked=false;${$('#sequence-toggle')}.dispatchEvent(new Event('change'))`);

    slowDeep=true;
    await selectStartWithoutAwait('t:person');
    await eventually(`${$(loadStatus)}.textContent.includes('Netzdaten laden')`,'delayed deep navigation never started');
    await click('#zoom-reset');await wait(1800);slowDeep=false;
    assert.equal(await ev(focus),'a1-root','stale deep request changed the view after reset');
    assert.equal(await ev($(loadStatus)+'.textContent'),'','stale load message survived reset');
    await clearView();await open(networkUrl+'deep');
    await eventually(`${focus}==='a1-root'`,'fresh deep-check overview did not mount');
    heldRequired='relations'; const before=requiredClosed;
    await selectStartWithoutAwait('t:person');
    await eventually('!!'+$(retry),'hung deep relations did not recover',20000);
    assert.ok(requiredClosed>before,'required relations were not aborted');
    heldRequired=null;await click(retry);
    await eventually(`${focus}==='t:person'`,'deep retry lost intended target');

    assert.equal(await ev($('#group-picker')+'.value'),'t:person');
    await queryResult('Arbeit','t:arbeit');
    assert.equal(await ev($('#group-picker')+'.value'),'t:arbeit','search left a stale area selection');
    assert.ok(await ev(`(()=>{const r=${svg}.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight;})()`),'search did not reveal its result on the map');
    assert.equal(await ev('document.activeElement?.dataset?.networkNode'),'t:arbeit','search did not focus its map result');
    await select('sub:arbeit:jobs-workplaces');
    await ev(`${node('sub:arbeit:jobs-workplaces')}.focus({preventScroll:true});document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))`);
    await eventually(`${focus}==='t:arbeit' && document.activeElement?.dataset?.networkNode==='t:arbeit'`,'Escape lost focus or did not return one graph frame');

    await reset();
    const edge='v4:theme:t:arbeit';
    await ev(`${$('[data-v4-edge-picker]')}.open=true;${$('[data-v4-edge-select]')}.value=${Q(edge)};${$('[data-v4-edge-select]')}.dispatchEvent(new Event('change'))`);
    await click('[data-v4-edge-open]');await eventually(active('#skill-related-notes'),'ordinary edge missing its explanation');
    await click('#cross-only');await eventually('!'+active('#skill-related-notes'),'hidden edge retained its old explanation');
    await click('#cross-only');

    await search('a');
    const more=`${$$('#search-results button')}.find(x=>x.textContent.startsWith('Weitere Treffer'))`;
    await ev(`${more}.focus();${more}.click()`);
    await eventually(`document.activeElement===${$$('[data-v4-search-id]')}[40]`,'expanded result page skipped first new keyboard target');
    await ev(`${more}.focus();${more}.click()`);
    await eventually(`document.activeElement===${$$('[data-v4-search-id]')}[80]`,'second expansion skipped first new keyboard target');

    await queryResult('sub:person:personal-contact','sub:person:personal-contact');
    await click('#zoom-courses');
    const lastPackage='#zoom-course [data-v4-list-node="package:set:themenwortschatz-m10"]';
    await eventually('!!'+$(lastPackage),'branch list omitted an actual package');
    await ev(`window.testSelectedListButton=${$(lastPackage)};window.testSelectedListButton.focus();window.dispatchEvent(new StorageEvent('storage',{key:null}))`);
    assert.ok(await ev('document.activeElement===window.testSelectedListButton&&window.testSelectedListButton.isConnected'),'progress refresh replaced focused list control');
    await click('#zoom-courses');

    for(const [sub,id] of [
      ['sub:person:personal-contact','package:set:finder-07'],
      ['sub:reisen:directions-transport','t:reisen']
    ]){
      await queryResult(sub,sub);await fitBranch(true);await scrollGraph();
      const p=await geometry(id);assert.ok(p,'dense branch centre missing '+id);
      await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y,radiusX:1,radiusY:1,id:1}]});
      await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await eventually(`${focus}===${Q(id)}`,'tap at dense exact circle centre did not select '+id);
    }

    await switchMode('steps');await queryResult('menschen-transfer-rueckruf','menschen-transfer-rueckruf');
    await ev(`${$('#group-picker')}.value='stage:2';${$('#group-picker')}.dispatchEvent(new Event('change'))`);
    assert.equal(await ev($('#group-picker')+'.value'),'stage:2','current focus overrode explicit stage picker change');
    assert.ok(await ev(`${$('#node-picker')}.options.length>1`),'explicit stage picker failed to populate nodes');
    await queryResult('grundlagen-ziffern','grundlagen-ziffern');
    assert.equal(await ev($('#group-picker')+'.value'),'stage:1','external focus left old stage selected');
    await clearView();await open('faehigkeiten-baum.html?netz-v4=legacy');
    await eventually('!!'+$('.legend .key-verb-reference'),'legacy line legend changed');
    report('320px: required load timeout and retry (overview/deep), reset while pending, synchronized filters, reveal/focus, Escape, list completeness and progress focus, two dense taps, search pagination and truthful bilingual legend/status');
  }
  async function selectStartWithoutAwait(id){
    const expr=node(id);await eventually('!!'+expr,'target not rendered '+id);
    await ev(expr+".dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true}))");
  }
  await repairChecks();
  if(process.env.NETZ_VIEW_REPAIR_ONLY!=='1'){
  // The published course now opens the complete new graph; explicit legacy remains available.
  await open('#start');
  const courseLink='a[href*="faehigkeiten-baum.html"]';
  await click(courseLink);
  await eventually("location.pathname.endsWith('/faehigkeiten-baum.html')&& document.querySelector('#graph').dataset.networkV4==='all'",'complete graph from course nav');
  assert.equal(await ev(`${graph}.dataset.networkV4`),'all');
  await open('faehigkeiten-baum.html?netz-v4=legacy');
  await eventually("!!document.querySelector('#group-picker option:nth-child(7)')",'explicit legacy fallback unavailable');
  assert.equal(await ev(`${$('#group-picker')}.options.length`),7,'legacy group aliases missing');
  await open('#lernweg/faehigkeiten');
  await eventually('!!'+$('[data-skill-view="uebersicht"]'),'old A1 route broken');
  for (const id of ['grundlagen','menschen','einkaufen','unterwegs','organisation']) {
    await open('#lernweg/faehigkeiten/'+id);
    await eventually('!!'+$('[data-skill-view="'+id+'"]'),'old group bookmark broken: '+id);
  }
  await open('#lernweg/pilot-zug');
  await eventually("!!document.querySelector('.rail-pilot')",'old Zug pilot route broken');
  report('real course default thematic graph, explicit opt-out legacy, A1 and six old routes');
  const v1Key='a1-kurs-lernnetz-ansicht-v1';
  const v1=JSON.stringify({selected:'organisation-formular-lesen',group:'organisation',cross:false,view:{x:80,y:-50,z:2}});
  const allKey='a1-kurs-lernnetz-v4:all';
  await ev(`sessionStorage.removeItem(${Q(allKey)});sessionStorage.setItem(${Q(v1Key)},${Q(v1)})`);
  await openV4('all');
  await eventually(`${focus}==='organisation-formular-lesen'`,'legacy context bridge lost exact safe selected ID');
  await center('organisation-formular-lesen');
  assert.equal(await ev(`sessionStorage.getItem(${Q(v1Key)})`),v1,'V4 mutated original v1 session');
  await ev(`sessionStorage.removeItem(${Q(allKey)});sessionStorage.removeItem(${Q(v1Key)})`);
  report('cold first V4 mount carries exact v1 selection without mutating the legacy session');


  // Each viewport reaches both projections, not only a screenshots fixture.
  for (const [width,mobile] of [[320,true],[390,true],[1280,false]]) {
    await setWidth(width,mobile);
    const coldRequests=requests.length;
    await openV4('all');
    await reset(); await switchMode('themes'); await reset();
    await checkWidth(width);
    const allThemes=await themeIds();
    assert.equal(new Set(allThemes).size,10,'ten overview themes at '+width);
    await ev('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
    const labelRects=await ev(`(()=>{const s=${svg}.getBoundingClientRect();
      return ${$$(nodesSelector+'[data-node-kind=theme]')}.map(g=>({
        id:g.dataset.networkNode,zh:!!g.querySelector('.v4-label[lang=zh-Hans]'),
        labels:[...g.querySelectorAll('.v4-label')].map(e=>{const b=e.getBoundingClientRect();return [b.left-s.left,b.top-s.top,b.right-s.left,b.bottom-s.top];}),
        size:[s.width,s.height],
      }));
    })()`);
    const labels=labelRects.flatMap(row=>row.labels.map(rect=>({id:row.id,rect,size:row.size})));
    assert.ok(labelRects.every(row=>row.zh&&row.labels.length===2),'missing rendered DE/ZH theme labels at '+width+': '+JSON.stringify(labelRects.filter(row=>!row.zh||row.labels.length!==2)));
    for(const {id:labelId,rect:[l,t,r,b],size:[w,h]} of labels)assert.ok(l>=-1&&t>=-1&&r<=w+1&&b<=h+1,'clipped label '+labelId+' at '+width);
    for(let i=0;i<labels.length;i++)for(let j=i+1;j<labels.length;j++){
      if(labels[i].id===labels[j].id)continue;
      const [l,t,r,b]=labels[i].rect,[L,T,R,B]=labels[j].rect;
      assert.ok(Math.min(r,R)-Math.max(l,L)<=1||Math.min(b,B)-Math.max(t,T)<=1,
        'overlapping theme label boxes at '+width+': '+labels[i].id+' / '+labels[j].id);
    }
    await switchMode('steps');
    const bands=await eventually(`(()=>{
      const rects=${$$('#graph > svg [data-v4-stage-band]')};
      const headings=${$$('#graph > svg [data-v4-stage-header]')};
      return rects.length===5&&headings.length===5&&rects.map((r,i)=>[
        Number(r.dataset.v4StageBand),Number(r.dataset.bandY),Number(r.dataset.bandHeight),
        headings[i].textContent,Boolean(headings[i].querySelector('[lang=zh-Hans]'))]);
    })()`,'five readable top-down bilingual learning bands missing at '+width);
    assert.deepEqual(bands.map(([stage])=>stage),[1,2,3,4,5]);
    assert.ok(bands.every((band,i)=>band[3].trim().length>4&&band[4]&&(!i||band[1]-(bands[i-1][1]+bands[i-1][2])>=6)));
    const groups=await ev(`${$$('[data-step-group-node]')}.map(n=>[n.dataset.stepGroupNode,+n.dataset.stepMemberCount]).sort()`);
    assert.deepEqual(groups,stepOverview.groups.map(g=>[g.id,g.members.length]).sort());
    assert.equal(groups.reduce((n,[,count])=>n+count,0),113);
    assert.equal(await ev(`${$('#graph [data-step-target-total]')}.dataset.stepTargetTotal`),'108');
    for(const [key,targets] of [['sgrp:1:words','8'],['sgrp:2:words','19']]){
      assert.equal(await ev(`${node(key)}.dataset.stepTargetCount`),targets);
    }

    assert.equal(await ev(`${$$(nodesSelector+'[data-node-kind=skill]')}.length`),0);
    assert.ok(await ev(`${$$('[data-step-lane-head]')}.length===5&&
       ${$$('[data-step-lane-head]')}.every(e=>e.querySelector('[lang=zh-Hans]'))`));
    const height=await ev(`${svg}.getBoundingClientRect().height`);
    assert.ok(bands[0][1]>=0&&bands.at(-1)[1]+bands.at(-1)[2]<=height,'last stage clipped at '+width);
    assert.ok(await allMarkersInFrame(),'group marker clipped at '+width);
    const bundles=await ev(`${$$('[data-step-bundle-count]')}.map(e=>[e.dataset.edgeId,+e.dataset.stepBundleCount]).sort()`);
    assert.deepEqual(bundles,stepOverview.bundles.map(e=>[e.id,e.originals.length]).sort());
    assert.ok(requests.slice(coldRequests).every(url=>!url.endsWith('/network-v4/catalog.json')&&!url.endsWith('/network-v4/relations.json')),
      'cold steps should not have to fetch catalog or relations');
    await checkWidth(width);
    if(width===320){
      await click('[data-v2-map-search]');
      assert.equal(await ev('document.activeElement?.id'),'search-input');
      assert.ok(await ev(active('[data-v2-map-back]')),'map back control is not visible');
      for(const group of stepOverview.groups){
        await selectStartWithoutAwait(group.id);
        await eventually(`${graph}.dataset.stepGroup===${Q(group.id)}`,'A04 group did not open '+group.id);
        assert.equal(await ev(`${$('#graph-zoom-level [data-learning-stage]')}.dataset.learningStage`),String(group.stage));
        assert.equal(await ev(level),2,'learning stage changed the semantic zoom depth');
        const titleOf=async expression=>ev(`(()=>{const e=${expression};return {de:e?.firstChild?.textContent??'',zh:e?.querySelector('[lang=zh-Hans]')?.textContent.trim()??''};})()`);
        const groupHeading=await titleOf($('#selection h2'));
        assert.deepEqual(groupHeading,{de:group.title[0],zh:group.title[1]},'wrong bilingual heading for '+group.id);
        if(group.members.length===1)assert.match(await ev($('#selection')+'.textContent'),/1 Lernschritt(?!e)/);
        await click('#zoom-courses');
        await eventually(active('#zoom-course'),'A04 group list not visible '+group.id);
        assert.deepEqual((await ev(`${$$('#zoom-course [data-v4-list-node]')}.map(e=>e.dataset.v4ListNode)`)).sort(),[...group.members].sort(),'A04 list differs from the group '+group.id);
        const member=group.rows[0].node, memberButton=`${$$('#zoom-course [data-v4-list-node]')}.find(e=>e.dataset.v4ListNode===${Q(member.id)})`;
        assert.deepEqual(await titleOf(memberButton),{de:member.title[0],zh:member.title[1]},'A04 wrong bilingual list entry '+member.id);
        await ev(memberButton+'.click()');
        await eventually(`${focus}===${Q(member.id)}&&${node(member.id)}?.getAttribute('aria-pressed')==='true'`,'A04 list did not choose its map task '+member.id);
        assert.deepEqual(await titleOf($('#selection h2')),{de:member.title[0],zh:member.title[1]},'A04 map title differs from list '+member.id);
        const label=await ev(`${node(member.id)}.getAttribute('aria-label')`);
        assert.ok(member.title.every(t=>label.includes(t)),'A04 selected map node missing bilingual name '+member.id);
        assert.equal(await ev(`${$('#graph-zoom-level [data-learning-stage]')}.dataset.learningStage`),String(group.stage));
        const memberLevel=await ev(level);
        await click('#zoom-in');
        assert.equal(await ev(level),memberLevel,'A04 optical zoom changed depth '+member.id);
        assert.equal(await ev(`${$('#graph-zoom-level [data-learning-stage]')}.dataset.learningStage`),String(group.stage));
        await click('[data-v2-map-back]');await eventually(`${graph}.dataset.stepGroup===${Q(group.id)}`,'A04 back did not restore group '+group.id);
        await click('#zoom-courses');
        await click('[data-v2-map-back]');await eventually(`${level}===1`,'A04 back did not leave '+group.id);
      }
    }
    await switchMode('themes');
    assert.deepEqual(await themeIds(),allThemes,'mode switch discarded theme overview');
    const subtopicIds=()=>ev(`${$$(nodesSelector+'[data-node-kind=subtopic]')}.map(n=>n.dataset.networkNode).sort()`);
    const overviewIds=new Set(await subtopicIds());
    const shared=overview.edges.filter(e=>e.kind==='v4-shared-context');
    assert.ok(shared.length>0,'reviewed shared-context evidence missing');
    assert.deepEqual(await ev(`${$$('#graph > svg [data-edge-kind=v4-shared-context]')}.map(e=>e.dataset.edgeId).sort()`),
      shared.map(e=>e.id).sort(),'overview omitted or invented a shared-context edge');
    for(const id of allThemes){
      const children=overview.edges.filter(e=>e.kind==='v4-membership'&&e.a===id&&nodes.get(e.b)?.kind==='subtopic')
        .map(e=>e.b).sort();
      assert.ok(children.every(x=>overviewIds.has(x)),'overview ghost node absent from '+id);
      if(id==='t:arbeit')assert.deepEqual(children,['sub:arbeit:jobs-workplaces','sub:arbeit:schedule-break','sub:arbeit:timeoff']);
      assert.equal(await ev(`Number(${node(id)}.dataset.v4OwnedCount)`),children.length);
      await select(id);await settle();
      assert.equal(await ev(level),2);
      await fitBranch(true);
      assert.deepEqual(await subtopicIds(),children,'focused subtopics differ from zoom 1: '+id);
      assert.deepEqual(await ev(`${$$(nodesSelector+':not([data-v4-next-layer])')}.map(n=>n.dataset.nodeKind).filter(k=>!['root','theme','subtopic'].includes(k))`),[],
        'zoom 2 promoted a preview beyond its semantic depth: '+id);
      const previews=await ev(`${$$(nodesSelector+'[data-v4-next-layer]')}.map(n=>[n.dataset.networkNode,n.dataset.v4NextLayer])`);
      assert.equal(new Set(previews.map(x=>x[0])).size,previews.length);
      assert.ok(previews.every(([,kind])=>kind==='package'));
      assert.deepEqual(previews.map(([id])=>id).sort(),exactPackageIds(children),'wrong exact package preview IDs: '+id);
      assert.equal(await ev(`Number(${$('#graph [data-v4-map-counts] [data-v4-next-count]')}.dataset.v4NextCount)`),previews.length);
      await click('#zoom-courses');
      await eventually(active('#zoom-course'),'optional theme list missing');
      const listed=await ev(`${$$('#zoom-course [data-v4-list-node]')}.map(n=>n.dataset.v4ListNode)`);
      assert.deepEqual(listed.filter(x=>x!==id&&x!=='a1-root').sort(),children,'list bypassed theme zoom depth: '+id);
      await click('#zoom-courses');
      await click('#zoom-out');
      await eventually(`${level}===1`,'theme zoom-out missed exact prior overview');
      await settle();
    }
    report(width+'px: 10 bilingual themes, exact ghost/focus/list IDs, only reviewed crosslinks, both projections, no horizontal overflow');
  }

  for(const width of [320,390]){
    await setWidth(width);await switchMode('themes');await reset();await settle();
    const labels=await ev(`${$$(nodesSelector+'[data-v4-label-side]')}.map(g=>{
      const circle=g.querySelector('.v4-dot'),x=Number(circle.getAttribute('cx')),y=Number(circle.getAttribute('cy')),r=Number(circle.getAttribute('r'));
      const box=g.querySelector('rect').getBBox(),side=g.dataset.v4LabelSide;
      const all=[...g.querySelectorAll('.v4-label')];
      const near=side==='above'&&Math.abs(y-box.y-box.height-r-4)<.1&&all.every(t=>
        t.getAttribute('text-anchor')==='middle'&&Math.abs(Number(t.getAttribute('x'))-x)<.1);
      return [g.dataset.networkNode,near,all.length,box.x,box.y,box.x+box.width,box.y+box.height];
    })`);
    assert.equal(labels.filter(([id,near])=>near&&id.startsWith('t:')).length,10,'a main themed title was not visible above its circle');
    assert.ok(labels.some(([id,near,lines])=>id==='t:einkauf'&&near&&lines===2),'bilingual Einkauf label detached or unavailable');
    assert.ok(labels.every(row=>row[1]),'a rendered label has a glyph anchor away from its exact node');
    await select('t:freizeit');await settle();
    const ghosts=nodesSelector+'[data-v4-next-layer=package]';
    const centers=selector=>ev(`${$$(selector)}.map(g=>[g.dataset.networkNode,...['cx','cy'].map(k=>+g.querySelector('circle').getAttribute(k))])`);
    await fitBranch(true);
    assert.equal((await centers(ghosts)).length,58,'whole branch fit lost Freizeit packages');
    const candidates=nodesSelector+'[data-node-kind=subtopic]';
    const before=await centers(candidates);
    const count=await ev(`${graph}.dataset.v5SceneNodes`);
    await click('#zoom-in');
    const after=await centers(candidates);
    assert.equal(await ev(level),2,'ordinary zoom opened a different thematic branch');
    assert.equal(await ev(`${graph}.dataset.v5SceneNodes`),count,'zoom discarded canonical IDs from scene');
    const diff=(a,b)=>Math.hypot(a[1]-b[1],a[2]-b[2]);
    const matched=before.filter(x=>after.some(y=>y[0]===x[0]));
    if(matched.length>=2){
      const pair=matched.slice(0,2);
      assert.ok(diff(...pair.map(x=>after.find(y=>y[0]===x[0])))>1.28*diff(...pair),
        'zoom did not spread visible node positions beyond ordinary magnification');
    }else assert.equal(await ev(active('[data-v5-branch-hint]')),true,'offscreen nodes lack visible navigation hint');
    await reset();
  }
  for(const width of [320,390,1280]){
    await setWidth(width,width<1024);await switchMode('themes');await reset();await settle();await select('t:freizeit');
    const screen=await ev(`(()=>{
      const toolbar=${$('#graph [data-v4-map-toolbar]')},visible=${svg}.getBoundingClientRect();
      const header=toolbar.getBoundingClientRect(), info=${$('#graph [data-v4-map-info]')}.getBoundingClientRect();
      const done=${$('#graph-zoom-level')}.getBoundingClientRect();
      const trail=${$('[data-v4-trail]')}.getBoundingClientRect();
      const controls=[...toolbar.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
      return {h:header.height,below:header.bottom<=trail.top+.5&&trail.bottom<=visible.top+.5,infoBelow:info.top>=visible.bottom,caption:done.height,canvas:visible.height,
        controlsFit:controls.every(r=>r.height>=43&&r.left>=header.left-1&&r.right<=header.right+1)};
    })()`);
    assert.ok(screen.below&&screen.infoBelow&&screen.controlsFit&&screen.canvas>=380,'map toolbar overlaps, omits or clips controls at '+width);
    assert.ok(screen.caption<27&&screen.h< (width===1280?66:130),'map toolbar grew a height of '+screen.h+' @ '+width);
  }
  await setWidth(390);await reset();
  report('320/390px: attached bilingual theme labels and progressive Freizeit spread');

  // Real two-finger gestures: reveal bilingual hints before touchEnd, preserve
  // the overview on ordinary gestures, and allow a strong exact shortcut.
  async function chooseExactPoint(selector,{reading=false}={}){
    await scrollGraph();
    return ev(`(()=>{
      const s=${svg}.getBoundingClientRect(), all=${$$(nodesSelector)}.map(g=>{
        const c=g.querySelector('circle').getBoundingClientRect(),r=g.querySelector('rect')?.getBoundingClientRect();
        return {id:g.dataset.networkNode,x:c.left+c.width/2,y:c.top+c.height/2,radius:c.width/2,r};
      });
      const points=${$$(selector)}.filter(g=>g.getAttribute('aria-hidden')!=='true').map(g=>all.find(x=>x.id===g.dataset.networkNode));
      const safe=points.flatMap(p=>{
        const hx=Math.min(p.x-s.left,s.right-p.x,p.x,innerWidth-p.x);
        const hy=Math.min(p.y-s.top,s.bottom-p.y,p.y,innerHeight-p.y);
        if(hx<0||hy<0||!${svg}.contains(document.elementFromPoint(p.x,p.y)))return [];
        // The weak pinch keeps this exact pixel anchored. Its two bilingual
        // lines cannot physically fit above a dot at y=24px or x=10px.
        // Strong direct jumps are still tested on those clipped targets.
        if(${reading}&&(p.y-s.top<46||hx<45))return [];
        const axis=hx>hy?'x':'y',radius=Math.floor(Math.max(hx,hy))-3;
        const hits=all.filter(q=>Math.hypot(p.x-q.x,p.y-q.y)<=q.radius||
          q.r&&p.x>=q.r.left&&p.x<=q.r.right&&p.y>=q.r.top&&p.y<=q.r.bottom);
        const clearance=Math.min(...all.filter(q=>q!==p).map(q=>Math.hypot(p.x-q.x,p.y-q.y)));
        return hits.length===1&&radius>=36&&clearance>=12?[{id:p.id,x:p.x,y:p.y,axis,radius,clearance}]:[];
      });
      return safe.sort((a,b)=>b.clearance-a.clearance)[0]??null;
    })()`);
  }
  for(const width of [320,390]){
    await setWidth(width);
    await openV4('all');await switchMode('themes');await reset();
    const ghosts=nodesSelector+'[data-node-kind=subtopic]', named=ghosts+'[data-v4-zoom-label]';
    const exact=await chooseExactPoint(ghosts);
    assert.ok(exact,'no exact small point at '+width);
    assert.equal(await ev(`${$$(named)}.length`),0);
    const original=await capture();
    await pinch(exact.x,exact.y,exact.axis,15,27,async()=>{
      await eventually(`${$$(named)}.some(g=>g.querySelector('.v4-label')&&g.querySelector('.v4-label[lang=zh-Hans]'))`,'ordinary live pinch did not reveal bilingual labels at '+width);
      assert.equal(await ev(level),1);assert.equal(await ev(mode),'themes');
      assert.equal(await ev(focus),'a1-root');
    });
    await settle();
    assert.equal(await ev(level),1);assert.equal(await ev(focus),'a1-root');
    assert.ok(await ev(`${$$(named)}.length>0`),'labels vanished upon releasing the ordinary pinch');
    await pinch(exact.x,exact.y,exact.axis,27,15);
    await eventually(`${$$(named)}.length===0`,'zooming back out did not hide preview labels');
    await reset();
    const target=await chooseExactPoint(ghosts);
    assert.ok(target,'no deliberate exact target at '+width);
    await pinch(target.x,target.y,target.axis,10,36,async()=>{
      await settle();
      assert.equal(await ev(level),1,'overview changed before touchEnd');
    });
    await eventually(`${focus}===${Q(target.id)}&&${level}===3`,'strong ghost pinch did not go straight 1 → 3');
    await eventually(`!${graph}.hasAttribute('data-v4-focus-transition')`,'direct focus handoff did not settle');
    await click('#zoom-out');
    await eventually(`${level}===1`,'Back after direct zoom did not restore overview');await settle();
    assert.equal(await capture(),original,'strong exact shortcut altered prior overview camera');

    if(width===320){
      const blocked=await chooseExactPoint(ghosts);
      assert.ok(blocked,'no exact dot for cancellation regression');
      // Cancel only the first finger; releasing the second one must not
      // navigate even after the exact ghost exceeded the same threshold.
      await ev(`(()=>{
        const s=${svg},p=${Q(blocked)};
        const fire=(type,id,delta)=>s.dispatchEvent(new PointerEvent(type,{
          pointerId:id,pointerType:'touch',button:0,bubbles:true,
          clientX:p.x+(p.axis==='x'?delta:0),clientY:p.y+(p.axis==='y'?delta:0)
        }));
        fire('pointerdown',801,-10);fire('pointerdown',802,10);
        fire('pointermove',801,-26);fire('pointermove',802,26);
        fire('pointercancel',801,-26);fire('pointerup',802,26);
      })()`);
      await settle();assert.equal(await ev(level),1,'remaining finger committed a cancelled direct pinch');
      await reset();
      await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      const motionless=await chooseExactPoint(ghosts);
      assert.ok(motionless);
      await ev(`window.__v4MotionUsed=false;window.__v4MotionObserver=new MutationObserver(()=>{
        if(${graph}.hasAttribute('data-v4-focus-transition'))window.__v4MotionUsed=true;
      });window.__v4MotionObserver.observe(${graph},{attributes:true,attributeFilter:['data-v4-focus-transition']});`);
      await pinch(motionless.x,motionless.y,motionless.axis,10,23);
      await eventually(`${focus}===${Q(motionless.id)}&&${level}===3`,'reduced motion removed the direct skip');
      assert.equal(await ev('window.__v4MotionUsed'),false,'reduced motion still animated the handoff');
      await ev('window.__v4MotionObserver.disconnect()');
      await cdp('Emulation.setEmulatedMedia',{features:[]});
      await click('#zoom-out');await eventually(`${level}===1`,'reduced motion direct skip broke Back');
    }

    await select('t:person');await settle();
    const packageGhost=nodesSelector+'[data-v4-next-layer=package]';
    const pack=await chooseExactPoint(packageGhost,{reading:true});
    assert.ok(pack,'no exact package preview at '+width);await assertTouchOnGraph(pack,27);
    await pinch(pack.x,pack.y,pack.axis,15,27,async()=>{
      await eventually(`${node(pack.id)}?.matches('[data-v4-zoom-label]')&&!!${node(pack.id)}.querySelector('.v4-label[lang=zh-Hans]')`,
        'focused theme pinch did not reveal the exact bilingual package preview '+pack.id+' @ '+width);
      const anchored=await geometry(pack.id);
      assert.ok(Math.hypot(anchored.x-pack.x,anchored.y-pack.y)<1.5,'preview dot moved away from pinch anchor');
      assert.equal(await ev(level),2);
    });
    await pinch(pack.x,pack.y,pack.axis,27,15);
    await eventually(`${level}===2&&${$$(packageGhost+'[data-v4-zoom-label]')}.length===0`,
      'local zoom-out popped history instead of hiding preview labels');
    if(width===390){
      const edgeId='package:set:finder-13',start=await geometry(edgeId);
      assert.ok(start,'missing actual package preview for pan-to-read');
      // A full branch fit no longer has to begin with this fixed dot near
      // the top. Deliberately pan it there using the same touch API learners use.
      const drag=async (dx,dy)=>{
        const [x,y]=await ev(`(()=>{const s=${svg}.getBoundingClientRect();return [s.left+s.width/2,s.top+s.height/2];})()`);
        const point=f=>[{x:x+dx*f,y:y+dy*f,id:7,radiusX:1,radiusY:1}];
        await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point(0)});
        for(const f of [.2,.4,.6,.8,1])await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:point(f)});
        await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      };
      await drag(start.cx-start.x,start.svg[1]+30-start.y);await settle();
      const nearTop=await chooseExactPoint(packageGhost+'[data-network-node="'+edgeId+'"]');
      assert.ok(nearTop,'panning lost the exact package preview');
      const pose=await geometry(nearTop.id);
      assert.ok(nearTop.y-pose.svg[1]<37,'fixture was not panned to a clipped-title position');
      await assertTouchOnGraph(nearTop,27);
      await pinch(nearTop.x,nearTop.y,nearTop.axis,15,27);await settle();
      assert.equal(await ev(level),2);
      assert.ok(!await ev(`${node(nearTop.id)}.hasAttribute('data-v4-label-side')`),'clipped caption detached instead of waiting for space');
      await drag(0,68);
      await eventually(`${node(nearTop.id)}?.dataset.v4LabelSide==='above'&&!!${node(nearTop.id)}.querySelector('[lang=zh-Hans]')`,
        'real one-finger pan did not reveal the exact previously clipped label above its node');
      assert.equal(await ev(level),2,'pan incorrectly changed semantic levels');
      await reset();await select('t:person');await settle();
    }
    const exactPackage=await chooseExactPoint(packageGhost), themeFrame=await capture();assert.ok(exactPackage);await assertTouchOnGraph(exactPackage,36);
    await pinch(exactPackage.x,exactPackage.y,exactPackage.axis,10,36);
    await eventually(`${focus}===${Q(exactPackage.id)}&&${level}===4`,'strong ghost pinch did not go straight 2 → 4');
    await eventually(`!${graph}.hasAttribute('data-v4-focus-transition')`,'direct focus handoff did not settle');
    const own=new Set(overview.edges.filter(e=>e.a==='t:person'&&e.kind==='v4-membership').map(e=>e.b));
    const matchedContexts=contexts([...own],exactPackage.id);
    assert.ok(matchedContexts.length>0);
    if(matchedContexts.length===1)assert.equal(await ev(`${graph}.dataset.packageSubtopic`),matchedContexts[0].a);
    else assert.equal(await ev(`Number(${$('#selection [data-v4-package-multiple]')}.dataset.v4PackageMultiple)`),matchedContexts.length,
      'shared package shortcut silently chose one subtopic');
    await click('#zoom-out');await eventually(`${focus}==='t:person'`,'package shortcut Back lost theme');await settle();
    assert.equal(await capture(),themeFrame,'package shortcut changed original theory-view camera');

    const social='sub:person:personal-contact';
    await select(social);await settle();
    assert.equal(await ev(active('[data-v4-more]')),false,'crowded subtopic still needs paging');
    for(const sub of [social,'sub:reisen:directions-transport']){
      if(!nodes.has(sub))continue;
      if(await ev(focus)!==sub)await queryResult(sub,sub);
      await settle();
      const expected=exactPackageIds([sub]);
      assert.ok(expected.length>20,'fixture is not a dense canonical branch: '+sub);
      assert.deepEqual(await renderedIds(nodesSelector+'[data-node-kind=package]'),expected,
        'initial focus did not fit all true direct package IDs: '+sub);
      assert.ok(await allMarkersInFrame(),'initial fit clipped actual markers: '+sub);
      const entryPreview=await renderedIds(nodesSelector+'[data-v4-next-layer=entry]');
      assert.ok(entryPreview.length>0&&entryPreview.length===new Set(entryPreview).size,'preview IDs missing or duplicated');
    }
    if(await ev(focus)!==social)await queryResult(social,social);
    const old=await capture(),count=await ev(`${graph}.dataset.v5SceneNodes`);
    await click('#zoom-in');await settle();
    assert.notEqual(await capture(),old,'zoom did not move the camera');
    assert.equal(await ev(`${graph}.dataset.v5SceneNodes`),count,'optical zoom changed projection membership');
    await fitBranch();
    assert.ok(await allMarkersInFrame(),'Ast komplett did not restore all markers');
    const entryGhost=nodesSelector+'[data-v4-next-layer=entry]';
    const entry=await chooseExactPoint(entryGhost);assert.ok(entry,'no exact entry preview at '+width);
    const contactFrame=await capture();await assertTouchOnGraph(entry,36);
    await pinch(entry.x,entry.y,entry.axis,10,36);
    await eventually(`${focus}===${Q(entry.id)}&&${level}===4`,'strong ghost pinch did not focus entry');
    await eventually(`!${graph}.hasAttribute('data-v4-focus-transition')`,'direct focus handoff did not settle');
    assert.ok(await ev("location.pathname.endsWith('/faehigkeiten-baum.html')&&!location.hash"),
      'entry shortcut opened a learning exercise without activation');
    await click('#zoom-out');
    await eventually(`${focus}===${Q(social)}&&${level}===3`,'entry shortcut Back lost subtopic');await settle();
    assert.equal(await capture(),contactFrame,'dense entry Back changed exact prior branch or camera');
    await select(entry.id);await settle();
    const trailLink=await ev(`${$$('[data-v4-trail-step]')}.findLast(e=>e.textContent.includes('Kontakt'))?.dataset.v4TrailStep`);
    assert.ok(trailLink,'breadcrumb is missing the actual Contact ancestor');
    await click('[data-v4-trail-step="'+trailLink+'"]');
    await eventually(`${focus}===${Q(social)}`,'breadcrumb did not return to Contact');
    assert.equal(await capture(),contactFrame,'breadcrumb changed the prior branch geometry');
  }
  report('320/390px: bilingual previews during pinch, deliberate 1 → 3 / 2 → 4 / 3 → entry, and Back');

  for(const width of [320,390]){
    await setWidth(width);await switchMode('steps');await reset();await settle();
    const initial=await capture();
    const group='sgrp:2:grammar', selected=stepOverview.byGroup.get(group);
    assert.ok(selected.members.length>1);
    const bundle=stepOverview.bundles.find(b=>b.originals.length>1);
    await ev(`${$('#graph [data-edge-id='+Q(bundle.id)+']')}.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:0}))`);
    assert.deepEqual(await ev(`${$$('[data-step-source-edge]')}.map(e=>[e.dataset.stepSourceEdge,e.dataset.stepSourceDirection])`),
      bundle.originals.map(e=>[e.id,e.direction]));
    await ev(`${node(group)}.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
    await eventually(`${graph}.dataset.stepGroup===${Q(group)}&&${node(group)}?.getAttribute('aria-pressed')==='true'`,'group did not open from keyboard');
    assert.equal(await ev(level),2);
    assert.equal(await ev(`${$$('#selection [data-v4-open]')}.length`),0,'group invented an exercise href');
    await click('#zoom-courses');
    assert.deepEqual(await ev(`${$$('#zoom-course [data-v4-list-node]')}.map(n=>n.dataset.v4ListNode).sort()`),[...selected.members].sort());
    await click('#zoom-courses');await settle();
    await click('[data-v4-trail-step="0"]');await eventually(`${level}===1`,'group Back did not restore overview');await settle();
    assert.equal(await capture(),initial,'group Back changed exact overview');

    if(width===390){
      // A valid group may have no surviving history (old or trimmed session).
      // Reload the real app from that state; its named return button still
      // needs to open the overview rather than only shrink the group map.
      await ev(`${node(group)}.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
      await eventually(`${graph}.dataset.stepGroup===${Q(group)}`,'group did not reopen');
      await ev(`(()=>{const key='a1-kurs-lernnetz-v4:all',state=JSON.parse(sessionStorage.getItem(key));state.views.steps.history=[];sessionStorage.setItem(key,JSON.stringify(state));})()`);
      await openV4('all');
      await eventually(`${graph}.dataset.stepGroup===${Q(group)}`,'valid saved group without history not restored');
      await click('[data-step-group-parent]');
      await eventually(`${level}===1&&!${graph}.dataset.stepGroup`,'group return without history changed only camera zoom');
      await settle();
      assert.equal(await capture(),initial,'group return without history did not reset overview');
    }

    await scrollGraph();
    const target=await geometry(group);
    const skills=nodesSelector+'[data-v4-next-layer]';
    const labels=skills+'[data-v4-zoom-label]';
    await pinch(target.x,target.y,'x',16,28,async()=>{
      await eventually(`${$$(labels)}.some(g=>g.querySelector('[lang=zh-Hans]'))`,'optical pinch did not progressively reveal bilingual member labels');
      assert.equal(await ev(level),1,'while-held optical pinch unexpectedly changed level');
    });
    assert.equal(await ev(level),1,'ordinary group pinch navigated after release');
    const previews=await renderedIds(skills);
    assert.ok(previews.length&&previews.every(id=>selected.members.includes(id)),'zoom revealed a different group');
    const original=await capture();
    const exact=await chooseExactPoint(skills,{reading:true});
    assert.ok(exact,'no exact original step point at '+width);
    await pinch(exact.x,exact.y,exact.axis,10,36);
    await eventually(`${focus}===${Q(exact.id)}&&${level}>1`,'strong exact pinch failed to jump directly to the individual step');
    const direct=[...new Set([...overview.edges,...relations.edges].flatMap(e=>e.pilotOnly?[]:
      e.a===exact.id?[e.b]:e.b===exact.id?[e.a]:[]))].filter(id=>nodes.has(id)).sort();
    await eventually(`!${graph}.hasAttribute('data-v4-focus-transition')&&JSON.stringify(${$$(nodesSelector+':not([data-v4-next-layer])')}.map(n=>n.dataset.networkNode).filter(id=>id!==${Q(exact.id)}).sort())===${Q(JSON.stringify(direct))}`,
      'step focus did not paint exact existing direct neighbors');
    assert.ok(await allMarkersInFrame(),'step focus clipped a marker on the complete map');
    await click('[data-v4-trail-step="0"]');await eventually(`${level}===1`,'Back from step focus missed overview');await settle();
    assert.equal(await capture(),original,'Back from step focus changed exact zoomed overview and member preview');
    await queryResult('grundlagen-wochentage','grundlagen-wochentage');await settle();
    const stepPreview=nodesSelector+'[data-v4-next-layer]';
    const known=await renderedIds(stepPreview);
    assert.equal(known.length,7,'Wochentage omitted verified following step previews');
    const ghost=await chooseExactPoint(stepPreview,{reading:true});
    assert.ok(ghost,'no exact following step preview at '+width);
    await pinch(ghost.x,ghost.y,ghost.axis,15,27,async()=>{
      await eventually(`${node(ghost.id)}?.matches('[data-v4-zoom-label]')&&!!${node(ghost.id)}.querySelector('[lang=zh-Hans]')`,
        'local step preview did not become readable while pinching');
      assert.equal(await ev(focus),'grundlagen-wochentage','optical pinch activated another step');
    });
    await fitBranch();
    assert.deepEqual(await renderedIds(stepPreview),known,'optical zoom changed preview IDs');

  }
  report('320/390px: five separate ordered step bands, camera-only weak pinch, progressive non-overlapping labels and direct exact focus/Back');

  {
    const camera=mode=>ev(`JSON.parse(sessionStorage.getItem('a1-kurs-lernnetz-v4:all')).views[${Q(mode)}].frame.camera`);
    for(const width of [320,390]){
      await setWidth(width);await switchMode('themes');await reset();await settle();
      const overviewCamera=await camera('themes');
      await select('t:person');const themeCamera=await camera('themes');
      await select('sub:person:personal-contact');
      await shrinkBranch('sub:person:personal-contact','t:person',(await camera('themes')).z,themeCamera);
      await shrinkBranch('t:person','a1-root',themeCamera.z,overviewCamera,{steps:3});
      await switchMode('steps');await reset();await settle();
      const group='sgrp:1:words';
      await ev(`${node(group)}.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
      await eventually(`${graph}.dataset.stepGroup===${Q(group)}&&${node(group)}?.getAttribute('aria-pressed')==='true'`,'group was not painted');
      const groupCamera=await camera('steps'),root=await ev(focus);
      await select('grundlagen-wochentage');const stepFit=await camera('steps');
      await shrinkBranch('grundlagen-wochentage',root,stepFit.z,groupCamera,{steps:3});
      assert.equal(await ev(`${graph}.dataset.stepGroup`),group,'Back skipped the actual group frame');
    }
    await switchMode('themes');await reset();await select('t:person');
    const wheel=delta=>ev(`${svg}.dispatchEvent(new WheelEvent('wheel',{deltaY:${delta},ctrlKey:true,clientX:${svg}.getBoundingClientRect().left+140,clientY:${svg}.getBoundingClientRect().top+140,cancelable:true}))`);
    const fit=(await camera('themes')).z;
    await wheel(100);await settle();
    assert.equal(await ev(focus),'t:person','Ctrl+wheel unexpectedly navigated Back');
    assert.ok((await camera('themes')).z<fit,'Ctrl+wheel no longer zooms optically');
    await fitBranch();
    await click('#zoom-in');assert.ok((await camera('themes')).z>fit);
    await click('#zoom-out');assert.equal(await ev(focus),'t:person','minus reverted the branch before fit');
    await click('#zoom-out');await eventually(`${level}===1`,'minus no longer explicitly goes Back from fit');
    report('320/390px: accumulated pinch-out buffer, exactly one previous frame, smooth former-node tracking; Ctrl+wheel and +/− preserved');
  }
  await switchMode('themes');
  for(const [theme,subtopic,set] of [
    ['t:dienste','sub:dienste:postal-telecom','finder-10'],['t:reisen','sub:reisen:train-timetable','finder-24']
  ]){
    await reset();await select(theme);
    const packageId='package:set:'+set;
    await select(packageId);
    assert.equal(await ev(level),4,'original membership omitted the direct package shortcut');
    assert.equal(await ev(`${graph}.dataset.packageSubtopic`),subtopic);
    const verified=relations.edges.filter(e=>e.a===subtopic&&e.kind==='v4-membership'&&nodes.get(e.b)?.kind==='entry'&&nodes.get(e.b).setId===set).map(e=>e.b).sort();
    await eventually(`JSON.stringify(${$$(nodesSelector+'[data-v4-in-subtopic]')}.map(n=>n.dataset.networkNode).sort())===${Q(JSON.stringify(verified))}`,'exact original contextual entry membership not painted');
    assert.deepEqual(await ev(`${$$(nodesSelector+'[data-v4-in-subtopic]')}.map(n=>n.dataset.networkNode).sort()`),verified);
    await click('#zoom-out');await eventually(`${focus}===${Q(theme)}`,'original context shortcut Back lost its theme');
  }
  report('Original Post/Fahrplan memberships show only independently reviewed entries');

  // Grouping is local navigation: no new semantic level, href or stored
  // learning item. Three source-reviewed canonical scopes have direct tests.
  for(const [theme,scope,set,key] of [
    ['t:person','sub:person:personal-contact','lernweg-tag-01','slice:personal-contact-names'],
    ['t:person','sub:person:personal-contact','lernweg-tag-02','slice:personal-contact-spelling'],
    ['t:reisen','sub:reisen:directions-transport','lernweg-tag-11','slice:directions-asking']
  ]){
    await setWidth(390);await reset();await select(theme);await select(scope);
    const pkg='package:set:'+set, gid='view-group:'+pkg+':'+key;
    if(!await ev('!!'+node(pkg))){await fitBranch(true);}
    await select(pkg);
    assert.equal(await ev(`${graph}.dataset.packageSubtopic`),scope);
    const groupSelector='[data-v5-package-group='+Q(gid)+']';
    const review=semanticGroups.packages.find(n=>n.packageId===pkg).groups.find(n=>n.key===key);
    assert.equal(review.scope,scope);
    const initial=await capture();
    await click(groupSelector);
    await eventually(`${graph}.dataset.v5Group===${Q(gid)}`,'reviewed scoped group did not open');
    assert.equal(await ev(level),4,'view grouping created an unwanted fifth learning level');
    assert.equal(await ev(focus),pkg,'virtual group replaced canonical package focus');
    assert.equal(await ev(`${$$('#selection [data-v4-open]')}.length`),0,'group invented a learning href');
    assert.equal(await ev(`${$$('#graph .v5-view-link[data-edge-id]')}.length`),0,'view navigation masquerades as source edge');
    const groupedFrame=await capture();
    const rememberedSteps=await ev(`JSON.parse(sessionStorage.getItem('a1-kurs-lernnetz-v4:all')).views.steps.frame`);
    assert.ok(rememberedSteps,'fixture requires a previously visited learning-step view');
    await switchMode('steps');
    await eventually(`${focus}===${Q(rememberedSteps.focus)}&&!${graph}.dataset.v5Group&&
      (${graph}.dataset.stepGroup??null)===${Q(rememberedSteps.stepGroupKey??null)}`,
      'steps forgot its valid previously visited frame or received a virtual theme grouping');
    // The other view retains its own history, but the same canonical package
    // must remain explicitly accessible here. A view-only group is not data.
    await queryResult(pkg,pkg);await settle();
    await eventually(`${focus}===${Q(pkg)}&&!${graph}.dataset.v5Group`,
      'same canonical package is not explicitly accessible in steps');
    await switchMode('themes');
    await eventually(`${graph}.dataset.v5Group===${Q(gid)}`,'mode switch forgot exact group context');
    assert.equal(await capture(),groupedFrame,'mode switch changed group camera');
    await click('#zoom-courses');
    const ids=await ev(`${$$('#zoom-course [data-v4-list-node]')}.map(x=>x.dataset.v4ListNode)`);
    assert.deepEqual(ids.filter(id=>id.startsWith(set+'/')).sort(),[...review.members].sort(),
      'group added/dropped a canonical member or leaked another scope');
    const beforeEntry=await capture(),entry=review.members[0];
    await click('[data-v4-list-node='+Q(entry)+']');
    await eventually(`${focus}===${Q(entry)}`,'scoped group could not reach canonical entry');
    await click('#zoom-out');await eventually(`${graph}.dataset.v5Group===${Q(gid)}`,'entry Back forgot group');await settle();
    assert.equal(await capture(),beforeEntry,'entry Back did not restore exact virtual context and camera');
    await click('#zoom-out');await eventually(`${focus}===${Q(pkg)}&&!${graph}.dataset.v5Group`,'group Back lost exact parent');await settle();
    assert.equal(await capture(),initial,'group Back changed parent package camera/paging');
    await click('#zoom-courses');await settle();
  }
  report('V5 scoped semantic groups preserve package identity, exact member set and both Back frames');

  const longPackage='package:set:extra-m01-l01-dialog-intent';
  const longExample=[...nodes.values()].find(n=>n.kind==='entry'&&n.setId===nodes.get(longPackage).setId);
  for(const width of [320,390]){
    await setWidth(width);await reset();
    await queryResult(longPackage,longPackage);
    await queryResult(longExample.id,longExample.id);
    await center(longExample.id);await settle();
    const labels=await ev(`(()=>{const g=${node(longExample.id)},rect=g?.querySelector('rect'),dot=g?.querySelector('.v4-dot');
      const lines=[...g.querySelectorAll('.v4-label')];
      return {side:g.dataset.v4LabelSide,gap:Number(dot.getAttribute('cy'))-Number(dot.getAttribute('r'))-rect.getBBox().y-rect.getBBox().height,
        centered:lines.every(t=>t.getAttribute('x')===dot.getAttribute('cx')&&t.getAttribute('text-anchor')==='middle'),
        de:lines.filter(t=>!t.getAttribute('lang')).map(t=>t.textContent),
        zh:lines.filter(t=>t.getAttribute('lang')==='zh-Hans').map(t=>t.textContent)};
    })()`);
    assert.equal(labels.side,'above');assert.ok(Math.abs(labels.gap-4)<.15&&labels.centered);
    assert.ok(labels.de.length>1,'long title did not wrap');
    assert.equal(labels.de.join(' '),longExample.title[0]);
    assert.equal(labels.zh.join(''),longExample.title[1]);
  }
  report('320/390px: long small-branch titles wrap in both languages without shifting off the node');

  const testPackage='package:set:lernweg-tag-01';
  for(const response of ['missing','hang','malformed']){
    optionalGroupsResponse=response;
    const beforeRequests=requests.length, beforeClosed=optionalGroupsClosed;
    await ev(`sessionStorage.removeItem('a1-kurs-lernnetz-v4:all')`);
    await open(`faehigkeiten-baum.html?netz-v4=all&optional=${response}`);
    await eventually(`${graph}?.dataset.focusId==='a1-root'`,'cold optional test could not mount');
    await select('t:person');
    assert.equal(await ev(level),2,'optional failure blocked ordinary graph navigation');
    assert.ok(requests.slice(beforeRequests).some(url=>url.endsWith('/network-v4/groups.json')));
    const testScope='sub:person:personal-contact';
    if(response==='hang'){
      await select(testScope);await fitBranch(true);await select(testPackage);
      assert.equal(await ev(`${graph}.dataset.packageSubtopic`),testScope);
    }else await queryResult(testPackage,testPackage);
    assert.equal(await ev(focus),testPackage);
    assert.equal(await ev(`${$$('[data-v5-package-group]')}.length`),0,'missing optional file changed flat package content');
    assert.ok(await ev(`${$$(nodesSelector+'[data-node-kind=entry]')}.length>0`),'optional failure hid ordinary package entries');
    if(response==='hang'){
      for(let i=0;i<20&&optionalGroupsClosed<=beforeClosed;i++)await wait(100);
      assert.ok(optionalGroupsClosed>beforeClosed,'optional request did not time out and abort');
    }
    if(response!=='missing'){
      await click('#zoom-in');
      const savedView=()=>ev(`(()=>{const state=JSON.parse(sessionStorage.getItem('a1-kurs-lernnetz-v4:all')).views.themes;
        return {camera:state.frame.camera,page:state.frame.nodesPage,focus:state.frame.focus,
          context:state.frame.packageSubtopicId,history:state.history.length};})()`);
      const unchanged=await savedView(), retryFrom=requests.length;
      optionalGroupsResponse='normal';
      await wait(4100);
      await queryResult(testPackage,testPackage);
      await eventually(`${$$('[data-v5-package-group]')}.length>0`,'next deliberate package visit did not retry optional data');
      assert.ok(requests.slice(retryFrom).some(url=>url.endsWith('/network-v4/groups.json')),'same package selection did not refetch the timed-out metadata');
      if(response==='hang')assert.equal(await ev(`${graph}.dataset.packageSubtopic`),testScope,'optional metadata retry widened a contextual package');
      assert.deepEqual(await savedView(),unchanged,'optional metadata retry reset the camera or made a new history frame');
    }
  }
  optionalGroupsResponse='normal';
  report('missing, hung or malformed optional metadata stays flat and retries on deliberate package return');

  await setWidth(390);
  await openV4('pilot');
  await switchMode('themes'); await reset();
  assert.ok((await themeIds()).length>=3,'pilot must have ≥3 real themes');
  let before=await capture();
  const id=(await themeIds()).find(x=>x==='t:person')??(await themeIds())[0];
  await pinchOn(id);
  assert.ok(await ev(level)>1,'pinch did not advance zoom level');
  await click('#zoom-out');
  await eventually(`${level}===1`,'back did not restore previous level');
  assert.equal(await capture(),before,'back did not exactly restore prior focus/camera/geometry');
  await pinchOn(id);
  const expectedFocus=await ev(focus);
  await setWidth(320);
  await eventually(`innerWidth===320&&${focus}===${Q(expectedFocus)}`,'resize lost exact focus ID');
  await center(id);
  await checkWidth(320);
  // A blank-area pinch is allowed to scale but must not select a nearby node.
  await scrollGraph();
  const blank=await ev(`(()=>{
     const s=${svg}.getBoundingClientRect();
     const points=${$$(nodesSelector)}.map(n=>{const r=(n.querySelector('circle')||n).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];});
     let best=[0,0,-1];
     for(let x=Math.max(s.left,0)+52;x<Math.min(s.right,innerWidth)-52;x+=15)
       for(let y=Math.max(s.top,0)+10;y<Math.min(s.bottom,innerHeight)-10;y+=15){
         let d=Math.min(...points.map(p=>Math.hypot(x-p[0],y-p[1])));
         if(d>best[2])best=[x,y,d];
       }
     return best;
  })()`);
  assert.ok(blank[2]>32,'could not find unambiguous empty pinch region');
  await pinch(blank[0],blank[1],'x',13,40);
  assert.equal(await ev(focus),expectedFocus,'empty pinch chose another theme');
  await click('#zoom-center');
  await center(expectedFocus);
  await cdp('Page.reload',{});
  await eventually(`${graph}?.dataset.networkV4==='pilot'&&${focus}===${Q(expectedFocus)}`,'reload did not restore selected focus');
  await center(expectedFocus);
  await click('#zoom-courses');
  await eventually(active('#zoom-course'),'optional branch list inaccessible');
  await click('#zoom-courses');
  await eventually('!'+active('#zoom-course'),'branch list did not return to graph');
  // Level 2 -> subtopic, then Level 3 -> related package, then Level 4 ->
  // existing entries. Search cannot paper over a missing graph edge.
  const subtopic='sub:person:personal-contact',pkg='package:set:module-kennenlernen',
    entry='module-kennenlernen/kennenlernen-word-1';
  await select(subtopic);
  assert.equal(await ev(level),3);
  await center(subtopic);
  await select(pkg);
  assert.equal(await ev(level),4);
  await center(pkg);
  const subset=relations.edges.find(e=>e.kind==='v4-context-package'&&e.a===subtopic&&e.b===pkg);
  const subsetSet=new Set(subset.source.map(r=>r.entryId));
  assert.equal(await ev(`${graph}.dataset.packageSubtopic`),subtopic);
  assert.deepEqual(await ev(`${$$(nodesSelector+'[data-node-kind=entry]')}.map(n=>n.dataset.networkNode).sort()`),
    [...subsetSet].map(x=>'module-kennenlernen/'+x).sort(),'package visually presents unrelated items as verified themed entries');
  await eventually(`${$('#selection [data-v4-package-context] summary')}.textContent.includes('Alle Paketinhalte')`,'entire original package disclosure missing');
  const packageAll=relations.edges.filter(e=>e.a===pkg&&e.kind==='v4-containment').map(e=>e.b).sort();
  assert.deepEqual(await ev(`${$$('#selection [data-v4-original-entry]')}.map(n=>n.dataset.v4OriginalEntry).sort()`),packageAll);
  await queryResult(pkg,pkg);
  await eventually(`!${graph}.dataset.packageSubtopic`,'direct package search inherited incidental topic context');
  await click('#zoom-out');
  await eventually(`${graph}.dataset.packageSubtopic===${Q(subtopic)}`,'Back lost contextual package selection');
  await select(entry);
  await center(entry);
  assert.match(await ev(`${$('#selection [data-v4-open]')}.href`),/#ueben\/module-kennenlernen\/kennenlernen-word-1$/);
  // Approved editorial Pilot edges actually render automatically on focus.
  for(const key of ['pilot:weather-excursion-package','pilot:timetable-abfahren']){
    const edge=relations.edges.find(row=>row.id===key);
    assert.ok(edge&&edge.pilotOnly, 'missing approved pilot relation '+key);
    await queryResult(edge.a,edge.a);
    const traced='[data-edge-id="'+edge.id+'"]';
    await eventually(active(traced),'approved crosslink not visible: '+key);
    await eventually(active('[data-v4-neighbor="'+edge.b+'"]'),'crosslink neighbor absent: '+key);
  }
  // Find two genuinely ambiguous hit circles, not just two visible labels.
  // Zoom the overview out if needed to make an overlap reproducible.
  await switchMode('steps');await reset();await scrollGraph();
  const candidate=`(()=>{
    const s=${svg}.getBoundingClientRect(),p=${$$(nodesSelector)}.flatMap(n=>{
      const c=n.querySelector('circle');if(!c)return [];
      const r=c.getBoundingClientRect();return [{x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,r:r.width/2}];
    });
    for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++){
      const a=p[i],b=p[j],x=(a.x+b.x)/2,y=(a.y+b.y)/2;
      const d=Math.hypot(a.x-b.x,a.y-b.y);
      if(d>1&&d<2*Math.min(a.r,b.r)-1&&x>Math.max(0,s.left)+44&&x<Math.min(innerWidth,s.right)-44
        &&y>Math.max(0,s.top)+5&&y<Math.min(innerHeight,s.bottom)-5&&
        !p.some(c=>Math.hypot(c.x-x,c.y-y)<d/2-0.5))return {x,y};
    }
    return null;
  })()`;
  let overlap=await ev(candidate);
  for(let i=0;i<5&&!overlap;i++){await click('#zoom-out');overlap=await ev(candidate);}
  assert.ok(overlap,'no reproducible ambiguous two-node pinch geometry in crowded steps overview');
  const ambiguousFocus=await ev(focus);
  const stateKey='a1-kurs-lernnetz-v4:pilot';
  const zoom=()=>ev(`JSON.parse(sessionStorage.getItem(${Q(stateKey)})).views.steps.frame.camera.z`);
  const z0=await zoom();
  await pinch(overlap.x,overlap.y,'x',13,39);
  assert.equal(await ev(focus),ambiguousFocus,'ambiguous pinch silently picked a different node');
  assert.ok(await zoom()>z0,'synthetic overlapping two-touch gesture did not scale');
  await switchMode('themes');
  report('pilot exact camera-back / blank+ambiguous pinch / canonical 2→3→4 path / both approved crosslinks / focus after resize+reload / optional list');

  // Ordinary deep catalog nodes, accessible directly through search or
  // after a path of package/entry focus. Stage labels and Chinese text stay.
  await setWidth(390);
  await openV4('all');
  await switchMode('themes'); await reset();
  const exercised = [];
  for (const wanted of threeKinds) {
    const sample=nodes.get(({subtopic:'sub:person:personal-contact',package:'package:set:module-kennenlernen',entry:'module-kennenlernen/kennenlernen-word-1'})[wanted]);
    assert.ok(sample&&sample.kind===wanted,'no known Person '+wanted+' fixture');
    await queryResult(sample.id,sample.id);
    await center(sample.id);
    exercised.push(wanted);
  }
  const beforeVerb=await capture();
  await queryResult(nodes.get('verb:abfahren').title[0],'verb:abfahren');
  await center('verb:abfahren');
  const expectedVerbHref=new URL(nodes.get('verb:abfahren').href,home).href;
  const verbOpen=`${$$('#selection a')}.find(a=>{const actual=new URL(a.href),expected=new URL(${Q(expectedVerbHref)});if(actual.searchParams.get('netz-ursprung')!=='all')return false;actual.searchParams.delete('netz-ursprung');return actual.href===expected.href;})`;
  await eventually('!!'+verbOpen,'canonical verb link missing in details');
  const depth=await ev(level);
  assert.ok(depth>=3,'deep Verb focus did not reveal correct level');
  const chosenVerbCamera=await capture();
  await switchMode('steps');
  // A05 keeps the destination view's independent history. The same exact
  // canonical verb is still reachable explicitly without changing identity.
  if(await ev(focus)!=='verb:abfahren')await queryResult(nodes.get('verb:abfahren').title[0],'verb:abfahren');
  await eventually(`${focus}==='verb:abfahren'`,'steps cannot open the same exact canonical verb');
  await center('verb:abfahren');
  await switchMode('themes');
  await eventually(`${focus}==='verb:abfahren'`,'steps → themes lost exact canonical focus');
  await center('verb:abfahren');
  assert.equal(await capture(),chosenVerbCamera,'return to original view changed saved camera');
  await click('#zoom-out');
  await settle();
  assert.equal(await capture(),beforeVerb,'mode switching changed or mixed the original history');

  await queryResult(nodes.get('grammar:bitten').title[0],'grammar:bitten');
  await center('grammar:bitten');
  const grammarNeighbors=new Set(relations.edges.filter(edge=>edge.a==='grammar:bitten'||edge.b==='grammar:bitten').map(edge=>edge.a==='grammar:bitten'?edge.b:edge.a));
  assert.equal(grammarNeighbors.size,8,'legacy grammar fixture must include eight distinct neighbors');
  assert.equal([...grammarNeighbors].filter(id=>nodes.get(id)?.kind==='skill').length,7);
  assert.equal(nodes.get('organisation')?.kind,'legacy-hub');
  assert.ok(grammarNeighbors.has('organisation'));

  const collectNeighbors=async seen=>{
    for(const n of await ev(`${$$(nodesSelector)}.map(x=>x.dataset.networkNode)`)) {
      if(grammarNeighbors.has(n))seen.add(n);
    }
  };
  const seen=new Set();
  for(let i=0;i<10;i++) {
    await collectNeighbors(seen);
    if(seen.size>=8)break;
    const more=`${$$('#graph button, #selection button')}.find(e=>!e.disabled&&e.getClientRects().length&&(/weitere.*(knoten|verbindungen|nachbarn)|更多/i.test(e.textContent)))`;
    if(await ev('!!'+more))await ev(more+'.click()');
    else await click('#zoom-in');
    await wait(120);
    assert.equal(await ev(focus),'grammar:bitten','neighbor reveal abandoned focus');
  }
  await collectNeighbors(seen);
  assert.deepEqual([...seen].sort(),[...grammarNeighbors].sort(),'lost old grammar neighbors');
  const grammarFrame=await capture();
  await select('organisation-formular-lesen');
  await eventually('!!'+node('organisation'),'old parent hub does not connect from its original skill');
  await select('organisation');
  await eventually(`!!${$('#selection [data-v4-open]')}&&${$('#selection [data-v4-open]')}.hash==='#lernweg/faehigkeiten/organisation'`,'old Organisation hub loses exact original open-route');
  await click('#zoom-out');
  await eventually(`${focus}==='organisation-formular-lesen'`,'hub Back did not return to exact previous skill');
  await click('#zoom-out');
  await eventually(`${focus}==='grammar:bitten'`,'skill Back did not return to grammar');
  await settle();
  assert.equal(await capture(),grammarFrame,'grammar → skill → hub chain did not restore exact camera');

  report('deep '+exercised.join('/')+'/verb/grammar search, canonical verb route, all eight grammar neighbors');

  await switchMode('steps');
  const pivot='unterwegs-hotelzeiten',previous='unterwegs-ab-und-bis',next='unterwegs-transfer-bibliothek';
  await queryResult(pivot,pivot);
  await center(pivot);
  const [a,b,c]=await Promise.all([previous,pivot,next].map(geometry));
  assert.ok(a&&b&&c&&a.y<b.y&&b.y<c.y,'focused local steps lost top/down predecessor/successor');
  await ev(`${$('#sequence-toggle')}.closest('details').open=true;`);
  await click('#sequence-toggle');
  await eventually(`${$$('#graph [data-edge-kind="graph-sequence"].v4-hot-edge')}.length>=2`,'existing sequence toggle does not visibly highlight its sequence');
  report('local ranked predecessor above/follower below, visibly highlighted sequence edges');

  // Verify same exercise still writes into the original single canonical
  // record using the two established exercise/skill entry points.
  await switchMode('themes');
  await queryResult(entry,entry);
  await eventually('!!'+node(entry),'searched entry node did not paint');
  await settle();
  await ev(node(entry)+".dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))");
  await eventually("location.hash==='#ueben/module-kennenlernen/kennenlernen-word-1'", 'actual graph entry route unreachable');
  await clickText('#inhalt button','Gelernt');
  await openV4('all');
  await switchMode('steps');
  await queryResult('grundlagen-name','grundlagen-name');
  await click('#selection [data-v4-open]');
  await eventually('!!'+$('[data-skill-view="grundlagen-name"]'),'existing exact skill bookmark unreachable from V4 steps');
  await clickText('#inhalt button','Gelernt');
  const stored = `(await import(${Q(home+'_lernnetz/'+manifest.version+'/modules/study/learning-progress-v2.js')})).createLearningProgress()`;
  const records = await ev(`(async()=>[...(${stored}).snapshot().records.keys()])()`);
  assert.deepEqual(records,['module-kennenlernen/kennenlernen-word-1']);
  const downloadDir=path.join(profile,'downloads');
  await fs.mkdir(downloadDir);
  await cdp('Page.setDownloadBehavior',{behavior:'allow',downloadPath:downloadDir});
  await open('#einstellungen');
  await eventually('!!'+$('#inhalt input[type=file]'),'settings import control not ready');
  await clickText('#inhalt button','Lernstand exportieren');
  let exported,exportedFile;
  for(let i=0;i<100&&!exported;i++){
    const courseOnly=await ev(`${$$('#inhalt button')}.some(b=>b.textContent.trim().startsWith('Nur Kursdaten exportieren'))`);
    if(courseOnly)await clickText('#inhalt button','Nur Kursdaten exportieren');
    const name=(await fs.readdir(downloadDir)).find(file=>file.endsWith('.json'));
    if(name){exportedFile=path.join(downloadDir,name);exported=await fs.readFile(exportedFile,'utf8');}
    if(!exported)await wait(100);
  }
  assert.ok(exported,'course did not export backup through browser');
  assert.doesNotThrow(()=>JSON.parse(exported),'downloaded backup is not JSON');
  assert.ok(exported.includes('module-kennenlernen/kennenlernen-word-1'),'download omitted learned record');
  await ev(`(async()=>${stored}.reset())()`);
  await cdp('DOM.enable');
  for(let i=0;i<2;i++) {
    const {root:{nodeId:rootId}}=await cdp('DOM.getDocument');
    const {nodeId}=await cdp('DOM.querySelector',{nodeId:rootId,selector:'#inhalt input[type=file]'});
    assert.ok(nodeId,'settings file input disappeared');
    await cdp('DOM.setFileInputFiles',{nodeId,files:[exportedFile]});
    await clickText('#inhalt button','Import bestätigen');
    await eventually(`(async()=>${stored}.snapshot().records.size===1)()`, 'backup UI lost/reduplicated canonical progress');
  }
  report('actual exercise + old alias write one shared record; Settings imports twice without duplicating');

  // Actual exam start, show guard for active and paused state, prohibit both
  // rendering and loading V4 data. Normal finder-41 is not a formal exam.
  await open('#ueben/finder-41/a1-d-w2-01');
  await eventually('!!'+$('.study-instruction'),'ordinary Finder-41 incorrectly shielded');
  await open('#ueben/pruefungstraining-modell-a');
  await clickText('#inhalt button','Probeprüfung starten');
  await eventually('!!'+$('[data-exam-entry]'),'formal exam did not start');
  for (const status of ['active','paused']) {
    const from=requests.length;
    for (const selector of ['pilot','all','legacy','all&netz-gruppen=v2&netz-gesten=a','all&netz-gruppen=v2&netz-gesten=b']) {
      await open('faehigkeiten-baum.html?netz-v4='+selector);
      await eventually("document.body.hasAttribute('data-exam-blocked')&&!!document.querySelector('[data-exam-shield]:not([hidden]) a')",'exam shield '+status+' '+selector);
      assert.ok(!await ev(active('[data-exam-content]')),'blocked page is visibly rendering graph');
      assert.equal(await ev(`${$$(nodesSelector)}.length`),0,'V4 still materialized hidden exam-time graph');
    }
    assert.ok(requests.slice(from).every(p=>!p.includes('/inhalte/lernen/network-v4/')),'V4 data fetched during '+status+' exam');
    if(status==='active'){
      await open('#ueben/pruefungstraining-modell-a');
      await clickText('#inhalt button','Prüfung pausieren');
      await eventually("JSON.parse(localStorage.getItem('de-a1.exam-attempts.v1')).current.status==='paused'",'formal exam did not pause');
    }
  }
  report('ordinary Finder-41 remains open; active/paused exam blocks all projections without V4 data fetch');

  // Begin a second (synthetic) attempt while a normal search is waiting for
  // its catalogue. Use the real attempt store, with a same-page StorageEvent
  // standing in for receipt of the other tab's change.
  const examModule=Q(home+'_lernnetz/'+manifest.version+'/modules/study/exam-attempts.js');
  assert.ok(await ev(`(async()=>{const m=await import(${examModule}),store=m.createExamAttempts();
    return (await store.abort(store.snapshot().current)).ok;})()`),'could not clear paused exam fixture');
  await ev(`sessionStorage.removeItem(${Q(allKey)});sessionStorage.removeItem(${Q(v1Key)})`);
  await openV4('all'); await reset();
  heldRequired='catalog';const closesBefore=requiredClosed, requestsBefore=requests.length;
  await ev(`${$('#search-input')}.value='abfahren';${$('#search-input')}.dispatchEvent(new Event('input',{bubbles:true}));`);
  await eventually(`${$('#search-status')}.textContent.includes('Suche läuft')`,'pending search was not observed');
  const requested=()=>requests.slice(requestsBefore).some(p=>p.endsWith('/network-v4/catalog.json'));
  for(let i=0;i<20&&!requested();i++)await wait(50);
  assert.ok(requested(),'search did not start a fresh catalogue request');
  assert.ok(await ev(`(async()=>{const m=await import(${examModule}),store=m.createExamAttempts();
    const result=await store.start('pruefungstraining-modell-a',['synthetic-entry'],'f'.repeat(64));
    window.dispatchEvent(new StorageEvent('storage',{key:m.examStateKey}));return result.ok;})()`),'delayed-search exam fixture could not start');
  await eventually("document.body.hasAttribute('data-exam-blocked')&&!!document.querySelector('[data-exam-shield]:not([hidden]) a')",'delayed-search shield did not mount');
  assert.equal(await ev(`${$('#search-status')}.textContent`),'');
  assert.equal(await ev(`${$$('#search-results li')}.length`),0);
  assert.equal(await ev(`${$$(nodesSelector)}.length`),0);
  for(let i=0;i<20&&requiredClosed===closesBefore;i++)await wait(50);
  assert.ok(requiredClosed>closesBefore,'exam shield failed to abort the pending search request');
  heldRequired=null;
  report('exam starts during a pending search: the request is aborted, no stale result or panel remains');

  }
  assert.deepEqual(errors,[],'uncaught browser exception(s)');
  console.log('Browser coverage: CDP emulated viewport & touch only; no physical device test.');
} catch(error){
  if(errors.length)console.error('Browser exceptions:',JSON.stringify(errors));
  console.error('Last network requests:',JSON.stringify(requests.slice(-12)));
  throw error;
} finally {
  try {ws?.close();} catch {}
  if (child && child.exitCode===null) {
    child.kill();
    for(let i=0;i<20&&child.exitCode===null;i++)await wait(100);
  }
  server.close();
  await fs.rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
}
