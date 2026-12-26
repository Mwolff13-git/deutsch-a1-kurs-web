const base = new URL('../../',import.meta.url);
import {readReleaseFile} from './release-files.js';
const mediaBase = /\/_lernnetz\/[a-f0-9]{24}\/$/.test(base.pathname) ? new URL('../../',base) : base;
const mediaPath=/^medien\/lernen\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:wav|mp3|ogg|m4a|png|jpe?g|webp)$/i;
export function assetURL(path){
  if(typeof path!=='string'||!mediaPath.test(path)) return null;
  return new URL(path,mediaBase).href;
}
export async function readJSON(path, options){
  if(!/^inhalte\/lernen\/(?:sets\/)?[A-Za-z0-9_.-]+\.json$/.test(path))throw Error('Unexpected content path');
  return readReleaseFile(new URL(path,base),undefined,options);
}
