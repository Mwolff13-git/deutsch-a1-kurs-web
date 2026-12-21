// Restore the immutable upstream assets beside the integration overlays in a
// GitHub backup checkout. The native Site already includes all copied bytes.
// Usage: node tools/restore-verben-source.mjs /path/to/upstream-clone
import {execFileSync} from 'node:child_process';
import {access,cp,readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('../',import.meta.url)), supplied=process.argv[2];
if(!supplied)throw Error('Pass a clean checkout of Mwolff13-git/a1-verben-web at the SHA in verben/source-version.json.');
const upstream=resolve(supplied);
const dest=await access(resolve(here,'dist/verben/source-version.json')).then(()=>resolve(here,'dist/verben'),()=>resolve(here,'verben'));
const manifest=JSON.parse(await readFile(resolve(dest,'source-version.json'),'utf8'));
const git=(...args)=>execFileSync('git',args,{cwd:upstream,encoding:'utf8'}).trim();
if(git('rev-parse','HEAD')!==manifest.upstream.commit||git('status','--porcelain','--untracked-files=all'))
 throw Error('Upstream checkout does not match the pinned clean revision.');
const overlays=new Set(['index.html','modules/learning-ui.js','modules/legacy.js']);
const exists=async p=>access(p).then(()=>true,()=>false);
for(const overlay of overlays)if(!await exists(resolve(dest,overlay)))throw Error('Missing local overlay: '+overlay);
async function fill(path){
 if(path.endsWith('/')){
   for(const entry of await readdir(resolve(upstream,path),{withFileTypes:true})){
     if(entry.isDirectory())await fill(path+entry.name+'/');
     else if(entry.isFile())await fill(path+entry.name);
     else throw Error('Unexpected upstream entry at '+path+entry.name);
   }
 }else if(!overlays.has(path)&&!await exists(resolve(dest,path))){
   const {mkdir}=await import('node:fs/promises');
   await mkdir(resolve(dest,path,'..'),{recursive:true});
   await cp(resolve(upstream,path),resolve(dest,path),{force:false,errorOnExist:true});
 }
}
for(const path of manifest.sourcePaths)await fill(path);
console.log('Pinned verb runtime source and audio restored.');
