// Course integration adapter: the immutable runtime owns JSON, while the
// approved media stay at the native course root, even in a private preview.
// No remote fetch, standalone-domain write or fallback to arbitrary URLs.
export function resolveCourseDialogueAudio(asset, base=new URL('../',document.baseURI)) {
 const sha=asset?.sha256;
 if(typeof sha!=='string'||!(/^[a-f0-9]{64}$/).test(sha)||!Number.isSafeInteger(asset.bytes)||asset.bytes<=0)return null;
 const path=asset.url;
 const coursePath=`medien/lernen/${sha}.wav`;
 if(path===coursePath||path==='https://mwolff13-git.github.io/deutsch-a1-kurs-web/'+coursePath){
  return new URL(coursePath,base).href;
 }
 // Newly generated whole-dialogue recordings must be deposited by the
 // approved batch pipeline at the exact content-addressed path below.
 const safeNew=new RegExp(`^medien/uhr-dialog/${sha}\\.(?:wav|mp3|m4a)$`);
 if(typeof path==='string'&&safeNew.test(path))return new URL('uhr/'+path,base).href;
 return null;
}
