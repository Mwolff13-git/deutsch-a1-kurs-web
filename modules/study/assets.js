const base = new URL('../../',import.meta.url);
const mediaPath=/^medien\/lernen\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:wav|mp3|ogg|m4a|png|jpe?g|webp)$/i;
export function assetURL(path){
  if(typeof path!=='string'||!mediaPath.test(path)) return null;
  const u=new URL(path,base);
  return u.origin===base.origin&&u.pathname.startsWith(base.pathname+'medien/lernen/')?u.href:null;
}
export async function readJSON(path){
  if(!/^inhalte\/lernen\/(?:sets\/)?[A-Za-z0-9_.-]+\.json$/.test(path))throw Error('Unexpected content path');
  const u=new URL(path,base);
  const r=await fetch(u,{credentials:'same-origin',redirect:'error'});
  if(!r.ok)throw Error('Content not available');
  return r.json();
}
