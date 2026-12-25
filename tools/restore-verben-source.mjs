// Recover only the exact files listed in the integrated runtime inventory.
// The upstream R11 checkout supplies identical files; edited/adapted local
// overlays MUST already be present and match their reviewed digest.
// Missing/changed overlays fail closed before any files are written.
//
// Usage: node tools/restore-verben-source.mjs /path/to/clean-upstream-r11
import {execFileSync} from 'node:child_process';
import {access,copyFile,mkdir,readFile,lstat,readdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('../',import.meta.url)), supplied=process.argv[2];
if(!supplied)throw Error('Pass a clean checkout of Mwolff13-git/a1-verben-web at the SHA in verben/source-version.json.');
const upstream=resolve(supplied);
const dest=await access(resolve(here,'dist/verben/source-version.json')).then(()=>resolve(here,'dist/verben'),()=>resolve(here,'verben'));
const manifestBytes=await readFile(resolve(dest,'source-version.json'));
const inventorySha256='7b06a697a5ece40ae0dbf6e8ac4c1b969372c16828826dc743227529218002b3';
if(createHash('sha256').update(manifestBytes).digest('hex')!==inventorySha256)throw Error('Integrated runtime inventory digest mismatch.');
const manifest=JSON.parse(manifestBytes.toString('utf8'));
for(const root of [dest,upstream]){const stat=await lstat(root);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Restore requires real directories.');}
const safePath=p=>typeof p==='string'&&p.split('/').every(part=>/^[a-zA-Z0-9_.-]+$/.test(part)&&part!=='.'&&part!=='..');
const git=(...args)=>execFileSync('git',args,{cwd:upstream,encoding:'utf8'}).trim();
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
if(manifest.schemaVersion!==2||manifest.upstream?.repository!=='Mwolff13-git/a1-verben-web'||
   !/^[a-f0-9]{40}$/.test(manifest.upstream?.commit??'')||
   !Array.isArray(manifest.files)||!manifest.files.length)throw Error('Incomplete integrated runtime inventory.');
if(git('rev-parse','HEAD')!==manifest.upstream.commit||git('status','--porcelain','--untracked-files=all'))
 throw Error('Upstream checkout does not match the pinned clean revision.');
const seen=new Set(), copy=[];
const digest=(bytes,path)=>{
  // The release builder only changes the immutable runtime ID in this HTML.
  const data=path==='index.html'?Buffer.from(bytes.toString('utf8')
    .replace(/(_lernnetz\/)[a-f0-9]{24}(\/)/g,'$1<RELEASE>$2')
    .replace(/(void loadRelease\(')[a-f0-9]{24}(')/g,'$1<RELEASE>$2')):bytes;
  return createHash('sha256').update(data).digest('hex');
};
async function file(path,root){
  const dir=resolve(root,path);
  // Disallow symlink components including a malicious parent directory.
  let cur=root;
  for(const token of path.split('/')){
    cur=resolve(cur,token);
    const stat=await lstat(cur).catch(error=>{if(error.code==='ENOENT')return null;throw error;});
    if(!stat)return null;
    if(stat.isSymbolicLink())throw Error('Symlink not allowed in restore inventory: '+path);
    if(cur===dir&&!stat.isFile())throw Error('Expected regular file: '+path);
  }
  return readFile(dir);
}
for(const row of manifest.files){
  const {path,sha256,source}=row;
  if(!safePath(path)||seen.has(path)||!hex(sha256)||!['upstream','overlay'].includes(source)||
     !/^(?:index\.html|audio-manifest\.js|audio-player\.js|catalog-index\.json|(?:audio|data|modules)\/)/.test(path))
    throw Error('Invalid inventory entry: '+path);
  seen.add(path);
  const current=await file(path,dest);
  if(current&&digest(current,path)!==sha256)throw Error('Current bytes differ from reviewed inventory: '+path);
  if(source==='overlay'){
    if(!current)throw Error('Missing required local overlay: '+path);
    continue;
  }
  const original=await file(path,upstream);
  if(!original||digest(original,path)!==sha256)throw Error('Pinned upstream bytes differ: '+path);
  if(!current)copy.push(path);
}
for(const required of ['index.html','audio-player.js','modules/learning-ui.js','modules/legacy.js','modules/verb-level-model.js','modules/verb-level-listening.js','data/verb-levels-v1.json','catalog-index.json']){
  if(!seen.has(required))throw Error('Inventory missing required file: '+required);
}
const counts=manifest.inventoryCounts;
if(!counts||counts.files!==seen.size||counts.audio!==[...seen].filter(p=>p.startsWith('audio/')).length||
   counts.overlays!==manifest.files.filter(row=>row.source==='overlay').length)
 throw Error('Inventory count mismatch.');
// Refuse stale/unknown files rather than silently accepting an old full upstream
// overlay. The intentionally shared audio assets are never copied wholesale.
async function inventory(path=''){
  let entries;
  try{entries=await readdir(resolve(dest,path),{withFileTypes:true});}
  catch(error){if(error.code==='ENOENT')return [];throw error;}
  const found=[];
  for(const e of entries){
    const joined=path?path+'/'+e.name:e.name;
    if(e.isSymbolicLink())throw Error('Symlink not allowed: '+joined);
    if(e.isDirectory())found.push(...await inventory(joined));
    else if(e.isFile()&&joined!=='source-version.json')found.push(joined);
    else if(!e.isFile())throw Error('Unexpected runtime asset: '+joined);
  }
  return found;
}
for(const path of await inventory())if(!seen.has(path))throw Error('Unexpected stale runtime file: '+path);
// Validate every expected file and all overlays before creating any destination.
for(const path of copy){
  const target=resolve(dest,path);
  await mkdir(dirname(target),{recursive:true});
  await copyFile(resolve(upstream,path),target,1 /* COPYFILE_EXCL */);
}
console.log('Integrated verb runtime: '+seen.size+' exact files verified; '+copy.length+' restored from pinned R11. Shared recordings remain shared.');
