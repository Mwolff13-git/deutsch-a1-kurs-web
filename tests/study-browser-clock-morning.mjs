// Real-browser regression in built course release. Usage:
// CHROMIUM=/path/chrome node tests/study-browser-clock-morning.mjs . /path/to/standalone-clock
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(process.argv[2]||'.'),clockRoot=path.resolve(process.argv[3]||'.');
const {chromium}=createRequire(path.join(root,'package.json'))(process.env.PLAYWRIGHT_MODULE||'playwright');
const prefix='/deutsch-a1-kurs-web/';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.wav':'audio/wav','.mp3':'audio/mpeg'};
const cases=[
 {index:4,id:'halb-acht',de:'halb acht morgens',time:'07:30',evening:'19:30',wrong:'07:00',file:'medien/uhr/halb-acht-morgens.wav',sha:'1d13dad80f5a44af7e7fe314301d2f7186ee53d9ce8780f767777a9f916594e8'},
 {index:5,id:'viertel-vor-acht',de:'Viertel vor acht morgens',time:'07:45',evening:'19:45',wrong:'08:15',file:'medien/uhr/viertel-vor-acht-morgens.wav',sha:'779662e09c52d3673f2e4cd5d0c14410475e89fdfc7dfef5c9b217e1245f0dc9'}
];
const original=new Map();
for(const c of cases){
 const bytes=await readFile(path.join(clockRoot,c.file));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),c.sha);
 original.set('https://mwolff13-git.github.io/deutsch-a1-web/'+c.file,bytes);
}
const server=createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost');
 if(!url.pathname.startsWith(prefix))return res.writeHead(404).end();
 const rel=decodeURIComponent(url.pathname.slice(prefix.length));
 const file=path.resolve(root,rel.endsWith('/')||!rel?rel+'index.html':rel);
 if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
 const body=await readFile(file);
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':body.length,'Cache-Control':'no-store'}).end(body);
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const home='http://127.0.0.1:'+server.address().port+prefix;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM||process.env.EDGE_PATH,args:['--no-sandbox']});
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true});
  await context.addInitScript(()=>{
   localStorage.setItem('deutsch-a1-web.clock.v1','standalone-sentinel');
   window.audioPlayed=[];const real=HTMLMediaElement.prototype.play;
   HTMLMediaElement.prototype.play=function(...args){
    const rec={src:this.src,ended:false};window.audioPlayed.push(rec);
    this.addEventListener('ended',()=>{rec.ended=true;},{once:true});return real.apply(this,args);
   };
  });
  const p=await context.newPage(),errors=[],served=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(15000);
  // Never request a substitute audio: serve only byte-identical original WAVs at their canonical URLs.
  await p.route('https://mwolff13-git.github.io/deutsch-a1-web/medien/uhr/*.wav',async route=>{
   const uri=route.request().url(),bytes=original.get(uri);
   if(!bytes)throw Error('unexpected audio: '+uri);
   served.push(uri);
   const headers={'Content-Type':'audio/wav','Accept-Ranges':'bytes','Content-Length':String(bytes.length)};
   const range=(route.request().headers().range||'').match(/^bytes=(\d+)-(\d*)$/);
   if(range){
    const from=+range[1],to=range[2]?Math.min(+range[2],bytes.length-1):bytes.length-1;
    assert.ok(from<=to);headers['Content-Range']='bytes '+from+'-'+to+'/'+bytes.length;headers['Content-Length']=String(to-from+1);
    await route.fulfill({status:206,headers,body:bytes.subarray(from,to+1)});
   }else await route.fulfill({status:200,headers,body:bytes});
  });
  try{
   await p.goto(home+'uhr/');await p.locator('.clock-packages details').nth(3).waitFor();
   const chooseMode=async mode=>{await p.locator('[data-mode='+(mode==='quiz'?'practice':mode)+']').click();if(mode==='quiz')await p.locator('[data-practice-mode=quiz]').click();};
   const hear=async c=>{
    const i=await p.evaluate(()=>window.audioPlayed.length);
    await p.getByRole('button',{name:/^Anhören/}).first().click();
    await p.waitForFunction(i=>window.audioPlayed[i]?.ended,i);
    await p.getByRole('button',{name:c.time,exact:true}).isEnabled();
    await p.waitForFunction(()=>Array.from(document.querySelectorAll('.choices button')).every(x=>!x.disabled));
    assert.equal(await p.evaluate(i=>window.audioPlayed[i].src,i),'https://mwolff13-git.github.io/deutsch-a1-web/'+c.file);
   };
   for(const c of cases){
    await chooseMode('learn');const lesson=p.locator('[data-clock-lesson-id='+c.id+']');await lesson.evaluate(node=>node.closest('details').open=true);await lesson.click();
    assert.equal(await p.locator('.learn-grid .phrase').innerText(),c.de);
    assert.equal(await p.locator('.learn-grid .time').innerText(),c.time);
    assert.match(await p.locator('.learn-grid p[lang="zh-Hans"]').innerText(),/早上/);
    assert.ok((await p.locator('.lesson-rule').innerText()).includes(c.evening));
    await chooseMode('quiz');
    assert.equal(await p.locator('.phrase,.clock,.lesson-rule').count(),0);
    assert.ok((await p.locator('.choices button').evaluateAll(xs=>xs.map(x=>x.disabled))).every(Boolean));
    await hear(c);await p.getByRole('button',{name:c.wrong,exact:true}).click();
    await p.locator('.feedback[data-correct=false]').waitFor();
    assert.ok((await p.locator('.feedback').innerText()).includes(c.de+' = '+c.time));
    await p.getByRole('button',{name:/Frage wiederholen/}).click();
    await hear(c);await p.getByRole('button',{name:c.time,exact:true}).click();
    await p.locator('.feedback[data-correct=true]').waitFor();
    assert.ok((await p.locator('.feedback').innerText()).includes(c.de+' = '+c.time));
   }
   const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('a1-kurs:uhr:deutsch-a1-web.clock.v1')));
   for(const c of cases)assert.deepEqual(saved.lessons[c.id],{attempts:2,correct:1});
   assert.equal(await p.evaluate(()=>localStorage.getItem('deutsch-a1-web.clock.v1')),'standalone-sentinel');
   assert.equal(new Set(served).size,2);assert.deepEqual(errors,[]);
   console.log('PASS '+width+'px: both morning lessons, actual original audio, false/true feedback and isolated progress.');
  }finally{await context.close();}
 }
}finally{await browser?.close();server.close();}
